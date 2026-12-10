'use client';

import { useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

type AdminPaginationProps = {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
};

// Previous / next buttons plus the current position. Hidden when everything fits on one page.
export function AdminPagination({ page, pageCount, onPageChange }: AdminPaginationProps) {
  const t = useTranslations('Admin.common');

  if (pageCount <= 1) return null;

  return (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft className="rtl:rotate-180" aria-hidden />
        {t('previous')}
      </Button>
      <span className="whitespace-nowrap px-2 text-sm text-muted-foreground">
        {t('page', { page, pageCount })}
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page >= pageCount}
        onClick={() => onPageChange(page + 1)}
      >
        {t('next')}
        <ChevronRight className="rtl:rotate-180" aria-hidden />
      </Button>
    </div>
  );
}
