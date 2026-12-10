'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin, requirePermissionForAction } from '@/lib/internal/auth';
import {
  convertQuotationToInvoice,
  createInvoice,
  createQuotation,
  duplicateQuotation,
  issueCreditNote,
  issueInvoice,
  markQuotationResponse,
  recordPayment,
  sendBillingReminder,
  sendInvoice,
  sendQuotation,
  updateInvoice,
  updateQuotation,
  updateCustomerBillingProfile,
  voidCreditNote,
  voidInvoice,
  voidPayment,
  voidQuotation,
  type BillingReason,
} from '@/lib/internal/billing-service';
import {
  dirhamsToFils,
  PAYMENT_METHODS,
  type BillingLineInput,
} from '@/lib/internal/billing/rules';

export type BillingActionState =
  | { status: 'idle' }
  | { status: 'success'; message: string; redirectId?: string; redirectKind?: 'quotation' | 'invoice' }
  | { status: 'error'; reason: BillingReason | 'validation' };

function revalidateBilling() {
  revalidatePath('/en/admin/billing', 'layout');
  revalidatePath('/ar/admin/billing', 'layout');
  revalidatePath('/en/admin', 'page');
  revalidatePath('/ar/admin', 'page');
}

const lineSchema = z.object({
  description: z.string().min(1).max(500),
  quantityMilli: z.number().int().positive(),
  unitPriceFils: z.number().int().nonnegative(),
  discountFils: z.number().int().nonnegative().default(0),
  vatRateBp: z.union([z.literal(0), z.literal(500)]),
});

function parseLines(formData: FormData): BillingLineInput[] | null {
  try {
    const raw = String(formData.get('linesJson') ?? '');
    const parsed = z.array(lineSchema).max(50).parse(JSON.parse(raw));
    return parsed.map((l) => ({
      description: l.description.trim(),
      quantityMilli: l.quantityMilli,
      unitPriceFils: l.unitPriceFils,
      discountFils: l.discountFils ?? 0,
      vatRateBp: l.vatRateBp,
    }));
  } catch {
    return null;
  }
}

const str = (formData: FormData, key: string) => String(formData.get(key) ?? '').trim();
const opt = (formData: FormData, key: string) => str(formData, key) || undefined;
const intField = (formData: FormData, key: string) => {
  const n = Number(str(formData, key));
  return Number.isSafeInteger(n) ? n : NaN;
};

export async function createQuotationAction(
  _prev: BillingActionState,
  formData: FormData,
): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.quotations');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const lines = parseLines(formData);
  if (!lines) return { status: 'error', reason: 'validation' };
  const result = await createQuotation({
    customerId: str(formData, 'customerId'),
    requestId: opt(formData, 'requestId'),
    lines,
    issueDate: opt(formData, 'issueDate'),
    validUntil: opt(formData, 'validUntil'),
    notes: opt(formData, 'notes'),
    terms: opt(formData, 'terms'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: 'created', redirectId: result.quotation.id, redirectKind: 'quotation' };
}

export async function updateQuotationAction(
  _prev: BillingActionState,
  formData: FormData,
): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.quotations');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const lines = parseLines(formData);
  if (!lines) return { status: 'error', reason: 'validation' };
  const result = await updateQuotation({
    id: str(formData, 'id'),
    version: intField(formData, 'version'),
    lines,
    issueDate: opt(formData, 'issueDate'),
    validUntil: opt(formData, 'validUntil'),
    notes: str(formData, 'notes'),
    terms: str(formData, 'terms'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: 'updated' };
}

export async function sendQuotationAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.quotations');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await sendQuotation({
    id: str(formData, 'id'),
    version: intField(formData, 'version'),
    actor: session.email,
    locale: opt(formData, 'locale'),
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: result.emailed ? 'sent' : 'emailFailed' };
}

export async function markQuotationAcceptedAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.quotations');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await markQuotationResponse({
    id: str(formData, 'id'),
    version: intField(formData, 'version'),
    accepted: true,
    responseName: opt(formData, 'responseName'),
    responseNote: opt(formData, 'responseNote'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: result.emailed ? 'accepted' : 'emailFailed' };
}

export async function markQuotationDeclinedAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.quotations');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await markQuotationResponse({
    id: str(formData, 'id'),
    version: intField(formData, 'version'),
    accepted: false,
    responseName: opt(formData, 'responseName'),
    responseNote: opt(formData, 'responseNote'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: result.emailed ? 'declined' : 'emailFailed' };
}

export async function voidQuotationAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.quotations');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await voidQuotation({
    id: str(formData, 'id'),
    version: intField(formData, 'version'),
    reason: str(formData, 'reason'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: 'voided' };
}

export async function duplicateQuotationAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.quotations');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await duplicateQuotation({ id: str(formData, 'id'), actor: session.email });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: 'created', redirectId: result.quotation.id, redirectKind: 'quotation' };
}

export async function convertQuotationAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.quotations');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await convertQuotationToInvoice({
    id: str(formData, 'id'),
    version: intField(formData, 'version'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: 'converted', redirectId: result.invoice.id, redirectKind: 'invoice' };
}

export async function createInvoiceAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.invoices');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const lines = parseLines(formData);
  if (!lines) return { status: 'error', reason: 'validation' };
  const result = await createInvoice({
    customerId: str(formData, 'customerId'),
    requestId: opt(formData, 'requestId'),
    lines,
    issueDate: opt(formData, 'issueDate'),
    dueDate: opt(formData, 'dueDate'),
    supplyDate: opt(formData, 'supplyDate'),
    notes: opt(formData, 'notes'),
    terms: opt(formData, 'terms'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: 'created', redirectId: result.invoice.id, redirectKind: 'invoice' };
}

export async function updateInvoiceAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.invoices');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const lines = parseLines(formData);
  if (!lines) return { status: 'error', reason: 'validation' };
  const result = await updateInvoice({
    id: str(formData, 'id'),
    version: intField(formData, 'version'),
    lines,
    issueDate: opt(formData, 'issueDate'),
    // '' = clear the optional date (Phase 10b); absent = keep.
    dueDate: str(formData, 'dueDate'),
    supplyDate: str(formData, 'supplyDate'),
    notes: str(formData, 'notes'),
    terms: str(formData, 'terms'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: 'updated' };
}

export async function issueInvoiceAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.invoices');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await issueInvoice({
    id: str(formData, 'id'),
    version: intField(formData, 'version'),
    actor: session.email,
    locale: opt(formData, 'locale'),
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: result.emailed ? 'issued' : 'emailFailed' };
}

export async function sendInvoiceAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.invoices');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await sendInvoice({
    id: str(formData, 'id'),
    version: intField(formData, 'version'),
    actor: session.email,
    locale: opt(formData, 'locale'),
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: result.emailed ? 'sent' : 'emailFailed' };
}

export async function voidInvoiceAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.invoices');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await voidInvoice({
    id: str(formData, 'id'),
    version: intField(formData, 'version'),
    reason: str(formData, 'reason'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: 'voided' };
}

const paymentSchema = z.object({
  method: z.enum(PAYMENT_METHODS),
});

export async function recordPaymentAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.payments');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const parsedMethod = paymentSchema.safeParse({ method: str(formData, 'method') });
  if (!parsedMethod.success) return { status: 'error', reason: 'validation' };
  const amountFils = dirhamsToFils(str(formData, 'amount'));
  if (amountFils === null) return { status: 'error', reason: 'validation' };
  const result = await recordPayment({
    invoiceId: str(formData, 'invoiceId'),
    amountFils,
    method: parsedMethod.data.method,
    reference: opt(formData, 'reference'),
    paidAt: str(formData, 'paidAt'),
    notes: opt(formData, 'notes'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: 'paymentRecorded' };
}

export async function voidPaymentAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.payments');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await voidPayment({
    paymentId: str(formData, 'paymentId'),
    reason: str(formData, 'reason'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: 'paymentVoided' };
}

export async function issueCreditNoteAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.credit_notes');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const netFils = dirhamsToFils(str(formData, 'netAmount'));
  const vatRateBp = intField(formData, 'vatRateBp');
  if (netFils === null) return { status: 'error', reason: 'validation' };
  const result = await issueCreditNote({
    invoiceId: str(formData, 'invoiceId'),
    netFils,
    vatRateBp,
    description: str(formData, 'description'),
    reason: str(formData, 'reason'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: 'creditIssued' };
}

export async function voidCreditNoteAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const session = await requirePermissionForAction('billing.credit_notes');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await voidCreditNote({
    id: str(formData, 'id'),
    reason: str(formData, 'reason'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: 'creditVoided' };
}

export async function sendReminderAction(_prev: BillingActionState, formData: FormData): Promise<BillingActionState> {
  const kind = str(formData, 'kind') === 'invoice' ? 'invoice' : 'quotation';
  const session = await requirePermissionForAction(kind === 'invoice' ? 'billing.invoices' : 'billing.quotations');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await sendBillingReminder({
    kind,
    id: str(formData, 'id'),
    actor: session.email,
    locale: opt(formData, 'locale'),
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateBilling();
  return { status: 'success', message: result.emailed ? 'reminderSent' : 'emailFailed' };
}

export async function saveCustomerBillingProfileAction(
  _prev: BillingActionState,
  formData: FormData,
): Promise<BillingActionState> {
  const session = await requirePermissionForAction('customers.edit');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const localeRaw = str(formData, 'preferredLocale');
  const result = await updateCustomerBillingProfile({
    customerId: str(formData, 'customerId'),
    version: intField(formData, 'version'),
    billingAddress: str(formData, 'billingAddress'),
    trn: str(formData, 'trn'),
    preferredLocale: localeRaw === 'ar' ? 'ar' : 'en',
    email: str(formData, 'email'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidatePath('/en/admin/billing', 'layout');
  revalidatePath('/ar/admin/billing', 'layout');
  revalidatePath(`/en/admin/customers/${result.customer.id}`, 'page');
  revalidatePath(`/ar/admin/customers/${result.customer.id}`, 'page');
  return { status: 'success', message: 'profileSaved' };
}
