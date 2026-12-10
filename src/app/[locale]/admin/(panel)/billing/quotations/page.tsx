export const dynamic = 'force-dynamic';

import Link from 'next/link';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import { listQuotations } from '@/lib/internal/billing-service';
import { AdminBillingTable, type BillingListRow } from '@/components/admin/admin-billing-table';
import { formatAdminDate } from '@/components/admin/admin-utils';
import { Button } from '@/components/ui/button';

type PageProps = { params: Promise<{ locale: string }> };

export default async function AdminBillingQuotationsPage({ params }: PageProps) {
  const session = await requireAdmin();
  const { locale } = await params;
  assertPermission(session, 'billing.view', locale);
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.billing');
  const quotes = await listQuotations();

  const rows: BillingListRow[] = quotes.map((quote) => ({
    id: quote.id,
    kind: 'quotation',
    numberLabel: quote.number,
    status: quote.status,
    customerName: quote.customer.name,
    totalFils: quote.totals.totalFils,
    dateLabel: `${formatAdminDate(quote.createdAt, locale)} · ${quote.validUntil}`,
    dateISO: quote.createdAt.slice(0, 10),
    reminderCategory: quote.reminderCategory,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight">{t('quotations.listTitle')}</h1>
        </div>
        <Button asChild>
          <Link href={`/${locale}/admin/billing/quotations/new`}>{t('common.newQuotation')}</Link>
        </Button>
      </div>
      <AdminBillingTable kind="quotation" rows={rows} />
    </div>
  );
}
