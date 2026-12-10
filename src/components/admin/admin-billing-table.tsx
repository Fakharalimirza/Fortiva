'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { AdminSearchInput } from './admin-search-input';
import {
  AdminFilterSelect,
  AdminTableEmptyRow,
  AdminTableFooter,
  AdminTableToolbar,
} from './admin-table-parts';
import { AdminBillingStatusBadge } from './admin-billing-shared';
import { formatAed } from './admin-utils';
import { inDateRange, matchesQuery, paginate } from './admin-utils';
import { AdminDateRangeFilter } from './admin-date-range-filter';
import { AdminCsvExportButton } from './admin-csv-export';
import { filsToDirhams } from '@/lib/internal/billing/rules';

const ALL = 'all';
const HEAD = 'text-start';

export type BillingListRow = {
  id: string;
  kind: 'quotation' | 'invoice';
  numberLabel: string;
  status: string;
  customerName: string;
  totalFils: number;
  balanceFils?: number;
  dateLabel: string;
  dateISO?: string;
  reminderCategory?: string;
};

const ATTENTION_VALUES = ['all', 'quote_awaiting_response', 'quote_expiring', 'invoice_overdue', 'invoice_due_soon'] as const;

export function AdminBillingTable({
  kind,
  rows,
}: {
  kind: 'quotation' | 'invoice';
  rows: BillingListRow[];
}) {
  const t = useTranslations('Admin.billing');
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState(ALL);
  const [attention, setAttention] = useState<string>(ALL);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const statusOptions = useMemo(
    () =>
      Array.from(new Set(rows.map((r) => r.status))).sort().map((value) => ({
        value,
        label: t.has(`statuses.${value}`) ? t(`statuses.${value}` as 'statuses.draft') : value,
      })),
    [rows, t],
  );

  const filtered = rows.filter(
    (row) =>
      matchesQuery([row.numberLabel, row.customerName, row.status], query) &&
      inDateRange(row.dateISO, fromDate, toDate) &&
      (status === ALL || row.status === status) &&
      (attention === ALL || row.reminderCategory === attention),
  );
  const { rows: pageRows, page: currentPage, pageCount } = paginate(filtered, page);

  const basePath = `/${locale}/admin/billing/${kind === 'quotation' ? 'quotations' : 'invoices'}`;

  return (
    <section className="overflow-hidden rounded-lg border bg-card">
      <AdminTableToolbar>
        <AdminSearchInput
          value={query}
          onValueChange={(value) => {
            setQuery(value);
            setPage(1);
          }}
          placeholder={kind === 'quotation' ? t('quotations.search') : t('invoices.search')}
        />
        <AdminFilterSelect
          label={kind === 'quotation' ? t('quotations.filterStatus') : t('invoices.filterStatus')}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          options={[{ value: ALL, label: t('overview.categories.all') }, ...statusOptions]}
        />
        <AdminFilterSelect
          label={t('overview.needsAttention')}
          value={attention}
          onChange={(value) => {
            setAttention(value);
            setPage(1);
          }}
          options={ATTENTION_VALUES.map((value) => ({
            value,
            label:
              value === ALL
                ? t('overview.categories.all')
                : t(`overview.categories.${value}` as 'overview.categories.all'),
          }))}
        />
        <AdminCsvExportButton
          filename={kind === 'quotation' ? 'quotations.csv' : 'invoices.csv'}
          headers={[
            kind === 'quotation' ? t('quotations.number') : t('invoices.number'),
            t('quotations.customer'),
            t('quotations.issuedOn'),
            t('quotations.total'),
            ...(kind === 'invoice' ? [t('invoices.balance')] : []),
            t('common.status'),
          ]}
          rows={filtered.map((row) => [
            row.numberLabel,
            row.customerName,
            row.dateLabel,
            filsToDirhams(row.totalFils),
            ...(kind === 'invoice' ? [filsToDirhams(row.balanceFils ?? 0)] : []),
            t.has(`statuses.${row.status}`) ? t(`statuses.${row.status}` as 'statuses.draft') : row.status,
          ])}
        />
        <AdminDateRangeFilter
          from={fromDate}
          to={toDate}
          onFromChange={(v) => { setFromDate(v); setPage(1); }}
          onToChange={(v) => { setToDate(v); setPage(1); }}
        />
      </AdminTableToolbar>
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className={HEAD}>{kind === 'quotation' ? t('quotations.number') : t('invoices.number')}</TableHead>
            <TableHead className={HEAD}>{kind === 'quotation' ? t('quotations.customer') : t('invoices.customer')}</TableHead>
            <TableHead className={HEAD}>{t('quotations.issuedOn')}</TableHead>
            <TableHead className={HEAD}>{kind === 'quotation' ? t('quotations.total') : t('invoices.total')}</TableHead>
            {kind === 'invoice' && <TableHead className={HEAD}>{t('invoices.balance')}</TableHead>}
            <TableHead className={HEAD}>{t('common.status')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pageRows.length === 0 ? (
            <AdminTableEmptyRow
              colSpan={kind === 'invoice' ? 6 : 5}
              message={kind === 'quotation' ? t('quotations.empty') : t('invoices.empty')}
            />
          ) : (
            pageRows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-mono text-xs">
                  <Link href={`${basePath}/${row.id}`} className="font-medium hover:text-primary hover:underline">
                    {row.numberLabel}
                  </Link>
                </TableCell>
                <TableCell className="text-sm font-medium">{row.customerName}</TableCell>
                <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground sm:table-cell">
                  {row.dateLabel}
                </TableCell>
                <TableCell className="whitespace-nowrap text-sm">{formatAed(row.totalFils)}</TableCell>
                {kind === 'invoice' && (
                  <TableCell className="whitespace-nowrap text-sm">{formatAed(row.balanceFils ?? 0)}</TableCell>
                )}
                <TableCell>
                  <AdminBillingStatusBadge status={row.status} />
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <AdminTableFooter total={filtered.length} page={currentPage} pageCount={pageCount} onPageChange={setPage} />
    </section>
  );
}
