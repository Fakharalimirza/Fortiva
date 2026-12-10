// Service catalog persistence (Phase 10b): categories + reusable line items
// for quotation/invoice builders. In-memory by default, MySQL when
// INTERNAL_DB=mysql. Prices are integer fils; VAT is basis points.

import mysql from 'mysql2/promise';

export type ServiceCategory = {
  id: string;
  nameEn: string;
  nameAr?: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type CatalogItem = {
  id: string;
  categoryId: string;
  descriptionEn: string;
  descriptionAr?: string;
  defaultPriceFils: number;
  vatRateBp: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type CatalogCategoryView = ServiceCategory & { items: CatalogItem[] };

export interface CatalogRepository {
  listCategories(): Promise<ServiceCategory[]>;
  putCategory(row: ServiceCategory): Promise<void>;
  removeCategory(id: string): Promise<void>;
  listItems(): Promise<CatalogItem[]>;
  putItem(row: CatalogItem): Promise<void>;
  removeItem(id: string): Promise<void>;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

class InMemoryCatalogRepository implements CatalogRepository {
  private categories = new Map<string, ServiceCategory>();
  private items = new Map<string, CatalogItem>();
  async listCategories() { return Array.from(this.categories.values()).map(clone); }
  async putCategory(row: ServiceCategory) { this.categories.set(row.id, clone(row)); }
  async removeCategory(id: string) {
    this.categories.delete(id);
    for (const [itemId, item] of this.items) if (item.categoryId === id) this.items.delete(itemId);
  }
  async listItems() { return Array.from(this.items.values()).map(clone); }
  async putItem(row: CatalogItem) { this.items.set(row.id, clone(row)); }
  async removeItem(id: string) { this.items.delete(id); }
}

class MySqlCatalogRepository implements CatalogRepository {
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
  private toIso(value: unknown): string {
    if (value instanceof Date) return value.toISOString();
    return new Date(String(value).replace(' ', 'T') + (/Z$|T.*Z$/.test(String(value)) ? '' : 'Z')).toISOString();
  }
  private dt(value?: string): string {
    return (value ?? new Date().toISOString()).replace('T', ' ').slice(0, 23);
  }
  private opt(value?: string): string | null { return value?.trim() ? value : null; }

  async listCategories(): Promise<ServiceCategory[]> {
    const [rows] = await this.pool.query('SELECT * FROM internal_service_categories ORDER BY sort_order, created_at');
    return (rows as any[]).map((r) => ({
      id: String(r.id), nameEn: String(r.name_en),
      nameAr: r.name_ar ? String(r.name_ar) : undefined,
      sortOrder: Number(r.sort_order),
      createdAt: this.toIso(r.created_at), updatedAt: this.toIso(r.updated_at),
    }));
  }
  async putCategory(row: ServiceCategory): Promise<void> {
    await this.pool.query(
      `INSERT INTO internal_service_categories (id, name_en, name_ar, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), name_ar = VALUES(name_ar),
         sort_order = VALUES(sort_order), updated_at = VALUES(updated_at)`,
      [row.id, row.nameEn, this.opt(row.nameAr), row.sortOrder, this.dt(row.createdAt), this.dt(row.updatedAt)],
    );
  }
  async removeCategory(id: string): Promise<void> {
    await this.pool.query('DELETE FROM internal_service_catalog_items WHERE category_id = ?', [id]);
    await this.pool.query('DELETE FROM internal_service_categories WHERE id = ?', [id]);
  }
  async listItems(): Promise<CatalogItem[]> {
    const [rows] = await this.pool.query('SELECT * FROM internal_service_catalog_items ORDER BY created_at');
    return (rows as any[]).map((r) => ({
      id: String(r.id), categoryId: String(r.category_id),
      descriptionEn: String(r.description_en),
      descriptionAr: r.description_ar ? String(r.description_ar) : undefined,
      defaultPriceFils: Number(r.default_price_fils),
      vatRateBp: Number(r.vat_rate_bp),
      createdBy: String(r.created_by),
      createdAt: this.toIso(r.created_at), updatedAt: this.toIso(r.updated_at),
    }));
  }
  async putItem(row: CatalogItem): Promise<void> {
    await this.pool.query(
      `INSERT INTO internal_service_catalog_items
        (id, category_id, description_en, description_ar, default_price_fils, vat_rate_bp, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE category_id = VALUES(category_id), description_en = VALUES(description_en),
         description_ar = VALUES(description_ar), default_price_fils = VALUES(default_price_fils),
         vat_rate_bp = VALUES(vat_rate_bp), updated_at = VALUES(updated_at)`,
      [row.id, row.categoryId, row.descriptionEn, this.opt(row.descriptionAr), row.defaultPriceFils, row.vatRateBp, row.createdBy, this.dt(row.createdAt), this.dt(row.updatedAt)],
    );
  }
  async removeItem(id: string): Promise<void> {
    await this.pool.query('DELETE FROM internal_service_catalog_items WHERE id = ?', [id]);
  }
}

const gCatalogStore = globalThis as unknown as { __fortivaCatalogRepository?: CatalogRepository };
export function getCatalogRepository(): CatalogRepository {
  if (gCatalogStore.__fortivaCatalogRepository) return gCatalogStore.__fortivaCatalogRepository;
  gCatalogStore.__fortivaCatalogRepository = (process.env.INTERNAL_DB || 'memory').toLowerCase() === 'mysql'
    ? new MySqlCatalogRepository()
    : new InMemoryCatalogRepository();
  return gCatalogStore.__fortivaCatalogRepository;
}
