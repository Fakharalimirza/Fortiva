'use client';

import { useActionState, useEffect, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Loader2, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  requestReviewAction,
  type ReviewRequestActionState,
} from '@/app/[locale]/admin/(panel)/leads/actions';

const IDLE: ReviewRequestActionState = { status: 'idle' };

/** Staff “Ask for review” button (service-request feedback card). */
export function AdminReviewRequestButton({
  customerId,
  requestId,
}: {
  customerId?: string;
  requestId?: string;
}) {
  const t = useTranslations('Admin.leads');
  const locale = useLocale();
  const router = useRouter();
  const [state, action, pending] = useActionState(requestReviewAction, IDLE);
  const handledRef = useRef<ReviewRequestActionState | null>(null);

  useEffect(() => {
    if (state.status === 'success' && handledRef.current !== state) {
      handledRef.current = state;
      router.refresh();
    }
  }, [state, router]);

  return (
    <div className="space-y-1.5">
      <form action={action}>
        <input type="hidden" name="customerId" value={customerId ?? ''} />
        <input type="hidden" name="requestId" value={requestId ?? ''} />
        <input type="hidden" name="locale" value={locale} />
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Star className="h-3.5 w-3.5" aria-hidden />}
          {t('feedback.askReview')}
        </Button>
      </form>
      {state.status === 'success' && (
        <p className="text-sm text-emerald-600">
          {state.emailed ? t('feedback.requestSent') : t('feedback.requestEmailFailed')}
        </p>
      )}
      {state.status === 'error' && (
        <p className="text-sm text-destructive">
          {state.reason === 'missing_email' ? t('feedback.noEmail') : t('feedback.requestFailed')}
        </p>
      )}
    </div>
  );
}

export function ReviewStars({ rating }: { rating?: number }) {
  if (!rating) return null;
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating}/5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          aria-hidden
          className={i <= rating ? 'h-4 w-4 fill-amber-400 text-amber-400' : 'h-4 w-4 text-muted-foreground/40'}
        />
      ))}
    </span>
  );
}
