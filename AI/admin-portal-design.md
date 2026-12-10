# Fortiva Admin Portal — Design Guidelines

## Purpose
Internal management area for Fortiva (replaces ERPNext operations). All routes under `/en/admin/*` and `/ar/admin/*` are protected by the HMAC session (Phase 2) and rendered inside the custom admin shell.

## Design System
- Reuse the global Tailwind/shadcn design tokens (CSS variables: `background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`). Do not hardcode new hex colors.
- Brand green for primary actions: `hsl(var(--primary))`.
- Typography: `font-headline` (Sora / Cairo / Tajawal per locale via next/font), `font-body` (Inter).
- Surfaces: content cards use `rounded-lg border bg-card`; page headings use `font-headline text-3xl font-bold`; section cards `rounded-lg border bg-card p-6`.

## Layout (AdminShell — `src/components/admin/admin-shell.tsx`)
- Shell structure: off-canvas sidebar + sticky header + main content area (root `lg:flex`; content column `min-w-0 flex-1` — no `pl-72` offset).
- Sidebar: fixed drawer on mobile (`<lg`: fixed `inset-y-0 start-0 z-50 w-72`, overlay `z-40 bg-black/50` when open, slide transition); on `lg+` static in flow (`lg:sticky lg:top-0 lg:h-screen`). Closed-state slide is direction-aware (`-translate-x-full`, `rtl:translate-x-full`); the desktop reset is **`lg:!translate-x-0`** — Tailwind sorts `rtl:` variants after `lg:`, so without `!important` the RTL sidebar renders translated off-screen at ≥lg (open state dedupes the pair via tailwind-merge).
- Sidebar sections: Overview (Dashboard), CRM (Customers, Leads), Operations (Service Requests, Tracking).
- Nav item: icon + label, `rounded-md`, hover `bg-accent`, active `bg-primary/10 text-primary`; close drawer on navigation (mobile).
- Sidebar footer: sign out button (`variant="outline"`, `w-full justify-start`).
- Header: sticky top, `h-16`, `border-b`, `bg-background/95 backdrop-blur`, `px-4`; left: mobile menu button (`lg:hidden`) + page title (`font-headline text-lg font-semibold`); right: session email (`hidden lg:inline`) + `AdminAvatar`.
- Main: `p-4 sm:p-6`.

## Avatar / Account Menu (`src/components/admin/admin-avatar.tsx`)
- `Avatar` (`h-9 w-9`, rounded-full) with initials fallback (derived from email).
- `DropdownMenu` aligned `end`, `w-56`; label shows email; separator; `Sign out` item (server action `adminSignOut`).
- Sign out flow: clear session cookie → redirect to `/en/admin/login`.

## Auth Screen (`src/app/[locale]/admin/login/page.tsx`)
- Centered `max-w-md`; `Card` with brand mark (F in primary square, `rounded-xl`), `CardTitle font-headline text-2xl`, subtitle.
- Form: shadcn `Input` (h-10, border-input, bg-background, px-3 py-2, text-sm), labels, submit `Button w-full` (`bg-primary`); pending state; error via `Admin.login.invalidCredentials`. Fields are **controlled** (`useState`): React 19 resets the form after every form action, which would wipe uncontrolled inputs — the emptied `required` email then silently blocks re-submission (browser constraint validation). Verified: wrong password → error stays → correcting the password signs in (retry submits again).
- No public header/footer on admin routes (see below).

## Public Chrome Removal
- Public `ClientHeader` / `Footer` return `null` when `isAdminPath(pathname)` (`src/lib/admin-routes.ts`) matches `/en/admin`, `/ar/admin`, `/admin` — implemented in `src/components/layout/client-header.tsx` and `src/components/layout/footer.tsx`.

## Data Display — Tables & Widgets
- All list data rendered in `rounded-lg border bg-card` containers.
- Search: `AdminSearchInput` (`src/components/admin/admin-search-input.tsx`) — relative wrapper, `Search` icon (`start-2.5`), `Input` with `ps-8`, controlled value; resets to page 1 on change.
- Customers (`AdminCustomersTable`): columns Name (`w-1/3`), Phone, Email, Created; client-side search over name/phone/email; `PAGE_SIZE = 8`; empty state via `Admin.customers.empty`.
- Service Requests (`AdminServiceRequestsTable`): columns Reference, Customer, Service, Status, Stage, Created; search over reference/customer/service/description; filters: Status (All / Open / In Progress) and Stage (all stages); pagination.
- Leads (`AdminLeadsTable`): columns Name, Email, Subject, Source, Created; client-side search over name/email/subject/source; pagination.
- Tracking: lookup by reference via `lookupTracking` server action; result card.

## Pagination & Filtering
- `AdminPagination` (`src/components/admin/admin-pagination.tsx`): prev/next buttons + "Page X of Y"; hidden when `pageCount <= 1`.
- Filter state resets page to 1 (search + selects).

## i18n
- Admin strings live under the `Admin` namespace in `messages/en.json` + `messages/ar.json` (brand, nav sections/items, login, dashboard, customers, serviceRequests, leads, tracking).
- Add any new admin string to BOTH locale files; `{email}` ICU interpolation supported.

## Responsive / RTL
- Sidebar off-canvas <lg (drawer: focus close button after the 200ms transition, Escape + backdrop close, scroll lock); sticky ≥lg; header h-16; main padding `p-4 sm:p-6`.
- Tables wrapped in `overflow-auto`; grid stats `sm:grid-cols-3`.
- Use logical Tailwind properties (`ms-*`, `start-*`) for RTL-safe spacing. Assert sidebar **geometry** (box inside viewport), not just `isVisible()` — off-screen elements still report visible.

## Verification
- `npm run typecheck` (pre-existing `src/navigation.ts` error only), `npm run build` (passed).
- Runtime smoke tests: public pages 200; unprefixed → 307; admin unauth → 307 → login; admin API with token → 200, without → 401.
- Browser suite (playwright-core driving installed Edge, `channel: 'msedge'`): **ALL ~75 CHECKS PASSED** — public header/footer present on public pages and absent on admin; login error + retry; dashboard stats; customers/requests/leads tables (search, status/stage/source filters, pagination, newest-first); tracking hit/miss; mobile drawer (open/focus/Escape/backdrop); avatar menu + sign-out; `?next=` deep-link round trip; AR/RTL (`dir`, sidebar on-screen, Arabic headings); zero console errors, 5xx, or `MISSING_MESSAGE`. Screenshots captured per step.
