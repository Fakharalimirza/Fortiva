// Billing persistence (Phase 10): quotations, invoices, payments, credit notes.
// Lines are stored as JSON on the document row (lines_json) to match
// db/internal-schema.sql. In-memory by default, MySQL when INTERNAL_DB=mysql.

import mysql from 'mysql2/promise';
import type {
  BillingLine,
  BillingPayment,
  CreditNote,
  Invoice,
  Quotation,
} from './billing/rules';

export interface BillingRepository {
  listQuotations(): Promise<Quotation[]>;
  getQuotation(id: string): Promise<Quotation | null>;
  putQuotation(row: Quotation): Promise<void>;
  listInvoices(): Promise<Invoice[]>;
  getInvoice(id: string): Promise<Invoice | null>;
  putInvoice(row: Invoice): Promise<void>;
  listPayments(): Promise<BillingPayment[]>;
  listPaymentsByInvoice(invoiceId: string): Promise<BillingPayment[]>;
  putPayment(row: BillingPayment): Promise<void>;
  listCreditNotes(): Promise<CreditNote[]>;
  listCreditNotesByInvoice(invoiceId: string): Promise<CreditNote[]>;
  putCreditNote(row: CreditNote): Promise<void>;
  reassignCustomer(fromCustomerId: string, toCustomerId: string): Promise<void>;
}

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

class InMemoryBillingRepository implements BillingRepository {
  private quotations = new Map<string, Quotation>();
  private invoices = new Map<string, Invoice>();
  private payments = new Map<string, BillingPayment>();
  private creditNotes = new Map<string, CreditNote>();

  async listQuotations() {
    return Array.from(this.quotations.values()).map(clone);
  }
  async getQuotation(id: string) {
    const row = this.quotations.get(id);
    return row ? clone(row) : null;
  }
  async putQuotation(row: Quotation) {
    this.quotations.set(row.id, clone(row));
  }
  async listInvoices() {
    return Array.from(this.invoices.values()).map(clone);
  }
  async getInvoice(id: string) {
    const row = this.invoices.get(id);
    return row ? clone(row) : null;
  }
  async putInvoice(row: Invoice) {
    this.invoices.set(row.id, clone(row));
  }
  async listPayments() {
    return Array.from(this.payments.values()).map(clone);
  }
  async listPaymentsByInvoice(invoiceId: string) {
    return Array.from(this.payments.values())
      .filter((p) => p.invoiceId === invoiceId)
      .map(clone);
  }
  async putPayment(row: BillingPayment) {
    this.payments.set(row.id, clone(row));
  }
  async listCreditNotes() {
    return Array.from(this.creditNotes.values()).map(clone);
  }
  async listCreditNotesByInvoice(invoiceId: string) {
    return Array.from(this.creditNotes.values())
      .filter((c) => c.invoiceId === invoiceId)
      .map(clone);
  }
  async putCreditNote(row: CreditNote) {
    this.creditNotes.set(row.id, clone(row));
  }
  async reassignCustomer(fromCustomerId: string, toCustomerId: string) {
    for (const q of this.quotations.values())
      if (q.customerId === fromCustomerId) q.customerId = toCustomerId;
    for (const inv of this.invoices.values())
      if (inv.customerId === fromCustomerId) inv.customerId = toCustomerId;
    for (const c of this.creditNotes.values())
      if (c.customerId === fromCustomerId) c.customerId = toCustomerId;
  }
}

// ---------------------------------------------------------------------------
// MySQL
// ---------------------------------------------------------------------------

const QUOTE_COLUMNS =
  'id, number, customer_id, request_id, status, locale, currency, issue_date, valid_until, sent_at, accepted_at, declined_at, expired_at, voided_at, void_reason, response_name, response_note, revision_of_id, converted_invoice_id, customer_name, customer_address, customer_trn, customer_email, customer_phone, seller_name, seller_trn, seller_address, seller_email, seller_phone, notes, terms, lines_json, subtotal_fils, discount_fils, vat_fils, total_fils, created_by, updated_by, version, created_at, updated_at';

const INVOICE_COLUMNS =
  'id, number, customer_id, request_id, quotation_id, status, locale, currency, issue_date, due_date, supply_date, sent_at, paid_at, voided_at, void_reason, customer_name, customer_address, customer_trn, customer_email, customer_phone, seller_name, seller_trn, seller_address, seller_email, seller_phone, notes, terms, lines_json, subtotal_fils, discount_fils, vat_fils, total_fils, created_by, updated_by, version, created_at, updated_at';

class MySqlBillingRepository implements BillingRepository {
  private pool = mysql.createPool({
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'fortiva',
    waitForConnections: true,
    timezone: 'Z',
    connectionLimit: 3,
  });

  private toIso(value: unknown): string | undefined {
    if (!value) return undefined;
    if (value instanceof Date) return value.toISOString();
    return new Date(String(value).replace(' ', 'T') + (/Z$|T.*Z$/.test(String(value)) ? '' : 'Z')).toISOString();
  }
  private toDate(value: unknown): string {
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    return String(value).slice(0, 10);
  }
  private utcNowMs(): string {
    return new Date().toISOString().replace('T', ' ').slice(0, 23);
  }
  private opt(value?: string): string | null {
    return value && value.trim() !== '' ? value : null;
  }
  private parseLines(json: unknown): BillingLine[] {
    try {
      const parsed = JSON.parse(String(json ?? '[]'));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private mapQuotation(row: any): Quotation {
    return {
      id: String(row.id),
      number: String(row.number),
      customerId: String(row.customer_id),
      requestId: row.request_id ? String(row.request_id) : undefined,
      status: row.status,
      locale: row.locale === 'ar' ? 'ar' : 'en',
      currency: String(row.currency ?? 'AED'),
      issueDate: this.toDate(row.issue_date),
      validUntil: this.toDate(row.valid_until),
      sentAt: this.toIso(row.sent_at),
      acceptedAt: this.toIso(row.accepted_at),
      declinedAt: this.toIso(row.declined_at),
      expiredAt: this.toIso(row.expired_at),
      voidedAt: this.toIso(row.voided_at),
      voidReason: row.void_reason ? String(row.void_reason) : undefined,
      responseName: row.response_name ? String(row.response_name) : undefined,
      responseNote: row.response_note ? String(row.response_note) : undefined,
      revisionOfId: row.revision_of_id ? String(row.revision_of_id) : undefined,
      convertedInvoiceId: row.converted_invoice_id ? String(row.converted_invoice_id) : undefined,
      customer: {
        name: String(row.customer_name),
        address: row.customer_address ? String(row.customer_address) : undefined,
        trn: row.customer_trn ? String(row.customer_trn) : undefined,
        email: row.customer_email ? String(row.customer_email) : undefined,
        phone: row.customer_phone ? String(row.customer_phone) : undefined,
      },
      seller: {
        name: String(row.seller_name),
        trn: row.seller_trn ? String(row.seller_trn) : undefined,
        address: row.seller_address ? String(row.seller_address) : undefined,
        email: row.seller_email ? String(row.seller_email) : undefined,
        phone: row.seller_phone ? String(row.seller_phone) : undefined,
      },
      notes: row.notes ? String(row.notes) : undefined,
      terms: row.terms ? String(row.terms) : undefined,
      lines: this.parseLines(row.lines_json),
      totals: {
        subtotalFils: Number(row.subtotal_fils),
        discountFils: Number(row.discount_fils),
        vatFils: Number(row.vat_fils),
        totalFils: Number(row.total_fils),
      },
      createdBy: String(row.created_by),
      updatedBy: row.updated_by ? String(row.updated_by) : undefined,
      version: Number(row.version),
      createdAt: this.toIso(row.created_at) ?? '',
      updatedAt: this.toIso(row.updated_at) ?? '',
    };
  }

  private mapInvoice(row: any): Invoice {
    return {
      id: String(row.id),
      number: row.number ? String(row.number) : undefined,
      customerId: String(row.customer_id),
      requestId: row.request_id ? String(row.request_id) : undefined,
      quotationId: row.quotation_id ? String(row.quotation_id) : undefined,
      status: row.status,
      locale: row.locale === 'ar' ? 'ar' : 'en',
      currency: String(row.currency ?? 'AED'),
      issueDate: this.toDate(row.issue_date),
      dueDate: row.due_date ? this.toDate(row.due_date) : undefined,
      supplyDate: row.supply_date ? this.toDate(row.supply_date) : undefined,
      sentAt: this.toIso(row.sent_at),
      paidAt: this.toIso(row.paid_at),
      voidedAt: this.toIso(row.voided_at),
      voidReason: row.void_reason ? String(row.void_reason) : undefined,
      customer: {
        name: String(row.customer_name),
        address: row.customer_address ? String(row.customer_address) : undefined,
        trn: row.customer_trn ? String(row.customer_trn) : undefined,
        email: row.customer_email ? String(row.customer_email) : undefined,
        phone: row.customer_phone ? String(row.customer_phone) : undefined,
      },
      seller: {
        name: String(row.seller_name),
        trn: row.seller_trn ? String(row.seller_trn) : undefined,
        address: row.seller_address ? String(row.seller_address) : undefined,
        email: row.seller_email ? String(row.seller_email) : undefined,
        phone: row.seller_phone ? String(row.seller_phone) : undefined,
      },
      notes: row.notes ? String(row.notes) : undefined,
      terms: row.terms ? String(row.terms) : undefined,
      lines: this.parseLines(row.lines_json),
      totals: {
        subtotalFils: Number(row.subtotal_fils),
        discountFils: Number(row.discount_fils),
        vatFils: Number(row.vat_fils),
        totalFils: Number(row.total_fils),
      },
      createdBy: String(row.created_by),
      updatedBy: row.updated_by ? String(row.updated_by) : undefined,
      version: Number(row.version),
      createdAt: this.toIso(row.created_at) ?? '',
      updatedAt: this.toIso(row.updated_at) ?? '',
    };
  }

  private mapPayment(row: any): BillingPayment {
    return {
      id: String(row.id),
      receiptNo: String(row.receipt_no),
      invoiceId: String(row.invoice_id),
      amountFils: Number(row.amount_fils),
      method: row.method,
      reference: row.reference ? String(row.reference) : undefined,
      paidAt: this.toDate(row.paid_at),
      notes: row.notes ? String(row.notes) : undefined,
      recordedBy: String(row.recorded_by),
      voidedAt: this.toIso(row.voided_at),
      voidedBy: row.voided_by ? String(row.voided_by) : undefined,
      voidReason: row.void_reason ? String(row.void_reason) : undefined,
      createdAt: this.toIso(row.created_at) ?? '',
    };
  }

  private mapCreditNote(row: any): CreditNote {
    return {
      id: String(row.id),
      number: String(row.number),
      invoiceId: String(row.invoice_id),
      customerId: String(row.customer_id),
      status: row.status,
      locale: row.locale === 'ar' ? 'ar' : 'en',
      issueDate: this.toDate(row.issue_date),
      reason: String(row.reason),
      description: String(row.description),
      vatRateBp: Number(row.vat_rate_bp),
      netFils: Number(row.net_fils),
      vatFils: Number(row.vat_fils),
      totalFils: Number(row.total_fils),
      issuedBy: String(row.issued_by),
      voidedAt: this.toIso(row.voided_at),
      voidedBy: row.voided_by ? String(row.voided_by) : undefined,
      voidReason: row.void_reason ? String(row.void_reason) : undefined,
      createdAt: this.toIso(row.created_at) ?? '',
    };
  }

  private dt(value?: string): string | null {
    return value ? value.replace('T', ' ').slice(0, 23) : null;
  }

  async listQuotations(): Promise<Quotation[]> {
    const [rows] = await this.pool.query(`SELECT ${QUOTE_COLUMNS} FROM internal_quotations`);
    return (rows as any[]).map((r) => this.mapQuotation(r));
  }
  async getQuotation(id: string): Promise<Quotation | null> {
    const [rows] = await this.pool.query(
      `SELECT ${QUOTE_COLUMNS} FROM internal_quotations WHERE id = ? LIMIT 1`,
      [id],
    );
    const row = (rows as any[])[0];
    return row ? this.mapQuotation(row) : null;
  }
  async putQuotation(q: Quotation): Promise<void> {
    await this.pool.query(
      `INSERT INTO internal_quotations (${QUOTE_COLUMNS})
       VALUES (${Array(41).fill('?').join(', ')})
       ON DUPLICATE KEY UPDATE
         customer_id = VALUES(customer_id), request_id = VALUES(request_id), status = VALUES(status),
         locale = VALUES(locale), issue_date = VALUES(issue_date), valid_until = VALUES(valid_until),
         sent_at = VALUES(sent_at), accepted_at = VALUES(accepted_at), declined_at = VALUES(declined_at),
         expired_at = VALUES(expired_at), voided_at = VALUES(voided_at), void_reason = VALUES(void_reason),
         response_name = VALUES(response_name), response_note = VALUES(response_note),
         revision_of_id = VALUES(revision_of_id), converted_invoice_id = VALUES(converted_invoice_id),
         customer_name = VALUES(customer_name), customer_address = VALUES(customer_address),
         customer_trn = VALUES(customer_trn), customer_email = VALUES(customer_email),
         customer_phone = VALUES(customer_phone), seller_name = VALUES(seller_name),
         seller_trn = VALUES(seller_trn), seller_address = VALUES(seller_address),
         seller_email = VALUES(seller_email), seller_phone = VALUES(seller_phone),
         notes = VALUES(notes), terms = VALUES(terms), lines_json = VALUES(lines_json),
         subtotal_fils = VALUES(subtotal_fils), discount_fils = VALUES(discount_fils),
         vat_fils = VALUES(vat_fils), total_fils = VALUES(total_fils),
         updated_by = VALUES(updated_by), version = VALUES(version), updated_at = VALUES(updated_at)`,
      [
        q.id, q.number, q.customerId, this.opt(q.requestId), q.status, q.locale, q.currency,
        q.issueDate, q.validUntil, this.dt(q.sentAt), this.dt(q.acceptedAt), this.dt(q.declinedAt),
        this.dt(q.expiredAt), this.dt(q.voidedAt), this.opt(q.voidReason), this.opt(q.responseName),
        this.opt(q.responseNote), this.opt(q.revisionOfId), this.opt(q.convertedInvoiceId),
        q.customer.name, this.opt(q.customer.address), this.opt(q.customer.trn),
        this.opt(q.customer.email), this.opt(q.customer.phone),
        q.seller.name, this.opt(q.seller.trn), this.opt(q.seller.address),
        this.opt(q.seller.email), this.opt(q.seller.phone),
        this.opt(q.notes), this.opt(q.terms), JSON.stringify(q.lines),
        q.totals.subtotalFils, q.totals.discountFils, q.totals.vatFils, q.totals.totalFils,
        q.createdBy, this.opt(q.updatedBy) ?? q.createdBy, q.version,
        this.dt(q.createdAt) ?? this.utcNowMs(), this.dt(q.updatedAt) ?? this.utcNowMs(),
      ],
    );
  }

  async listInvoices(): Promise<Invoice[]> {
    const [rows] = await this.pool.query(`SELECT ${INVOICE_COLUMNS} FROM internal_invoices`);
    return (rows as any[]).map((r) => this.mapInvoice(r));
  }
  async getInvoice(id: string): Promise<Invoice | null> {
    const [rows] = await this.pool.query(
      `SELECT ${INVOICE_COLUMNS} FROM internal_invoices WHERE id = ? LIMIT 1`,
      [id],
    );
    const row = (rows as any[])[0];
    return row ? this.mapInvoice(row) : null;
  }
  async putInvoice(inv: Invoice): Promise<void> {
    await this.pool.query(
      `INSERT INTO internal_invoices (${INVOICE_COLUMNS})
       VALUES (${Array(37).fill('?').join(', ')})
       ON DUPLICATE KEY UPDATE
         number = VALUES(number), customer_id = VALUES(customer_id), request_id = VALUES(request_id),
         quotation_id = VALUES(quotation_id), status = VALUES(status), locale = VALUES(locale),
         issue_date = VALUES(issue_date), due_date = VALUES(due_date), supply_date = VALUES(supply_date),
         sent_at = VALUES(sent_at), paid_at = VALUES(paid_at), voided_at = VALUES(voided_at),
         void_reason = VALUES(void_reason), customer_name = VALUES(customer_name),
         customer_address = VALUES(customer_address), customer_trn = VALUES(customer_trn),
         customer_email = VALUES(customer_email), customer_phone = VALUES(customer_phone),
         seller_name = VALUES(seller_name), seller_trn = VALUES(seller_trn),
         seller_address = VALUES(seller_address), seller_email = VALUES(seller_email),
         seller_phone = VALUES(seller_phone), notes = VALUES(notes), terms = VALUES(terms),
         lines_json = VALUES(lines_json), subtotal_fils = VALUES(subtotal_fils),
         discount_fils = VALUES(discount_fils), vat_fils = VALUES(vat_fils),
         total_fils = VALUES(total_fils), updated_by = VALUES(updated_by),
         version = VALUES(version), updated_at = VALUES(updated_at)`,
      [
        inv.id, this.opt(inv.number), inv.customerId, this.opt(inv.requestId), this.opt(inv.quotationId),
        inv.status, inv.locale, inv.currency, inv.issueDate, this.opt(inv.dueDate), this.opt(inv.supplyDate),
        this.dt(inv.sentAt), this.dt(inv.paidAt), this.dt(inv.voidedAt), this.opt(inv.voidReason),
        inv.customer.name, this.opt(inv.customer.address), this.opt(inv.customer.trn),
        this.opt(inv.customer.email), this.opt(inv.customer.phone),
        inv.seller.name, this.opt(inv.seller.trn), this.opt(inv.seller.address),
        this.opt(inv.seller.email), this.opt(inv.seller.phone),
        this.opt(inv.notes), this.opt(inv.terms), JSON.stringify(inv.lines),
        inv.totals.subtotalFils, inv.totals.discountFils, inv.totals.vatFils, inv.totals.totalFils,
        inv.createdBy, this.opt(inv.updatedBy) ?? inv.createdBy, inv.version,
        this.dt(inv.createdAt) ?? this.utcNowMs(), this.dt(inv.updatedAt) ?? this.utcNowMs(),
      ],
    );
  }

  async listPayments(): Promise<BillingPayment[]> {
    const [rows] = await this.pool.query(
      'SELECT * FROM internal_billing_payments',
    );
    return (rows as any[]).map((r) => this.mapPayment(r));
  }
  async listPaymentsByInvoice(invoiceId: string): Promise<BillingPayment[]> {
    const [rows] = await this.pool.query(
      'SELECT * FROM internal_billing_payments WHERE invoice_id = ?',
      [invoiceId],
    );
    return (rows as any[]).map((r) => this.mapPayment(r));
  }
  async putPayment(p: BillingPayment): Promise<void> {
    await this.pool.query(
      `INSERT INTO internal_billing_payments
        (id, receipt_no, invoice_id, amount_fils, method, reference, paid_at, notes, recorded_by, voided_at, voided_by, void_reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE amount_fils = VALUES(amount_fils), method = VALUES(method),
         reference = VALUES(reference), paid_at = VALUES(paid_at), notes = VALUES(notes),
         voided_at = VALUES(voided_at), voided_by = VALUES(voided_by), void_reason = VALUES(void_reason)`,
      [
        p.id, p.receiptNo, p.invoiceId, p.amountFils, p.method, this.opt(p.reference), p.paidAt,
        this.opt(p.notes), p.recordedBy, this.dt(p.voidedAt), this.opt(p.voidedBy),
        this.opt(p.voidReason), this.dt(p.createdAt) ?? this.utcNowMs(),
      ],
    );
  }

  async listCreditNotes(): Promise<CreditNote[]> {
    const [rows] = await this.pool.query('SELECT * FROM internal_credit_notes');
    return (rows as any[]).map((r) => this.mapCreditNote(r));
  }
  async listCreditNotesByInvoice(invoiceId: string): Promise<CreditNote[]> {
    const [rows] = await this.pool.query(
      'SELECT * FROM internal_credit_notes WHERE invoice_id = ?',
      [invoiceId],
    );
    return (rows as any[]).map((r) => this.mapCreditNote(r));
  }
  async putCreditNote(c: CreditNote): Promise<void> {
    await this.pool.query(
      `INSERT INTO internal_credit_notes
        (id, number, invoice_id, customer_id, status, locale, issue_date, reason, description, vat_rate_bp, net_fils, vat_fils, total_fils, issued_by, voided_at, voided_by, void_reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE status = VALUES(status), reason = VALUES(reason),
         description = VALUES(description), vat_rate_bp = VALUES(vat_rate_bp), net_fils = VALUES(net_fils),
         vat_fils = VALUES(vat_fils), total_fils = VALUES(total_fils), voided_at = VALUES(voided_at),
         voided_by = VALUES(voided_by), void_reason = VALUES(void_reason)`,
      [
        c.id, c.number, c.invoiceId, c.customerId, c.status, c.locale, c.issueDate, c.reason,
        c.description, c.vatRateBp, c.netFils, c.vatFils, c.totalFils, c.issuedBy,
        this.dt(c.voidedAt), this.opt(c.voidedBy), this.opt(c.voidReason),
        this.dt(c.createdAt) ?? this.utcNowMs(),
      ],
    );
  }

  async reassignCustomer(fromCustomerId: string, toCustomerId: string): Promise<void> {
    await this.pool.query('UPDATE internal_quotations SET customer_id = ? WHERE customer_id = ?', [toCustomerId, fromCustomerId]);
    await this.pool.query('UPDATE internal_invoices SET customer_id = ? WHERE customer_id = ?', [toCustomerId, fromCustomerId]);
    await this.pool.query('UPDATE internal_credit_notes SET customer_id = ? WHERE customer_id = ?', [toCustomerId, fromCustomerId]);
  }
}

const gBillingStore = globalThis as unknown as { __fortivaBillingRepository?: BillingRepository };

export function getBillingRepository(): BillingRepository {
  if (gBillingStore.__fortivaBillingRepository) return gBillingStore.__fortivaBillingRepository;
  gBillingStore.__fortivaBillingRepository =
    (process.env.INTERNAL_DB || 'memory').toLowerCase() === 'mysql'
      ? new MySqlBillingRepository()
      : new InMemoryBillingRepository();
  return gBillingStore.__fortivaBillingRepository;
}
