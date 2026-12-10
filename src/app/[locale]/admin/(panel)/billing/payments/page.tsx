export const dynamic = 'force-dynamic';

import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import { getBillingRepository } from '@/lib/internal/billing-repository';
import { getInvoice } from '@/lib/internal/billing-service';
import { AdminPaymentsTable, type AdminPaymentRow } from '@/components/admin/admin-payments-table';

type PageProps = { params: Promise<{ locale: string }> };

export default async function BillingPaymentsPage({ params }: PageProps) {
  const session = await requireAdmin();
  const { locale } = await params;
  assertPermission(session, 'billing.view', locale);
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.billing');

  const payments = (await getBillingRepository().listPayments()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  const invoiceLabels = new Map<string, string>();
  for (const payment of payments) {
    if (!invoiceLabels.has(payment.invoiceId)) {
      const invoice = await getInvoice(payment.invoiceId);
      invoiceLabels.set(payment.invoiceId, invoice?.number ?? invoice?.customer.name ?? '—');
    }
  }

  const rows: AdminPaymentRow[] = payments.map((payment) => ({
    id: payment.id,
    receiptNo: payment.receiptNo,
    invoiceId: payment.invoiceId,
    invoiceLabel: invoiceLabels.get(payment.invoiceId) ?? '—',
    amountFils: payment.amountFils,
    method: payment.method,
    reference: payment.reference,
    paidAt: payment.paidAt,
    voidedAt: payment.voidedAt,
  }));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">{t('payments.listTitle')}</h1>
      <AdminPaymentsTable payments={rows} />
    </div>
  );
}
