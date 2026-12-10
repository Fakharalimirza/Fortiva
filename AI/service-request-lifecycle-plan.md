# Plan — Service Request Lifecycle, Notes, Comments & Customer Actions (Phase 9)

**Status:** COMPLETED — implemented, migrated and verified (service probes mysql + memory, full browser suite EN + AR, i18n parity, `npm run build`).
**Scope:** `/en/admin/service-requests` (list + detail page) and the public `/en/track` result.
**Decisions already confirmed by the owner (v2 changes):**
1. Phone verification is **required** to see comments/actions on `/track`.
2. Customers are normally read-only, **but** a customer-visible comment can request an action: **reply** or **upload a document** (extensible for later action types).
3. A **generic “request updated” email** notifies the customer of new public changes; templates can be customised later.
4. Backward stage moves are allowed, with full audit history (future users/roles will rely on it).
5. Closing before `Delivered` is allowed, but **a reason is mandatory**.
6. Statuses add **`On Hold`**.
7. The list shows a **total comments count** per request.

**Related:** `AI/customer-lifecycle-plan.md` (conventions reused).

**Implementation notes (as built):**
- Migration `db/migrations/phase9-service-request-lifecycle.sql` applied to the live `fortiva` database; `db/internal-schema.sql` kept in sync (comments + request files tables, note/version columns, `DATETIME(3)`).
- Requests are requested actions only while `Open`/`On Hold`; closing or cancelling auto-cancels the pending action, and finished requests cannot start a new action (service guard + the composer disables the action select).
- `/track` verification consumes the in-memory 10-attempts / 10-minutes budget on every call (including successful refreshes); the limit is documented as resetting on restart.
- Public payload carries no internal comments, notes, stored file names or staff emails; staff-only download is `/admin/api/service-requests/[id]/files/[fileId]` (401 anonymous, 404 for deleted/foreign files).
- Verified with `phase9-probe.mjs` (mysql + memory) and `phase9-ui-test.mjs` (EN + AR, upload/download byte-identical, 401 anonymous route, zero page errors); i18n parity via the extended `verify-admin.mjs`.

---

## 1. Goal

1. A staff member opens a request and moves it through a real lifecycle (status + stage), with mandatory reasons where required.
2. Staff keep an **internal note** (editable) and an **append-only comment thread**.
3. Comments are either **internal** (staff only) or **customer-visible** (on `/track`).
4. A customer-visible comment can **request an action from the customer**: a written reply or a document upload, submitted from `/track` after phone verification.
5. Customers receive a **generic update email** for public changes (best-effort).
6. Every mutation is audited with actor, timestamp and from→to detail.
7. Full EN/AR + RTL support; verified in the browser before “done”.

**Out of scope:** manual request creation from admin, custom email templates per event, admin roles/permissions (future), customer account/login, bulk actions, reports/export, virus scanning.

---

## 2. What exists today (verified in code)

| Area | Current behaviour |
|---|---|
| Admin list | Read-only table (reference, customer, service, status, stage, created) + search/filter/pagination. No row link/detail page. |
| Record | `internal_service_requests` — no notes/version/comments; status is free text; only `Open` is used. |
| Creation | Booking → atomic `ISS-YYYY-NNNNN`, `Open`, `Received`, description from form. |
| Archive guard | Customer archive treats anything `!= 'Closed'` as open. |
| `/track` | Reference-only lookup → `{name, subject, stage, status, modified}`. Reference is the sole credential (sequential/guessable). |
| Audit | Generic table; currently only `entity_type='customer'`. |
| Conventions | `requireAdmin()` first; one zod schema per action; return translation keys; optimistic `version`; audit every mutation; success messages outside unmounting sections; revalidate both locales. |

---

## 3. Definitions

| Concept | Sees it | Nature | Purpose |
|---|---|---|---|
| **Internal note** | Staff | Editable free text, one per request | Working context (“originals in drawer 3”). |
| **Internal comment** | Staff | Append-only thread, soft delete | Staff discussion. |
| **Customer comment** | Staff + customer (after phone verification) | Append-only, soft delete | Official update. |
| **Action request** | Staff + customer | Attached to a customer comment; `reply` or `upload`; one pending at a time | “Please send us X.” |
| **Customer reply** | Staff + customer | Comment authored by the customer, only while a `reply` action is pending | Answers the action request. |
| **Customer upload** | Staff + customer sees file names | 1–3 validated files stored privately; only staff can download | Provides requested documents. |
| **Update email** | Customer inbox | Generic best-effort notification | “Your request has an update.” |

Notes ≠ comments on purpose (editable scratchpad vs. immutable record), mirroring the customer profile.

---

## 4. Lifecycle design

### 4.1 Status machine — `['Open', 'On Hold', 'Closed', 'Cancelled']`

```
                    close (reason required)
      ┌─────────── Open ─────────────────────► Closed
      │             │  ▲                         │
      │   hold      │  │ reopen                  │ reopen
      ▼             ▼  │                         ▼
   On Hold ────────────┴──────────────────────► Open
      │
      │ close/cancel (reason required)
      ▼
   Cancelled ◄──────── Open
```

| From | To | Allowed | Rules |
|---|---|---|---|
| Open | On Hold | ✅ | Optional reason. Stage is locked while On Hold. |
| On Hold | Open | ✅ | Resume work; stage editable again. |
| Open / On Hold | Closed | ✅ | **Reason mandatory.** Warning if stage ≠ Delivered; still allowed. |
| Open / On Hold | Cancelled | ✅ | **Reason mandatory.** |
| Closed | Open | ✅ | Reopen; stage preserved; optional reason. |
| Cancelled | Open | ✅ | Reopen; stage preserved; optional reason. |
| Closed ↔ Cancelled | — | ❌ | Must reopen first. |
| On Hold | Closed/Cancelled | ✅ | Reason mandatory. |
| any | same | ❌ | Invalid transition. |

- Every transition bumps `version` + `updated_at`, appends audit `status_changed` with `From -> To` and the reason.
- Closing/cancelling **auto-cancels any pending customer action** (audit `action_cancelled`, reason “request closed/cancelled”).
- **Archive guard:** a customer can be archived when every request is `Closed` **or** `Cancelled`; `Open` and `On Hold` block it. Unknown legacy values are treated as open (safe default).

### 4.2 Stage machine (existing 6 stages)

- Allowed only when status = `Open`. `On Hold`, `Closed`, `Cancelled` are stage-locked.
- Forward and **backward** moves allowed (authority returns files); backward moves require a confirm dialog.
- Audit `stage_changed` with `From -> To`; `updated_at` moves; `/track` “Last update” changes.
- `Delivered` does **not** auto-close; the detail page shows a hint to close once collected.

### 4.3 Notes & comments

- Note: 0–5,000 chars, plain text; save button; audit `note_updated` only on actual change.
- Comment: 1–2,000 chars, plain text (React escapes; `whitespace-pre-wrap`); soft delete only.
- Comment author type: `staff` (session email) or `customer` (label only, no email exposed publicly).
- Customer replies are only accepted while a `reply` action is pending; uploads only while an `upload` action is pending.
- One **pending action per request**: creating a second action request is rejected until the first is completed/cancelled (by the customer or manually by staff).
- Admin can mark a pending action **Completed** manually (offline response) or **Cancelled**; both audited (`action_completed`, `action_cancelled`).
- Action requests must be **customer-visible**; an internal comment cannot request an action.
- Deleting a comment soft-deletes it and hides it everywhere; if it had a pending action, the action is cancelled.

### 4.4 Audit actions (extend `AUDIT_ACTIONS`)

`stage_changed`, `note_updated`, `comment_added`, `comment_removed`, `customer_replied`, `customer_uploaded`, `action_completed`, `action_cancelled` (+ existing `status_changed`).

Entity type `service_request`. Every entry records the staff actor (`admin@…`), or `customer` for inbound actions. Comment audit detail = visibility + action + short snippet (≤80 chars).

---

## 5. Data model

### 5.1 Migration — `db/migrations/phase9-service-request-lifecycle.sql` (re-runnable; MariaDB 10.11)

```sql
USE fortiva;

ALTER TABLE internal_service_requests
  ADD COLUMN IF NOT EXISTS internal_notes TEXT NULL,
  ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1,
  MODIFY COLUMN updated_at DATETIME(3) NOT NULL;

CREATE TABLE IF NOT EXISTS internal_service_request_comments (
  id VARCHAR(64) PRIMARY KEY,
  request_id VARCHAR(64) NOT NULL,
  body TEXT NOT NULL,
  visibility VARCHAR(16) NOT NULL,            -- 'internal' | 'customer'
  author_type VARCHAR(16) NOT NULL,           -- 'staff' | 'customer'
  author VARCHAR(255) NOT NULL,               -- staff email, or 'customer'
  requires_action VARCHAR(16) NULL,           -- 'reply' | 'upload' | NULL
  action_status VARCHAR(16) NULL,             -- 'pending' | 'completed' | 'cancelled' | NULL
  action_completed_at DATETIME(3) NULL,
  action_completed_by VARCHAR(16) NULL,       -- 'customer' | 'staff'
  reply_to_id VARCHAR(64) NULL,               -- customer reply -> action comment
  created_at DATETIME(3) NOT NULL,
  deleted_at DATETIME NULL,
  deleted_by VARCHAR(255) NULL,
  KEY idx_comments_request (request_id, created_at),
  KEY idx_comments_action (request_id, action_status),
  CONSTRAINT chk_comments_visibility CHECK (visibility IN ('internal','customer')),
  CONSTRAINT chk_comments_author CHECK (author_type IN ('staff','customer')),
  CONSTRAINT chk_comments_action CHECK (
    requires_action IS NULL OR requires_action IN ('reply','upload')
  ),
  CONSTRAINT chk_comments_action_status CHECK (
    action_status IS NULL OR action_status IN ('pending','completed','cancelled')
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS internal_service_request_files (
  id VARCHAR(64) PRIMARY KEY,
  request_id VARCHAR(64) NOT NULL,
  comment_id VARCHAR(64) NULL,                -- the action comment this upload answers
  original_name VARCHAR(255) NOT NULL,
  stored_name CHAR(36) NOT NULL,
  mime_type VARCHAR(128) NOT NULL,
  size_bytes BIGINT NOT NULL,
  sha256 CHAR(64) NOT NULL,
  uploaded_by VARCHAR(255) NOT NULL,          -- 'customer' or staff email
  created_at DATETIME(3) NOT NULL,
  deleted_at DATETIME NULL,
  deleted_by VARCHAR(255) NULL,
  KEY idx_request_files (request_id, created_at),
  KEY idx_request_files_comment (comment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

Also update `db/internal-schema.sql` (canonical schema used to rebuild scratch/probe DBs).

Bytes use the existing `INTERNAL_UPLOAD_DIR` / `document-storage.ts` (UUID stored names, outside `public/`).

### 5.2 Types (`src/lib/internal/types.ts`)

```ts
export const SERVICE_REQUEST_STATUSES = ['Open', 'On Hold', 'Closed', 'Cancelled'] as const;
export type ServiceRequestStatus = (typeof SERVICE_REQUEST_STATUSES)[number];

export const COMMENT_VISIBILITIES = ['internal', 'customer'] as const;
export type CommentVisibility = (typeof COMMENT_VISIBILITIES)[number];
export type CommentAuthorType = 'staff' | 'customer';
export const SERVICE_REQUEST_ACTIONS = ['reply', 'upload'] as const;
export type ServiceRequestAction = (typeof SERVICE_REQUEST_ACTIONS)[number];
export type ActionStatus = 'pending' | 'completed' | 'cancelled';

export interface InternalServiceRequest {
  // ...existing...
  internalNotes?: string;
  version: number;
}

export interface InternalServiceRequestComment {
  id: string;
  requestId: string;
  body: string;
  visibility: CommentVisibility;
  authorType: CommentAuthorType;
  author: string;
  requiresAction?: ServiceRequestAction;
  actionStatus?: ActionStatus;
  actionCompletedAt?: string;
  actionCompletedBy?: 'customer' | 'staff';
  replyToId?: string;
  createdAt: string;
}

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

/** Public thread entry — no author email, no stored file names, no internal data. */
export interface PublicTrackingComment {
  id: string;
  body: string;
  authorType: CommentAuthorType;   // rendered as "Fortiva Team" / "You"
  requiresAction?: ServiceRequestAction;
  actionStatus?: ActionStatus;
  replyToId?: string;
  files: { originalName: string; sizeBytes: number; createdAt: string }[];
  createdAt: string;
}

export interface PublicTrackingDetails {
  reference: string;
  name: string;
  subject: string;
  stage: string;
  status: string;
  modified: string;
  comments: PublicTrackingComment[];
  /** The single pending action, if any. */
  pendingAction: { commentId: string; type: ServiceRequestAction } | null;
}
```

`InternalServiceRequest.status/stage` tighten to unions.

---

## 6. Service & repository layer

### 6.1 Pure rules — new `src/lib/internal/service-request-rules.ts`

```ts
SERVICE_STATUS_TRANSITIONS: Record<ServiceRequestStatus, readonly ServiceRequestStatus[]>
nextStage(stage): ServiceRequestStage | null
isServiceRequestStage(value): value is ServiceRequestStage
NOTE_MAX_LENGTH = 5000
COMMENT_MAX_LENGTH = 2000
CUSTOMER_UPLOAD_MAX_FILES = 10
CUSTOMER_UPLOAD_MAX_FILE_BYTES = 5 * 1024 * 1024
CUSTOMER_UPLOAD_MAX_TOTAL_BYTES = 25 * 1024 * 1024
CUSTOMER_UPLOAD_EXTENSIONS = ['pdf','jpg','jpeg','png','webp','heic'] // default, confirm
```

### 6.2 Repository additions (both implementations)

```ts
getServiceRequest(id): Promise<InternalServiceRequest | null>
updateServiceRequest(input: {
  id; version;
  status?; stage?; internalNotes?; updatedBy?;
}): Promise<InternalServiceRequest | null>          // null = unknown/stale

insertComment(input): Promise<InternalServiceRequestComment>
listComments(requestId, opts?: { visibility?; includeDeleted?: false }): Promise<...>
getComment(id)
updateCommentAction(id, patch: { actionStatus; actionCompletedAt?; actionCompletedBy? })
softDeleteComment(id, deletedBy)
deleteCustomerFilesByComment(commentId, deletedBy)   // if comment with uploads is deleted

insertRequestFile(input)
listRequestFiles(requestId)
listRequestFilesByComment(commentId)
getRequestFile(id)
openRequestFile(id)          // storage stream for the protected admin download route
```

MySQL write path: `UPDATE … SET version = version + 1, updated_at = ? WHERE id = ? AND version = ?`; `affectedRows = 0` → conflict. Comment/file lists filter `deleted_at IS NULL`, `ORDER BY created_at ASC, id ASC`.

### 6.3 Service functions

```ts
listServiceRequestComments(requestId)                  // admin: all visibilities + customer replies
setServiceRequestStatus({ id, version, to, actor, reason })
  → { ok } | { ok:false, reason: 'not_found'|'conflict'|'invalid_transition'|'reason_required' }
setServiceRequestStage({ id, version, stage, actor })
  → { ok } | { ok:false, reason: 'not_found'|'conflict'|'locked'|'invalid_stage' }
updateServiceRequestNote({ id, version, notes, actor })
addServiceRequestComment({
  requestId, body, visibility, action?, actor,
}) → rejects a second pending action
completeServiceRequestAction({ commentId, actor, outcome: 'completed'|'cancelled' })
removeServiceRequestComment({ commentId, actor })     // also cancels a pending action / hides files
getPublicTracking({ reference, phoneLast4 })          // verifies + returns comments/pending action
customerReplyToAction({ reference, phoneLast4, actionCommentId, body })
customerUploadToAction({ reference, phoneLast4, actionCommentId, files })
```

Guards live in the service layer (UI mirrors them): transitions, reason required, stage lock, one pending action, action-type matching, comment/file limits, audit, `updated_at` refresh, action auto-completion, auto-cancel on close.

`customerReplyToAction` / `customerUploadToAction`:
- Verify reference + last-4 phone (constant-time compare against normalized phone).
- Verify the action exists, belongs to the request, is `pending`, and its type matches.
- Reply: insert a `customer` comment (`visibility='customer'`, `reply_to_id`), complete action.
- Upload: validate each file with the existing `inspectDocument` rules + customer limits; save valid files via document storage; link them to the action comment; complete action (if ≥1 saved); return per-file skips.
- Audit `customer_replied` / `customer_uploaded`, then revalidate admin paths.

### 6.4 Phone verification & rate limiting (new `src/lib/internal/track-access.ts`)

- Normalize the on-file phone with `normalizePhone`, compare the **last 4 digits**, constant-time.
- Failure always returns the same generic error (never reveal which field).
- Simple in-memory limiter: max 10 attempts / 10 minutes per IP per reference; after that, generic “try later”. Resets on server restart (documented limitation for cPanel).
- Verification is per request: the page keeps the digits in client state; reply/upload forms send them again as hidden inputs. No cookie, no token lifetime to manage.
- On reload, the customer verifies again.

---

## 7. Admin UX

### 7.1 List page

- Reference becomes a **link** to the detail page.
- Status filter includes `On Hold`, `Closed`, `Cancelled`.
- New **Comments** column: total non-deleted comments (recommended by owner).
- Request row keeps current columns; optionally show “Updated” in the detail only.

### 7.2 New detail page `/admin/service-requests/[id]`

Top → bottom:

1. **Header** — back link, `ISS-…`, service, status badge (`Open`/`On Hold`/`Closed`/`Cancelled`), stage badge, link to the customer (`CUS-… + name`), created/updated dates.
2. **Overview** — full description (`whitespace-pre-wrap`), customer contact card (name/phone/email), source.
3. **Lifecycle card** —
   - 6-stage progress indicator; **Advance** button; **stage select** for jumps (backward move confirm).
   - Status actions: **Hold**, **Resume**, **Close**, **Cancel**, **Reopen** as applicable.
   - Close/Cancel dialogs include a **required reason** textarea; Close before Delivered shows an inline warning.
   - Hidden `id`/`version` inputs; one form per action; `AlertDialog` confirm buttons submit via `form="…"`.
4. **Internal notes card** — textarea + counter + Save; success message outside the form.
5. **Comments card** —
   - Filter chips: **All / Internal / Customer** (customer = customer-visible + customer replies).
   - Composer: visibility (Internal default / Customer); when Customer, an **Action** select: None / Reply / Upload; body; **Email customer** checkbox (default on, customer-visible only).
   - If an action is already pending, the Action select is disabled with a notice and a link to the pending comment.
   - Thread oldest → newest; badges: Internal, Customer, Reply requested, Upload requested, Awaiting customer, Completed, Cancelled; author; date.
   - Customer replies styled distinctly (author “Customer”, never an email).
   - Pending action cards get **Mark completed** and **Cancel action** buttons (confirm).
   - Uploaded files listed with protected **Download** links.
   - Delete comment (confirm, soft delete; cancels a pending action).
   - Success/error messages rendered outside the list.
6. **Activity timeline** — audit newest first: action label (`t.has()` fallback), detail, actor, date.

### 7.3 Protected download route (new)

`GET /[locale]/admin/api/service-requests/[id]/files/[fileId]` — same contract as customer documents: 401 JSON without a session, 404 for unknown/deleted/wrong request, `Content-Disposition: attachment`, `nosniff`, `private, no-store`.

### 7.4 Conventions (proven in Phase 8)

- Actions in `service-requests/actions.tsx`; `'use server'`; one zod schema per action; `requireAdmin()` first; translation keys returned; hidden inputs for target values.
- Revalidate both locales: list, detail, dashboard, customer detail, `/track`.
- Success messages outside sections that unmount.

---

## 8. Public tracking (`/track`)

### 8.1 Flow

1. Reference lookup works exactly as today (stage/status timeline; existing links keep working).
2. A new **“Messages from Fortiva”** card is **locked** behind verification:
   - “Enter the last 4 digits of the phone number on this request.”
   - Correct → thread + pending action are returned.
   - Wrong → generic error; attempts rate-limited.
3. Thread (oldest → newest): staff customer comments (“Fortiva Team”), customer replies (“You”), action badges, uploaded file names, dates. Internal comments/notes never appear.
4. If a `reply` action is pending → textarea + **Send reply**.
5. If an `upload` action is pending → file picker (1–10 files; PDF/JPG/JPEG/PNG/WEBP/HEIC; 5 MB each / 25 MB total) + **Upload documents**; per-file rejection reasons; success replaces the form with “Documents received”.
6. No pending action → read-only thread + “Fortiva will contact you if a response is needed.”
7. Status line shows `On Hold` / `Closed` / `Cancelled` (new labels).

### 8.2 Public payload

`{ id, body, authorType, action info, files: [{originalName, sizeBytes, createdAt}], createdAt }` — never author emails, stored names, internal notes, phone/email.

### 8.3 Security

- Reference + phone last 4 required for thread and all customer actions.
- Rate limiting on lookup, reply and upload.
- Files stored outside `public/`, UUID names, served only through the admin route.
- File validation via existing magic-byte checks; customer uploads restricted to PDF/images.
- No virus scanning available — documented risk; sizes/types are tight.
- Plain text only; no HTML/markdown rendering.

---

## 9. Customer update emails

**New** `src/emails/service-request-update.tsx` + helper `sendServiceRequestUpdateEmail(...)`, best-effort (try/catch, logged, never fatal; skipped when the customer has no email or SMTP is unconfigured).

- **Triggers:** stage change, status change (incl. On Hold/Close/Cancel/Reopen), customer-visible comment/action, action cancelled. Not for internal notes/comments.
- **Content:** reference, customer name, service, new status/stage, latest public message snippet, action-required callout, CTA to `/track?ref=…`, no internal data.
- **Control:** “Email customer” checkbox default **on** for the above actions; off suppresses.
- **Language:** English for now (site default); template is generic and will be customised/localised later.
- Failure never blocks the admin action.

---

## 10. i18n

Both `messages/en.json` and `messages/ar.json`:

- `Admin.serviceRequests.statuses.On Hold`, `.Closed`, `.Cancelled`
- `Admin.serviceRequests.list.comments` (“Comments”)
- `Admin.serviceRequests.detail.*` — back, overview, service, description, customer, viewCustomer, created, updated, lifecycle, stage, advance, hold, resume, close, cancel, reopen, reason labels, reason required, close-before-delivered warning, notes, notesHint, saveNotes, notesSaved, comments, commentsEmpty, filters, composer, visibility, action* (none/reply/upload), emailCustomer, pendingActionNotice, awaitingCustomer, completed, cancelled, markCompleted, cancelAction, download, deleteComment/confirm, audit, auditActions.* (status_changed, stage_changed, note_updated, comment_added, comment_removed, customer_replied, customer_uploaded, action_completed, action_cancelled)
- `Admin.serviceRequests.messages.*` / `error.*` — success, conflict, notFound, validation, reasonRequired, locked, pendingActionExists, actionNotPending, upload limits/skips
- `TrackPage.verify.*` — title, description, label, placeholder, button, failed, rateLimited
- `TrackPage.comments.*` — title, empty, fortivaTeam, you, actionReplyTitle/Body, actionUploadTitle/Body, replyPlaceholder, sendReply, uploadButton, filesReceived, readOnlyNote
- `TrackPage.statuses.*` if status labels are shown publicly.

Extend `verify-admin.mjs` enumerated keys; the Phase 8 dynamic-prefix check protects new `auditActions.*` lookups.

---

## 11. Build order

| Step | Work | Done when |
|---|---|---|
| **9.1 Data & rules** | migration, schema, types, rules module, repository (both), mapping, protected file route groundwork | Probe on mysql + memory: request read/write with version, comment/action CRUD, file insert/list, tracking base. |
| **9.2 Service logic** | status machine (On Hold, mandatory close reason), stage audit, notes, comments/actions, customer reply/upload, verification + rate limit, emails helper | Probe: transitions, invalid moves, one pending action, action completion/cancel, public payload filters, last-4 verification, limits. |
| **9.3 Admin detail (lifecycle + notes)** | route/page, lifecycle card, notes card, list link + status filters + comment count, actions | Browser: open row → hold/resume → move stage → close (reason required) → reopen → save note; `/track` reflects stage/status. |
| **9.4 Admin comments & actions** | composer, filters, action select, pending-action management, attachments + download route | Browser: internal vs customer comment; reply/upload action; manual complete/cancel; delete; audit. |
| **9.5 Public path** | verification card, thread, reply form, upload form, emails on public changes | Browser: wrong digits fail; correct digits show thread; customer reply/upload lands in admin; file download; internal never visible. |
| **9.6 Finish** | EN/AR i18n, parity checker, full suite (EN + AR), typecheck/build, docs, migrate + reseed live DB | All green; docs updated. |

---

## 12. Verification plan

**Probes** (`phase9-probe.mjs`, mysql + memory):
- Status transitions: Open→On Hold→Open, Open/On Hold→Closed/Cancelled, reopen; close/cancel without reason rejected; same/invalid transitions rejected; stage locked unless Open.
- Archive guard: On Hold blocks, Cancelled/Closed do not.
- Optimistic concurrency: stale version → conflict, no overwrite.
- Notes: length limit, audit only on change.
- Comments: internal vs customer visibility, ordering, soft delete, delete twice, filters.
- Actions: one pending max; action type matching; reply/upload only when pending; auto-complete on customer response; manual complete/cancel; close auto-cancels pending.
- Files: allow-list/magic bytes, per-file skips, size/count limits, link to action, soft delete with comment.
- Public tracking: wrong last-4 → null; correct → only customer-visible comments + pending action; internal comments/notes never in payload; no author email/stored names.
- Rate limiter blocks after N attempts.
- `updated_at` moves on every mutation (millisecond precision).
- Email helper: no-throw when SMTP unconfigured; skip when no customer email.

**Browser** (`phase9-ui-test.mjs`):
- List → reference link → detail.
- Note save persists; success message visible.
- Add internal comment → admin sees it; `/track` (verified) does not.
- Add customer comment → `/track` shows “Fortiva Team” after verification; wrong digits fail.
- Action Reply: customer replies → admin sees “Customer” reply, action Completed; customer sees its reply.
- Action Upload: customer uploads → admin sees files + downloads exact bytes; action Completed; `/track` shows file names.
- Manual complete/cancel; delete comment removes it from both places.
- On Hold → resume; backward stage; close without reason blocked, with reason succeeds before Delivered; reopen; audit entries.
- AR/RTL detail page; no console errors; screenshots.

**Finish:** `verify-admin.mjs` all green; `npm run typecheck` (only pre-existing `navigation.ts`); `npm run build`; migration applied to live `fortiva`; test rows cleaned; docs updated.

---

## 13. Risks & edge cases

- **Sequential references** → comments/actions protected by required phone last-4 + rate limit; base timeline remains reference-only.
- **Public uploads** → tight types/sizes, UUID storage, staff-only download, no virus scanning (documented).
- **Email spam** → only public changes trigger; default checkbox on; customer can ignore.
- **Concurrent actions** → version lock + single pending action.
- **Close with pending action** → auto-cancels it with audit.
- **Deleted comment with uploads** → files soft-deleted with it.
- **Merge** → requests (and comments/files) already follow the customer; nothing extra.
- **Legacy status** → unknown values treated as open for archiving; displayed raw.
- **Millisecond timestamps** → comments and `updated_at` use `DATETIME(3)`.
- **RTL/Arabic** → logical props; tested in `/ar`.
- **No customer account** → verification is per-request and expires with the page; reload requires re-verification.

---

## 14. Defaults chosen (tell me if you want different)

1. **One pending action per request** — a second action request is blocked until the first is completed/cancelled.
2. **Customer upload types:** PDF, JPG, JPEG, PNG, WEBP, HEIC (no Office files/macros). Max **10 files, 5 MB each, 25 MB total**.
3. **Close/Cancel reason mandatory** (stored in audit and shown in the timeline), for both normal and pre-Delivered closes.
4. **Email triggers:** stage change, status change, customer-visible comment, action cancelled — each with a default-on “Email customer” checkbox. Internal activity never emails.
5. **Email language:** English for now; generic template, easy to localise later.
6. **Customer replies/uploads are immutable** (no edit/delete by the customer; staff can delete only their own comments? — recommend staff may delete any comment, audited).
7. **Sample customer upload types/limits above reuse the existing magic-byte validation.**

---

## 15. Files expected to change

**New**
- `AI/service-request-lifecycle-plan.md` (this file)
- `db/migrations/phase9-service-request-lifecycle.sql`
- `src/lib/internal/service-request-rules.ts`
- `src/lib/internal/track-access.ts` (last-4 verify + rate limit)
- `src/app/[locale]/admin/(panel)/service-requests/actions.tsx`
- `src/app/[locale]/admin/(panel)/service-requests/[id]/page.tsx`
- `src/app/[locale]/admin/api/service-requests/[id]/files/[fileId]/route.ts`
- `src/components/admin/admin-service-request-detail.tsx`
- `src/components/admin/admin-service-request-comments.tsx`
- `src/emails/service-request-update.tsx`
- Probe/test scripts in the temp `opencode/uitest/` dir (not committed)

**Modified**
- `src/lib/internal/types.ts`, `repository.ts`, `service.ts`
- `src/components/admin/admin-service-requests-table.tsx`
- `src/components/track-lookup.tsx`
- `src/app/[locale]/track/actions.tsx`
- `messages/en.json`, `messages/ar.json`
- `db/internal-schema.sql`
- `AI/plan.md`, `AI/context.md`, `AI/docs.md`, `AI/AGENTS.md`
- `C:\Users\Mr X\AppData\Local\Temp\opencode\verify-admin.mjs`

---

## 16. Acceptance criteria (definition of done)

1. Every list row opens a working detail page; comment counts are visible in the list.
2. Status lifecycle follows §4.1, including `On Hold`; close/cancel require a reason; the UI and server agree.
3. Stage moves follow §4.2, locked outside `Open`; backward moves confirm; every change is audited with actor and from→to.
4. Internal note saves and audits only on change.
5. Internal comments/notes never appear in any public response (probe asserts the serialized payload).
6. A customer-visible comment can request a reply or upload; only one action is pending at a time.
7. After phone verification, the customer can reply/upload; the admin sees the response, files are downloadable through the protected route, and the action becomes Completed.
8. A wrong last-4 fails generically; attempts are rate-limited.
9. A generic update email is attempted (best-effort) for public changes and skipped when no email/SMTP.
10. Customer archiving treats `Closed` and `Cancelled` as closed; `On Hold` still blocks.
11. EN + AR keys complete, parity checker passes, `/ar` RTL verified.
12. Probes pass on memory + MySQL; full browser suite passes; `npm run build` passes (typecheck only the known `navigation.ts` error).
13. Live `fortiva` DB migrated; test data cleaned; AI docs updated.
