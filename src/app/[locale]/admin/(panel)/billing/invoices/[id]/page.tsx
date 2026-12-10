import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import { getInvoice } from '@/lib/internal/billing-service';
import { getBillingRepository } from '@/lib/internal/billing-repository';
import { getQuotationForPrint } from '@/lib/internal/billing-service';
import { getServiceRequest } from '@/lib/internal/service';
import { getSettingsValues } from '@/lib/internal/settings-service';
import { numberSetting } from '@/lib/settings';
import { todayDubai } from '@/lib/internal/billing/rules';
import { AdminBillingStatusBadge } from '@/components/admin/admin-billing-shared';
import { formatAed } from '@/components/admin/admin-utils';
import { AdminBillingBuilder } from '@/components/admin/admin-billing-builder';
import { listCatalog } from '@/lib/internal/catalog-service';
import {
  IssueCreditNoteForm,
  IssueInvoiceButton,
  RecordPaymentForm,
  SendInvoiceButton,
  SendReminderButton,
  VoidCreditNoteForm,
  VoidInvoiceForm,
  VoidPaymentForm,
} from '@/components/admin/admin-billing-detail-actions';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function InvoiceDetailPage({ params }: PageProps) {
  const session = await requireAdmin();
  const { locale, id } = await params;
  assertPermission(session, 'billing.view', locale);
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.billing');

  const invoice = await getInvoice(id);
  if (!invoice) notFound();

  const repo = getBillingRepository();
  const [payments, creditNotes, request, sourceQuote, values, catalog] = await Promise.all([
    repo.listPaymentsByInvoice(id),
    repo.listCreditNotesByInvoice(id),
    invoice.requestId ? getServiceRequest(invoice.requestId) : Promise.resolve(null),
    invoice.quotationId ? getQuotationForPrint(invoice.quotationId) : Promise.resolve(null),
    getSettingsValues(),
    listCatalog(),
  ]);

  const isDraft = invoice.status === 'draft';
  const canPay = invoice.status === 'issued' || invoice.status === 'paid';

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/${locale}/admin/billing/invoices`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
          {t('common.backToBilling')}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <span className="font-mono text-lg font-bold">
            {invoice.number ?? t('invoices.draftLabel')}
          </span>
          <AdminBillingStatusBadge status={invoice.displayStatus} />
          <span className="text-lg font-semibold">{formatAed(invoice.totals.totalFils)}</span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('invoices.customer')}:{' '}
          <Link href={`/${locale}/admin/customers/${invoice.customerId}`} className="font-medium text-foreground hover:underline">
            {invoice.customer.name}
          </Link>
          {request && (
            <>
              {' · '}
              <Link href={`/${locale}/admin/service-requests/${request.id}`} className="font-medium text-foreground hover:underline">
                {request.reference}
              </Link>
            </>
          )}
          {sourceQuote && (
            <>
              {' · '}
              <Link href={`/${locale}/admin/billing/quotations/${sourceQuote.id}`} className="font-medium text-foreground hover:underline">
                {sourceQuote.number}
              </Link>
            </>
          )}
          {' · '}
          {t('invoices.issueDate')} {invoice.issueDate}
          {invoice.dueDate && (
            <>
              {' · '}
              {t('invoices.dueDate')} {invoice.dueDate}
            </>
          )}
          {invoice.supplyDate && (
            <>
              {' · '}
              {t('invoices.supplyDate')} {invoice.supplyDate}
            </>
          )}
        </p>
        {invoice.customer.email ? (
          <p className="text-sm text-muted-foreground">{invoice.customer.email}</p>
        ) : (
          <p className="mt-1 text-sm text-amber-600">{t('form.emailRequired')}</p>
        )}
        {invoice.voidReason && (
          <p className="mt-1 text-sm text-muted-foreground">
            {t('form.reason')}: {invoice.voidReason}
          </p>
        )}
      </div>

      {/* Lines + totals ----------------------------------------------- */}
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
              {invoice.lines.map((line, i) => (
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
            <dd>{formatAed(invoice.totals.subtotalFils)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{t('form.discountTotal')}</dt>
            <dd>−{formatAed(invoice.totals.discountFils)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{t('form.vatTotal')}</dt>
            <dd>{formatAed(invoice.totals.vatFils)}</dd>
          </div>
          <div className="flex justify-between border-t pt-1 font-bold">
            <dt>{t('form.grandTotal')}</dt>
            <dd>{formatAed(invoice.totals.totalFils)}</dd>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <dt>{t('invoices.paid')}</dt>
            <dd>{formatAed(invoice.paidFils)}</dd>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <dt>{t('invoices.credited')}</dt>
            <dd>{formatAed(invoice.creditedFils)}</dd>
          </div>
          <div className="flex justify-between font-bold">
            <dt>{t('invoices.balance')}</dt>
            <dd>{formatAed(invoice.balanceFils)}</dd>
          </div>
        </dl>
      </section>

      {/* Actions ------------------------------------------------------- */}
      <section className="space-y-4 rounded-lg border bg-card p-4">
        <h2 className="font-headline font-semibold">{t('invoices.detailTitle')}</h2>
        <div className="flex flex-wrap items-start gap-3">
          {isDraft && <IssueInvoiceButton id={invoice.id} version={invoice.version} />}
          {canPay && (
            <>
              <SendInvoiceButton id={invoice.id} version={invoice.version} />
              {invoice.balanceFils > 0 && <SendReminderButton kind="invoice" id={invoice.id} />}
            </>
          )}
          <Button asChild variant="outline">
            <Link href={`/${locale}/admin/print/invoices/${invoice.id}`} target="_blank" rel="noopener noreferrer">
              {t('common.print')}
            </Link>
          </Button>
        </div>
        {invoice.status !== 'void' && (
          <VoidInvoiceForm id={invoice.id} version={invoice.version} />
        )}
      </section>

      {/* Draft editing -------------------------------------------------- */}
      {isDraft && (
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-4 font-headline font-semibold">{t('common.saveChanges')}</h2>
          <AdminBillingBuilder
            kind="invoice"
            mode="edit"
            documentId={invoice.id}
            version={invoice.version}
            customers={[]}
            requests={[]}
            catalog={catalog}
            initial={{
              customerId: invoice.customerId,
              requestId: invoice.requestId,
              issueDate: invoice.issueDate,
              dueDate: invoice.dueDate,
              supplyDate: invoice.supplyDate,
              notes: invoice.notes,
              terms: invoice.terms,
              lines: invoice.lines,
            }}
            defaultVatRateBp={numberSetting(values, 'vat_rate_bp', 500)}
          />
        </section>
      )}

      {/* Payments ------------------------------------------------------- */}
      <section className="overflow-hidden rounded-lg border bg-card">
        <div className="border-b p-4">
          <h2 className="font-headline text-lg font-semibold">{t('payments.listTitle')}</h2>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="text-start">{t('payments.receipt')}</TableHead>
              <TableHead className="text-start">{t('form.paidAt')}</TableHead>
              <TableHead className="text-start">{t('form.method')}</TableHead>
              <TableHead className="text-start">{t('form.amount')}</TableHead>
              <TableHead className="text-start">{t('payments.statusActive')}</TableHead>
              <TableHead className="text-start" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-20 text-center text-sm text-muted-foreground">
                  {t('payments.empty')}
                </TableCell>
              </TableRow>
            ) : (
              payments.map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell className="font-mono text-xs">{payment.receiptNo}</TableCell>
                  <TableCell className="text-sm">{payment.paidAt}</TableCell>
                  <TableCell className="text-sm">
                    {t(`methods.${payment.method}` as 'methods.cash')}
                    {payment.reference ? ` · ${payment.reference}` : ''}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">{formatAed(payment.amountFils)}</TableCell>
                  <TableCell className="text-sm">
                    {payment.voidedAt ? t('payments.statusVoid') : t('payments.statusActive')}
                  </TableCell>
                  <TableCell>
                    {!payment.voidedAt && <VoidPaymentForm paymentId={payment.id} />}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        {canPay && invoice.balanceFils > 0 && (
          <div className="border-t p-4">
            <RecordPaymentForm invoiceId={invoice.id} today={todayDubai()} />
          </div>
        )}
      </section>

      {/* Credit notes --------------------------------------------------- */}
      <section className="space-y-4 rounded-lg border bg-card p-4">
        <h2 className="font-headline text-lg font-semibold">{t('creditNotes.title')}</h2>
        {creditNotes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('creditNotes.empty')}</p>
        ) : (
          <ul className="space-y-3">
            {creditNotes.map((note) => (
              <li key={note.id} className="flex flex-wrap items-start gap-3 rounded-md border p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-sm font-medium">
                    {note.number}{' '}
                    <span className="text-muted-foreground">· {note.issueDate}</span>
                  </p>
                  <p className="text-sm">{note.description}</p>
                  <p className="text-sm text-muted-foreground">
                    {note.reason} — {formatAed(note.totalFils)}
                    {note.status === 'void' ? ` · ${t('payments.statusVoid')}` : ''}
                  </p>
                </div>
                {note.status === 'issued' && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/${locale}/admin/print/credit-notes/${note.id}`} target="_blank" rel="noopener noreferrer">
                      {t('common.print')}
                    </Link>
                  </Button>
                )}
                {note.status === 'issued' && <VoidCreditNoteForm id={note.id} />}
              </li>
            ))}
          </ul>
        )}
        {canPay && <IssueCreditNoteForm invoiceId={invoice.id} />}
      </section>
    </div>
  );
}

function formatQuantity(milli: number): string {
  const whole = Math.floor(milli / 1000);
  const frac = String(milli % 1000).padStart(3, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : String(whole);
}
