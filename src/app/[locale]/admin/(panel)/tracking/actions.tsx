'use server';

import { getTracking } from '@/lib/internal/service';
import type { InternalTracking } from '@/lib/internal/types';

export async function lookupTracking(reference: string): Promise<InternalTracking | null> {
  const trimmed = reference.trim();
  if (trimmed.length < 3) return null;
  return getTracking(trimmed);
}
