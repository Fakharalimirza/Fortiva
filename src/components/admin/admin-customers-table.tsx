'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Check, Plus } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import type { InternalCustomer } from '@/lib/internal/types';
import { AdminSearchInput } from './admin-search-input';
import {
  AdminFilterSelect,
  AdminTableEmptyRow,
  AdminTableFooter,
  AdminTableToolbar,
} from './admin-table-parts';
import { AdminCustomerStatusBadge } from './admin-customer-status-badge';
import { AdminCustomerCreate } from './admin-customer-create';
import { inDateRange, matchesQuery, paginate } from './admin-utils';
import { AdminDateRangeFilter } from './admin-date-range-filter';
import { AdminCsvExportButton } from './admin-csv-export';

/** Customer row prepared on the server; `createdAtLabel` is the display-ready date. */
export type AdminCustomerRow = Omit<InternalCustomer, 'createdAt'> & {
  createdAtLabel: string;
  createdAtISO: string;
};

const ALL = 'all';
const HEAD = 'text-start';
const COLUMN_COUNT = 6;

export function AdminCustomersTable({ customers }: { customers: AdminCustomerRow[] }) {
  const t = useTranslations('Admin.customers');
  const tCommon = useTranslations('Admin.common');
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState(ALL);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const activeStatus =
    status === 'active' || status === 'inactive' || status === 'archived' ? status : ALL;

  const filtered = useMemo(
    () =>
      customers.filter((customer) => {
        const matchesStatus = activeStatus === ALL || customer.status === activeStatus;
        return (
          matchesStatus &&
          inDateRange(customer.createdAtISO, fromDate, toDate) &&
          matchesQuery(
            [customer.customerNo, customer.name, customer.phone, customer.email],
            query,
          )
        );
      }),
    [customers, activeStatus, query, fromDate, toDate],
  );
  const { rows, page: currentPage, pageCount } = paginate(filtered, page);

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <AdminTableToolbar>
        <AdminSearchInput
          className="w-full sm:max-w-xs"
          value={query}
          onValueChange={(value) => {
            setQuery(value);
            setPage(1);
          }}
          placeholder={t('search')}
        />
        <div className="flex items-center gap-3 lg:ms-auto">
          <AdminFilterSelect
            label={t('filterStatus')}
            value={activeStatus}
            onChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
            options={[
              { value: ALL, label: tCommon('all') },
              { value: 'active', label: t('statuses.active') },
              { value: 'inactive', label: t('statuses.inactive') },
              { value: 'archived', label: t('statuses.archived') },
            ]}
          />
          <AdminDateRangeFilter
            from={fromDate}
            to={toDate}
            onFromChange={(v) => { setFromDate(v); setPage(1); }}
            onToChange={(v) => { setToDate(v); setPage(1); }}
          />
          <AdminCsvExportButton
            filename="customers.csv"
            headers={[t('customerNo'), t('name'), t('phone'), t('email'), t('status'), t('source'), t('createdAt')]}
            rows={filtered.map((c) => [
              c.customerNo,
              c.name,
              c.phone,
              c.email ?? '',
              t.has(`statuses.${c.status}`) ? t(`statuses.${c.status}`) : c.status,
              t.has(`sources.${c.source}`) ? t(`sources.${c.source}`) : c.source,
              c.createdAtLabel,
            ])}
          />
          <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden className="me-1 h-4 w-4" />
            {t('add')}
          </Button>
        </div>
      </AdminTableToolbar>

      {flash ? (
        <p
          role="status"
          className="flex items-center gap-2 border-b bg-primary/5 px-4 py-2 text-sm text-primary"
        >
          <Check aria-hidden className="h-4 w-4" />
          {flash}
          <button
            type="button"
            className="ms-auto text-muted-foreground hover:text-foreground"
            onClick={() => setFlash(null)}
            aria-label={t('dismiss')}
          >
            ×
          </button>
        </p>
      ) : null}

      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className={`${HEAD} hidden sm:table-cell`}>{t('customerNo')}</TableHead>
            <TableHead className={HEAD}>{t('name')}</TableHead>
            <TableHead className={HEAD}>{t('phone')}</TableHead>
            <TableHead className={`${HEAD} hidden md:table-cell`}>{t('email')}</TableHead>
            <TableHead className={HEAD}>{t('status')}</TableHead>
            <TableHead className={`${HEAD} hidden lg:table-cell`}>{t('createdAt')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {customers.length === 0 ? (
            <AdminTableEmptyRow colSpan={COLUMN_COUNT} message={t('emptyAll')} />
          ) : rows.length === 0 ? (
            <AdminTableEmptyRow colSpan={COLUMN_COUNT} message={t('empty')} />
          ) : (
            rows.map((customer) => (
              <TableRow key={customer.id}>
                <TableCell className="hidden font-mono text-xs text-muted-foreground sm:table-cell">
                  {customer.customerNo}
                </TableCell>
                <TableCell>
                  <Link
                    href={`/${locale}/admin/customers/${customer.id}`}
                    className="font-medium text-foreground underline-offset-2 hover:underline"
                  >
                    {customer.name}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">{customer.phone}</TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">
                  {customer.email || '—'}
                </TableCell>
                <TableCell>
                  <AdminCustomerStatusBadge status={customer.status} />
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                  {customer.createdAtLabel}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <AdminTableFooter
        total={filtered.length}
        page={currentPage}
        pageCount={pageCount}
        onPageChange={setPage}
      />

      <AdminCustomerCreate
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(customerNo) => setFlash(t('createSuccess', { customerNo }))}
      />
    </div>
  );
}
