import { notFound } from 'next/navigation';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { peekUserToken } from '@/lib/internal/user-service';
import { SetPasswordForm } from '@/components/set-password-form';

type PageProps = { params: Promise<{ locale: string; token: string }> };

export default async function ActivateAccountPage({ params }: PageProps) {
  const { locale, token } = await params;
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.account');

  const user = await peekUserToken(token, 'activate');
  if (!user) notFound();

  return (
    <div className="container max-w-md py-12 md:py-16">
      <div className="mb-6 text-center">
        <h1 className="font-headline text-2xl font-bold">{t('activateTitle')}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t('activateDesc', { name: user.name })}</p>
      </div>
      <SetPasswordForm token={token} purpose="activate" />
    </div>
  );
}
