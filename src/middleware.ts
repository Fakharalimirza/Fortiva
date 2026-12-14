import { NextResponse, type NextRequest } from 'next/server';

const SESSION_COOKIE = 'fortiva_admin_session';

type AdminArea = { locale: string; rest: string[] } | null;

function findAdminArea(pathname: string): AdminArea {
  const segments = pathname.split('/').filter(Boolean);
  const first = segments[0];
  const second = segments[1];
  if ((first === 'en' || first === 'ar') && second === 'admin') {
    return { locale: first, rest: segments.slice(2) };
  }
  return null;
}

// Unprefixed public paths (localePrefix: "always" means only /en, /ar, /en/... are valid).
// Redirect them to the default English locale so nav links like `/services` work.
const PUBLIC_REDIRECTS: Record<string, string> = {
  '/': '/en',
  '/about': '/en/about',
  '/contact': '/en/contact',
  '/booking': '/en/booking',
  '/track': '/en/track',
  '/services': '/en/services',
  '/privacy-policy': '/en/privacy-policy',
  '/terms-and-conditions': '/en/terms-and-conditions',
};

const PUBLIC_PREFIXES = [
  '/services',
  '/booking',
  '/track',
  '/about',
  '/contact',
  '/privacy-policy',
  '/terms-and-conditions',
  // `/admin` → `/en/admin` (then the admin gate below runs on the locale path).
  '/admin',
];

function resolvePublicRedirect(pathname: string): string | null {
  const exact = PUBLIC_REDIRECTS[pathname];
  if (exact) return exact;
  for (const prefix of PUBLIC_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return `/en${pathname}`;
    }
  }
  return null;
}

const PUBLIC_ADMIN_SEGMENTS = ['login', 'activate', 'reset-password'];

function decodePayload(token: string): Record<string, unknown> | null {
  try {
    const [payload] = token.split('.');
    const b64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    return JSON.parse(atob(padded)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // Expose the path to server guards (profile/no-access routing decisions).
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-pathname', pathname);
  const withPath = (res: NextResponse) => res;

  const admin = findAdminArea(pathname);
  if (!admin) {
    const redirectTo = resolvePublicRedirect(pathname);
    if (redirectTo) {
      const url = req.nextUrl.clone();
      url.pathname = redirectTo;
      return NextResponse.redirect(url);
    }
    return withPath(NextResponse.next({ request: { headers: requestHeaders } }));
  }
  if (PUBLIC_ADMIN_SEGMENTS.includes(admin.rest[0])) {
    return withPath(NextResponse.next({ request: { headers: requestHeaders } }));
  }

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    // API routes answer with JSON 401 (no HTML login redirect for programmatic clients).
    if (admin.rest[0] === 'api') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const url = req.nextUrl.clone();
    url.pathname = `/${admin.locale}/admin/login`;
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }

  // Forced password change (bootstrap/reset): keep the user on Profile until
  // they set a real password. Payload is UNVERIFIED here (edge UX gate only);
  // getAdminSession() enforces signature + DB state authoritatively.
  const payload = decodePayload(token);
  if (payload?.mcp === 1 && admin.rest[0] !== 'profile' && admin.rest[0] !== 'api') {
    const url = req.nextUrl.clone();
    url.pathname = `/${admin.locale}/admin/profile`;
    url.search = '?force=1';
    return NextResponse.redirect(url);
  }

  // Full HMAC verification is enforced server-side in getAdminSession().
  // The edge gate here only keeps unauthenticated traffic out early; requests
  // that pass it are still validated authoritatively when the session is read.
  return withPath(NextResponse.next({ request: { headers: requestHeaders } }));
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/en/admin/:path*',
    '/ar/admin/:path*',
    '/',
    '/about',
    '/contact',
    '/booking',
    '/track',
    '/services',
    '/services/:path*',
    '/privacy-policy',
    '/terms-and-conditions',
  ],
};
