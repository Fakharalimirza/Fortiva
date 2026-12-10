# **App Name**: Fortiva Service Portal

## Core Features:

- Homepage Hero Section: Animated hero (rotating service keywords, typewriter subtitle, live stats, tappable service pills, services ticker) with prominent 'Request a Service' and WhatsApp calls-to-action. Dedicated compact layout for phones/tablets.
- Services Overview: The 6 licensed activities (documents clearing, copying, maps & drawings, translation/editing, typing/photocopying, attestation follow-up) with icons and short descriptions, EN + AR.
- Testimonials: Placeholder client stories (initial monograms, no stock faces) until real reviews arrive.
- Service Request Form: Name, phone, optional email, service + sub-service, preferred contact channel, and message. Submissions create an internal customer + service request (tracking reference `ISS-…`) through the internal management system and send best-effort email notifications.
- Tracking Portal: Public `/track` page — enter a reference to see the 6-stage transaction timeline (Received → Delivered).
- Service Detail Pages: Split premium hero, per-offering book links (`?service=&item=`), trust band, related services.
- Contact Page: Methods-first grid (call/WhatsApp/email tap cards), message form with subject presets, visit + hours + Dubai map, WhatsApp band.
- ERPNext Bridge: `src/lib/erpnext.ts` — service requests upsert Customer by phone + create Issue (`ISS-…`), contact messages create Lead (+ Comment); email failures never fail a submission. (Current until decommission Phase 5; being replaced by the internal management system.)

## Internal Admin / Management System:

- **Phase 1 (done):** internal domain model + service layer in `src/lib/internal/` (in-memory store; later XAMPP MySQL).
- **Phase 2 (done):** protected admin at `/en/admin` — login `/en/admin/login` (server actions + HMAC session cookie `fortiva_admin_session`, Web Crypto HMAC-SHA256, 8h TTL), middleware edge gate in `src/middleware.ts`, session-checked API `GET /en/admin/api/customers`.
- **Phase 3 (next):** admin dashboard UI (customers, service requests, leads, tracking) wired to internal service.
- **Phase 4:** website booking/contact/tracking workflows switch to internal service.
- **Phase 5:** decommission ERPNext.

## Style Guidelines:

- Primary color: Emerald (`160 84% 28%` light / `160 73% 45%` dark) for trust and growth.
- Light surfaces on cool off-white (`215 20% 97%`) instead of pure white to avoid glare; dark navy theme preserved.
- Accent color: Lime (`82 85% 36%` / `82 80% 55%`), used sparingly for highlights, icons, and progress.
- Headline font: Sora (EN) + Cairo (AR); body: Inter (EN) + Tajawal (AR).
- Mobile-first responsive design with a dedicated `<lg` hero; touch targets ≥ 40px; `prefers-reduced-motion` respected everywhere.
- Lucide icons throughout; no emoji in UI.
- Depth without blur-in-motion: flat ±5° tilt cards, glow borders, shimmer sweeps, particle canvas, Lenis smooth scroll.
