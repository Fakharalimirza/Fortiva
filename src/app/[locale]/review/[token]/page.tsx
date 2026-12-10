import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { getReviewByToken } from '@/lib/internal/review-service';
import { getInternalRepository } from '@/lib/internal/repository';
import { ReviewForm } from '@/components/review-form';
import { ReviewStars } from '@/components/admin/admin-review-request-button';

type PageProps = { params: Promise<{ locale: string; token: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { robots: { index: false, follow: false } };
}

export default async function PublicReviewPage({ params }: PageProps) {
  const { locale, token } = await params;
  unstable_setRequestLocale(locale);
  const t = await getTranslations('ReviewPage');

  const review = await getReviewByToken(token);
  if (!review) notFound();

  const [customer, request] = await Promise.all([
    getInternalRepository().getCustomer(review.customerId),
    review.requestId ? getInternalRepository().getServiceRequest(review.requestId) : Promise.resolve(null),
  ]);

  return (
    <div className="container max-w-2xl py-10 md:py-16">
      <div className="mb-6 text-center">
        <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
          {customer?.name ?? ''}
        </p>
        <h1 className="mt-1 font-headline text-3xl font-bold">{t('title')}</h1>
        <p className="mx-auto mt-2 max-w-md text-muted-foreground">
          {request ? t('subtitleRequest', { service: request.service, reference: request.reference }) : t('subtitle')}
        </p>
      </div>

      {review.status === 'submitted' ? (
        <div className="rounded-2xl border bg-card p-8 text-center shadow-md">
          <div className="flex justify-center">
            <ReviewStars rating={review.rating} />
          </div>
          <h2 className="mt-4 font-headline text-xl font-bold">{t('alreadyTitle')}</h2>
          <p className="mt-1 text-muted-foreground">{t('alreadyDesc')}</p>
          {review.comment && <p className="mx-auto mt-4 max-w-md whitespace-pre-wrap text-sm">{review.comment}</p>}
        </div>
      ) : (
        <ReviewForm token={token} />
      )}
    </div>
  );
}
