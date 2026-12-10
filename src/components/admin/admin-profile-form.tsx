'use client';

import { useActionState, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { changeOwnPasswordAction } from '@/app/[locale]/admin/(panel)/users/actions';
import type { UsersActionState } from '@/app/[locale]/admin/(panel)/users/actions';

const IDLE: UsersActionState = { status: 'idle' };

export function AdminProfileForm({ forced }: { forced: boolean }) {
  const t = useTranslations('Admin.users');
  const router = useRouter();
  const [state, action, pending] = useActionState(changeOwnPasswordAction, IDLE);
  const handled = useRef<UsersActionState | null>(null);

  useEffect(() => {
    if (state.status === 'success' && handled.current !== state) {
      handled.current = state;
      // Session version was bumped — return to login with the new password.
      router.replace('/en/admin/login');
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={action} className="space-y-4 rounded-lg border bg-card p-4">
      <h2 className="font-headline font-semibold">{t('profile.changePassword')}</h2>
      {forced && (
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
          {t('profile.forcedHint')}
        </p>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="profile-current">{t('profile.currentPassword')}</Label>
        <Input id="profile-current" name="currentPassword" type="password" required autoComplete="current-password" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="profile-new">{t('profile.newPassword')}</Label>
        <Input id="profile-new" name="newPassword" type="password" required autoComplete="new-password" />
        <p className="text-xs text-muted-foreground">{t('profile.passwordHint')}</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="profile-confirm">{t('profile.confirmPassword')}</Label>
        <Input id="profile-confirm" name="confirmPassword" type="password" required autoComplete="new-password" />
      </div>
      {state.status === 'error' && (
        <p className="text-sm text-destructive">{t(`errors.${state.reason}`)}</p>
      )}
      {state.status === 'success' && (
        <p className="text-sm text-emerald-600">{t('profile.changedRedirect')}</p>
      )}
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {t('profile.changePassword')}
      </Button>
    </form>
  );
}
