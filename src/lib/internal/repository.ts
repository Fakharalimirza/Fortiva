// Internal data repository (Phase 1 foundation; Phase 6 XAMPP MySQL backing;
// Phase 8 customer lifecycle + audit).
// - In-memory Maps by default (INTERNAL_DB=memory) — current dev/test store.
// - MySQL-backed when INTERNAL_DB=mysql and MYSQL_* env vars are configured
//   (XAMPP MySQL locally: host 127.0.0.1, user root, empty password, db fortiva).

import { randomUUID } from 'crypto';
import mysql from 'mysql2/promise';
import { normalizeEmail, normalizeName } from '../normalize';
import type {
  ActionStatus,
  AuditAction,
  CommentAuthorType,
  CommentVisibility,
  CustomerSource,
  CustomerStatus,
  InternalAuditEntry,
  InternalCustomer,
  InternalCustomerDocument,
  InternalLead,
  InternalLeadNote,
  LeadPriority,
  LeadStatus,
  InternalServiceRequest,
  InternalServiceRequestComment,
  InternalServiceRequestFile,
  InternalTracking,
  ServiceRequestAction,
  ServiceRequestStage,
  ServiceRequestStatus,
} from './types';

export type CreateCustomerInput = {
  customerNo: string;
  name: string;
  phone: string;
  phoneNormalized: string;
  email?: string;
  notes?: string;
  billingAddress?: string;
  trn?: string;
  preferredLocale?: 'en' | 'ar';
  source: CustomerSource;
  createdBy?: string;
};

/**
 * Thrown when an INSERT collides with `uq_customers_no`. The counter can lag
 * behind rows that already exist (a pre-Phase-8 backfill, a restored dump), so
 * the service catches this and mints the next number instead of crashing.
 */
export class DuplicateCustomerNoError extends Error {
  readonly customerNo: string;

  constructor(customerNo: string) {
    super(`customer number already exists: ${customerNo}`);
    this.name = 'DuplicateCustomerNoError';
    this.customerNo = customerNo;
  }
}

export type UpdateCustomerInput = {
  id: string;
  version: number;
  name?: string;
  phone?: string;
  phoneNormalized?: string;
  /** `undefined` = leave unchanged, `''` = clear. */
  email?: string;
  /** `undefined` = leave unchanged, `''` = clear. */
  notes?: string;
  billingAddress?: string;
  trn?: string;
  preferredLocale?: 'en' | 'ar';
  updatedBy?: string;
};

export type UpdateLeadInput = {
  id: string;
  version: number;
  status?: LeadStatus;
  /** `undefined` = unchanged, `''` = unassign. */
  assignedTo?: string;
  priority?: LeadPriority;
  phone?: string;
};

export type SetCustomerStatusInput = {
  id: string;
  version: number;
  status: CustomerStatus;
  /** Only written when provided (merge sets it; normal transitions don't). */
  mergedIntoId?: string;
  updatedBy?: string;
};

export type AuditInput = {
  entityType: string;
  entityId: string;
  action: AuditAction;
  actor: string;
  detail?: string;
};

/** A document about to be stored: the public shape plus the opaque on-disk name. */
export type NewDocumentInput = InternalCustomerDocument & {
  storedName: string;
};

/** Document row as stored: `NewDocumentInput` plus the soft-delete stamp. */
export type DocumentRow = NewDocumentInput & {
  deletedAt?: string;
  deletedBy?: string;
};

/** Phase 9 — optimistic write of the lifecycle fields of a service request. */
export type UpdateServiceRequestInput = {
  id: string;
  version: number;
  status?: ServiceRequestStatus;
  stage?: ServiceRequestStage;
  /** `undefined` = leave unchanged. */
  internalNotes?: string;
  updatedBy?: string;
};

export type NewCommentInput = {
  requestId: string;
  body: string;
  visibility: CommentVisibility;
  authorType: CommentAuthorType;
  author: string;
  requiresAction?: ServiceRequestAction;
  actionStatus?: ActionStatus;
  replyToId?: string;
};

/** Comment row as stored: public shape plus the soft-delete stamp. */
export type CommentRow = InternalServiceRequestComment & {
  deletedAt?: string;
  deletedBy?: string;
};

/** Uploaded-file row as stored: public shape plus the opaque on-disk name. */
export type NewRequestFileInput = InternalServiceRequestFile & {
  storedName: string;
};

export type RequestFileRow = NewRequestFileInput & {
  deletedAt?: string;
  deletedBy?: string;
};

export interface InternalRepository {
  listCustomers(): Promise<InternalCustomer[]>;
  getCustomer(id: string): Promise<InternalCustomer | null>;
  findCustomerByNo(customerNo: string): Promise<InternalCustomer | null>;
  findCustomersByPhoneNormalized(phoneNormalized: string): Promise<InternalCustomer[]>;
  findCustomerByPhoneAndName(
    phoneNormalized: string,
    nameNormalized: string,
  ): Promise<InternalCustomer | null>;
  findCustomersByEmail(email: string): Promise<InternalCustomer[]>;
  createCustomer(input: CreateCustomerInput): Promise<InternalCustomer | null>;
  /** Optimistic write: returns null when the id is unknown or `version` is stale. */
  updateCustomer(input: UpdateCustomerInput): Promise<InternalCustomer | null>;
  /** Optimistic status transition; same null semantics as updateCustomer. */
  setCustomerStatus(input: SetCustomerStatusInput): Promise<InternalCustomer | null>;
  /** Re-points requests at another (possibly the same) customer and refreshes the denormalized name. */
  reassignServiceRequests(
    fromCustomerId: string,
    toCustomerId: string,
    toCustomerName: string,
  ): Promise<void>;
  listServiceRequestsByCustomer(customerId: string): Promise<InternalServiceRequest[]>;
  /** Atomic per-key sequence (internal_counters); gaps are acceptable. */
  nextSequence(key: string): Promise<number>;
  /** Documents (Phase 8.5) — soft delete only. */
  insertDocument(input: NewDocumentInput): Promise<void>;
  /** Active (non-deleted) documents of one customer, in the order they were attached. */
  listDocuments(customerId: string): Promise<DocumentRow[]>;
  getDocument(id: string): Promise<DocumentRow | null>;
  /** Soft delete; returns false when the id is unknown or already deleted. */
  softDeleteDocument(id: string, deletedBy: string): Promise<boolean>;
  /** Moves every document of one customer (deleted ones included) to another. */
  reassignDocuments(fromCustomerId: string, toCustomerId: string): Promise<void>;
  insertAudit(entry: AuditInput): Promise<void>;
  listAudit(entityId: string): Promise<InternalAuditEntry[]>;
  getLead(id: string): Promise<InternalLead | null>;
  /** Stamps the lead; returns false when it was already converted. */
  setLeadConverted(leadId: string, customerId: string): Promise<boolean>;
  listServiceRequests(): Promise<InternalServiceRequest[]>;
  listLeads(): Promise<InternalLead[]>;
  findCustomerByPhone(phone: string): Promise<InternalCustomer | null>;
  // Phase 9 — service-request lifecycle, notes, comments and customer uploads.
  getServiceRequest(id: string): Promise<InternalServiceRequest | null>;
  findServiceRequestByReference(reference: string): Promise<InternalServiceRequest | null>;
  /** Optimistic write; returns null when the id is unknown or `version` is stale. */
  updateServiceRequest(input: UpdateServiceRequestInput): Promise<InternalServiceRequest | null>;
  /** Bumps `updated_at` (and the version) after a comment/file change, without a field edit. */
  touchServiceRequest(id: string): Promise<void>;
  /** Non-deleted comments, oldest first. */
  listComments(requestId: string): Promise<CommentRow[]>;
  getComment(id: string): Promise<CommentRow | null>;
  insertComment(input: NewCommentInput): Promise<InternalServiceRequestComment>;
  /** Updates the action status of one comment; null when it no longer exists. */
  updateCommentAction(
    id: string,
    patch: { actionStatus: ActionStatus; actionCompletedAt?: string; actionCompletedBy?: 'customer' | 'staff' },
  ): Promise<InternalServiceRequestComment | null>;
  /** Soft delete; false when the id is unknown or already deleted. */
  softDeleteComment(id: string, deletedBy: string): Promise<boolean>;
  /** Non-deleted comment count per request (admin list column). */
  countCommentsByRequest(): Promise<Record<string, number>>;
  insertRequestFile(input: NewRequestFileInput): Promise<void>;
  /** Non-deleted uploaded files of a request, oldest first. */
  listRequestFiles(requestId: string): Promise<RequestFileRow[]>;
  getRequestFile(id: string): Promise<RequestFileRow | null>;
  softDeleteRequestFilesByComment(commentId: string, deletedBy: string): Promise<void>;
  createServiceRequest(input: {
    reference: string;
    customerId: string;
    customerName: string;
    service: string;
    status: string;
    stage: string;
    description: string;
  }): Promise<InternalServiceRequest | null>;
  createWebsiteServiceRequest(input: {
    customerId: string;
    customerName: string;
    serviceLabel: string;
    subServiceLabel?: string;
    contactMethod: string;
    message: string;
  }): Promise<InternalServiceRequest | null>;
  createLead(input: {
    name: string;
    email: string;
    subject: string;
    message: string;
    source: string;
    phone?: string;
    status?: LeadStatus;
    assignedTo?: string;
    priority?: LeadPriority;
    convertedCustomerId?: string;
    convertedAt?: string;
    subServiceLabel?: string;
    contactMethod?: string;
  }): Promise<InternalLead | null>;
  /** Optimistic CRM update; null when unknown or version stale. */
  updateLead(input: UpdateLeadInput): Promise<InternalLead | null>;
  insertLeadNote(input: { leadId: string; body: string; author: string }): Promise<InternalLeadNote>;
  listLeadNotes(leadId: string): Promise<InternalLeadNote[]>;
  getTracking(reference: string): Promise<InternalTracking | null>;
}

const now = () => new Date().toISOString();

export class InMemoryRepository implements InternalRepository {
  private customers = new Map<string, InternalCustomer>();
  private serviceRequests = new Map<string, InternalServiceRequest>();
  private comments = new Map<string, CommentRow>();
  private requestFiles = new Map<string, RequestFileRow>();
  private leads = new Map<string, InternalLead>();
  private leadNotes = new Map<string, InternalLeadNote>();
  private documents = new Map<string, DocumentRow>();
  private auditLog: InternalAuditEntry[] = [];
  private counters = new Map<string, number>();

  private customerSeq = 0;
  private serviceRequestSeq = 0;
  private commentSeq = 0;
  private leadSeq = 0;
  private leadNoteSeq = 0;
  private auditSeq = 0;

  async listCustomers(): Promise<InternalCustomer[]> {
    return Array.from(this.customers.values());
  }

  async getCustomer(id: string): Promise<InternalCustomer | null> {
    return this.customers.get(id) ?? null;
  }

  async findCustomerByNo(customerNo: string): Promise<InternalCustomer | null> {
    const wanted = customerNo.trim().toUpperCase();
    return (
      Array.from(this.customers.values()).find(
        (customer) => customer.customerNo.toUpperCase() === wanted,
      ) ?? null
    );
  }

  async findCustomersByPhoneNormalized(phoneNormalized: string): Promise<InternalCustomer[]> {
    return Array.from(this.customers.values()).filter(
      (customer) => customer.phoneNormalized === phoneNormalized,
    );
  }

  async findCustomerByPhoneAndName(
    phoneNormalized: string,
    nameNormalized: string,
  ): Promise<InternalCustomer | null> {
    if (!phoneNormalized) return null;
    return (
      Array.from(this.customers.values()).find(
        (customer) =>
          customer.phoneNormalized === phoneNormalized &&
          normalizeName(customer.name) === nameNormalized,
      ) ?? null
    );
  }

  async findCustomersByEmail(email: string): Promise<InternalCustomer[]> {
    const wanted = normalizeEmail(email);
    if (!wanted) return [];
    return Array.from(this.customers.values()).filter(
      (customer) => normalizeEmail(customer.email ?? '') === wanted,
    );
  }

  async createCustomer(input: CreateCustomerInput): Promise<InternalCustomer | null> {
    const customer: InternalCustomer = {
      id: `customer-${++this.customerSeq}`,
      customerNo: input.customerNo,
      name: input.name,
      phone: input.phone,
      phoneNormalized: input.phoneNormalized,
      email: input.email || undefined,
      status: 'active',
      source: input.source,
      notes: input.notes || undefined,
      billingAddress: input.billingAddress || undefined,
      trn: input.trn || undefined,
      preferredLocale: input.preferredLocale ?? 'en',
      createdBy: input.createdBy,
      updatedBy: input.createdBy,
      version: 1,
      createdAt: now(),
      updatedAt: now(),
    };
    this.customers.set(customer.id, customer);
    return customer;
  }

  async updateCustomer(input: UpdateCustomerInput): Promise<InternalCustomer | null> {
    const customer = this.customers.get(input.id);
    if (!customer || customer.version !== input.version) return null;

    if (input.name !== undefined) customer.name = input.name;
    if (input.phone !== undefined && input.phoneNormalized !== undefined) {
      customer.phone = input.phone;
      customer.phoneNormalized = input.phoneNormalized;
    }
    if (input.email !== undefined) customer.email = input.email || undefined;
    if (input.notes !== undefined) customer.notes = input.notes || undefined;
    if (input.billingAddress !== undefined) customer.billingAddress = input.billingAddress || undefined;
    if (input.trn !== undefined) customer.trn = input.trn || undefined;
    if (input.preferredLocale !== undefined) customer.preferredLocale = input.preferredLocale;
    if (input.updatedBy !== undefined) customer.updatedBy = input.updatedBy;
    customer.version += 1;
    customer.updatedAt = now();
    return customer;
  }

  async setCustomerStatus(input: SetCustomerStatusInput): Promise<InternalCustomer | null> {
    const customer = this.customers.get(input.id);
    if (!customer || customer.version !== input.version) return null;

    customer.status = input.status;
    if (input.mergedIntoId !== undefined) customer.mergedIntoId = input.mergedIntoId;
    if (input.updatedBy !== undefined) customer.updatedBy = input.updatedBy;
    customer.version += 1;
    customer.updatedAt = now();
    return customer;
  }

  async reassignServiceRequests(
    fromCustomerId: string,
    toCustomerId: string,
    toCustomerName: string,
  ): Promise<void> {
    for (const request of this.serviceRequests.values()) {
      if (request.customerId === fromCustomerId) {
        request.customerId = toCustomerId;
        request.customerName = toCustomerName;
        request.updatedAt = now();
      }
    }
  }

  async listServiceRequestsByCustomer(customerId: string): Promise<InternalServiceRequest[]> {
    return Array.from(this.serviceRequests.values()).filter(
      (request) => request.customerId === customerId,
    );
  }

  async nextSequence(key: string): Promise<number> {
    const next = (this.counters.get(key) ?? 0) + 1;
    this.counters.set(key, next);
    return next;
  }

  async insertDocument(input: NewDocumentInput): Promise<void> {
    this.documents.set(input.id, { ...input, deletedAt: undefined, deletedBy: undefined });
  }

  async listDocuments(customerId: string): Promise<DocumentRow[]> {
    return Array.from(this.documents.values())
      .filter((row) => row.customerId === customerId && !row.deletedAt)
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  }

  async getDocument(id: string): Promise<DocumentRow | null> {
    return this.documents.get(id) ?? null;
  }

  async softDeleteDocument(id: string, deletedBy: string): Promise<boolean> {
    const row = this.documents.get(id);
    if (!row || row.deletedAt) return false;
    row.deletedAt = now();
    row.deletedBy = deletedBy;
    return true;
  }

  async reassignDocuments(fromCustomerId: string, toCustomerId: string): Promise<void> {
    for (const row of this.documents.values()) {
      if (row.customerId === fromCustomerId) row.customerId = toCustomerId;
    }
  }

  async insertAudit(entry: AuditInput): Promise<void> {
    this.auditLog.push({
      id: `audit-${++this.auditSeq}`,
      entityType: entry.entityType,
      entityId: entry.entityId,
      action: entry.action,
      actor: entry.actor,
      detail: entry.detail,
      createdAt: now(),
    });
  }

  async listAudit(entityId: string): Promise<InternalAuditEntry[]> {
    return this.auditLog
      .filter((entry) => entry.entityId === entityId)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  }

  async getLead(id: string): Promise<InternalLead | null> {
    return this.leads.get(id) ?? null;
  }

  async setLeadConverted(leadId: string, customerId: string): Promise<boolean> {
    const lead = this.leads.get(leadId);
    if (!lead || lead.convertedCustomerId) return false;
    lead.convertedCustomerId = customerId;
    lead.convertedAt = now();
    lead.status = 'converted';
    lead.version += 1;
    return true;
  }

  async updateLead(input: UpdateLeadInput): Promise<InternalLead | null> {
    const lead = this.leads.get(input.id);
    if (!lead || lead.version !== input.version) return null;
    if (input.status !== undefined) lead.status = input.status;
    if (input.assignedTo !== undefined) lead.assignedTo = input.assignedTo || undefined;
    if (input.priority !== undefined) lead.priority = input.priority;
    if (input.phone !== undefined) lead.phone = input.phone || undefined;
    lead.version += 1;
    return lead;
  }

  async insertLeadNote(input: { leadId: string; body: string; author: string }): Promise<InternalLeadNote> {
    const note: InternalLeadNote = {
      id: `lead-note-${++this.leadNoteSeq}`,
      leadId: input.leadId,
      body: input.body,
      author: input.author,
      createdAt: now(),
    };
    this.leadNotes.set(note.id, note);
    return note;
  }

  async listLeadNotes(leadId: string): Promise<InternalLeadNote[]> {
    return Array.from(this.leadNotes.values())
      .filter((n) => n.leadId === leadId)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  async listServiceRequests(): Promise<InternalServiceRequest[]> {
    return Array.from(this.serviceRequests.values());
  }

  async listLeads(): Promise<InternalLead[]> {
    return Array.from(this.leads.values());
  }

  async findCustomerByPhone(phone: string): Promise<InternalCustomer | null> {
    const found = Array.from(this.customers.values()).find(
      (customer) => customer.phone === phone,
    );
    return found ?? null;
  }

  async createServiceRequest(input: {
    reference: string;
    customerId: string;
    customerName: string;
    service: string;
    status: string;
    stage: string;
    description: string;
  }): Promise<InternalServiceRequest | null> {
    const serviceRequest: InternalServiceRequest = {
      id: `service-request-${++this.serviceRequestSeq}`,
      reference: input.reference,
      customerId: input.customerId,
      customerName: input.customerName,
      service: input.service,
      status: input.status as ServiceRequestStatus,
      stage: input.stage as ServiceRequestStage,
      description: input.description,
      version: 1,
      createdAt: now(),
      updatedAt: now(),
    };
    this.serviceRequests.set(serviceRequest.id, serviceRequest);
    return serviceRequest;
  }

  async createWebsiteServiceRequest(input: {
    customerId: string;
    customerName: string;
    serviceLabel: string;
    subServiceLabel?: string;
    contactMethod: string;
    message: string;
  }): Promise<InternalServiceRequest | null> {
    const year = new Date().getFullYear();
    const seq = await this.nextSequence(`ISS-${year}`);
    const reference = `ISS-${year}-${String(seq).padStart(5, '0')}`;

    const serviceRequest = await this.createServiceRequest({
      reference,
      customerId: input.customerId,
      customerName: input.customerName,
      service: input.serviceLabel,
      status: 'Open',
      stage: 'Received',
      description: [
        input.serviceLabel,
        input.subServiceLabel ? `Sub-service: ${input.subServiceLabel}` : null,
        `Preferred contact: ${input.contactMethod}`,
        '',
        input.message,
      ]
        .filter((line) => line !== null && line !== '')
        .join('\n'),
    });

    return serviceRequest;
  }

  async createLead(input: {
    name: string;
    email: string;
    subject: string;
    message: string;
    source: string;
    phone?: string;
    status?: LeadStatus;
    assignedTo?: string;
    priority?: LeadPriority;
    convertedCustomerId?: string;
    convertedAt?: string;
    subServiceLabel?: string;
    contactMethod?: string;
  }): Promise<InternalLead | null> {
    const lead: InternalLead = {
      id: `lead-${++this.leadSeq}`,
      name: input.name,
      email: input.email,
      subject: input.subject,
      message: input.message,
      source: input.source,
      phone: input.phone || undefined,
      status: input.status ?? (input.convertedCustomerId ? 'converted' : 'new'),
      assignedTo: input.assignedTo || undefined,
      priority: input.priority ?? 'normal',
      convertedCustomerId: input.convertedCustomerId,
      convertedAt: input.convertedAt,
      subServiceLabel: input.subServiceLabel,
      contactMethod: input.contactMethod,
      version: 1,
      createdAt: now(),
    };
    this.leads.set(lead.id, lead);
    return lead;
  }

  async getTracking(
    reference: string,
  ): Promise<InternalTracking | null> {
    const ref = reference.trim().toUpperCase();
    if (!/^ISS-\d{4}-\d+$/.test(ref)) return null;

    const serviceRequest = Array.from(this.serviceRequests.values()).find(
      (item) => item.reference.toUpperCase() === ref,
    );
    if (!serviceRequest) return null;

    return {
      reference: serviceRequest.reference,
      name: serviceRequest.customerName,
      subject: serviceRequest.service,
      stage: serviceRequest.stage,
      status: serviceRequest.status,
      modified: serviceRequest.updatedAt,
    };
  }

  // -------------------------------------------------------------------------
  // Phase 9 — service-request lifecycle, comments and uploaded files
  // -------------------------------------------------------------------------

  async getServiceRequest(id: string): Promise<InternalServiceRequest | null> {
    return this.serviceRequests.get(id) ?? null;
  }

  async findServiceRequestByReference(
    reference: string,
  ): Promise<InternalServiceRequest | null> {
    const ref = reference.trim().toUpperCase();
    if (!ref) return null;
    return (
      Array.from(this.serviceRequests.values()).find(
        (request) => request.reference.toUpperCase() === ref,
      ) ?? null
    );
  }

  async updateServiceRequest(
    input: UpdateServiceRequestInput,
  ): Promise<InternalServiceRequest | null> {
    const current = this.serviceRequests.get(input.id);
    if (!current || current.version !== input.version) return null;
    const next: InternalServiceRequest = {
      ...current,
      version: current.version + 1,
      updatedAt: now(),
    };
    if (input.status !== undefined) next.status = input.status;
    if (input.stage !== undefined) next.stage = input.stage;
    if (input.internalNotes !== undefined) next.internalNotes = input.internalNotes || undefined;
    this.serviceRequests.set(next.id, next);
    return next;
  }

  async touchServiceRequest(id: string): Promise<void> {
    const request = this.serviceRequests.get(id);
    if (!request) return;
    request.version += 1;
    request.updatedAt = now();
  }

  async listComments(requestId: string): Promise<CommentRow[]> {
    return Array.from(this.comments.values())
      .filter((comment) => comment.requestId === requestId && !comment.deletedAt)
      .sort((a, b) =>
        a.createdAt === b.createdAt ? a.id.localeCompare(b.id) : a.createdAt < b.createdAt ? -1 : 1,
      );
  }

  async getComment(id: string): Promise<CommentRow | null> {
    return this.comments.get(id) ?? null;
  }

  async insertComment(input: NewCommentInput): Promise<InternalServiceRequestComment> {
    const row: CommentRow = {
      id: `request-comment-${++this.commentSeq}`,
      requestId: input.requestId,
      body: input.body,
      visibility: input.visibility,
      authorType: input.authorType,
      author: input.author,
      requiresAction: input.requiresAction,
      actionStatus: input.actionStatus,
      replyToId: input.replyToId,
      createdAt: now(),
    };
    this.comments.set(row.id, row);
    return this.toPublicComment(row);
  }

  async updateCommentAction(
    id: string,
    patch: { actionStatus: ActionStatus; actionCompletedAt?: string; actionCompletedBy?: 'customer' | 'staff' },
  ): Promise<InternalServiceRequestComment | null> {
    const row = this.comments.get(id);
    if (!row) return null;
    row.actionStatus = patch.actionStatus;
    row.actionCompletedAt = patch.actionCompletedAt;
    row.actionCompletedBy = patch.actionCompletedBy;
    return this.toPublicComment(row);
  }

  async softDeleteComment(id: string, deletedBy: string): Promise<boolean> {
    const row = this.comments.get(id);
    if (!row || row.deletedAt) return false;
    row.deletedAt = now();
    row.deletedBy = deletedBy;
    return true;
  }

  async countCommentsByRequest(): Promise<Record<string, number>> {
    const counts: Record<string, number> = {};
    for (const comment of this.comments.values()) {
      if (comment.deletedAt) continue;
      counts[comment.requestId] = (counts[comment.requestId] ?? 0) + 1;
    }
    return counts;
  }

  async insertRequestFile(input: NewRequestFileInput): Promise<void> {
    const row: RequestFileRow = {
      ...input,
      createdAt: now(),
    };
    this.requestFiles.set(row.id, row);
  }

  async listRequestFiles(requestId: string): Promise<RequestFileRow[]> {
    return Array.from(this.requestFiles.values())
      .filter((file) => file.requestId === requestId && !file.deletedAt)
      .sort((a, b) =>
        a.createdAt === b.createdAt ? a.id.localeCompare(b.id) : a.createdAt < b.createdAt ? -1 : 1,
      );
  }

  async getRequestFile(id: string): Promise<RequestFileRow | null> {
    return this.requestFiles.get(id) ?? null;
  }

  async softDeleteRequestFilesByComment(commentId: string, deletedBy: string): Promise<void> {
    const stamp = now();
    for (const file of this.requestFiles.values()) {
      if (file.commentId !== commentId || file.deletedAt) continue;
      file.deletedAt = stamp;
      file.deletedBy = deletedBy;
    }
  }

  private toPublicComment({ deletedAt: _deletedAt, deletedBy: _deletedBy, ...comment }: CommentRow) {
    return comment;
  }
}

export class MySqlRepository implements InternalRepository {
  private pool = mysql.createPool({
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'fortiva',
    waitForConnections: true,
    // DATETIME columns hold UTC; read them as UTC regardless of the server's time zone.
    timezone: 'Z',
    connectionLimit: 5,
  });

  private toIso(value: unknown): string {
    if (value instanceof Date) return value.toISOString();
    const parsed = new Date(String(value));
    return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
  }

  // MySQL DATETIME has no time zone, so the UTC clock time is written explicitly
  // (not an ISO string with "T" and "Z") and read back as UTC via the pool option above.
  private utcNow(): string {
    return new Date().toISOString().replace('T', ' ').slice(0, 19);
  }

  // Same clock with milliseconds, for DATETIME(3) columns.
  private utcNowMs(): string {
    return new Date().toISOString().replace('T', ' ').slice(0, 23);
  }

  // prettier-ignore
  private mapCustomer(row: any): InternalCustomer {
    return {
      id: String(row.id),
      customerNo: String(row.customer_no ?? ''),
      name: String(row.name),
      phone: String(row.phone),
      phoneNormalized: String(row.phone_normalized ?? ''),
      email: row.email ? String(row.email) : undefined,
      status: String(row.status ?? 'active') as CustomerStatus,
      source: String(row.source ?? 'booking') as CustomerSource,
      notes: row.notes ? String(row.notes) : undefined,
      billingAddress: row.billing_address ? String(row.billing_address) : undefined,
      trn: row.trn ? String(row.trn) : undefined,
      preferredLocale: row.preferred_locale === 'ar' ? 'ar' : 'en',
      createdBy: row.created_by ? String(row.created_by) : undefined,
      updatedBy: row.updated_by ? String(row.updated_by) : undefined,
      mergedIntoId: row.merged_into_id ? String(row.merged_into_id) : undefined,
      version: Number(row.version ?? 1),
      createdAt: this.toIso(row.created_at),
      updatedAt: this.toIso(row.updated_at),
    };
  }

  // prettier-ignore
  private mapRequest(row: any): InternalServiceRequest {
    return {
      id: String(row.id),
      reference: String(row.reference),
      customerId: String(row.customer_id),
      customerName: String(row.customer_name),
      service: String(row.service),
      status: String(row.status) as ServiceRequestStatus,
      stage: String(row.stage) as ServiceRequestStage,
      description: row.description ? String(row.description) : '',
      internalNotes: row.internal_notes ? String(row.internal_notes) : undefined,
      version: Number(row.version ?? 1),
      createdAt: this.toIso(row.created_at),
      updatedAt: this.toIso(row.updated_at),
    };
  }

  // prettier-ignore
  private mapComment(row: any): CommentRow {
    return {
      id: String(row.id),
      requestId: String(row.request_id),
      body: String(row.body),
      visibility: String(row.visibility) as CommentVisibility,
      authorType: String(row.author_type) as CommentAuthorType,
      author: String(row.author),
      requiresAction: row.requires_action
        ? (String(row.requires_action) as ServiceRequestAction)
        : undefined,
      actionStatus: row.action_status ? (String(row.action_status) as ActionStatus) : undefined,
      actionCompletedAt: row.action_completed_at ? this.toIso(row.action_completed_at) : undefined,
      actionCompletedBy: row.action_completed_by
        ? (String(row.action_completed_by) as 'customer' | 'staff')
        : undefined,
      replyToId: row.reply_to_id ? String(row.reply_to_id) : undefined,
      createdAt: this.toIso(row.created_at),
      deletedAt: row.deleted_at ? this.toIso(row.deleted_at) : undefined,
      deletedBy: row.deleted_by ? String(row.deleted_by) : undefined,
    };
  }

  // prettier-ignore
  private mapRequestFile(row: any): RequestFileRow {
    return {
      id: String(row.id),
      requestId: String(row.request_id),
      commentId: row.comment_id ? String(row.comment_id) : undefined,
      originalName: String(row.original_name),
      storedName: String(row.stored_name),
      mimeType: String(row.mime_type),
      sizeBytes: Number(row.size_bytes),
      sha256: String(row.sha256),
      uploadedBy: String(row.uploaded_by),
      createdAt: this.toIso(row.created_at),
      deletedAt: row.deleted_at ? this.toIso(row.deleted_at) : undefined,
      deletedBy: row.deleted_by ? String(row.deleted_by) : undefined,
    };
  }

  // prettier-ignore
  private mapLead(row: any): InternalLead {
    return {
      id: String(row.id),
      name: String(row.name),
      email: String(row.email),
      subject: String(row.subject),
      message: String(row.message),
      source: String(row.source),
      phone: row.phone ? String(row.phone) : undefined,
      status: (row.status ? String(row.status) : row.converted_customer_id ? 'converted' : 'new') as LeadStatus,
      assignedTo: row.assigned_to ? String(row.assigned_to) : undefined,
      priority: (row.priority ? String(row.priority) : 'normal') as LeadPriority,
      convertedCustomerId: row.converted_customer_id ? String(row.converted_customer_id) : undefined,
      convertedAt: row.converted_at ? this.toIso(row.converted_at) : undefined,
      subServiceLabel: row.sub_service_label ? String(row.sub_service_label) : undefined,
      contactMethod: row.contact_method ? String(row.contact_method) : undefined,
      version: Number(row.version ?? 1),
      createdAt: this.toIso(row.created_at),
    };
  }

  // prettier-ignore
  private mapAudit(row: any): InternalAuditEntry {
    return {
      id: String(row.id),
      entityType: String(row.entity_type),
      entityId: String(row.entity_id),
      action: String(row.action) as AuditAction,
      actor: String(row.actor),
      detail: row.detail ? String(row.detail) : undefined,
      createdAt: this.toIso(row.created_at),
    };
  }

  // prettier-ignore
  private mapDocument(row: any): DocumentRow {
    return {
      id: String(row.id),
      customerId: String(row.customer_id),
      originalName: String(row.original_name),
      storedName: String(row.stored_name),
      mimeType: String(row.mime_type),
      sizeBytes: Number(row.size_bytes),
      sha256: String(row.sha256),
      uploadedBy: String(row.uploaded_by),
      createdAt: this.toIso(row.created_at),
      deletedAt: row.deleted_at ? this.toIso(row.deleted_at) : undefined,
      deletedBy: row.deleted_by ? String(row.deleted_by) : undefined,
    };
  }

  private static readonly DOCUMENT_COLUMNS =
    'id, customer_id, original_name, stored_name, mime_type, size_bytes, sha256, uploaded_by, created_at, deleted_at, deleted_by';

  async listCustomers(): Promise<InternalCustomer[]> {
    const [rows] = await this.pool.query(
      `SELECT id, customer_no, name, phone, phone_normalized, email, status, source, notes, billing_address, trn, preferred_locale,
              created_by, updated_by, merged_into_id, version, created_at, updated_at
         FROM internal_customers`,
    );
    return (rows as any[]).map((row) => this.mapCustomer(row));
  }

  async getCustomer(id: string): Promise<InternalCustomer | null> {
    const [rows] = await this.pool.query(
      `SELECT id, customer_no, name, phone, phone_normalized, email, status, source, notes, billing_address, trn, preferred_locale,
              created_by, updated_by, merged_into_id, version, created_at, updated_at
         FROM internal_customers WHERE id = ? LIMIT 1`,
      [id],
    );
    const row = (rows as any[])[0];
    return row ? this.mapCustomer(row) : null;
  }

  async findCustomerByNo(customerNo: string): Promise<InternalCustomer | null> {
    const [rows] = await this.pool.query(
      `SELECT id, customer_no, name, phone, phone_normalized, email, status, source, notes, billing_address, trn, preferred_locale,
              created_by, updated_by, merged_into_id, version, created_at, updated_at
         FROM internal_customers WHERE customer_no = ? LIMIT 1`,
      [customerNo.trim().toUpperCase()],
    );
    const row = (rows as any[])[0];
    return row ? this.mapCustomer(row) : null;
  }

  async findCustomersByPhoneNormalized(phoneNormalized: string): Promise<InternalCustomer[]> {
    const [rows] = await this.pool.query(
      `SELECT id, customer_no, name, phone, phone_normalized, email, status, source, notes, billing_address, trn, preferred_locale,
              created_by, updated_by, merged_into_id, version, created_at, updated_at
         FROM internal_customers WHERE phone_normalized = ?`,
      [phoneNormalized],
    );
    return (rows as any[]).map((row) => this.mapCustomer(row));
  }

  async findCustomerByPhoneAndName(
    phoneNormalized: string,
    nameNormalized: string,
  ): Promise<InternalCustomer | null> {
    if (!phoneNormalized) return null;
    // Whitespace is collapsed in JS (normalizeName), not in SQL — match in JS.
    const candidates = await this.findCustomersByPhoneNormalized(phoneNormalized);
    return candidates.find((customer) => normalizeName(customer.name) === nameNormalized) ?? null;
  }

  async findCustomersByEmail(email: string): Promise<InternalCustomer[]> {
    const wanted = normalizeEmail(email);
    if (!wanted) return [];
    const [rows] = await this.pool.query(
      `SELECT id, customer_no, name, phone, phone_normalized, email, status, source, notes, billing_address, trn, preferred_locale,
              created_by, updated_by, merged_into_id, version, created_at, updated_at
         FROM internal_customers WHERE LOWER(email) = ?`,
      [wanted],
    );
    return (rows as any[]).map((row) => this.mapCustomer(row));
  }

  async createCustomer(input: CreateCustomerInput): Promise<InternalCustomer | null> {
    const id = randomUUID();
    const createdAt = this.utcNow();
    const updatedAt = createdAt;
    try {
      await this.pool.query(
        `INSERT INTO internal_customers
          (id, customer_no, name, phone, phone_normalized, email, status, source, notes, billing_address, trn, preferred_locale,
           created_by, updated_by, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [
          id,
          input.customerNo,
          input.name,
          input.phone,
          input.phoneNormalized,
          input.email || null,
          input.source,
          input.notes || null,
          input.billingAddress || null,
          input.trn || null,
          input.preferredLocale ?? 'en',
          input.createdBy || null,
          input.createdBy || null,
          createdAt,
          updatedAt,
        ],
      );
    } catch (error) {
      const sqlMessage = String((error as { sqlMessage?: string }).sqlMessage ?? '');
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY' && sqlMessage.includes('uq_customers_no')) {
        throw new DuplicateCustomerNoError(input.customerNo);
      }
      throw error;
    }
    return this.getCustomer(id);
  }

  async updateCustomer(input: UpdateCustomerInput): Promise<InternalCustomer | null> {
    const assignments: string[] = [];
    const values: unknown[] = [];
    if (input.name !== undefined) {
      assignments.push('name = ?');
      values.push(input.name);
    }
    if (input.phone !== undefined && input.phoneNormalized !== undefined) {
      assignments.push('phone = ?', 'phone_normalized = ?');
      values.push(input.phone, input.phoneNormalized);
    }
    if (input.email !== undefined) {
      assignments.push('email = ?');
      values.push(input.email || null);
    }
    if (input.notes !== undefined) {
      assignments.push('notes = ?');
      values.push(input.notes || null);
    }
    if (input.billingAddress !== undefined) {
      assignments.push('billing_address = ?');
      values.push(input.billingAddress || null);
    }
    if (input.trn !== undefined) {
      assignments.push('trn = ?');
      values.push(input.trn || null);
    }
    if (input.preferredLocale !== undefined) {
      assignments.push('preferred_locale = ?');
      values.push(input.preferredLocale);
    }
    if (input.updatedBy !== undefined) {
      assignments.push('updated_by = ?');
      values.push(input.updatedBy);
    }
    assignments.push('version = version + 1', 'updated_at = ?');
    values.push(this.utcNow());

    // Optimistic concurrency: the WHERE clause carries the expected version.
    const [result] = await this.pool.query(
      `UPDATE internal_customers SET ${assignments.join(', ')} WHERE id = ? AND version = ?`,
      [...values, input.id, input.version],
    );
    if ((result as any).affectedRows === 0) return null;
    return this.getCustomer(input.id);
  }

  async setCustomerStatus(input: SetCustomerStatusInput): Promise<InternalCustomer | null> {
    const assignments: string[] = ['status = ?', 'version = version + 1', 'updated_at = ?'];
    const values: unknown[] = [input.status, this.utcNow()];
    if (input.mergedIntoId !== undefined) {
      assignments.push('merged_into_id = ?');
      values.push(input.mergedIntoId);
    }
    if (input.updatedBy !== undefined) {
      assignments.push('updated_by = ?');
      values.push(input.updatedBy);
    }

    const [result] = await this.pool.query(
      `UPDATE internal_customers SET ${assignments.join(', ')} WHERE id = ? AND version = ?`,
      [...values, input.id, input.version],
    );
    if ((result as any).affectedRows === 0) return null;
    return this.getCustomer(input.id);
  }

  async reassignServiceRequests(
    fromCustomerId: string,
    toCustomerId: string,
    toCustomerName: string,
  ): Promise<void> {
    await this.pool.query(
      `UPDATE internal_service_requests
          SET customer_id = ?, customer_name = ?, updated_at = ?
        WHERE customer_id = ?`,
      [toCustomerId, toCustomerName, this.utcNow(), fromCustomerId],
    );
  }

  async listServiceRequestsByCustomer(customerId: string): Promise<InternalServiceRequest[]> {
    const [rows] = await this.pool.query(
      `SELECT id, reference, customer_id, customer_name, service, status, stage, description,
              internal_notes, version, created_at, updated_at
         FROM internal_service_requests WHERE customer_id = ?`,
      [customerId],
    );
    return (rows as any[]).map((row) => this.mapRequest(row));
  }

  async nextSequence(key: string): Promise<number> {
    // Atomic mint on ONE connection: LAST_INSERT_ID() is connection-scoped, and
    // the UPDATE takes the row lock so concurrent mints serialize. The two-step
    // (INSERT IGNORE then UPDATE) guarantees we always take the UPDATE path —
    // a plain INSERT would leave LAST_INSERT_ID() stale on a table with no
    // AUTO_INCREMENT column.
    const connection = await this.pool.getConnection();
    try {
      await connection.query(
        'INSERT IGNORE INTO internal_counters (counter_key, counter_value) VALUES (?, 0)',
        [key],
      );
      await connection.query(
        'UPDATE internal_counters SET counter_value = LAST_INSERT_ID(counter_value + 1) WHERE counter_key = ?',
        [key],
      );
      const [rows] = await connection.query('SELECT LAST_INSERT_ID() AS seq');
      return Number((rows as any[])[0]?.seq ?? 0);
    } finally {
      connection.release();
    }
  }

  async insertDocument(input: NewDocumentInput): Promise<void> {
    await this.pool.query(
      `INSERT INTO internal_customer_documents
        (id, customer_id, original_name, stored_name, mime_type, size_bytes, sha256, uploaded_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.id,
        input.customerId,
        input.originalName,
        input.storedName,
        input.mimeType,
        input.sizeBytes,
        input.sha256,
        input.uploadedBy,
        this.utcNowMs(),
      ],
    );
  }

  async listDocuments(customerId: string): Promise<DocumentRow[]> {
    const [rows] = await this.pool.query(
      `SELECT ${MySqlRepository.DOCUMENT_COLUMNS}
         FROM internal_customer_documents
        WHERE customer_id = ? AND deleted_at IS NULL
        ORDER BY created_at ASC, id ASC`,
      [customerId],
    );
    return (rows as any[]).map((row) => this.mapDocument(row));
  }

  async getDocument(id: string): Promise<DocumentRow | null> {
    const [rows] = await this.pool.query(
      `SELECT ${MySqlRepository.DOCUMENT_COLUMNS}
         FROM internal_customer_documents WHERE id = ? LIMIT 1`,
      [id],
    );
    const row = (rows as any[])[0];
    return row ? this.mapDocument(row) : null;
  }

  async softDeleteDocument(id: string, deletedBy: string): Promise<boolean> {
    const [result] = await this.pool.query(
      `UPDATE internal_customer_documents
          SET deleted_at = ?, deleted_by = ?
        WHERE id = ? AND deleted_at IS NULL`,
      [this.utcNow(), deletedBy, id],
    );
    return (result as any).affectedRows > 0;
  }

  async reassignDocuments(fromCustomerId: string, toCustomerId: string): Promise<void> {
    await this.pool.query(
      'UPDATE internal_customer_documents SET customer_id = ? WHERE customer_id = ?',
      [toCustomerId, fromCustomerId],
    );
  }

  async insertAudit(entry: AuditInput): Promise<void> {
    await this.pool.query(
      `INSERT INTO internal_audit_log (id, entity_type, entity_id, action, actor, detail, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        randomUUID(),
        entry.entityType,
        entry.entityId,
        entry.action,
        entry.actor,
        entry.detail || null,
        this.utcNow(),
      ],
    );
  }

  async listAudit(entityId: string): Promise<InternalAuditEntry[]> {
    const [rows] = await this.pool.query(
      `SELECT id, entity_type, entity_id, action, actor, detail, created_at
         FROM internal_audit_log WHERE entity_id = ? ORDER BY created_at DESC, id DESC`,
      [entityId],
    );
    return (rows as any[]).map((row) => this.mapAudit(row));
  }

  async getLead(id: string): Promise<InternalLead | null> {
    const [rows] = await this.pool.query(
      `SELECT id, name, email, subject, message, source, converted_customer_id, status, assigned_to, priority, phone, converted_at, sub_service_label, contact_method, version, created_at
         FROM internal_leads WHERE id = ? LIMIT 1`,
      [id],
    );
    const row = (rows as any[])[0];
    return row ? this.mapLead(row) : null;
  }

  async setLeadConverted(leadId: string, customerId: string): Promise<boolean> {
    const [result] = await this.pool.query(
      `UPDATE internal_leads SET converted_customer_id = ?, status = 'converted', converted_at = ?, version = version + 1
        WHERE id = ? AND converted_customer_id IS NULL`,
      [customerId, this.utcNowMs(), leadId],
    );
    return (result as any).affectedRows > 0;
  }

  async updateLead(input: UpdateLeadInput): Promise<InternalLead | null> {
    const assignments: string[] = [];
    const values: unknown[] = [];
    if (input.status !== undefined) { assignments.push('status = ?'); values.push(input.status); }
    if (input.assignedTo !== undefined) { assignments.push('assigned_to = ?'); values.push(input.assignedTo || null); }
    if (input.priority !== undefined) { assignments.push('priority = ?'); values.push(input.priority); }
    if (input.phone !== undefined) { assignments.push('phone = ?'); values.push(input.phone || null); }
    assignments.push('version = version + 1');
    const [result] = await this.pool.query(
      `UPDATE internal_leads SET ${assignments.join(', ')} WHERE id = ? AND version = ?`,
      [...values, input.id, input.version],
    );
    if ((result as any).affectedRows === 0) return null;
    return this.getLead(input.id);
  }

  async insertLeadNote(input: { leadId: string; body: string; author: string }): Promise<InternalLeadNote> {
    const id = randomUUID();
    const createdAt = this.utcNowMs();
    await this.pool.query(
      'INSERT INTO internal_lead_notes (id, lead_id, body, author, created_at) VALUES (?, ?, ?, ?, ?)',
      [id, input.leadId, input.body, input.author, createdAt],
    );
    return {
      id,
      leadId: input.leadId,
      body: input.body,
      author: input.author,
      createdAt: new Date(createdAt.replace(' ', 'T') + 'Z').toISOString(),
    };
  }

  async listLeadNotes(leadId: string): Promise<InternalLeadNote[]> {
    const [rows] = await this.pool.query(
      'SELECT id, lead_id, body, author, created_at FROM internal_lead_notes WHERE lead_id = ? ORDER BY created_at DESC',
      [leadId],
    );
    return (rows as any[]).map((row) => ({
      id: String(row.id),
      leadId: String(row.lead_id),
      body: String(row.body),
      author: String(row.author),
      createdAt: this.toIso(row.created_at),
    }));
  }

  async listServiceRequests(): Promise<InternalServiceRequest[]> {
    const [rows] = await this.pool.query(
      `SELECT id, reference, customer_id, customer_name, service, status, stage, description,
              internal_notes, version, created_at, updated_at
         FROM internal_service_requests`,
    );
    return (rows as any[]).map((row) => this.mapRequest(row));
  }

  async listLeads(): Promise<InternalLead[]> {
    const [rows] = await this.pool.query(
      `SELECT id, name, email, subject, message, source, converted_customer_id, status, assigned_to, priority, phone, converted_at, sub_service_label, contact_method, version, created_at
         FROM internal_leads`,
    );
    return (rows as any[]).map((row) => this.mapLead(row));
  }

  async findCustomerByPhone(phone: string): Promise<InternalCustomer | null> {
    const [rows] = await this.pool.query(
      `SELECT id, customer_no, name, phone, phone_normalized, email, status, source, notes, billing_address, trn, preferred_locale,
              created_by, updated_by, merged_into_id, version, created_at, updated_at
         FROM internal_customers WHERE phone = ? LIMIT 1`,
      [phone],
    );
    const row = (rows as any[])[0];
    return row ? this.mapCustomer(row) : null;
  }

  async createServiceRequest(input: {
    reference: string;
    customerId: string;
    customerName: string;
    service: string;
    status: string;
    stage: string;
    description: string;
  }): Promise<InternalServiceRequest | null> {
    const id = randomUUID();
    const createdAt = this.utcNow();
    const updatedAt = createdAt;
    await this.pool.query(
      `INSERT INTO internal_service_requests
        (id, reference, customer_id, customer_name, service, status, stage, description, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.reference,
        input.customerId,
        input.customerName,
        input.service,
        input.status,
        input.stage,
        input.description,
        createdAt,
        updatedAt,
      ],
    );
    const [rows] = await this.pool.query(
      'SELECT id, reference, customer_id, customer_name, service, status, stage, description, internal_notes, version, created_at, updated_at FROM internal_service_requests WHERE id = ?',
      [id],
    );
    const row = (rows as any[])[0];
    return row ? this.mapRequest(row) : null;
  }

  async createWebsiteServiceRequest(input: {
    customerId: string;
    customerName: string;
    serviceLabel: string;
    subServiceLabel?: string;
    contactMethod: string;
    message: string;
  }): Promise<InternalServiceRequest | null> {
    // Atomic counter (fixes the old read-then-increment race on ISS-refs).
    const year = new Date().getFullYear();
    const seq = await this.nextSequence(`ISS-${year}`);
    const reference = `ISS-${year}-${String(seq).padStart(5, '0')}`;

    const serviceRequest = await this.createServiceRequest({
      reference,
      customerId: input.customerId,
      customerName: input.customerName,
      service: input.serviceLabel,
      status: 'Open',
      stage: 'Received',
      description: [
        input.serviceLabel,
        input.subServiceLabel ? `Sub-service: ${input.subServiceLabel}` : null,
        `Preferred contact: ${input.contactMethod}`,
        '',
        input.message,
      ]
        .filter((line) => line !== null && line !== '')
        .join('\n'),
    });

    return serviceRequest;
  }

  async createLead(input: {
    name: string;
    email: string;
    subject: string;
    message: string;
    source: string;
    phone?: string;
    status?: LeadStatus;
    assignedTo?: string;
    priority?: LeadPriority;
    convertedCustomerId?: string;
    convertedAt?: string;
    subServiceLabel?: string;
    contactMethod?: string;
  }): Promise<InternalLead | null> {
    const id = randomUUID();
    const createdAt = this.utcNow();
    const status = input.status ?? (input.convertedCustomerId ? 'converted' : 'new');
    await this.pool.query(
      `INSERT INTO internal_leads
         (id, name, email, subject, message, source, phone, status, assigned_to, priority, converted_customer_id, converted_at, sub_service_label, contact_method, version, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [
        id, input.name, input.email, input.subject, input.message, input.source,
        input.phone || null, status, input.assignedTo || null, input.priority ?? 'normal',
        input.convertedCustomerId || null,
        input.convertedAt ? input.convertedAt.replace('T', ' ').slice(0, 23) : input.convertedCustomerId ? createdAt : null,
        input.subServiceLabel || null, input.contactMethod || null,
        createdAt,
      ],
    );
    return this.getLead(id);
  }

  async getTracking(reference: string): Promise<InternalTracking | null> {
    const ref = reference.trim().toUpperCase();
    if (!/^ISS-\d{4}-\d+$/.test(ref)) return null;

    const [rows] = await this.pool.query(
      'SELECT reference, customer_name, service, status, stage, updated_at FROM internal_service_requests WHERE reference = ? LIMIT 1',
      [ref],
    );
    const row = (rows as any[])[0];
    if (!row) return null;

    return {
      reference: String(row.reference),
      name: String(row.customer_name),
      subject: String(row.service),
      stage: String(row.stage),
      status: String(row.status),
      modified: this.toIso(row.updated_at),
    };
  }

  // -------------------------------------------------------------------------
  // Phase 9 — service-request lifecycle, comments and uploaded files
  // -------------------------------------------------------------------------

  private static readonly REQUEST_COLUMNS =
    'id, reference, customer_id, customer_name, service, status, stage, description, internal_notes, version, created_at, updated_at';

  private static readonly COMMENT_COLUMNS =
    'id, request_id, body, visibility, author_type, author, requires_action, action_status, action_completed_at, action_completed_by, reply_to_id, created_at, deleted_at, deleted_by';

  private static readonly REQUEST_FILE_COLUMNS =
    'id, request_id, comment_id, original_name, stored_name, mime_type, size_bytes, sha256, uploaded_by, created_at, deleted_at, deleted_by';

  async getServiceRequest(id: string): Promise<InternalServiceRequest | null> {
    const [rows] = await this.pool.query(
      `SELECT ${MySqlRepository.REQUEST_COLUMNS} FROM internal_service_requests WHERE id = ? LIMIT 1`,
      [id],
    );
    const row = (rows as any[])[0];
    return row ? this.mapRequest(row) : null;
  }

  async findServiceRequestByReference(
    reference: string,
  ): Promise<InternalServiceRequest | null> {
    const ref = reference.trim().toUpperCase();
    if (!ref) return null;
    const [rows] = await this.pool.query(
      `SELECT ${MySqlRepository.REQUEST_COLUMNS} FROM internal_service_requests WHERE reference = ? LIMIT 1`,
      [ref],
    );
    const row = (rows as any[])[0];
    return row ? this.mapRequest(row) : null;
  }

  async updateServiceRequest(
    input: UpdateServiceRequestInput,
  ): Promise<InternalServiceRequest | null> {
    const assignments: string[] = [];
    const values: unknown[] = [];
    if (input.status !== undefined) {
      assignments.push('status = ?');
      values.push(input.status);
    }
    if (input.stage !== undefined) {
      assignments.push('stage = ?');
      values.push(input.stage);
    }
    if (input.internalNotes !== undefined) {
      assignments.push('internal_notes = ?');
      values.push(input.internalNotes || null);
    }
    assignments.push('version = version + 1', 'updated_at = ?');
    values.push(this.utcNowMs());

    const [result] = await this.pool.query(
      `UPDATE internal_service_requests SET ${assignments.join(', ')} WHERE id = ? AND version = ?`,
      [...values, input.id, input.version],
    );
    if ((result as any).affectedRows === 0) return null;
    return this.getServiceRequest(input.id);
  }

  async touchServiceRequest(id: string): Promise<void> {
    await this.pool.query(
      'UPDATE internal_service_requests SET version = version + 1, updated_at = ? WHERE id = ?',
      [this.utcNowMs(), id],
    );
  }

  async listComments(requestId: string): Promise<CommentRow[]> {
    const [rows] = await this.pool.query(
      `SELECT ${MySqlRepository.COMMENT_COLUMNS} FROM internal_service_request_comments
        WHERE request_id = ? AND deleted_at IS NULL
        ORDER BY created_at ASC, id ASC`,
      [requestId],
    );
    return (rows as any[]).map((row) => this.mapComment(row));
  }

  async getComment(id: string): Promise<CommentRow | null> {
    const [rows] = await this.pool.query(
      `SELECT ${MySqlRepository.COMMENT_COLUMNS} FROM internal_service_request_comments WHERE id = ? LIMIT 1`,
      [id],
    );
    const row = (rows as any[])[0];
    return row ? this.mapComment(row) : null;
  }

  async insertComment(input: NewCommentInput): Promise<InternalServiceRequestComment> {
    const id = randomUUID();
    const createdAt = this.utcNowMs();
    await this.pool.query(
      `INSERT INTO internal_service_request_comments
        (id, request_id, body, visibility, author_type, author, requires_action, action_status,
         reply_to_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.requestId,
        input.body,
        input.visibility,
        input.authorType,
        input.author,
        input.requiresAction || null,
        input.actionStatus || null,
        input.replyToId || null,
        createdAt,
      ],
    );
    return {
      id,
      requestId: input.requestId,
      body: input.body,
      visibility: input.visibility,
      authorType: input.authorType,
      author: input.author,
      requiresAction: input.requiresAction,
      actionStatus: input.actionStatus,
      replyToId: input.replyToId,
      createdAt: this.toIso(createdAt),
    };
  }

  async updateCommentAction(
    id: string,
    patch: { actionStatus: ActionStatus; actionCompletedAt?: string; actionCompletedBy?: 'customer' | 'staff' },
  ): Promise<InternalServiceRequestComment | null> {
    const [result] = await this.pool.query(
      `UPDATE internal_service_request_comments
          SET action_status = ?, action_completed_at = ?, action_completed_by = ?
        WHERE id = ? AND deleted_at IS NULL`,
      [
        patch.actionStatus,
        patch.actionCompletedAt ? patch.actionCompletedAt.replace('T', ' ').slice(0, 23) : null,
        patch.actionCompletedBy || null,
        id,
      ],
    );
    if ((result as any).affectedRows === 0) return null;
    const row = await this.getComment(id);
    if (!row) return null;
    const { deletedAt: _deletedAt, deletedBy: _deletedBy, ...comment } = row;
    return comment;
  }

  async softDeleteComment(id: string, deletedBy: string): Promise<boolean> {
    const [result] = await this.pool.query(
      'UPDATE internal_service_request_comments SET deleted_at = ?, deleted_by = ? WHERE id = ? AND deleted_at IS NULL',
      [this.utcNowMs(), deletedBy, id],
    );
    return (result as any).affectedRows > 0;
  }

  async countCommentsByRequest(): Promise<Record<string, number>> {
    const [rows] = await this.pool.query(
      `SELECT request_id, COUNT(*) AS total FROM internal_service_request_comments
        WHERE deleted_at IS NULL GROUP BY request_id`,
    );
    const counts: Record<string, number> = {};
    for (const row of rows as any[]) {
      counts[String(row.request_id)] = Number(row.total);
    }
    return counts;
  }

  async insertRequestFile(input: NewRequestFileInput): Promise<void> {
    await this.pool.query(
      `INSERT INTO internal_service_request_files
        (id, request_id, comment_id, original_name, stored_name, mime_type, size_bytes, sha256,
         uploaded_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.id,
        input.requestId,
        input.commentId || null,
        input.originalName,
        input.storedName,
        input.mimeType,
        input.sizeBytes,
        input.sha256,
        input.uploadedBy,
        input.createdAt.replace('T', ' ').slice(0, 23),
      ],
    );
  }

  async listRequestFiles(requestId: string): Promise<RequestFileRow[]> {
    const [rows] = await this.pool.query(
      `SELECT ${MySqlRepository.REQUEST_FILE_COLUMNS} FROM internal_service_request_files
        WHERE request_id = ? AND deleted_at IS NULL
        ORDER BY created_at ASC, id ASC`,
      [requestId],
    );
    return (rows as any[]).map((row) => this.mapRequestFile(row));
  }

  async getRequestFile(id: string): Promise<RequestFileRow | null> {
    const [rows] = await this.pool.query(
      `SELECT ${MySqlRepository.REQUEST_FILE_COLUMNS} FROM internal_service_request_files WHERE id = ? LIMIT 1`,
      [id],
    );
    const row = (rows as any[])[0];
    return row ? this.mapRequestFile(row) : null;
  }

  async softDeleteRequestFilesByComment(commentId: string, deletedBy: string): Promise<void> {
    await this.pool.query(
      `UPDATE internal_service_request_files
          SET deleted_at = ?, deleted_by = ?
        WHERE comment_id = ? AND deleted_at IS NULL`,
      [this.utcNowMs(), deletedBy, commentId],
    );
  }
}

// globalThis-backed singleton: Turbopack HMR reloads modules, and a plain
// module-level cache would mint a fresh MySQL pool per reload and leak
// connections until MariaDB refuses new ones ("Too many connections").
const gStore = globalThis as unknown as { __fortivaInternalRepository?: InternalRepository };

export function getInternalRepository(): InternalRepository {
  if (gStore.__fortivaInternalRepository) return gStore.__fortivaInternalRepository;
  const useMysql = (process.env.INTERNAL_DB || 'memory').toLowerCase() === 'mysql';
  gStore.__fortivaInternalRepository = useMysql ? new MySqlRepository() : new InMemoryRepository();
  return gStore.__fortivaInternalRepository;
}
