import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { requireAdmin } from '@/lib/internal/auth';
import { Button } from '@/components/ui/button';

type PageProps = { params: Promise<{ locale: string }> };

export default async function AdminNoAccessPage({ params }: PageProps) {
  await requireAdmin();
  const { locale } = await params;
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.noAccess');

  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <ShieldAlert className="h-7 w-7" aria-hidden />
      </span>
      <h1 className="mt-4 font-headline text-2xl font-bold">{t('title')}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t('desc')}</p>
      <Button asChild className="mt-6">
        <Link href={`/${locale}/admin`}>{t('backDashboard')}</Link>
      </Button>
    </div>
  );
}
