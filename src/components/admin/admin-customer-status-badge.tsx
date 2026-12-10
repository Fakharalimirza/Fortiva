'use client';

import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { CustomerStatus } from '@/lib/internal/types';

// Visual treatment per lifecycle state: active = tinted primary, inactive =
// muted, archived = outline (see AI/admin-portal-design.md).
const STATUS_CLASSES: Record<CustomerStatus, string> = {
  active: 'border-transparent bg-primary/10 text-primary',
  inactive: 'border-transparent bg-muted text-muted-foreground',
  archived: 'bg-transparent text-muted-foreground',
};

export function AdminCustomerStatusBadge({
  status,
  className,
}: {
  status: CustomerStatus;
  className?: string;
}) {
  const t = useTranslations('Admin.customers');
  return (
    <Badge variant="outline" className={cn('font-normal', STATUS_CLASSES[status], className)}>
      {t(`statuses.${status}`)}
    </Badge>
  );
}
