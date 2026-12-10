'use server';

import { submitReview } from '@/lib/internal/review-service';

export type ReviewSubmitState =
  | { status: 'idle' }
  | { status: 'success' }
  | { status: 'error'; reason: 'invalid_token' | 'already_submitted' | 'validation' };

export async function submitReviewAction(
  _prev: ReviewSubmitState,
  formData: FormData,
): Promise<ReviewSubmitState> {
  const token = String(formData.get('token') ?? '');
  const rating = Number(String(formData.get('rating') ?? '0'));
  const comment = String(formData.get('comment') ?? '');
  const recommendRaw = String(formData.get('wouldRecommend') ?? '');
  const result = await submitReview({
    token,
    rating,
    comment,
    wouldRecommend: recommendRaw === 'yes' ? true : recommendRaw === 'no' ? false : undefined,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  return { status: 'success' };
}
