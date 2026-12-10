// Signed public billing document links (Phase 10).
// Token format: <kind>.<id>.<expiresAtMs>.<hmacHex> — kind is 'q' (quotation)
// or 'i' (invoice). Public URLs never contain sequential document numbers.

import { createHmac, timingSafeEqual } from 'crypto';

export type BillingTokenKind = 'q' | 'i';

function secret(): string {
  return (
    process.env.BILLING_LINK_SECRET ||
    process.env.ADMIN_SESSION_SECRET ||
    'fortiva-dev-billing-secret-change-in-production'
  );
}

function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('hex');
}

export function createBillingToken(kind: BillingTokenKind, id: string, ttlMs = 30 * 24 * 3600_000): string {
  const exp = Date.now() + ttlMs;
  const payload = `${kind}.${id}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyBillingToken(
  token: string,
): { kind: BillingTokenKind; id: string } | null {
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [kind, id, expRaw, mac] = parts;
  if (kind !== 'q' && kind !== 'i') return null;
  if (!id || !/^\d+$/.test(expRaw)) return null;
  if (Number(expRaw) < Date.now()) return null;
  const expected = sign(`${kind}.${id}.${expRaw}`);
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return { kind, id };
}

export function publicDocumentUrl(locale: string, token: string): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || 'https://fortivaservice.com').replace(/\/$/, '');
  return `${base}/${locale}/track/document/${token}`;
}
