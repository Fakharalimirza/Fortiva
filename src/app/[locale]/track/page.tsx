import { Suspense } from 'react';
import { Metadata } from 'next';
import TrackLookup from '@/components/track-lookup';
import { Skeleton } from '@/components/ui/skeleton';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';

type Props = {
  params: Promise<{ locale: string }>;
};

export function generateStaticParams() {
  return [{ locale: 'en' }, { locale: 'ar' }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  unstable_setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'TrackPage' });

  return {
    title: t('title'),
    description: t('subtitle'),
  };
}

export default async function TrackPage({ params }: Props) {
  const { locale } = await params;
  unstable_setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'TrackPage' });

  return (
    <div className="container py-16">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-10">
          <h1 className="text-4xl md:text-5xl font-bold font-headline text-emerald-950 dark:text-primary">{t('title')}</h1>
          <p className="text-lg text-muted-foreground mt-4">
            {t('subtitle')}
          </p>
        </div>

        <Suspense fallback={<Skeleton className="h-14 w-full rounded-full" />}>
          <TrackLookup />
        </Suspense>
      </div>
    </div>
  );
}
