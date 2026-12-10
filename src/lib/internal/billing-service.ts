// Billing service layer (Phase 10): quotations → invoices → payments/credit
// notes. Owner decisions baked in:
//  - quote accept/decline is STAFF-ONLY (customer is notified by email);
//  - customer email is REQUIRED to send a quote or issue/send an invoice;
//  - reminders are MANUAL only, with attention categories for filtering;
//  - VAT is chosen per line (0% or 5%); prices are VAT-exclusive AED fils.
// Every mutation: validate → optimistic version → persist → audit →
// best-effort email. Emails never fail the mutation.

import { randomUUID } from 'crypto';
import { numberSetting, type SettingsValues } from '../settings';
import type { InternalCustomer } from './types';
import { getInternalRepository } from './repository';
import { getBillingRepository } from './billing-repository';
import { getSettingsValues } from './settings-service';
import { sendBillingEmail } from './billing-notify';
import { createBillingToken, publicDocumentUrl } from './billing/links';
import {
  addDays,
  computeDocument,
  computeLine,
  effectiveInvoiceState,
  filsToDirhams,
  formatDocumentNumber,
  invoiceReminderCategory,
  isDateString,
  isValidEmailAddress,
  isValidTrn,
  quoteReminderCategory,
  todayDubai,
  validateLines,
  type BillingLine,
  type BillingLineInput,
  type BillingPayment,
  type CreditNote,
  type Invoice,
  type InvoiceDisplayStatus,
  type PartySnapshot,
  type PaymentMethod,
  type Quotation,
  type ReminderCategory,
} from './billing/rules';
import type { PublicBillingSummary } from './types';

const billingRepo = getBillingRepository();
const repo = getInternalRepository();
const now = () => new Date().toISOString();

export type BillingReason =
  | 'not_found'
  | 'conflict'
  | 'validation'
  | 'invalid_transition'
  | 'locked'
  | 'forbidden'
  | 'missing_email'
  | 'missing_seller_trn'
  | 'missing_address'
  | 'overpayment'
  | 'already_converted'
  | 'failed';

export type InvoiceView = Invoice & {
  paidFils: number;
  creditedFils: number;
  balanceFils: number;
  displayStatus: InvoiceDisplayStatus;
  reminderCategory: ReminderCategory;
};

export type QuotationView = Quotation & { reminderCategory: ReminderCategory };

// ---------------------------------------------------------------------------
// Snapshots
// ---------------------------------------------------------------------------

function sellerParty(values: SettingsValues, locale: 'en' | 'ar'): PartySnapshot {
  const legal = locale === 'ar' ? values.legal_name_ar || values.legal_name_en : values.legal_name_en;
  const address = locale === 'ar' ? values.address_ar || values.address_en : values.address_en;
  return {
    name: legal || values.company_name_en,
    address: address || undefined,
    trn: values.trn || undefined,
    email: values.email || undefined,
    phone: values.phone || undefined,
  };
}

function customerParty(customer: InternalCustomer): PartySnapshot {
  return {
    name: customer.name,
    address: customer.billingAddress || undefined,
    trn: customer.trn || undefined,
    email: customer.email || undefined,
    phone: customer.phone || undefined,
  };
}

async function assertBillableCustomer(id: string): Promise<InternalCustomer | null> {
  const customer = await repo.getCustomer(id);
  if (!customer) return null;
  if (customer.status === 'archived' || customer.mergedIntoId) return null;
  return customer;
}

// ---------------------------------------------------------------------------
// Lazy quotation expiry
// ---------------------------------------------------------------------------

async function expireIfNeeded(quote: Quotation): Promise<Quotation> {
  if (quote.status === 'sent' && quote.validUntil < todayDubai()) {
    const expired: Quotation = {
      ...quote,
      status: 'expired',
      expiredAt: now(),
      updatedAt: now(),
      version: quote.version + 1,
    };
    await billingRepo.putQuotation(expired);
    await repo.insertAudit({
      entityType: 'quotation',
      entityId: quote.id,
      action: 'quotation_expired',
      actor: 'system',
      detail: quote.number,
    });
    return expired;
  }
  return quote;
}

async function expireAll(quotes: Quotation[]): Promise<Quotation[]> {
  const out: Quotation[] = [];
  for (const quote of quotes) out.push(await expireIfNeeded(quote));
  return out;
}

// ---------------------------------------------------------------------------
// Views / balances
// ---------------------------------------------------------------------------

function toQuotationView(quote: Quotation): QuotationView {
  return { ...quote, reminderCategory: quoteReminderCategory(quote, todayDubai()) };
}

async function toInvoiceView(invoice: Invoice): Promise<InvoiceView> {
  const [payments, credits] = await Promise.all([
    billingRepo.listPaymentsByInvoice(invoice.id),
    billingRepo.listCreditNotesByInvoice(invoice.id),
  ]);
  const paidFils = payments.filter((p) => !p.voidedAt).reduce((s, p) => s + p.amountFils, 0);
  const creditedFils = credits.filter((c) => c.status === 'issued').reduce((s, c) => s + c.totalFils, 0);
  const today = todayDubai();
  const displayStatus = effectiveInvoiceState({
    status: invoice.status,
    totalFils: invoice.totals.totalFils,
    paidFils,
    creditedFils,
    dueDate: invoice.dueDate,
    today,
  });
  return {
    ...invoice,
    paidFils,
    creditedFils,
    balanceFils: invoice.totals.totalFils - paidFils - creditedFils,
    displayStatus,
    reminderCategory: invoiceReminderCategory(displayStatus, invoice.dueDate, today),
  };
}

async function recomputeInvoicePaidStatus(invoice: Invoice): Promise<Invoice> {
  if (invoice.status !== 'issued' && invoice.status !== 'paid') return invoice;
  const view = await toInvoiceView({ ...invoice, status: 'issued' });
  const next: Invoice = {
    ...invoice,
    status: view.balanceFils <= 0 && view.paidFils > 0 ? 'paid' : 'issued',
    paidAt: view.balanceFils <= 0 && view.paidFils > 0 ? (invoice.paidAt ?? now()) : undefined,
    updatedAt: now(),
    version: invoice.version + 1,
  };
  await billingRepo.putInvoice(next);
  return next;
}

// ---------------------------------------------------------------------------
// Quotations
// ---------------------------------------------------------------------------

export async function listQuotations(): Promise<QuotationView[]> {
  const quotes = await expireAll(await billingRepo.listQuotations());
  return quotes.map(toQuotationView).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getQuotation(id: string): Promise<QuotationView | null> {
  const quote = await billingRepo.getQuotation(id);
  if (!quote) return null;
  return toQuotationView(await expireIfNeeded(quote));
}

export type CreateQuotationInput = {
  customerId: string;
  requestId?: string;
  lines: BillingLineInput[];
  locale?: 'en' | 'ar';
  issueDate?: string;
  validUntil?: string;
  notes?: string;
  terms?: string;
  actor: string;
};

export async function createQuotation(
  input: CreateQuotationInput,
): Promise<{ ok: true; quotation: Quotation } | { ok: false; reason: BillingReason }> {
  const customer = await assertBillableCustomer(input.customerId);
  if (!customer) return { ok: false, reason: 'validation' };
  if (validateLines(input.lines).length > 0) return { ok: false, reason: 'validation' };

  const values = await getSettingsValues();
  const locale = input.locale ?? customer.preferredLocale ?? 'en';
  const issueDate = input.issueDate && isDateString(input.issueDate) ? input.issueDate : todayDubai();
  const validityDays = numberSetting(values, 'quote_validity_days', 14);
  const validUntil =
    input.validUntil && isDateString(input.validUntil) && input.validUntil >= issueDate
      ? input.validUntil
      : addDays(issueDate, Math.max(1, validityDays));
  const seq = await repo.nextSequence(`QUO-${issueDate.slice(0, 4)}`);
  const lines = input.lines.map(computeLine);
  const quote: Quotation = {
    id: randomUUID(),
    number: formatDocumentNumber('QUO', issueDate, seq),
    customerId: customer.id,
    requestId: input.requestId || undefined,
    status: 'draft',
    locale,
    currency: values.currency_code || 'AED',
    issueDate,
    validUntil,
    customer: customerParty(customer),
    seller: sellerParty(values, locale),
    notes: input.notes || undefined,
    terms: input.terms || undefined,
    lines,
    totals: computeDocument(input.lines),
    createdBy: input.actor,
    updatedBy: input.actor,
    version: 1,
    createdAt: now(),
    updatedAt: now(),
  };
  await billingRepo.putQuotation(quote);
  await repo.insertAudit({
    entityType: 'quotation',
    entityId: quote.id,
    action: 'quotation_created',
    actor: input.actor,
    detail: `${quote.number} · ${quote.totals.totalFils} fils`,
  });
  return { ok: true, quotation: quote };
}

function refreshSnapshots(
  doc: Quotation | Invoice,
  customer: InternalCustomer,
  values: SettingsValues,
): Quotation | Invoice {
  return {
    ...doc,
    customer: customerParty(customer),
    seller: sellerParty(values, doc.locale),
  };
}

export async function updateQuotation(input: {
  id: string;
  version: number;
  lines: BillingLineInput[];
  issueDate?: string;
  validUntil?: string;
  notes?: string;
  terms?: string;
  actor: string;
}): Promise<{ ok: true; quotation: Quotation } | { ok: false; reason: BillingReason }> {
  const quote = await billingRepo.getQuotation(input.id);
  if (!quote) return { ok: false, reason: 'not_found' };
  if (quote.version !== input.version) return { ok: false, reason: 'conflict' };
  if (quote.status !== 'draft') return { ok: false, reason: 'locked' };
  if (validateLines(input.lines).length > 0) return { ok: false, reason: 'validation' };

  const customer = await repo.getCustomer(quote.customerId);
  const values = await getSettingsValues();
  const issueDate =
    input.issueDate && isDateString(input.issueDate) ? input.issueDate : quote.issueDate;
  const validUntil =
    input.validUntil && isDateString(input.validUntil) && input.validUntil >= issueDate
      ? input.validUntil
      : quote.validUntil;
  const next: Quotation = {
    ...quote,
    issueDate,
    validUntil,
    notes: input.notes ?? quote.notes,
    terms: input.terms ?? quote.terms,
    lines: input.lines.map(computeLine),
    totals: computeDocument(input.lines),
    updatedBy: input.actor,
    updatedAt: now(),
    version: quote.version + 1,
  };
  const saved = customer ? (refreshSnapshots(next, customer, values) as Quotation) : next;
  await billingRepo.putQuotation(saved);
  await repo.insertAudit({
    entityType: 'quotation',
    entityId: quote.id,
    action: 'quotation_updated',
    actor: input.actor,
    detail: quote.number,
  });
  return { ok: true, quotation: saved };
}

export async function sendQuotation(input: {
  id: string;
  version: number;
  actor: string;
  locale?: string;
}): Promise<{ ok: true; quotation: Quotation; emailed: boolean } | { ok: false; reason: BillingReason }> {
  const existing = await billingRepo.getQuotation(input.id);
  if (!existing) return { ok: false, reason: 'not_found' };
  const quote = await expireIfNeeded(existing);
  if (quote.version !== input.version) return { ok: false, reason: 'conflict' };
  if (quote.status !== 'draft' && quote.status !== 'expired')
    return { ok: false, reason: 'invalid_transition' };
  if (quote.lines.length === 0) return { ok: false, reason: 'validation' };

  const customer = await repo.getCustomer(quote.customerId);
  const values = await getSettingsValues();
  const email = customer?.email?.trim() ?? quote.customer.email?.trim() ?? '';
  // Owner decision: customer email is required for invoicing/sending.
  if (!isValidEmailAddress(email)) return { ok: false, reason: 'missing_email' };

  const today = todayDubai();
  const validityDays = numberSetting(values, 'quote_validity_days', 14);
  const wasExpired = quote.status === 'expired';
  const next: Quotation = {
    ...quote,
    status: 'sent',
    sentAt: now(),
    expiredAt: undefined,
    validUntil: wasExpired ? addDays(today, Math.max(1, validityDays)) : quote.validUntil,
    updatedBy: input.actor,
    updatedAt: now(),
    version: quote.version + 1,
    ...(customer
      ? {
          customer: { ...customerParty(customer), email },
          seller: sellerParty(values, quote.locale),
        }
      : { customer: { ...quote.customer, email } }),
  };
  await billingRepo.putQuotation(next);
  await repo.insertAudit({
    entityType: 'quotation',
    entityId: quote.id,
    action: 'quotation_sent',
    actor: input.actor,
    detail: `${quote.number} · email=${email}`,
  });
  const token = createBillingToken('q', quote.id);
  const emailed = await sendBillingEmail({
    to: email,
    subject: `Quotation ${quote.number} from Fortiva`,
    heading: `Quotation ${quote.number}`,
    lines: [
      `Dear ${next.customer.name},`,
      `Total: AED ${filsToDirhams(next.totals.totalFils)} (incl. VAT AED ${filsToDirhams(next.totals.vatFils)}).`,
      `Valid until ${next.validUntil}. Please contact us to confirm — our team will follow up with you.`,
      `عرض سعر ${quote.number} — المجموع ${filsToDirhams(next.totals.totalFils)} درهم، صالح حتى ${next.validUntil}.`,
    ],
    linkLabel: 'View quotation / عرض السعر',
    linkUrl: publicDocumentUrl(input.locale ?? quote.locale, token),
  });
  return { ok: true, quotation: next, emailed };
}

/** STAFF-ONLY quote response (owner decision): no customer accept/decline UI. */
export async function markQuotationResponse(input: {
  id: string;
  version: number;
  accepted: boolean;
  responseName?: string;
  responseNote?: string;
  actor: string;
}): Promise<{ ok: true; quotation: Quotation; emailed: boolean } | { ok: false; reason: BillingReason }> {
  const existing = await billingRepo.getQuotation(input.id);
  if (!existing) return { ok: false, reason: 'not_found' };
  const quote = await expireIfNeeded(existing);
  if (quote.version !== input.version) return { ok: false, reason: 'conflict' };
  if (quote.status !== 'sent') return { ok: false, reason: 'invalid_transition' };

  const stamp = now();
  const next: Quotation = {
    ...quote,
    status: input.accepted ? 'accepted' : 'declined',
    acceptedAt: input.accepted ? stamp : undefined,
    declinedAt: input.accepted ? undefined : stamp,
    responseName: input.responseName || undefined,
    responseNote: input.responseNote || undefined,
    updatedBy: input.actor,
    updatedAt: stamp,
    version: quote.version + 1,
  };
  await billingRepo.putQuotation(next);
  await repo.insertAudit({
    entityType: 'quotation',
    entityId: quote.id,
    action: input.accepted ? 'quotation_accepted' : 'quotation_declined',
    actor: input.actor,
    detail: `${quote.number}${input.responseName ? ` · ${input.responseName}` : ''}`,
  });
  const emailed = await sendBillingEmail({
    to: next.customer.email,
    subject: `Quotation ${quote.number} ${input.accepted ? 'accepted' : 'declined'}`,
    heading: `Quotation ${quote.number} — ${input.accepted ? 'Accepted' : 'Declined'}`,
    lines: [
      `Dear ${next.customer.name}, your quotation ${quote.number} has been marked ${input.accepted ? 'accepted' : 'declined'} by our team${input.responseName ? ` (${input.responseName})` : ''}.`,
      input.responseNote ?? '',
      `تم ${input.accepted ? 'قبول' : 'رفض'} عرض السعر ${quote.number}.`,
    ].filter(Boolean),
  });
  return { ok: true, quotation: next, emailed };
}

export async function voidQuotation(input: {
  id: string;
  version: number;
  reason: string;
  actor: string;
}): Promise<{ ok: true; quotation: Quotation } | { ok: false; reason: BillingReason }> {
  const quote = await billingRepo.getQuotation(input.id);
  if (!quote) return { ok: false, reason: 'not_found' };
  if (quote.version !== input.version) return { ok: false, reason: 'conflict' };
  if (quote.status === 'void') return { ok: false, reason: 'invalid_transition' };
  if (quote.convertedInvoiceId) return { ok: false, reason: 'locked' };
  if (!input.reason.trim()) return { ok: false, reason: 'validation' };
  const next: Quotation = {
    ...quote,
    status: 'void',
    voidedAt: now(),
    voidReason: input.reason.trim(),
    updatedBy: input.actor,
    updatedAt: now(),
    version: quote.version + 1,
  };
  await billingRepo.putQuotation(next);
  await repo.insertAudit({
    entityType: 'quotation',
    entityId: quote.id,
    action: 'quotation_voided',
    actor: input.actor,
    detail: `${quote.number} · ${input.reason.trim()}`,
  });
  return { ok: true, quotation: next };
}

export async function duplicateQuotation(input: {
  id: string;
  actor: string;
}): Promise<{ ok: true; quotation: Quotation } | { ok: false; reason: BillingReason }> {
  const source = await billingRepo.getQuotation(input.id);
  if (!source) return { ok: false, reason: 'not_found' };
  const created = await createQuotation({
    customerId: source.customerId,
    requestId: source.requestId,
    lines: source.lines.map((l) => ({
      description: l.description,
      quantityMilli: l.quantityMilli,
      unitPriceFils: l.unitPriceFils,
      discountFils: l.discountFils,
      vatRateBp: l.vatRateBp,
    })),
    locale: source.locale,
    notes: source.notes,
    terms: source.terms,
    actor: input.actor,
  });
  if (!created.ok) return created;
  const revision: Quotation = {
    ...created.quotation,
    revisionOfId: source.id,
    updatedAt: now(),
  };
  await billingRepo.putQuotation(revision);
  return { ok: true, quotation: revision };
}

export async function convertQuotationToInvoice(input: {
  id: string;
  version: number;
  actor: string;
}): Promise<{ ok: true; invoice: Invoice } | { ok: false; reason: BillingReason }> {
  const existing = await billingRepo.getQuotation(input.id);
  if (!existing) return { ok: false, reason: 'not_found' };
  const quote = await expireIfNeeded(existing);
  if (quote.version !== input.version) return { ok: false, reason: 'conflict' };
  if (quote.convertedInvoiceId) return { ok: false, reason: 'already_converted' };
  if (quote.status !== 'accepted') return { ok: false, reason: 'invalid_transition' };

  const today = todayDubai();
  const stamp = now();
  const invoice: Invoice = {
    id: randomUUID(),
    customerId: quote.customerId,
    requestId: quote.requestId,
    quotationId: quote.id,
    status: 'draft',
    locale: quote.locale,
    currency: quote.currency,
    issueDate: today,
    // Due/supply dates are optional and blank by default (Phase 10b).
    customer: quote.customer,
    seller: quote.seller,
    notes: quote.notes,
    terms: quote.terms,
    lines: quote.lines.map((l) => computeLine(l)),
    totals: quote.totals,
    createdBy: input.actor,
    updatedBy: input.actor,
    version: 1,
    createdAt: stamp,
    updatedAt: stamp,
  };
  await billingRepo.putInvoice(invoice);
  const converted: Quotation = {
    ...quote,
    convertedInvoiceId: invoice.id,
    updatedBy: input.actor,
    updatedAt: stamp,
    version: quote.version + 1,
  };
  await billingRepo.putQuotation(converted);
  await repo.insertAudit({
    entityType: 'quotation',
    entityId: quote.id,
    action: 'quotation_converted',
    actor: input.actor,
    detail: `${quote.number} -> invoice ${invoice.id}`,
  });
  await repo.insertAudit({
    entityType: 'invoice',
    entityId: invoice.id,
    action: 'invoice_created',
    actor: input.actor,
    detail: `from quotation ${quote.number}`,
  });
  return { ok: true, invoice };
}

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

export async function listInvoices(): Promise<InvoiceView[]> {
  const invoices = await billingRepo.listInvoices();
  const views = await Promise.all(invoices.map(toInvoiceView));
  return views.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getInvoice(id: string): Promise<InvoiceView | null> {
  const invoice = await billingRepo.getInvoice(id);
  if (!invoice) return null;
  return toInvoiceView(invoice);
}

export type CreateInvoiceInput = {
  customerId: string;
  requestId?: string;
  quotationId?: string;
  lines: BillingLineInput[];
  locale?: 'en' | 'ar';
  issueDate?: string;
  dueDate?: string;
  supplyDate?: string;
  notes?: string;
  terms?: string;
  actor: string;
};

export async function createInvoice(
  input: CreateInvoiceInput,
): Promise<{ ok: true; invoice: Invoice } | { ok: false; reason: BillingReason }> {
  const customer = await assertBillableCustomer(input.customerId);
  if (!customer) return { ok: false, reason: 'validation' };
  if (validateLines(input.lines).length > 0) return { ok: false, reason: 'validation' };

  const values = await getSettingsValues();
  const locale = input.locale ?? customer.preferredLocale ?? 'en';
  const issueDate = input.issueDate && isDateString(input.issueDate) ? input.issueDate : todayDubai();
  // Due/supply dates are optional: blank stays blank (Phase 10b).
  const dueDate =
    input.dueDate && isDateString(input.dueDate) && input.dueDate >= issueDate
      ? input.dueDate
      : undefined;
  const invoice: Invoice = {
    id: randomUUID(),
    customerId: customer.id,
    requestId: input.requestId || undefined,
    quotationId: input.quotationId || undefined,
    status: 'draft',
    locale,
    currency: values.currency_code || 'AED',
    issueDate,
    dueDate,
    supplyDate: input.supplyDate && isDateString(input.supplyDate) ? input.supplyDate : undefined,
    customer: customerParty(customer),
    seller: sellerParty(values, locale),
    notes: input.notes || undefined,
    terms: input.terms || undefined,
    lines: input.lines.map(computeLine),
    totals: computeDocument(input.lines),
    createdBy: input.actor,
    updatedBy: input.actor,
    version: 1,
    createdAt: now(),
    updatedAt: now(),
  };
  if (input.quotationId) {
    const existing = (await billingRepo.listInvoices()).find((i) => i.quotationId === input.quotationId);
    if (existing) return { ok: false, reason: 'already_converted' };
  }
  await billingRepo.putInvoice(invoice);
  await repo.insertAudit({
    entityType: 'invoice',
    entityId: invoice.id,
    action: 'invoice_created',
    actor: input.actor,
    detail: `draft · ${invoice.totals.totalFils} fils`,
  });
  return { ok: true, invoice };
}

export async function updateInvoice(input: {
  id: string;
  version: number;
  lines: BillingLineInput[];
  issueDate?: string;
  dueDate?: string;
  supplyDate?: string;
  notes?: string;
  terms?: string;
  actor: string;
}): Promise<{ ok: true; invoice: Invoice } | { ok: false; reason: BillingReason }> {
  const invoice = await billingRepo.getInvoice(input.id);
  if (!invoice) return { ok: false, reason: 'not_found' };
  if (invoice.version !== input.version) return { ok: false, reason: 'conflict' };
  if (invoice.status !== 'draft') return { ok: false, reason: 'locked' };
  if (validateLines(input.lines).length > 0) return { ok: false, reason: 'validation' };
  const issueDate =
    input.issueDate && isDateString(input.issueDate) ? input.issueDate : invoice.issueDate;
  // '' clears the date; undefined keeps the stored value.
  const dueDate =
    input.dueDate === ''
      ? undefined
      : input.dueDate && isDateString(input.dueDate)
        ? input.dueDate
        : invoice.dueDate;
  if (dueDate && dueDate < issueDate) return { ok: false, reason: 'validation' };
  const supplyDate =
    input.supplyDate === ''
      ? undefined
      : input.supplyDate && isDateString(input.supplyDate)
        ? input.supplyDate
        : invoice.supplyDate;

  const customer = await repo.getCustomer(invoice.customerId);
  const values = await getSettingsValues();
  const next: Invoice = {
    ...invoice,
    issueDate,
    dueDate,
    supplyDate,
    notes: input.notes ?? invoice.notes,
    terms: input.terms ?? invoice.terms,
    lines: input.lines.map(computeLine),
    totals: computeDocument(input.lines),
    updatedBy: input.actor,
    updatedAt: now(),
    version: invoice.version + 1,
  };
  const saved = customer ? (refreshSnapshots(next, customer, values) as Invoice) : next;
  await billingRepo.putInvoice(saved);
  await repo.insertAudit({
    entityType: 'invoice',
    entityId: invoice.id,
    action: 'invoice_updated',
    actor: input.actor,
    detail: saved.number ?? 'draft',
  });
  return { ok: true, invoice: saved };
}

export async function issueInvoice(input: {
  id: string;
  version: number;
  actor: string;
  locale?: string;
}): Promise<{ ok: true; invoice: Invoice; emailed: boolean } | { ok: false; reason: BillingReason }> {
  const invoice = await billingRepo.getInvoice(input.id);
  if (!invoice) return { ok: false, reason: 'not_found' };
  if (invoice.version !== input.version) return { ok: false, reason: 'conflict' };
  if (invoice.status !== 'draft') return { ok: false, reason: 'invalid_transition' };
  if (invoice.lines.length === 0 || invoice.totals.totalFils <= 0 && invoice.totals.subtotalFils <= 0)
    return { ok: false, reason: 'validation' };

  const customer = await repo.getCustomer(invoice.customerId);
  const values = await getSettingsValues();
  const email = customer?.email?.trim() ?? invoice.customer.email?.trim() ?? '';
  // Owner decision: customer email is required for invoicing.
  if (!isValidEmailAddress(email)) return { ok: false, reason: 'missing_email' };
  const seller = sellerParty(values, invoice.locale);
  if (!seller.trn || !isValidTrn(seller.trn)) return { ok: false, reason: 'missing_seller_trn' };
  if (!seller.address) return { ok: false, reason: 'missing_address' };

  const seq = await repo.nextSequence(`INV-${invoice.issueDate.slice(0, 4)}`);
  const stamp = now();
  const next: Invoice = {
    ...invoice,
    number: formatDocumentNumber('INV', invoice.issueDate, seq),
    status: 'issued',
    sentAt: stamp,
    customer: customer ? { ...customerParty(customer), email, address: customer.billingAddress || invoice.customer.address } : { ...invoice.customer, email },
    seller,
    updatedBy: input.actor,
    updatedAt: stamp,
    version: invoice.version + 1,
  };
  await billingRepo.putInvoice(next);
  await repo.insertAudit({
    entityType: 'invoice',
    entityId: invoice.id,
    action: 'invoice_issued',
    actor: input.actor,
    detail: `${next.number} · email=${email}`,
  });
  const token = createBillingToken('i', invoice.id);
  const bankLines = [
    values.bank_name ? `Bank: ${values.bank_name}` : '',
    values.account_name ? `Account name: ${values.account_name}` : '',
    values.account_number ? `Account no.: ${values.account_number}` : '',
    values.iban ? `IBAN: ${values.iban}` : '',
    values.swift ? `SWIFT: ${values.swift}` : '',
  ].filter(Boolean);
  const emailed = await sendBillingEmail({
    to: email,
    subject: `Tax invoice ${next.number} from Fortiva`,
    heading: `Tax Invoice ${next.number}`,
    lines: [
      `Dear ${next.customer.name}, please find your tax invoice ${next.number}.`,
      `Total: AED ${filsToDirhams(next.totals.totalFils)}${next.dueDate ? ` · Due ${next.dueDate}` : ''}.`,
      ...bankLines,
      `فاتورة ضريبية ${next.number} — المجموع ${filsToDirhams(next.totals.totalFils)} درهم${next.dueDate ? `، الاستحقاق ${next.dueDate}` : ''}.`,
    ],
    linkLabel: 'View invoice / عرض الفاتورة',
    linkUrl: publicDocumentUrl(input.locale ?? invoice.locale, token),
  });
  return { ok: true, invoice: next, emailed };
}

export async function sendInvoice(input: {
  id: string;
  version: number;
  actor: string;
  locale?: string;
}): Promise<{ ok: true; invoice: Invoice; emailed: boolean } | { ok: false; reason: BillingReason }> {
  const invoice = await billingRepo.getInvoice(input.id);
  if (!invoice) return { ok: false, reason: 'not_found' };
  if (invoice.version !== input.version) return { ok: false, reason: 'conflict' };
  if (invoice.status !== 'issued' && invoice.status !== 'paid')
    return { ok: false, reason: 'invalid_transition' };
  const email = invoice.customer.email?.trim() ?? '';
  if (!isValidEmailAddress(email)) return { ok: false, reason: 'missing_email' };
  const next: Invoice = {
    ...invoice,
    sentAt: now(),
    updatedBy: input.actor,
    updatedAt: now(),
    version: invoice.version + 1,
  };
  await billingRepo.putInvoice(next);
  await repo.insertAudit({
    entityType: 'invoice',
    entityId: invoice.id,
    action: 'invoice_sent',
    actor: input.actor,
    detail: `${invoice.number ?? ''} · email=${email}`,
  });
  const view = await toInvoiceView(next);
  const token = createBillingToken('i', invoice.id);
  const emailed = await sendBillingEmail({
    to: email,
    subject: `Tax invoice ${next.number} from Fortiva`,
    heading: `Tax Invoice ${next.number}`,
    lines: [
      `Dear ${next.customer.name}, your invoice ${next.number} — balance AED ${filsToDirhams(view.balanceFils)}${next.dueDate ? `, due ${next.dueDate}` : ''}.`,
      `فاتورة ${next.number} — الرصيد المستحق ${filsToDirhams(view.balanceFils)} درهم.`,
    ],
    linkLabel: 'View invoice / عرض الفاتورة',
    linkUrl: publicDocumentUrl(input.locale ?? invoice.locale, token),
  });
  return { ok: true, invoice: next, emailed };
}

export async function voidInvoice(input: {
  id: string;
  version: number;
  reason: string;
  actor: string;
}): Promise<{ ok: true; invoice: Invoice } | { ok: false; reason: BillingReason }> {
  const invoice = await billingRepo.getInvoice(input.id);
  if (!invoice) return { ok: false, reason: 'not_found' };
  if (invoice.version !== input.version) return { ok: false, reason: 'conflict' };
  if (invoice.status === 'void') return { ok: false, reason: 'invalid_transition' };
  if (!input.reason.trim()) return { ok: false, reason: 'validation' };
  const [payments, credits] = await Promise.all([
    billingRepo.listPaymentsByInvoice(invoice.id),
    billingRepo.listCreditNotesByInvoice(invoice.id),
  ]);
  if (payments.some((p) => !p.voidedAt) || credits.some((c) => c.status === 'issued'))
    return { ok: false, reason: 'locked' };
  const next: Invoice = {
    ...invoice,
    status: 'void',
    voidedAt: now(),
    voidReason: input.reason.trim(),
    updatedBy: input.actor,
    updatedAt: now(),
    version: invoice.version + 1,
  };
  await billingRepo.putInvoice(next);
  await repo.insertAudit({
    entityType: 'invoice',
    entityId: invoice.id,
    action: 'invoice_voided',
    actor: input.actor,
    detail: `${invoice.number ?? 'draft'} · ${input.reason.trim()}`,
  });
  return { ok: true, invoice: next };
}

// ---------------------------------------------------------------------------
// Payments & credit notes
// ---------------------------------------------------------------------------

export async function recordPayment(input: {
  invoiceId: string;
  amountFils: number;
  method: PaymentMethod;
  reference?: string;
  paidAt: string;
  notes?: string;
  actor: string;
}): Promise<{ ok: true; payment: BillingPayment; invoice: InvoiceView } | { ok: false; reason: BillingReason }> {
  const invoice = await billingRepo.getInvoice(input.invoiceId);
  if (!invoice) return { ok: false, reason: 'not_found' };
  if (invoice.status !== 'issued' && invoice.status !== 'paid')
    return { ok: false, reason: 'invalid_transition' };
  if (!Number.isSafeInteger(input.amountFils) || input.amountFils <= 0)
    return { ok: false, reason: 'validation' };
  if (!isDateString(input.paidAt)) return { ok: false, reason: 'validation' };
  if (['bank_transfer', 'card', 'cheque'].includes(input.method) && !input.reference?.trim())
    return { ok: false, reason: 'validation' };

  const before = await toInvoiceView(invoice);
  if (input.amountFils > before.balanceFils) return { ok: false, reason: 'overpayment' };

  const seq = await repo.nextSequence(`RCP-${input.paidAt.slice(0, 4)}`);
  const payment: BillingPayment = {
    id: randomUUID(),
    receiptNo: formatDocumentNumber('RCP', input.paidAt, seq),
    invoiceId: invoice.id,
    amountFils: input.amountFils,
    method: input.method,
    reference: input.reference?.trim() || undefined,
    paidAt: input.paidAt,
    notes: input.notes?.trim() || undefined,
    recordedBy: input.actor,
    createdAt: now(),
  };
  await billingRepo.putPayment(payment);
  await repo.insertAudit({
    entityType: 'invoice',
    entityId: invoice.id,
    action: 'payment_recorded',
    actor: input.actor,
    detail: `${payment.receiptNo} · ${input.amountFils} fils · ${input.method}`,
  });
  const updated = await recomputeInvoicePaidStatus(invoice);
  const view = await toInvoiceView(updated);
  await sendBillingEmail({
    to: invoice.customer.email,
    subject: `Payment receipt ${payment.receiptNo}`,
    heading: `Payment received — ${payment.receiptNo}`,
    lines: [
      `Thank you. We received AED ${filsToDirhams(payment.amountFils)} for invoice ${invoice.number ?? ''} (${payment.method}).`,
      `Remaining balance: AED ${filsToDirhams(view.balanceFils)}.`,
      `تم استلام دفعة ${payment.receiptNo} بمبلغ ${filsToDirhams(payment.amountFils)} درهم. الرصيد المتبقي ${filsToDirhams(view.balanceFils)} درهم.`,
    ],
  });
  return { ok: true, payment, invoice: view };
}

export async function voidPayment(input: {
  paymentId: string;
  reason: string;
  actor: string;
}): Promise<{ ok: true; payment: BillingPayment } | { ok: false; reason: BillingReason }> {
  const payments = await billingRepo.listPayments();
  const payment = payments.find((p) => p.id === input.paymentId);
  if (!payment) return { ok: false, reason: 'not_found' };
  if (payment.voidedAt) return { ok: false, reason: 'invalid_transition' };
  if (!input.reason.trim()) return { ok: false, reason: 'validation' };
  const next: BillingPayment = {
    ...payment,
    voidedAt: now(),
    voidedBy: input.actor,
    voidReason: input.reason.trim(),
  };
  await billingRepo.putPayment(next);
  await repo.insertAudit({
    entityType: 'invoice',
    entityId: payment.invoiceId,
    action: 'payment_voided',
    actor: input.actor,
    detail: `${payment.receiptNo} · ${input.reason.trim()}`,
  });
  const invoice = await billingRepo.getInvoice(payment.invoiceId);
  if (invoice) await recomputeInvoicePaidStatus(invoice);
  return { ok: true, payment: next };
}

export async function issueCreditNote(input: {
  invoiceId: string;
  netFils: number;
  vatRateBp: number;
  description: string;
  reason: string;
  actor: string;
}): Promise<{ ok: true; creditNote: CreditNote } | { ok: false; reason: BillingReason }> {
  const invoice = await billingRepo.getInvoice(input.invoiceId);
  if (!invoice) return { ok: false, reason: 'not_found' };
  if (invoice.status !== 'issued' && invoice.status !== 'paid')
    return { ok: false, reason: 'invalid_transition' };
  if (!Number.isSafeInteger(input.netFils) || input.netFils <= 0)
    return { ok: false, reason: 'validation' };
  if (![0, 500].includes(input.vatRateBp)) return { ok: false, reason: 'validation' };
  if (!input.description.trim() || !input.reason.trim()) return { ok: false, reason: 'validation' };

  const vatFils = Math.round((input.netFils * input.vatRateBp) / 10000);
  const totalFils = input.netFils + vatFils;
  const priorCredits = (await billingRepo.listCreditNotesByInvoice(invoice.id))
    .filter((c) => c.status === 'issued')
    .reduce((s, c) => s + c.totalFils, 0);
  if (priorCredits + totalFils > invoice.totals.totalFils)
    return { ok: false, reason: 'validation' };

  const issueDate = todayDubai();
  const seq = await repo.nextSequence(`CRN-${issueDate.slice(0, 4)}`);
  const creditNote: CreditNote = {
    id: randomUUID(),
    number: formatDocumentNumber('CRN', issueDate, seq),
    invoiceId: invoice.id,
    customerId: invoice.customerId,
    status: 'issued',
    locale: invoice.locale,
    issueDate,
    reason: input.reason.trim(),
    description: input.description.trim(),
    vatRateBp: input.vatRateBp,
    netFils: input.netFils,
    vatFils,
    totalFils,
    issuedBy: input.actor,
    createdAt: now(),
  };
  await billingRepo.putCreditNote(creditNote);
  await repo.insertAudit({
    entityType: 'invoice',
    entityId: invoice.id,
    action: 'credit_note_issued',
    actor: input.actor,
    detail: `${creditNote.number} · ${totalFils} fils`,
  });
  await sendBillingEmail({
    to: invoice.customer.email,
    subject: `Credit note ${creditNote.number}`,
    heading: `Credit Note ${creditNote.number}`,
    lines: [
      `A credit note of AED ${filsToDirhams(totalFils)} was issued against invoice ${invoice.number ?? ''}.`,
      `Reason: ${creditNote.reason}`,
      `إشعار دائن ${creditNote.number} بمبلغ ${filsToDirhams(totalFils)} درهم مقابل الفاتورة ${invoice.number ?? ''}.`,
    ],
  });
  return { ok: true, creditNote };
}

export async function voidCreditNote(input: {
  id: string;
  reason: string;
  actor: string;
}): Promise<{ ok: true; creditNote: CreditNote } | { ok: false; reason: BillingReason }> {
  const notes = await billingRepo.listCreditNotes();
  const note = notes.find((c) => c.id === input.id);
  if (!note) return { ok: false, reason: 'not_found' };
  if (note.status !== 'issued') return { ok: false, reason: 'invalid_transition' };
  if (!input.reason.trim()) return { ok: false, reason: 'validation' };
  const next: CreditNote = {
    ...note,
    status: 'void',
    voidedAt: now(),
    voidedBy: input.actor,
    voidReason: input.reason.trim(),
  };
  await billingRepo.putCreditNote(next);
  await repo.insertAudit({
    entityType: 'invoice',
    entityId: note.invoiceId,
    action: 'credit_note_voided',
    actor: input.actor,
    detail: `${note.number} · ${input.reason.trim()}`,
  });
  return { ok: true, creditNote: next };
}

// ---------------------------------------------------------------------------
// Manual reminders (owner decision: manual only, categorized for filtering)
// ---------------------------------------------------------------------------

export async function sendBillingReminder(input: {
  kind: 'quotation' | 'invoice';
  id: string;
  actor: string;
  locale?: string;
}): Promise<{ ok: true; emailed: boolean; category: ReminderCategory } | { ok: false; reason: BillingReason }> {
  if (input.kind === 'quotation') {
    const quote = await getQuotation(input.id);
    if (!quote) return { ok: false, reason: 'not_found' };
    if (quote.status !== 'sent') return { ok: false, reason: 'invalid_transition' };
    const email = quote.customer.email?.trim() ?? '';
    if (!isValidEmailAddress(email)) return { ok: false, reason: 'missing_email' };
    const emailed = await sendBillingEmail({
      to: email,
      subject: `Reminder: quotation ${quote.number}`,
      heading: `Reminder — Quotation ${quote.number}`,
      lines: [
        `Dear ${quote.customer.name}, a gentle reminder about quotation ${quote.number} (AED ${filsToDirhams(quote.totals.totalFils)}), valid until ${quote.validUntil}. Please contact us to confirm.`,
        `تذكير بخصوص عرض السعر ${quote.number} الصالح حتى ${quote.validUntil}.`,
      ],
      linkLabel: 'View quotation / عرض السعر',
      linkUrl: publicDocumentUrl(input.locale ?? quote.locale, createBillingToken('q', quote.id)),
    });
    await repo.insertAudit({
      entityType: 'quotation',
      entityId: quote.id,
      action: 'billing_reminder_sent',
      actor: input.actor,
      detail: `${quote.number} · ${quote.reminderCategory} · email=${emailed}`,
    });
    return { ok: true, emailed, category: quote.reminderCategory };
  }

  const invoice = await getInvoice(input.id);
  if (!invoice) return { ok: false, reason: 'not_found' };
  if (invoice.status !== 'issued' && invoice.status !== 'paid')
    return { ok: false, reason: 'invalid_transition' };
  if (invoice.balanceFils <= 0) return { ok: false, reason: 'invalid_transition' };
  const email = invoice.customer.email?.trim() ?? '';
  if (!isValidEmailAddress(email)) return { ok: false, reason: 'missing_email' };
  const emailed = await sendBillingEmail({
    to: email,
    subject: `Reminder: invoice ${invoice.number}`,
    heading: `Reminder — Invoice ${invoice.number}`,
    lines: [
      `Dear ${invoice.customer.name}, a gentle reminder: invoice ${invoice.number} balance AED ${filsToDirhams(invoice.balanceFils)}${invoice.dueDate ? `, due ${invoice.dueDate}` : ''}.`,
      `تذكير: رصيد الفاتورة ${invoice.number} هو ${filsToDirhams(invoice.balanceFils)} درهم${invoice.dueDate ? `، الاستحقاق ${invoice.dueDate}` : ''}.`,
    ],
    linkLabel: 'View invoice / عرض الفاتورة',
    linkUrl: publicDocumentUrl(input.locale ?? invoice.locale, createBillingToken('i', invoice.id)),
  });
  await repo.insertAudit({
    entityType: 'invoice',
    entityId: invoice.id,
    action: 'billing_reminder_sent',
    actor: input.actor,
    detail: `${invoice.number ?? ''} · ${invoice.reminderCategory} · email=${emailed}`,
  });
  return { ok: true, emailed, category: invoice.reminderCategory };
}

// ---------------------------------------------------------------------------
// Summaries, public payload, customer profile, merge support
// ---------------------------------------------------------------------------

export async function getCustomerBillingSummary(customerId: string) {
  const [quotes, invoices] = await Promise.all([
    listQuotations(),
    listInvoices(),
  ]);
  const customerQuotes = quotes.filter((q) => q.customerId === customerId);
  const customerInvoices = invoices.filter((i) => i.customerId === customerId);
  const outstandingFils = customerInvoices
    .filter((i) => i.status === 'issued' || i.status === 'paid')
    .reduce((s, i) => s + Math.max(0, i.balanceFils), 0);
  return {
    quotations: customerQuotes,
    invoices: customerInvoices,
    outstandingFils,
    overdueCount: customerInvoices.filter((i) => i.displayStatus === 'overdue').length,
    awaitingResponseCount: customerQuotes.filter((q) => q.status === 'sent').length,
    lifetimeBilledFils: customerInvoices
      .filter((i) => i.status === 'issued' || i.status === 'paid')
      .reduce((s, i) => s + i.totals.totalFils, 0),
    lifetimePaidFils: customerInvoices.reduce((s, i) => s + i.paidFils, 0),
  };
}

export async function listBillingForRequest(requestId: string) {
  const [quotes, invoices] = await Promise.all([listQuotations(), listInvoices()]);
  return {
    quotations: quotes.filter((q) => q.requestId === requestId),
    invoices: invoices.filter((i) => i.requestId === requestId),
  };
}

export async function getPublicBilling(customerId: string): Promise<{
  quotations: PublicBillingSummary[];
  invoices: PublicBillingSummary[];
}> {
  const summary = await getCustomerBillingSummary(customerId);
  const quotations: PublicBillingSummary[] = summary.quotations
    .filter((q) => ['sent', 'accepted', 'declined', 'expired'].includes(q.status))
    .map((q) => ({
      id: q.id,
      kind: 'quotation',
      number: q.number,
      status: q.status,
      issueDate: q.issueDate,
      validUntil: q.validUntil,
      totalFils: q.totals.totalFils,
      currency: q.currency,
      viewToken: createBillingToken('q', q.id, 3600_000),
    }));
  const invoices: PublicBillingSummary[] = summary.invoices
    .filter((i) => i.status === 'issued' || i.status === 'paid')
    .map((i) => ({
      id: i.id,
      kind: 'invoice',
      number: i.number,
      status: i.status,
      displayStatus: i.displayStatus,
      issueDate: i.issueDate,
      dueDate: i.dueDate,
      totalFils: i.totals.totalFils,
      balanceFils: i.balanceFils,
      currency: i.currency,
      viewToken: createBillingToken('i', i.id, 3600_000),
    }));
  return { quotations, invoices };
}

export async function updateCustomerBillingProfile(input: {
  customerId: string;
  version: number;
  billingAddress: string;
  trn: string;
  preferredLocale: 'en' | 'ar';
  email?: string;
  actor: string;
}): Promise<
  | { ok: true; customer: InternalCustomer }
  | { ok: false; reason: BillingReason }
> {
  const customer = await repo.getCustomer(input.customerId);
  if (!customer) return { ok: false, reason: 'not_found' };
  if (customer.version !== input.version) return { ok: false, reason: 'conflict' };
  const trn = input.trn.trim();
  if (trn && !isValidTrn(trn)) return { ok: false, reason: 'validation' };
  if (input.email !== undefined && input.email.trim() && !isValidEmailAddress(input.email))
    return { ok: false, reason: 'validation' };
  const updated = await repo.updateCustomer({
    id: customer.id,
    version: input.version,
    billingAddress: input.billingAddress.trim(),
    trn,
    preferredLocale: input.preferredLocale,
    ...(input.email !== undefined ? { email: input.email.trim().toLowerCase() } : {}),
    updatedBy: input.actor,
  });
  if (!updated) return { ok: false, reason: 'conflict' };
  await repo.insertAudit({
    entityType: 'customer',
    entityId: customer.id,
    action: 'billing_profile_updated',
    actor: input.actor,
    detail: 'address/trn/locale',
  });
  return { ok: true, customer: updated };
}

export async function reassignBillingCustomer(fromId: string, toId: string): Promise<void> {
  await billingRepo.reassignCustomer(fromId, toId);
}

export async function countOutstandingByCustomer(customerId: string): Promise<number> {
  const summary = await getCustomerBillingSummary(customerId);
  return summary.invoices.filter(
    (i) => (i.status === 'issued' || i.status === 'paid') && i.balanceFils > 0,
  ).length;
}

/** Document fetch for print routes (admin + public token). */
export async function getQuotationForPrint(id: string): Promise<Quotation | null> {
  const quote = await billingRepo.getQuotation(id);
  return quote ? expireIfNeeded(quote) : null;
}
export async function getInvoiceForPrint(id: string): Promise<InvoiceView | null> {
  return getInvoice(id);
}
export { computeLine };
export type { BillingLine, BillingLineInput };
