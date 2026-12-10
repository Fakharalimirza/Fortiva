// Billing domain types + pure money/VAT rules (Phase 10).
// Client-safe: no server imports. Money is integer fils (1 AED = 100 fils);
// quantities are milli-units (quantity × 1000); VAT rates are basis points
// (500 = 5%). Rounding is half-up per line; document totals are the sum of
// rounded lines — never recomputed from a document subtotal.

export const QUOTATION_STATUSES = ['draft', 'sent', 'accepted', 'declined', 'expired', 'void'] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export const INVOICE_STATUSES = ['draft', 'issued', 'paid', 'void'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const CREDIT_NOTE_STATUSES = ['issued', 'void'] as const;
export type CreditNoteStatus = (typeof CREDIT_NOTE_STATUSES)[number];

export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'card', 'cheque', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type BillingLineInput = {
  description: string;
  quantityMilli: number;
  unitPriceFils: number;
  discountFils: number;
  vatRateBp: number;
};

export type BillingLine = BillingLineInput & {
  grossFils: number;
  netFils: number;
  vatFils: number;
  totalFils: number;
};

export type BillingTotals = {
  subtotalFils: number;
  discountFils: number;
  vatFils: number;
  totalFils: number;
};

export type PartySnapshot = {
  name: string;
  address?: string;
  trn?: string;
  email?: string;
  phone?: string;
};

export type Quotation = {
  id: string;
  number: string;
  customerId: string;
  requestId?: string;
  status: QuotationStatus;
  locale: 'en' | 'ar';
  currency: string;
  issueDate: string;
  validUntil: string;
  sentAt?: string;
  acceptedAt?: string;
  declinedAt?: string;
  expiredAt?: string;
  voidedAt?: string;
  voidReason?: string;
  responseName?: string;
  responseNote?: string;
  revisionOfId?: string;
  convertedInvoiceId?: string;
  customer: PartySnapshot;
  seller: PartySnapshot;
  notes?: string;
  terms?: string;
  lines: BillingLine[];
  totals: BillingTotals;
  createdBy: string;
  updatedBy?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type Invoice = {
  id: string;
  /** NULL until issued. */
  number?: string;
  customerId: string;
  requestId?: string;
  quotationId?: string;
  status: InvoiceStatus;
  locale: 'en' | 'ar';
  currency: string;
  issueDate: string;
  /** Optional (blank by default) — see Phase 10b. */
  dueDate?: string;
  supplyDate?: string;
  sentAt?: string;
  paidAt?: string;
  voidedAt?: string;
  voidReason?: string;
  customer: PartySnapshot;
  seller: PartySnapshot;
  notes?: string;
  terms?: string;
  lines: BillingLine[];
  totals: BillingTotals;
  createdBy: string;
  updatedBy?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type BillingPayment = {
  id: string;
  receiptNo: string;
  invoiceId: string;
  amountFils: number;
  method: PaymentMethod;
  reference?: string;
  paidAt: string;
  notes?: string;
  recordedBy: string;
  voidedAt?: string;
  voidedBy?: string;
  voidReason?: string;
  createdAt: string;
};

export type CreditNote = {
  id: string;
  number: string;
  invoiceId: string;
  customerId: string;
  status: CreditNoteStatus;
  locale: 'en' | 'ar';
  issueDate: string;
  reason: string;
  description: string;
  vatRateBp: number;
  netFils: number;
  vatFils: number;
  totalFils: number;
  issuedBy: string;
  voidedAt?: string;
  voidedBy?: string;
  voidReason?: string;
  createdAt: string;
};

/** Derived invoice display state (never stored). */
export type InvoiceDisplayStatus =
  | 'draft'
  | 'issued'
  | 'partially_paid'
  | 'overdue'
  | 'paid'
  | 'credited'
  | 'void';

export const MAX_DOCUMENT_TOTAL_FILS = 10_000_000 * 100;
export const MAX_UNIT_PRICE_FILS = 9_999_999 * 100;

// ---------------------------------------------------------------------------
// Money / quantity parsing (string input from forms → integer storage)
// ---------------------------------------------------------------------------

/** "1.005" → 1005 milli. Accepts up to 3 decimals, half-up beyond that. */
export function quantityToMilli(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  const milliFrac = Number((frac + '000').slice(0, 3) || '0');
  const roundUp = frac.length > 3 && Number(frac[3]) >= 5 ? 1 : 0;
  const milli = Number(whole) * 1000 + milliFrac + roundUp;
  return Number.isSafeInteger(milli) && milli > 0 ? milli : null;
}

/** "525.50" AED → 52550 fils. Accepts up to 2 decimals, half-up beyond that. */
export function dirhamsToFils(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  const filsFrac = Number((frac + '00').slice(0, 2) || '0');
  const roundUp = frac.length > 2 && Number(frac[2]) >= 5 ? 1 : 0;
  const fils = Number(whole) * 100 + filsFrac + roundUp;
  return Number.isSafeInteger(fils) && fils >= 0 ? fils : null;
}

export function filsToDirhams(fils: number): string {
  const sign = fils < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(fils));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** Display: AED 1,102.50 (en) / ١٬١٠٢٫٥٠ د.إ handled by Intl for ar labels. */
export function formatMoney(fils: number, locale: string): string {
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-AE' : 'en-AE', {
    style: 'currency',
    currency: 'AED',
    minimumFractionDigits: 2,
  }).format(fils / 100);
}

// ---------------------------------------------------------------------------
// Line / document math (half-up, integer intermediates via BigInt)
// ---------------------------------------------------------------------------

function divRoundHalfUp(numerator: bigint, denominator: bigint): number {
  const two = BigInt(2);
  return Number((numerator * two + denominator) / (denominator * two));
}

export function computeLine(input: BillingLineInput): BillingLine {
  const grossFils = divRoundHalfUp(
    BigInt(input.quantityMilli) * BigInt(input.unitPriceFils),
    BigInt(1000),
  );
  const netFils = grossFils - input.discountFils;
  const vatFils = divRoundHalfUp(BigInt(netFils) * BigInt(input.vatRateBp), BigInt(10000));
  return {
    ...input,
    grossFils,
    netFils,
    vatFils,
    totalFils: netFils + vatFils,
  };
}

export function computeDocument(lines: BillingLineInput[]): BillingTotals {
  const computed = lines.map(computeLine);
  return {
    subtotalFils: computed.reduce((sum, line) => sum + line.grossFils, 0),
    discountFils: computed.reduce((sum, line) => sum + line.discountFils, 0),
    vatFils: computed.reduce((sum, line) => sum + line.vatFils, 0),
    totalFils: computed.reduce((sum, line) => sum + line.totalFils, 0),
  };
}

/** Returns validation error codes; empty array = valid. */
export function validateLines(lines: BillingLineInput[]): string[] {
  const errors: string[] = [];
  if (lines.length === 0) errors.push('no_lines');
  if (lines.length > 50) errors.push('too_many_lines');
  for (const line of lines) {
    if (!line.description.trim()) errors.push('line_description');
    if (!Number.isSafeInteger(line.quantityMilli) || line.quantityMilli <= 0)
      errors.push('line_quantity');
    if (!Number.isSafeInteger(line.unitPriceFils) || line.unitPriceFils < 0)
      errors.push('line_price');
    if (line.unitPriceFils > MAX_UNIT_PRICE_FILS) errors.push('line_price_too_large');
    if (!Number.isSafeInteger(line.discountFils) || line.discountFils < 0)
      errors.push('line_discount');
    if (![0, 500].includes(line.vatRateBp)) errors.push('line_vat_rate');
    const gross = divRoundHalfUp(
      BigInt(Math.max(0, line.quantityMilli)) * BigInt(Math.max(0, line.unitPriceFils)),
      BigInt(1000),
    );
    if (line.discountFils > gross) errors.push('line_discount_exceeds_gross');
  }
  if (computeDocument(lines.filter((l) => Number.isSafeInteger(l.quantityMilli))).totalFils > MAX_DOCUMENT_TOTAL_FILS)
    errors.push('document_too_large');
  return [...new Set(errors)];
}

// ---------------------------------------------------------------------------
// Dates (Asia/Dubai calendar dates, YYYY-MM-DD)
// ---------------------------------------------------------------------------

export function todayDubai(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dubai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1) + days * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function isDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

export function daysBetween(from: string, to: string): number {
  const parse = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, (m ?? 1) - 1, d ?? 1);
  };
  return Math.round((parse(to) - parse(from)) / 86_400_000);
}

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

export function isValidTrn(value: string): boolean {
  return /^\d{15}$/.test(value.replace(/\s/g, ''));
}

export function isValidEmailAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

// ---------------------------------------------------------------------------
// Status / balance rules
// ---------------------------------------------------------------------------

export function canEditQuotation(status: QuotationStatus): boolean {
  return status === 'draft';
}

export function canEditInvoice(status: InvoiceStatus): boolean {
  return status === 'draft';
}

export function effectiveInvoiceState(input: {
  status: InvoiceStatus;
  totalFils: number;
  paidFils: number;
  creditedFils: number;
  /** Optional: invoices without a due date never become overdue. */
  dueDate?: string;
  today: string;
}): InvoiceDisplayStatus {
  if (input.status === 'draft') return 'draft';
  if (input.status === 'void') return 'void';
  const balance = input.totalFils - input.paidFils - input.creditedFils;
  if (balance <= 0) {
    return input.paidFils >= input.totalFils && input.totalFils > 0 ? 'paid' : 'credited';
  }
  if (input.paidFils > 0) return 'partially_paid';
  if (input.dueDate && input.dueDate < input.today) return 'overdue';
  return 'issued';
}

/** Reminder attention category for manual reminders. */
export type ReminderCategory =
  | 'quote_awaiting_response'
  | 'quote_expiring'
  | 'invoice_overdue'
  | 'invoice_due_soon'
  | 'none';

export function quoteReminderCategory(quote: Quotation, today: string): ReminderCategory {
  if (quote.status !== 'sent') return 'none';
  if (quote.validUntil < today) return 'none'; // lazily expired before this is called
  return daysBetween(today, quote.validUntil) <= 3 ? 'quote_expiring' : 'quote_awaiting_response';
}

export function invoiceReminderCategory(
  display: InvoiceDisplayStatus,
  dueDate: string | undefined,
  today: string,
): ReminderCategory {
  if (display === 'overdue') return 'invoice_overdue';
  if (
    (display === 'issued' || display === 'partially_paid') &&
    dueDate &&
    daysBetween(today, dueDate) <= 3
  )
    return 'invoice_due_soon';
  return 'none';
}

export function formatDocumentNumber(prefix: string, date: string, seq: number): string {
  const year = date.slice(0, 4);
  return `${prefix}-${year}-${String(seq).padStart(5, '0')}`;
}
