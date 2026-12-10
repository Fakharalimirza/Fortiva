export const dynamic = 'force-dynamic';

import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import { listCustomers, listServiceRequests } from '@/lib/internal/service';
import { getSettingsValues } from '@/lib/internal/settings-service';
import { numberSetting } from '@/lib/settings';
import { addDays, todayDubai } from '@/lib/internal/billing/rules';
import { AdminBillingBuilder } from '@/components/admin/admin-billing-builder';
import { listCatalog } from '@/lib/internal/catalog-service';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ customerId?: string; requestId?: string }>;
};

export default async function NewQuotationPage({ params, searchParams }: PageProps) {
  const session = await requireAdmin();
  const { locale } = await params;
  assertPermission(session, 'billing.quotations', locale);
  const { customerId, requestId } = await searchParams;
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.billing');

  const [customers, requests, values, catalog] = await Promise.all([
    listCustomers(),
    listServiceRequests(),
    getSettingsValues(),
    listCatalog(),
  ]);
  const linkedRequest = requests.find((r) => r.id === requestId);
  const today = todayDubai();
  const validity = numberSetting(values, 'quote_validity_days', 14);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">{t('quotations.newTitle')}</h1>
      <AdminBillingBuilder
        kind="quotation"
        mode="create"
        customers={customers
          .filter((c) => c.status !== 'archived' && !c.mergedIntoId)
          .map((c) => ({ id: c.id, name: c.name, email: c.email, phone: c.phone, status: c.status }))}
        requests={requests.map((r) => ({
          id: r.id,
          reference: r.reference,
          customerId: r.customerId,
          service: r.service,
        }))}
        catalog={catalog}
        initial={{
          customerId: customerId ?? linkedRequest?.customerId ?? '',
          requestId,
          issueDate: today,
          validUntil: addDays(today, Math.max(1, validity)),
          lines: linkedRequest
            ? [
                {
                  description: linkedRequest.service,
                  quantityMilli: 1000,
                  unitPriceFils: 0,
                  discountFils: 0,
                  vatRateBp: numberSetting(values, 'vat_rate_bp', 500) === 0 ? 0 : 500,
                },
              ]
            : [],
          notes: linkedRequest?.description,
        }}
        defaultVatRateBp={numberSetting(values, 'vat_rate_bp', 500)}
      />
    </div>
  );
}
