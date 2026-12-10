// Customer lifecycle — single source of truth for the state machine, the
// repository constraints and the admin status labels.
export const CUSTOMER_STATUSES = ['active', 'inactive', 'archived'] as const;
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

// Where a customer record came from. `booking` = website service-request form.
export const CUSTOMER_SOURCES = ['manual', 'booking', 'lead', 'import'] as const;
export type CustomerSource = (typeof CUSTOMER_SOURCES)[number];

// Audit log actions recorded for every customer and service-request mutation.
export const AUDIT_ACTIONS = [
  'created',
  'updated',
  'status_changed',
  'merged',
  'converted',
  'document_added',
  'document_removed',
  // Phase 9 — service-request lifecycle, notes and comments.
  'stage_changed',
  'note_updated',
  'comment_added',
  'comment_removed',
  'customer_replied',
  'customer_uploaded',
  'action_completed',
  'action_cancelled',
  // Phase 10 — settings and billing lifecycle.
  'settings_updated',
  'site_asset_updated',
  'quotation_created',
  'quotation_updated',
  'quotation_sent',
  'quotation_accepted',
  'quotation_declined',
  'quotation_expired',
  'quotation_voided',
  'quotation_converted',
  'invoice_created',
  'invoice_updated',
  'invoice_issued',
  'invoice_sent',
  'invoice_voided',
  'payment_recorded',
  'payment_voided',
  'credit_note_issued',
  'credit_note_voided',
  'billing_reminder_sent',
  'billing_profile_updated',
  'service_catalog_updated',
  // Phase 12 — CRM leads + reviews.
  'lead_updated',
  'lead_note_added',
  'review_requested',
  'review_submitted',
  // Phase 14 — user management.
  'user_created',
  'user_invited',
  'user_activated',
  'user_disabled',
  'user_enabled',
  'user_role_changed',
  'user_password_reset',
  'user_password_changed',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export interface InternalCustomer {
  /** Opaque surrogate key (UUID) — never shown to staff; see `customerNo`. */
  id: string;
  /** Human-readable, immutable display number: CUS-2026-000042. */
  customerNo: string;
  name: string;
  /** Exactly as entered, for display. */
  phone: string;
  /** Canonical +971... form — matches bookings and powers duplicate warnings. */
  phoneNormalized: string;
  email?: string;
  status: CustomerStatus;
  source: CustomerSource;
  notes?: string;
  /** Phase 10 billing profile. */
  billingAddress?: string;
  trn?: string;
  preferredLocale?: 'en' | 'ar';
  createdBy?: string;
  updatedBy?: string;
  /** Set when this row was merged away; points at the surviving customer. */
  mergedIntoId?: string;
  /** Optimistic-concurrency token: every write requires the expected value. */
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface InternalAuditEntry {
  id: string;
  entityType: string;
  entityId: string;
  action: AuditAction;
  actor: string;
  detail?: string;
  createdAt: string;
}

/** A file attached to a customer profile (Phase 8.5). The on-disk name is not part of the public shape. */
export interface InternalCustomerDocument {
  id: string;
  customerId: string;
  /** As named by the staff member who uploaded it, sanitised. */
  originalName: string;
  /** Derived from the file extension, verified against the content — never browser-declared. */
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  uploadedBy: string;
  createdAt: string;
}

// Service-request statuses (Phase 9). `Open` is the only state in which the
// stage may move; `On Hold`, `Closed` and `Cancelled` are stage-locked.
export const SERVICE_REQUEST_STATUSES = ['Open', 'On Hold', 'Closed', 'Cancelled'] as const;
export type ServiceRequestStatus = (typeof SERVICE_REQUEST_STATUSES)[number];

// Comment visibility. `internal` never leaves the admin area; `customer` is
// shown on the public tracking page after phone verification.
export const COMMENT_VISIBILITIES = ['internal', 'customer'] as const;
export type CommentVisibility = (typeof COMMENT_VISIBILITIES)[number];

export type CommentAuthorType = 'staff' | 'customer';

// A customer-visible comment may ask the customer to do something.
export const SERVICE_REQUEST_ACTIONS = ['reply', 'upload'] as const;
export type ServiceRequestAction = (typeof SERVICE_REQUEST_ACTIONS)[number];

export const ACTION_STATUSES = ['pending', 'completed', 'cancelled'] as const;
export type ActionStatus = (typeof ACTION_STATUSES)[number];

export interface InternalServiceRequest {
  id: string;
  reference: string;
  customerId: string;
  customerName: string;
  service: string;
  status: ServiceRequestStatus;
  stage: ServiceRequestStage;
  description: string;
  /** Editable staff-only scratchpad (one per request). */
  internalNotes?: string;
  /** Optimistic-concurrency token: every write requires the expected value. */
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface InternalServiceRequestComment {
  id: string;
  requestId: string;
  body: string;
  visibility: CommentVisibility;
  authorType: CommentAuthorType;
  /** Staff email, or the literal `customer` for customer-authored entries. */
  author: string;
  /** Set when this comment asks the customer for a reply or an upload. */
  requiresAction?: ServiceRequestAction;
  actionStatus?: ActionStatus;
  actionCompletedAt?: string;
  actionCompletedBy?: 'customer' | 'staff';
  /** Customer reply → the action comment it answers. */
  replyToId?: string;
  createdAt: string;
}

/** A customer-uploaded file attached to a request (metadata only). */
export interface InternalServiceRequestFile {
  id: string;
  requestId: string;
  commentId?: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  uploadedBy: string;
  createdAt: string;
}

/** Public thread entry — no author email, no stored name, no internal data. */
export interface PublicTrackingComment {
  id: string;
  body: string;
  authorType: CommentAuthorType;
  requiresAction?: ServiceRequestAction;
  actionStatus?: ActionStatus;
  replyToId?: string;
  files: { originalName: string; sizeBytes: number; createdAt: string }[];
  createdAt: string;
}

export interface PublicPendingAction {
  commentId: string;
  type: ServiceRequestAction;
}

export const LEAD_STATUSES = ['new', 'in_progress', 'qualified', 'unqualified', 'converted'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_PRIORITIES = ['low', 'normal', 'high'] as const;
export type LeadPriority = (typeof LEAD_PRIORITIES)[number];

export interface InternalLead {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  source: string;
  phone?: string;
  /** CRM pipeline status (Phase 12). `converted` is terminal via conversion. */
  status: LeadStatus;
  /** Team member email the lead is assigned to (empty = unassigned). */
  assignedTo?: string;
  priority: LeadPriority;
  /** Set once this lead has been converted into a customer. */
  convertedCustomerId?: string;
  convertedAt?: string;
  /** Booking details (source='booking' leads) used to auto-create the SR on conversion. */
  subServiceLabel?: string;
  contactMethod?: string;
  /** Optimistic-concurrency token for CRM updates. */
  version: number;
  createdAt: string;
}

export interface InternalLeadNote {
  id: string;
  leadId: string;
  body: string;
  author: string;
  createdAt: string;
}

export const REVIEW_STATUSES = ['invited', 'submitted'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export interface InternalReview {
  id: string;
  customerId: string;
  requestId?: string;
  status: ReviewStatus;
  rating?: number;
  comment?: string;
  /** 1 = would recommend. */
  wouldRecommend?: boolean;
  invitedBy: string;
  invitedAt: string;
  submittedAt?: string;
  createdAt: string;
}

export interface InternalTracking {
  reference: string;
  name: string;
  subject: string;
  stage: string;
  status: string;
  modified: string;
}

/** Full tracking payload returned only after phone verification. */
export interface InternalTrackingDetails extends InternalTracking {
  comments: PublicTrackingComment[];
  pendingAction: PublicPendingAction | null;
  /** Phase 10 — read-only billing summaries (no accept/decline on /track). */
  billing?: {
    quotations: PublicBillingSummary[];
    invoices: PublicBillingSummary[];
  };
}

/** Customer-safe billing summary shown on /track after verification. */
export interface PublicBillingSummary {
  id: string;
  kind: 'quotation' | 'invoice';
  number?: string;
  status: string;
  /** Derived display state for invoices: issued/partially_paid/overdue/paid/credited. */
  displayStatus?: string;
  issueDate: string;
  dueDate?: string;
  validUntil?: string;
  totalFils: number;
  balanceFils?: number;
  currency: string;
  /** Signed short-lived token for the public print page. */
  viewToken: string;
}

// Workflow stages of a service request, in order.
// Single source of truth for the public tracking page and the admin area.
export const SERVICE_REQUEST_STAGES = [
  'Received',
  'In Preparation',
  'Submitted to Authority',
  'Attestation in Progress',
  'Ready for Collection',
  'Delivered',
] as const;

export type ServiceRequestStage = (typeof SERVICE_REQUEST_STAGES)[number];
