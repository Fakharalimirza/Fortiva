// Customer feedback/review service (Phase 12): staff invite by email →
// customer submits rating + comment via a signed public link. Best-effort
// email, audited mutations — same discipline as billing.

import { randomUUID } from 'crypto';
import { getInternalRepository } from './repository';
import { getReviewRepository } from './review-repository';
import { sendBillingEmail } from './billing-notify';
import { createReviewToken, reviewUrl, verifyReviewToken } from './review-token';
import { isValidEmailAddress } from './billing/rules';
import type { InternalReview } from './types';

const repo = getReviewRepository();
const main = getInternalRepository();
const now = () => new Date().toISOString();

export type ReviewResult =
  | { ok: true; review: InternalReview; emailed: boolean }
  | { ok: false; reason: 'not_found' | 'missing_email' | 'already_submitted' | 'validation' };

export async function requestReview(input: {
  customerId?: string;
  requestId?: string;
  actor: string;
  locale?: string;
}): Promise<ReviewResult> {
  let customerId = input.customerId;
  let requestRef = '';
  if (input.requestId) {
    const request = await main.getServiceRequest(input.requestId);
    if (!request) return { ok: false, reason: 'not_found' };
    customerId = request.customerId;
    requestRef = request.reference;
  }
  if (!customerId) return { ok: false, reason: 'not_found' };

  const customer = await main.getCustomer(customerId);
  if (!customer) return { ok: false, reason: 'not_found' };
  const email = customer.email?.trim() ?? '';
  if (!isValidEmailAddress(email)) return { ok: false, reason: 'missing_email' };

  const review: InternalReview = {
    id: randomUUID(),
    customerId: customer.id,
    requestId: input.requestId,
    status: 'invited',
    invitedBy: input.actor,
    invitedAt: now(),
    createdAt: now(),
  };
  await repo.putReview(review);
  await main.insertAudit({
    entityType: 'review',
    entityId: review.id,
    action: 'review_requested',
    actor: input.actor,
    detail: requestRef || customer.name,
  });

  const token = createReviewToken(review.id);
  const emailed = await sendBillingEmail({
    to: email,
    subject: 'We would love your feedback — Fortiva',
    heading: 'How did we do?',
    lines: [
      `Dear ${customer.name}, thank you for using Fortiva${requestRef ? ` (request ${requestRef})` : ''}.`,
      'Please take a moment to rate your experience and leave a short comment.',
      'نشكركم لاستخدامكم فورتيفا. يسعدنا تقييمكم لتجربتكم وتعليقاتكم.',
    ],
    linkLabel: 'Leave a review / قيّم تجربتك',
    linkUrl: reviewUrl(input.locale ?? customer.preferredLocale ?? 'en', token),
  });
  return { ok: true, review, emailed };
}

export type SubmitReviewResult =
  | { ok: true; review: InternalReview }
  | { ok: false; reason: 'invalid_token' | 'already_submitted' | 'validation' };

export async function submitReview(input: {
  token: string;
  rating: number;
  comment?: string;
  wouldRecommend?: boolean;
}): Promise<SubmitReviewResult> {
  const verified = verifyReviewToken(input.token);
  if (!verified) return { ok: false, reason: 'invalid_token' };
  const review = await repo.getReview(verified.reviewId);
  if (!review) return { ok: false, reason: 'invalid_token' };
  if (review.status === 'submitted') return { ok: false, reason: 'already_submitted' };
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5)
    return { ok: false, reason: 'validation' };
  const comment = (input.comment ?? '').trim().slice(0, 1500) || undefined;

  const submitted: InternalReview = {
    ...review,
    status: 'submitted',
    rating: input.rating,
    comment,
    wouldRecommend: input.wouldRecommend,
    submittedAt: now(),
  };
  await repo.putReview(submitted);
  await main.insertAudit({
    entityType: 'review',
    entityId: review.id,
    action: 'review_submitted',
    actor: 'customer',
    detail: `${input.rating}/5${input.wouldRecommend === true ? ' · recommend' : input.wouldRecommend === false ? ' · not recommend' : ''}`,
  });
  return { ok: true, review: submitted };
}

export async function getReviewByToken(token: string): Promise<InternalReview | null> {
  const verified = verifyReviewToken(token);
  if (!verified) return null;
  return repo.getReview(verified.reviewId);
}

export async function listReviewsForRequest(requestId: string): Promise<InternalReview[]> {
  return repo.listByRequest(requestId);
}

export async function listReviewsForCustomer(customerId: string): Promise<InternalReview[]> {
  return repo.listByCustomer(customerId);
}

export async function getReviewStats() {
  const reviews = await repo.listReviews();
  const submitted = reviews.filter((r) => r.status === 'submitted');
  const ratings = submitted.map((r) => r.rating).filter((v): v is number => typeof v === 'number');
  const recommendYes = submitted.filter((r) => r.wouldRecommend === true).length;
  const recommendAnswered = submitted.filter((r) => r.wouldRecommend !== undefined).length;
  return {
    invited: reviews.filter((r) => r.status === 'invited').length,
    submitted: submitted.length,
    averageRating: ratings.length > 0 ? Math.round((ratings.reduce((s, v) => s + v, 0) / ratings.length) * 10) / 10 : null,
    recommendPercent: recommendAnswered > 0 ? Math.round((recommendYes / recommendAnswered) * 100) : null,
  };
}
