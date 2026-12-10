# Fortiva OpenCode Agent Rules

- Use `AI/context.md` for project context.
- Use `AI/plan.md` for planning.
- Use `AI/docs.md` for documentation updates.
- Current objective: replace ERPNext with an internal dashboard and management system with protected routes.
- Phase status:
  - Phase 1: internal domain model and service layer — completed.
  - Phase 2: protected admin auth (`/en/admin`, `/en/admin/login`, session, customers API) — completed.
  - Phase 3: admin dashboard UI — completed.
  - Phase 4: website workflow integration — completed (booking/contact/tracking now use internal service).
  - Phase 5: ERPNext decommission — completed (bridge file removed; live flows use internal service).
- Phase 6: verification complete, rollout in progress (typecheck/build/route/API checks pass; **full browser suite passed** — playwright-core + installed Edge, ~75 checks incl. auth, tables, drawer, sign-out, `?next=`, AR/RTL; internal store → XAMPP MySQL DONE via repository.ts + db/internal-schema.sql, verified; prod env vars pending).
- Phase 7: admin portal design polish — completed (custom shell/tables/login + en/ar i18n; design guidelines in `AI/admin-portal-design.md`; verified in browser).
- Phase 8: customer management & lifecycle — completed (8.1–8.5): add/edit with advisory-only duplicates, `CUS-YYYY-NNNNNN`, state machine + merge + lead conversion + audit log, and multi-file customer documents (protected download route, soft delete). Verified by service probes, browser smoke, i18n parity, `npm run build`. Details: `AI/customer-lifecycle-plan.md`.
- Phase 9: service request lifecycle — completed: audited status/stage lifecycle (mandatory close/cancel reason, backward stages), internal note, internal vs customer-visible comments with one pending action (reply/upload), comments count, `/track` phone-last-4 verification, immutable replies and allow-listed private uploads, generic update email. Verified by `phase9-probe.mjs` (mysql + memory), `phase9-ui-test.mjs` (EN + AR), i18n parity and `npm run build`; migration applied. Details: `AI/service-request-lifecycle-plan.md`.

- Do not scan the complete codebase unless the context map requires it; use targeted reads.
- Preserve legacy files unless explicitly approved.

## Commands (run in project root)
- Dev: `npm run dev` → `http://localhost:9002` (`/en`, `/ar`)
- Admin (Phase 2+3): login `/en/admin/login`, dashboard `/en/admin`, lists `/en/admin/customers`, `/en/admin/service-requests`, `/en/admin/leads`, tracking `/en/admin/tracking`; middleware protects `/en/admin/:path*` (except login) and redirects unprefixed public paths (e.g. `/services`) → `/en/services`.
- Public flows use internal service: booking → `/en/booking`, contact → `/en/contact`, track → `/en/track`.
- Admin design: custom shell `src/components/admin/admin-shell.tsx` (off-canvas sidebar + header + avatar/sign-out), tables `src/components/admin/admin-{customers,service-requests,leads}-table.tsx` (search/filters/pagination), login card redesign; design guidelines in `AI/admin-portal-design.md`. Public header/footer hidden on admin via `isAdminPath`.
- Verify (run before saying done): `npm run typecheck` (1 pre-existing error in `src/navigation.ts`, suppressed at build), `npm run build` (passed).
- ERPNext local: `http://localhost:8080` — legacy only (decommissioned Phase 5).

- Next.js dev server: `npm run dev` → http://localhost:9002. After killing/restarting, clear `.next` if the `@vercel/turbopack-next/internal/font/google/font` error appears (stale Turbopack cache).
