'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { adminSignIn, type AdminSignInState } from './actions';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';

const INITIAL_STATE: AdminSignInState = { ok: false };

export function AdminLoginForm({ next }: { next: string | null }) {
  const t = useTranslations('Admin.login');
  const locale = useLocale();
  const [state, formAction, pending] = useActionState<AdminSignInState, FormData>(
    adminSignIn,
    INITIAL_STATE,
  );
  // Controlled fields: React 19 resets the form after every form action, which
  // would wipe uncontrolled inputs and leave the required email empty — the
  // browser then silently refuses the next submission (constraint validation).
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // After signing in, return to the page that was originally requested (same locale),
  // or to the dashboard of the locale this login page is shown in.
  const destination = next ?? `/${locale}/admin`;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="items-center text-center">
          <span
            aria-hidden
            className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-xl font-extrabold text-primary-foreground shadow-sm"
          >
            F
          </span>
          <CardTitle className="font-headline text-2xl font-bold tracking-normal">
            {t('title')}
          </CardTitle>
          <CardDescription>{t('subtitle')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="space-y-4">
            <input type="hidden" name="next" value={destination} />
            <div className="space-y-1.5">
              <label htmlFor="admin-email" className="block text-sm font-medium">
                {t('email')}
              </label>
              <Input
                id="admin-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="admin-password" className="block text-sm font-medium">
                {t('password')}
              </label>
              <Input
                id="admin-password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            <Button
              type="submit"
              disabled={pending}
              className="w-full transform-none hover:translate-y-0 hover:shadow-none"
            >
              {pending ? t('signingIn') : t('signIn')}
            </Button>
            {state.error ? (
              <p role="alert" className="text-sm text-destructive">
                {t('invalidCredentials')}
              </p>
            ) : null}
          </form>
        </CardContent>
      </Card>
      <Link
        href={`/${locale}`}
        className="text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        {t('backToWebsite')}
      </Link>
    </div>
  );
}
