# Fortiva Documentation Update Instructions

- Update relevant docs after changes: README, PROJECT, decisions, context, blueprint.
- Keep docs in sync with code.
- Current objective: internal dashboard and management system with protected routes.
- Phase status:
  - Phase 1: internal domain model and service layer — completed.
  - Phase 2: protected admin auth — completed.
  - Phase 3: admin dashboard UI — completed (custom design guidelines: `AI/admin-portal-design.md`; off-canvas sidebar + header + avatar/sign-out, tables with search/filters/pagination).
  - Phase 4: website workflow integration — completed.
  - Phase 5: ERPNext decommission — completed.
  - Phase 6: verification and rollout — verification complete (typecheck/build/route/API + **full browser suite** ~75 checks passed); internal store → XAMPP MySQL done; prod env vars pending cPanel.
  - Phase 7 (admin portal design polish): custom admin shell + tables implemented and browser-verified (see `AI/admin-portal-design.md`); fixes: login controlled inputs (React 19 form reset), shell wiring, drawer focus timing, RTL sidebar `lg:!translate-x-0`.
  - Phase 8 (customer management & lifecycle): completed (8.1–8.5) — manual add with advisory-only duplicate warnings, immutable `CUS-YYYY-NNNNNN`, active/inactive/archived state machine with guards, edit + optimistic lock, lead conversion, merge, audit timeline, and **customer documents** (multi-file upload, protected download route, soft delete). Verified by service probes (mysql + memory), full browser smoke, i18n parity, typecheck/build. Details: `AI/customer-lifecycle-plan.md`.
  - Phase 9 (service request lifecycle): completed — detail page with audited status/stage lifecycle, editable internal note, internal vs customer-visible comments, one pending customer action (reply/upload), comments count in the list, and `/track` phone-last-4 verification with immutable replies and allow-listed private uploads (10 × 5 MB / 25 MB), plus a generic best-effort update email. Feedback/verification: `phase9-probe.mjs` (mysql + memory), `phase9-ui-test.mjs` (EN + AR, 401 anonymous download, byte-identical file), extended i18n parity, `npm run build`; migration applied to live MySQL. Details: `AI/service-request-lifecycle-plan.md`.

- Whenever architecture, stack, flow, or decisions change, update the relevant docs in the same change.
