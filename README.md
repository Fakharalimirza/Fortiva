# Fortiva Conveniencer Documents Clearing Services — Website

A modern, localized (English/Arabic) website for Fortiva Conveniencer
Documents Clearing Services EST. (Trade License No. 1653193, Dubai).
Booking and contact forms both land as CRM leads in the internal management system;
staff convert a booking lead into a customer + service request, which gets the tracking
reference (`ISS-…`, lookup at `/track`). Email notifications are best-effort via SMTP (never fatal).
Operations run in the built-in admin at `/en/admin` (CRM leads, customers, service
requests, billing, settings, users & roles), backed by MySQL/MariaDB.

## Tech Stack

- **Framework**: Next.js 15 (App Router)
- **Styling**: Tailwind CSS & ShadCN UI
- **Localization**: next-intl (en/ar, RTL)
- **Email**: Nodemailer (SMTP) + react-email templates
- **Admin**: Custom internal management system (`src/lib/internal/`), HMAC session
  auth at `/en/admin`, role-based permissions. No external ERP.
- **Database**: MySQL/MariaDB via `mysql2` (`INTERNAL_DB=mysql`; schema in
  `db/internal-schema.sql`), in-memory store when `INTERNAL_DB=memory`.

## Getting Started

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Environment Variables**:
   Create a `.env.local` file in the root directory (see `.env.example`):
    ```env
    SMTP_HOST=smtp.hostinger.com
    SMTP_PORT=465
    SMTP_SECURE=true
    SMTP_USER=website-form@fortivaservice.com
    SMTP_PASS=your-mailbox-password
    EMAIL_FROM_ADDRESS=Fortiva Website <website-form@fortivaservice.com>
    ADMIN_EMAIL_BOOKING=info@fortivaservice.com
    ADMIN_EMAIL_CONTACT=info@fortivaservice.com
    NEXT_PUBLIC_SITE_URL=https://fortivaservice.com
    ADMIN_EMAIL=admin@fortivaservice.com
    ADMIN_PASSWORD=choose-a-strong-password
    ADMIN_SESSION_SECRET=long-random-string
    INTERNAL_DB=mysql            # or "memory" for a throwaway store
    MYSQL_HOST=127.0.0.1
    MYSQL_PORT=3306
    MYSQL_USER=root
    MYSQL_PASSWORD=
    MYSQL_DATABASE=fortiva
    ```
    For MySQL, create the `fortiva` database and load `db/internal-schema.sql`.

3. **Run the development server**:
   ```bash
   npm run dev
   ```
   Site runs on `http://localhost:9002` (`/en`, `/ar`).

## Deployment

cPanel/Passenger via `server.js` (startup file), GitHub Actions workflows in
`.github/workflows/`, and `DEPLOY_CPANEL.md`. Mirror the app root, domain,
and mailbox in cPanel at go-live. See `PROJECT.md` for the full project record.
