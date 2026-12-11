import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { requireAdmin } from '@/lib/internal/auth';
import { getUserById } from '@/lib/internal/user-service';
import { toUserView } from '@/lib/internal/users';
import { AdminProfileForm } from '@/components/admin/admin-profile-form';
import { Badge } from '@/components/ui/badge';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ force?: string }>;
};

export default async function AdminProfilePage({ params, searchParams }: PageProps) {
  const session = await requireAdmin();
  const { locale } = await params;
  const { force } = await searchParams;
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.users');

  const user = session.id !== 'env-admin' ? await getUserById(session.id) : null;
  const view = user ? toUserView(user) : null;
  const forced = Boolean(force || session.mustChangePassword);

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('profile.title')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('profile.subtitle')}</p>
      </div>
      <section className="space-y-2 rounded-lg border bg-card p-4 text-sm">
        <p>
          <span className="text-muted-foreground">{t('name')}:</span> {session.name}
        </p>
        <p>
          <span className="text-muted-foreground">{t('email')}:</span> <span dir="ltr">{session.email}</span>
        </p>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">{t('role')}:</span>
          <Badge variant="outline">{t(`roles.${session.role}`)}</Badge>
        </div>
        {view?.lastLoginAt && (
          <p>
            <span className="text-muted-foreground">{t('lastLogin')}:</span> {view.lastLoginAt}
          </p>
        )}
      </section>
      <AdminProfileForm forced={forced} />
    </div>
  );
}
