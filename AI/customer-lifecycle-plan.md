# Plan — Customer Management & Lifecycle (Phase 8)

Status: **PLANNED — not built.** English first; Arabic translation later.
Scope: manual customer creation in the admin, unique customer numbers, full lifecycle with industry-standard practices.

---

## 1. Current state (facts)

- `InternalCustomer` = `{ id (UUID), name, phone, email?, createdAt, updatedAt }` — nothing else.
- `internal_customers`: no unique constraint on `phone`, no status, no display number, no `created_by`/`updated_by`, no soft delete.
- Creation paths today: booking flow only — `findCustomerByPhone` (exact string match) → `createCustomer`. **No manual add in admin**; the customers page is a read-only list.
- `internal_counters` already exists and numbers service requests `ISS-<year>` — but with a **read-then-increment race** (two concurrent bookings can compute the same `seq`).
- Leads (contact form) never convert to customers; there is no customer detail page, no edit, no archive.

---

## 2. Unique identifier — the customer number

**Industry practice:** surrogate UUID primary key (opaque, internal) + a human-readable, immutable, sequential **display number** for staff (Stripe `cus_…`, Shopify `#1001`, accounting systems `INV-2026-000123`).

**Decision:**
- **Keep `id` UUID as the PK / foreign key** (already used by service requests; changing it buys nothing).
- **Add `customer_no`** — display number, assigned once at creation, never changes:
  - Format: **`CUS-<YYYY>-<6 digits>`** → `CUS-2026-000042`
  - Year-scoped (resets annually, easy to read/quote over the phone, matches the existing `ISS-2026-…` pattern).
  - Zero-padded 6 digits; **gaps are acceptable** (failed inserts/rollbacks) — never promise gapless numbering.
  - Column: `customer_no VARCHAR(16) NOT NULL UNIQUE`.
  - Generated from `internal_counters` with key `CUS-<year>` — **fixed to be atomic**:
    ```sql
    INSERT INTO internal_counters (counter_key, counter_value) VALUES (?, 1)
    ON DUPLICATE KEY UPDATE counter_value = LAST_INSERT_ID(counter_value + 1);
    SELECT LAST_INSERT_ID();   -- must run on the SAME connection (pool.getConnection())
    ```
  - Assigned inside the same transaction/flow as the row insert.
- Alternatives considered: plain UUID as display (unreadable over the phone), global sequence without year (grows unbounded, harder to read), ULID (sortable but opaque). Rejected for this business.

**Backfill:** existing rows get `CUS-<year of created_at>-000001…` ordered by `created_at` (migration runs a one-shot UPDATE; data volume is tiny).

---

## 3. Identity, normalization & duplicates (business rules — confirmed)

**Business rules:** phone is **mandatory**, email is **optional**, and **two customers may share the same phone** and the **same email** (family members, one company line). Therefore: **no unique constraints on phone or email** — duplicates are allowed by design, and the **merge tool** (§6) is the cleanup path for unintended duplicates.

- **`phone_normalized` VARCHAR(64) NOT NULL** — canonical form `+971501234567` with a **plain index (not unique)** — for fast lookup, grouping ("all customers on this line") and advisory duplicate warnings; original `phone` kept exactly as entered for display.
  - Pure, unit-testable `normalizePhone()`: trim; strip spaces/dashes/parens; `00…` → `+`; `05x…` → `+9715x…`; `9715x…` → `+971…`.
- **Email:** stored trimmed + lowercased; optional; **no unique constraint** (shared emails are valid here).
- **Advisory duplicate detection — warn, never block:** before saving, the form checks for existing customers with the same normalized phone and/or email and shows a **non-blocking warning** listing matches (`CUS-… — name`, with links); the admin confirms with **"Save anyway"**. Industry pattern when duplicates are legitimate: warn-don't-block.
- **Booking flow match rule:** reuse an existing customer only when **normalized phone AND case-insensitive, whitespace-collapsed name** both match; otherwise create a new customer (the same phone may legitimately belong to someone else). Phone-only matching would silently attach a different person's booking to the wrong customer — the name check fixes that. No unique constraint means no insert races.
- Informational probe (post-migration): report of phones shared by different names — spotting *unintended* duplicates for the merge tool.

---

## 4. Data model changes (`db/internal-schema.sql` + migration file)

`internal_customers` gains:

| Column | Type | Purpose |
|---|---|---|
| `customer_no` | VARCHAR(16) NOT NULL UNIQUE | human-readable ID |
| `phone_normalized` | VARCHAR(64) NOT NULL, plain index | normalized lookup — may repeat (shared lines are valid) |
| `phone` | VARCHAR(64) NOT NULL | as entered; **mandatory** business rule |
| `status` | VARCHAR(16) NOT NULL DEFAULT `'active'` + CHECK IN ('active','inactive','archived') | lifecycle |
| `source` | VARCHAR(32) NOT NULL | `manual` \| `booking` \| `lead` \| `import` |
| `notes` | TEXT NULL | admin-maintained |
| `created_by` | VARCHAR(255) NULL | admin email (`system` for booking) |
| `updated_by` | VARCHAR(255) NULL | admin email |
| `merged_into_id` | VARCHAR(64) NULL | set when this row was merged away |
| `version` | INT NOT NULL DEFAULT 1 | optimistic concurrency |

`internal_leads` gains `converted_customer_id VARCHAR(64) NULL` (one-way conversion marker).
New table `internal_audit_log`: `id, entity_type, entity_id, action, actor, detail JSON, created_at` — who did what, when (industry standard; shown on the customer detail page).

Decisions marked ▶:
- ▶ **Phone mandatory / email optional; neither unique** (confirmed business rules) — the lead-conversion form requires a phone as well; duplicates are surfaced as advisory warnings only.
- ▶ **Soft delete only** — no hard DELETE endpoint (data retention + FK integrity). Hard deletes reserved for a future GDPR/UAE-PDPL erasure flow → **anonymize** (wipe PII, keep row for counts).
- Timestamps stay UTC `DATETIME` (existing `timezone: 'Z'` + `utcNow()` pattern) — RFC 3339 in the API layer.

---

## 5. Lifecycle — state machine

```
                create (manual / booking / lead convert)
                              │
                              ▼
                        ┌──────────┐  manual, or "no open requests in 180 days" (future rule)
             ┌─────────│  active  │◄────────────────────────────┐
             │         └────┬─────┘                             │
  new request / manual      │ archive (guard: no open          │ restore / manual
             │              │        service requests)          │
             │              ▼                                   │
             │         ┌──────────┐                             │
             └────────►│ inactive │─────────────────────────────┤
                       └────┬─────┘        manual               │
                            │ archive                           │
                            ▼                                   │
                       ┌──────────┐    restore ────────────────►│
                       │ archived │
                       └────┬─────┘
                            │ merge into another customer
                            ▼
                     merged row: status='archived',
                     merged_into_id=<target> (pointer kept,
                     never reused)
```

**Transition rules (enforced in the service layer, not the UI):**

| From → To | Trigger | Guard |
|---|---|---|
| — → `active` | create (any source) | unique `customer_no` (phone/email may repeat) |
| `active` ⇄ `inactive` | manual toggle (auto-rule later) | none |
| `active`/`inactive` → `archived` | manual archive | **no open service requests** (any request with `status ≠ 'Closed'`) |
| `archived` → `active` | restore | none |
| any → merged | merge action | target exists, is not itself, target is not merged; all service requests re-pointed to target (`customer_id` + `customer_name` updated) |
| lead → customer | convert action | lead not already converted; creates `active` customer with `source='lead'`, sets `converted_customer_id` |

- `inactive` ⇄ `active` also flips automatically when an archived-state machine doesn't apply: a **new service request** for an `inactive` customer re-activates it (hook in `createWebsiteServiceRequest`).
- Every transition writes an `internal_audit_log` row (`action`: `created|updated|status_changed|merged|converted`, `actor` = admin email or `system`).

---

## 6. Operations (server actions — one zod schema each, exported inferred type)

Colocated in `src/app/[locale]/admin/(panel)/customers/actions.ts`, all wrapped with `requireAdmin()` + `revalidatePath`:

1. **`createCustomer`** — `{ name, phone, email?, notes? }` (**phone required**) → validates (zod: name 2–100, phone `normalizePhone` + UAE/international regex, email format when present, notes ≤ 2000), assigns `customer_no`, `source='manual'`, `created_by/updated_by = session.email`. First submit runs the advisory check and returns `warnings` (matching `CUS-…` rows for the same phone/email); the form re-renders with a warning banner and **"Save anyway"**; the second submit proceeds. Saves are **never blocked** by phone/email matches.
2. **`updateCustomer`** — `{ id, version, name?, email?, notes? }` (phone change = re-normalize + advisory duplicate warning + confirm dialog; **`WHERE id=? AND version=?`** → 0 rows affected ⇒ *"changed elsewhere, refresh"*). Bumps `version`, sets `updated_by`.
3. **`setCustomerStatus`** — `{ id, version, to }` with the guards above (archive blocked while open requests exist → error names the blocking references).
4. **`mergeCustomers`** — `{ sourceId, targetId }` transaction: re-point requests → set `merged_into_id` → archive source → audit.
5. **`convertLeadToCustomer`** — `{ leadId, phone? }` → create customer (`source='lead'`) + stamp lead.

Repository interface additions (`src/lib/internal/repository.ts`) — **both** in-memory and MySQL implementations, keeping facade style in `service.ts`:
`getCustomer(id)`, `findCustomersByPhoneNormalized` (array — shared phones), `findCustomerByPhoneAndName` (booking reuse rule), `findCustomersByEmail`, `updateCustomer`, `setCustomerStatus`, `mergeCustomers`, `listServiceRequestsByCustomer(customerId)`, `nextSequence(key)` (atomic), `insertAudit`, `listAudit(entityId)`.

Also: `createWebsiteServiceRequest` re-activates `inactive` customers and bumps `last_activity` semantics (derived: `MAX(requests.updated_at)` on the detail page).

---

## 7. Admin UI (per `AI/admin-portal-design.md`)

- **Customers list**
  - Toolbar gains **"Add customer"** button → right-side `Sheet` form (name, phone*, email, notes) — matches the off-canvas aesthetic; `useActionState`, pending state, inline field errors, `role="alert"` on submit failure. On advisory duplicates the form shows a non-blocking warning banner with links to matching `CUS-…` records and a **Save anyway** confirm (phone/email matches never block).
  - New columns: **Customer #** (mono, `font-mono`), **Status** (badge: active = primary/10, inactive = muted, archived = outline), Created. Row click → detail page. Status filter select (All/Active/Inactive/Archived) beside search.
- **New detail page** `/[locale]/admin/customers/[id]` (dynamic route already covered by the middleware matcher `/en/admin/:path*` — no middleware change):
  - Header: `customer_no` + name + status badge + source + created/updated (with `formatAdminDate`).
  - Profile card (view → edit dialog reusing the form), notes, `version`-safe save.
  - Lifecycle actions: Archive / Restore / Deactivate with confirm dialogs (destructive variant); merge behind a "Danger zone" confirm (type-the-name or simple confirm per shadcn norms).
  - **Related service requests** table (reuse table styles; needs `listServiceRequestsByCustomer`).
  - **Audit timeline** (action, actor, when) from `internal_audit_log`.
- **Leads table**: row action **"Convert to customer"** (dialog collects phone) → success toast + link to the new customer.
- Empty/loading/error states reuse `AdminTableEmptyRow` etc.; everything RTL-safe (logical props) and keyboard-accessible.

## 8. i18n

New keys under `Admin.customers.*` (add, edit, status labels, archive/restore/merge/convert, validation & conflict messages, detail-page labels, audit labels) — **both `messages/en.json` and `messages/ar.json`, same change**, extend `verify-admin.mjs` parity check.

---

## 9. Verification plan (matches established practice)

1. **Probes (node scripts):** `normalizePhone` table (050…, 050 123, +971 50…, 00971…, 971…); parallel `createCustomer` × 20 → 20 distinct `customer_no`; **two customers with the same phone and two with the same email both save**; first submit returns advisory `warnings`, second (save-anyway) proceeds; booking with same phone + different name → second customer, same phone + same name → reused customer; archive guard blocks with open request; merge re-points requests; optimistic-lock conflict returns error, not overwrite.
2. **Browser suite** (playwright-core/Edge, extend `ui-test.mjs`): add → appears with `CUS-…` → detail page → edit → deactivate → archive (blocked while open request, then allowed) → restore → lead convert → duplicate-phone create shows the advisory warning → **Save anyway** succeeds and both rows are listed. Screenshots per step.
3. `npm run typecheck` (pre-existing `navigation.ts` only) · `npm run build` · route checks for the new dynamic route · admin API unchanged (401/200).
4. SQL migration rehearsed on a DB copy; dedup report run first.

## 10. Delivery phases (build order)

- **8.1 Foundation** — migration (columns/indexes/backfill), `normalizePhone`, atomic `nextSequence`, types, repository (both impls) + service methods, audit writes. No UI.
- **8.2 Create & read** — create action + Sheet form + `customer_no`/status columns + duplicate handling + i18n.
- **8.3 Detail & lifecycle** — detail page, edit (optimistic lock), archive/restore/deactivate + guards, audit timeline.
- **8.4 Conversions** — lead convert + merge (+ optional CSV export of the list).
- **8.5 Customer documents** — multi-file upload attached to the customer profile (§12). **Completed and verified.**
- **8.6 Later/optional** — auto-inactivity rule (180 days), rate limiting on actions, PII erasure/anonymization, server-side pagination if the list outgrows client-side.

## 12. Customer documents — multi-file upload (8.5)

**Status:** completed and verified — service probes on both stores (mysql + memory), browser smoke (upload 3 → 2 saved + 1 rejected with its reason, byte-identical download, 401 without a session, delete → 404), i18n key checker and `npm run build`.

**Goal:** staff attach several scanned documents to a customer profile in one step (Emirates ID, passport, power of attorney, certificates) and download or remove them later from the detail page.

**Decisions (▶):**

- ▶ **Metadata in the database, file bytes on disk.** New table `internal_customer_documents`; the bytes live outside `public/` in `INTERNAL_UPLOAD_DIR` (default `.data/uploads`, git-ignored) under a **server-generated UUID** file name — never the name the browser sent.
  - Not a BLOB: XAMPP's default `max_allowed_packet` is 16 MB, and backups should not carry scans.
  - Not `public/`: these are personal documents and must never be reachable without the admin session.
  - Production: point `INTERNAL_UPLOAD_DIR` at a folder outside the Git checkout so a deploy can never overwrite or expose the files.
- ▶ **Protected download route.** `GET /[locale]/admin/api/customers/[id]/documents/[documentId]` checks the session (401 JSON when missing, same contract as `/admin/api/customers`), and serves only a non-deleted document that belongs to the customer in the URL. Response headers: `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`.
- ▶ **Validation lives in the service layer** (the UI only mirrors it for convenience):

  | Rule | Value |
  |---|---|
  | Files per upload | 10 |
  | Size per file | 10 MB |
  | Total per upload | 25 MB (server-action body limit raised to 30 MB in `next.config.ts`) |
  | Allowed types | PDF, DOC, DOCX, XLS, XLSX, JPG, JPEG, PNG, WEBP, HEIC |
  | Content check | the file's first bytes must match its extension — a renamed `.exe`, `.html` or `.svg` is rejected |
  | Stored MIME type | derived from the extension, never from what the browser claims |

- ▶ **Per-file outcome.** Valid files are saved; each invalid file is skipped and reported by name with a reason, so one bad file never throws away the good ones. Too many files, or a total over 25 MB, rejects the whole upload before anything is written.
- ▶ **Soft delete only** (`deleted_at` / `deleted_by`), consistent with §4. Every upload and removal writes an audit entry (`document_added` / `document_removed`) to the customer's activity log.
- ▶ **Merge moves documents** from the source customer to the target, exactly like service requests.
- ▶ **Upload and delete are hidden for merged rows** (a merged record can no longer be changed); documents of an archived customer stay downloadable.

**Build order:** `documents.ts` (rules, pure) → `document-storage.ts` (disk) → types → repository (in-memory + MySQL) → service → schema + migration → server actions → download route → `admin-customer-documents.tsx` + detail page → i18n en/ar → `verify-admin.mjs`, service probe, browser smoke → docs.

## 11. Risks / edge cases

- Counter atomicity depends on same-connection `LAST_INSERT_ID()` (must use `pool.getConnection()`, not two `pool.query` calls).
- Booking flow must switch to the **phone + name** match rule — duplicates are allowed now (no insert races), but phone-only matching would attach a booking to the wrong person's record.
- `internal_service_requests.customer_name` is denormalized → rename must update child rows (or document staleness).
- In-memory repository must implement the new interface identically (dev fallback when `INTERNAL_DB` unset).
- Shared phones are now legitimate; the informational report exists to spot *unintended* duplicates — the merge tool (8.4) cleans them up.
