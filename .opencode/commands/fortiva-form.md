---
description: Add a Fortiva service-request field or service end-to-end (zod + internal service request + emails + EN/AR)
---

Goal: add/change a field on the Fortiva service-request flow ($ARGUMENTS, e.g. "preferred date" or new sub-service).

Steps:
1. Read `src/components/service-request-form.tsx`, `src/app/[locale]/booking/request-actions.tsx`, `src/lib/internal/service.ts`, `src/lib/data.ts`, `messages/en.json`, `messages/ar.json`.
2. Update zod schema in `request-actions.tsx` + form UI + validation messages (EN+AR keys together).
3. Persist the field via `createWebsiteServiceRequest` (types + repository + schema migration if stored), and include it and in `src/emails/admin-service-request.tsx` + `customer-request-confirmation.tsx` if user-visible.
4. Brand constants only from `src/lib/site.ts`. Do NOT touch legacy `src/components/booking-form.tsx` or `src/app/[locale]/booking/actions.tsx`.
5. Verify: `npm run typecheck`, `npm run lint`, manual `/en/booking` + `/ar/booking` submit returns `{success:true, reference}` even with broken SMTP.

Report: files changed, EN+AR keys added, verification output.
