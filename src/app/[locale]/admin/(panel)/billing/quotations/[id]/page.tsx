import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import { getQuotation } from '@/lib/internal/billing-service';
import { getServiceRequest } from '@/lib/internal/service';
import { getSettingsValues } from '@/lib/internal/settings-service';
import { numberSetting } from '@/lib/settings';
import { AdminBillingStatusBadge } from '@/components/admin/admin-billing-shared';
import { formatAed } from '@/components/admin/admin-utils';
import { AdminBillingBuilder } from '@/components/admin/admin-billing-builder';
import { listCatalog } from '@/lib/internal/catalog-service';
import {
  ConvertQuotationButton,
  DuplicateQuotationButton,
  MarkAcceptedButton,
  MarkDeclinedButton,
  SendQuotationButton,
  SendReminderButton,
  VoidQuotationForm,
} from '@/components/admin/admin-billing-detail-actions';
import { Button } from '@/components/ui/button';

function formatQuantity(milli: number): string {
  const whole = Math.floor(milli / 1000);
  const frac = String(milli % 1000).padStart(3, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : String(whole);
}

type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function QuotationDetailPage({ params }: PageProps) {
  const session = await requireAdmin();
  const { locale, id } = await params;
  assertPermission(session, 'billing.view', locale);
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.billing');

  const quote = await getQuotation(id);
  if (!quote) notFound();
  const [request, values, catalog] = await Promise.all([
    quote.requestId ? getServiceRequest(quote.requestId) : Promise.resolve(null),
    getSettingsValues(),
    listCatalog(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/${locale}/admin/billing/quotations`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
          {t('common.backToBilling')}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <span className="font-mono text-lg font-bold">{quote.number}</span>
          <AdminBillingStatusBadge status={quote.status} />
          <span className="text-lg font-semibold">{formatAed(quote.totals.totalFils)}</span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('quotations.customer')}:{' '}
          <Link href={`/${locale}/admin/customers/${quote.customerId}`} className="font-medium text-foreground hover:underline">
            {quote.customer.name}
          </Link>
          {request && (
            <>
              {' · '}
              <Link href={`/${locale}/admin/service-requests/${request.id}`} className="font-medium text-foreground hover:underline">
                {request.reference}
              </Link>
            </>
          )}
          {' · '}
          {t('quotations.issuedOn')} {quote.issueDate} · {t('quotations.validUntil')} {quote.validUntil}
        </p>
        {quote.customer.email && <p className="text-sm text-muted-foreground">{quote.customer.email}</p>}
        {!quote.customer.email && quote.status === 'draft' && (
          <p className="mt-1 text-sm text-amber-600">{t('form.emailRequired')}</p>
        )}
      </div>

      <LinesTable quote={quote} t={t} />

      {quote.notes && <TextBlock title={t('form.notes')} body={quote.notes} />}
      {quote.terms && <TextBlock title={t('form.terms')} body={quote.terms} />}
      {quote.status === 'accepted' && quote.responseName && (
        <p className="text-sm">
          {t('common.markAccepted')}: {quote.responseName}
          {quote.responseNote ? ` — ${quote.responseNote}` : ''}
        </p>
      )}
      {quote.status === 'declined' && (
        <p className="text-sm">
          {t('common.markDeclined')}
          {quote.responseNote ? `: ${quote.responseNote}` : ''}
        </p>
      )}
      {quote.voidReason && (
        <p className="text-sm text-muted-foreground">
          {t('form.reason')}: {quote.voidReason}
        </p>
      )}
      {quote.convertedInvoiceId && (
        <p className="text-sm">
          <Link
            href={`/${locale}/admin/billing/invoices/${quote.convertedInvoiceId}`}
            className="font-medium text-primary hover:underline"
          >
            {t('common.view')} →
          </Link>
        </p>
      )}

      {/* Actions ------------------------------------------------------- */}
      <section className="space-y-4 rounded-lg border bg-card p-4">
        <h2 className="font-headline font-semibold">{t('quotations.detailTitle')}</h2>
        <p className="text-sm text-muted-foreground">{t('quotations.staffOnlyNote')}</p>
        <div className="flex flex-wrap items-start gap-3">
          {(quote.status === 'draft' || quote.status === 'expired') && (
            <SendQuotationButton id={quote.id} version={quote.version} />
          )}
          {quote.status === 'sent' && (
            <>
              <MarkAcceptedButton id={quote.id} version={quote.version} />
              <MarkDeclinedButton id={quote.id} version={quote.version} />
              <SendReminderButton kind="quotation" id={quote.id} />
            </>
          )}
          {quote.status === 'accepted' && !quote.convertedInvoiceId && (
            <ConvertQuotationButton id={quote.id} version={quote.version} />
          )}
          {quote.status !== 'void' && <DuplicateQuotationButton id={quote.id} />}
          <Button asChild variant="outline">
            <Link href={`/${locale}/admin/print/quotations/${quote.id}`} target="_blank" rel="noopener noreferrer">
              {t('common.print')}
            </Link>
          </Button>
        </div>
        {quote.status !== 'void' && !quote.convertedInvoiceId && (
          <VoidQuotationForm id={quote.id} version={quote.version} />
        )}
      </section>

      {/* Draft editing -------------------------------------------------- */}
      {quote.status === 'draft' && (
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-4 font-headline font-semibold">{t('common.saveChanges')}</h2>
          <AdminBillingBuilder
            kind="quotation"
            mode="edit"
            documentId={quote.id}
            version={quote.version}
            customers={[]}
            requests={[]}
            catalog={catalog}
            initial={{
              customerId: quote.customerId,
              requestId: quote.requestId,
              issueDate: quote.issueDate,
              validUntil: quote.validUntil,
              notes: quote.notes,
              terms: quote.terms,
              lines: quote.lines,
            }}
            defaultVatRateBp={numberSetting(values, 'vat_rate_bp', 500)}
          />
        </section>
      )}
    </div>
  );
}

function LinesTable({
  quote,
  t,
}: {
  quote: Awaited<ReturnType<typeof getQuotation>> & object;
  t: Awaited<ReturnType<typeof getTranslations<'Admin.billing'>>>;
}) {
  return (
    <section className="overflow-hidden rounded-lg border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b bg-muted/40">
              <th className="p-3 text-start font-medium">{t('form.description')}</th>
              <th className="p-3 text-start font-medium">{t('form.quantity')}</th>
              <th className="p-3 text-start font-medium">{t('form.unitPrice')}</th>
              <th className="p-3 text-start font-medium">{t('form.discount')}</th>
              <th className="p-3 text-start font-medium">{t('form.vatRate')}</th>
              <th className="p-3 text-end font-medium">{t('form.lineTotal')}</th>
            </tr>
          </thead>
          <tbody>
            {quote.lines.map((line, i) => (
              <tr key={i} className="border-b last:border-0">
                <td className="p-3">{line.description}</td>
                <td className="p-3">{formatQuantity(line.quantityMilli)}</td>
                <td className="p-3">{formatAed(line.unitPriceFils)}</td>
                <td className="p-3">{line.discountFils ? formatAed(line.discountFils) : '—'}</td>
                <td className="p-3">{line.vatRateBp / 100}%</td>
                <td className="p-3 text-end font-medium">{formatAed(line.totalFils)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="ms-auto w-full max-w-xs space-y-1 p-4 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">{t('form.subtotal')}</dt>
          <dd>{formatAed(quote.totals.subtotalFils)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">{t('form.discountTotal')}</dt>
          <dd>−{formatAed(quote.totals.discountFils)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">{t('form.vatTotal')}</dt>
          <dd>{formatAed(quote.totals.vatFils)}</dd>
        </div>
        <div className="flex justify-between border-t pt-1 font-bold">
          <dt>{t('form.grandTotal')}</dt>
          <dd>{formatAed(quote.totals.totalFils)}</dd>
        </div>
      </dl>
    </section>
  );
}

function TextBlock({ title, body }: { title: string; body: string }) {
  return (
    <section className="rounded-lg border bg-card p-4">
      <h3 className="mb-1 text-sm font-semibold">{title}</h3>
      <p className="whitespace-pre-wrap text-sm text-muted-foreground">{body}</p>
    </section>
  );
}
