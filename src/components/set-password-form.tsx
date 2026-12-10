'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { activateAction, type SetPasswordState } from '@/app/[locale]/admin/activate/[token]/actions';
import { resetAction } from '@/app/[locale]/admin/reset-password/[token]/actions';

const IDLE: SetPasswordState = { status: 'idle' };

export function SetPasswordForm({ token, purpose }: { token: string; purpose: 'activate' | 'reset' }) {
  const t = useTranslations('Admin.account');
  const locale = useLocale();
  const [state, action, pending] = useActionState(purpose === 'activate' ? activateAction : resetAction, IDLE);

  if (state.status === 'success') {
    return (
      <div className="space-y-4 rounded-2xl border bg-card p-8 text-center shadow-md">
        <h2 className="font-headline text-xl font-bold">{t('doneTitle')}</h2>
        <p className="text-sm text-muted-foreground">{t('doneDesc')}</p>
        <Button asChild className="rounded-full">
          <Link href={`/${locale}/admin/login`}>{t('goLogin')}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4 rounded-2xl border bg-card p-6 shadow-md md:p-8">
      <input type="hidden" name="token" value={token} />
      <div className="space-y-1.5">
        <Label htmlFor="set-new">{t('newPassword')}</Label>
        <Input id="set-new" name="password" type="password" required autoComplete="new-password" />
        <p className="text-xs text-muted-foreground">{t('passwordHint')}</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="set-confirm">{t('confirmPassword')}</Label>
        <Input id="set-confirm" name="confirmPassword" type="password" required autoComplete="new-password" />
      </div>
      {state.status === 'error' && (
        <p role="alert" className="text-sm text-destructive">{t(`errors.${state.reason}`)}</p>
      )}
      <Button type="submit" size="lg" className="w-full rounded-full min-h-[52px]" disabled={pending}>
        {pending && <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden />}
        {t('submit')}
      </Button>
    </form>
  );
}
