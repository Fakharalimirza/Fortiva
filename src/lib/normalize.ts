// Pure identity-normalization helpers shared by the booking flow, the admin
// forms and the repository. No server-only imports: safe to unit test directly.

/** Characters people type between digits that carry no meaning. */
const SEPARATORS = /[\s\-().]/g;

/**
 * Canonical phone form: `+` followed by digits only (E.164 style), e.g.
 * `+971501234567`. Handles the shapes UAE customers actually type:
 *
 *   "050 123 4567"   -> +971501234567   (local, leading 0)
 *   "00971501234567" -> +971501234567   (international 00 prefix)
 *   "+971 50 123"    -> +971501234567   (already canonical)
 *   "971501234567"   -> +971501234567   (bare country code)
 *   "501234567"      -> +971501234567   (bare 9-digit mobile)
 *
 * Anything else is returned best-effort with separators stripped — callers
 * validate the result, this function never throws.
 */
export function normalizePhone(raw: string): string {
  const cleaned = raw.trim().replace(SEPARATORS, '');
  if (!cleaned) return '';

  const hasPlus = cleaned.startsWith('+');
  let digits = cleaned.slice(hasPlus ? 1 : 0);
  // "00" is the spoken form of the international prefix.
  digits = digits.replace(/^00/, '');

  if (!/^\d+$/.test(digits)) {
    // Contains letters or symbols — return the best-effort form; validation
    // (isValidNormalizedPhone) will reject it downstream.
    return hasPlus ? `+${digits}` : cleaned;
  }

  if (!hasPlus) {
    if (digits.startsWith('0')) {
      // UAE local format: 0 + 9 digits (mobile 05x / landline 04x...).
      digits = `971${digits.slice(1)}`;
    } else if (digits.length === 9 && digits.startsWith('5')) {
      // Bare mobile without the trunk zero: 501234567.
      digits = `971${digits}`;
    }
    // "971..." and any other international number keep their digits as-is.
  }

  return `+${digits}`;
}

/** True when a value is a plausibly valid international number (8–15 digits after +). */
export function isValidNormalizedPhone(value: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(value);
}

/**
 * Canonical person name for matching: trimmed, whitespace-collapsed, lowercased.
 * Used by the booking flow so "Fakhar  Mirza" and "fakhar mirza" match.
 */
export function normalizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Canonical email for storage: trimmed + lowercased. */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}
