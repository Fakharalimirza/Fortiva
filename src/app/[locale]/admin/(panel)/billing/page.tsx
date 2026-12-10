export const dynamic = 'force-dynamic';

import Link from 'next/link';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { AlertTriangle, Clock, FileText, ReceiptText } from 'lucide-react';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import { listInvoices, listQuotations } from '@/lib/internal/billing-service';
import { todayDubai } from '@/lib/internal/billing/rules';
import { getBillingRepository } from '@/lib/internal/billing-repository';
import { AdminBillingStatusBadge } from '@/components/admin/admin-billing-shared';
import { formatAed } from '@/components/admin/admin-utils';
import { SendReminderButton } from '@/components/admin/admin-billing-detail-actions';
import { formatAdminDate } from '@/components/admin/admin-utils';
import { Button } from '@/components/ui/button';

type BillingOverviewPageProps = {
  params: Promise<{ locale: string }>;
};

export default async function BillingOverviewPage({ params }: BillingOverviewPageProps) {
  const session = await requireAdmin();
  const { locale } = await params;
  assertPermission(session, 'billing.view', locale);
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.billing');

  const [quotes, invoices, payments] = await Promise.all([
    listQuotations(),
    listInvoices(),
    getBillingRepository().listPayments(),
  ]);
  const today = todayDubai();
  const monthStart = `${today.slice(0, 7)}-01`;
  const paidThisMonth = payments
    .filter((p) => !p.voidedAt && p.paidAt >= monthStart)
    .reduce((s, p) => s + p.amountFils, 0);
  const outstanding = invoices
    .filter((i) => i.status === 'issued' || i.status === 'paid')
    .reduce((s, i) => s + Math.max(0, i.balanceFils), 0);
  const overdue = invoices.filter((i) => i.displayStatus === 'overdue');
  const awaiting = quotes.filter((q) => q.reminderCategory === 'quote_awaiting_response');
  const expiring = quotes.filter((q) => q.reminderCategory === 'quote_expiring');
  const dueSoon = invoices.filter((i) => i.reminderCategory === 'invoice_due_soon');

  const cards = [
    { label: t('overview.outstanding'), value: formatAed(outstanding), icon: ReceiptText },
    { label: t('overview.overdue'), value: String(overdue.length), icon: AlertTriangle },
    { label: t('overview.awaitingQuotes'), value: String(awaiting.length + expiring.length), icon: Clock },
    { label: t('invoices.paid'), value: formatAed(paidThisMonth), icon: FileText },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight">{t('title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        <Button asChild>
          <Link href={`/${locale}/admin/billing/quotations/new`}>{t('common.newQuotation')}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/${locale}/admin/billing/invoices/new`}>{t('common.newInvoice')}</Link>
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="rounded-lg border bg-card p-4">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <card.icon className="h-4 w-4" aria-hidden /> {card.label}
            </p>
            <p className="mt-2 text-2xl font-bold">{card.value}</p>
          </div>
        ))}
      </div>

      <section className="rounded-lg border bg-card p-4">
        <h2 className="font-headline text-lg font-semibold">{t('overview.needsAttention')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('overview.attentionHint')}</p>
        <div className="mt-4 space-y-5">
          <AttentionGroup
            title={t('overview.categories.quote_awaiting_response')}
            empty={awaiting.length === 0 && expiring.length === 0}
          >
            {[...awaiting, ...expiring].map((quote) => (
              <div key={quote.id} className="flex flex-wrap items-center gap-2 rounded-md border p-3">
                <Link
                  href={`/${locale}/admin/billing/quotations/${quote.id}`}
                  className="font-mono text-sm font-medium hover:text-primary hover:underline"
                >
                  {quote.number}
                </Link>
                <span className="text-sm">{quote.customer.name}</span>
                <AdminBillingStatusBadge status={quote.status} />
                <span className="text-sm text-muted-foreground">
                  {t('quotations.validUntil')} {quote.validUntil} · {formatAed(quote.totals.totalFils)}
                </span>
                <span className="ms-auto">
                  <SendReminderButton kind="quotation" id={quote.id} />
                </span>
              </div>
            ))}
          </AttentionGroup>

          <AttentionGroup
            title={t('overview.categories.invoice_overdue')}
            empty={overdue.length === 0}
          >
            {overdue.map((invoice) => (
              <div key={invoice.id} className="flex flex-wrap items-center gap-2 rounded-md border p-3">
                <Link
                  href={`/${locale}/admin/billing/invoices/${invoice.id}`}
                  className="font-mono text-sm font-medium hover:text-primary hover:underline"
                >
                  {invoice.number}
                </Link>
                <span className="text-sm">{invoice.customer.name}</span>
                <AdminBillingStatusBadge status={invoice.displayStatus} />
                <span className="text-sm text-muted-foreground">
                  {t('invoices.dueDate')} {invoice.dueDate} · {formatAed(invoice.balanceFils)}
                </span>
                <span className="ms-auto">
                  <SendReminderButton kind="invoice" id={invoice.id} />
                </span>
              </div>
            ))}
          </AttentionGroup>

          <AttentionGroup
            title={t('overview.categories.invoice_due_soon')}
            empty={dueSoon.length === 0}
          >
            {dueSoon.map((invoice) => (
              <div key={invoice.id} className="flex flex-wrap items-center gap-2 rounded-md border p-3">
                <Link
                  href={`/${locale}/admin/billing/invoices/${invoice.id}`}
                  className="font-mono text-sm font-medium hover:text-primary hover:underline"
                >
                  {invoice.number}
                </Link>
                <span className="text-sm">{invoice.customer.name}</span>
                <AdminBillingStatusBadge status={invoice.displayStatus} />
                <span className="text-sm text-muted-foreground">
                  {t('invoices.dueDate')} {invoice.dueDate} · {formatAed(invoice.balanceFils)}
                </span>
                <span className="ms-auto">
                  <SendReminderButton kind="invoice" id={invoice.id} />
                </span>
              </div>
            ))}
          </AttentionGroup>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <RecentList
          title={t('overview.recentQuotes')}
          viewAllHref={`/${locale}/admin/billing/quotations`}
          viewAllLabel={t('customerSection.viewAll')}
          empty={quotes.length === 0}
        >
          {quotes.slice(0, 5).map((quote) => (
            <Row
              key={quote.id}
              href={`/${locale}/admin/billing/quotations/${quote.id}`}
              label={quote.number}
              meta={`${quote.customer.name} · ${formatAed(quote.totals.totalFils)} · ${formatAdminDate(quote.createdAt, locale)}`}
              status={quote.status}
            />
          ))}
        </RecentList>
        <RecentList
          title={t('overview.recentInvoices')}
          viewAllHref={`/${locale}/admin/billing/invoices`}
          viewAllLabel={t('customerSection.viewAll')}
          empty={invoices.length === 0}
        >
          {invoices.slice(0, 5).map((invoice) => (
            <Row
              key={invoice.id}
              href={`/${locale}/admin/billing/invoices/${invoice.id}`}
              label={invoice.number ?? t('invoices.draftLabel')}
              meta={`${invoice.customer.name} · ${formatAed(invoice.totals.totalFils)} · ${formatAdminDate(invoice.createdAt, locale)}`}
              status={invoice.displayStatus}
            />
          ))}
        </RecentList>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link href={`/${locale}/admin/billing/quotations`}>{t('quotations.listTitle')}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/${locale}/admin/billing/invoices`}>{t('invoices.listTitle')}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/${locale}/admin/billing/payments`}>{t('payments.listTitle')}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/${locale}/admin/settings`}>{locale === 'ar' ? 'الإعدادات' : 'Settings'}</Link>
        </Button>
      </div>
    </div>
  );
}

function AttentionGroup({
  title,
  empty,
  children,
}: {
  title: string;
  empty: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      {empty ? (
        <p className="text-sm text-muted-foreground">—</p>
      ) : (
        <div className="space-y-2">{children}</div>
      )}
    </div>
  );
}

function RecentList({
  title,
  viewAllHref,
  viewAllLabel,
  empty,
  children,
}: {
  title: string;
  viewAllHref: string;
  viewAllLabel: string;
  empty: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border bg-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-headline font-semibold">{title}</h2>
        <Link href={viewAllHref} className="text-sm font-medium text-primary hover:underline">
          {viewAllLabel}
        </Link>
      </div>
      {empty ? <p className="text-sm text-muted-foreground">—</p> : <ul className="divide-y">{children}</ul>}
    </section>
  );
}

function Row({
  href,
  label,
  meta,
  status,
}: {
  href: string;
  label: string;
  meta: string;
  status: string;
}) {
  return (
    <li className="flex flex-wrap items-center gap-2 py-2">
      <Link href={href} className="font-mono text-sm font-medium hover:text-primary hover:underline">
        {label}
      </Link>
      <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{meta}</span>
      <AdminBillingStatusBadge status={status} />
    </li>
  );
}
