'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireAdmin, requirePermissionForAction } from '@/lib/internal/auth';
import { isValidNormalizedPhone, normalizePhone } from '@/lib/normalize';
import { documentLimits } from '@/lib/internal/documents';
import {
  addCustomerDocuments,
  convertLeadToCustomer,
  createCustomer,
  findCustomerByNo,
  findDuplicateCustomers,
  mergeCustomerRecords,
  removeCustomerDocument,
  setCustomerLifecycle,
  updateCustomerRecord,
  type SkippedDocument,
} from '@/lib/internal/service';

// Customer admin server actions (Phase 8). Every action verifies the admin
// session server-side, validates with its own zod schema, enforces lifecycle
// rules in the service layer, and returns translation KEYS (the client renders
// them through next-intl — actions have no reliable locale context of their own).

export type CustomerActionState =
  | { status: 'idle' }
  /** Advisory duplicates: show a warning, let the admin "save anyway". */
  | { status: 'warning'; duplicates: DuplicateRow[] }
  | { status: 'success'; messageKey: string; params?: Record<string, string | number> }
  | {
      status: 'error';
      messageKey: string;
      params?: Record<string, string | number>;
      fieldErrors?: Record<string, string>;
    };

type DuplicateRow = {
  id: string;
  customerNo: string;
  name: string;
  phone: string;
  email?: string;
  status: string;
};

/** Revalidate every page that shows customer/lead data (both locales). */
function revalidateCustomerPages(customerId?: string): void {
  for (const locale of ['en', 'ar']) {
    revalidatePath(`/${locale}/admin/customers`);
    revalidatePath(`/${locale}/admin/leads`);
    revalidatePath(`/${locale}/admin`);
    if (customerId) revalidatePath(`/${locale}/admin/customers/${customerId}`);
  }
}

function fieldErrorsFrom(
  errors: Record<string, string[] | undefined>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [field, messages] of Object.entries(errors)) {
    const first = messages?.[0];
    if (first) out[field] = first;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Create (with advisory duplicate warning)
// ---------------------------------------------------------------------------

const createCustomerSchema = z.object({
  name: z.string().trim().min(2, 'validation.nameRequired').max(100, 'validation.nameRequired'),
  phone: z.string().trim().min(1, 'validation.phoneRequired'),
  email: z.string().trim().max(255, 'validation.emailInvalid').or(z.literal('')),
  notes: z.string().trim().max(2000, 'validation.notesTooLong').or(z.literal('')),
  /** '1' when the admin confirmed past the duplicate warning. */
  confirmed: z.string().default(''),
});

export type CreateCustomerValues = z.infer<typeof createCustomerSchema>;

export async function createCustomerAction(
  _prev: CustomerActionState,
  formData: FormData,
): Promise<CustomerActionState> {
  const session = await requirePermissionForAction('customers.edit');
  if (!session) return { status: 'error', messageKey: 'error.forbidden' };

  const parsed = createCustomerSchema.safeParse({
    name: String(formData.get('name') ?? ''),
    phone: String(formData.get('phone') ?? ''),
    email: String(formData.get('email') ?? ''),
    notes: String(formData.get('notes') ?? ''),
    confirmed: String(formData.get('confirmed') ?? ''),
  });
  if (!parsed.success) {
    return {
      status: 'error',
      messageKey: 'error.validation',
      fieldErrors: fieldErrorsFrom(parsed.error.flatten().fieldErrors),
    };
  }

  const phoneNormalized = normalizePhone(parsed.data.phone);
  if (!isValidNormalizedPhone(phoneNormalized)) {
    return {
      status: 'error',
      messageKey: 'error.validation',
      fieldErrors: { phone: 'validation.phoneInvalid' },
    };
  }
  if (parsed.data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parsed.data.email)) {
    return {
      status: 'error',
      messageKey: 'error.validation',
      fieldErrors: { email: 'validation.emailInvalid' },
    };
  }

  // Advisory pass: phone/email matches are warnings, never blocks (shared
  // numbers and emails are legitimate) — a second submit confirms.
  if (parsed.data.confirmed !== '1') {
    const duplicates = await findDuplicateCustomers({
      phoneNormalized,
      email: parsed.data.email,
    });
    if (duplicates.length > 0) {
      return { status: 'warning', duplicates };
    }
  }

  const customer = await createCustomer({
    name: parsed.data.name,
    phone: parsed.data.phone,
    email: parsed.data.email,
    notes: parsed.data.notes,
    source: 'manual',
    actor: session.email,
  });
  if (!customer) {
    return { status: 'error', messageKey: 'error.createFailed' };
  }

  revalidateCustomerPages(customer.id);
  return {
    status: 'success',
    messageKey: 'createSuccess',
    params: { customerNo: customer.customerNo, id: customer.id },
  };
}

// ---------------------------------------------------------------------------
// Profile edit (optimistic concurrency)
// ---------------------------------------------------------------------------

const updateCustomerSchema = z.object({
  id: z.string().min(1),
  version: z.coerce.number().int().positive(),
  name: z.string().trim().min(2, 'validation.nameRequired').max(100, 'validation.nameRequired'),
  phone: z.string().trim().min(1, 'validation.phoneRequired'),
  email: z.string().trim().max(255, 'validation.emailInvalid').or(z.literal('')),
  notes: z.string().trim().max(2000, 'validation.notesTooLong').or(z.literal('')),
});

export type UpdateCustomerValues = z.infer<typeof updateCustomerSchema>;

export async function updateCustomerAction(
  _prev: CustomerActionState,
  formData: FormData,
): Promise<CustomerActionState> {
  const session = await requirePermissionForAction('customers.edit');
  if (!session) return { status: 'error', messageKey: 'error.forbidden' };

  const parsed = updateCustomerSchema.safeParse({
    id: String(formData.get('id') ?? ''),
    version: String(formData.get('version') ?? ''),
    name: String(formData.get('name') ?? ''),
    phone: String(formData.get('phone') ?? ''),
    email: String(formData.get('email') ?? ''),
    notes: String(formData.get('notes') ?? ''),
  });
  if (!parsed.success) {
    return {
      status: 'error',
      messageKey: 'error.validation',
      fieldErrors: fieldErrorsFrom(parsed.error.flatten().fieldErrors),
    };
  }

  const phoneNormalized = normalizePhone(parsed.data.phone);
  if (!isValidNormalizedPhone(phoneNormalized)) {
    return {
      status: 'error',
      messageKey: 'error.validation',
      fieldErrors: { phone: 'validation.phoneInvalid' },
    };
  }

  const result = await updateCustomerRecord({
    id: parsed.data.id,
    version: parsed.data.version,
    name: parsed.data.name,
    phone: parsed.data.phone,
    email: parsed.data.email,
    notes: parsed.data.notes,
    actor: session.email,
  });
  if (!result.ok) {
    return {
      status: 'error',
      messageKey: result.reason === 'conflict' ? 'conflict' : 'notFound',
    };
  }

  revalidateCustomerPages(result.customer.id);
  return { status: 'success', messageKey: 'updateSuccess' };
}

// ---------------------------------------------------------------------------
// Lifecycle transitions
// ---------------------------------------------------------------------------

const setCustomerStatusSchema = z.object({
  id: z.string().min(1),
  version: z.coerce.number().int().positive(),
  // Literal copy of CUSTOMER_STATUSES (see src/lib/internal/types.ts).
  to: z.enum(['active', 'inactive', 'archived']),
});

export type SetCustomerStatusValues = z.infer<typeof setCustomerStatusSchema>;

export async function setCustomerStatusAction(
  _prev: CustomerActionState,
  formData: FormData,
): Promise<CustomerActionState> {
  const session = await requirePermissionForAction('customers.edit');
  if (!session) return { status: 'error', messageKey: 'error.forbidden' };

  const parsed = setCustomerStatusSchema.safeParse({
    id: String(formData.get('id') ?? ''),
    version: String(formData.get('version') ?? ''),
    to: String(formData.get('to') ?? ''),
  });
  if (!parsed.success) {
    return { status: 'error', messageKey: 'error.validation' };
  }

  const result = await setCustomerLifecycle({
    id: parsed.data.id,
    version: parsed.data.version,
    to: parsed.data.to,
    actor: session.email,
  });
  if (!result.ok) {
    if (result.reason === 'open_requests') {
      const blocking = result.blocking ?? [];
      return {
        status: 'error',
        messageKey: 'archiveBlocked',
        params: { count: blocking.length, references: blocking.join(', ') },
      };
    }
    const key =
      result.reason === 'conflict'
        ? 'conflict'
        : result.reason === 'not_found'
          ? 'notFound'
          : 'error.invalidTransition';
    return { status: 'error', messageKey: key };
  }

  revalidateCustomerPages(result.customer.id);
  return {
    status: 'success',
    messageKey: 'statusSuccess',
    params: { status: parsed.data.to },
  };
}

// ---------------------------------------------------------------------------
// Merge (danger zone)
// ---------------------------------------------------------------------------

const mergeCustomersSchema = z.object({
  sourceId: z.string().min(1),
  targetNo: z.string().trim().min(1, 'validation.targetRequired'),
});

export type MergeCustomersValues = z.infer<typeof mergeCustomersSchema>;

export async function mergeCustomersAction(
  _prev: CustomerActionState,
  formData: FormData,
): Promise<CustomerActionState> {
  const session = await requirePermissionForAction('customers.edit');
  if (!session) return { status: 'error', messageKey: 'error.forbidden' };

  const parsed = mergeCustomersSchema.safeParse({
    sourceId: String(formData.get('sourceId') ?? ''),
    targetNo: String(formData.get('targetNo') ?? ''),
  });
  if (!parsed.success) {
    return {
      status: 'error',
      messageKey: 'error.validation',
      fieldErrors: fieldErrorsFrom(parsed.error.flatten().fieldErrors),
    };
  }

  const target = await findCustomerByNo(parsed.data.targetNo);
  if (!target) {
    return {
      status: 'error',
      messageKey: 'error.validation',
      fieldErrors: { targetNo: 'validation.targetNotFound' },
    };
  }

  const result = await mergeCustomerRecords({
    sourceId: parsed.data.sourceId,
    targetId: target.id,
    actor: session.email,
  });
  if (!result.ok) {
    const key =
      result.reason === 'same'
        ? 'error.mergeSame'
        : result.reason === 'target_archived'
          ? 'error.targetArchived'
          : result.reason === 'conflict'
            ? 'conflict'
            : 'error.alreadyMerged';
    return { status: 'error', messageKey: key };
  }

  revalidateCustomerPages(parsed.data.sourceId);
  return {
    status: 'success',
    messageKey: 'mergeSuccess',
    params: { customerNo: result.target.customerNo, id: result.target.id },
  };
}

// ---------------------------------------------------------------------------
// Lead → customer conversion
// ---------------------------------------------------------------------------

const convertLeadSchema = z.object({
  leadId: z.string().min(1),
  phone: z.string().trim().min(1, 'validation.phoneRequired'),
  /** check = duplicate guard first; force = create anyway; link = use existing customer. */
  mode: z.enum(['check', 'force', 'link']).default('check'),
  customerId: z.string().default(''),
});

export type ConvertLeadValues = z.infer<typeof convertLeadSchema>;

export async function convertLeadAction(
  _prev: CustomerActionState,
  formData: FormData,
): Promise<CustomerActionState> {
  const session = await requirePermissionForAction('leads.convert');
  if (!session) return { status: 'error', messageKey: 'error.forbidden' };

  const parsed = convertLeadSchema.safeParse({
    leadId: String(formData.get('leadId') ?? ''),
    phone: String(formData.get('phone') ?? ''),
    mode: String(formData.get('mode') ?? 'check'),
    customerId: String(formData.get('customerId') ?? ''),
  });
  if (!parsed.success) {
    return {
      status: 'error',
      messageKey: 'error.validation',
      fieldErrors: fieldErrorsFrom(parsed.error.flatten().fieldErrors),
    };
  }

  const phoneNormalized = normalizePhone(parsed.data.phone);
  if (!isValidNormalizedPhone(phoneNormalized)) {
    return {
      status: 'error',
      messageKey: 'error.validation',
      fieldErrors: { phone: 'validation.phoneInvalid' },
    };
  }

  const result = await convertLeadToCustomer({
    leadId: parsed.data.leadId,
    phone: parsed.data.phone,
    actor: session.email,
    force: parsed.data.mode === 'force',
    linkToCustomerId: parsed.data.mode === 'link' && parsed.data.customerId ? parsed.data.customerId : undefined,
  });
  if (!result.ok) {
    if (result.reason === 'duplicate_warning') {
      return { status: 'warning', duplicates: result.duplicates };
    }
    const key =
      result.reason === 'already_converted'
        ? 'error.alreadyConverted'
        : result.reason === 'lead_not_found'
          ? 'error.leadNotFound'
          : 'error.convertFailed';
    return { status: 'error', messageKey: key };
  }

  revalidateCustomerPages(result.customer.id);
  return {
    status: 'success',
    messageKey: 'convertSuccess',
    params: {
      customerNo: result.customer.customerNo,
      id: result.customer.id,
      ...(result.requestId ? { requestId: result.requestId, requestReference: result.requestReference ?? '' } : {}),
    },
  };
}

// ---------------------------------------------------------------------------
// Documents (Phase 8.5): multi-file upload + soft delete
// ---------------------------------------------------------------------------

/** A file that was not saved, with the translation key (and params) for its reason. */
export type DocumentSkippedMessage = {
  name: string;
  messageKey: string;
  params?: Record<string, string | number>;
};

export type DocumentActionState =
  | { status: 'idle' }
  | {
      status: 'success';
      messageKey: string;
      params?: Record<string, string | number>;
      skipped?: DocumentSkippedMessage[];
    }
  | {
      status: 'error';
      messageKey: string;
      params?: Record<string, string | number>;
      skipped?: DocumentSkippedMessage[];
    };

function skippedMessages(skipped: SkippedDocument[]): DocumentSkippedMessage[] {
  const { maxSize } = documentLimits();
  return skipped.map((entry) => ({
    name: entry.name,
    messageKey: `documents.reasons.${entry.reason}`,
    params: entry.reason === 'tooLarge' ? { maxSize } : undefined,
  }));
}

const uploadCustomerDocumentsSchema = z.object({
  id: z.string().min(1),
});

export type UploadCustomerDocumentsValues = z.infer<typeof uploadCustomerDocumentsSchema>;

export async function uploadCustomerDocumentsAction(
  _prev: DocumentActionState,
  formData: FormData,
): Promise<DocumentActionState> {
  const session = await requirePermissionForAction('customers.documents');
  if (!session) return { status: 'error', messageKey: 'error.forbidden' };

  const parsed = uploadCustomerDocumentsSchema.safeParse({
    id: String(formData.get('id') ?? ''),
  });
  if (!parsed.success) {
    return { status: 'error', messageKey: 'notFound' };
  }

  // Text fields arrive as strings; only real uploads carry arrayBuffer(). The
  // service applies every rule (count, size, type, content) to these bytes.
  const files: { name: string; bytes: Uint8Array }[] = [];
  for (const entry of formData.getAll('files')) {
    if (typeof entry === 'string' || typeof entry.arrayBuffer !== 'function') continue;
    files.push({ name: entry.name, bytes: new Uint8Array(await entry.arrayBuffer()) });
  }

  const result = await addCustomerDocuments({
    customerId: parsed.data.id,
    actor: session.email,
    files,
  });
  if (!result.ok) {
    const limits = documentLimits();
    const paramsFor: Record<string, Record<string, string | number> | undefined> = {
      too_many: { maxFiles: limits.maxFiles },
      too_large: { maxTotal: limits.maxTotal },
    };
    const messageKey =
      result.reason === 'merged'
        ? 'documents.reasons.merged'
        : result.reason === 'too_many'
          ? 'documents.reasons.tooMany'
          : result.reason === 'too_large'
            ? 'documents.reasons.tooLargeTotal'
            : result.reason === 'no_files'
              ? 'documents.reasons.noFiles'
              : 'notFound';
    return { status: 'error', messageKey, params: paramsFor[result.reason] };
  }

  revalidateCustomerPages(parsed.data.id);

  const skipped = skippedMessages(result.skipped);
  if (result.saved.length === 0) {
    return { status: 'error', messageKey: 'documents.uploadNone', skipped };
  }
  return {
    status: 'success',
    messageKey: skipped.length > 0 ? 'documents.uploadPartial' : 'documents.uploadSuccess',
    params: { count: result.saved.length, saved: result.saved.length, skipped: skipped.length },
    skipped,
  };
}

const deleteCustomerDocumentSchema = z.object({
  id: z.string().min(1),
  documentId: z.string().min(1),
});

export type DeleteCustomerDocumentValues = z.infer<typeof deleteCustomerDocumentSchema>;

export async function deleteCustomerDocumentAction(
  _prev: DocumentActionState,
  formData: FormData,
): Promise<DocumentActionState> {
  const session = await requirePermissionForAction('customers.documents');
  if (!session) return { status: 'error', messageKey: 'error.forbidden' };

  const parsed = deleteCustomerDocumentSchema.safeParse({
    id: String(formData.get('id') ?? ''),
    documentId: String(formData.get('documentId') ?? ''),
  });
  if (!parsed.success) {
    return { status: 'error', messageKey: 'notFound' };
  }

  const result = await removeCustomerDocument({
    customerId: parsed.data.id,
    documentId: parsed.data.documentId,
    actor: session.email,
  });
  if (!result.ok) {
    return {
      status: 'error',
      messageKey: result.reason === 'merged' ? 'documents.reasons.merged' : 'notFound',
    };
  }

  revalidateCustomerPages(parsed.data.id);
  return {
    status: 'success',
    messageKey: 'documents.deleteSuccess',
    params: { name: result.document.originalName },
  };
}
