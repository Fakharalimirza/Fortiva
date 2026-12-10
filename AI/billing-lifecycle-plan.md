# Plan — Billing Lifecycle: Quotations, Invoices, Payments & Emails (Phase 10)

**Status:** BUILT (v1, 2026-12-10) — migration applied; lifecycle probe passes on memory + scratch MySQL; `typecheck`/`build` pass. Owner decisions applied (see §3): quote acceptance is **staff-only**, invoices are **bilingual EN+AR**, customer **email is required** to send a quote or issue/send an invoice, reminders are **manual with attention filtering**, and billing/company defaults live in the sectioned **Settings** module (dynamic site-wide propagation). Remaining owner input: real TRN/bank details in Settings → Billing.
**Date:** 2026-12-10
**Scope:** a dedicated admin billing module, billing sections on the customer and service-request pages, and customer-facing quotations/invoices on `/track`.
**Related:** `AI/customer-lifecycle-plan.md`, `AI/service-request-lifecycle-plan.md`, `docs/decisions.md`.

---

## 1. Goal

Give Fortiva a complete, auditable billing lifecycle that is native to the internal dashboard:

1. Staff build a **quotation** from line items (service, quantity, price, discount, VAT) and send it to the customer by email.
2. **Staff** record the customer's acceptance/decline in the admin (owner decision — no customer accept/decline UI); the customer is informed by email.
3. An accepted quotation converts (once) into an **invoice** with a legally sequential number.
4. Staff record **payments** (cash, bank transfer, card, cheque) and issue **credit notes** or **void** documents when needed.
5. The customer sees only issued/sent documents addressed to them on `/track` after verification (read-only), and can print them; documents are always bilingual EN+AR.
6. Every step sends a **best-effort email** (default on) and writes an **audit entry**.
7. Billing is visible where staff already work: the customer detail page, the service-request detail page, the admin dashboard, and a dedicated `/admin/billing` module.

This is **billing**, not a general ledger. It deliberately stops short of double-entry accounting, purchases, payroll, or a full accounting suite.

---

## 2. Current state (facts)

- Customers have `name`, `phone`, `email?`, status, source, notes, `CUS-YYYY-NNNNNN`, version, audit. **No billing address and no TRN.**
- Service requests have a reference, service label, stage, status, customer, and a Phase 9 comment/action thread. **No price, quote, or invoice link.**
- Money handling exists nowhere in the codebase. There is no currency, VAT, payment, PDF, or numbering infrastructure beyond `internal_counters` (`ISS-YYYY`, `CUS-YYYY`).
- `internal_counters.nextSequence(key)` is atomic in MySQL and in-memory; gaps are already accepted by design.
- Emails are best-effort via `src/lib/mailer.ts` + `@react-email/render`; a missing SMTP config never fails a mutation (`service-request-notify.ts` is the reference pattern).
- Admin routes are protected by middleware plus `requireAdmin`; public customer data is available only through `/track`, and Phase 9 unlocks comments with the phone's last 4 digits (in-memory 10 attempts / 10 minutes).
- No PDF library is installed. Phase 8/9 uploads are private files served by session-protected routes; print-to-PDF from a styled HTML page avoids a new dependency.
- Existing UI conventions: `AdminShell` nav sections, `admin-table-parts`, search/filter/pagination at 8 rows, optimistic `version` checks, soft delete, audit timeline, EN/AR + RTL.

---

## 3. Decisions (recommended defaults)

These are the defaults this plan assumes. The owner should confirm the starred items before build; they change scope or legal output.

| # | Decision | Recommended default | Why |
|---|---|---|---|
| 1 | Currency | **AED only** | UAE business; avoids FX and reporting complexity. |
| 2 | Money storage | **Integer fils** (`BIGINT`), never floats | Exact sums and VAT; no `0.1 + 0.2` drift. |
| 3 | VAT | **5% default, VAT-exclusive prices**, per-line rate (0% or 5% selectable) | UAE standard rate; allows zero-rated/exempt lines later. Accountant to confirm treatment. ★ |
| 4 | Rounding | Half-up **per line**, then sum lines | Deterministic and reproducible on every render. |
| 5 | Quotation validity | **14 days** from issue, editable; setting default | Common practice; enough time to decide. ★ |
| 6 | Invoice payment terms | **7 days** from issue, editable; setting default | Common B2B/B2C default; owner can change. ★ |
| 7 | Quote acceptance | **Staff-only** (owner decision): staff mark accepted/declined in admin; customer informed by email. No accept/decline UI on `/track` (read-only status + print). | Avoids unauthenticated legal acceptance; customer still sees outcome. |
| 8 | Quote revisions | **New document linked by `revision_of_id`**, never edit a sent quote | Preserves what the customer actually received. |
| 9 | Invoice numbering | **Assigned at issue, not at draft**; `INV-YYYY-NNNNN` | Avoids consuming numbers for discarded drafts; keeps issued sequence clean. ★ |
| 10 | Invoice immutability | **Issued invoices cannot be edited**; correct with a credit note or void (only when unpaid/uncredited) | Standard VAT discipline. |
| 11 | Payment allocation | **One payment belongs to one invoice** (no cross-invoice allocation in v1) | Simple, auditable, covers the business. |
| 12 | Credit notes | **Single-line credit note** in v1 (description + net + VAT rate + reason) | Handles refunds/adjustments without a full accounting model. |
| 13 | PDF | **A4 print view + browser Print/Save as PDF**, no new dependency | Works on cPanel today; emails link to the view. ★ |
| 14 | Invoice language | **Bilingual EN+AR on every document** (owner decision): both legal names/addresses, bilingual labels, Latin numerals | One authoritative layout serving both audiences. ★ |
| 15 | Public document access | **HMAC-signed link** (30-day TTL in email; 1-hour token in `/track`) + verification for billing visibility | Sequential invoice numbers must not be guessable public URLs. |
| 16 | Draft deletion | Soft `void` with reason; **no hard delete** | Consistent with Phases 8/9 and audit expectations. |
| 17 | Staff roles | All current admins can bill in v1; actor is recorded | Role separation is a later concern (Phase 6 rollout). |
| 18 | Reminders | **Manual only** (owner decision) + attention categories (`quote_awaiting_response`, `quote_expiring`, `invoice_overdue`, `invoice_due_soon`) driving overview groups and list filters; lazy quote expiry; no cron in v1 | Admin sees exactly what needs a reminder without background jobs. |
| 19 | Customer email | **Required** to send a quotation or issue/send an invoice (owner decision) | Documents must always be deliverable; print-only delivery rejected. |
| 19 | Online payments | **Out of scope**; payments are recorded manually | Gateway, reconciliation, and PCI are a separate project. |
| 20 | Accounting | **No ledger/GL**; balances are document-derived | Billing only; exportable later. |

---

## 4. Domain model

### 4.1 Document types and numbering

| Document | Prefix | Number assigned | Example | Legal note |
|---|---|---|---|---|
| Quotation | `QUO` | On creation | `QUO-2026-00001` | Commercial document, not a tax invoice. |
| Tax invoice | `INV` | **On issue** | `INV-2026-00001` | Sequential, retained; never reused. |
| Credit note | `CRN` | On issue | `CRN-2026-00001` | References the original invoice. |
| Payment receipt | `RCP` | On recording | `RCP-2026-00001` | Proof of payment; not a tax invoice. |

- Counters are `internal_counters` keys `QUO-2026`, `INV-2026`, `CRN-2026`, `RCP-2026`, using the existing atomic `nextSequence`.
- Format is zero-padded to 5 digits, matching `ISS-2026-00001`; the year is the document year (Asia/Dubai).
- Draft invoices have **no number** (`NULL`, unique index permits multiple `NULL`s); the UI shows “Draft”.
- A number is never re-used or re-assigned. If an insert fails after a counter increment, the gap is accepted and documented (as with service requests).
- Issue/credit-note number allocation and row insertion should happen in the **same MySQL transaction** where possible; the in-memory repository can do it in one synchronous block.

### 4.2 Status machines

**Quotation**

```
draft ──send──▶ sent ──accept──▶ accepted ──convert──▶ (invoice created; quote locked)
  │              │  │                  │
  │              │  └──decline──▶ declined
  │              └──valid-until passes──▶ expired ──resend──▶ sent
  └──void──▶ void        (sent / expired / accepted-but-not-converted may be voided with a reason)
```

- `draft`: editable, deletable via void, never public.
- `sent`: immutable; customer may accept/decline; staff may resend (extends validity) or void.
- `accepted`: immutable; may be converted **once**; may be voided with a reason if not converted.
- `declined` / `expired`: immutable; may be cloned as a revision or voided.
- `void`: terminal; hidden from customer; number retained.
- “Converted” is shown when `converted_invoice_id` is set; it is not a separate status, so the accepted record remains truthful even if the invoice is later voided.
- Expiry is applied lazily on read (`sent` + `valid_until < today` → `expired`, actor `system`), with an audit entry. No background worker required.
- Re-sending an expired/declined quote is allowed by **cloning a revision** rather than mutating history.

**Invoice**

```
draft ──issue──▶ issued ──payments──▶ paid
  │                │  └──due date passes & balance > 0──▶ overdue (derived, not stored)
  └──discard──▶ void
                   └──void (only when no payments and no credit notes)──▶ void
```

- Stored statuses: `draft`, `issued`, `paid`, `void`.
- `partially_paid`, `overdue`, and `credited` are **derived display states** from balance and dates. This avoids stale statuses when time passes or a payment is voided.
- `issued` is immutable: line edits require void + reissue (or a credit note for adjustments).
- `void` requires a reason and is only allowed with **zero payments and zero credit notes**; if paid, void the payments first.
- Due date defaults to issue date + payment terms; it may not precede the issue date.
- Supply date defaults to issue date and may be set earlier/later (e.g., service delivered last month).

**Payment**

```
recorded ──void (reason)──▶ void
```

- A payment is recorded against an issued invoice and may not exceed the current balance.
- Voiding requires a reason; invoice status is recomputed immediately.
- Methods: `cash`, `bank_transfer`, `card`, `cheque`, `other`. A reference is required for bank transfer, card, and cheque (transfer ref / approval code / cheque number).

**Credit note**

```
issued ──void (reason)──▶ void
```

- Issued against an invoice, with a reason; reduces the invoice balance.
- Amount may not exceed `invoice total − prior credit notes`.
- If credits make the balance negative because the invoice was already paid, the UI shows **“Refund due”**; the refund itself is out of scope in v1.

### 4.3 Money, VAT, and rounding

All amounts are integer **fils** (1 AED = 100 fils). Line math is pure and shared by the server and the client preview:

```
gross_fils   = round_half_up(quantity_milli × unit_price_fils / 1000)
net_fils     = gross_fils − discount_fils            (discount ≥ 0 and ≤ gross)
vat_fils     = round_half_up(net_fils × vat_rate_bp / 10000)
line_total   = net_fils + vat_fils
document     = Σ lines
```

- `quantity_milli`: quantity × 1000 (3 decimal places), minimum 1 milli.
- `vat_rate_bp`: basis points (`500` = 5%, `0` = zero-rated). Default from settings.
- Discounts are **line-level amounts in fils** in v1; no document-level discount (avoids allocation ambiguity).
- Rounding is half-up with integer/BigInt intermediates; totals are the sum of rounded lines, never recomputed from a rounded document subtotal.
- Guards: line total > 0, document total ≤ AED 10,000,000, unit price ≤ AED 9,999,999.99.
- Display uses `Intl.NumberFormat(locale, { style: 'currency', currency: 'AED' })`. Document numbers and monetary digits stay **Latin** in both languages for clarity; Arabic labels and RTL layout are still used.
- Prices are **VAT-exclusive**. The invoice clearly shows subtotal, discounts, VAT, and grand total.

Example: 2 × AED 525.00, 5% VAT → net 105,000 fils, VAT 5,250 fils, total 110,250 fils (AED 1,102.50).

### 4.4 Dates and overdue

- Business timezone is **Asia/Dubai**; compare calendar dates, not UTC timestamps.
- Stored dates: `issue_date`, `valid_until`, `due_date`, `supply_date`, `paid_at` as `DATE` (`YYYY-MM-DD`); event timestamps as `DATETIME(3)` ISO strings.
- Overdue = stored status `issued` **and** balance > 0 **and** `due_date < today(Dubai)`.
- Quote expiry uses the same date rule.
- Existing `formatAdminDate` is for timestamps; add a date-only formatter for invoices to avoid timezone shifts.

### 4.5 Immutability and snapshots

At **send** (quote) and **issue** (invoice/credit note), freeze seller and customer details onto the document:

- Seller: legal name EN/AR, TRN, address EN/AR, email, phone.
- Customer: name, billing address, TRN (optional), email, phone.
- Changing the customer profile or billing settings later must **not** rewrite historical documents.
- Drafts read live customer/settings data and are refreshed on save.
- Invoices store the language used (`en`/`ar`) so a reprint matches the issued document.

### 4.6 Customer billing profile

Add to customers (Phase 10 migration):

- `billing_address` (optional until an invoice is issued)
- `trn` (optional; if present, exactly 15 digits)
- `preferred_locale` (`en`/`ar`, default `en`) — used for email/print defaults; optional but recommended.

Rules:

- Issuing an invoice requires a customer name + billing address; email is optional but required for emailing.
- Issuing an invoice requires Fortiva’s own legal name, address, and TRN in settings.
- Archived/merged customers cannot receive new quotations/invoices; existing documents remain viewable.
- Customer archive guard extends Phase 8: block archiving while the customer has an **outstanding issued invoice** (balance > 0); inactive is allowed with confirmation.
- Customer merge re-points `customer_id` on quotes, invoices, and credit notes (payments follow their invoice). Issued snapshots are preserved; draft snapshots are refreshed from the surviving customer. Add an audit entry on each affected document.

---

## 5. Data model / migration

Migration file: `db/migrations/phase10-billing.sql`; keep `db/internal-schema.sql` in sync (same pattern as Phase 9). No backfill is required; seed one settings row.

### 5.1 Customer additions

```sql
ALTER TABLE internal_customers
  ADD COLUMN billing_address VARCHAR(500) NULL,
  ADD COLUMN trn VARCHAR(32) NULL,
  ADD COLUMN preferred_locale VARCHAR(5) NOT NULL DEFAULT 'en';
```

### 5.2 Settings (singleton)

```sql
CREATE TABLE IF NOT EXISTS internal_billing_settings (
  id TINYINT PRIMARY KEY DEFAULT 1,
  legal_name_en VARCHAR(255) NOT NULL,
  legal_name_ar VARCHAR(255) NULL,
  trn VARCHAR(32) NULL,
  address_en VARCHAR(500) NULL,
  address_ar VARCHAR(500) NULL,
  email VARCHAR(255) NULL,
  phone VARCHAR(64) NULL,
  bank_name VARCHAR(255) NULL,
  account_name VARCHAR(255) NULL,
  account_number VARCHAR(64) NULL,
  iban VARCHAR(64) NULL,
  swift VARCHAR(32) NULL,
  default_vat_rate_bp INT NOT NULL DEFAULT 500,
  quotation_validity_days INT NOT NULL DEFAULT 14,
  payment_terms_days INT NOT NULL DEFAULT 7,
  footer_en VARCHAR(500) NULL,
  footer_ar VARCHAR(500) NULL,
  updated_by VARCHAR(255) NULL,
  updated_at DATETIME(3) NOT NULL,
  version INT NOT NULL DEFAULT 1,
  CONSTRAINT chk_billing_settings_singleton CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

### 5.3 Quotations and lines

```sql
CREATE TABLE IF NOT EXISTS internal_quotations (
  id VARCHAR(64) PRIMARY KEY,
  number VARCHAR(32) NOT NULL UNIQUE,
  customer_id VARCHAR(64) NOT NULL,
  request_id VARCHAR(64) NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'draft',
  locale VARCHAR(5) NOT NULL DEFAULT 'en',
  currency CHAR(3) NOT NULL DEFAULT 'AED',
  issue_date DATE NOT NULL,
  valid_until DATE NOT NULL,
  sent_at DATETIME(3) NULL,
  accepted_at DATETIME(3) NULL,
  declined_at DATETIME(3) NULL,
  expired_at DATETIME(3) NULL,
  voided_at DATETIME(3) NULL,
  void_reason TEXT NULL,
  response_name VARCHAR(255) NULL,
  response_note TEXT NULL,
  revision_of_id VARCHAR(64) NULL,
  converted_invoice_id VARCHAR(64) NULL,
  customer_name VARCHAR(255) NOT NULL,
  customer_address VARCHAR(500) NULL,
  customer_trn VARCHAR(32) NULL,
  customer_email VARCHAR(255) NULL,
  customer_phone VARCHAR(64) NULL,
  seller_name VARCHAR(255) NOT NULL,
  seller_trn VARCHAR(32) NULL,
  seller_address VARCHAR(500) NULL,
  seller_email VARCHAR(255) NULL,
  seller_phone VARCHAR(64) NULL,
  notes TEXT NULL,
  terms TEXT NULL,
  subtotal_fils BIGINT NOT NULL DEFAULT 0,
  discount_fils BIGINT NOT NULL DEFAULT 0,
  vat_fils BIGINT NOT NULL DEFAULT 0,
  total_fils BIGINT NOT NULL DEFAULT 0,
  created_by VARCHAR(255) NOT NULL,
  updated_by VARCHAR(255) NULL,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  KEY idx_quotations_customer (customer_id, created_at),
  KEY idx_quotations_request (request_id),
  KEY idx_quotations_status (status, valid_until),
  CONSTRAINT chk_quotations_status CHECK (status IN ('draft','sent','accepted','declined','expired','void'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS internal_quotation_lines (
  id VARCHAR(64) PRIMARY KEY,
  quotation_id VARCHAR(64) NOT NULL,
  position INT NOT NULL,
  description VARCHAR(500) NOT NULL,
  quantity_milli BIGINT NOT NULL,
  unit_price_fils BIGINT NOT NULL,
  discount_fils BIGINT NOT NULL DEFAULT 0,
  vat_rate_bp INT NOT NULL DEFAULT 500,
  net_fils BIGINT NOT NULL,
  vat_fils BIGINT NOT NULL,
  total_fils BIGINT NOT NULL,
  KEY idx_quotation_lines (quotation_id, position)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

### 5.4 Invoices and lines

```sql
CREATE TABLE IF NOT EXISTS internal_invoices (
  id VARCHAR(64) PRIMARY KEY,
  number VARCHAR(32) NULL UNIQUE,
  customer_id VARCHAR(64) NOT NULL,
  request_id VARCHAR(64) NULL,
  quotation_id VARCHAR(64) NULL UNIQUE,
  status VARCHAR(16) NOT NULL DEFAULT 'draft',
  locale VARCHAR(5) NOT NULL DEFAULT 'en',
  currency CHAR(3) NOT NULL DEFAULT 'AED',
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  supply_date DATE NOT NULL,
  sent_at DATETIME(3) NULL,
  paid_at DATETIME(3) NULL,
  voided_at DATETIME(3) NULL,
  void_reason TEXT NULL,
  customer_name VARCHAR(255) NOT NULL,
  customer_address VARCHAR(500) NULL,
  customer_trn VARCHAR(32) NULL,
  customer_email VARCHAR(255) NULL,
  customer_phone VARCHAR(64) NULL,
  seller_name VARCHAR(255) NOT NULL,
  seller_trn VARCHAR(32) NULL,
  seller_address VARCHAR(500) NULL,
  seller_email VARCHAR(255) NULL,
  seller_phone VARCHAR(64) NULL,
  notes TEXT NULL,
  terms TEXT NULL,
  subtotal_fils BIGINT NOT NULL DEFAULT 0,
  discount_fils BIGINT NOT NULL DEFAULT 0,
  vat_fils BIGINT NOT NULL DEFAULT 0,
  total_fils BIGINT NOT NULL DEFAULT 0,
  created_by VARCHAR(255) NOT NULL,
  updated_by VARCHAR(255) NULL,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  KEY idx_invoices_customer (customer_id, created_at),
  KEY idx_invoices_request (request_id),
  KEY idx_invoices_status (status, due_date),
  CONSTRAINT chk_invoices_status CHECK (status IN ('draft','issued','paid','void'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS internal_invoice_lines ( /* same shape as quotation_lines */ );
```

### 5.5 Payments

```sql
CREATE TABLE IF NOT EXISTS internal_billing_payments (
  id VARCHAR(64) PRIMARY KEY,
  receipt_no VARCHAR(32) NOT NULL UNIQUE,
  invoice_id VARCHAR(64) NOT NULL,
  amount_fils BIGINT NOT NULL,
  method VARCHAR(16) NOT NULL,
  reference VARCHAR(255) NULL,
  paid_at DATE NOT NULL,
  notes TEXT NULL,
  recorded_by VARCHAR(255) NOT NULL,
  voided_at DATETIME(3) NULL,
  voided_by VARCHAR(255) NULL,
  void_reason TEXT NULL,
  created_at DATETIME(3) NOT NULL,
  KEY idx_payments_invoice (invoice_id, paid_at),
  CONSTRAINT chk_payments_method CHECK (method IN ('cash','bank_transfer','card','cheque','other')),
  CONSTRAINT chk_payments_amount CHECK (amount_fils > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

### 5.6 Credit notes and lines

```sql
CREATE TABLE IF NOT EXISTS internal_credit_notes (
  id VARCHAR(64) PRIMARY KEY,
  number VARCHAR(32) NOT NULL UNIQUE,
  invoice_id VARCHAR(64) NOT NULL,
  customer_id VARCHAR(64) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'issued',
  locale VARCHAR(5) NOT NULL DEFAULT 'en',
  issue_date DATE NOT NULL,
  reason TEXT NOT NULL,
  description VARCHAR(500) NOT NULL,
  vat_rate_bp INT NOT NULL DEFAULT 500,
  net_fils BIGINT NOT NULL,
  vat_fils BIGINT NOT NULL,
  total_fils BIGINT NOT NULL,
  issued_by VARCHAR(255) NOT NULL,
  voided_at DATETIME(3) NULL,
  voided_by VARCHAR(255) NULL,
  void_reason TEXT NULL,
  created_at DATETIME(3) NOT NULL,
  KEY idx_credit_notes_invoice (invoice_id, issue_date),
  CONSTRAINT chk_credit_notes_status CHECK (status IN ('issued','void'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

### 5.7 Balance queries

Balances are computed, never drifted:

```
invoice_total      = invoice.total_fils
paid_total         = SUM(payments.amount_fils WHERE voided_at IS NULL)
credited_total     = SUM(credit_notes.total_fils WHERE status='issued')
balance_fils       = invoice_total − paid_total − credited_total
```

Repository adds `listInvoiceBalances()` and `getInvoiceBalance(id)`; list pages join this map in the service layer. `status='paid'` is persisted only when `balance ≤ 0` and payments cover the total; a credit note that zeroes an unpaid invoice shows “Credited” rather than “Paid”.

---

## 6. Service layer

New module: `src/lib/internal/billing/` (keeps `service.ts` from growing further), with `types.ts`, `rules.ts` (pure), `service.ts`, `notify.ts`, `links.ts`, `format.ts`. `types.ts` extends `AUDIT_ACTIONS` and exports billing types; `repository.ts` gains the persistence methods.

### 6.1 Pure rules (`billing/rules.ts`)

- `computeLine`, `computeDocument` (integer fils, half-up).
- `canEditQuotation(status)`, `canSendQuotation`, `canAcceptQuotation`, `canConvertQuotation`, `canVoidQuotation`.
- `canEditInvoice`, `canIssueInvoice`, `canRecordPayment`, `canVoidInvoice`, `canIssueCreditNote`.
- `effectiveInvoiceState({ status, total, paid, credited, dueDate, today })` → `draft | issued | partially_paid | overdue | paid | credited | void`.
- `isValidTrn`, `isValidBillingDate`, `addDays(date, days)`.
- Status/date/number formatting helpers.
- Rule tests are pure and run without MySQL.

### 6.2 Service API (admin)

```
listQuotations(filters) / getQuotation(id)
createQuotation({ customerId, requestId?, lines, locale, issueDate?, validUntil?, notes, terms, actor })
updateQuotation({ id, version, lines, ... })            // draft only
sendQuotation({ id, version, notify, locale, actor, extendValidity? })
markQuotationAccepted({ id, version, actor, responseName? })
markQuotationDeclined({ id, version, actor, reason? })
voidQuotation({ id, version, reason, actor })
duplicateQuotation({ id, actor })                        // new draft revision
convertQuotationToInvoice({ id, version, actor, issueNow? })
expireQuotations()                                       // lazy, called by list/get

listInvoices(filters) / getInvoice(id)
createInvoice({ customerId, requestId?, quotationId?, lines, ... , actor })
updateInvoice({ id, version, ... })                      // draft only
issueInvoice({ id, version, actor, notify })
sendInvoice({ id, version, actor, notify })
voidInvoice({ id, version, reason, actor })
listInvoiceBalances() / getInvoiceBalance(id)

recordPayment({ invoiceId, amountFils, method, reference?, paidAt, notes?, actor, notify })
voidPayment({ paymentId, reason, actor, notify })

issueCreditNote({ invoiceId, netFils, vatRateBp, description, reason, actor, notify })
voidCreditNote({ id, reason, actor, notify })

getBillingSettings() / updateBillingSettings({ ..., actor, version })
getCustomerBillingSummary(customerId)                    // outstanding, overdue count, totals
listBillingDocumentsForCustomer(customerId)
listBillingDocumentsForRequest(requestId)
```

All mutations: validate → check optimistic `version` → persist → audit → best-effort email (if requested) → return `{ ok, reason? }`. Reasons reuse the Phase 9 vocabulary (`not_found`, `conflict`, `validation`, `invalid_transition`, `locked`).

### 6.3 Public API (`/track`)

Extend the verified payload rather than adding a second verification step:

```
InternalTrackingDetails {
  ...Phase 9 fields,
  billing: {
    quotations: PublicQuotationSummary[],
    invoices: PublicInvoiceSummary[],
  }
}
```

- `getPublicTracking({ reference, phoneLast4, clientKey })` includes only:
  - quotes with status `sent`, `accepted`, `declined`, `expired` (not `draft`/`void`);
  - invoices with status `issued`/`paid` (not `draft`/`void`);
  - no internal notes, no seller bank details except on the printed document, no other customers.
- Each summary carries a short-lived (1 h) signed `viewToken` for its print page.
- New actions: `acceptQuotationPublic({ reference, phoneLast4, quotationId, name })` and `declineQuotationPublic({ reference, phoneLast4, quotationId, reason? })`. Both re-verify last-4 through the same in-memory limiter and guard status/expiry.
- Unverified users see **no billing section at all** — not even amounts.

### 6.4 Repository additions

- CRUD for settings, quotations + lines, invoices + lines, payments, credit notes.
- Draft line replacement in one transaction; issue/number allocation in one transaction.
- `listInvoiceBalances`, `getInvoiceBalance`.
- `reassignBillingDocuments(fromCustomerId, toCustomerId)` for merge.
- `countOutstandingInvoicesByCustomer` for the archive guard.
- `findQuotationByInvoice`, `findInvoiceByQuotation`.
- In-memory and MySQL implementations, mirroring Phase 9.

---

## 7. Admin UI — dedicated billing module

### 7.1 Navigation

Add a new **Finance** section to `AdminShell` (between CRM and Operations):

```
Overview
CRM        Customers · Leads
Finance    Billing            ← new
Operations Service Requests · Tracking
```

- `NavKey` adds `billing`; `SectionKey` adds `finance`; icon `ReceiptText` (lucide).
- i18n: `Admin.finance`, `Admin.nav.billing`.
- Active state follows the first path segment (`/admin/billing/...`).

### 7.2 Routes

| Route | Purpose |
|---|---|
| `/[locale]/admin/billing` | Overview: outstanding, overdue, paid this month, quotes awaiting reply; aging summary; recent documents; quick actions. |
| `/[locale]/admin/billing/quotations` | List: search (number/customer/request), status filter, customer filter, date range, pagination (8). |
| `/[locale]/admin/billing/quotations/new` | Builder: customer (searchable select), optional request link, line editor, totals preview, validity, notes/terms, save draft. |
| `/[locale]/admin/billing/quotations/[id]` | Detail: status, customer, lines, totals, validity, history; edit (draft), send, mark accepted/declined, convert, duplicate revision, void, copy link, print. |
| `/[locale]/admin/billing/invoices` | List: search, effective status (draft/issued/partially paid/overdue/paid/void), date range, pagination. |
| `/[locale]/admin/billing/invoices/new` | Invoice builder (optionally prefilled from a quote/request); save draft. |
| `/[locale]/admin/billing/invoices/[id]` | Detail: number, dates, bill-to, lines, totals, payments, credit notes, balance, audit; issue, send, record payment, void, credit note, print. |
| `/[locale]/admin/billing/payments` | Payments list (receipt no, invoice, customer, method, date, amount, status); record/void entry points. |
| `/[locale]/admin/billing/settings` | Company legal details, TRN, addresses EN/AR, bank details, VAT/validity/terms defaults, footer, language default. |
| `/[locale]/admin/print/invoices/[id]` | Session-protected A4 print view (outside the `(panel)` shell). |
| `/[locale]/admin/print/quotations/[id]` | Session-protected A4 print view. |
| `/[locale]/admin/print/credit-notes/[id]` | Session-protected A4 print view. |

Print routes live under `admin/print/...` (outside `(panel)`) so the sidebar/header do not appear on paper; each page calls `requireAdmin()` itself. Public print views live at `/[locale]/track/document/[token]`.

### 7.3 UI building blocks

- Reuse `admin-table-parts`, `admin-search-input`, `admin-pagination`, badge styles, and the page-size-8 convention.
- `AdminBillingLineEditor` (client): add/remove/reorder lines, quantity/price/discount/VAT inputs, live totals. The preview is **display-only**; the server recomputes.
- `AdminMoney` / `formatAed` helper.
- `AdminBillingStatusBadge` with consistent colors (draft gray, sent blue, accepted/paid green, overdue red, void muted).
- Server actions in colocated `actions.tsx`, zod schemas, hidden `version`, `useActionState` like Phases 8/9.
- Confirmation dialogs:
  - send (email checkbox default on, language selector default customer preference),
  - mark accepted/declined on behalf,
  - convert to invoice (shows copied lines),
  - void (reason mandatory),
  - record payment (summary + balance),
  - issue credit note (remaining creditable amount shown).
- Empty states, disabled states while pending, toasts, and route refresh after mutation.
- Dashboard additions: **Outstanding**, **Overdue**, **Paid this month**, **Quotes awaiting reply** cards, each linking to a filtered list.

### 7.4 Customer detail page

Insert a **Billing** section between the profile panel and documents:

- Summary: outstanding balance, overdue count, lifetime billed, lifetime paid, last invoice.
- Customer billing fields (address, TRN, preferred language) in the profile/edit form; validated (TRN = 15 digits).
- Tables: open quotations (number, status, valid until, total) and recent invoices (number, status, due, balance).
- Buttons: **New quotation**, **New invoice** (customer preselected); link “View all in Billing”.
- Archived/merged customers: read-only, no create buttons.
- Customer list: add an **Outstanding** column (hidden on small screens) and an overdue indicator; keep search/filter/pagination intact.

### 7.5 Service request detail page

Add a compact **Billing** card near the customer/reference block:

- Linked quotations/invoices with status and total.
- **Create quotation from request**: prefills the customer, request link, service as the first line description, and the request description as the line note.
- **Create invoice**: only from scratch or an accepted quote; never auto-issues.
- Closing a request with an unpaid invoice shows a warning in the close dialog but does **not** block closure (billing may outlive service delivery).

---

## 8. Customer sections and `/track`

The customer-facing surface remains `/track` (no customer login).

1. Reference-only lookup is unchanged: no amounts, no document existence.
2. After correct last-4, the result adds a read-only **Billing** card:
   - Quotations: number, issue/valid-until, total, status (no Accept/Decline buttons — staff-only); “View / print” for all visible.
   - Invoices: number, issue/due date, total, balance, status; “View / print”.
   - Empty card hidden.
3. Acceptance flow (staff): staff record accepted/declined in the admin with optional response name/note; the customer is notified by email. No public mutation endpoint exists.
4. “View / print” opens `/[locale]/track/document/[token]` with a signed token; no admin session required. The page is `noindex`, shows the bilingual document, and offers Print/Save as PDF.
5. Expired quotes show “Expired” and no action; the customer can ask staff for a revision.
6. Void drafts/documents never appear.

---

## 9. Emails

All sends are **best-effort** and never roll back a mutation; failures are logged and recorded in the audit detail (`email=sent|failed|skipped`).

| Trigger | To | Template | Contains | Default |
|---|---|---|---|---|
| Quotation sent | Customer | `billing-quotation` | Number, total, valid until, line summary, link to `/track?ref=…` (last-4 required) | On |
| Quotation reminder (manual) | Customer | `billing-reminder` | Number, total, expiry, link | On |
| Quotation accepted / declined | Staff | `billing-staff-notice` | Customer, number, amount, response | Always |
| Invoice issued / sent | Customer | `billing-invoice` | Number, total, due date, bank details, print link | On |
| Payment recorded | Customer | `billing-receipt` | Receipt no, amount, method, remaining balance, invoice link | On |
| Payment voided | Customer | `billing-receipt` (void variant) | Receipt no, reason | Off (confirm) |
| Invoice reminder / overdue (manual) | Customer | `billing-reminder` | Number, balance, due date, link | On |
| Invoice voided | Customer | `billing-void` | Number, reason | On if previously sent |
| Credit note issued | Customer | `billing-credit-note` | Number, amount, original invoice, link | On |
| Credit note voided | Staff | `billing-staff-notice` | Number, reason | Always |

- New env: `ADMIN_EMAIL_BILLING` (fallback `ADMIN_EMAIL_BOOKING`, then `info@fortivaservice.com`).
- New templates under `src/emails/billing-*.tsx`, following the Phase 9 React Email pattern; a small EN/AR copy module supplies labels. Default language = customer `preferred_locale`, overridable in the send dialog.
- Email links use signed tokens (`BILLING_LINK_SECRET`, 30-day TTL) and `NEXT_PUBLIC_SITE_URL`; quotation links open `/track?ref=…` and still require the phone-last-4 check. No PDF attachment in v1 (link to the print view).
- Subject examples: “Quotation QUO-2026-00001 from Fortiva”, “Tax invoice INV-2026-00001”, “Payment receipt RCP-2026-00001”.
- If the customer has no email: the send action still marks the document sent, shows a warning, and offers “Copy link” for WhatsApp/manual delivery; email is recorded as `skipped`.

---

## 10. Printable documents / PDF

- A4 HTML print pages, server-rendered, with `@media print` CSS: hide admin chrome, correct margins, page breaks, no shadows.
- Header: Fortiva wordmark/logo, legal name EN/AR, TRN, address, phone/email.
- Title: “TAX INVOICE / فاتورة ضريبية”, “QUOTATION / عرض سعر”, “CREDIT NOTE / إشعار دائن”.
- Meta: number, issue date, due date, supply date, quote validity, reference/customer number, request reference.
- Bill-to: name, address, TRN when present, email/phone.
- Lines table: description, quantity, unit price, discount, VAT rate, net, VAT, total.
- Totals: subtotal, discounts, VAT, grand total, amount paid, balance due.
- Footer: bank details (invoices only), payment terms, notes, Fortiva footer text.
- Arabic mode: `dir="rtl"`, Arabic labels/legal name/address, Latin document numbers and amounts.
- A language switch (`?lang=en|ar`) is available for preview; the issued document stores the chosen locale.
- Browser Print/Save as PDF is the PDF path in v1. If server-generated PDFs become a requirement, add a dedicated renderer later (kept out of the core service).
- Printed pages are never stored as files, so there is no new upload/storage surface.

---

## 11. Security, privacy, audit

- **Admin access:** middleware + `requireAdmin()` on every billing page, action, and print route. Public print routes use signed tokens only.
- **Public tokens:** HMAC-SHA256 over `{ type, id, exp }` (reuse the Web Crypto pattern in `auth-token.ts`), constant-time compare, separate `BILLING_LINK_SECRET` (32+ chars). Expired/tampered/void documents return 404/410. `noindex` headers.
- **No enumeration:** public URLs never contain sequential numbers; IDs are UUIDs; unverified `/track` reveals nothing.
- **Server authority:** totals, VAT, statuses, balances, and numbering are always recomputed/guarded on the server; the client preview is not trusted.
- **Optimistic concurrency:** every mutation takes `version`; stale writes return `conflict`.
- **Immutability:** issued invoices/quotes cannot be edited; void keeps numbers; no hard deletes.
- **Audit:** every mutation writes `internal_audit_log` with actor, entity, action, and a human-readable detail. New actions:
  `quotation_created`, `quotation_updated`, `quotation_sent`, `quotation_accepted`, `quotation_declined`, `quotation_expired`, `quotation_voided`, `quotation_converted`,
  `invoice_created`, `invoice_updated`, `invoice_issued`, `invoice_sent`, `invoice_voided`,
  `payment_recorded`, `payment_voided`, `credit_note_issued`, `credit_note_voided`, `billing_settings_updated`.
- **PII:** public document payloads contain only that customer's document; internal notes/seller bank data never appear on `/track` summaries. No IP addresses stored for acceptance (name + timestamp + audit actor are sufficient for v1).
- **Email:** best-effort; no secrets in templates; bank details only in the invoice document/email the customer is entitled to.
- **File/storage:** none added. Printable pages are generated on demand.

---

## 12. Internationalisation (EN/AR + RTL)

- New namespaces:
  - `Admin.billing.*` — dashboard, lists, forms, statuses, methods, errors, confirmations, settings.
  - `Admin.nav.billing`, `Admin.finance`.
  - `TrackPage.billing.*` — card, accept/decline, statuses, print.
  - Email copy module (`src/lib/internal/billing/email-copy.ts`) for EN/AR.
- All labels, buttons, validation messages, empty states, dialogs, and print titles translated; no hardcoded English in components.
- RTL: sidebar item, tables, forms, line editor, dialogs, print layout; `dir="rtl"` and logical CSS (`ms-`/`me-`, `text-start/end`).
- Currency: `د.إ` in Arabic, `AED` in English; dates localized; document numbers Latin.
- Extend `verify-admin.mjs` parity checks for every new key (allow only the known `BookingPage.form.terms*` gap).
- Arabic legal name/address are required for a polished AR invoice; fall back to English with a warning if absent.

---

## 13. Edge cases and business rules

| Case | Rule |
|---|---|
| Quote has no lines | Cannot send, accept, or convert. |
| Quote expired while open | Accept returns `expired`; UI refreshes and explains; staff offer a revision. |
| Quote already converted | Conversion is idempotent via unique `quotation_id`; second attempt returns `conflict`/`already_converted`. |
| Invoice number missing | Drafts show “Draft”; issue assigns the next number atomically. |
| Issue with missing seller TRN/address | Blocked with a validation message linking to Billing settings. |
| Issue with missing customer billing address | Blocked; prompt to complete the customer billing profile. |
| Customer has no email | Issue/print allowed; send marks email `skipped` and offers a copy link. |
| Payment > balance | Rejected; show current balance. |
| Payment on draft/void invoice | Rejected. |
| Void invoice with payments or credits | Rejected; instruct to void payments/credit notes first. |
| Credit note > remaining creditable | Rejected; show remaining amount. |
| Credit makes balance negative | Allowed; show “Refund due” (refund workflow out of scope). |
| Void payment | Reason required; invoice status and balance recomputed. |
| Duplicate/concurrent mutation | `version` conflict; UI reloads the latest document. |
| Customer merged | Documents re-point to survivor; issued snapshots unchanged; drafts refresh. |
| Customer archived | No new documents; existing documents stay printable; archive blocked while outstanding balance > 0. |
| Request closed/cancelled | Billing unaffected; close dialog warns about unpaid invoices. |
| Email failure | Mutation succeeds; audit records `email=failed`; UI shows a non-blocking warning. |
| Print on mobile | Responsive tables/stacked lines; print CSS forces A4. |
| RTL print | Arabic labels, RTL columns, Latin numbers/amounts. |
| Due date before issue date | Rejected. |
| Discount > line gross | Rejected. |
| Zero/negative quantity or price | Rejected. |
| Amount overflow | Rejected above the AED 10,000,000 document cap. |

---

## 14. Implementation phases

| Phase | Deliverable | Rough effort |
|---|---|---|
| **10.1** | Migration + schema sync + billing types + pure money/VAT/status rules + pure probe (rounding, VAT, transitions, date/overdue, numbering format). | 1 day |
| **10.2** | Repository (memory + MySQL), settings, quotation/invoice/payment/credit-note persistence, balance queries, audit actions, service layer + `phase10-probe.mjs` (both stores). | 2 days |
| **10.3** | Billing shell/nav, settings page, overview KPIs, quotation and invoice lists with filters/pagination, money/status helpers, i18n keys. | 1.5 days |
| **10.4** | Quotation builder/detail, edit draft, send, accept/decline (staff), revision, print view, quotation emails. | 2 days |
| **10.5** | Conversion, invoice builder/detail, issue/send/void, payments + receipts, credit notes, invoice print, billing emails. | 2.5 days |
| **10.6** | Customer detail billing section + customer list column + billing profile fields; service-request billing card; merge/archive integration. | 1 day |
| **10.7** | `/track` billing card, customer accept/decline, signed public print tokens/routes, rate limiting, noindex. | 1.5 days |
| **10.8** | Full EN/AR + RTL pass, parity checker, browser suite, polish, docs, typecheck/build. | 1.5 days |

Total: roughly **12–13 dev days**, excluding owner/accountant review time.

---

## 15. Verification plan

1. **Pure rules probe** (`billing-rules-probe.mjs`):
   - half-up rounding at .005, discounts, 0% and 5% VAT, 3-decimal quantities;
   - document totals equal the sum of lines;
   - status transitions and guards;
   - overdue/expiry boundaries in Dubai time;
   - number formats and TRN validation.
2. **Service probe** (`phase10-probe.mjs`, **memory + MySQL scratch DB**):
   - full lifecycle: draft → send → accept → convert → issue → partial payment → paid → credit note/void paths;
   - rejected guards (overpayment, early conversion, void with payments, expired accept, missing TRN/address);
   - optimistic conflicts; audit rows; immutability of issued snapshots;
   - customer merge re-pointing; archive guard with outstanding balance;
   - public payload contains no drafts/voids/internal fields; token tamper/expiry fails.
3. **Browser suite** (`phase10-ui-test.mjs`, EN + AR/RTL):
   - nav, settings save, create/send quote, print, convert, issue invoice, record payment, void/credit note;
   - customer detail billing section and customer list balance;
   - service-request billing card;
   - `/track`: no billing before verification, accept/decline after last-4, print token, expired/no-email states;
   - anonymous admin print 401/redirect, tampered token 404, zero console errors.
4. **i18n parity** via the extended `verify-admin.mjs`.
5. **`npm run typecheck`** (only the pre-existing `src/navigation.ts(7,38)` error) and **`npm run build`**.
6. **Manual/accountant review** of one sample tax invoice: seller/customer details, TRN, sequential number, supply date, VAT breakdown, totals, language.

---

## 16. Out of scope (v1)

- Online card payments, payment gateways, reconciliation, refunds workflow.
- Recurring invoices/subscriptions and automatic dunning.
- Multi-currency and FX.
- Multi-line credit notes, partial refunds, customer credit balances.
- UAE e-invoicing integration (Peppol/ASP), QR codes, signed XML/PDF/A.
- ERPNext sync (decommissioned) and general-ledger accounting, P&L, expenses, purchases, payroll.
- Product/service catalog with stored prices (free-form lines in v1; a catalog can be added later).
- Customer login/portal beyond `/track` verification.
- Automated cron reminders (manual send in v1; cPanel cron can be added later).
- Role-based billing permissions (all admins in v1).

---

## 17. Acceptance criteria

- Staff can create a quote, send it (customer email required), record it accepted/declined (staff-only, customer informed by email), convert it once, issue a numbered invoice, record/void payments, and issue/void a credit note — all audited.
- A customer can view/print their quote and invoice on `/track` only after correct last-4 verification (read-only). Manual reminders are categorized/filterable in the billing overview and lists.
- Billing appears on the admin customer detail page, the customer list, the service-request detail page, the dashboard, and a dedicated Finance → Billing module.
- Emails are sent best-effort for every customer-facing step, default on, with failures never breaking the operation.
- Issued documents are immutable, sequential, and correctly show seller/customer TRN, VAT 5%, and AED totals.
- EN/AR + RTL are complete; `npm run typecheck` (only the known nav error) and `npm run build` pass; probes and the browser suite pass on both memory and MySQL.

---

## 18. Open questions for the owner (confirm before build)

> **Resolved 2026-12-10 (owner decisions):** Q2 per-line VAT 0/5% selectable ✓ · Q3 validity/terms from Settings (defaults 14d/7d) ✓ · Q4 staff-only acceptance ✓ · Q5 bilingual invoices ✓ · Q6 customer email required ✓ · Q7 manual reminders only, with attention filtering ✓ · Q9 notification inboxes configurable in Settings → Notifications ✓ · Q10 all issued invoices visible on `/track` after verification ✓. Still open: Q1 exact TRN/bank values (enter in Settings → Billing), Q8 refund workflow (v1 shows “Refund due” balances only).

1. **Fortiva TRN, legal address (EN/AR), and bank details** for invoices — exact values?
2. **VAT:** always 5%, or should selected lines be 0% (zero-rated/exempt)? Accountant confirmation?
3. **Quote validity / payment terms:** keep 14 days / 7 days, or different defaults?
4. **Customer acceptance on `/track`:** approved, or staff-only acceptance?
5. **Invoice language:** English, Arabic, or bilingual? (Plan supports EN or AR per document.)
6. **Customer email:** is email required for invoicing, or is print/WhatsApp acceptable?
7. **Reminders:** manual only in v1, or do you want a cPanel cron for automatic overdue reminders?
8. **Credit notes/refunds:** is a single-line credit note enough for now, and how should actual refunds be handled?
9. **Staff notifications:** which inbox should receive quote responses and payments? (`ADMIN_EMAIL_BILLING`)
10. **Invoice visibility on `/track`:** all issued invoices after verification, or only those explicitly sent?
