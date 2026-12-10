import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { verifyBillingToken } from '@/lib/internal/billing/links';
import { getInvoiceForPrint, getQuotationForPrint } from '@/lib/internal/billing-service';
import { getSettingsValues, getSiteAssetViews } from '@/lib/internal/settings-service';
import { BillingDocument } from '@/components/admin/billing-document';
import { AdminPrintButton } from '@/components/admin/admin-print-button';

type PageProps = { params: Promise<{ locale: string; token: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { robots: { index: false, follow: false } };
}

export default async function PublicBillingDocumentPage({ params }: PageProps) {
  const { locale, token } = await params;
  const verified = verifyBillingToken(token);
  if (!verified) notFound();

  const [values, assets] = await Promise.all([getSettingsValues(), getSiteAssetViews()]);
  const t = await getTranslations({ locale, namespace: 'Admin.billing.print' });

  if (verified.kind === 'q') {
    const quote = await getQuotationForPrint(verified.id);
    // Drafts and voids never appear publicly.
    if (!quote || quote.status === 'draft' || quote.status === 'void') notFound();
    return (
      <div className="container py-6 print:py-0">
        <div className="mx-auto mb-4 flex max-w-[820px] justify-end print:hidden">
          <AdminPrintButton label={t('printButton')} />
        </div>
        <BillingDocument kind="quotation" doc={quote} values={values} letterheadUrl={assets.letterhead?.url} locale={locale} />
      </div>
    );
  }

  const invoice = await getInvoiceForPrint(verified.id);
  if (!invoice || invoice.status === 'draft' || invoice.status === 'void') notFound();
  return (
    <div className="container py-6 print:py-0">
      <div className="mx-auto mb-4 flex max-w-[820px] justify-end print:hidden">
        <AdminPrintButton label={t('printButton')} />
      </div>
      <BillingDocument kind="invoice" doc={invoice} values={values} letterheadUrl={assets.letterhead?.url} locale={locale} />
    </div>
  );
}
