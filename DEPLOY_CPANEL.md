# Deploy fortivaservice.com to cPanel via Git Version Control

**Domain:** `fortivaservice.com` (DNS at Hostinger; mail via Hostinger `mx1/mx2.hostinger.com`)
**Repo:** Fortiva website repo (fresh repo — history from the old project was not carried over)
**Strategy:** Git VC + Setup Node.js App (Passenger).

> Mirror every path below in cPanel when (re)creating the app — the files in
> this repo (`server.js`, `.cpanel.yml`, `.htaccess`, `.github/workflows/deploy.yml`)
> already use the `fortivaservice` names.

---

## 1. Repo Layout Relevant to Deploy

* `server.js:1` — Passenger entry point (`node server.js`) that runs Next on the `PORT` injected by cPanel.
* `package.json` — `start` → `node server.js`, `engines.node >=20` (cPanel runs Node 20).
* `.cpanel.yml:1` — Git VC deployment tasks: `npm ci` → `npm run build` → `touch tmp/restart.txt`.
* `.htaccess` — Passenger paths (`/home/<user>/fortivaservice`) + env placeholders (set real secrets in cPanel UI, never commit them).

---

## 2. cPanel — Git Version Control Setup (One-Time)

1. **cPanel > Git Version Control > Create**
   * Clone URL: your new Fortiva repo URL (HTTPS or SSH with a Deploy Key)
   * Repository Path: `/home/<cpanel-user>/fortivaservice`
   * Repository Name: `fortivaservice`
   * **Do not** clone into `public_html` — Node app runs outside `public_html`.

2. **Verify clone:** `Manage > Pull` should show `main` branch. Keep `.cpanel.yml` at repo root.

3. **Webhook (optional auto-deploy):** cPanel shows a webhook URL — add to GitHub > Settings > Webhooks so `git push` auto-triggers Pull + build.

---

## 3. Setup Node.js Application (One-Time)

**cPanel > Setup Node.js App > Create Application**

| Field | Value |
|-------|-------|
| Node.js Version | `20.x` |
| Application Mode | `Production` |
| Application Root | `/home/<user>/fortivaservice` (**must match Git VC path**) |
| Application URL | `https://fortivaservice.com` (+ `www` second URL if addon domain) |
| Application Startup File | `server.js` |

After Create → **Environment Variables** → Add:

```
NODE_ENV=production
NEXT_PUBLIC_SITE_URL=https://fortivaservice.com
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=website-form@fortivaservice.com
SMTP_PASS=(Hostinger mailbox password)
EMAIL_FROM_ADDRESS=Fortiva Website <website-form@fortivaservice.com>
ADMIN_EMAIL_BOOKING=info@fortivaservice.com
ADMIN_EMAIL_CONTACT=info@fortivaservice.com
ADMIN_EMAIL=(bootstrap super-admin email)
ADMIN_PASSWORD=(strong password — forced change on first login)
ADMIN_SESSION_SECRET=(long random string)
INTERNAL_DB=mysql
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=(cPanel MySQL user)
MYSQL_PASSWORD=(cPanel MySQL password)
MYSQL_DATABASE=(cPanel database name)
INTERNAL_UPLOAD_DIR=/home/<user>/fortiva-uploads
```

> Create the database in cPanel > MySQL Databases and import `db/internal-schema.sql`
> (phpMyAdmin) before the first start. Without `INTERNAL_DB=mysql` the app falls back
> to an in-memory store and **loses all data on every restart**.
>
> Requires a real `website-form@fortivaservice.com` mailbox in Hostinger first —
> without it, form emails fail (submissions are still saved in the database).

---

## 4. Build & Restart

```bash
cd ~/fortivaservice
export PATH=/opt/alt/alt-nodejs20/root/usr/bin:$PATH
node --version   # 20.x
npm ci
npm run build
mkdir -p tmp && touch tmp/restart.txt   # restart Passenger
curl -I https://fortivaservice.com/en
curl -I https://fortivaservice.com/ar
```

Logs: cPanel > Setup Node.js App > Logs.

---

## 5. DNS & Mail (Hostinger)

- Website `A` record → cPanel server IP; `www` CNAME → root.
- Mail stays on Hostinger: keep `MX mx1/mx2.hostinger.com`, SPF include, DKIM from Hostinger panel. There is intentionally **no** `mail.fortivaservice.com` host — SMTP is `smtp.hostinger.com`.

---

## 6. SSL

cPanel > **SSL/TLS Status** > select domain → **Run AutoSSL**, then **Domains > Force HTTPS Redirect** ON.

---

## 7. Verification Checklist

- [ ] `/en` + `/ar` load, language switcher + RTL work
- [ ] `/en/services/*` (6 Fortiva services), `/en/track` loads
- [ ] Service-request submit → success + Lead (source `booking`) visible in `/en/admin/leads`; converting it creates an `ISS-…` request
- [ ] Contact submit → success + Lead visible in `/en/admin/leads`
- [ ] Admin login at `/en/admin/login` works and data survives an app restart (MySQL, not memory)
- [ ] Health checks in `deploy.yml` pass on push
