# Plan — User Management & Role-Based Access (Phase 14)

**Status:** PLANNED — no code written, no migration applied. Do not build until the owner confirms §11.
**Date:** 2026-12-11
**Scope:** replace the single shared env admin account with database-backed users and roles (Super Admin, Admin, Accounts, Customer Service, …), per-module permissions enforced in middleware + every server action, lead assignment to real team members, and a users admin module.
**Related:** `AI/billing-lifecycle-plan.md`, `AI/plan.md` (Phases 12–13 CRM leads/assignments), `src/lib/internal/auth.ts`, `src/lib/internal/auth-token.ts`.

---

## 1. Goal

Today there is exactly **one** way into the admin: `ADMIN_EMAIL` + `ADMIN_PASSWORD` from the environment, shared by everyone who logs in. Phase 12 already lets leads carry an `assignedTo` email, but there is no user directory behind it.

This phase gives Fortiva:

1. **Individual user accounts** (name, email, password) stored in MySQL — no more shared env password.
2. **Roles with dedicated permissions** per module (e.g. Accounts can bill but not change site settings; Customer Service works leads/requests but cannot issue invoices).
3. **Printable accountability:** every audit entry already records the actor email — with real users it becomes a real person.
4. **Lead assignment to real users**, plus “My leads” filtering.
5. Safe lifecycle: invite → activate (set password via emailed link) → disable/reset without deleting history.

Explicitly **not** a rewrite of auth mechanics: the existing session cookie + HMAC token (`fortiva_admin_session`, 8h TTL, httpOnly) stays; only the credential store and authorization layer change.

---

## 2. Current state (facts)

- Login verifies `ADMIN_EMAIL` / `ADMIN_PASSWORD` env vars (`src/lib/internal/auth.ts`); the session token subject (`sub`) is the admin email, and middleware (`src/middleware.ts`) checks token validity + subject equals `ADMIN_EMAIL`.
- `requireAdmin()` is called in pages/actions; there is **no role concept anywhere** — every authenticated admin can do everything (customers, billing, settings incl. SMTP passwords, exports).
- Lead `assignedTo` is a free-text email (Phase 12); assignee dropdowns are seeded from the session email + `ADMIN_EMAILS` env + previously used values (`getTeamEmails`).
- All mutations already audit `actor` (admin email today) — no audit migration needed beyond new action names.
- Environment secrets on cPanel are the only recovery path today: losing `ADMIN_PASSWORD` locks everyone out.

---

## 3. Decisions to confirm (recommended defaults)

| # | Decision | Recommended default | Why |
|---|---|---|---|
| 1 | Roles in v1 | **Fixed roles with a code-defined permission map**: `super_admin`, `admin`, `accounts`, `customer_service`, `viewer` (read-only) | Custom role builder is a v2 concern; fixed roles ship faster and predictably. ★ |
| 2 | Super Admin powers | Everything, **including** user management and email settings; only role that can manage users | One break-glass role remains. |
| 3 | Password storage | **scrypt** (Node `crypto`, per-user salt, ≥10-char policy) — no new dependency | `bcrypt` would add a native/JS dependency; scrypt is built-in and adequate. |
| 4 | Sessions | Keep signed-cookie model; add `session_version` per user so password reset/disable revokes old sessions instantly | No session table needed in v1. |
| 5 | Account lifecycle | Invite by email → activation link (48h) sets password → active. **Disable, never delete** (history/audit integrity) | Deleted users would orphan audit actors and lead assignments. |
| 6 | Bootstrap | First run seeds a `super_admin` from existing `ADMIN_EMAIL`/`ADMIN_PASSWORD` env (one-time, marked until password changed) | Zero-downtime migration; env login keeps working until seed completes. ★ |
| 7 | Break-glass | After seeding, env credentials stop working **except** a documented recovery path (cPanel env `ADMIN_RECOVERY_EMAIL` + DB flag) | Prevents permanent lockout if all super admins are lost. ★ |
| 8 | Lead assignment | `assignedTo` stores the **user’s email** (denormalized, as today) chosen from active users | Compatible with Phase 12 data; no FK churn. |
| 9 | Exports (CSV) | Gated by the same module permission as viewing (e.g. billing export needs billing view) | No new permission axis in v1. |
| 10 | Login hardening | Per-email in-memory rate limit (mirror `/track` limiter: 10 tries / 10 min) + generic error messages | Brute-force resistance without infra. |

★ = owner must confirm before build (changes scope or recovery posture).

---

## 4. Roles & permission matrix (proposed defaults for confirmation)

Permissions (fine-grained, enforced server-side):

| Permission | Super Admin | Admin | Accounts | Customer Service | Viewer |
|---|:-:|:-:|:-:|:-:|:-:|
| `dashboard.view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `customers.view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `customers.edit` (create/edit/status/merge) | ✓ | ✓ | – | ✓ | – |
| `customers.documents` (upload/download) | ✓ | ✓ | – | ✓ | – |
| `leads.view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `leads.edit` (status/assignee/priority/notes/ask) | ✓ | ✓ | – | ✓ | – |
| `leads.convert` | ✓ | ✓ | – | ✓ | – |
| `requests.view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `requests.edit` (status/stage/notes/comments/files) | ✓ | ✓ | – | ✓ | – |
| `billing.quotations` (create/send/accept/decline/convert) | ✓ | ✓ | ✓ | view only | view only |
| `billing.invoices` (create/issue/send/void) | ✓ | ✓ | ✓ | – | – |
| `billing.payments` (record/void) | ✓ | ✓ | ✓ | – | – |
| `billing.credit_notes` | ✓ | ✓ | ✓ | – | – |
| `billing.view` (lists/overview/print) | ✓ | ✓ | ✓ | ✓ | ✓ |
| `reviews.ask` | ✓ | ✓ | – | ✓ | – |
| `settings.general` (company/contact/social/branding/catalog) | ✓ | ✓ | – | – | – |
| `settings.billing` (TRN/bank/defaults) | ✓ | ✓ | ✓ | – | – |
| `settings.mail` (SMTP/POP3 + test email) | ✓ | – | – | – | – |
| `settings.notifications` | ✓ | ✓ | – | – | – |
| `users.manage` (create/invite/disable/reset) | ✓ | – | – | – | – |
| `audit.view` (timelines) | ✓ | ✓ | ✓ | ✓ | ✓ |

All roles can change **their own** profile/password (`profile.edit_self`, not in the table).

Deliberately debatable rows (owner confirms in §11): Accounts editing customers (profile/billing address may be needed for invoicing — currently “–”), Customer Service creating quotations, Admin editing SMTP settings.

---

## 5. Data model / migration

Migration: `db/migrations/phase14-users.sql`; keep `db/internal-schema.sql` in sync.

```sql
CREATE TABLE IF NOT EXISTS internal_users (
  id VARCHAR(64) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'customer_service',
  status VARCHAR(16) NOT NULL DEFAULT 'invited',   -- invited | active | disabled
  password_hash TEXT NULL,                          -- null until activation
  session_version INT NOT NULL DEFAULT 1,
  last_login_at DATETIME(3) NULL,
  created_by VARCHAR(255) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  KEY idx_users_role (role, status),
  CONSTRAINT chk_users_role CHECK (role IN ('super_admin','admin','accounts','customer_service','viewer')),
  CONSTRAINT chk_users_status CHECK (status IN ('invited','active','disabled'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS internal_user_tokens (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  purpose VARCHAR(16) NOT NULL,               -- activate | reset
  token_hash CHAR(64) NOT NULL UNIQUE,        -- SHA-256 of the emailed token
  expires_at DATETIME(3) NOT NULL,
  used_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL,
  KEY idx_user_tokens_user (user_id, purpose)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

Notes:
- Emails normalized (`trim().toLowerCase()`, reuse `normalizeEmail`).
- Lead `assigned_to` stays an email string; on user disable, their open leads are **not** auto-reassigned (super admin reassigns manually; the UI flags disabled assignees).
- Audit additions: `user_created`, `user_invited`, `user_activated`, `user_disabled`, `user_role_changed`, `user_password_reset`, `user_login` (success only — failures are rate-limited, logging every failure risks noise; log failures at `user_login_failed` in v1.1 if wanted).

---

## 6. Auth & session changes

- `auth.ts`: credential check moves to the users repository (scrypt verify, constant-time compare, generic errors). Env login retained **only** pre-seed and as break-glass (§8).
- Session payload gains `{ sub: userId, email, role, sv: session_version, exp }`; middleware verifies signature + `sv` + user still `active` (DB lookup is **not** possible in edge middleware — so middleware keeps signature/expiry checks only, and every page/action revalidates via `requirePermission`, which loads the user and checks status/version/role. This matches today’s defence-in-depth: middleware is the door, `requireAdmin`/`requirePermission` is the guard.)
- `requireAdmin()` → `requireUser()` returning `{ id, email, name, role }`; new `requirePermission('billing.invoices')` throws/redirects to a “no access” page (403 view, localized) when missing. Existing call sites migrate mechanically per §7 table.
- Password helpers (`auth-password.ts`): `hashPassword` (scrypt N=16384,r=8,p=1, 64-byte key, random 16-byte salt, stored `scrypt$…$salt$hash`), `verifyPassword`, `isStrongEnough` (≥10 chars).
- Login rate limit: reuse the Phase 9 in-memory limiter pattern keyed by email+IP where available; lock message generic.
- `last_login_at` updated on successful login (best-effort).

---

## 7. Enforcement map (every file that must change)

| Area | Files | Change |
|---|---|---|
| Session/auth core | `auth.ts`, `auth-token.ts`, `middleware.ts` | DB-backed login, richer payload, version check in guard |
| New modules | `lib/internal/users.ts` (types+permissions), `users-repository.ts`, `user-service.ts`, `auth-password.ts` | Permission constants, CRUD, invite/reset tokens |
| Admin shell | `admin-shell.tsx` | Nav items filtered by permission (hide Billing/Settings/Users when not permitted); header shows user name+role; avatar menu → Profile |
| Pages | all `(panel)/*/page.tsx`, `print/*` | `requirePermission(...)` per route (route→permission map in `users.ts`) |
| Actions | `customers/actions.tsx`, `leads/actions.tsx`, `billing/actions.tsx`, `settings/actions.tsx`, service-request actions, login actions | permission check per action (not just page) |
| Leads | `admin-leads-table.tsx`, `admin-lead-detail.tsx`, `getTeamEmails` | Assignee options from active users; “Mine” quick filter; assignee shown by name |
| Login/profile | `admin/login/*`, new `admin/profile/page.tsx`, new public `/[locale]/admin/reset-password/[token]` + `/activate/[token]` | Activation/reset flows, own-password change |
| Billing notify | `billing-notify.ts`, mail settings | Invite/reset emails go through Settings → Email SMTP (existing dynamic mailer) |

Server actions are the security boundary: hiding nav items is UX only.

---

## 8. Bootstrap & rollout (zero-lockout migration)

1. Ship code with env login still active; add `internal_users`.
2. On first `getUserRepository()` use with an empty users table: seed `super_admin` from `ADMIN_EMAIL` with a hash of `ADMIN_PASSWORD`, status `active`, flag `must_change_password` (add column or derive: `used_bootstrap = 1` until changed — simplest: seed with `session_version=1` and force password change on first login via a `must_change_password` boolean column).
3. Super admin logs in, is forced to set a new password, then invites the team (Accounts, Customer Service, …).
4. Once ≥1 super admin exists and has changed password, env login is disabled **except** break-glass: if `ADMIN_RECOVERY_EMAIL` is set in env and matches a disabled/lost scenario, cPanel operator can re-enable via a documented DB/env procedure (documented in `DEPLOY_CPANEL.md` addendum when built).
5. Remove `ADMIN_PASSWORD` from `.env.local` / cPanel env at the end of rollout (checklist item, not code).

Rollback: keep previous build artefacts; env login code path remains behind a `USERS_TABLE_READY` probe (table empty → env behaviour), so reverting the migration is just redeploying the old build.

---

## 9. Admin UI

`Administration → Users` (super-admin only), following existing table conventions (search, status filter, pagination 8, date-range filter already standard):

- **List:** name, email, role badge, status (invited/active/disabled), last login, created; row → **User detail**: edit name/role/status, disable/enable, resend invite, force password reset, “logged-in sessions revoked” note on reset/disable.
- **Invite form:** name, email, role select → creates `invited` user + activation email (48h link).
- **Profile page** (`/admin/profile`, all roles): name display, change password (current + new), last-login info.
- **Login page:** unchanged UX; on seeded-bootstrap account, redirect to forced password change.
- **403 page:** localized “You don’t have access to this section” with link home (dashboard) — used by `requirePermission` failures instead of silent redirects.

**CSV export** (shipped Phase 13b) inherits module permissions automatically (§3 #9) — no export-specific code beyond the existing per-page `view` checks.

---

## 10. Implementation phases & verification

| Phase | Deliverable | Effort |
|---|---|---|
| 14.1 | Migration + users repo (memory+MySQL) + `auth-password.ts` + permission map + pure probe (hash/verify, matrix) | 1 day |
| 14.2 | Auth core: DB login, session payload, `requirePermission`, middleware stays signature-only, bootstrap seeding | 1 day |
| 14.3 | Enforcement sweep: pages/actions/print routes per §7 + 403 page | 1.5 days |
| 14.4 | Users admin UI (list/detail/invite) + profile/password flows + activation/reset public pages + emails | 2 days |
| 14.5 | Lead assignment from users directory + “My leads” + stats by user | 0.5 day |
| 14.6 | Nav filtering by permission, role badges, audit actions, i18n EN/AR complete | 1 day |
| 14.7 | Verification: probes (memory + scratch MySQL: bootstrap, invite→activate→login, disable revokes session, reset token single-use/expiry, permission matrix unit checks, last-super-admin guard), browser suite per role (each role sees only its nav; direct-URL access to forbidden modules returns 403; CS cannot issue invoice via UI *or* forged action), typecheck/build | 1.5 days |

Total ≈ **8.5 dev days** excluding owner review.

**Safety invariants to test explicitly**
- Cannot disable/delete the last active `super_admin`; cannot demote yourself below super_admin if you’re the last one.
- Disabled user’s existing cookie fails on next guard check (session_version bump).
- Activation/reset tokens are single-use, hashed at rest, expire.
- Env password stops working after bootstrap + password change (except break-glass procedure).
- Every server action rejects lacking permission even when called directly (forged requests), verified in probe/browser tests.

---

## 11. Open questions for the owner (confirm before build)

1. **Role list:** keep the five proposed roles? Any others (e.g. separate “Sales” vs “Support”)?
2. **Matrix tweaks:** can Accounts edit customer billing profiles? Can Customer Service create quotations (not just view)? Can Admin edit SMTP settings, or super-admin only?
3. **Bootstrap:** OK to seed super admin from current env credentials and then retire the env password?
4. **Break-glass:** keep an env-based recovery path (risk if env leaks) or accept DB-level recovery only (cPanel phpMyAdmin)? ★
5. **Password reset:** self-service “forgot password” on the login page, or super-admin-resets-only (simpler, recommended for an internal tool)?
6. **Team size:** expected number of users at launch (affects whether per-user lead stats/reporting is worth a dashboard card in v1)?
7. **Viewer role needed at all**, or drop it and use Customer Service read subsets?

---

## 12. Out of scope (v1)

- Custom role builder (define-your-own permission sets) — v2 candidate once fixed roles prove insufficient.
- SSO/OAuth/2FA, customer self-service portal accounts.
- Per-record ownership rules beyond lead assignment (e.g. “CS sees only own customers”) — permissions are module-level in v1.
- Deleting users (disable-only, §3 #5).
- Login audit dashboard (events are in the audit log; a UI comes later if needed).
