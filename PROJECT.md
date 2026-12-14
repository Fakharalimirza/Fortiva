# Fortiva Website — Project Record

> Living document. Updated: 2026-10-10. Covers the public website, its visual
> system, and the internal admin/management system — what exists, what was
> done and when, and what comes next. ERPNext was fully removed 2026-12-14.

---

## 1. Project snapshot

| | |
|---|---|
| **Product** | Lead-gen + service-request website for Fortiva Conveniencer Documents Clearing Services EST. (Trade License No. 1653193, Dubai), EN/AR — 6 licensed activities: documents clearing, copying, maps/drawings, translation/editing, typing/photocopying, attestation follow-up |
| **Public site** | Next.js 15.3.8 (App Router, `src/app/[locale]`), React 18, TypeScript 5, Tailwind 3.4 + ShadCN, `next-intl` (en/ar, RTL), `next-themes`, `framer-motion`, `lenis`, `canvas-confetti`, `zod`/`react-hook-form`, `nodemailer` + `@react-email` |
| **Site hosting** | cPanel/Passenger (`server.js`, `.cpanel.yml`, GitHub Actions `deploy.yml` + `build-check.yml`) |
| **Local dev** | `npm run dev` → `http://localhost:9002` (`/en`, `/ar`); dummy SMTP in `.env.local` (`smtp.hostinger.com`, dummy password) |
| **Admin side** | Custom internal management system at `/en/admin` (`src/lib/internal/`, MySQL/MariaDB): CRM leads, customers, service requests, billing, reviews, settings, users & roles. No external ERP. |
| **Node** | `engines` `>=20` — cPanel + CI run Node 20, Vercel picks the latest LTS |

### Key routes (public)
- `/en`, `/ar` — home (hero, trust strip, services, why-us, testimonials, CTA)
- `/en/services`, `/en/services/[slug]` — 6 Fortiva services, redesigned detail template
- `/en/booking` — service-request form (`ServiceRequestForm` + `request-actions.tsx`: name/phone/email-optional/service/sub-service/contact-method/message, `?service=` + `?item=` preselect, returns `ISS-…` reference + track link)
- `/en/track` — public tracking portal (reference lookup, 6-stage timeline; nav + footer links, EN+AR)
- `/en/contact` — methods-first grid + form + visit/hours/map + WhatsApp band
- `/en/about`, `/en/privacy-policy`, `/en/terms-and-conditions`

### Data flow
Service-request submit → server action validates (zod) → CRM Lead (source `booking`, `src/lib/internal/service.ts` `createLead`) → best-effort SMTP emails (`src/lib/mailer.ts`) to admins + customer (failures logged, never fatal). Staff convert the lead in Admin → Leads → customer + service request at stage `Received` with an `ISS-…` reference (Phase 13).
Contact submit → internal Lead (source `website`) → best-effort admin email.
Track → reference lookup; comments/uploads unlock with the phone's last 4 digits.
Legacy home-visit booking flow (`booking-form.tsx`, `booking/actions.tsx`) is preserved untouched — not wired to the live `/booking` page.

---

## 2. Brand system (current)

- **Palette (premium, light/dark aware):** Emerald primary (`160 84% 28%` light / `160 73% 45%` dark), Lime accent (`82 85% 36%` / `82 80% 55%`), light surfaces on `215 20% 97%` (not pure white — kills glare).
- **Fonts:** Sora (EN headlines) + Inter (EN body) + Cairo (AR headlines) + Tajawal (AR body) via `next/font/google`; Tailwind `font-headline`/`font-body`.
- **Rules learned the hard way:**
  - No `backdrop-blur` inside animated/tilted wrappers (raster blur on hover).
  - No `preserve-3d` / `translateZ` on cards — TiltCard uses ±5° flat tilt.
  - Light mode needs stronger opacities than dark (particles, spotlight, glows all theme-aware).
  - Never force equal card heights with stretch — fill with real content instead.

---

## 3. Work completed

### 3.1 Dead-code cleanup
Removed: `firebase.json`, `.firebaserc`, `.firebase/`, `src/lib/firebase.ts`, layout Firebase preconnect, stubbed `admin/`, `test/`, `blog/title-generator`, `src/ai/genkit.ts`, `src/emails/test-email.tsx`, duplicate `src/messages/`, `.idx/`, `.modified`, `,env.txt` (exposed key), empty `cgi-bin/`, unused `chart.tsx`/`sidebar.tsx`, deps `recharts` + `patch-package` (+postinstall). Merged booking `terms` strings into root `messages/`. Kept: `booking-form-skeleton` (used), `tmp/restart.txt`, `.well-known`, deploy docs.

### 3.2 Alive-3D visuals (Tier 1, all mobile-first)
New primitives: `hero-particles.tsx` (adaptive count, touch drag, idle pulse, tab-hidden pause), `tilt-card.tsx`, `magnetic-button.tsx` (tap feedback on touch), `scroll-progress.tsx`, `spotlight.tsx` (tap flash), `lenis-provider.tsx` (`syncTouch`, 1.6×), `counter.tsx` TrustStrip, testimonial marquee (touch/hover pause), footer wave, booking `AnimatePresence` steps + confetti. Floating hero tools were added then **removed per feedback**. Header shrinks 80→64 on scroll with active nav dot.

### 3.3 Fonts + colors rebrand
Orbitron→Sora, +Cairo/Tajawal, teal/purple→emerald/lime, off-white light base, glow overhaul. Hardcoded spots updated (particles hue, confetti palette).

### 3.4 Light-mode washout fix (option B)
Off-white base, darker small text, theme-aware particles/spotlight/glow/shimmer, emerald-900/lime-800 icon discs, white cards with real borders + shadows.

### 3.5 Service detail redesign (`services/[slug]`)
Split premium hero (breadcrumbs, image card with icon badge, sticky booking card with included-preview + Book + WhatsApp + trust row), per-offering book rows (`ServiceOfferings` → `/booking?service=&item=`), trust/CTA band, related-services grid (`ServiceRelated`). Booking form prefills `instructions` from translated `?item` label. New i18n keys: `bookItem, includedTitle, customQuote(Desc), relatedTitle, trustNote`.

### 3.6 Contact redesign (methods-first grid)
Centered hero + response promise, 3 large method tap cards, form (subject chips, compact 44px/96→150px fields, confetti + inline sent state) beside visit/hours/map stack, WhatsApp band. Deduplicated repeated phone/email rows; fixed card-height saga by compacting form + content-filled columns. New keys: `eyebrow, responsePromise, quickCall/WhatsApp/Email, subjects*, getDirections, sent*, officeHours`.

### 3.8 Internal management system — Phase 1 + Phase 2 (2026-12-08)

- **Objective:** replace ERPNext with a custom internal dashboard + management system with protected routes.
- **Phase 1 — internal domain model + service layer (DONE):** `src/lib/internal/types.ts` (InternalCustomer, InternalServiceRequest, InternalLead, InternalTracking); `src/lib/internal/service.ts` (in-memory Maps: createCustomer, listCustomers, createServiceRequest, createLead, getTracking). Planned backing store: XAMPP MySQL (`C:\xampp\mysql`).
- **Phase 2 — protected admin auth (DONE):** `src/middleware.ts` edge gate (matcher `/admin/:path*`, `/en/admin/:path*`, `/ar/admin/:path*`; login `/en/admin/login` exempt); `src/lib/internal/auth.ts` (session cookie `fortiva_admin_session`, 8h TTL, HMAC token via `src/lib/internal/auth-token.ts` Web Crypto HMAC-SHA256, edge-safe); login via server actions (`adminSignIn`/`adminSignOut` + `useActionState`) at `/en/admin/login`; dashboard at `/en/admin` (session check → redirect `/en/admin/login`); protected API `GET /en/admin/api/customers` (401 without session). Env: `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` (added to `.env.example` + `.env.local`).
- **Phase 3 next:** admin dashboard UI pages (customers / service requests / leads / tracking) wired to internal service.
- **Phase 3 progress (2026-12-08):** created dashboard `/en/admin` (overview counts + quick links), customers `/en/admin/customers`, service-requests `/en/admin/service-requests`, leads `/en/admin/leads`, tracking `/en/admin/tracking` (lookup via server action). All session-protected via `requireAdmin()`. Runtime re-verification pending after dev-server restart (previous 500s were stale Turbopack compile).

### 3.9 Website workflow integration — Phase 4 (2026-12-08)

- Live flows switched from the ERPNext REST bridge to the internal management service:
  - Booking: `src/app/[locale]/booking/request-actions.tsx` → `src/lib/internal/service.ts` (`findCustomerByPhone` → `createCustomer` → `createWebsiteServiceRequest` → tracking reference `ISS-<year>-<seq>`, status `Open`, stage `Received`).
  - Contact: `src/app/[locale]/contact/actions.tsx` → internal `createLead` (source `website`).
  - Tracking: `src/app/[locale]/track/actions.tsx` → internal `getTracking`; result extended with customer `name`.
- ERP bridge (`src/lib/erpnext.ts`) no longer imported by any live flow — decommission planned Phase 5.

---

## 4. Known issues / quirks
- `tsc` reports one pre-existing error: `src/navigation.ts:7` (`pathnames` missing) — suppressed at build via `ignoreBuildErrors` in `next.config.ts`. Do not “fix” without testing `next-intl` routing.
- Dev machine Node v24 vs pinned 20.x → EBADENGINE warnings; harmless.
- `.env.local` is gitignored and dev-only; prod uses cPanel env vars, never this file.

---

## 5. Future work (roadmap)

### Next
1. **Production rollout** — cPanel env vars (`ADMIN_*`, `INTERNAL_DB=mysql`, `MYSQL_*`, `INTERNAL_UPLOAD_DIR`, SMTP), import `db/internal-schema.sql`, rotate dev admin credentials.
2. **Real mailbox** — create `website-form@` / `info@` at Hostinger so emails deliver.
3. **Backups** — nightly DB dump + uploads folder, stored off-box.
4. **Later** — customer portal + payment links, WhatsApp notifications.

---

## 6. Fortiva rebrand (Trade License No. 1653193)
- Business: Fortiva Conveniencer Documents Clearing Services EST. / مؤسسة فورتيفا كونفينسير لخدمات متابعة المعاملات. Sole Establishment, Dubai SME member, expiry 14/09/2027. Owner/personal details never published.
- Domain `fortivaservice.com`, email `info@fortivaservice.com`, phone/WhatsApp `+971501498991`, hours Mon–Fri 9–18 / Sat 9–14 / Sun closed, address = Dubai SME text + P.O. Box 4252, generic Dubai map (no fake pin).
- Brand constants centralized in `src/lib/site.ts` (SITE + MAIL); header/footer/contact/detail pages/emails import it. Generic `SiteWordmark` text logo component (`site-wordmark.tsx`) until final logo arrives.
- 6 services replaced in `src/lib/data.ts` + EN/AR translations (clearing, copying, maps/drawings, translation/editing, typing/photocopying, attestation follow-up). Sub-services are generic drafts — confirm before launch.
- New `ServiceRequestForm` + `request-actions.tsx` + 2 Fortiva email templates on `/booking` (name/phone/email-optional/service/sub-service/contact-method/message, `?service=&item=` preselect, confetti + redirect).
- **Preserved untouched for the cleaning business:** `booking-form.tsx`, `booking/actions.tsx`, `admin-booking-notice.tsx`, `customer-confirmation.tsx` (old slugs/property flow). Do not delete.
- Copy rewritten: metadata/OG/keywords, Home (hero/testimonials→clearly-marked placeholders with initial monograms/CTA/why-us), About (license facts), Contact, Footer, Terms (company refs; UAE law kept), `Header.bookNow` → Request Service. Old testimonial photos + maintenance images superseded by `service-placeholder.svg` (interim).
- Old service URLs (`/painting`…) now 404 by design; new slugs prerendered EN+AR (build verified).
- Still needed from owner: final logo files, real service/hero photos, Instagram handle (link removed), real client testimonials, `info@` mailbox + DNS, sub-service review.

## 7. File map (where things live)
- Brand: `src/app/globals.css`, `tailwind.config.ts`, `src/app/[locale]/layout.tsx`, `src/lib/site.ts` (SITE + MAIL constants), `src/components/site-wordmark.tsx`
- Motion: `src/components/{hero-particles,tilt-card,magnetic-button,scroll-progress,spotlight,lenis-provider,counter}.tsx`, `src/hooks/use-touch-device.ts`
- Services: `src/lib/data.ts`, `src/app/[locale]/services/**`, `src/components/service-{offerings,related}.tsx`
- Forms (live): `src/components/service-request-form.tsx`, `src/app/[locale]/booking/{page.tsx,request-actions.tsx}`, `src/app/[locale]/contact/{page.tsx,actions.tsx}`, `src/app/[locale]/track/page.tsx`
- Forms (legacy, preserved untouched): `src/components/booking-form.tsx`, `src/app/[locale]/booking/actions.tsx`
- Mail: `src/lib/mailer.ts`, `src/emails/{admin-service-request,customer-request-confirmation,admin-contact-notice}.tsx`, legacy `admin-booking-notice.tsx` + `customer-confirmation.tsx`, `.env.example` (+ local `.env.local`, gitignored)
- Internal system: `src/lib/internal/*` (service, billing, users/RBAC, repository), schema `db/internal-schema.sql` + `db/migrations/*`, admin UI `src/app/[locale]/admin/**` + `src/components/admin/*`
- Deploy: `server.js`, `.cpanel.yml`, `.htaccess`, `.github/workflows/{deploy,build-check}.yml`, `DEPLOY_CPANEL.md`

## 8. Operational notes
- **SMTP:** `mail.fortivaservice.com` does not exist (ENOTFOUND) — mail is hosted at Hostinger (`mx1/mx2.hostinger.com`), SMTP = `smtp.hostinger.com:465` SSL. Until a real mailbox exists, submissions still succeed: data is saved first, all emails are best-effort (logged, never fatal).
- **Next 15 async params:** all routes migrated — console clean.
- **Favicon:** old `favicon.ico` was a misnamed PNG; replaced with `src/app/icon.svg` + explicit metadata icons.
