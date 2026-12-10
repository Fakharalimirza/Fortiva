'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin, requirePermissionForAction } from '@/lib/internal/auth';
import {
  adminResetUserPassword,
  changeOwnPassword,
  inviteUser,
  setUserRole,
  setUserStatus,
} from '@/lib/internal/user-service';
import { isStrongPassword } from '@/lib/internal/auth-password';
import { USER_ROLES, type UserRole } from '@/lib/internal/users';

export type UsersActionState =
  | { status: 'idle' }
  | { status: 'success' }
  | {
      status: 'error';
      reason: 'validation' | 'not_found' | 'email_taken' | 'last_super_admin' | 'forbidden' | 'failed';
    };

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();

function revalidateUsers() {
  revalidatePath('/en/admin/users', 'page');
  revalidatePath('/ar/admin/users', 'page');
  revalidatePath('/en/admin/leads', 'layout');
  revalidatePath('/ar/admin/leads', 'layout');
}

export async function inviteUserAction(
  _prev: UsersActionState,
  formData: FormData,
): Promise<UsersActionState> {
  const session = await requirePermissionForAction('users.manage');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const roleRaw = str(formData, 'role');
  const role = (USER_ROLES as readonly string[]).includes(roleRaw) ? (roleRaw as UserRole) : 'viewer';
  const result = await inviteUser({
    name: str(formData, 'name'),
    email: str(formData, 'email'),
    role,
    actorEmail: session.email,
    locale: str(formData, 'locale') || undefined,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateUsers();
  return { status: 'success' };
}

export async function setUserRoleAction(
  _prev: UsersActionState,
  formData: FormData,
): Promise<UsersActionState> {
  const session = await requirePermissionForAction('users.manage');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const roleRaw = str(formData, 'role');
  if (!(USER_ROLES as readonly string[]).includes(roleRaw)) return { status: 'error', reason: 'validation' };
  const result = await setUserRole({ userId: str(formData, 'userId'), role: roleRaw as UserRole, actorEmail: session.email });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateUsers();
  return { status: 'success' };
}

export async function setUserStatusAction(
  _prev: UsersActionState,
  formData: FormData,
): Promise<UsersActionState> {
  const session = await requirePermissionForAction('users.manage');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const status = str(formData, 'status') === 'disabled' ? 'disabled' : 'active';
  const result = await setUserStatus({ userId: str(formData, 'userId'), status, actorEmail: session.email });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateUsers();
  return { status: 'success' };
}

export async function adminResetPasswordAction(
  _prev: UsersActionState,
  formData: FormData,
): Promise<UsersActionState> {
  const session = await requirePermissionForAction('users.manage');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await adminResetUserPassword({
    userId: str(formData, 'userId'),
    actorEmail: session.email,
    locale: str(formData, 'locale') || undefined,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateUsers();
  return { status: 'success' };
}

export async function changeOwnPasswordAction(
  _prev: UsersActionState,
  formData: FormData,
): Promise<UsersActionState> {
  const session = await requireAdmin();
  const newPassword = String(formData.get('newPassword') ?? '');
  const confirm = String(formData.get('confirmPassword') ?? '');
  if (!isStrongPassword(newPassword) || newPassword !== confirm) {
    return { status: 'error', reason: 'validation' };
  }
  if (session.id === 'env-admin') return { status: 'error', reason: 'failed' };
  const result = await changeOwnPassword({
    userId: session.id,
    currentPassword: String(formData.get('currentPassword') ?? ''),
    newPassword,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  // Session version bumped in the service — the browser must sign in again
  // with the new password (handled by the client redirect to login).
  revalidatePath('/en/admin/profile', 'page');
  revalidatePath('/ar/admin/profile', 'page');
  return { status: 'success' };
}
