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
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { InternalLead } from '@/lib/internal/types';
import { LeadConvertForm } from './lead-convert-form';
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

/** Lead row prepared on the server; `createdAtLabel` is the display-ready date. */
export type AdminLeadRow = Omit<InternalLead, 'createdAt'> & { createdAtLabel: string; createdAtISO: string };

const ALL = 'all';
const HEAD = 'text-start';
const COLUMN_COUNT = 9;
const LEAD_STATUS_VALUES = ['new', 'in_progress', 'qualified', 'unqualified', 'converted'] as const;
const UNASSIGNED = '__unassigned';
const MINE = '__mine';

const STATUS_STYLES: Record<string, string> = {
  new: 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  in_progress: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  qualified: 'border-purple-500/40 bg-purple-500/10 text-purple-700 dark:text-purple-300',
  unqualified: 'border-muted-foreground/30 text-muted-foreground',
  converted: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
};

export function AdminLeadsTable({ leads, currentUserEmail }: { leads: AdminLeadRow[]; currentUserEmail?: string }) {
  const t = useTranslations('Admin.leads');
  const tCommon = useTranslations('Admin.common');
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const [source, setSource] = useState(ALL);
  const [statusFilter, setStatusFilter] = useState(ALL);
  const [assigneeFilter, setAssigneeFilter] = useState(ALL);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  // The source filter is built from the saved records and only shown when there is a real choice.
  const sourceOptions = useMemo(
    () => distinctValues(leads.map((lead) => lead.source)),
    [leads],
  );
  const activeSource = sourceOptions.includes(source) ? source : ALL;
  const assigneeOptions = useMemo(
    () => distinctValues(leads.map((lead) => lead.assignedTo)),
    [leads],
  );
  const activeAssignee =
    assigneeFilter === UNASSIGNED || assigneeFilter === MINE || assigneeOptions.includes(assigneeFilter)
      ? assigneeFilter
      : ALL;
  const activeStatus = (LEAD_STATUS_VALUES as readonly string[]).includes(statusFilter) ? statusFilter : ALL;

  const filtered = useMemo(
    () =>
      leads.filter((lead) => {
        const matchesSource = activeSource === ALL || lead.source === activeSource;
        const matchesStatus = activeStatus === ALL || lead.status === activeStatus;
        const matchesAssignee =
          activeAssignee === ALL ||
          (activeAssignee === UNASSIGNED
            ? !lead.assignedTo
            : activeAssignee === MINE
              ? Boolean(currentUserEmail) && lead.assignedTo === currentUserEmail
              : lead.assignedTo === activeAssignee);
        return (
          matchesSource &&
          matchesStatus &&
          matchesAssignee &&
          inDateRange(lead.createdAtISO, fromDate, toDate) &&
          matchesQuery([lead.name, lead.email, lead.phone, lead.subject, lead.message, lead.assignedTo], query)
        );
      }),
    [leads, activeSource, activeStatus, activeAssignee, currentUserEmail, query, fromDate, toDate],
  );
  const { rows, page: currentPage, pageCount } = paginate(filtered, page);
  const [converting, setConverting] = useState<AdminLeadRow | null>(null);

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
        {sourceOptions.length > 1 && (
          <div className="lg:ms-auto">
            <AdminFilterSelect
              label={t('source')}
              value={activeSource}
              onChange={(value) => {
                setSource(value);
                setPage(1);
              }}
              options={[
                { value: ALL, label: tCommon('all') },
                ...sourceOptions.map((value) => ({ value, label: value })),
              ]}
            />
          </div>
        )}
        <AdminFilterSelect
          label={t('filterStatus')}
          value={activeStatus}
          onChange={(value) => {
            setStatusFilter(value);
            setPage(1);
          }}
          options={[
            { value: ALL, label: tCommon('all') },
            ...LEAD_STATUS_VALUES.map((value) => ({ value, label: t(`statuses.${value}`) })),
          ]}
        />
        <AdminFilterSelect
          label={t('filterAssignee')}
          value={activeAssignee}
          onChange={(value) => {
            setAssigneeFilter(value);
            setPage(1);
          }}
          options={[
            { value: ALL, label: tCommon('all') },
            ...(currentUserEmail ? [{ value: MINE, label: t('mine') }] : []),
            { value: UNASSIGNED, label: t('detail.unassigned') },
            ...assigneeOptions.map((value) => ({ value, label: value })),
          ]}
        />
        <AdminCsvExportButton
          filename="leads.csv"
          headers={[t('name'), t('email'), t('detail.phone'), t('subject'), t('status'), t('priority'), t('assignedTo'), t('source'), t('createdAt')]}
          rows={filtered.map((lead) => [
            lead.name,
            lead.email,
            lead.phone ?? '',
            lead.subject,
            t(`statuses.${lead.status}`),
            t(`priorities.${lead.priority}`),
            lead.assignedTo ?? '',
            lead.source,
            lead.createdAtLabel,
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
            <TableHead className={HEAD}>{t('name')}</TableHead>
            <TableHead className={`${HEAD} hidden md:table-cell`}>{t('email')}</TableHead>
            <TableHead className={HEAD}>{t('subject')}</TableHead>
            <TableHead className={HEAD}>{t('status')}</TableHead>
            <TableHead className={`${HEAD} hidden lg:table-cell`}>{t('priority')}</TableHead>
            <TableHead className={`${HEAD} hidden lg:table-cell`}>{t('assignedTo')}</TableHead>
            <TableHead className={HEAD}>{t('source')}</TableHead>
            <TableHead className={HEAD}>{t('action')}</TableHead>
            <TableHead className={`${HEAD} hidden sm:table-cell`}>{t('createdAt')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.length === 0 ? (
            <AdminTableEmptyRow colSpan={COLUMN_COUNT} message={t('emptyAll')} />
          ) : rows.length === 0 ? (
            <AdminTableEmptyRow colSpan={COLUMN_COUNT} message={t('empty')} />
          ) : (
            rows.map((lead) => (
              <TableRow key={lead.id}>
                <TableCell className="font-medium text-foreground">
                  <Link href={`/${locale}/admin/leads/${lead.id}`} className="hover:text-primary hover:underline">
                    {lead.name}
                  </Link>
                  {lead.phone && (
                    <span className="block text-xs font-normal text-muted-foreground" dir="ltr">
                      {lead.phone}
                    </span>
                  )}
                </TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">{lead.email}</TableCell>
                <TableCell className="text-muted-foreground">{lead.subject}</TableCell>
                <TableCell>
                  <Badge variant="outline" className={STATUS_STYLES[lead.status]}>
                    {t(`statuses.${lead.status}`)}
                  </Badge>
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  <Badge variant={lead.priority === 'high' ? 'destructive' : 'outline'}>
                    {t(`priorities.${lead.priority}`)}
                  </Badge>
                </TableCell>
                <TableCell className="hidden max-w-[160px] truncate text-sm text-muted-foreground lg:table-cell">
                  {lead.assignedTo ?? '—'}
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{lead.source}</Badge>
                </TableCell>
                <TableCell>
                  {lead.convertedCustomerId ? (
                    <Badge variant="outline" className="border-primary/40 text-primary">
                      <Link
                        href={`/${locale}/admin/customers/${lead.convertedCustomerId}`}
                        className="underline-offset-2 hover:underline"
                      >
                        {t('converted')}
                      </Link>
                    </Badge>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConverting(lead)}
                    >
                      {t('convert')}
                    </Button>
                  )}
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">
                  {lead.createdAtLabel}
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

      {converting ? (
        <LeadConvertDialog
          key={converting.id}
          lead={converting}
          onOpenChange={(open) => {
            if (!open) setConverting(null);
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Lead → customer conversion. Mounted per lead (keyed) so the action state
 * starts fresh every time; phone is required, email comes from the lead.
 */
function LeadConvertDialog({
  lead,
  onOpenChange,
}: {
  lead: AdminLeadRow;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Admin.leads');

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('convertTitle')}</DialogTitle>
          <DialogDescription>{t('convertDescription')}</DialogDescription>
        </DialogHeader>
        <div className="rounded-md border p-3 text-sm">
          <p className="font-medium">{lead.name}</p>
          <p className="text-muted-foreground">{lead.email}</p>
        </div>
        <LeadConvertForm lead={lead} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
