import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import {
  getCustomer,
  listCustomerAudit,
  listCustomerDocuments,
  listServiceRequestsByCustomer,
} from '@/lib/internal/service';
import { formatBytes } from '@/lib/internal/documents';
import { AdminCustomerDetailPanel } from '@/components/admin/admin-customer-detail-panel';
import { AdminCustomerBilling } from '@/components/admin/admin-customer-billing';
import { getCustomerBillingSummary } from '@/lib/internal/billing-service';
import { listReviewsForCustomer } from '@/lib/internal/review-service';
import { ReviewStars } from '@/components/admin/admin-review-request-button';
import { AdminCustomerDocuments } from '@/components/admin/admin-customer-documents';
import { AdminCustomerStatusBadge } from '@/components/admin/admin-customer-status-badge';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatAdminDate, newestFirst } from '@/components/admin/admin-utils';

type AdminCustomerDetailPageProps = {
  params: Promise<{ locale: string; id: string }>;
};

const HEAD = 'text-start';

export default async function AdminCustomerDetailPage({
  params,
}: AdminCustomerDetailPageProps) {
  const session = await requireAdmin();
  const { locale, id } = await params;
  assertPermission(session, 'customers.view', locale);
  // Seed next-intl's per-request locale cache before the first translation read.
  unstable_setRequestLocale(locale);

  const t = await getTranslations('Admin.customers');
  const tRequests = await getTranslations('Admin.serviceRequests');

  const customer = await getCustomer(id);
  if (!customer) notFound();

  const [requests, audit, mergedInto, documents] = await Promise.all([
    listServiceRequestsByCustomer(id),
    listCustomerAudit(id),
    customer.mergedIntoId ? getCustomer(customer.mergedIntoId) : Promise.resolve(null),
    listCustomerDocuments(id),
  ]);
  const billing = await getCustomerBillingSummary(id);
  const customerReviews = await listReviewsForCustomer(id);
  const tBilling = await getTranslations('Admin.billing');

  const statusLabel = (value: string) =>
    tRequests.has(`statuses.${value}`) ? tRequests(`statuses.${value}`) : value;
  const stageLabel = (value: string) =>
    tRequests.has(`stages.${value}`) ? tRequests(`stages.${value}`) : value;

  const openRequests = newestFirst(requests);
  const timeline = audit; // repository already returns newest first

  return (
    <div className="space-y-6">
      {/* Header ------------------------------------------------------- */}
      <div>
        <Link
          href={`/${locale}/admin/customers`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
          {t('detail.back')}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <span className="font-mono text-sm text-muted-foreground">{customer.customerNo}</span>
          <h1 className="text-2xl font-bold tracking-tight">{customer.name}</h1>
          <AdminCustomerStatusBadge status={customer.status} />
          <Badge variant="outline">{t(`sources.${customer.source}`)}</Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('detail.created')} {formatAdminDate(customer.createdAt, locale)} ·{' '}
          {t('detail.updated')} {formatAdminDate(customer.updatedAt, locale)}
        </p>
      </div>

      {/* Profile + lifecycle + merge --------------------------------- */}
      <AdminCustomerDetailPanel
        customer={{
          ...customer,
          createdAtLabel: formatAdminDate(customer.createdAt, locale),
          updatedAtLabel: formatAdminDate(customer.updatedAt, locale),
          mergedInto: mergedInto
            ? { id: mergedInto.id, customerNo: mergedInto.customerNo }
            : null,
        }}
      />

      {/* Billing (Phase 10) ------------------------------------------- */}
      <AdminCustomerBilling
        customer={{
          id: customer.id,
          version: customer.version,
          email: customer.email,
          billingAddress: customer.billingAddress,
          trn: customer.trn,
          preferredLocale: customer.preferredLocale,
          readOnly: Boolean(customer.mergedIntoId) || customer.status === 'archived',
        }}
        outstandingFils={billing.outstandingFils}
        overdueCount={billing.overdueCount}
        awaitingCount={billing.awaitingResponseCount}
        lifetimeBilledFils={billing.lifetimeBilledFils}
        lifetimePaidFils={billing.lifetimePaidFils}
        quotations={billing.quotations.map((q) => ({
          id: q.id,
          label: q.number,
          status: q.status,
          totalFils: q.totals.totalFils,
          meta: q.validUntil,
        }))}
        invoices={billing.invoices.map((i) => ({
          id: i.id,
          label: i.number ?? (locale === 'ar' ? 'مسودة' : 'Draft'),
          status: i.displayStatus,
          totalFils: i.totals.totalFils,
          meta: i.dueDate ?? '',
        }))}
      />

      {/* Feedback (Phase 12) ------------------------------------------ */}
      {customerReviews.filter((r) => r.status === 'submitted').length > 0 && (
        <section className="space-y-3 rounded-lg border bg-card p-4">
          <h2 className="font-headline font-semibold">{tBilling('feedback.title')}</h2>
          <ul className="space-y-2">
            {customerReviews
              .filter((r) => r.status === 'submitted')
              .map((review) => (
                <li key={review.id} className="rounded-md border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <ReviewStars rating={review.rating} />
                    <span className="text-xs text-muted-foreground">
                      {review.submittedAt ? formatAdminDate(review.submittedAt, locale) : ''}
                    </span>
                  </div>
                  {review.comment && <p className="mt-1 whitespace-pre-wrap text-sm">{review.comment}</p>}
                </li>
              ))}
          </ul>
        </section>
      )}

      {/* Documents (multi-file upload, soft delete) ------------------ */}
      <AdminCustomerDocuments
        customerId={id}
        readOnly={Boolean(customer.mergedIntoId)}
        documents={documents.map((document) => ({
          ...document,
          sizeLabel: formatBytes(document.sizeBytes),
          createdAtLabel: formatAdminDate(document.createdAt, locale),
        }))}
      />

      {/* Related service requests ------------------------------------ */}
      <section className="overflow-hidden rounded-lg border bg-card">
        <div className="border-b p-4">
          <h2 className="font-headline text-lg font-semibold">{t('detail.requests')}</h2>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className={HEAD}>{tRequests('reference')}</TableHead>
              <TableHead className={HEAD}>{tRequests('service')}</TableHead>
              <TableHead className={HEAD}>{tRequests('status')}</TableHead>
              <TableHead className={`${HEAD} hidden sm:table-cell`}>
                {tRequests('stage')}
              </TableHead>
              <TableHead className={`${HEAD} hidden md:table-cell`}>
                {tRequests('createdAt')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {openRequests.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="h-28 text-center text-sm text-muted-foreground"
                >
                  {t('detail.requestsEmpty')}
                </TableCell>
              </TableRow>
            ) : (
              openRequests.map((request) => (
                <TableRow key={request.id}>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {request.reference}
                  </TableCell>
                  <TableCell className="text-sm font-medium">{request.service}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{statusLabel(request.status)}</Badge>
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                    {stageLabel(request.stage)}
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground md:table-cell">
                    {formatAdminDate(request.createdAt, locale)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>

      {/* Activity timeline ------------------------------------------- */}
      <section className="overflow-hidden rounded-lg border bg-card">
        <div className="border-b p-4">
          <h2 className="font-headline text-lg font-semibold">{t('detail.audit')}</h2>
        </div>
        {timeline.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{t('detail.auditEmpty')}</p>
        ) : (
          <ul className="divide-y">
            {timeline.map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-4 p-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">
                    {t.has(`detail.auditActions.${entry.action}`)
                      ? t(`detail.auditActions.${entry.action}`)
                      : entry.action}
                  </p>
                  {entry.detail ? (
                    <p className="font-mono text-xs text-muted-foreground">{entry.detail}</p>
                  ) : null}
                </div>
                <div className="shrink-0 text-end text-muted-foreground">
                  <p className="text-sm">{t('detail.by', { actor: entry.actor })}</p>
                  <p className="text-xs">{formatAdminDate(entry.createdAt, locale)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
