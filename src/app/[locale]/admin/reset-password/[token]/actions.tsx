'use server';

import { resetPasswordWithToken } from '@/lib/internal/user-service';
import { isStrongPassword } from '@/lib/internal/auth-password';
import type { SetPasswordState } from '@/app/[locale]/admin/activate/[token]/actions';

export type { SetPasswordState } from '@/app/[locale]/admin/activate/[token]/actions';

export async function resetAction(
  _prev: SetPasswordState,
  formData: FormData,
): Promise<SetPasswordState> {
  const password = String(formData.get('password') ?? '');
  const confirm = String(formData.get('confirmPassword') ?? '');
  if (!isStrongPassword(password)) return { status: 'error', reason: 'validation' };
  if (password !== confirm) return { status: 'error', reason: 'mismatch' };
  const result = await resetPasswordWithToken(String(formData.get('token') ?? ''), password);
  if (!result.ok) return { status: 'error', reason: result.reason === 'not_found' ? 'invalid_token' : result.reason };
  return { status: 'success' };
}
