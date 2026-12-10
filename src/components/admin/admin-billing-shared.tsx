'use client';

import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { BillingActionState } from '@/app/[locale]/admin/(panel)/billing/actions';

// Shared initial state for billing server-action forms (must NOT live in the
// 'use server' actions file — it may only export async functions).
export const BILLING_IDLE: BillingActionState = { status: 'idle' };

// Shared billing presentation helpers (client-safe). Money formatting lives in
// admin-utils.ts so server pages can call it too.

const STATUS_STYLES: Record<string, string> = {
  draft: 'border-muted-foreground/30 text-muted-foreground',
  sent: 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  accepted: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  issued: 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  paid: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  partially_paid: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  overdue: 'border-destructive/40 bg-destructive/10 text-destructive',
  declined: 'border-destructive/40 bg-destructive/10 text-destructive',
  expired: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  credited: 'border-purple-500/40 bg-purple-500/10 text-purple-700 dark:text-purple-300',
  void: 'border-muted-foreground/30 text-muted-foreground line-through',
};

export function AdminBillingStatusBadge({ status }: { status: string }) {
  const t = useTranslations('Admin.billing.statuses');
  const label = t.has(status) ? t(status) : status;
  return (
    <Badge variant="outline" className={cn('whitespace-nowrap', STATUS_STYLES[status])}>
      {label}
    </Badge>
  );
}

export function reminderCategoryLabelKey(category: string): string {
  return `Admin.billing.overview.categories.${category}`;
}
