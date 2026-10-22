---
description: Verify the website-to-ERPNext bridge is null-safe and tracking works
---

1. Read `src/lib/erpnext.ts`, `src/app/[locale]/booking/request-actions.tsx`, `src/app/[locale]/contact/actions.tsx`, `src/app/[locale]/track/page.tsx`.
2. Check: `isErpConfigured()` guards every call; bridge errors are caught (email never breaks); Issue created with `status Open` + `transaction_stage Received` + `company`; Lead created with `source Website` + message Comment; `getIssueTracking` returns only name/subject/stage/status/modified and validates `ISS-YYYY-NNNNN` format.
3. Check env contract matches `.env.example` (`ERPNEXT_URL/KEY/SECRET/COMPANY` optional) and cPanel vars in `DEPLOY_CPANEL.md`.
4. Run `npm run typecheck`. If ERPNext local is up (`http://localhost:8080`), note whether a live lookup was possible; otherwise state skipped.

Report: pass/fail per check + exact file:line for any issue. Do not rotate or print secrets.
