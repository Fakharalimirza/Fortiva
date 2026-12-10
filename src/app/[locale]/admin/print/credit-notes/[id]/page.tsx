import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import { getBillingRepository } from '@/lib/internal/billing-repository';
import { getSettingsValues, getSiteAssetViews } from '@/lib/internal/settings-service';
import { BillingDocument } from '@/components/admin/billing-document';
import { AdminPrintButton } from '@/components/admin/admin-print-button';

type PageProps = { params: Promise<{ locale: string; id: string }> };

export default async function AdminPrintCreditNotePage({ params }: PageProps) {
  const session = await requireAdmin();
  const { locale, id } = await params;
  assertPermission(session, 'billing.view', locale);
  const [notes, values, assets] = await Promise.all([
    getBillingRepository().listCreditNotes(),
    getSettingsValues(),
    getSiteAssetViews(),
  ]);
  const note = notes.find((n) => n.id === id);
  if (!note) notFound();

  const invoice = await getBillingRepository().getInvoice(note.invoiceId);
  const t = await getTranslations({ locale, namespace: 'Admin.billing.print' });

  return (
    <div className="min-h-screen bg-neutral-100 p-4 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-[820px] justify-end print:hidden">
        <AdminPrintButton label={t('printButton')} />
      </div>
      <BillingDocument
        kind="creditNote"
        doc={note}
        invoiceNumber={invoice?.number}
        values={values}
        letterheadUrl={assets.letterhead?.url}
        locale={locale}
      />
    </div>
  );
}
