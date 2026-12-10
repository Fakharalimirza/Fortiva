import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Circle } from 'lucide-react';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import {
  getCustomer,
  getLead,
  getTeamEmails,
  listLeadAudit,
  listLeadNotes,
  listServiceRequestsByCustomer,
} from '@/lib/internal/service';
import { getCustomerBillingSummary } from '@/lib/internal/billing-service';
import { listReviewsForCustomer, getReviewStats } from '@/lib/internal/review-service';
import { AdminLeadDetailPanel } from '@/components/admin/admin-lead-detail';
import { ReviewStars } from '@/components/admin/admin-review-request-button';
import { formatAed } from '@/components/admin/admin-utils';
import { formatAdminDate } from '@/components/admin/admin-utils';

type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function AdminLeadDetailPage({ params }: PageProps) {
  const session = await requireAdmin();
  const { locale, id } = await params;
  assertPermission(session, 'leads.view', locale);
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.leads');

  const lead = await getLead(id);
  if (!lead) notFound();

  const [notes, audit, customer] = await Promise.all([
    listLeadNotes(id),
    listLeadAudit(id),
    lead.convertedCustomerId ? getCustomer(lead.convertedCustomerId) : Promise.resolve(null),
  ]);

  const [requests, billing, reviews, reviewStats] = customer
    ? await Promise.all([
        listServiceRequestsByCustomer(customer.id),
        getCustomerBillingSummary(customer.id),
        listReviewsForCustomer(customer.id),
        getReviewStats(),
      ])
    : [[], null, [], null];

  const submittedReviews = reviews.filter((r) => r.status === 'submitted');

  const steps: Array<{ label: string; done: boolean; detail?: string; href?: string }> = [
    { label: t('detail.pipelineLead'), done: true, detail: `${t(`statuses.${lead.status}`)} · ${lead.source}` },
    {
      label: t('detail.pipelineCustomer'),
      done: Boolean(customer),
      detail: customer ? `${customer.customerNo} — ${customer.name}` : t('detail.pipelinePending'),
      href: customer ? `/${locale}/admin/customers/${customer.id}` : undefined,
    },
    {
      label: t('detail.pipelineQuotation'),
      done: Boolean(billing && billing.quotations.length > 0),
      detail: billing ? `${billing.quotations.length}` : '—',
      href: `/${locale}/admin/billing/quotations`,
    },
    {
      label: t('detail.pipelineInvoice'),
      done: Boolean(billing && billing.lifetimeBilledFils > 0),
      detail: billing ? formatAed(billing.lifetimeBilledFils) : '—',
      href: `/${locale}/admin/billing/invoices`,
    },
    {
      label: t('detail.pipelineServiceRequest'),
      done: requests.length > 0,
      detail: `${requests.length}`,
      href: customer ? `/${locale}/admin/customers/${customer.id}` : undefined,
    },
    {
      label: t('detail.pipelineFeedback'),
      done: submittedReviews.length > 0,
      detail: reviewStats?.averageRating ? `★ ${reviewStats.averageRating}/5` : '—',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/${locale}/admin/leads`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
          {t('detail.back')}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">{lead.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {lead.subject} · {lead.createdAt ? formatAdminDate(lead.createdAt, locale) : ''}
        </p>
      </div>

      {/* Pipeline: lead → customer → quotation → invoice → service → feedback */}
      <section className="rounded-lg border bg-card p-4">
        <h2 className="mb-3 font-headline font-semibold">{t('detail.pipeline')}</h2>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {steps.map((step) => (
            <li key={step.label} className="flex items-start gap-2 rounded-md border p-3">
              {step.done ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
              ) : (
                <Circle className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
              )}
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {step.href ? (
                    <Link href={step.href} className="hover:text-primary hover:underline">{step.label}</Link>
                  ) : (
                    step.label
                  )}
                </p>
                <p className="truncate text-sm text-muted-foreground">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
        {requests.length > 0 && (
          <ul className="mt-3 divide-y rounded-md border">
            {requests.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center gap-2 p-2.5 text-sm">
                <Link
                  href={`/${locale}/admin/service-requests/${request.id}`}
                  className="font-mono font-medium hover:text-primary hover:underline"
                >
                  {request.reference}
                </Link>
                <span className="text-muted-foreground">{request.service}</span>
                <span className="ms-auto text-muted-foreground">{request.status} · {request.stage}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <AdminLeadDetailPanel
        lead={{
          ...lead,
          createdAtLabel: formatAdminDate(lead.createdAt, locale),
          convertedAtLabel: lead.convertedAt ? formatAdminDate(lead.convertedAt, locale) : undefined,
        }}
        teamEmails={await getTeamEmails(session.email)}
        notes={notes.map((note) => ({
          ...note,
          createdAtLabel: formatAdminDate(note.createdAt, locale),
        }))}
      />

      {submittedReviews.length > 0 && (
        <section className="space-y-3 rounded-lg border bg-card p-4">
          <h2 className="font-headline font-semibold">{t('feedback.title')}</h2>
          <ul className="space-y-2">
            {submittedReviews.map((review) => (
              <li key={review.id} className="rounded-md border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <ReviewStars rating={review.rating} />
                  <span className="text-xs text-muted-foreground">
                    {review.submittedAt ? formatAdminDate(review.submittedAt, locale) : ''}
                  </span>
                  {review.wouldRecommend !== undefined && (
                    <span className="text-xs text-muted-foreground">
                      {review.wouldRecommend ? t('feedback.recommendYes') : t('feedback.recommendNo')}
                    </span>
                  )}
                </div>
                {review.comment && <p className="mt-1 whitespace-pre-wrap text-sm">{review.comment}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="overflow-hidden rounded-lg border bg-card">
        <div className="border-b p-4">
          <h2 className="font-headline text-lg font-semibold">{t('detail.activity')}</h2>
        </div>
        {audit.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{t('detail.noActivity')}</p>
        ) : (
          <ul className="divide-y">
            {audit.map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-4 p-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">{entry.action}</p>
                  {entry.detail ? <p className="font-mono text-xs text-muted-foreground">{entry.detail}</p> : null}
                </div>
                <div className="shrink-0 text-end text-muted-foreground">
                  <p className="text-sm">{entry.actor}</p>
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
