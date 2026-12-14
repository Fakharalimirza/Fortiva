# **App Name**: Fortiva Service Portal

## Core Features:

- Homepage Hero Section: Animated hero (rotating service keywords, typewriter subtitle, live stats, tappable service pills, services ticker) with prominent 'Request a Service' and WhatsApp calls-to-action. Dedicated compact layout for phones/tablets.
- Services Overview: The 6 licensed activities (documents clearing, copying, maps & drawings, translation/editing, typing/photocopying, attestation follow-up) with icons and short descriptions, EN + AR.
- Testimonials: Placeholder client stories (initial monograms, no stock faces) until real reviews arrive.
- Service Request Form: Name, phone, optional email, service + sub-service, preferred contact channel, and message. Submissions create a CRM lead; staff convert it to a customer + service request (tracking reference `ISS-…`). Best-effort email notifications.
- Tracking Portal: Public `/track` page — enter a reference to see the 6-stage transaction timeline (Received → Delivered).
- Service Detail Pages: Split premium hero, per-offering book links (`?service=&item=`), trust band, related services.
- Contact Page: Methods-first grid (call/WhatsApp/email tap cards), message form with subject presets, visit + hours + Dubai map, WhatsApp band.

## Internal Admin / Management System:

- Protected admin at `/en/admin` (login `/en/admin/login`, HMAC session cookie `fortiva_admin_session`, 8h TTL; middleware edge gate + server-side verification).
- Modules: CRM leads, customers (+ documents), service requests (lifecycle, comments, customer actions), billing (quotations → invoices → payments → credit notes, VAT 5%/0%), reviews, settings + service catalog, users & roles.
- Data: `src/lib/internal/` service layer over MySQL/MariaDB (`db/internal-schema.sql`). No external ERP.

## Style Guidelines:

- Primary color: Emerald (`160 84% 28%` light / `160 73% 45%` dark) for trust and growth.
- Light surfaces on cool off-white (`215 20% 97%`) instead of pure white to avoid glare; dark navy theme preserved.
- Accent color: Lime (`82 85% 36%` / `82 80% 55%`), used sparingly for highlights, icons, and progress.
- Headline font: Sora (EN) + Cairo (AR); body: Inter (EN) + Tajawal (AR).
- Mobile-first responsive design with a dedicated `<lg` hero; touch targets ≥ 40px; `prefers-reduced-motion` respected everywhere.
- Lucide icons throughout; no emoji in UI.
- Depth without blur-in-motion: flat ±5° tilt cards, glow borders, shimmer sweeps, particle canvas, Lenis smooth scroll.
