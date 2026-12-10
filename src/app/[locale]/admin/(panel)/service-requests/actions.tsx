'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireAdmin, requirePermissionForAction } from '@/lib/internal/auth';
import {
  addServiceRequestComment,
  completeServiceRequestAction,
  removeServiceRequestComment,
  setServiceRequestStage,
  setServiceRequestStatus,
  updateServiceRequestNote,
} from '@/lib/internal/service';
import type { ServiceRequestStage } from '@/lib/internal/types';
import {
  COMMENT_MAX_LENGTH,
  NOTE_MAX_LENGTH,
} from '@/lib/internal/service-request-rules';

// Service-request admin actions (Phase 9). Same conventions as the customer
// actions: requireAdmin first, one zod schema per action, translation KEYS
// returned (the client renders them), and the service layer enforces every rule.

export type ServiceRequestActionState =
  | { status: 'idle' }
  | { status: 'success'; messageKey: string; params?: Record<string, string | number> }
  | { status: 'error'; messageKey: string; params?: Record<string, string | number> };

/** Revalidate every surface a request mutation can change, in both locales. */
function revalidateRequestPages(requestId?: string, customerId?: string): void {
  for (const locale of ['en', 'ar']) {
    revalidatePath(`/${locale}/admin`);
    revalidatePath(`/${locale}/admin/service-requests`);
    revalidatePath(`/${locale}/admin/customers`);
    revalidatePath(`/${locale}/track`);
    if (requestId) revalidatePath(`/${locale}/admin/service-requests/${requestId}`);
    if (customerId) revalidatePath(`/${locale}/admin/customers/${customerId}`);
  }
}

function mutationError(reason: string): ServiceRequestActionState {
  switch (reason) {
    case 'not_found':
      return { status: 'error', messageKey: 'error.notFound' };
    case 'conflict':
      return { status: 'error', messageKey: 'error.conflict' };
    case 'invalid_transition':
      return { status: 'error', messageKey: 'error.invalidTransition' };
    case 'invalid_stage':
      return { status: 'error', messageKey: 'error.invalidStage' };
    case 'locked':
      return { status: 'error', messageKey: 'error.locked' };
    case 'forbidden':
      return { status: 'error', messageKey: 'error.forbidden' };
    case 'reason_required':
      return { status: 'error', messageKey: 'error.reasonRequired' };
    default:
      return { status: 'error', messageKey: 'error.validation' };
  }
}

const notifyOf = (formData: FormData) => String(formData.get('notify') ?? '') === '1';

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

const setStatusSchema = z.object({
  id: z.string().min(1),
  version: z.coerce.number().int().positive(),
  to: z.enum(['Open', 'On Hold', 'Closed', 'Cancelled']),
  reason: z.string().trim().max(500).or(z.literal('')),
  customerId: z.string().optional(),
});

export async function setServiceRequestStatusAction(
  _prev: ServiceRequestActionState,
  formData: FormData,
): Promise<ServiceRequestActionState> {
  const session = await requirePermissionForAction('requests.edit');
  if (!session) return mutationError('forbidden');
  const parsed = setStatusSchema.safeParse({
    id: String(formData.get('id') ?? ''),
    version: String(formData.get('version') ?? ''),
    to: String(formData.get('to') ?? ''),
    reason: String(formData.get('reason') ?? ''),
    customerId: String(formData.get('customerId') ?? '') || undefined,
  });
  if (!parsed.success) return { status: 'error', messageKey: 'error.validation' };

  const result = await setServiceRequestStatus({
    id: parsed.data.id,
    version: parsed.data.version,
    to: parsed.data.to,
    reason: parsed.data.reason,
    actor: session.email,
    notify: notifyOf(formData),
  });
  if (!result.ok) return mutationError(result.reason);

  revalidateRequestPages(result.request.id, parsed.data.customerId);
  return {
    status: 'success',
    messageKey: 'messages.statusSuccess',
    params: { status: result.request.status },
  };
}

// ---------------------------------------------------------------------------
// Stage
// ---------------------------------------------------------------------------

const setStageSchema = z.object({
  id: z.string().min(1),
  version: z.coerce.number().int().positive(),
  stage: z.string().min(1).max(64),
  customerId: z.string().optional(),
});

export async function setServiceRequestStageAction(
  _prev: ServiceRequestActionState,
  formData: FormData,
): Promise<ServiceRequestActionState> {
  const session = await requirePermissionForAction('requests.edit');
  if (!session) return mutationError('forbidden');
  const parsed = setStageSchema.safeParse({
    id: String(formData.get('id') ?? ''),
    version: String(formData.get('version') ?? ''),
    stage: String(formData.get('stage') ?? ''),
    customerId: String(formData.get('customerId') ?? '') || undefined,
  });
  if (!parsed.success) return { status: 'error', messageKey: 'error.validation' };

  const result = await setServiceRequestStage({
    id: parsed.data.id,
    version: parsed.data.version,
    stage: parsed.data.stage as ServiceRequestStage,
    actor: session.email,
    notify: notifyOf(formData),
  });
  if (!result.ok) return mutationError(result.reason);

  revalidateRequestPages(result.request.id, parsed.data.customerId);
  return {
    status: 'success',
    messageKey: 'messages.stageSuccess',
    params: { stage: result.request.stage },
  };
}

// ---------------------------------------------------------------------------
// Internal note
// ---------------------------------------------------------------------------

const noteSchema = z.object({
  id: z.string().min(1),
  version: z.coerce.number().int().positive(),
  notes: z.string().max(NOTE_MAX_LENGTH).or(z.literal('')),
  customerId: z.string().optional(),
});

export async function saveServiceRequestNoteAction(
  _prev: ServiceRequestActionState,
  formData: FormData,
): Promise<ServiceRequestActionState> {
  const session = await requirePermissionForAction('requests.edit');
  if (!session) return mutationError('forbidden');
  const parsed = noteSchema.safeParse({
    id: String(formData.get('id') ?? ''),
    version: String(formData.get('version') ?? ''),
    notes: String(formData.get('notes') ?? ''),
    customerId: String(formData.get('customerId') ?? '') || undefined,
  });
  if (!parsed.success) return { status: 'error', messageKey: 'error.validation' };

  const result = await updateServiceRequestNote({
    id: parsed.data.id,
    version: parsed.data.version,
    notes: parsed.data.notes,
    actor: session.email,
  });
  if (!result.ok) return mutationError(result.reason);

  revalidateRequestPages(result.request.id, parsed.data.customerId);
  return { status: 'success', messageKey: 'messages.noteSaved' };
}

// ---------------------------------------------------------------------------
// Comments & actions
// ---------------------------------------------------------------------------

const addCommentSchema = z.object({
  requestId: z.string().min(1),
  body: z.string().trim().min(1).max(COMMENT_MAX_LENGTH),
  visibility: z.enum(['internal', 'customer']),
  action: z.enum(['', 'reply', 'upload']).default(''),
  customerId: z.string().optional(),
});

export async function addServiceRequestCommentAction(
  _prev: ServiceRequestActionState,
  formData: FormData,
): Promise<ServiceRequestActionState> {
  const session = await requirePermissionForAction('requests.edit');
  if (!session) return mutationError('forbidden');
  const parsed = addCommentSchema.safeParse({
    requestId: String(formData.get('requestId') ?? ''),
    body: String(formData.get('body') ?? ''),
    visibility: String(formData.get('visibility') ?? 'internal'),
    action: String(formData.get('action') ?? ''),
    customerId: String(formData.get('customerId') ?? '') || undefined,
  });
  if (!parsed.success) return { status: 'error', messageKey: 'error.validation' };

  const result = await addServiceRequestComment({
    requestId: parsed.data.requestId,
    body: parsed.data.body,
    visibility: parsed.data.visibility,
    action: parsed.data.action || null,
    actor: session.email,
    notify: notifyOf(formData),
  });
  if (!result.ok) {
    return {
      status: 'error',
      messageKey:
        result.reason === 'pending_action'
          ? 'error.pendingActionExists'
          : result.reason === 'not_found'
            ? 'error.notFound'
            : 'error.validation',
    };
  }

  revalidateRequestPages(parsed.data.requestId, parsed.data.customerId);
  return {
    status: 'success',
    messageKey: 'messages.commentAdded',
    params: { visibility: result.comment.visibility },
  };
}

const actionCommentSchema = z.object({
  requestId: z.string().min(1),
  commentId: z.string().min(1),
  outcome: z.enum(['completed', 'cancelled']),
  customerId: z.string().optional(),
});

export async function completeServiceRequestActionAction(
  _prev: ServiceRequestActionState,
  formData: FormData,
): Promise<ServiceRequestActionState> {
  const session = await requirePermissionForAction('requests.edit');
  if (!session) return mutationError('forbidden');
  const parsed = actionCommentSchema.safeParse({
    requestId: String(formData.get('requestId') ?? ''),
    commentId: String(formData.get('commentId') ?? ''),
    outcome: String(formData.get('outcome') ?? ''),
    customerId: String(formData.get('customerId') ?? '') || undefined,
  });
  if (!parsed.success) return { status: 'error', messageKey: 'error.validation' };

  const result = await completeServiceRequestAction({
    commentId: parsed.data.commentId,
    actor: session.email,
    outcome: parsed.data.outcome,
    notify: notifyOf(formData),
  });
  if (!result.ok) {
    return {
      status: 'error',
      messageKey: result.reason === 'not_found' ? 'error.notFound' : 'error.actionNotPending',
    };
  }

  revalidateRequestPages(parsed.data.requestId, parsed.data.customerId);
  return {
    status: 'success',
    messageKey: parsed.data.outcome === 'completed' ? 'messages.actionCompleted' : 'messages.actionCancelled',
  };
}

const deleteCommentSchema = z.object({
  requestId: z.string().min(1),
  commentId: z.string().min(1),
  customerId: z.string().optional(),
});

export async function deleteServiceRequestCommentAction(
  _prev: ServiceRequestActionState,
  formData: FormData,
): Promise<ServiceRequestActionState> {
  const session = await requirePermissionForAction('requests.edit');
  if (!session) return mutationError('forbidden');
  const parsed = deleteCommentSchema.safeParse({
    requestId: String(formData.get('requestId') ?? ''),
    commentId: String(formData.get('commentId') ?? ''),
    customerId: String(formData.get('customerId') ?? '') || undefined,
  });
  if (!parsed.success) return { status: 'error', messageKey: 'error.validation' };

  const result = await removeServiceRequestComment({
    commentId: parsed.data.commentId,
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', messageKey: 'error.notFound' };

  revalidateRequestPages(parsed.data.requestId, parsed.data.customerId);
  return { status: 'success', messageKey: 'messages.commentDeleted' };
}
