import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import { getInvoiceForPrint } from '@/lib/internal/billing-service';
import { getSettingsValues, getSiteAssetViews } from '@/lib/internal/settings-service';
import { BillingDocument } from '@/components/admin/billing-document';
import { AdminPrintButton } from '@/components/admin/admin-print-button';

type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function AdminPrintInvoicePage({ params }: PageProps) {
  const session = await requireAdmin();
  const { locale, id } = await params;
  assertPermission(session, 'billing.view', locale);
  const [invoice, values, assets] = await Promise.all([
    getInvoiceForPrint(id),
    getSettingsValues(),
    getSiteAssetViews(),
  ]);
  if (!invoice) notFound();
  const t = await getTranslations({ locale, namespace: 'Admin.billing.print' });

  return (
    <div className="min-h-screen bg-neutral-100 p-4 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-[820px] justify-end print:hidden">
        <AdminPrintButton label={t('printButton')} />
      </div>
      <BillingDocument kind="invoice" doc={invoice} values={values} letterheadUrl={assets.letterhead?.url} locale={locale} />
    </div>
  );
}
