// Admin route helpers shared by the public layout chrome and the admin sign-in flow.

const ADMIN_PREFIXES = ['/en/admin', '/ar/admin', '/admin'];

export function isAdminPath(pathname: string | null): boolean {
  if (!pathname) return false;
  const path = pathname.split('?')[0];
  if (path === '/admin') return true;
  return ADMIN_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
}

// Only "/en/admin" or "/ar/admin" page paths (no query string, no external
// URLs, no login page) may be used as a post-sign-in destination.
const ADMIN_NEXT_PATTERN = /^\/(en|ar)\/admin(?:\/[A-Za-z0-9_-]+)*$/;

export function safeAdminNextPath(value: string | string[] | undefined): string | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate || candidate.includes('/login')) return null;
  return ADMIN_NEXT_PATTERN.test(candidate) ? candidate : null;
}
