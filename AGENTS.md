# Fortiva Website — Agent Rules

Next.js 15.3.8 App Router (`src/app/[locale]`), React 18, TS 5, Tailwind 3.4 + ShadCN, `next-intl` en/ar RTL, ERPNext v16 bridge, cPanel/Passenger deploy.

## Commands (run in project root)
- Dev: `npm run dev` → `http://localhost:9002` (`/en`, `/ar`)
- Verify (run before saying done): `npm run typecheck`, `npm run lint`, `npm run build`
- ERPNext local: `http://localhost:8080` (Docker `C:\erpnext`, `pwd.yml`, project `erpnext`)

## Architecture
- Live forms (colocated): `src/app/[locale]/booking/{page.tsx,request-actions.tsx}` + `src/components/service-request-form.tsx`; `src/app/[locale]/contact/{page.tsx,actions.tsx}`; `src/app/[locale]/track/page.tsx`
- Legacy preserved, DO NOT touch/delete: `src/components/booking-form.tsx`, `src/app/[locale]/booking/actions.tsx`, `src/emails/{admin-booking-notice,customer-confirmation}.tsx`
- Bridge: `src/lib/erpnext.ts` (null-safe when `ERPNEXT_*` missing). Booking = upsert Customer by phone → create Issue at `Received` → `ISS-…`. Contact = create Lead + Comment.
- Mail: `src/lib/mailer.ts` + `src/emails/{admin-service-request,customer-request-confirmation,admin-contact-notice}.tsx`. All email sends are best-effort (try/catch, logged, never fatal).
- Brand truth: `src/lib/site.ts` (SITE + MAIL). Never hardcode phone/email/domain/address elsewhere.
- Services truth: `src/lib/data.ts` (6 slugs) + `messages/en.json` + `messages/ar.json` (EN+AR keys together, always).

## Conventions
- One zod schema per server action, export inferred type.
- ERP bridge runs FIRST, email second. Missing env → skip bridge silently, emails still work.
- Every user-visible string via `next-intl`; test `/en` + `/ar` + RTL.
- No `backdrop-blur` inside animated/tilted wrappers; TiltCard ±5° flat only; theme-aware particles/glows.
- No new `src/ai/*`, no Firebase, no `recharts`/`patch-package` (removed, keep it that way).

## Gotchas (see docs/decisions.md)
- SMTP host is `smtp.hostinger.com:465` SSL. `mail.fortivaservice.com` does NOT exist (ENOTFOUND) — never use it.
- `src/navigation.ts` has no `pathnames` — `tsc` error is pre-existing, suppressed via `ignoreBuildErrors`. Do not "fix" without testing routing.
- REST Sales Invoices need explicit `company` + `taxes[]`; customer VAT invoices are manual from Issues.
- `.env.local` is gitignored dev-only (holds real local ERP key). Prod secrets live in cPanel env vars only.
- cPanel: app root `/home/<user>/fortivaservice` must match Git VC path + `.cpanel.yml`; startup file `server.js`; restart via `tmp/restart.txt`.

## Docs to load on need
- Full record: `PROJECT.md` · Deploy: `DEPLOY_CPANEL.md` · Setup: `README.md` + `.env.example`
- Decisions: `docs/decisions.md` · Design: `docs/blueprint.md`
