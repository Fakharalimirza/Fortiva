# Fortiva Context Map

## Purpose
Fortiva is a localized (English/Arabic) website for Fortiva Conveniencer Documents Clearing Services.

## Stack
- Next.js 15.3.8 App Router (`src/app/[locale]`)
- React 18
- TypeScript 5
- Tailwind CSS + ShadCN UI
- next-intl for English/Arabic
- Custom internal admin dashboard/management system (Phases 1–9 complete; replacing ERPNext)
- DB: XAMPP MySQL (`C:\xampp\mysql`) backing for internal store via `src/lib/internal/repository.ts` (MySQL when `INTERNAL_DB=mysql`; in-memory Maps default)
- ERPNext v16 bridge — DECOMMISSIONED Phase 5 (file removed; live flows use internal service)

## Commands
- `npm run dev` → http://localhost:9002
- `npm run typecheck`
- `npm run lint`
- `npm run build`
- `npm run start`

## Architecture
- App routes: `src/app/[locale]/...`
- Public site: `src/app/[locale]/(home, services, booking, contact, track, about, legal…)`
- Internal admin area: `src/app/[locale]/admin/...`
  - Login: `/en/admin/login` (`src/app/[locale]/admin/login/`) — server actions + `useActionState`
  - Dashboard: `/en/admin` (`src/app/[locale]/admin/page.tsx`) — session-checked
  - Customers: `/en/admin/customers` — session-checked
  - Service Requests: `/en/admin/service-requests` (list with comments count) and `/en/admin/service-requests/[id]` (lifecycle, note, comments, activity log) — session-checked
  - Leads: `/en/admin/leads` — session-checked
  - Tracking: `/en/admin/tracking` (lookup) — session-checked
  - API: `/en/admin/api/customers` — session-checked
  - Customer documents: metadata in `internal_customer_documents`, bytes in `INTERNAL_UPLOAD_DIR` (default `.data/uploads`, git-ignored); download at `/en/admin/api/customers/[id]/documents/[documentId]` (session-checked, 401/404)
  - Request files: metadata in `internal_service_request_files`, bytes under the same private folder; download at `/en/admin/api/service-requests/[id]/files/[fileId]` (session-checked, 401/404)
- Middleware: `src/middleware.ts` — edge gate for `/admin/:path*`, `/en/admin/:path*`, `/ar/admin/:path*` (login exempt); tokenless `/admin/api/*` → JSON **401** (page routes still 307 → `login?next=`); also redirects unprefixed public paths → `/en/...` (`PUBLIC_REDIRECTS` + `PUBLIC_PREFIXES`, e.g. `/` → `/en`, `/services/x` → `/en/services/x`).
- Internal auth: `src/lib/internal/auth.ts` (session cookie `fortiva_admin_session`, 8h TTL, HMAC token via `auth-token.ts`, Web Crypto HMAC-SHA256), `requireAdmin()`
- Admin env: `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`
- Internal service: `src/lib/internal/{types,auth-token,auth,repository,service}.ts` (facade; in-memory Maps or MySQL via `repository.ts` + `db/internal-schema.sql`); Phase 9 rules/access/email live in `service-request-rules.ts`, `track-access.ts`, `service-request-notify.ts` (template `src/emails/service-request-update.tsx`)
- ERP bridge: `src/lib/erpnext.ts` — DECOMMISSIONED Phase 5 (file removed); live flows use the internal service.
- Email: `src/lib/mailer.ts`, `src/emails/*`
- Admin design: `src/components/admin/*` (shell, avatar, search, pagination, tables); design guidelines: `AI/admin-portal-design.md`; public header/footer hide on admin via `isAdminPath` (`src/lib/admin-routes.ts`).
- i18n: `src/i18n.ts`, `messages/en.json`, `messages/ar.json`

## Current Objective
- Replace ERPNext integration with an internal dashboard and management system with protected routes.
- Build phase-by-phase.
- Phases 1–5: DONE (domain model, protected auth, admin UI, website workflow integration, ERPNext decommission).
- Phase 6: verification done (typecheck/build/route/API/browser checks); rollout in progress (prod env vars via cPanel pending).
- Phase 7: admin portal design polish — DONE (custom shell/tables/login + full en/ar i18n, verified in browser).
- Phase 8: customer management & lifecycle — DONE (add/edit, advisory duplicates, `CUS-YYYY-NNNNNN`, state machine, merge, lead conversion, audit log, multi-file documents).
- Phase 9: service request lifecycle — DONE (audited status/stage lifecycle with mandatory close reasons, internal note + internal/customer comment thread, one pending customer action (reply/upload), comments count, `/track` last-4 verification, immutable replies, allow-listed private uploads, generic update email).

## Phase Status
- Phase 1: internal domain model + service layer — completed.
- Phase 2: protected admin auth (`/en/admin` + login + session + customers API) — completed.
- Phase 3: admin dashboard UI — completed (pages verified at runtime; stale-compile 500s resolved after restart).
- Phase 4: website workflow integration — completed (booking/contact/tracking now use internal service; ERP bridge no longer imported by live flows).
- Phase 5: ERPNext decommission — completed (bridge file removed, env vars removed, live flows use internal service).
- Phase 6: verification and rollout — verification complete (typecheck clean except pre-existing nav error; `next build` passed; runtime smoke tests passed; **full browser suite passed** — playwright-core + installed Edge, ~75 checks covering auth, tables, search/filters/pagination, tracking, mobile drawer, avatar/sign-out, `?next=` round trip, AR/RTL, zero console errors/5xx); rollout in progress (internal store wired to XAMPP MySQL — `src/lib/internal/repository.ts` with MySQL impl + `db/internal-schema.sql`, verified via insert→API read; prod env vars pending cPanel).
- Phase 7: admin portal design polish — completed (custom shell/tables/login; public header/footer hidden on admin via `isAdminPath`; verified in browser incl. AR/RTL sidebar geometry; design guidelines in `AI/admin-portal-design.md`).
- Phase 8: customer management & lifecycle — completed (8.1–8.5). Manual add with advisory-only duplicate warnings (phone mandatory, email optional; neither unique), immutable `CUS-YYYY-NNNNNN` from atomic counters, active⇄inactive→archived→restore state machine (archive guards on requests that are not Closed/Cancelled, optimistic lock via `version`, soft delete), detail page + edit, lead conversion, merge (re-points requests and documents), audit timeline, and multi-file customer documents (10 files / 10 MB each / 25 MB total; allow-listed extensions + magic-byte check; protected download route; soft delete). Verified by service probes (mysql + memory), full browser smoke, i18n parity and `npm run build`.
- Phase 9: service request lifecycle — completed. Admin detail page at `/en/admin/service-requests/[id]`: status machine (`Open/On Hold/Closed/Cancelled`, mandatory close/cancel reason, `Closed`/`Cancelled` reopen only to `Open`), stage rail editable while Open (backward moves confirmed and audited), editable internal note, append-only comment thread (internal vs customer-visible, soft delete), total comments count in the list, activity log. One pending customer action per request (`reply` or `upload`); closing/cancelling auto-cancels it and finished requests cannot request a new action. `/track` keeps the reference-only timeline and unlocks comments/actions with the phone's last 4 digits (in-memory 10 attempts / 10 min). Customer replies are immutable; uploads accept PDF/JPG/JPEG/PNG/WEBP/HEIC (10 files / 5 MB each / 25 MB total) and are stored privately under `INTERNAL_UPLOAD_DIR`, served only by the protected admin route. Generic best-effort update email. Verified by `phase9-probe.mjs` (mysql + memory), `phase9-ui-test.mjs` (EN + AR, 401 anonymous download, byte-identical file), i18n parity, typecheck/build; migration applied to live MySQL.

## Key Flows
- Admin: `/en/admin/login` → HMAC session → protected `/en/admin` (full verification server-side; middleware is edge gate).
- Booking → internal Customer + Service Request → tracking reference `ISS-…` (Phase 4 done; internal service `src/lib/internal/service.ts`).
- Contact → internal Lead (Phase 4 done; source `website`).
- Track → internal lookup by reference (Phase 4 done; regex `ISS-…`); comments/actions unlock with the phone's last 4 digits (Phase 9, in-memory 10 attempts / 10 min).
- Legacy ERPNext bridge: `src/lib/erpnext.ts` — removed in Phase 5 (live flows use the internal service).

## Conventions / Gotchas
- One zod schema per server action, export inferred type.
- (Legacy) ERP bridge before email — bridge removed Phase 5; email sends remain best-effort.
- Brand constants only from `src/lib/site.ts`.
- Legacy forms preserved, do not touch unless explicitly approved.
- SMTP host: `smtp.hostinger.com:465`.
- Database: XAMPP MySQL backing via `src/lib/internal/repository.ts` (MySQL impl when `INTERNAL_DB=mysql`; schema `db/internal-schema.sql`).
- i18n: next-intl `src/i18n.ts` loads messages via **static JSON imports** (`../messages/en.json`, `../messages/ar.json`) — Turbopack dynamic import `` `../messages/${locale}.json` `` caused MODULE_NOT_FOUND errors → replaced with static imports (fixed Dec 2026).
- i18n request config uses the modern `await requestLocale` API (cache-first: `unstable_setRequestLocale` → then middleware header; no header is set by our custom middleware). **Every server page that calls `getTranslations`/`getMessages` must call `unstable_setRequestLocale(locale)` first** — otherwise it races the root layout's call and next-intl logs "Unable to find locale because the middleware didn't run" + `notFound()` (the 4 admin panel pages were missing it — fixed Dec 2026; client components are unaffected, they read from `NextIntlClientProvider`).
- Admin session token: HMAC-SHA256 over base64url payload; `{sub, exp}`; 8h TTL; httpOnly cookie `fortiva_admin_session`.
- React 19 form actions reset the form after every submission → uncontrolled inputs are wiped; the emptied `required` email then silently blocks the next submit (constraint validation). The admin login fields are therefore **controlled** (`useState`) — a failed sign-in keeps its values and retry works.
- Tailwind variant order: `rtl:` out-sorts `lg:` in the generated CSS. The admin sidebar's desktop reset must be `lg:!translate-x-0`, otherwise the RTL sidebar stays translated off-screen at ≥lg (caught by geometry assertions, not `isVisible()`).
- Pre-existing i18n gap (reported, not fixed): `messages/ar.json` lacks `BookingPage.form.terms` / `termsLink` (EN has them).
- Browser verification scripts (playwright-core + installed Edge via `channel: 'msedge'`, no browser download) live in the temp `opencode/uitest/` dir — not part of the repo.
- Dev: after killing/restarting, clear `.next` if the `@vercel/turbopack-next/internal/font/google/font` error appears (stale Turbopack cache).
- Customer documents: never trust the browser's file name/MIME — files are stored under a server-generated UUID in `INTERNAL_UPLOAD_DIR` (default `.data/uploads`, git-ignored; keep prod outside the Git checkout); stored MIME comes from the extension and the first bytes are checked against it. The upload server action needs `bodySizeLimit: '30mb'` in `next.config.ts` (25 MB total + form overhead) — a config change applies only after the dev server restarts.

## Related Docs
- `README.md`
- `PROJECT.md`
- `docs/decisions.md`
- `docs/blueprint.md`
- `AI/AGENTS.md`, `AI/context.md`, `AI/plan.md`, `AI/docs.md`
