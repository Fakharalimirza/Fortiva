---
description: Pre-deploy check for cPanel Passenger (build, restart, health, env parity)
---

1. Read `server.js`, `.cpanel.yml`, `.htaccess`, `DEPLOY_CPANEL.md`, `.env.example`, `.github/workflows/deploy.yml`.
2. Verify: `package.json` `start` → `node server.js`, `engines.node` matches the cPanel Node version, `next.config.ts` ignores build errors + eslint; `.cpanel.yml` runs `npm ci → npm run build → touch tmp/restart.txt`; app root `/home/<user>/fortivaservice` consistent everywhere.
3. Verify env parity: every `process.env.*` used in `src/lib/mailer.ts` + `src/lib/internal/*` exists in both `.env.example` and the cPanel env table in `DEPLOY_CPANEL.md`. Flag secrets that must NOT be committed.
4. Run `npm run typecheck` and `npm run build`. On success remind: `mkdir -p tmp && touch tmp/restart.txt`, then `curl -I https://fortivaservice.com/en` + `/ar`.

Report: build output tail, env gaps, and go/no-go for push to main.
