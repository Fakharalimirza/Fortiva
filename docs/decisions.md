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
