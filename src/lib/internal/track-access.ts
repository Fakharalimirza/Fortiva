// Public tracking verification (Phase 9): comments and customer actions are
// unlocked with the LAST 4 DIGITS of the phone number on the request. The
// reference alone must never reveal comments (references are sequential).
//
// The rate limiter is intentionally in-memory: cPanel runs one Node process,
// and a restart resetting the window is an accepted, documented limitation.

import { timingSafeEqual } from 'crypto';
import { normalizePhone } from '../normalize';

export const TRACK_VERIFY_WINDOW_MS = 10 * 60 * 1000;
export const TRACK_VERIFY_MAX_ATTEMPTS = 10;

type AttemptWindow = { count: number; resetAt: number };

const attempts = new Map<string, AttemptWindow>();

/** The 4 digits the customer typed, or '' when the input is not exactly 4 digits. */
export function normalizePhoneLast4(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits.length === 4 ? digits : '';
}

function lastFourDigits(phone: string): string {
  const digits = normalizePhone(phone).replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : '';
}

/** Constant-time comparison of the on-file phone's last 4 digits. */
export function phoneMatchesLast4(phone: string, last4: string): boolean {
  const expected = lastFourDigits(phone);
  const provided = normalizePhoneLast4(last4);
  if (!expected || !provided) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Returns false once the caller has used its attempt budget for this window. */
export function takeVerifyAttempt(key: string): boolean {
  const now = Date.now();
  const current = attempts.get(key);
  if (!current || current.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + TRACK_VERIFY_WINDOW_MS });
    return true;
  }
  if (current.count >= TRACK_VERIFY_MAX_ATTEMPTS) return false;
  current.count += 1;
  return true;
}

/** Test/debug helper: forget every window (used by probes). */
export function resetVerifyAttempts(): void {
  attempts.clear();
}
