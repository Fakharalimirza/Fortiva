'use client';

import { useTranslations } from 'next-intl';
import { TableCell, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { AdminPagination } from './admin-pagination';

const SELECT_CLASSES =
  'h-10 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

/** Search and filters above a table. */
export function AdminTableToolbar({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
      {children}
    </div>
  );
}

type AdminFilterSelectProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
};

/** Labelled single-choice filter. */
export function AdminFilterSelect({ label, value, onChange, options }: AdminFilterSelectProps) {
  return (
    <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
      <span className="whitespace-nowrap">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={SELECT_CLASSES}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Full-width message shown in place of table rows. */
export function AdminTableEmptyRow({
  colSpan,
  message,
}: {
  colSpan: number;
  message: string;
}) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="h-28 text-center text-sm text-muted-foreground">
        {message}
      </TableCell>
    </TableRow>
  );
}

type AdminTableFooterProps = {
  total: number;
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
};

/** Number of matching rows plus pagination. */
export function AdminTableFooter({
  total,
  page,
  pageCount,
  onPageChange,
}: AdminTableFooterProps) {
  const t = useTranslations('Admin.common');

  return (
    <div
      className={cn(
        'flex flex-col gap-3 border-t p-4',
        pageCount > 1 && 'sm:flex-row sm:items-center sm:justify-between',
      )}
    >
      <p className="text-sm text-muted-foreground">{t('records', { count: total })}</p>
      <AdminPagination page={page} pageCount={pageCount} onPageChange={onPageChange} />
    </div>
  );
}
