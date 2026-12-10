'use server';

import { redirect } from 'next/navigation';
import { clearAdminSession, setAdminSession, verifyAdminCredentials } from '@/lib/internal/auth';
import { safeAdminNextPath } from '@/lib/admin-routes';

export type AdminSignInState = { ok: boolean; error?: string };

export async function adminSignIn(
  state: AdminSignInState,
  formData: FormData,
): Promise<AdminSignInState> {
  const email = String(formData.get('email') || '').trim().toLowerCase();
  const password = String(formData.get('password') || '');
  const next = formData.get('next');

  const result = await verifyAdminCredentials(email, password);
  if (!result.ok || !result.user) {
    return { ok: false, error: result.error };
  }

  await setAdminSession(result.user);
  // Bootstrap accounts must set a real password first (Phase 14).
  if (result.user.mustChangePassword) {
    const locale = typeof next === 'string' && next.startsWith('/ar/') ? 'ar' : 'en';
    redirect(`/${locale}/admin/profile?force=1`);
  }
  // Only same-site admin page paths are accepted; anything else falls back to the dashboard.
  redirect(safeAdminNextPath(typeof next === 'string' ? next : undefined) ?? '/en/admin');
}

export async function adminSignOut(): Promise<void> {
  await clearAdminSession();
  redirect('/en/admin/login');
}
