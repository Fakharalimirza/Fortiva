// Customer review persistence (Phase 12): staff invite → customer submits a
// rating/comment through a signed link. In-memory by default, MySQL when
// INTERNAL_DB=mysql.

import mysql from 'mysql2/promise';
import type { InternalReview } from './types';

export interface ReviewRepository {
  listReviews(): Promise<InternalReview[]>;
  getReview(id: string): Promise<InternalReview | null>;
  putReview(row: InternalReview): Promise<void>;
  listByCustomer(customerId: string): Promise<InternalReview[]>;
  listByRequest(requestId: string): Promise<InternalReview[]>;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

class InMemoryReviewRepository implements ReviewRepository {
  private reviews = new Map<string, InternalReview>();
  async listReviews() { return Array.from(this.reviews.values()).map(clone); }
  async getReview(id: string) { const r = this.reviews.get(id); return r ? clone(r) : null; }
  async putReview(row: InternalReview) { this.reviews.set(row.id, clone(row)); }
  async listByCustomer(customerId: string) {
    return Array.from(this.reviews.values()).filter((r) => r.customerId === customerId).map(clone);
  }
  async listByRequest(requestId: string) {
    return Array.from(this.reviews.values()).filter((r) => r.requestId === requestId).map(clone);
  }
}

class MySqlReviewRepository implements ReviewRepository {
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
  private map(row: any): InternalReview {
    return {
      id: String(row.id),
      customerId: String(row.customer_id),
      requestId: row.request_id ? String(row.request_id) : undefined,
      status: row.status,
      rating: row.rating === null || row.rating === undefined ? undefined : Number(row.rating),
      comment: row.comment ? String(row.comment) : undefined,
      wouldRecommend:
        row.would_recommend === null || row.would_recommend === undefined
          ? undefined
          : Boolean(Number(row.would_recommend)),
      invitedBy: String(row.invited_by),
      invitedAt: this.toIso(row.invited_at) ?? '',
      submittedAt: this.toIso(row.submitted_at),
      createdAt: this.toIso(row.created_at) ?? '',
    };
  }
  async listReviews(): Promise<InternalReview[]> {
    const [rows] = await this.pool.query('SELECT * FROM internal_reviews ORDER BY created_at DESC');
    return (rows as any[]).map((r) => this.map(r));
  }
  async getReview(id: string): Promise<InternalReview | null> {
    const [rows] = await this.pool.query('SELECT * FROM internal_reviews WHERE id = ? LIMIT 1', [id]);
    const row = (rows as any[])[0];
    return row ? this.map(row) : null;
  }
  async putReview(row: InternalReview): Promise<void> {
    await this.pool.query(
      `INSERT INTO internal_reviews
         (id, customer_id, request_id, status, rating, comment, would_recommend, invited_by, invited_at, submitted_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE status = VALUES(status), rating = VALUES(rating), comment = VALUES(comment),
         would_recommend = VALUES(would_recommend), submitted_at = VALUES(submitted_at)`,
      [
        row.id, row.customerId, row.requestId ?? null, row.status,
        row.rating ?? null, row.comment ?? null,
        row.wouldRecommend === undefined ? null : row.wouldRecommend ? 1 : 0,
        row.invitedBy, this.dt(row.invitedAt) ?? this.dt(new Date().toISOString()),
        this.dt(row.submittedAt), this.dt(row.createdAt) ?? this.dt(new Date().toISOString()),
      ],
    );
  }
  async listByCustomer(customerId: string): Promise<InternalReview[]> {
    const [rows] = await this.pool.query(
      'SELECT * FROM internal_reviews WHERE customer_id = ? ORDER BY created_at DESC',
      [customerId],
    );
    return (rows as any[]).map((r) => this.map(r));
  }
  async listByRequest(requestId: string): Promise<InternalReview[]> {
    const [rows] = await this.pool.query(
      'SELECT * FROM internal_reviews WHERE request_id = ? ORDER BY created_at DESC',
      [requestId],
    );
    return (rows as any[]).map((r) => this.map(r));
  }
}

const gReviewStore = globalThis as unknown as { __fortivaReviewRepository?: ReviewRepository };
export function getReviewRepository(): ReviewRepository {
  if (gReviewStore.__fortivaReviewRepository) return gReviewStore.__fortivaReviewRepository;
  gReviewStore.__fortivaReviewRepository = (process.env.INTERNAL_DB || 'memory').toLowerCase() === 'mysql'
    ? new MySqlReviewRepository()
    : new InMemoryReviewRepository();
  return gReviewStore.__fortivaReviewRepository;
}
