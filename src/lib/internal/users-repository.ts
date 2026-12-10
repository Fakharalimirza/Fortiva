// User persistence (Phase 14): accounts + invite/reset tokens.
// In-memory by default, MySQL when INTERNAL_DB=mysql.

import mysql from 'mysql2/promise';
import type { InternalUser, UserRole, UserStatus } from './users';

export type UserTokenPurpose = 'activate' | 'reset';

export type InternalUserToken = {
  id: string;
  userId: string;
  purpose: UserTokenPurpose;
  tokenHash: string;
  expiresAt: string;
  usedAt?: string;
  createdAt: string;
};

export interface UsersRepository {
  listUsers(): Promise<InternalUser[]>;
  getUserById(id: string): Promise<InternalUser | null>;
  getUserByEmail(email: string): Promise<InternalUser | null>;
  putUser(row: InternalUser): Promise<void>;
  countActiveSuperAdmins(): Promise<number>;
  putToken(row: InternalUserToken): Promise<void>;
  getTokenByHash(hash: string): Promise<InternalUserToken | null>;
  markTokenUsed(id: string): Promise<void>;
  invalidateUserTokens(userId: string, purpose: UserTokenPurpose): Promise<void>;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

class InMemoryUsersRepository implements UsersRepository {
  private users = new Map<string, InternalUser>();
  private tokens = new Map<string, InternalUserToken>();
  async listUsers() { return Array.from(this.users.values()).map(clone); }
  async getUserById(id: string) { const u = this.users.get(id); return u ? clone(u) : null; }
  async getUserByEmail(email: string) {
    const wanted = email.trim().toLowerCase();
    const u = Array.from(this.users.values()).find((x) => x.email === wanted);
    return u ? clone(u) : null;
  }
  async putUser(row: InternalUser) { this.users.set(row.id, clone(row)); }
  async countActiveSuperAdmins() {
    return Array.from(this.users.values()).filter((u) => u.role === 'super_admin' && u.status === 'active').length;
  }
  async putToken(row: InternalUserToken) { this.tokens.set(row.tokenHash, clone(row)); }
  async getTokenByHash(hash: string) { const t = this.tokens.get(hash); return t ? clone(t) : null; }
  async markTokenUsed(id: string) {
    for (const t of this.tokens.values()) if (t.id === id) t.usedAt = new Date().toISOString();
  }
  async invalidateUserTokens(userId: string, purpose: UserTokenPurpose) {
    const stamp = new Date().toISOString();
    for (const t of this.tokens.values()) {
      if (t.userId === userId && t.purpose === purpose && !t.usedAt) t.usedAt = stamp;
    }
  }
}

class MySqlUsersRepository implements UsersRepository {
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
  private toIso(value: unknown): string | undefined {
    if (!value) return undefined;
    if (value instanceof Date) return value.toISOString();
    return new Date(String(value).replace(' ', 'T') + (/Z$|T.*Z$/.test(String(value)) ? '' : 'Z')).toISOString();
  }
  private dt(value?: string): string | null {
    return value ? value.replace('T', ' ').slice(0, 23) : null;
  }
  private mapUser(row: any): InternalUser {
    return {
      id: String(row.id),
      email: String(row.email),
      name: String(row.name),
      role: String(row.role) as UserRole,
      status: String(row.status) as UserStatus,
      passwordHash: row.password_hash ? String(row.password_hash) : undefined,
      mustChangePassword: Boolean(Number(row.must_change_password ?? 0)),
      sessionVersion: Number(row.session_version ?? 1),
      lastLoginAt: this.toIso(row.last_login_at),
      createdBy: String(row.created_by),
      createdAt: this.toIso(row.created_at) ?? '',
      updatedAt: this.toIso(row.updated_at) ?? '',
    };
  }
  private mapToken(row: any): InternalUserToken {
    return {
      id: String(row.id),
      userId: String(row.user_id),
      purpose: String(row.purpose) as UserTokenPurpose,
      tokenHash: String(row.token_hash),
      expiresAt: this.toIso(row.expires_at) ?? '',
      usedAt: this.toIso(row.used_at),
      createdAt: this.toIso(row.created_at) ?? '',
    };
  }
  async listUsers(): Promise<InternalUser[]> {
    const [rows] = await this.pool.query('SELECT * FROM internal_users ORDER BY created_at DESC');
    return (rows as any[]).map((r) => this.mapUser(r));
  }
  async getUserById(id: string): Promise<InternalUser | null> {
    const [rows] = await this.pool.query('SELECT * FROM internal_users WHERE id = ? LIMIT 1', [id]);
    const row = (rows as any[])[0];
    return row ? this.mapUser(row) : null;
  }
  async getUserByEmail(email: string): Promise<InternalUser | null> {
    const [rows] = await this.pool.query(
      'SELECT * FROM internal_users WHERE LOWER(email) = ? LIMIT 1',
      [email.trim().toLowerCase()],
    );
    const row = (rows as any[])[0];
    return row ? this.mapUser(row) : null;
  }
  async putUser(row: InternalUser): Promise<void> {
    await this.pool.query(
      `INSERT INTO internal_users
         (id, email, name, role, status, password_hash, must_change_password, session_version, last_login_at, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE email = VALUES(email), name = VALUES(name), role = VALUES(role),
         status = VALUES(status), password_hash = VALUES(password_hash),
         must_change_password = VALUES(must_change_password), session_version = VALUES(session_version),
         last_login_at = VALUES(last_login_at), updated_at = VALUES(updated_at)`,
      [
        row.id, row.email, row.name, row.role, row.status, row.passwordHash ?? null,
        row.mustChangePassword ? 1 : 0, row.sessionVersion, this.dt(row.lastLoginAt),
        row.createdBy, this.dt(row.createdAt) ?? this.dt(new Date().toISOString()),
        this.dt(row.updatedAt) ?? this.dt(new Date().toISOString()),
      ],
    );
  }
  async countActiveSuperAdmins(): Promise<number> {
    const [rows] = await this.pool.query(
      "SELECT COUNT(*) AS c FROM internal_users WHERE role = 'super_admin' AND status = 'active'",
    );
    return Number((rows as any[])[0]?.c ?? 0);
  }
  async putToken(row: InternalUserToken): Promise<void> {
    await this.pool.query(
      `INSERT INTO internal_user_tokens (id, user_id, purpose, token_hash, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE used_at = VALUES(used_at)`,
      [
        row.id, row.userId, row.purpose, row.tokenHash,
        this.dt(row.expiresAt), this.dt(row.usedAt),
        this.dt(row.createdAt) ?? this.dt(new Date().toISOString()),
      ],
    );
  }
  async getTokenByHash(hash: string): Promise<InternalUserToken | null> {
    const [rows] = await this.pool.query('SELECT * FROM internal_user_tokens WHERE token_hash = ? LIMIT 1', [hash]);
    const row = (rows as any[])[0];
    return row ? this.mapToken(row) : null;
  }
  async markTokenUsed(id: string): Promise<void> {
    await this.pool.query('UPDATE internal_user_tokens SET used_at = ? WHERE id = ?', [this.dt(new Date().toISOString()), id]);
  }
  async invalidateUserTokens(userId: string, purpose: UserTokenPurpose): Promise<void> {
    await this.pool.query(
      'UPDATE internal_user_tokens SET used_at = ? WHERE user_id = ? AND purpose = ? AND used_at IS NULL',
      [this.dt(new Date().toISOString()), userId, purpose],
    );
  }
}

const gUsersStore = globalThis as unknown as { __fortivaUsersRepository?: UsersRepository };
export function getUsersRepository(): UsersRepository {
  if (gUsersStore.__fortivaUsersRepository) return gUsersStore.__fortivaUsersRepository;
  gUsersStore.__fortivaUsersRepository =
    (process.env.INTERNAL_DB || 'memory').toLowerCase() === 'mysql'
      ? new MySqlUsersRepository()
      : new InMemoryUsersRepository();
  return gUsersStore.__fortivaUsersRepository;
}
