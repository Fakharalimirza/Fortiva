export const dynamic = 'force-dynamic';

import Link from 'next/link';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import { listInvoices } from '@/lib/internal/billing-service';
import { AdminBillingTable, type BillingListRow } from '@/components/admin/admin-billing-table';
import { formatAdminDate } from '@/components/admin/admin-utils';
import { Button } from '@/components/ui/button';

type PageProps = { params: Promise<{ locale: string }> };

export default async function AdminBillingInvoicesPage({ params }: PageProps) {
  const session = await requireAdmin();
  const { locale } = await params;
  assertPermission(session, 'billing.view', locale);
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.billing');
  const invoices = await listInvoices();

  const rows: BillingListRow[] = invoices.map((invoice) => ({
    id: invoice.id,
    kind: 'invoice',
    numberLabel: invoice.number ?? t('invoices.draftLabel'),
    status: invoice.displayStatus,
    customerName: invoice.customer.name,
    totalFils: invoice.totals.totalFils,
    balanceFils: invoice.balanceFils,
    dateLabel: `${formatAdminDate(invoice.createdAt, locale)}${invoice.dueDate ? ` · ${invoice.dueDate}` : ''}`,
    dateISO: invoice.createdAt.slice(0, 10),
    reminderCategory: invoice.reminderCategory,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight">{t('invoices.listTitle')}</h1>
        </div>
        <Button asChild>
          <Link href={`/${locale}/admin/billing/invoices/new`}>{t('common.newInvoice')}</Link>
        </Button>
      </div>
      <AdminBillingTable kind="invoice" rows={rows} />
    </div>
  );
}
