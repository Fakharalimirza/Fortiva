export const dynamic = 'force-dynamic';

import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { requirePermission } from '@/lib/internal/auth';
import { listUsers } from '@/lib/internal/user-service';
import { AdminUsersManager } from '@/components/admin/admin-users-manager';

type PageProps = { params: Promise<{ locale: string }> };

export default async function AdminUsersPage({ params }: PageProps) {
  const { locale } = await params;
  unstable_setRequestLocale(locale);
  const session = await requirePermission('users.manage', locale);
  const t = await getTranslations('Admin.users');
  const users = await listUsers();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('title')}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>
      <AdminUsersManager users={users} currentUserId={session.id} />
    </div>
  );
}
