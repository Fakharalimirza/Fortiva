'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin, requirePermissionForAction } from '@/lib/internal/auth';
import { addLeadNote, askCustomerFromLead, updateLeadRecord } from '@/lib/internal/service';
import { requestReview } from '@/lib/internal/review-service';

export type LeadActionState =
  | { status: 'idle' }
  | { status: 'success' }
  | { status: 'error'; reason: 'validation' | 'not_found' | 'conflict' | 'locked' | 'missing_email' | 'forbidden' | 'failed' };

function revalidateLeads() {
  revalidatePath('/en/admin/leads', 'layout');
  revalidatePath('/ar/admin/leads', 'layout');
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();

export async function updateLeadAction(
  _prev: LeadActionState,
  formData: FormData,
): Promise<LeadActionState> {
  const session = await requirePermissionForAction('leads.edit');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const version = Number(str(formData, 'version'));
  const result = await updateLeadRecord({
    id: str(formData, 'id'),
    version: Number.isSafeInteger(version) ? version : -1,
    status: str(formData, 'status') || undefined,
    assignedTo: str(formData, 'assignedTo'),
    priority: str(formData, 'priority') || undefined,
    phone: str(formData, 'phone'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateLeads();
  return { status: 'success' };
}

export async function addLeadNoteAction(
  _prev: LeadActionState,
  formData: FormData,
): Promise<LeadActionState> {
  const session = await requirePermissionForAction('leads.edit');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await addLeadNote({
    leadId: str(formData, 'leadId'),
    body: str(formData, 'body'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateLeads();
  return { status: 'success' };
}

export async function askCustomerAction(
  _prev: LeadActionState,
  formData: FormData,
): Promise<LeadActionState> {
  const session = await requirePermissionForAction('leads.edit');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await askCustomerFromLead({
    leadId: str(formData, 'leadId'),
    question: str(formData, 'question'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateLeads();
  return { status: 'success' };
}

export type ReviewRequestActionState =
  | { status: 'idle' }
  | { status: 'success'; emailed: boolean }
  | { status: 'error'; reason: 'not_found' | 'missing_email' | 'forbidden' | 'failed' };

export async function requestReviewAction(
  _prev: ReviewRequestActionState,
  formData: FormData,
): Promise<ReviewRequestActionState> {
  const session = await requirePermissionForAction('reviews.ask');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await requestReview({
    customerId: str(formData, 'customerId') || undefined,
    requestId: str(formData, 'requestId') || undefined,
    actor: session.email,
    locale: str(formData, 'locale') || undefined,
  });
  if (!result.ok) {
    const reason =
      result.reason === 'not_found' || result.reason === 'missing_email' ? result.reason : 'failed';
    return { status: 'error', reason };
  }
  revalidatePath('/en/admin/service-requests', 'layout');
  revalidatePath('/ar/admin/service-requests', 'layout');
  revalidatePath('/en/admin/customers', 'layout');
  revalidatePath('/ar/admin/customers', 'layout');
  return { status: 'success', emailed: result.emailed };
}
