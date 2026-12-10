import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import { listCustomers } from '@/lib/internal/service';
import {
  AdminCustomersTable,
  type AdminCustomerRow,
} from '@/components/admin/admin-customers-table';
import { formatAdminDate, newestFirst } from '@/components/admin/admin-utils';

type AdminCustomersPageProps = {
  params: Promise<{ locale: string }>;
};

export default async function AdminCustomersPage({ params }: AdminCustomersPageProps) {
  const session = await requireAdmin();
  const { locale } = await params;
  assertPermission(session, 'customers.view', locale);
  // Seed next-intl's per-request locale cache before the first translation read
  // (this page races the root layout otherwise -> "middleware didn't run" + notFound).
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.customers');
  const customers = await listCustomers();

  // Dates are formatted here on the server so the browser never re-renders them differently.
  const rows: AdminCustomerRow[] = newestFirst(customers).map(({ createdAt, ...customer }) => ({
    ...customer,
    createdAtLabel: formatAdminDate(createdAt, locale),
    createdAtISO: createdAt,
  }));

  return (
    <div className="space-y-6">
      <p className="max-w-2xl text-sm text-muted-foreground">{t('subtitle')}</p>
      <AdminCustomersTable customers={rows} />
    </div>
  );
}
