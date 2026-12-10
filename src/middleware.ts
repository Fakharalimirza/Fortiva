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
];

function resolvePublicRedirect(pathname: string): string | null {
  const exact = PUBLIC_REDIRECTS[pathname];
  if (exact) return exact;
  for (const prefix of PUBLIC_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return `/en${pathname === prefix ? '' : pathname}`;
    }
  }
  return null;
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const admin = findAdminArea(pathname);
  if (!admin) {
    const redirectTo = resolvePublicRedirect(pathname);
    if (redirectTo) {
      const url = req.nextUrl.clone();
      url.pathname = redirectTo;
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }
  const isLogin = admin.rest[0] === 'login';
  if (isLogin) return NextResponse.next();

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

  // Full HMAC verification is enforced server-side in getAdminSession().
  // The edge gate here only keeps unauthenticated traffic out early; requests
  // that pass it are still validated authoritatively when the session is read.
  return NextResponse.next();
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
