# Fortiva Conveniencer Documents Clearing Services — Website

A modern, localized (English/Arabic) website for Fortiva Conveniencer
Documents Clearing Services EST. (Trade License No. 1653193, Dubai).
Service requests create an ERPNext Customer + Issue with tracking reference
(`ISS-…`, lookup at `/track`); contact messages create an ERPNext Lead;
email notifications are best-effort via SMTP (never fatal).

## Tech Stack

- **Framework**: Next.js 15 (App Router)
- **Styling**: Tailwind CSS & ShadCN UI
- **Localization**: next-intl (en/ar, RTL)
- **Email**: Nodemailer (SMTP) + react-email templates
- **Admin/ERP**: ERPNext v16 (self-hosted, REST bridge in `src/lib/erpnext.ts`)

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
    # Optional — ERPNext bridge (leave unset to run without ERPNext; emails still work):
    # ERPNEXT_URL=https://erp.your-domain.com
    # ERPNEXT_API_KEY=your-integration-user-api-key
    # ERPNEXT_API_SECRET=your-integration-user-api-secret
    # ERPNEXT_COMPANY=Fortiva Documents Clearing Services EST.
    ```

3. **Run the development server**:
   ```bash
   npm run dev
   ```
   Site runs on `http://localhost:9002` (`/en`, `/ar`).

## Deployment

cPanel/Passenger via `server.js` (startup file), GitHub Actions workflows in
`.github/workflows/`, and `DEPLOY_CPANEL.md`. Mirror the app root, domain,
and mailbox in cPanel at go-live. See `PROJECT.md` for the full project record.
