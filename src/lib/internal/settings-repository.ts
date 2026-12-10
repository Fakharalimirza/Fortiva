// Persistence for the global settings key/value store and uploaded site assets.
// Kept separate from repository.ts so the main internal store stays focused on
// customers/requests. In-memory by default, MySQL when INTERNAL_DB=mysql.

import mysql from 'mysql2/promise';
import type { SiteAsset, SiteAssetKind } from '../settings';

export interface SettingsRepository {
  getAll(): Promise<Record<string, string>>;
  setSection(section: string, values: Record<string, string>, actor: string): Promise<void>;
  getAsset(kind: SiteAssetKind): Promise<SiteAsset | null>;
  getAssets(): Promise<SiteAsset[]>;
  putAsset(asset: SiteAsset): Promise<void>;
}

class InMemorySettingsRepository implements SettingsRepository {
  private values = new Map<string, string>();
  private assets = new Map<SiteAssetKind, SiteAsset>();

  async getAll(): Promise<Record<string, string>> {
    return Object.fromEntries(this.values.entries());
  }

  async setSection(
    section: string,
    values: Record<string, string>,
    _actor: string,
  ): Promise<void> {
    // Keys are globally unique across sections, so the bare setting_key is the
    // store key (the MySQL implementation keeps the section column for the PK).
    void section;
    for (const [key, value] of Object.entries(values)) {
      this.values.set(key, value);
    }
  }

  async getAsset(kind: SiteAssetKind): Promise<SiteAsset | null> {
    return this.assets.get(kind) ?? null;
  }

  async getAssets(): Promise<SiteAsset[]> {
    return Array.from(this.assets.values());
  }

  async putAsset(asset: SiteAsset): Promise<void> {
    this.assets.set(asset.kind, asset);
  }
}

class MySqlSettingsRepository implements SettingsRepository {
  private pool = mysql.createPool({
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'fortiva',
    waitForConnections: true,
    timezone: 'Z',
    connectionLimit: 2,
  });

  private utcNowMs(): string {
    return new Date().toISOString().replace('T', ' ').slice(0, 23);
  }

  async getAll(): Promise<Record<string, string>> {
    const [rows] = await this.pool.query(
      'SELECT setting_key, setting_value FROM internal_settings',
    );
    const out: Record<string, string> = {};
    for (const row of rows as any[]) {
      out[String(row.setting_key)] = row.setting_value === null ? '' : String(row.setting_value);
    }
    return out;
  }

  async setSection(
    section: string,
    values: Record<string, string>,
    actor: string,
  ): Promise<void> {
    const entries = Object.entries(values);
    if (entries.length === 0) return;
    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();
      const at = this.utcNowMs();
      for (const [key, value] of entries) {
        await connection.query(
          `INSERT INTO internal_settings (section, setting_key, setting_value, updated_by, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value),
             updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)`,
          [section, key, value, actor, at],
        );
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  private mapAsset(row: any): SiteAsset {
    return {
      kind: String(row.kind) as SiteAssetKind,
      originalName: String(row.original_name),
      mimeType: String(row.mime_type),
      sizeBytes: Number(row.size_bytes),
      storedName: String(row.stored_name),
      sha256: String(row.sha256),
      updatedBy: String(row.updated_by),
      updatedAt: new Date(String(row.updated_at).replace(' ', 'T') + 'Z').toISOString(),
    };
  }

  async getAsset(kind: SiteAssetKind): Promise<SiteAsset | null> {
    const [rows] = await this.pool.query(
      'SELECT * FROM internal_site_assets WHERE kind = ? LIMIT 1',
      [kind],
    );
    const row = (rows as any[])[0];
    return row ? this.mapAsset(row) : null;
  }

  async getAssets(): Promise<SiteAsset[]> {
    const [rows] = await this.pool.query('SELECT * FROM internal_site_assets');
    return (rows as any[]).map((row) => this.mapAsset(row));
  }

  async putAsset(asset: SiteAsset): Promise<void> {
    await this.pool.query(
      `INSERT INTO internal_site_assets
        (kind, original_name, stored_name, mime_type, size_bytes, sha256, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE original_name = VALUES(original_name),
         stored_name = VALUES(stored_name), mime_type = VALUES(mime_type),
         size_bytes = VALUES(size_bytes), sha256 = VALUES(sha256),
         updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)`,
      [
        asset.kind,
        asset.originalName,
        asset.storedName,
        asset.mimeType,
        asset.sizeBytes,
        asset.sha256,
        asset.updatedBy,
        asset.updatedAt.replace('T', ' ').slice(0, 23),
      ],
    );
  }
}

// globalThis-backed singleton (see repository.ts) — survives HMR reloads
// without leaking a fresh MySQL pool each time.
const gSettingsStore = globalThis as unknown as { __fortivaSettingsRepository?: SettingsRepository };

export function getSettingsRepository(): SettingsRepository {
  if (gSettingsStore.__fortivaSettingsRepository) return gSettingsStore.__fortivaSettingsRepository;
  gSettingsStore.__fortivaSettingsRepository =
    (process.env.INTERNAL_DB || 'memory').toLowerCase() === 'mysql'
      ? new MySqlSettingsRepository()
      : new InMemorySettingsRepository();
  return gSettingsStore.__fortivaSettingsRepository;
}
