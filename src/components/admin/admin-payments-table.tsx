'use client';

import { useState } from 'react';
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
  AdminTableEmptyRow,
  AdminTableFooter,
  AdminTableToolbar,
} from './admin-table-parts';
import { AdminDateRangeFilter } from './admin-date-range-filter';
import { VoidPaymentForm } from './admin-billing-detail-actions';
import { formatAed, inDateRange, matchesQuery, paginate } from './admin-utils';
import { AdminCsvExportButton } from './admin-csv-export';
import { filsToDirhams } from '@/lib/internal/billing/rules';
import type { PaymentMethod } from '@/lib/internal/billing/rules';

export type AdminPaymentRow = {
  id: string;
  receiptNo: string;
  invoiceId: string;
  invoiceLabel: string;
  amountFils: number;
  method: PaymentMethod;
  reference?: string;
  paidAt: string;
  voidedAt?: string;
};

export function AdminPaymentsTable({ payments }: { payments: AdminPaymentRow[] }) {
  const t = useTranslations('Admin.billing');
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const filtered = payments.filter(
    (payment) =>
      matchesQuery([payment.receiptNo, payment.invoiceLabel, payment.method, payment.reference], query) &&
      inDateRange(payment.paidAt, fromDate, toDate),
  );
  const { rows, page: currentPage, pageCount } = paginate(filtered, page);

  return (
    <section className="overflow-hidden rounded-lg border bg-card">
      <AdminTableToolbar>
        <AdminSearchInput
          value={query}
          onValueChange={(value) => {
            setQuery(value);
            setPage(1);
          }}
          placeholder={t('form.searchPayments')}
        />
        <AdminCsvExportButton
          filename="payments.csv"
          headers={[t('payments.receipt'), t('invoices.number'), t('form.paidAt'), t('form.method'), t('form.amount'), t('payments.statusActive')]}
          rows={filtered.map((p) => [
            p.receiptNo,
            p.invoiceLabel,
            p.paidAt,
            t(`methods.${p.method}` as 'methods.cash'),
            filsToDirhams(p.amountFils),
            p.voidedAt ? t('payments.statusVoid') : t('payments.statusActive'),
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
            <TableHead className="text-start">{t('payments.receipt')}</TableHead>
            <TableHead className="text-start">{t('invoices.number')}</TableHead>
            <TableHead className="text-start">{t('form.paidAt')}</TableHead>
            <TableHead className="text-start">{t('form.method')}</TableHead>
            <TableHead className="text-start">{t('form.amount')}</TableHead>
            <TableHead className="text-start">{t('payments.statusActive')}</TableHead>
            <TableHead className="text-start" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <AdminTableEmptyRow colSpan={7} message={t('payments.empty')} />
          ) : (
            rows.map((payment) => (
              <TableRow key={payment.id}>
                <TableCell className="font-mono text-xs">{payment.receiptNo}</TableCell>
                <TableCell className="text-sm">
                  <Link
                    href={`/${locale}/admin/billing/invoices/${payment.invoiceId}`}
                    className="font-medium hover:text-primary hover:underline"
                  >
                    {payment.invoiceLabel}
                  </Link>
                </TableCell>
                <TableCell className="text-sm">{payment.paidAt}</TableCell>
                <TableCell className="text-sm">
                  {t(`methods.${payment.method}` as 'methods.cash')}
                  {payment.reference ? ` · ${payment.reference}` : ''}
                </TableCell>
                <TableCell className="whitespace-nowrap text-sm">{formatAed(payment.amountFils)}</TableCell>
                <TableCell className="text-sm">
                  {payment.voidedAt ? t('payments.statusVoid') : t('payments.statusActive')}
                </TableCell>
                <TableCell>{!payment.voidedAt && <VoidPaymentForm paymentId={payment.id} />}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <AdminTableFooter total={filtered.length} page={currentPage} pageCount={pageCount} onPageChange={setPage} />
    </section>
  );
}
