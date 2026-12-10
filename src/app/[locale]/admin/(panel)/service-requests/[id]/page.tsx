import { notFound } from 'next/navigation';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import {
  getCustomer,
  getServiceRequest,
  listServiceRequestAudit,
  listServiceRequestComments,
  listServiceRequestFiles,
} from '@/lib/internal/service';
import { formatBytes } from '@/lib/internal/documents';
import {
  AdminServiceRequestDetail,
  type ServiceRequestDetailData,
} from '@/components/admin/admin-service-request-detail';
import {
  AdminServiceRequestComments,
  type ServiceRequestCommentView,
} from '@/components/admin/admin-service-request-comments';
import { formatAdminDate } from '@/components/admin/admin-utils';
import { listBillingForRequest, getCustomerBillingSummary } from '@/lib/internal/billing-service';
import { listReviewsForRequest } from '@/lib/internal/review-service';
import { AdminReviewRequestButton, ReviewStars } from '@/components/admin/admin-review-request-button';
import { AdminBillingStatusBadge } from '@/components/admin/admin-billing-shared';
import { formatAed } from '@/components/admin/admin-utils';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

type AdminServiceRequestDetailPageProps = {
  params: Promise<{ locale: string; id: string }>;
};

export default async function AdminServiceRequestDetailPage({
  params,
}: AdminServiceRequestDetailPageProps) {
  const session = await requireAdmin();
  const { locale, id } = await params;
  assertPermission(session, 'requests.view', locale);
  unstable_setRequestLocale(locale);

  const t = await getTranslations('Admin.serviceRequests');

  const request = await getServiceRequest(id);
  if (!request) notFound();

  const [customer, comments, files, audit] = await Promise.all([
    getCustomer(request.customerId),
    listServiceRequestComments(request.id),
    listServiceRequestFiles(request.id),
    listServiceRequestAudit(request.id),
  ]);
  const tBilling = await getTranslations('Admin.billing');
  const [requestBilling, customerBilling, requestReviews] = await Promise.all([
    listBillingForRequest(request.id),
    getCustomerBillingSummary(request.customerId),
    listReviewsForRequest(request.id),
  ]);

  const filesByComment = new Map<string, typeof files>();
  for (const file of files) {
    if (!file.commentId) continue;
    const list = filesByComment.get(file.commentId) ?? [];
    list.push(file);
    filesByComment.set(file.commentId, list);
  }

  const commentViews: ServiceRequestCommentView[] = comments.map((comment) => ({
    ...comment,
    createdAtLabel: formatAdminDate(comment.createdAt, locale),
    files: (filesByComment.get(comment.id) ?? []).map((file) => ({
      id: file.id,
      originalName: file.originalName,
      sizeLabel: formatBytes(file.sizeBytes),
    })),
  }));

  const detail: ServiceRequestDetailData = {
    ...request,
    createdAtLabel: formatAdminDate(request.createdAt, locale),
    updatedAtLabel: formatAdminDate(request.updatedAt, locale),
    customerEmail: customer?.email,
  };

  return (
    <div className="space-y-6">
      <AdminServiceRequestDetail
        request={detail}
        customer={
          customer
            ? { id: customer.id, customerNo: customer.customerNo, name: customer.name }
            : null
        }
      />

      {/* Billing card (Phase 10) -------------------------------------- */}
      <section className="space-y-3 rounded-lg border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-headline font-semibold">{tBilling('requestCard.title')}</h2>
          {customerBilling.outstandingFils > 0 && (
            <span className="text-sm text-amber-600">
              {tBilling('requestCard.unpaidWarning')} ({formatAed(customerBilling.outstandingFils)})
            </span>
          )}
          <span className="ms-auto flex gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href={`/${locale}/admin/billing/quotations/new?customerId=${request.customerId}&requestId=${request.id}`}>
                {tBilling('requestCard.createQuotation')}
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href={`/${locale}/admin/billing/invoices/new?customerId=${request.customerId}&requestId=${request.id}`}>
                {tBilling('requestCard.createInvoice')}
              </Link>
            </Button>
          </span>
        </div>
        {requestBilling.quotations.length === 0 && requestBilling.invoices.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tBilling('requestCard.noDocuments')}</p>
        ) : (
          <ul className="divide-y rounded-md border">
            {requestBilling.quotations.map((quote) => (
              <li key={quote.id} className="flex flex-wrap items-center gap-2 p-2.5">
                <Link
                  href={`/${locale}/admin/billing/quotations/${quote.id}`}
                  className="font-mono text-sm font-medium hover:text-primary hover:underline"
                >
                  {quote.number}
                </Link>
                <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                  {formatAed(quote.totals.totalFils)}
                </span>
                <AdminBillingStatusBadge status={quote.status} />
              </li>
            ))}
            {requestBilling.invoices.map((invoice) => (
              <li key={invoice.id} className="flex flex-wrap items-center gap-2 p-2.5">
                <Link
                  href={`/${locale}/admin/billing/invoices/${invoice.id}`}
                  className="font-mono text-sm font-medium hover:text-primary hover:underline"
                >
                  {invoice.number ?? '—'}
                </Link>
                <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                  {formatAed(invoice.totals.totalFils)} · {tBilling('invoices.balance')} {formatAed(invoice.balanceFils)}
                </span>
                <AdminBillingStatusBadge status={invoice.displayStatus} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Feedback / reviews (Phase 12) -------------------------------- */}
      <section className="space-y-3 rounded-lg border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-headline font-semibold">{tBilling('feedback.title')}</h2>
          <span className="ms-auto">
            <AdminReviewRequestButton customerId={request.customerId} requestId={request.id} />
          </span>
        </div>
        {requestReviews.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tBilling('feedback.empty')}</p>
        ) : (
          <ul className="space-y-2">
            {requestReviews.map((review) => (
              <li key={review.id} className="rounded-md border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  {review.status === 'submitted' ? (
                    <>
                      <ReviewStars rating={review.rating} />
                      {review.wouldRecommend !== undefined && (
                        <span className="text-xs text-muted-foreground">
                          {review.wouldRecommend ? tBilling('feedback.recommendYes') : tBilling('feedback.recommendNo')}
                        </span>
                      )}
                      <span className="text-xs text-muted-foreground">
                        {review.submittedAt ? formatAdminDate(review.submittedAt, locale) : ''}
                      </span>
                    </>
                  ) : (
                    <span className="text-sm text-muted-foreground">
                      {tBilling('feedback.invited')} · {formatAdminDate(review.invitedAt, locale)}
                    </span>
                  )}
                </div>
                {review.comment && <p className="mt-1 whitespace-pre-wrap text-sm">{review.comment}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <AdminServiceRequestComments
        requestId={request.id}
        customerId={customer?.id}
        requestStatus={request.status}
        comments={commentViews}
      />

      {/* Activity timeline ------------------------------------------- */}
      <section className="overflow-hidden rounded-lg border bg-card">
        <div className="border-b p-4">
          <h2 className="font-headline text-lg font-semibold">{t('detail.audit')}</h2>
        </div>
        {audit.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{t('detail.auditEmpty')}</p>
        ) : (
          <ul className="divide-y">
            {audit.map((entry) => (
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
