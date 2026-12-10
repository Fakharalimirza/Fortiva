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
import { Badge } from '@/components/ui/badge';
import {
  SERVICE_REQUEST_STAGES,
  SERVICE_REQUEST_STATUSES,
  type InternalServiceRequest,
} from '@/lib/internal/types';
import { AdminSearchInput } from './admin-search-input';
import {
  AdminFilterSelect,
  AdminTableEmptyRow,
  AdminTableFooter,
  AdminTableToolbar,
} from './admin-table-parts';
import { distinctValues, inDateRange, matchesQuery, paginate } from './admin-utils';
import { AdminDateRangeFilter } from './admin-date-range-filter';
import { AdminCsvExportButton } from './admin-csv-export';

/** Service request row prepared on the server; `createdAtLabel` is the display-ready date. */
export type AdminServiceRequestRow = Omit<InternalServiceRequest, 'createdAt'> & {
  createdAtLabel: string;
  createdAtISO: string;
  commentCount: number;
};

const ALL = 'all';
const HEAD = 'text-start';
const COLUMN_COUNT = 7;

export function AdminServiceRequestsTable({
  serviceRequests,
}: {
  serviceRequests: AdminServiceRequestRow[];
}) {
  const t = useTranslations('Admin.serviceRequests');
  const tCommon = useTranslations('Admin.common');
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState(ALL);
  const [stage, setStage] = useState(ALL);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  // Filter choices: the full workflow is always offered, plus any legacy values
  // found in saved records.
  const statusOptions = useMemo(() => {
    const extra = distinctValues(serviceRequests.map((request) => request.status)).filter(
      (value) => !(SERVICE_REQUEST_STATUSES as readonly string[]).includes(value),
    );
    return [...SERVICE_REQUEST_STATUSES, ...extra];
  }, [serviceRequests]);
  const stageOptions = useMemo(
    () => [
      ...SERVICE_REQUEST_STAGES,
      ...distinctValues(serviceRequests.map((request) => request.stage)).filter(
        (value) => !(SERVICE_REQUEST_STAGES as readonly string[]).includes(value),
      ),
    ],
    [serviceRequests],
  );

  // If the records change and the selected status disappears, fall back to "All".
  const activeStatus = statusOptions.includes(status) ? status : ALL;

  const filtered = useMemo(
    () =>
      serviceRequests.filter((request) => {
        const matchesFilters =
          (activeStatus === ALL || request.status === activeStatus) &&
          (stage === ALL || request.stage === stage);
        return (
          matchesFilters &&
          inDateRange(request.createdAtISO, fromDate, toDate) &&
          matchesQuery(
            [request.reference, request.customerName, request.service, request.description],
            query,
          )
        );
      }),
    [serviceRequests, activeStatus, stage, query, fromDate, toDate],
  );
  const { rows, page: currentPage, pageCount } = paginate(filtered, page);

  const labelFor = (group: 'statuses' | 'stages', value: string) => {
    const key = `${group}.${value}`;
    return t.has(key) ? t(key) : value;
  };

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
        <div className="flex flex-wrap items-center gap-3 lg:ms-auto">
          {statusOptions.length > 1 && (
            <AdminFilterSelect
              label={t('status')}
              value={activeStatus}
              onChange={(value) => {
                setStatus(value);
                setPage(1);
              }}
              options={[
                { value: ALL, label: tCommon('all') },
                ...statusOptions.map((value) => ({ value, label: labelFor('statuses', value) })),
              ]}
            />
          )}
          <AdminFilterSelect
            label={t('stage')}
            value={stage}
            onChange={(value) => {
              setStage(value);
              setPage(1);
            }}
            options={[
              { value: ALL, label: tCommon('all') },
              ...stageOptions.map((value) => ({ value, label: labelFor('stages', value) })),
            ]}
          />
          <AdminCsvExportButton
            filename="service-requests.csv"
            headers={[t('reference'), t('customer'), t('service'), t('status'), t('stage'), t('createdAt')]}
            rows={filtered.map((r) => [
              r.reference,
              r.customerName,
              r.service,
              labelFor('statuses', r.status),
              labelFor('stages', r.stage),
              r.createdAtLabel,
            ])}
          />
          <AdminDateRangeFilter
            from={fromDate}
            to={toDate}
            onFromChange={(v) => { setFromDate(v); setPage(1); }}
            onToChange={(v) => { setToDate(v); setPage(1); }}
          />
        </div>
      </AdminTableToolbar>
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className={HEAD}>{t('reference')}</TableHead>
            <TableHead className={HEAD}>{t('customer')}</TableHead>
            <TableHead className={`${HEAD} hidden lg:table-cell`}>{t('service')}</TableHead>
            <TableHead className={HEAD}>{t('status')}</TableHead>
            <TableHead className={HEAD}>{t('stage')}</TableHead>
            <TableHead className={`${HEAD} hidden sm:table-cell`}>{t('comments')}</TableHead>
            <TableHead className={`${HEAD} hidden md:table-cell`}>{t('createdAt')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {serviceRequests.length === 0 ? (
            <AdminTableEmptyRow colSpan={COLUMN_COUNT} message={t('emptyAll')} />
          ) : rows.length === 0 ? (
            <AdminTableEmptyRow colSpan={COLUMN_COUNT} message={t('empty')} />
          ) : (
            rows.map((request) => (
              <TableRow key={request.id}>
                <TableCell className="font-medium text-foreground">
                  <Link
                    href={`/${locale}/admin/service-requests/${request.id}`}
                    className="font-mono text-xs text-primary underline-offset-2 hover:underline"
                  >
                    {request.reference}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">{request.customerName}</TableCell>
                <TableCell className="hidden text-muted-foreground lg:table-cell">
                  {request.service}
                </TableCell>
                <TableCell>
                  <Badge variant="secondary">{labelFor('statuses', request.status)}</Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {labelFor('stages', request.stage)}
                </TableCell>
                <TableCell className="hidden text-muted-foreground sm:table-cell">
                  {request.commentCount > 0 ? (
                    <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                      {request.commentCount}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground/60">—</span>
                  )}
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
                  {request.createdAtLabel}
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
    </div>
  );
}
