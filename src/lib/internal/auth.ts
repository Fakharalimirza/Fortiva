// Internal admin session handling (Phase 2).
// Server-only helpers: read/write the admin session cookie and verify admin credentials.

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createHash, timingSafeEqual } from 'crypto';
import {
  createSessionToken,
  verifySessionToken,
} from './auth-token';

const SESSION_COOKIE = 'fortiva_admin_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const DEFAULT_ADMIN_EMAIL = 'admin@fortivaservice.com';
const DEFAULT_SESSION_SECRET = 'fortiva-admin-dev-secret';

function getAdminEmail(): string {
  return (process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
}

function getSessionSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || DEFAULT_SESSION_SECRET;
}

export async function getAdminSession(): Promise<{ email: string } | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await verifySessionToken(token, getSessionSecret());
  if (!session) return null;
  if (session.sub !== getAdminEmail()) return null;

  return { email: session.sub };
}

export async function setAdminSession(email: string): Promise<void> {
  const token = await createSessionToken(email, getSessionSecret());
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function clearAdminSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function verifyAdminCredentials(
  email: string,
  password: string,
): Promise<{ ok: boolean; error?: string }> {
  // Fail closed: without a configured password nobody can sign in.
  const configuredPassword = process.env.ADMIN_PASSWORD;
  if (!configuredPassword) return { ok: false, error: 'Invalid email or password.' };

  const expectedHash = createHash('sha256').update(configuredPassword).digest('hex');
  const actualHash = createHash('sha256').update(password).digest('hex');
  const actual = Buffer.from(actualHash, 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  const passwordOk = actual.length === expected.length && timingSafeEqual(actual, expected);
  const emailOk = email.trim().toLowerCase() === getAdminEmail();

  if (emailOk && passwordOk) return { ok: true };
  return { ok: false, error: 'Invalid email or password.' };
}

export async function requireAdmin(): Promise<{ email: string }> {
  const session = await getAdminSession();
  if (!session) {
    redirect('/en/admin/login');
  }
  return session;
}
