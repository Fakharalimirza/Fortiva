
'use server';

import { getIssueTracking } from '@/lib/erpnext';

export async function lookupTracking(reference: string) {
  const info = await getIssueTracking(reference);
  if (!info) return { success: false as const };
  return { success: true as const, info };
}
