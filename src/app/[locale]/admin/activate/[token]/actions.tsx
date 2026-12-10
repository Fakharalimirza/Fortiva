'use server';

import { activateUser } from '@/lib/internal/user-service';
import { isStrongPassword } from '@/lib/internal/auth-password';

export type SetPasswordState =
  | { status: 'idle' }
  | { status: 'success' }
  | { status: 'error'; reason: 'invalid_token' | 'expired' | 'validation' | 'mismatch' };

export async function activateAction(
  _prev: SetPasswordState,
  formData: FormData,
): Promise<SetPasswordState> {
  const password = String(formData.get('password') ?? '');
  const confirm = String(formData.get('confirmPassword') ?? '');
  if (!isStrongPassword(password)) return { status: 'error', reason: 'validation' };
  if (password !== confirm) return { status: 'error', reason: 'mismatch' };
  const result = await activateUser(String(formData.get('token') ?? ''), password);
  if (!result.ok) return { status: 'error', reason: result.reason === 'not_found' ? 'invalid_token' : result.reason };
  return { status: 'success' };
}
