'use client';

import { useActionState, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { submitReviewAction, type ReviewSubmitState } from '@/app/[locale]/review/[token]/actions';

const IDLE: ReviewSubmitState = { status: 'idle' };

export function ReviewForm({ token }: { token: string }) {
  const t = useTranslations('ReviewPage');
  const [state, action, pending] = useActionState(submitReviewAction, IDLE);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);

  if (state.status === 'success') {
    return (
      <div className="rounded-2xl border bg-card p-8 text-center shadow-md">
        <div className="flex justify-center gap-1" aria-hidden>
          {[1, 2, 3, 4, 5].map((i) => (
            <Star key={i} className="h-7 w-7 fill-amber-400 text-amber-400" />
          ))}
        </div>
        <h2 className="mt-4 font-headline text-xl font-bold">{t('thanksTitle')}</h2>
        <p className="mt-1 text-muted-foreground">{t('thanksDesc')}</p>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-6 rounded-2xl border bg-card p-6 shadow-md md:p-8">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="rating" value={rating} required />
      <div className="space-y-2 text-center">
        <Label className="text-base font-semibold">{t('ratingLabel')}</Label>
        <div className="flex justify-center gap-1" role="radiogroup" aria-label={t('ratingLabel')}>
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              aria-label={`${value}/5`}
              onClick={() => setRating(value)}
              onMouseEnter={() => setHover(value)}
              onMouseLeave={() => setHover(0)}
              className="p-1 transition-transform hover:scale-110 active:scale-95"
            >
              <Star
                className={
                  value <= (hover || rating)
                    ? 'h-9 w-9 fill-amber-400 text-amber-400'
                    : 'h-9 w-9 text-muted-foreground/40'
                }
              />
            </button>
          ))}
        </div>
        {rating > 0 && <p className="text-sm font-medium text-amber-600">{rating}/5</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="review-comment">{t('commentLabel')}</Label>
        <Textarea
          id="review-comment"
          name="comment"
          rows={4}
          maxLength={1500}
          placeholder={t('commentPlaceholder')}
        />
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">{t('recommendLabel')}</legend>
        <div className="flex gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="wouldRecommend" value="yes" className="h-4 w-4 accent-primary" />
            {t('recommendYes')}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="wouldRecommend" value="no" className="h-4 w-4 accent-primary" />
            {t('recommendNo')}
          </label>
        </div>
      </fieldset>

      {state.status === 'error' && (
        <p role="alert" className="text-sm text-destructive">
          {t(`errors.${state.reason}`)}
        </p>
      )}

      <Button type="submit" size="lg" disabled={pending || rating === 0} className="w-full rounded-full min-h-[52px]">
        {pending && <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden />}
        {pending ? t('submitting') : t('submit')}
      </Button>
    </form>
  );
}
