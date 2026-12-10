// User management service (Phase 14): bootstrap super admin, authentication,
// invites/activation, password reset, role/status administration.
// Emails (invite/reset) go through the settings-aware mailer, best-effort.

import { createHash, randomBytes, randomUUID } from 'crypto';
import { getInternalRepository } from './repository';
import { getUsersRepository, type UserTokenPurpose } from './users-repository';
import { hashPassword, isStrongPassword, verifyPassword } from './auth-password';
import { USER_ROLES, type InternalUser, type UserRole, type UserView, toUserView } from './users';
import { normalizeEmail } from '../normalize';

const users = getUsersRepository();
const auditRepo = getInternalRepository();
const now = () => new Date().toISOString();

async function audit(action: Parameters<typeof auditRepo.insertAudit>[0]['action'], actor: string, detail?: string, entityId = 'users') {
  await auditRepo.insertAudit({ entityType: 'user', entityId, action, actor, detail });
}

export function normalizeUserEmail(email: string): string {
  return normalizeEmail(email) || email.trim().toLowerCase();
}

/**
 * One-time bootstrap: when the users table is empty and env admin credentials
 * exist, seed a super_admin from them (must_change_password). Returns the
 * seeded/existing super admin or null. Safe to call on every login attempt —
 * it no-ops once any user exists.
 */
export async function ensureBootstrapSuperAdmin(): Promise<InternalUser | null> {
  const all = await users.listUsers();
  if (all.length > 0) return all.find((u) => u.role === 'super_admin') ?? null;
  const email = normalizeUserEmail((process.env.ADMIN_EMAIL || 'admin@fortivaservice.com').trim());
  const password = process.env.ADMIN_PASSWORD || '';
  if (!password) return null;
  const stamp = now();
  const user: InternalUser = {
    id: randomUUID(),
    email,
    name: 'Super Admin',
    role: 'super_admin',
    status: 'active',
    passwordHash: await hashPassword(password),
    mustChangePassword: true,
    sessionVersion: 1,
    createdBy: 'system-bootstrap',
    createdAt: stamp,
    updatedAt: stamp,
  };
  await users.putUser(user);
  await audit('user_created', 'system-bootstrap', `bootstrap super_admin ${email}`, user.id);
  return user;
}

/** Env fallback identity when the users table is still empty (pre-bootstrap). */
export function envAdminEmail(): string {
  return normalizeUserEmail((process.env.ADMIN_EMAIL || 'admin@fortivaservice.com').trim());
}

export async function authenticate(emailRaw: string, password: string): Promise<InternalUser | null> {
  await ensureBootstrapSuperAdmin();
  const email = normalizeUserEmail(emailRaw);
  const user = await users.getUserByEmail(email);
  if (!user || user.status !== 'active' || !user.passwordHash) return null;
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) return null;
  const touched: InternalUser = { ...user, lastLoginAt: now(), updatedAt: now() };
  await users.putUser(touched);
  return touched;
}

export async function getUserById(id: string): Promise<InternalUser | null> {
  return users.getUserById(id);
}

export async function getUserByEmail(email: string): Promise<InternalUser | null> {
  return users.getUserByEmail(normalizeUserEmail(email));
}

export async function listUsers(): Promise<UserView[]> {
  return (await users.listUsers()).map(toUserView);
}

export async function listActiveUserEmails(): Promise<string[]> {
  return (await users.listUsers()).filter((u) => u.status === 'active').map((u) => u.email);
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

async function issueToken(userId: string, purpose: UserTokenPurpose): Promise<string> {
  await users.invalidateUserTokens(userId, purpose);
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + 48 * 3600_000).toISOString();
  await users.putToken({
    id: randomUUID(),
    userId,
    purpose,
    tokenHash: hashToken(token),
    expiresAt: expires,
    createdAt: now(),
  });
  return token;
}

function accountUrl(locale: string, path: string, token: string): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || 'https://fortivaservice.com').replace(/\/$/, '');
  return `${base}/${locale}/admin/${path}/${token}`;
}

async function sendAccountEmail(input: {
  to: string;
  subject: string;
  heading: string;
  lines: string[];
  linkLabel: string;
  linkUrl: string;
}): Promise<boolean> {
  const { sendBillingEmail } = await import('./billing-notify');
  return sendBillingEmail(input);
}

export type InviteResult =
  | { ok: true; user: InternalUser; emailed: boolean; token: string }
  | { ok: false; reason: 'validation' | 'email_taken' | 'failed' };

export async function inviteUser(input: {
  name: string;
  email: string;
  role: UserRole;
  actorEmail: string;
  locale?: string;
}): Promise<InviteResult> {
  const email = normalizeUserEmail(input.email);
  const name = input.name.trim().slice(0, 255);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, reason: 'validation' };
  if (!(USER_ROLES as readonly string[]).includes(input.role)) return { ok: false, reason: 'validation' };
  if (await users.getUserByEmail(email)) return { ok: false, reason: 'email_taken' };

  const stamp = now();
  const user: InternalUser = {
    id: randomUUID(),
    email,
    name,
    role: input.role,
    status: 'invited',
    mustChangePassword: false,
    sessionVersion: 1,
    createdBy: input.actorEmail,
    createdAt: stamp,
    updatedAt: stamp,
  };
  await users.putUser(user);
  const token = await issueToken(user.id, 'activate');
  await audit('user_invited', input.actorEmail, `${email} (${input.role})`, user.id);
  const emailed = await sendAccountEmail({
    to: email,
    subject: 'Fortiva admin invitation — set your password',
    heading: `Welcome, ${name}`,
    lines: [
      `You have been invited to the Fortiva admin dashboard as ${input.role}.`,
      'Use the link below within 48 hours to set your password and activate your account.',
    ],
    linkLabel: 'Activate your account',
    linkUrl: accountUrl(input.locale ?? 'en', 'activate', token),
  });
  return { ok: true, user, emailed, token };
}

export type TokenRedeemResult =
  | { ok: true; user: InternalUser }
  | { ok: false; reason: 'invalid_token' | 'expired' | 'validation' | 'not_found' };

async function redeemToken(token: string, purpose: UserTokenPurpose, newPassword: string): Promise<TokenRedeemResult> {
  if (!isStrongPassword(newPassword)) return { ok: false, reason: 'validation' };
  const record = await users.getTokenByHash(hashToken(token));
  if (!record || record.purpose !== purpose) return { ok: false, reason: 'invalid_token' };
  if (record.usedAt) return { ok: false, reason: 'invalid_token' };
  if (new Date(record.expiresAt).getTime() < Date.now()) return { ok: false, reason: 'expired' };
  const user = await users.getUserById(record.userId);
  if (!user) return { ok: false, reason: 'not_found' };
  await users.markTokenUsed(record.id);
  const updated: InternalUser = {
    ...user,
    passwordHash: await hashPassword(newPassword),
    mustChangePassword: false,
    status: purpose === 'activate' ? 'active' : user.status,
    sessionVersion: user.sessionVersion + 1,
    updatedAt: now(),
  };
  await users.putUser(updated);
  return { ok: true, user: updated };
}

/** Non-consuming token check for rendering activate/reset pages. */
export async function peekUserToken(token: string, purpose: UserTokenPurpose): Promise<InternalUser | null> {
  const record = await users.getTokenByHash(hashToken(token));
  if (!record || record.purpose !== purpose || record.usedAt) return null;
  if (new Date(record.expiresAt).getTime() < Date.now()) return null;
  return users.getUserById(record.userId);
}

export async function activateUser(token: string, newPassword: string): Promise<TokenRedeemResult> {
  const result = await redeemToken(token, 'activate', newPassword);
  if (result.ok) await audit('user_activated', result.user.email, result.user.email, result.user.id);
  return result;
}

export async function resetPasswordWithToken(token: string, newPassword: string): Promise<TokenRedeemResult> {
  const result = await redeemToken(token, 'reset', newPassword);
  if (result.ok) await audit('user_password_reset', result.user.email, result.user.email, result.user.id);
  return result;
}

/** Self-service reset request: always “ok” to the caller (no account enumeration). */
export async function requestPasswordReset(emailRaw: string, locale?: string): Promise<{ ok: true; emailed: boolean }> {
  const user = await users.getUserByEmail(normalizeUserEmail(emailRaw));
  if (!user || user.status === 'disabled') return { ok: true, emailed: false };
  const token = await issueToken(user.id, 'reset');
  const emailed = await sendAccountEmail({
    to: user.email,
    subject: 'Fortiva admin — password reset',
    heading: 'Password reset',
    lines: [
      `Hi ${user.name}, use the link below within 48 hours to set a new password.`,
      'If you did not request this, you can ignore this email.',
    ],
    linkLabel: 'Reset your password',
    linkUrl: accountUrl(locale ?? 'en', 'reset-password', token),
  });
  if (emailed) await audit('user_password_reset', user.email, 'reset link sent', user.id);
  return { ok: true, emailed };
}

export type ManageUserResult =
  | { ok: true; user: InternalUser }
  | { ok: false; reason: 'not_found' | 'validation' | 'last_super_admin' | 'failed' };

async function guardLastSuperAdmin(target: InternalUser, next: Partial<InternalUser>): Promise<boolean> {
  const demoting = target.role === 'super_admin' && next.role && next.role !== 'super_admin';
  const disabling = target.role === 'super_admin' && next.status && next.status !== 'active';
  if (!demoting && !disabling) return true;
  return (await users.countActiveSuperAdmins()) > 1;
}

export async function setUserRole(input: {
  userId: string;
  role: UserRole;
  actorEmail: string;
}): Promise<ManageUserResult> {
  const target = await users.getUserById(input.userId);
  if (!target) return { ok: false, reason: 'not_found' };
  if (!(USER_ROLES as readonly string[]).includes(input.role)) return { ok: false, reason: 'validation' };
  if (!(await guardLastSuperAdmin(target, { role: input.role }))) return { ok: false, reason: 'last_super_admin' };
  const updated: InternalUser = { ...target, role: input.role, updatedAt: now() };
  await users.putUser(updated);
  await audit('user_role_changed', input.actorEmail, `${target.email} -> ${input.role}`, target.id);
  return { ok: true, user: updated };
}

export async function setUserStatus(input: {
  userId: string;
  status: 'active' | 'disabled';
  actorEmail: string;
}): Promise<ManageUserResult> {
  const target = await users.getUserById(input.userId);
  if (!target) return { ok: false, reason: 'not_found' };
  if (!(await guardLastSuperAdmin(target, { status: input.status }))) return { ok: false, reason: 'last_super_admin' };
  const updated: InternalUser = {
    ...target,
    status: input.status,
    // Disabling revokes live sessions immediately.
    sessionVersion: input.status === 'disabled' ? target.sessionVersion + 1 : target.sessionVersion,
    updatedAt: now(),
  };
  await users.putUser(updated);
  await audit(input.status === 'disabled' ? 'user_disabled' : 'user_enabled', input.actorEmail, target.email, target.id);
  return { ok: true, user: updated };
}

export async function adminResetUserPassword(input: {
  userId: string;
  actorEmail: string;
  locale?: string;
}): Promise<ManageUserResult & { emailed?: boolean }> {
  const target = await users.getUserById(input.userId);
  if (!target) return { ok: false, reason: 'not_found' };
  const token = await issueToken(target.id, 'reset');
  const updated: InternalUser = { ...target, sessionVersion: target.sessionVersion + 1, updatedAt: now() };
  await users.putUser(updated);
  const emailed = await sendAccountEmail({
    to: target.email,
    subject: 'Fortiva admin — your password was reset',
    heading: 'Password reset by administrator',
    lines: [
      `Hi ${target.name}, an administrator reset your password. Use the link below within 48 hours to set a new one.`,
      'Your existing sessions have been signed out.',
    ],
    linkLabel: 'Set a new password',
    linkUrl: accountUrl(input.locale ?? 'en', 'reset-password', token),
  });
  await audit('user_password_reset', input.actorEmail, `${target.email} (admin-issued)`, target.id);
  return { ok: true, user: updated, emailed };
}

export async function changeOwnPassword(input: {
  userId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<ManageUserResult> {
  const target = await users.getUserById(input.userId);
  if (!target) return { ok: false, reason: 'not_found' };
  if (!isStrongPassword(input.newPassword)) return { ok: false, reason: 'validation' };
  if (!target.passwordHash || !(await verifyPassword(input.currentPassword, target.passwordHash)))
    return { ok: false, reason: 'validation' };
  const updated: InternalUser = {
    ...target,
    passwordHash: await hashPassword(input.newPassword),
    mustChangePassword: false,
    sessionVersion: target.sessionVersion + 1,
    updatedAt: now(),
  };
  await users.putUser(updated);
  await audit('user_password_changed', target.email, target.email, target.id);
  return { ok: true, user: updated };
}
