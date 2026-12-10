// Internal admin session handling (Phase 2; Phase 14 DB-backed users + RBAC).
// Server-only helpers: read/write the admin session cookie, resolve the
// signed-in user from the users table, and enforce permissions.
// Middleware remains an edge gate (cookie presence + must-change redirect);
// these guards are the authoritative checks for every page/action.

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createSessionToken, verifySessionToken } from './auth-token';
import { hasPermission, type Permission, type UserRole } from './users';
import {
  authenticate,
  ensureBootstrapSuperAdmin,
  envAdminEmail,
  getUserByEmail,
  getUserById,
} from './user-service';
import type { InternalUser } from './users';

const SESSION_COOKIE = 'fortiva_admin_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const DEFAULT_SESSION_SECRET = 'fortiva-admin-dev-secret';

function getSessionSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || DEFAULT_SESSION_SECRET;
}

export type SessionUser = {
  /** InternalUser id, or 'env-admin' for the pre-bootstrap fallback. */
  id: string;
  email: string;
  name: string;
  role: UserRole;
  mustChangePassword: boolean;
};

function toSessionUser(user: InternalUser): SessionUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
}

export async function getAdminSession(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await verifySessionToken(token, getSessionSecret());
  if (!session) return null;

  try {
    if (session.sv !== undefined) {
      // Phase 14 token: resolve by user id, enforce status + session version.
      const user = await getUserById(session.sub);
      if (!user || user.status !== 'active') return null;
      if (user.sessionVersion !== session.sv) return null;
      return toSessionUser(user);
    }

    // Legacy token (sub = email, pre-Phase-14): resolve by email when the
    // seeded user exists; otherwise fall back to the env super admin while
    // the users table is still empty (bootstrap window).
    const byEmail = await getUserByEmail(session.sub);
    if (byEmail) {
      if (byEmail.status !== 'active') return null;
      return toSessionUser(byEmail);
    }
    const seeded = await ensureBootstrapSuperAdmin();
    if (seeded && session.sub === seeded.email) return toSessionUser(seeded);
    if (!seeded && session.sub === envAdminEmail()) {
      return {
        id: 'env-admin',
        email: session.sub,
        name: 'Super Admin',
        role: 'super_admin',
        mustChangePassword: false,
      };
    }
    return null;
  } catch (error) {
    console.error('[auth] session resolution failed', error);
    return null;
  }
}

/** Back-compat boolean check used by API routes. */
export async function hasPermissionSession(permission: Permission): Promise<SessionUser | null> {
  const user = await getAdminSession();
  if (!user) return null;
  return hasPermission(user.role, permission) ? user : null;
}

export async function setAdminSession(user: InternalUser): Promise<void> {
  const token = await createSessionToken(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      sv: user.sessionVersion,
      mcp: user.mustChangePassword,
    },
    getSessionSecret(),
  );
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
): Promise<{ ok: boolean; user: InternalUser | null; error?: string }> {
  const user = await authenticate(email, password);
  if (!user) return { ok: false, user: null, error: 'Invalid email or password.' };
  return { ok: true, user };
}

export async function requireAdmin(): Promise<SessionUser> {
  const session = await getAdminSession();
  if (!session) {
    redirect('/en/admin/login');
  }
  return session;
}

/**
 * Page guard: signed-in + permission + forced-password-change handling.
 * Pages pass their locale for the no-access redirect.
 */
export async function requirePermission(permission: Permission, locale: string): Promise<SessionUser> {
  const session = await requireAdmin();
  if (session.mustChangePassword) {
    redirect(`/${locale}/admin/profile?force=1`);
  }
  if (!hasPermission(session.role, permission)) {
    redirect(`/${locale}/admin/no-access`);
  }
  return session;
}

/**
 * Page-level assertion after requireAdmin(): forced password change first,
 * then permission. Throws via redirect() — call after locale is known.
 */
export function assertPermission(user: SessionUser, permission: Permission, locale: string): void {
  if (user.mustChangePassword) {
    redirect(`/${locale}/admin/profile?force=1`);
  }
  if (!hasPermission(user.role, permission)) {
    redirect(`/${locale}/admin/no-access`);
  }
}

export function assertAnyPermission(user: SessionUser, permissions: Permission[], locale: string): void {
  if (user.mustChangePassword) {
    redirect(`/${locale}/admin/profile?force=1`);
  }
  if (!permissions.some((p) => hasPermission(user.role, p))) {
    redirect(`/${locale}/admin/no-access`);
  }
}

/** Action guard: returns the session user or null (actions map null to their error state). */
export async function requirePermissionForAction(permission: Permission): Promise<SessionUser | null> {
  const session = await getAdminSession();
  if (!session || session.mustChangePassword) return null;
  return hasPermission(session.role, permission) ? session : null;
}
