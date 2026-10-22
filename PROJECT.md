# Fortiva Website — Project Record

> Living document. Updated: 2026-10-10. Covers the public website, its visual
> system, and the ERPNext admin side — what exists, what was done and when,
> and what comes next.

---

## 1. Project snapshot

| | |
|---|---|
| **Product** | Lead-gen + service-request website for Fortiva Conveniencer Documents Clearing Services EST. (Trade License No. 1653193, Dubai), EN/AR — 6 licensed activities: documents clearing, copying, maps/drawings, translation/editing, typing/photocopying, attestation follow-up |
| **Public site** | Next.js 15.3.8 (App Router, `src/app/[locale]`), React 18, TypeScript 5, Tailwind 3.4 + ShadCN, `next-intl` (en/ar, RTL), `next-themes`, `framer-motion`, `lenis`, `canvas-confetti`, `zod`/`react-hook-form`, `nodemailer` + `@react-email` |
| **Site hosting** | cPanel/Passenger (`server.js`, `.cpanel.yml`, GitHub Actions `deploy.yml` + `build-check.yml`) |
| **Local dev** | `npm run dev` → `http://localhost:9002` (`/en`, `/ar`); dummy SMTP in `.env.local` (`smtp.hostinger.com`, dummy password) |
| **Admin side** | ERPNext v16.37.0 via official `frappe_docker`, local at `http://localhost:8080` (see §5) |
| **Node** | 20.x pinned (`engines`), dev machine runs v24 (EBADENGINE warnings are harmless) |

### Key routes (public)
- `/en`, `/ar` — home (hero, trust strip, services, why-us, testimonials, CTA)
- `/en/services`, `/en/services/[slug]` — 6 Fortiva services, redesigned detail template
- `/en/booking` — service-request form (`ServiceRequestForm` + `request-actions.tsx`: name/phone/email-optional/service/sub-service/contact-method/message, `?service=` + `?item=` preselect, returns `ISS-…` reference + track link)
- `/en/track` — public tracking portal (reference lookup, 6-stage timeline; nav + footer links, EN+AR)
- `/en/contact` — methods-first grid + form + visit/hours/map + WhatsApp band
- `/en/about`, `/en/privacy-policy`, `/en/terms-and-conditions`

### Data flow (no public DB)
Service-request submit → server action validates (zod) → ERPNext bridge FIRST (`src/lib/erpnext.ts`: upsert Customer by phone → create Issue at `Received` → returns `ISS-…` reference) → best-effort SMTP emails (`src/lib/mailer.ts`) to admins + customer confirmation (failures logged, never fatal).
Contact submit → creates ERPNext Lead (+ message as Comment) → best-effort admin email. Without `ERPNEXT_*` env the site still works (bridge skipped, emails only).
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

### 3.7 ERPNext admin (local, Docker)
- Enabled WSL2 + installed Docker Desktop 4.93.0 (engine 29.8.1) on the Windows dev machine.
- `C:\erpnext` = official `frappe_docker` (**v16.37.0** chosen over v15 — current stable; compose files match it). Used all-in-one `pwd.yml` after root `compose.yaml` proved to need external DB/Redis.
- Site `frontend` @ `http://localhost:8080`. Global default company → Fortiva Documents Clearing Services EST. (renamed from wizard placeholder; demo company purged along with all demo/test transactions).
- UAE VAT 5% template verified; Items `DOC-CLEAR, DOC-COPY, MAP-COPY, TRANSLATE, TYPING, ATTEST`; users below (Support Team role required for Issue access — Sales/Projects alone get "No permission for Issue").
- **E2E proven (pre-rebrand):** Customer → Issue → invoice (500+25 VAT=525) → payment → Paid. (Lessons: REST invoices need explicit tax rows + explicit `company`; REST-created docs need ledger-entry cleanup before delete: GL + Payment Ledger + Stock Ledger entries.)
- Wizard module picks: **Accounting + Project Management** (Stock later, never Manufacturing).

#### Local credentials (DEV ONLY — rotate before any shared/prod use)
| System | User | Password | Notes |
|---|---|---|---|
| ERPNext admin | `Administrator` | `admin` | change after login; setup only, not daily ops |
| Dispatcher | `dispatcher@fortivaservice.com` | `Dispatch@2026` | Sales + Projects + Support Team, locked to Fortiva co |
| Technician | `tech@fortivaservice.com` | `Tech@2026` | Projects + Support Team, locked to Fortiva co |
| Website bridge | `website@fortivaservice.com` | (API key in `.env.local`) | Sales User + Support Team |
| MariaDB root | `root` | (see `C:\erpnext\.env` `DB_PASSWORD`) | local dev only |

#### ERPNext chtailwind-clisheet
```powershell
$env:Path += ";C:\Program Files\Docker\Docker\resources\bin"
cd C:\erpnext
docker compose --project-name erpnext -f pwd.yml stop    # stop
docker compose --project-name erpnext -f pwd.yml start   # start
docker compose --project-name erpnext -f pwd.yml down -v # ⚠️ DESTROYS all ERPNext data
```

---

## 4. Known issues / quirks
- `tsc` reports one pre-existing error: `src/navigation.ts:7` (`pathnames` missing) — suppressed at build via `ignoreBuildErrors` in `next.config.ts`. Do not “fix” without testing `next-intl` routing.
- Dev machine Node v24 vs pinned 20.x → EBADENGINE warnings; harmless.
- REST-created Sales Invoices must include explicit `company` + `taxes[]` rows (template alone computes 0 via API). Manual for now — customer VAT invoices are created from Issues by hand.
- `.env.local` holds a real local ERPNext API key/secret (gitignored, dev-only). Rotate before any shared/prod use; prod uses cPanel env vars, never this file.

---

## 5. Future work (roadmap)

### Done (was roadmap, shipped 2026-10-06 — see §8)
- ~~Booking → ERPNext bridge~~ — `submitServiceRequest` creates Customer + Issue (+prefilled sub-service), `submitContactForm` creates Lead; ERP-first, email best-effort.
- ~~Fortiva rebrand~~ — see §6 (name/domain/contact/services/emails/SEO, `src/lib/site.ts`).

### Next (highest value)
1. **Company polish + real staff** — replace placeholder users/records with real team + emails; set proper roles (Dispatcher/Accountant/Owner); set per-user default company in UI (Session Defaults); rename test-named items if desired.
2. **VPS ERPNext URL for prod bridge** — point prod `ERPNEXT_URL/KEY/SECRET` at hosted ERPNext; verify tracking + lead creation from prod.

### Later
3. **VPS (mail + ERPNext)** — one box: Mailcow/Mailu (ports 25/587, PTR/reverse-DNS for deliverability) + ERPNext single-server (Traefik, MariaDB-shared compose). Spec before buying.
4. **Customer portal + payment links**, WhatsApp notifications (provider per-message cost).
5. **Stock module** enablement if spare-parts tracking is wanted.
6. **Slim custom `/admin` in Next.js** only if ERPNext proves clumsy for a specific dispatcher workflow — not before.
7. **Backups** — ERPNext volumes (`db-data`, `sites`) + bench backup schedule before VPS move.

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
- ERP bridge: `src/lib/erpnext.ts` (`isErpConfigured`, Customer upsert, Issue/Lead create, `getIssueTracking`)
- Deploy: `server.js`, `.cpanel.yml`, `.htaccess`, `.github/workflows/{deploy,build-check}.yml`, `DEPLOY_CPANEL.md`
- Admin: `C:\erpnext` (frappe_docker, `pwd.yml` project `erpnext`), `.env` (DB password)

## 8. Group ERP + website bridge + customer tracking (2026-10-06)
- **Group:** `Fortiva Group` (is_group) → child `Fortiva Documents Clearing Services EST.` (renamed from `abc`, abbr kept `A`). Demo `abc (Demo)` + all demo/test transactions purged (invoices, payments, orders, customers, items, ledgers); demo SKU items disabled, not deleted (linked Repost Valuation docs).
- **Access model:** dispatcher/tech locked to Fortiva co via User Permissions; shared accountant = Accounts Manager unrestricted; admins = System Manager. Per-user default company to be set in UI (Session Defaults).
- **Items:** `DOC-CLEAR, DOC-COPY, MAP-COPY, TRANSLATE, TYPING, ATTEST` (Services group, income account wired).
- **Workflow:** `transaction_stage` custom field on Issue + 6 Workflow States + active `Document Clearing` workflow (Received → In Preparation → Submitted to Authority → Attestation in Progress → Ready for Collection → Delivered; Sales/Projects User transitions, tested as dispatcher).
- **Integration user:** `website@fortivaservice.com` (Sales User + Support Team — Support Team role is required for Issue access); API key/secret in `.env.local` (`ERPNEXT_URL/KEY/SECRET/COMPANY`).
- **Bridge:** `src/lib/erpnext.ts` (token auth, null-safe when env missing) — `submitServiceRequest` upserts Customer by phone → creates Issue at `Received` → returns `ISS-…` reference. E2E proven incl. all 6 stage transitions.
- **Tracking portal:** `/[locale]/track` (nav + footer links, EN+AR) — reference lookup returns service/stage/date only; 6-stage timeline UI. Form success card shows copyable reference + track link (no more auto-redirect).
- **Pending:** real staff accounts (structure ready), per-user default company in UI, company rename of test-named items if desired, VPS ERPNext URL for prod bridge, customer VAT invoices from Issues (manual for now).
- **SMTP status:** `mail.fortivaservice.com` does not exist (ENOTFOUND) — DNS shows mail hosted at Hostinger (`mx1/mx2.hostinger.com`). `.env.example` points at `smtp.hostinger.com` pending a real mailbox; `.env.local` fixed 2026-10-10 to the same host (dummy password). Until a real mailbox exists: submissions **succeed regardless** — ERP bridge runs first, all emails are best-effort (logged, never fatal). Proven live with broken SMTP: `{"success":true,"reference":"ISS-2026-00001"}`.
- **Next 15 async params:** all routes migrated (`layout`, `about`, `booking`, `track`, `services/[slug]`, `privacy-policy`) — console clean.
- **Favicon:** old `favicon.ico` was a misnamed PNG (crashed icon pipeline); replaced with `src/app/icon.svg` + explicit metadata icons + `src/app/favicon.ico/route.ts` handler (bare `/favicon.ico` fell through to `[locale]` and 500'd).
