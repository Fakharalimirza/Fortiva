// Session token helpers (Web Crypto HMAC-SHA256).
// Edge-safe: uses the global Web Crypto API and btoa/atob (available in both
// Edge middleware and Node), so the same code runs in middleware and server actions.

const encoder = new TextEncoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(value: string): Uint8Array {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function importKey(secret: string) {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

async function sign(secret: string, data: string): Promise<string> {
  const key = await importKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return bytesToBase64Url(new Uint8Array(signature));
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export interface SessionTokenPayload {
  /** v2: user id. Legacy (pre-Phase-14) tokens: the admin email. */
  sub: string;
  exp: number;
  /** v2 fields (absent on legacy tokens). */
  email?: string;
  role?: string;
  /** Session version — bumped on password change/disable to revoke sessions. */
  sv?: number;
  /** must_change_password flag, mirrored for the edge middleware redirect. */
  mcp?: number;
}

export async function createSessionToken(
  subject: string | { sub: string; email: string; role: string; sv: number; mcp?: boolean },
  secret: string,
  ttlMs = 8 * 60 * 60 * 1000,
): Promise<string> {
  const exp = Date.now() + ttlMs;
  const body =
    typeof subject === 'string'
      ? { sub: subject, exp }
      : {
          sub: subject.sub,
          email: subject.email,
          role: subject.role,
          sv: subject.sv,
          mcp: subject.mcp ? 1 : 0,
          exp,
        };
  const payload = bytesToBase64Url(encoder.encode(JSON.stringify(body)));
  const signature = await sign(secret, payload);
  return `${payload}.${signature}`;
}

export async function verifySessionToken(
  token: string,
  secret: string,
): Promise<SessionTokenPayload | null> {
  const dot = token.indexOf('.');
  if (dot < 0) return null;
  const payload = token.slice(0, dot);
  const signature = token.slice(dot + 1);

  const expectedSignature = await sign(secret, payload);
  const expectedBytes = base64UrlToBytes(expectedSignature);
  const actualBytes = base64UrlToBytes(signature);
  if (expectedBytes.length !== actualBytes.length) return null;
  if (!timingSafeEqualBytes(expectedBytes, actualBytes)) return null;

  try {
    const parsed = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload))) as SessionTokenPayload;
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return {
      sub: String(parsed.sub),
      exp: parsed.exp,
      email: parsed.email ? String(parsed.email) : undefined,
      role: parsed.role ? String(parsed.role) : undefined,
      sv: typeof parsed.sv === 'number' ? parsed.sv : undefined,
      mcp: typeof parsed.mcp === 'number' ? parsed.mcp : undefined,
    };
  } catch {
    return null;
  }
}
