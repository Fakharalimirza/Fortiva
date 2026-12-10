import { randomUUID } from 'crypto';
import { normalizeEmail, normalizeName, normalizePhone } from '../normalize';
import {
  inspectDocument,
  MAX_DOCUMENTS_PER_UPLOAD,
  MAX_UPLOAD_TOTAL_BYTES,
  type DocumentRejection,
} from './documents';
import { getDocumentStorage } from './document-storage';
import {
  CUSTOMER_UPLOAD_MAX_FILE_BYTES,
  CUSTOMER_UPLOAD_MAX_FILES,
  CUSTOMER_UPLOAD_MAX_TOTAL_BYTES,
  COMMENT_MAX_LENGTH,
  NOTE_MAX_LENGTH,
  auditSnippet,
  canMoveStage,
  canTransitionStatus,
  isCustomerUploadName,
  isServiceRequestStage,
  statusRequiresReason,
} from './service-request-rules';
import { sendServiceRequestUpdateEmail } from './service-request-notify';
import {
  normalizePhoneLast4,
  phoneMatchesLast4,
  takeVerifyAttempt,
} from './track-access';
import type {
  CustomerSource,
  CustomerStatus,
  InternalAuditEntry,
  InternalCustomer,
  InternalCustomerDocument,
  InternalLead,
  InternalServiceRequest,
  InternalServiceRequestComment,
  InternalServiceRequestFile,
  InternalTracking,
  InternalTrackingDetails,
  PublicTrackingComment,
  ServiceRequestAction,
  ServiceRequestStage,
  ServiceRequestStatus,
} from './types';
import {
  DuplicateCustomerNoError,
  getInternalRepository,
  type CommentRow,
  type DocumentRow,
  type RequestFileRow,
} from './repository';

// Phase 1 internal service layer — facade over the internal repository, and the
// home of the Phase 8 customer lifecycle: every state transition, merge and
// conversion is guarded HERE (never in the UI). Backing store: in-memory by
// default; XAMPP MySQL when INTERNAL_DB=mysql (see ./repository.ts).

const repository = getInternalRepository();

/** Allowed customer status transitions (single source of truth). */
const STATUS_TRANSITIONS: Record<CustomerStatus, readonly CustomerStatus[]> = {
  active: ['inactive', 'archived'],
  inactive: ['active', 'archived'],
  archived: ['active'],
};

/** A duplicate match surfaced as an advisory warning (duplicates are legal). */
export type DuplicateCustomerInfo = Pick<
  InternalCustomer,
  'id' | 'customerNo' | 'name' | 'phone' | 'status' | 'email'
>;

export type UpdateCustomerResult =
  | { ok: true; customer: InternalCustomer }
  | { ok: false; reason: 'not_found' | 'conflict' };

export type LifecycleResult =
  | { ok: true; customer: InternalCustomer }
  | {
      ok: false;
      reason: 'not_found' | 'conflict' | 'invalid_transition' | 'open_requests';
      /** References of the open requests that block archiving. */
      blocking?: string[];
    };

export type MergeResult =
  | { ok: true; target: InternalCustomer }
  | {
      ok: false;
      reason: 'not_found' | 'same' | 'source_merged' | 'target_merged' | 'target_archived' | 'conflict';
    };

export type ConvertLeadResult =
  | { ok: true; customer: InternalCustomer; requestReference?: string; requestId?: string }
  | { ok: false; reason: 'duplicate_warning'; duplicates: DuplicateCustomerInfo[] }
  | { ok: false; reason: 'lead_not_found' | 'already_converted' | 'failed' };

/** A file that was not saved, with the rule it broke. */
export type SkippedDocument = { name: string; reason: DocumentRejection | 'storageFailed' };

export type AddDocumentsResult =
  | { ok: true; saved: InternalCustomerDocument[]; skipped: SkippedDocument[] }
  | { ok: false; reason: 'not_found' | 'merged' | 'no_files' | 'too_many' | 'too_large' };

export type RemoveDocumentResult =
  | { ok: true; document: InternalCustomerDocument }
  | { ok: false; reason: 'not_found' | 'merged' };

/** Everything the download route needs: the row's public fields plus a stream of the bytes. */
export type OpenedDocument = {
  document: InternalCustomerDocument;
  stream: ReadableStream;
  size: number;
};

// ---------------------------------------------------------------------------
// Phase 9 — service-request lifecycle result types
// ---------------------------------------------------------------------------

export type ServiceRequestMutation =
  | { ok: true; request: InternalServiceRequest }
  | {
      ok: false;
      reason:
        | 'not_found'
        | 'conflict'
        | 'invalid_transition'
        | 'invalid_stage'
        | 'locked'
        | 'reason_required'
        | 'validation';
    };

export type AddCommentResult =
  | { ok: true; comment: InternalServiceRequestComment }
  | { ok: false; reason: 'not_found' | 'validation' | 'pending_action' };

export type CommentActionResult =
  | { ok: true; comment: InternalServiceRequestComment }
  | { ok: false; reason: 'not_found' | 'not_pending' };

export type PublicTrackingResult =
  | { ok: true; tracking: InternalTrackingDetails }
  | { ok: false; reason: 'not_found' | 'verification_failed' | 'rate_limited' };

export type CustomerReplyResult =
  | { ok: true; comment: InternalServiceRequestComment }
  | {
      ok: false;
      reason:
        | 'not_found'
        | 'verification_failed'
        | 'rate_limited'
        | 'action_not_pending'
        | 'validation';
    };

export type CustomerUploadResult =
  | { ok: true; saved: InternalServiceRequestFile[]; skipped: SkippedDocument[] }
  | {
      ok: false;
      reason:
        | 'not_found'
        | 'verification_failed'
        | 'rate_limited'
        | 'action_not_pending'
        | 'no_files'
        | 'too_many'
        | 'too_large';
    };

export type OpenedRequestFile = {
  file: InternalServiceRequestFile;
  stream: ReadableStream;
  size: number;
};

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export async function listCustomers(): Promise<InternalCustomer[]> {
  return repository.listCustomers();
}

export async function getCustomer(id: string): Promise<InternalCustomer | null> {
  return repository.getCustomer(id);
}

export async function findCustomerByNo(customerNo: string): Promise<InternalCustomer | null> {
  return repository.findCustomerByNo(customerNo);
}

export async function listServiceRequests(): Promise<InternalServiceRequest[]> {
  return repository.listServiceRequests();
}

export async function listServiceRequestsByCustomer(
  customerId: string,
): Promise<InternalServiceRequest[]> {
  return repository.listServiceRequestsByCustomer(customerId);
}

export async function listLeads(): Promise<InternalLead[]> {
  return repository.listLeads();
}

export async function listCustomerAudit(entityId: string): Promise<InternalAuditEntry[]> {
  return repository.listAudit(entityId);
}

export async function getServiceRequest(id: string): Promise<InternalServiceRequest | null> {
  return repository.getServiceRequest(id);
}

/** Active audit timeline of one service request (newest first). */
export async function listServiceRequestAudit(entityId: string): Promise<InternalAuditEntry[]> {
  return repository.listAudit(entityId);
}

/** Staff view: both visibilities, oldest first, soft-deleted rows excluded. */
export async function listServiceRequestComments(
  requestId: string,
): Promise<InternalServiceRequestComment[]> {
  const rows = await repository.listComments(requestId);
  return rows.map(toPublicComment);
}

export async function listServiceRequestFiles(
  requestId: string,
): Promise<InternalServiceRequestFile[]> {
  const rows = await repository.listRequestFiles(requestId);
  return rows.map(toPublicFile);
}

/** Comment count per request (admin list column). */
export async function listServiceRequestCommentCounts(): Promise<Record<string, number>> {
  return repository.countCommentsByRequest();
}

export async function findCustomerByPhone(
  phone: string,
): Promise<InternalCustomer | null> {
  return repository.findCustomerByPhone(phone);
}

/**
 * Booking-flow reuse rule: a returning booking matches an existing customer
 * only when the NORMALIZED PHONE and the NORMALIZED NAME both match — shared
 * phone numbers are legitimate, so phone alone must never bind a booking to
 * somebody else's record.
 */
export async function findCustomerByPhoneAndName(
  phone: string,
  name: string,
): Promise<InternalCustomer | null> {
  const phoneNormalized = normalizePhone(phone);
  if (!phoneNormalized) return null;
  return repository.findCustomerByPhoneAndName(phoneNormalized, normalizeName(name));
}

/**
 * Advisory duplicate check for the admin create/edit forms. Phone and email are
 * NOT unique by business rule — these matches produce a "save anyway" warning,
 * never a block.
 */
export async function findDuplicateCustomers(input: {
  phoneNormalized: string;
  email?: string;
  excludeId?: string;
}): Promise<DuplicateCustomerInfo[]> {
  const matches = new Map<string, InternalCustomer>();
  if (input.phoneNormalized) {
    for (const customer of await repository.findCustomersByPhoneNormalized(input.phoneNormalized)) {
      matches.set(customer.id, customer);
    }
  }
  const email = input.email ? normalizeEmail(input.email) : '';
  if (email) {
    for (const customer of await repository.findCustomersByEmail(email)) {
      matches.set(customer.id, customer);
    }
  }
  return Array.from(matches.values())
    .filter((customer) => customer.id !== input.excludeId)
    .map(({ id, customerNo, name, phone, status, email }) => ({ id, customerNo, name, phone, status, email }));
}

// ---------------------------------------------------------------------------
// Creates
// ---------------------------------------------------------------------------

/**
 * Creates a customer with an immutable `CUS-<year>-<6 digits>` number minted
 * from the atomic counter, records the `created` audit entry and returns the
 * row (null only if the store itself fails).
 */
export async function createCustomer(input: {
  name: string;
  phone: string;
  email?: string;
  notes?: string;
  source?: CustomerSource;
  actor?: string;
}): Promise<InternalCustomer | null> {
  const actor = input.actor ?? 'system';
  const year = new Date().getFullYear();
  const record = {
    name: input.name.trim(),
    phone: input.phone.trim(),
    phoneNormalized: normalizePhone(input.phone),
    email: input.email ? normalizeEmail(input.email) : undefined,
    notes: input.notes?.trim() || undefined,
    source: input.source ?? 'booking',
    createdBy: actor,
  };

  // The counter can lag behind rows that already exist (a pre-Phase-8
  // backfill, a restored dump): on a number collision mint the next number
  // instead of surfacing a unique-key crash to the caller.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const seq = await repository.nextSequence(`CUS-${year}`);
    const customerNo = `CUS-${year}-${String(seq).padStart(6, '0')}`;
    let customer: InternalCustomer | null;
    try {
      customer = await repository.createCustomer({ customerNo, ...record });
    } catch (error) {
      if (error instanceof DuplicateCustomerNoError && attempt < 2) continue;
      throw error;
    }
    if (customer) {
      await repository.insertAudit({
        entityType: 'customer',
        entityId: customer.id,
        action: 'created',
        actor,
        detail: customer.customerNo,
      });
    }
    return customer;
  }
  return null;
}

export async function createServiceRequest(input: {
  reference: string;
  customerId: string;
  customerName: string;
  service: string;
  status: string;
  stage: string;
  description: string;
}): Promise<InternalServiceRequest | null> {
  return repository.createServiceRequest(input);
}

export async function createWebsiteServiceRequest(input: {
  customerId: string;
  customerName: string;
  serviceLabel: string;
  subServiceLabel?: string;
  contactMethod: string;
  message: string;
}): Promise<InternalServiceRequest | null> {
  const request = await repository.createWebsiteServiceRequest(input);

  // A new request re-activates a previously deactivated customer.
  if (request) {
    const customer = await repository.getCustomer(input.customerId);
    if (customer && customer.status === 'inactive' && !customer.mergedIntoId) {
      const reactivated = await repository.setCustomerStatus({
        id: customer.id,
        version: customer.version,
        status: 'active',
        updatedBy: 'system',
      });
      if (reactivated) {
        await repository.insertAudit({
          entityType: 'customer',
          entityId: customer.id,
          action: 'status_changed',
          actor: 'system',
          detail: 'inactive -> active (new service request)',
        });
      }
    }
  }

  return request;
}

export async function createLead(input: {
  name: string;
  email: string;
  subject: string;
  message: string;
  source: string;
  phone?: string;
  status?: import('./types').LeadStatus;
  assignedTo?: string;
  priority?: import('./types').LeadPriority;
  convertedCustomerId?: string;
  convertedAt?: string;
  subServiceLabel?: string;
  contactMethod?: string;
}): Promise<InternalLead | null> {
  return repository.createLead(input);
}

export async function getLead(id: string): Promise<InternalLead | null> {
  return repository.getLead(id);
}

export async function listLeadNotes(leadId: string): Promise<import('./types').InternalLeadNote[]> {
  return repository.listLeadNotes(leadId);
}

export async function listLeadAudit(leadId: string): Promise<InternalAuditEntry[]> {
  return repository.listAudit(leadId);
}

/** Team members a lead can be assigned to: active DB users + session admin + ADMIN_EMAILS env. */
export async function getTeamEmails(sessionEmail?: string): Promise<string[]> {
  const fromEnv = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  let fromDb: string[] = [];
  try {
    const { listActiveUserEmails } = await import('./user-service');
    fromDb = await listActiveUserEmails();
  } catch {
    /* users table may not exist yet during bootstrap */
  }
  const all = [sessionEmail?.toLowerCase(), process.env.ADMIN_EMAIL?.trim().toLowerCase(), ...fromEnv, ...fromDb].filter(
    (v): v is string => Boolean(v),
  );
  return [...new Set(all)];
}

export type UpdateLeadResult =
  | { ok: true; lead: InternalLead }
  | { ok: false; reason: 'not_found' | 'conflict' | 'validation' | 'locked' };

const LEAD_STATUS_VALUES = ['new', 'in_progress', 'qualified', 'unqualified', 'converted'] as const;
const LEAD_PRIORITY_VALUES = ['low', 'normal', 'high'] as const;

export async function updateLeadRecord(input: {
  id: string;
  version: number;
  status?: string;
  assignedTo?: string;
  priority?: string;
  phone?: string;
  actor: string;
}): Promise<UpdateLeadResult> {
  const current = await repository.getLead(input.id);
  if (!current) return { ok: false, reason: 'not_found' };
  if (current.version !== input.version) return { ok: false, reason: 'conflict' };
  if (input.status !== undefined && !(LEAD_STATUS_VALUES as readonly string[]).includes(input.status))
    return { ok: false, reason: 'validation' };
  if (input.priority !== undefined && !(LEAD_PRIORITY_VALUES as readonly string[]).includes(input.priority))
    return { ok: false, reason: 'validation' };
  // Converted leads keep their terminal status (CRM outcome already recorded).
  if (current.status === 'converted' && input.status !== undefined && input.status !== 'converted')
    return { ok: false, reason: 'locked' };

  const changed: string[] = [];
  if (input.status !== undefined && input.status !== current.status) changed.push(`status:${input.status}`);
  if (input.assignedTo !== undefined && input.assignedTo !== (current.assignedTo ?? ''))
    changed.push('assignedTo');
  if (input.priority !== undefined && input.priority !== current.priority) changed.push('priority');
  if (input.phone !== undefined && input.phone.trim() !== (current.phone ?? '')) changed.push('phone');

  const lead = await repository.updateLead({
    id: input.id,
    version: input.version,
    status: input.status as import('./types').LeadStatus | undefined,
    assignedTo: input.assignedTo?.trim().toLowerCase(),
    priority: input.priority as import('./types').LeadPriority | undefined,
    phone: input.phone?.trim(),
  });
  if (!lead) return { ok: false, reason: 'conflict' };

  await repository.insertAudit({
    entityType: 'lead',
    entityId: lead.id,
    action: 'lead_updated',
    actor: input.actor,
    detail: changed.length > 0 ? changed.join(', ') : 'saved',
  });
  return { ok: true, lead };
}

export async function addLeadNote(input: {
  leadId: string;
  body: string;
  actor: string;
}): Promise<{ ok: true; note: import('./types').InternalLeadNote } | { ok: false; reason: 'not_found' | 'validation' }> {
  const lead = await repository.getLead(input.leadId);
  if (!lead) return { ok: false, reason: 'not_found' };
  const body = input.body.trim().slice(0, 2000);
  if (!body) return { ok: false, reason: 'validation' };
  const note = await repository.insertLeadNote({ leadId: lead.id, body, author: input.actor });
  await repository.insertAudit({
    entityType: 'lead',
    entityId: lead.id,
    action: 'lead_note_added',
    actor: input.actor,
    detail: auditSnippet(body),
  });
  return { ok: true, note };
}

/**
 * Ask the customer a question by email from the lead page. The question is
 * ALSO recorded as an internal note (notes themselves stay staff-only);
 * customer back-and-forth continues later on the service request thread.
 */
export async function askCustomerFromLead(input: {
  leadId: string;
  question: string;
  actor: string;
}): Promise<
  | { ok: true; emailed: boolean }
  | { ok: false; reason: 'not_found' | 'validation' | 'missing_email' }
> {
  const lead = await repository.getLead(input.leadId);
  if (!lead) return { ok: false, reason: 'not_found' };
  const question = input.question.trim().slice(0, 1500);
  if (!question) return { ok: false, reason: 'validation' };
  const email = lead.email?.trim() ?? '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, reason: 'missing_email' };

  const { sendBillingEmail } = await import('./billing-notify');
  const emailed = await sendBillingEmail({
    to: email,
    subject: `Fortiva — a quick question about: ${lead.subject}`,
    heading: lead.subject,
    lines: [
      `Dear ${lead.name},`,
      question,
      'Simply reply to this email or contact us and we will help right away.',
      'لديكم أي استفسار، يسعدنا الرد عليكم.',
    ],
  });

  await repository.insertLeadNote({
    leadId: lead.id,
    body: `Asked customer: ${question}`,
    author: input.actor,
  });
  await repository.insertAudit({
    entityType: 'lead',
    entityId: lead.id,
    action: 'lead_updated',
    actor: input.actor,
    detail: `asked customer (email=${emailed})`,
  });
  return { ok: true, emailed };
}

export async function getLeadStats() {
  const leads = await repository.listLeads();
  const byStatus: Record<string, number> = {};
  const bySource: Record<string, number> = {};
  let unassigned = 0;
  for (const lead of leads) {
    byStatus[lead.status] = (byStatus[lead.status] ?? 0) + 1;
    bySource[lead.source] = (bySource[lead.source] ?? 0) + 1;
    if (!lead.assignedTo) unassigned += 1;
  }
  const converted = byStatus['converted'] ?? 0;
  return {
    total: leads.length,
    byStatus,
    bySource,
    unassigned,
    converted,
    conversionRate: leads.length > 0 ? Math.round((converted / leads.length) * 100) : 0,
    openCount: leads.length - converted - (byStatus['unqualified'] ?? 0),
  };
}

// ---------------------------------------------------------------------------
// Mutations (guarded)
// ---------------------------------------------------------------------------

/**
 * Profile edit with optimistic concurrency: the caller passes the `version` it
 * read; a stale version means somebody else saved first → `conflict`.
 * `email`/`notes` are sent as '' to clear them.
 */
export async function updateCustomerRecord(input: {
  id: string;
  version: number;
  name: string;
  phone: string;
  email: string;
  notes: string;
  billingAddress?: string;
  trn?: string;
  preferredLocale?: 'en' | 'ar';
  actor: string;
}): Promise<UpdateCustomerResult> {
  const current = await repository.getCustomer(input.id);
  if (!current) return { ok: false, reason: 'not_found' };
  if (current.version !== input.version) return { ok: false, reason: 'conflict' };

  const phoneNormalized = normalizePhone(input.phone);
  const changed: string[] = [];
  if (input.name !== current.name) changed.push('name');
  if (phoneNormalized !== current.phoneNormalized) changed.push('phone');
  if (normalizeEmail(input.email) !== normalizeEmail(current.email ?? '')) changed.push('email');
  if (input.notes !== (current.notes ?? '')) changed.push('notes');
  const billingChanged: string[] = [];
  if (input.billingAddress !== undefined && input.billingAddress !== (current.billingAddress ?? ''))
    billingChanged.push('billingAddress');
  if (input.trn !== undefined && input.trn !== (current.trn ?? '')) billingChanged.push('trn');
  if (input.preferredLocale !== undefined && input.preferredLocale !== (current.preferredLocale ?? 'en'))
    billingChanged.push('preferredLocale');

  const customer = await repository.updateCustomer({
    id: input.id,
    version: input.version,
    name: input.name,
    phone: input.phone.trim(),
    phoneNormalized,
    email: normalizeEmail(input.email),
    notes: input.notes,
    ...(input.billingAddress !== undefined ? { billingAddress: input.billingAddress } : {}),
    ...(input.trn !== undefined ? { trn: input.trn } : {}),
    ...(input.preferredLocale !== undefined ? { preferredLocale: input.preferredLocale } : {}),
    updatedBy: input.actor,
  });
  if (!customer) return { ok: false, reason: 'conflict' };

  if (billingChanged.length > 0) {
    await repository.insertAudit({
      entityType: 'customer',
      entityId: customer.id,
      action: 'billing_profile_updated',
      actor: input.actor,
      detail: billingChanged.join(', '),
    });
  }

  if (changed.length > 0) {
    await repository.insertAudit({
      entityType: 'customer',
      entityId: customer.id,
      action: 'updated',
      actor: input.actor,
      detail: changed.join(', '),
    });
    // The service-request list shows a denormalized customer_name — keep it in step.
    if (changed.includes('name')) {
      await repository.reassignServiceRequests(customer.id, customer.id, customer.name);
    }
  }
  return { ok: true, customer };
}

/**
 * Status transition through the guarded state machine:
 *   active ⇄ inactive → archived → (restore) active
 * Archiving is blocked while the customer has open service requests.
 */
export async function setCustomerLifecycle(input: {
  id: string;
  version: number;
  to: CustomerStatus;
  actor: string;
}): Promise<LifecycleResult> {
  const current = await repository.getCustomer(input.id);
  if (!current) return { ok: false, reason: 'not_found' };
  if (current.version !== input.version) return { ok: false, reason: 'conflict' };
  if (!STATUS_TRANSITIONS[current.status].includes(input.to)) {
    return { ok: false, reason: 'invalid_transition' };
  }

  if (input.to === 'archived') {
    const requests = await repository.listServiceRequestsByCustomer(input.id);
    // Only Closed and Cancelled requests count as finished. Open, On Hold and
    // any unknown legacy value block archiving (safe default).
    const open = requests.filter(
      (request) => request.status !== 'Closed' && request.status !== 'Cancelled',
    );
    if (open.length > 0) {
      return { ok: false, reason: 'open_requests', blocking: open.map((r) => r.reference) };
    }
  }

  const customer = await repository.setCustomerStatus({
    id: input.id,
    version: input.version,
    status: input.to,
    updatedBy: input.actor,
  });
  if (!customer) return { ok: false, reason: 'conflict' };

  await repository.insertAudit({
    entityType: 'customer',
    entityId: customer.id,
    action: 'status_changed',
    actor: input.actor,
    detail: `${current.status} -> ${input.to}`,
  });
  return { ok: true, customer };
}

/**
 * Merge: every service request and document moves to the target, the source is
 * archived with a permanent `mergedIntoId` pointer, and both rows get audit
 * entries. The source row is never deleted or reused.
 */
export async function mergeCustomerRecords(input: {
  sourceId: string;
  targetId: string;
  actor: string;
}): Promise<MergeResult> {
  if (input.sourceId === input.targetId) return { ok: false, reason: 'same' };

  const source = await repository.getCustomer(input.sourceId);
  const target = await repository.getCustomer(input.targetId);
  if (!source || !target) return { ok: false, reason: 'not_found' };
  if (source.mergedIntoId) return { ok: false, reason: 'source_merged' };
  if (target.mergedIntoId) return { ok: false, reason: 'target_merged' };
  if (target.status === 'archived') return { ok: false, reason: 'target_archived' };

  await repository.reassignServiceRequests(source.id, target.id, target.name);
  await repository.reassignDocuments(source.id, target.id);
  try {
    const { reassignBillingCustomer } = await import('./billing-service');
    await reassignBillingCustomer(source.id, target.id);
  } catch (error) {
    console.error('[customers] billing reassign failed', error);
  }

  const archived = await repository.setCustomerStatus({
    id: source.id,
    version: source.version,
    status: 'archived',
    mergedIntoId: target.id,
    updatedBy: input.actor,
  });
  if (!archived) return { ok: false, reason: 'conflict' };

  await repository.insertAudit({
    entityType: 'customer',
    entityId: source.id,
    action: 'merged',
    actor: input.actor,
    detail: `${source.customerNo} -> ${target.customerNo}`,
  });
  await repository.insertAudit({
    entityType: 'customer',
    entityId: target.id,
    action: 'merged',
    actor: input.actor,
    detail: `${source.customerNo} -> ${target.customerNo}`,
  });
  return { ok: true, target };
}

/** Lead → customer: creates an `active` customer (source `lead`) and stamps the lead.
 *  Duplicate guard (Phase 13b): when the entered phone or the lead email already
 *  belongs to a customer, conversion pauses with `duplicate_warning` unless the
 *  admin forces creation (`force`) or links the lead to that existing customer
 *  (`linkToCustomerId`). */
export async function convertLeadToCustomer(input: {
  leadId: string;
  phone: string;
  actor: string;
  force?: boolean;
  linkToCustomerId?: string;
}): Promise<ConvertLeadResult> {
  const lead = await repository.getLead(input.leadId);
  if (!lead) return { ok: false, reason: 'lead_not_found' };
  if (lead.convertedCustomerId) return { ok: false, reason: 'already_converted' };

  let customer: InternalCustomer | null = null;
  let linkedExisting = false;

  if (input.linkToCustomerId) {
    const existing = await repository.getCustomer(input.linkToCustomerId);
    if (!existing || existing.mergedIntoId) return { ok: false, reason: 'failed' };
    customer = existing;
    linkedExisting = true;
  } else {
    if (!input.force) {
      const duplicates = await findDuplicateCustomers({
        phoneNormalized: normalizePhone(input.phone),
        email: lead.email,
      });
      // Merged-away rows point at their survivor — the survivor is already in
      // the match set via its own phone/email, so drop the shells.
      const live = duplicates.filter((d) => d.id !== lead.convertedCustomerId);
      const shells = await Promise.all(live.map((d) => repository.getCustomer(d.id)));
      const activeDuplicates = live.filter((d, i) => shells[i] && !shells[i]!.mergedIntoId);
      if (activeDuplicates.length > 0) {
        return { ok: false, reason: 'duplicate_warning', duplicates: activeDuplicates };
      }
    }
    customer = await createCustomer({
      name: lead.name,
      phone: input.phone,
      email: lead.email,
      source: 'lead',
      actor: input.actor,
    });
    if (!customer) return { ok: false, reason: 'failed' };
  }

  await repository.setLeadConverted(lead.id, customer.id);

  // Booking leads carry a full service request in waiting: converting the
  // lead creates the customer AND its service request (Phase 13 — nothing
  // from the public website goes direct anymore).
  let requestReference: string | undefined;
  let requestId: string | undefined;
  if (lead.source === 'booking') {
    try {
      const serviceRequest = await createWebsiteServiceRequest({
        customerId: customer.id,
        customerName: customer.name,
        serviceLabel: lead.subject,
        subServiceLabel: lead.subServiceLabel,
        contactMethod: lead.contactMethod || 'call',
        message: lead.message,
      });
      if (serviceRequest) {
        requestReference = serviceRequest.reference;
        requestId = serviceRequest.id;
        await repository.insertAudit({
          entityType: 'service_request',
          entityId: serviceRequest.id,
          action: 'created',
          actor: input.actor,
          detail: `${serviceRequest.reference} (from booking lead)`,
        });
      }
    } catch (error) {
      console.error('[leads] auto service-request creation failed', error);
    }
  }

  await repository.insertAudit({
    entityType: 'lead',
    entityId: lead.id,
    action: 'lead_updated',
    actor: input.actor,
    detail: `converted -> ${customer.customerNo}${linkedExisting ? ' (linked existing)' : ''}${requestReference ? ` · SR ${requestReference}` : ''}`,
  });
  if (!linkedExisting) {
    await repository.insertAudit({
      entityType: 'customer',
      entityId: customer.id,
      action: 'converted',
      actor: input.actor,
      detail: lead.subject,
    });
  }
  return { ok: true, customer, requestReference, requestId };
}

export async function getTracking(
  reference: string,
): Promise<InternalTracking | null> {
  return repository.getTracking(reference);
}

// ---------------------------------------------------------------------------
// Phase 9 — service-request lifecycle, notes, comments & customer actions
// ---------------------------------------------------------------------------

function toPublicComment({
  deletedAt: _deletedAt,
  deletedBy: _deletedBy,
  ...comment
}: CommentRow): InternalServiceRequestComment {
  return comment;
}

function toPublicFile({
  storedName: _storedName,
  deletedAt: _deletedAt,
  deletedBy: _deletedBy,
  ...file
}: RequestFileRow): InternalServiceRequestFile {
  return file;
}

/** Best-effort email to the customer on the request (skipped with no address). */
async function notifyRequestUpdate(
  request: InternalServiceRequest,
  options: { message?: string; actionType?: ServiceRequestAction | null; locale?: string },
): Promise<void> {
  const customer = await repository.getCustomer(request.customerId);
  if (!customer?.email) return;
  await sendServiceRequestUpdateEmail({
    to: customer.email,
    name: customer.name,
    reference: request.reference,
    service: request.service,
    status: request.status,
    stage: request.stage,
    message: options.message,
    actionType: options.actionType ?? null,
    locale: options.locale,
  });
}

async function pendingActionOf(requestId: string): Promise<InternalServiceRequestComment | null> {
  const comments = await repository.listComments(requestId);
  return (
    comments.find(
      (comment) => comment.actionStatus === 'pending' && comment.requiresAction,
    ) ?? null
  );
}

export async function setServiceRequestStatus(input: {
  id: string;
  version: number;
  to: ServiceRequestStatus;
  actor: string;
  reason?: string;
  notify?: boolean;
  locale?: string;
}): Promise<ServiceRequestMutation> {
  const current = await repository.getServiceRequest(input.id);
  if (!current) return { ok: false, reason: 'not_found' };
  if (current.version !== input.version) return { ok: false, reason: 'conflict' };
  if (!canTransitionStatus(current.status, input.to)) {
    return { ok: false, reason: 'invalid_transition' };
  }

  const reason = (input.reason ?? '').trim();
  if (statusRequiresReason(input.to) && reason.length < 2) {
    return { ok: false, reason: 'reason_required' };
  }

  const request = await repository.updateServiceRequest({
    id: input.id,
    version: input.version,
    status: input.to,
  });
  if (!request) return { ok: false, reason: 'conflict' };

  await repository.insertAudit({
    entityType: 'service_request',
    entityId: request.id,
    action: 'status_changed',
    actor: input.actor,
    detail: `${current.status} -> ${input.to}${reason ? ` (${reason})` : ''}`,
  });

  // Closing/cancelling ends any outstanding customer action.
  if (input.to === 'Closed' || input.to === 'Cancelled') {
    const pending = await pendingActionOf(request.id);
    if (pending) {
      await repository.updateCommentAction(pending.id, {
        actionStatus: 'cancelled',
        actionCompletedAt: new Date().toISOString(),
        actionCompletedBy: 'staff',
      });
      await repository.insertAudit({
        entityType: 'service_request',
        entityId: request.id,
        action: 'action_cancelled',
        actor: input.actor,
        detail: `${pending.requiresAction} (request ${input.to.toLowerCase()})`,
      });
    }
  }

  if (input.notify) {
    await notifyRequestUpdate(request, { message: reason || undefined, locale: input.locale });
  }
  return { ok: true, request };
}

export async function setServiceRequestStage(input: {
  id: string;
  version: number;
  stage: ServiceRequestStage;
  actor: string;
  notify?: boolean;
  locale?: string;
}): Promise<ServiceRequestMutation> {
  const current = await repository.getServiceRequest(input.id);
  if (!current) return { ok: false, reason: 'not_found' };
  if (current.version !== input.version) return { ok: false, reason: 'conflict' };
  if (!canMoveStage(current.status)) return { ok: false, reason: 'locked' };
  if (!isServiceRequestStage(input.stage)) return { ok: false, reason: 'invalid_stage' };
  if (current.stage === input.stage) return { ok: true, request: current };

  const request = await repository.updateServiceRequest({
    id: input.id,
    version: input.version,
    stage: input.stage,
  });
  if (!request) return { ok: false, reason: 'conflict' };

  await repository.insertAudit({
    entityType: 'service_request',
    entityId: request.id,
    action: 'stage_changed',
    actor: input.actor,
    detail: `${current.stage} -> ${input.stage}`,
  });
  if (input.notify) await notifyRequestUpdate(request, { locale: input.locale });
  return { ok: true, request };
}

export async function updateServiceRequestNote(input: {
  id: string;
  version: number;
  notes: string;
  actor: string;
}): Promise<ServiceRequestMutation> {
  const current = await repository.getServiceRequest(input.id);
  if (!current) return { ok: false, reason: 'not_found' };
  if (current.version !== input.version) return { ok: false, reason: 'conflict' };
  if (input.notes.length > NOTE_MAX_LENGTH) return { ok: false, reason: 'validation' };
  if (input.notes === (current.internalNotes ?? '')) return { ok: true, request: current };

  const request = await repository.updateServiceRequest({
    id: input.id,
    version: input.version,
    internalNotes: input.notes,
  });
  if (!request) return { ok: false, reason: 'conflict' };

  await repository.insertAudit({
    entityType: 'service_request',
    entityId: request.id,
    action: 'note_updated',
    actor: input.actor,
    detail: 'internal note',
  });
  return { ok: true, request };
}

export async function addServiceRequestComment(input: {
  requestId: string;
  body: string;
  visibility: 'internal' | 'customer';
  action?: ServiceRequestAction | null;
  actor: string;
  notify?: boolean;
  locale?: string;
}): Promise<AddCommentResult> {
  const request = await repository.getServiceRequest(input.requestId);
  if (!request) return { ok: false, reason: 'not_found' };

  const body = input.body.trim();
  if (!body || body.length > COMMENT_MAX_LENGTH) return { ok: false, reason: 'validation' };

  const action = input.action ?? null;
  if (action && input.visibility !== 'customer') return { ok: false, reason: 'validation' };
  if (action && (request.status === 'Closed' || request.status === 'Cancelled')) {
    return { ok: false, reason: 'validation' };
  }
  if (action && action !== 'reply' && action !== 'upload') {
    return { ok: false, reason: 'validation' };
  }
  if (action && (await pendingActionOf(request.id))) {
    return { ok: false, reason: 'pending_action' };
  }

  const comment = await repository.insertComment({
    requestId: request.id,
    body,
    visibility: input.visibility,
    authorType: 'staff',
    author: input.actor,
    requiresAction: action ?? undefined,
    actionStatus: action ? 'pending' : undefined,
  });
  await repository.touchServiceRequest(request.id);

  await repository.insertAudit({
    entityType: 'service_request',
    entityId: request.id,
    action: 'comment_added',
    actor: input.actor,
    detail: `${input.visibility}${action ? ` · ${action} requested` : ''}: ${auditSnippet(body)}`,
  });

  if (input.visibility === 'customer' && input.notify) {
    await notifyRequestUpdate(request, {
      message: body,
      actionType: action,
      locale: input.locale,
    });
  }
  return { ok: true, comment };
}

export async function completeServiceRequestAction(input: {
  commentId: string;
  actor: string;
  outcome: 'completed' | 'cancelled';
  notify?: boolean;
  locale?: string;
}): Promise<CommentActionResult> {
  const comment = await repository.getComment(input.commentId);
  if (!comment || comment.deletedAt || !comment.requiresAction) {
    return { ok: false, reason: 'not_found' };
  }
  if (comment.actionStatus !== 'pending') return { ok: false, reason: 'not_pending' };

  const updated = await repository.updateCommentAction(comment.id, {
    actionStatus: input.outcome,
    actionCompletedAt: new Date().toISOString(),
    actionCompletedBy: 'staff',
  });
  if (!updated) return { ok: false, reason: 'not_found' };

  const request = await repository.getServiceRequest(comment.requestId);
  if (request) {
    await repository.touchServiceRequest(request.id);
    await repository.insertAudit({
      entityType: 'service_request',
      entityId: request.id,
      action: input.outcome === 'completed' ? 'action_completed' : 'action_cancelled',
      actor: input.actor,
      detail: `${comment.requiresAction}: ${auditSnippet(comment.body)}`,
    });
    if (input.outcome === 'cancelled' && input.notify) {
      await notifyRequestUpdate(request, { locale: input.locale });
    }
  }
  return { ok: true, comment: updated };
}

export async function removeServiceRequestComment(input: {
  commentId: string;
  actor: string;
}): Promise<CommentActionResult> {
  const comment = await repository.getComment(input.commentId);
  if (!comment || comment.deletedAt) return { ok: false, reason: 'not_found' };

  if (!(await repository.softDeleteComment(comment.id, input.actor))) {
    return { ok: false, reason: 'not_found' };
  }
  if (comment.actionStatus === 'pending') {
    await repository.updateCommentAction(comment.id, {
      actionStatus: 'cancelled',
      actionCompletedAt: new Date().toISOString(),
      actionCompletedBy: 'staff',
    });
  }
  await repository.softDeleteRequestFilesByComment(comment.id, input.actor);

  await repository.touchServiceRequest(comment.requestId);
  await repository.insertAudit({
    entityType: 'service_request',
    entityId: comment.requestId,
    action: 'comment_removed',
    actor: input.actor,
    detail: `${comment.visibility}: ${auditSnippet(comment.body)}`,
  });
  if (comment.actionStatus === 'pending') {
    await repository.insertAudit({
      entityType: 'service_request',
      entityId: comment.requestId,
      action: 'action_cancelled',
      actor: input.actor,
      detail: `${comment.requiresAction} (comment deleted)`,
    });
  }

  const { deletedAt: _deletedAt, deletedBy: _deletedBy, ...publicComment } = comment;
  return { ok: true, comment: publicComment };
}

async function verifyRequestAccess(input: {
  reference: string;
  phoneLast4: string;
  clientKey?: string;
}): Promise<
  | { ok: true; request: InternalServiceRequest; customer: InternalCustomer }
  | { ok: false; reason: 'not_found' | 'verification_failed' | 'rate_limited' }
> {
  const request = await repository.findServiceRequestByReference(input.reference);
  if (!request) return { ok: false, reason: 'not_found' };

  const last4 = normalizePhoneLast4(input.phoneLast4);
  if (!last4) return { ok: false, reason: 'verification_failed' };

  const attemptKey = `verify:${input.clientKey ?? 'anonymous'}:${request.reference}`;
  if (!takeVerifyAttempt(attemptKey)) return { ok: false, reason: 'rate_limited' };

  const customer = await repository.getCustomer(request.customerId);
  if (!customer || !phoneMatchesLast4(customer.phone, last4)) {
    return { ok: false, reason: 'verification_failed' };
  }
  return { ok: true, request, customer };
}

async function buildPublicComments(requestId: string): Promise<PublicTrackingComment[]> {
  const [comments, files] = await Promise.all([
    repository.listComments(requestId),
    repository.listRequestFiles(requestId),
  ]);
  const filesByComment = new Map<string, InternalServiceRequestFile[]>();
  for (const file of files) {
    if (!file.commentId) continue;
    const list = filesByComment.get(file.commentId) ?? [];
    list.push(toPublicFile(file));
    filesByComment.set(file.commentId, list);
  }

  return comments
    .filter((comment) => comment.visibility === 'customer')
    .map((comment) => ({
      id: comment.id,
      body: comment.body,
      authorType: comment.authorType,
      requiresAction: comment.requiresAction,
      actionStatus: comment.actionStatus,
      replyToId: comment.replyToId,
      createdAt: comment.createdAt,
      files: (filesByComment.get(comment.id) ?? []).map((file) => ({
        originalName: file.originalName,
        sizeBytes: file.sizeBytes,
        createdAt: file.createdAt,
      })),
    }));
}

/**
 * Verifies reference + last-4 phone and returns the public thread.
 * Internal comments and notes are NEVER part of this payload.
 */
export async function getPublicTracking(input: {
  reference: string;
  phoneLast4: string;
  clientKey?: string;
}): Promise<PublicTrackingResult> {
  const access = await verifyRequestAccess(input);
  if (!access.ok) return { ok: false, reason: access.reason };

  const comments = await buildPublicComments(access.request.id);
  const pending = comments.find(
    (comment) => comment.actionStatus === 'pending' && comment.requiresAction,
  );

  // Phase 10: read-only billing summaries after verification. Accept/decline
  // is staff-only by owner decision — customers only view/print here.
  let billing: InternalTrackingDetails['billing'];
  try {
    const { getPublicBilling } = await import('./billing-service');
    billing = await getPublicBilling(access.request.customerId);
  } catch (error) {
    console.error('[tracking] billing summaries unavailable', error);
  }

  return {
    ok: true,
    tracking: {
      reference: access.request.reference,
      name: access.request.customerName,
      subject: access.request.service,
      stage: access.request.stage,
      status: access.request.status,
      modified: access.request.updatedAt,
      comments,
      pendingAction: pending
        ? { commentId: pending.id, type: pending.requiresAction! }
        : null,
      billing,
    },
  };
}

async function accessibleActionComment(input: {
  requestId: string;
  commentId: string;
  type: ServiceRequestAction;
}): Promise<CommentRow | null> {
  const comment = await repository.getComment(input.commentId);
  if (!comment || comment.deletedAt) return null;
  if (comment.requestId !== input.requestId) return null;
  if (comment.visibility !== 'customer') return null;
  if (comment.requiresAction !== input.type) return null;
  if (comment.actionStatus !== 'pending') return null;
  return comment;
}

export async function customerReplyToAction(input: {
  reference: string;
  phoneLast4: string;
  commentId: string;
  body: string;
  clientKey?: string;
}): Promise<CustomerReplyResult> {
  const access = await verifyRequestAccess(input);
  if (!access.ok) return { ok: false, reason: access.reason };

  const actionComment = await accessibleActionComment({
    requestId: access.request.id,
    commentId: input.commentId,
    type: 'reply',
  });
  if (!actionComment) return { ok: false, reason: 'action_not_pending' };

  const body = input.body.trim();
  if (!body || body.length > COMMENT_MAX_LENGTH) return { ok: false, reason: 'validation' };

  const comment = await repository.insertComment({
    requestId: access.request.id,
    body,
    visibility: 'customer',
    authorType: 'customer',
    author: 'customer',
    replyToId: actionComment.id,
  });
  await repository.updateCommentAction(actionComment.id, {
    actionStatus: 'completed',
    actionCompletedAt: new Date().toISOString(),
    actionCompletedBy: 'customer',
  });
  await repository.touchServiceRequest(access.request.id);

  await repository.insertAudit({
    entityType: 'service_request',
    entityId: access.request.id,
    action: 'customer_replied',
    actor: 'customer',
    detail: auditSnippet(body),
  });
  return { ok: true, comment };
}

export async function customerUploadToAction(input: {
  reference: string;
  phoneLast4: string;
  commentId: string;
  files: { name: string; bytes: Uint8Array }[];
  clientKey?: string;
}): Promise<CustomerUploadResult> {
  const access = await verifyRequestAccess(input);
  if (!access.ok) return { ok: false, reason: access.reason };

  const actionComment = await accessibleActionComment({
    requestId: access.request.id,
    commentId: input.commentId,
    type: 'upload',
  });
  if (!actionComment) return { ok: false, reason: 'action_not_pending' };

  if (input.files.length === 0) return { ok: false, reason: 'no_files' };
  if (input.files.length > CUSTOMER_UPLOAD_MAX_FILES) return { ok: false, reason: 'too_many' };

  const totalBytes = input.files.reduce((sum, file) => sum + file.bytes.length, 0);
  if (totalBytes > CUSTOMER_UPLOAD_MAX_TOTAL_BYTES) return { ok: false, reason: 'too_large' };

  const storage = getDocumentStorage();
  const saved: InternalServiceRequestFile[] = [];
  const skipped: SkippedDocument[] = [];

  for (const file of input.files) {
    if (!isCustomerUploadName(file.name)) {
      skipped.push({ name: file.name, reason: 'typeNotAllowed' });
      continue;
    }
    if (file.bytes.length > CUSTOMER_UPLOAD_MAX_FILE_BYTES) {
      skipped.push({ name: file.name, reason: 'tooLarge' });
      continue;
    }
    const inspected = inspectDocument({ name: file.name, bytes: file.bytes });
    if (!inspected.ok) {
      skipped.push({ name: inspected.name || file.name, reason: inspected.reason });
      continue;
    }

    let storedName: string | null = null;
    try {
      const stored = await storage.put(file.bytes);
      storedName = stored.storedName;
      const record: InternalServiceRequestFile = {
        id: randomUUID(),
        requestId: access.request.id,
        commentId: actionComment.id,
        originalName: inspected.name,
        mimeType: inspected.mimeType,
        sizeBytes: inspected.size,
        sha256: stored.sha256,
        uploadedBy: 'customer',
        createdAt: new Date().toISOString(),
      };
      await repository.insertRequestFile({ ...record, storedName });
      saved.push(record);
    } catch (error) {
      if (storedName) await storage.remove(storedName).catch(() => {});
      console.error('[service-request] could not store a customer file', inspected.name, error);
      skipped.push({ name: inspected.name, reason: 'storageFailed' });
    }
  }

  if (saved.length > 0) {
    await repository.updateCommentAction(actionComment.id, {
      actionStatus: 'completed',
      actionCompletedAt: new Date().toISOString(),
      actionCompletedBy: 'customer',
    });
    await repository.touchServiceRequest(access.request.id);
    await repository.insertAudit({
      entityType: 'service_request',
      entityId: access.request.id,
      action: 'customer_uploaded',
      actor: 'customer',
      detail: `${saved.length} file(s): ${saved.map((file) => file.originalName).join(', ')}`,
    });
  }

  return { ok: true, saved, skipped };
}

/**
 * Opens a customer-uploaded file for the protected admin download route.
 * Only a non-deleted file that belongs to the request in the URL is served.
 */
export async function openServiceRequestFile(
  requestId: string,
  fileId: string,
): Promise<OpenedRequestFile | null> {
  const row = await repository.getRequestFile(fileId);
  if (!row || row.requestId !== requestId || row.deletedAt) return null;

  const opened = await getDocumentStorage().open(row.storedName);
  if (!opened) return null;
  return { file: toPublicFile(row), stream: opened.stream, size: opened.size };
}

// ---------------------------------------------------------------------------
// Documents (Phase 8.5) — the rules in ./documents.ts are enforced here
// ---------------------------------------------------------------------------

/** The stored row without the on-disk name and the soft-delete stamp. */
function toPublicDocument({
  storedName: _storedName,
  deletedAt: _deletedAt,
  deletedBy: _deletedBy,
  ...document
}: DocumentRow): InternalCustomerDocument {
  return document;
}

/** Active (non-deleted) documents of one customer, in the order they were attached. */
export async function listCustomerDocuments(
  customerId: string,
): Promise<InternalCustomerDocument[]> {
  const rows = await repository.listDocuments(customerId);
  return rows.map(toPublicDocument);
}

/**
 * Attaches several files to a customer in one call. Every file is checked on
 * its own: valid files are saved, each invalid one is skipped and reported, so
 * one bad file never throws away the rest. Too many files, or a combined size
 * over the limit, rejects the whole upload before anything is written.
 */
export async function addCustomerDocuments(input: {
  customerId: string;
  actor: string;
  /** Raw uploads; the byte length is the source of truth for the size. */
  files: { name: string; bytes: Uint8Array }[];
}): Promise<AddDocumentsResult> {
  const customer = await repository.getCustomer(input.customerId);
  if (!customer) return { ok: false, reason: 'not_found' };
  if (customer.mergedIntoId) return { ok: false, reason: 'merged' };
  if (input.files.length === 0) return { ok: false, reason: 'no_files' };
  if (input.files.length > MAX_DOCUMENTS_PER_UPLOAD) return { ok: false, reason: 'too_many' };

  const totalBytes = input.files.reduce((sum, file) => sum + file.bytes.length, 0);
  if (totalBytes > MAX_UPLOAD_TOTAL_BYTES) return { ok: false, reason: 'too_large' };

  const storage = getDocumentStorage();
  const saved: InternalCustomerDocument[] = [];
  const skipped: SkippedDocument[] = [];

  for (const file of input.files) {
    const inspected = inspectDocument({ name: file.name, bytes: file.bytes });
    if (!inspected.ok) {
      skipped.push({ name: inspected.name || file.name, reason: inspected.reason });
      continue;
    }

    let storedName: string | null = null;
    try {
      const stored = await storage.put(file.bytes);
      storedName = stored.storedName;
      const document: InternalCustomerDocument = {
        id: randomUUID(),
        customerId: customer.id,
        originalName: inspected.name,
        mimeType: inspected.mimeType,
        sizeBytes: inspected.size,
        sha256: stored.sha256,
        uploadedBy: input.actor,
        createdAt: new Date().toISOString(),
      };
      await repository.insertDocument({ ...document, storedName });
      saved.push(document);
    } catch (error) {
      // Never leave a file behind when its row could not be written.
      if (storedName) await storage.remove(storedName).catch(() => {});
      console.error('[documents] could not store a file', inspected.name, error);
      skipped.push({ name: inspected.name, reason: 'storageFailed' });
    }
  }

  if (saved.length > 0) {
    await repository.insertAudit({
      entityType: 'customer',
      entityId: customer.id,
      action: 'document_added',
      actor: input.actor,
      detail: `${saved.length} file(s): ${saved.map((document) => document.originalName).join(', ')}`,
    });
  }
  return { ok: true, saved, skipped };
}

/**
 * Soft-deletes one document of a customer. The row and the file stay on disk
 * (data retention); the document simply stops being listed and downloadable.
 */
export async function removeCustomerDocument(input: {
  customerId: string;
  documentId: string;
  actor: string;
}): Promise<RemoveDocumentResult> {
  const customer = await repository.getCustomer(input.customerId);
  if (!customer) return { ok: false, reason: 'not_found' };
  if (customer.mergedIntoId) return { ok: false, reason: 'merged' };

  const row = await repository.getDocument(input.documentId);
  if (!row || row.customerId !== input.customerId || row.deletedAt) {
    return { ok: false, reason: 'not_found' };
  }
  if (!(await repository.softDeleteDocument(row.id, input.actor))) {
    return { ok: false, reason: 'not_found' };
  }

  const document = toPublicDocument(row);
  await repository.insertAudit({
    entityType: 'customer',
    entityId: customer.id,
    action: 'document_removed',
    actor: input.actor,
    detail: document.originalName,
  });
  return { ok: true, document };
}

/**
 * Opens a document for download. Only a non-deleted document that belongs to
 * the given customer is served; anything else is `null` (the route answers 404).
 */
export async function openCustomerDocument(
  customerId: string,
  documentId: string,
): Promise<OpenedDocument | null> {
  const row = await repository.getDocument(documentId);
  if (!row || row.customerId !== customerId || row.deletedAt) return null;

  const opened = await getDocumentStorage().open(row.storedName);
  if (!opened) return null;
  return { document: toPublicDocument(row), stream: opened.stream, size: opened.size };
}
