export const dynamic = 'force-dynamic';

import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { assertAnyPermission, requireAdmin } from '@/lib/internal/auth';
import { getSettingsValues, getSiteAssetViews } from '@/lib/internal/settings-service';
import { AdminSettingsForm } from '@/components/admin/admin-settings-form';
import { listCatalog } from '@/lib/internal/catalog-service';
import { hasPermission } from '@/lib/internal/users';

type AdminSettingsPageProps = {
  params: Promise<{ locale: string }>;
};

export default async function AdminSettingsPage({ params }: AdminSettingsPageProps) {
  const session = await requireAdmin();
  const { locale } = await params;
  assertAnyPermission(session, ['settings.general', 'settings.billing', 'settings.notifications', 'settings.mail'], locale);
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.settings');

  const [values, assets, catalog] = await Promise.all([getSettingsValues(), getSiteAssetViews(), listCatalog()]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('title')}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>
      <AdminSettingsForm
        values={values}
        assets={assets}
        catalog={catalog}
        role={session.role}
        canManageBranding={hasPermission(session.role, 'settings.general')}
      />
    </div>
  );
}
