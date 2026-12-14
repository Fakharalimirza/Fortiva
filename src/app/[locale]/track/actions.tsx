'use server';

import { headers } from 'next/headers';
import {
  customerReplyToAction,
  customerUploadToAction,
  getPublicTracking,
  getTracking,
} from '@/lib/internal/service';

// Public tracking actions (Phase 9). Reference-only lookup is unchanged; the
// comment thread and every customer action require the last 4 digits of the
// phone on file. The service layer owns verification, rate limiting and rules.

/** Best-effort client identity for the in-memory verification limiter. */
async function clientKey(): Promise<string> {
  const store = await headers();
  const forwarded = store.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || store.get('x-real-ip') || 'unknown';
}

export async function lookupTracking(reference: string) {
  const info = await getTracking(reference);
  if (!info) return { success: false as const };
  // References are sequential, so anyone can guess them: the reference-only
  // view must not reveal who the customer is. The name is returned only by
  // verifyTrackingAction (phone last-4 check).
  return { success: true as const, info: { ...info, name: '' } };
}

export async function verifyTrackingAction(reference: string, phoneLast4: string) {
  const result = await getPublicTracking({
    reference,
    phoneLast4,
    clientKey: await clientKey(),
  });
  if (!result.ok) return { success: false as const, reason: result.reason };
  return { success: true as const, info: result.tracking };
}

export async function replyToAction(input: {
  reference: string;
  phoneLast4: string;
  commentId: string;
  body: string;
}) {
  const result = await customerReplyToAction({
    ...input,
    clientKey: await clientKey(),
  });
  if (!result.ok) return { success: false as const, reason: result.reason };
  return { success: true as const };
}

export type PublicUploadResult =
  | { success: true; savedCount: number; skipped: { name: string; reason: string }[] }
  | { success: false; reason: string };

export async function uploadToAction(formData: FormData): Promise<PublicUploadResult> {
  const reference = String(formData.get('reference') ?? '');
  const phoneLast4 = String(formData.get('phoneLast4') ?? '');
  const commentId = String(formData.get('commentId') ?? '');

  const uploads = formData
    .getAll('files')
    .filter(
      (entry): entry is File =>
        typeof entry === 'object' &&
        entry !== null &&
        'arrayBuffer' in entry &&
        (entry as File).size > 0,
    );

  const files = await Promise.all(
    uploads.map(async (file) => ({
      name: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
    })),
  );

  const result = await customerUploadToAction({
    reference,
    phoneLast4,
    commentId,
    files,
    clientKey: await clientKey(),
  });
  if (!result.ok) return { success: false, reason: result.reason };
  return {
    success: true,
    savedCount: result.saved.length,
    skipped: result.skipped.map((item) => ({ name: item.name, reason: item.reason })),
  };
}
