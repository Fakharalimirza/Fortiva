'use client';

import { useTranslations } from 'next-intl';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** From/to date inputs for admin table toolbars. Empty = unbounded. */
export function AdminDateRangeFilter({
  from,
  to,
  onFromChange,
  onToChange,
}: {
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
}) {
  const t = useTranslations('Admin.common');
  const hasValue = Boolean(from || to);
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <label className="inline-flex items-center gap-1.5">
        <span className="whitespace-nowrap">{t('dateFrom')}</span>
        <input
          type="date"
          value={from}
          onChange={(e) => onFromChange(e.target.value)}
          className="h-10 rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>
      <label className="inline-flex items-center gap-1.5">
        <span className="whitespace-nowrap">{t('dateTo')}</span>
        <input
          type="date"
          value={to}
          onChange={(e) => onToChange(e.target.value)}
          className="h-10 rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>
      {hasValue && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            onFromChange('');
            onToChange('');
          }}
        >
          <X className="h-3.5 w-3.5" aria-hidden />
          {t('clearDates')}
        </Button>
      )}
    </div>
  );
}
