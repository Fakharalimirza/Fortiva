# Decisions (append-only — newest at bottom)

Purpose: stop re-debugging solved problems. Every entry: date, decision, why.

- 2026-10-01 — Rebrand to Fortiva Conveniencer Documents Clearing Services EST. (license 1653193). Constants centralized in `src/lib/site.ts`; generic `SiteWordmark` until final logo. Old maintenance slugs 404 by design.
- 2026-10-06 — ERPNext v16.37.0 via `frappe_docker` `pwd.yml` (project `erpnext`), site `frontend` @ `http://localhost:8080`. Group `Fortiva Group` → child `Fortiva Documents Clearing Services EST.` Demo txns purged.
- 2026-10-06 — Data flow = ERP-first, email best-effort. `submitServiceRequest` → Customer upsert + Issue (`Received`) → `ISS-…`; `submitContactForm` → Lead + Comment. Email failures logged, never fatal.
- 2026-10-06 — SMTP: `mail.fortivaservice.com` ENOTFOUND; mail stays on Hostinger `mx1/mx2.hostinger.com`, SMTP = `smtp.hostinger.com:465` SSL. No real mailbox yet — submissions succeed regardless.
- 2026-10-06 — Tracking portal `/[locale]/track`: reference lookup returns service/stage/date only; 6-stage timeline. Success card shows copyable ref + link (no auto-redirect).
- 2026-10-06 — Favicon: old `favicon.ico` was misnamed PNG; replaced with `src/app/icon.svg` + `src/app/favicon.ico/route.ts`.
- 2026-10-06 — Next-15 async params migration done for all routes; console clean.
- 2026-10-10 — Docs audit: `PROJECT.md` snapshot/routes/data-flow/roadmap/file-map refreshed; `README.md` ERP env marked optional; `.env.example` dropped deleted `src/ai/genkit.ts` ref; `.env.local` SMTP host fixed to `smtp.hostinger.com`.

- 2026-12-08 — Decision: replace ERPNext with a custom internal dashboard + management system (protected routes). Phase 1 internal domain model + service layer in `src/lib/internal` (in-memory now, XAMPP MySQL later); Phase 2 protected admin auth via HMAC session cookie at `/en/admin` (login `/en/admin/login`, Web Crypto HMAC-SHA256 token, `ADMIN_EMAIL`/`ADMIN_PASSWORD`/`ADMIN_SESSION_SECRET`). ERPNext decommission moved to Phase 5 of the new plan.

- 2026-12-08 — Phase 4: live website workflows (booking/contact/tracking) switched from the ERPNext REST bridge to the internal service in `src/lib/internal/service.ts`. Internal tracking result extended with customer `name` for the public tracking UI. ERPNext bridge decommission is next (Phase 5).

- 2026-12-10 — Phase 8: customer lifecycle + documents. Manual customers get immutable `CUS-YYYY-NNNNNN` numbers from counters; duplicates are advisory only (phone mandatory, email optional). Status machine `active ⇄ inactive → archived → active`; archiving is blocked only by requests not in `Closed`/`Cancelled` (unknown legacy statuses count as open). Optimistic locking via `version`; merge re-points requests/documents and keeps a permanent `mergedIntoId`. Documents: 10 files / 10 MB each / 25 MB total; allow-listed extensions + magic-byte check; bytes under `INTERNAL_UPLOAD_DIR`, session-protected download, soft delete.

- 2026-12-10 — Phase 9: service-request lifecycle. Statuses `Open/On Hold/Closed/Cancelled`; close/cancel require a reason; `Closed`/`Cancelled` reopen only to `Open`; stages move only while `Open` (backward moves allowed with confirmation) and `Delivered` does not auto-close. One pending customer action per request (reply/upload); closing/cancelling cancels it and finished requests cannot request a new one. `/track` keeps reference-only lookup but comments/actions require the phone's last 4 digits (in-memory 10 attempts / 10 min, resets on restart). Customer uploads are PDF/JPG/JPEG/PNG/WEBP/HEIC, 10 files / 5 MB each / 25 MB total, private storage + protected staff download. Public payload never includes internal comments/notes, storage names or staff emails. Generic update email is best-effort; EN/AR + RTL throughout; every mutation audited.
