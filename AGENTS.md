# Fortiva Website — Agent Rules

Next.js 15.3.8 App Router (`src/app/[locale]`), React 18, TS 5, Tailwind 3.4 + ShadCN, `next-intl` en/ar RTL, custom internal management system (MySQL/MariaDB), cPanel/Passenger deploy. No ERPNext or any external ERP — do not reintroduce one.

## Commands (run in project root)
- Dev: `npm run dev` → `http://localhost:9002` (`/en`, `/ar`); admin at `/en/admin` (login `/en/admin/login`)
- Verify (run before saying done): `npm run typecheck`, `npm run lint` (`.eslintrc.json`; must stay at 0 errors — `any` warnings on DB rows are tolerated), `npm run build` (~7 min).
- Local DB: XAMPP MySQL/MariaDB, database `fortiva`, schema `db/internal-schema.sql` (+ `db/migrations/*`); `INTERNAL_DB=mysql` (or `memory` for a throwaway store)

## Architecture
- Live forms (colocated): `src/app/[locale]/booking/{page.tsx,request-actions.tsx}` + `src/components/service-request-form.tsx`; `src/app/[locale]/contact/{page.tsx,actions.tsx}`; `src/app/[locale]/track/{page.tsx,actions.tsx}`
- Legacy preserved, DO NOT touch/delete: `src/components/booking-form.tsx`, `src/app/[locale]/booking/actions.tsx`, `src/emails/{admin-booking-notice,customer-confirmation}.tsx`
- Internal system: `src/lib/internal/` — `service.ts` (customers/requests/leads/tracking), `billing-service.ts`, `user-service.ts` + `users.ts` (roles/permissions), `repository.ts` (MySQL or in-memory). Booking AND contact both create a CRM Lead (source `booking` / `website`); staff convert a lead in Admin → Leads, which creates the customer and (for booking leads) the service request with its `ISS-…` reference.
- Auth: `src/middleware.ts` (edge gate, unverified) + `src/lib/internal/auth.ts` (`requirePermission`, authoritative HMAC + DB check). Every admin page/action must call a permission guard.
- Admin UI: `src/app/[locale]/admin/(panel)/**`, components `src/components/admin/*`.
- Mail: `src/lib/mailer.ts` + `src/emails/*`. All email sends are best-effort (try/catch, logged, never fatal).
- Brand truth: `src/lib/site.ts` (SITE + MAIL) and Settings in DB. Never hardcode phone/email/domain/address elsewhere.
- Services truth: `src/lib/data.ts` (6 slugs) + `messages/en.json` + `messages/ar.json` (EN+AR keys together, always).

## Conventions
- One zod schema per server action, export inferred type.
- Save to the database FIRST, email second. Email failure never fails a submission.
- Every user-visible string via `next-intl`; test `/en` + `/ar` + RTL.
- No `backdrop-blur` inside animated/tilted wrappers; TiltCard ±5° flat only; theme-aware particles/glows.
- No new `src/ai/*`, no Firebase, no `recharts`/`patch-package` (removed, keep it that way).

## Gotchas (see docs/decisions.md)
- SMTP host is `smtp.hostinger.com:465` SSL. `mail.fortivaservice.com` does NOT exist (ENOTFOUND) — never use it.
- `src/navigation.ts` has no `pathnames` — `tsc` error is pre-existing, suppressed via `ignoreBuildErrors`. Do not "fix" without testing routing.
- Server pages using `getTranslations` must call `unstable_setRequestLocale(locale)` first.
- `.env.local` is gitignored dev-only. Prod secrets live in cPanel env vars only. Prod MUST set `INTERNAL_DB=mysql` or data is lost on restart.
- cPanel: app root `/home/<user>/fortivaservice` must match Git VC path + `.cpanel.yml`; startup file `server.js`; restart via `tmp/restart.txt`.

## Docs to load on need
- Full record: `PROJECT.md` · Context map: `AI/context.md` · Deploy: `DEPLOY_CPANEL.md` · Setup: `README.md` + `.env.example`
- Decisions: `docs/decisions.md` · Design: `docs/blueprint.md`, `AI/admin-portal-design.md`
