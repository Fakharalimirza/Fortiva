# Fortiva App — Overview & Hardware Needs

## What is this app?

A single Next.js application with two faces:

1. **Public website** (English/Arabic, RTL) for Fortiva Conveniencer Documents
   Clearing Services EST. (Dubai): services catalogue, booking (“Request a
   Service”), contact form, and a tracking page where customers follow their
   request with a reference + phone verification.
2. **Internal management system** (admin dashboard, login-protected) that runs
   the whole operation:
   - **CRM leads** — every public form lands here first; qualify, assign to a
     team member, notes, convert to customer.
   - **Customers** — profiles, billing details (address/TRN), documents.
   - **Service requests** — lifecycle stages, internal notes, customer-visible
     comments and file uploads, tracking.
   - **Billing** — quotations → invoices → payments (cash/bank/card/cheque) →
     credit notes, per-line VAT 5%/0%, bilingual EN+AR printable invoices,
     manual payment reminders, best-effort billing emails.
   - **Feedback** — staff invite customers to leave a star rating + comment.
   - **Settings** — company/contact/social/billing/email (SMTP/POP3) settings
     that update the admin *and* the public site live, plus a reusable service
     catalog and CSV exports from the lists.
   - **User management & roles** — Super Admin, Admin, Accounts, Customer
     Service, Viewer with per-module permissions.

Data lives in **MySQL/MariaDB**; uploaded files (customer documents, request
files, brand assets) live on **disk**. Email is sent via SMTP (configurable in
Settings → Email).

## Hardware required

No special hardware, no GPU. Any modern cloud VM or laptop-class CPU works.

| | Minimum (runs, tight) | Recommended (comfortable) | Notes |
|---|---|---|---|
| CPU | 1–2 cores | 2 cores | Bursts only on page renders/builds |
| RAM | 2 GB (+ swap) | **4 GB** | Next.js server ~0.3–0.6 GB, MariaDB ~0.3 GB; builds need more → build in CI or off-box |
| Disk | 20 GB SSD | 40–80 GB SSD | App+DB are tiny (MBs); growth is uploads + backups |
| Network | 100 Mbps port | 1 Gbps port | Traffic is low; 1–3 TB/mo transfer is plenty |

**Storage sizing:** the database stays small (thousands of records). Disk use
grows with uploads — plan ~1–5 MB per customer document set, and keep nightly
backups (DB dump + uploads folder) somewhere off-box.

**Build vs. runtime:** building the app needs ~4 GB RAM and a few minutes;
running it needs far less. Standard practice: build in GitHub Actions, deploy
the artifact — the server itself can stay on the minimum spec.

**Examples that fit:** Hetzner CX22 (2 vCPU / 4 GB, ~€4.50/mo), AWS Lightsail
$24/mo 4 GB plan, Oracle Cloud Always Free ARM (2 OCPU / 12 GB, $0), or any
comparable 2-core/4-GB VPS. A developer laptop with 8 GB RAM runs it fine for
local testing.
