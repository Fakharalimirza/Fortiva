// Service-request lifecycle rules — pure module (no I/O, no server-only
// imports), so the state machine and the limits can be tested directly and
// mirrored by the admin/track UI. The service layer is the enforcer.

import {
  SERVICE_REQUEST_STAGES,
  SERVICE_REQUEST_STATUSES,
  type ServiceRequestStage,
  type ServiceRequestStatus,
} from './types';
import { extensionOf } from './documents';

/** Allowed status transitions (single source of truth). */
export const SERVICE_STATUS_TRANSITIONS: Record<
  ServiceRequestStatus,
  readonly ServiceRequestStatus[]
> = {
  Open: ['On Hold', 'Closed', 'Cancelled'],
  'On Hold': ['Open', 'Closed', 'Cancelled'],
  Closed: ['Open'],
  Cancelled: ['Open'],
};

/** Closing or cancelling always needs a written reason (stored in the audit log). */
export function statusRequiresReason(to: ServiceRequestStatus): boolean {
  return to === 'Closed' || to === 'Cancelled';
}

export function canTransitionStatus(
  from: ServiceRequestStatus,
  to: ServiceRequestStatus,
): boolean {
  return from !== to && SERVICE_STATUS_TRANSITIONS[from].includes(to);
}

export function isServiceRequestStatus(value: string): value is ServiceRequestStatus {
  return (SERVICE_REQUEST_STATUSES as readonly string[]).includes(value);
}

export function isServiceRequestStage(value: string): value is ServiceRequestStage {
  return (SERVICE_REQUEST_STAGES as readonly string[]).includes(value);
}

/** The next stage in the workflow, or null when already Delivered. */
export function nextStage(stage: ServiceRequestStage): ServiceRequestStage | null {
  const index = SERVICE_REQUEST_STAGES.indexOf(stage);
  if (index < 0 || index >= SERVICE_REQUEST_STAGES.length - 1) return null;
  return SERVICE_REQUEST_STAGES[index + 1];
}

/** True when the stage may move at all (only an Open request is not locked). */
export function canMoveStage(status: ServiceRequestStatus): boolean {
  return status === 'Open';
}

/** Only messages from Fortiva are visible publicly; internal discussion never is. */
export const NOTE_MAX_LENGTH = 5000;
export const COMMENT_MAX_LENGTH = 2000;
/** Short snippet stored in the audit log instead of the whole comment. */
export const AUDIT_SNIPPET_MAX_LENGTH = 80;

/** Customer uploads are stricter than staff document uploads. */
export const CUSTOMER_UPLOAD_MAX_FILES = 10;
export const CUSTOMER_UPLOAD_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const CUSTOMER_UPLOAD_MAX_TOTAL_BYTES = 25 * 1024 * 1024;
export const CUSTOMER_UPLOAD_EXTENSIONS = [
  'pdf',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'heic',
] as const;

export function isCustomerUploadName(name: string): boolean {
  const extension = extensionOf(name);
  return (CUSTOMER_UPLOAD_EXTENSIONS as readonly string[]).includes(extension);
}

/** One-line audit excerpt of a comment body. */
export function auditSnippet(body: string): string {
  const singleLine = body.replace(/\s+/g, ' ').trim();
  return singleLine.length <= AUDIT_SNIPPET_MAX_LENGTH
    ? singleLine
    : `${singleLine.slice(0, AUDIT_SNIPPET_MAX_LENGTH - 1)}…`;
}
