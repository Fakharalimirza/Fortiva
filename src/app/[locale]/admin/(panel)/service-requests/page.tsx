import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import {
  listServiceRequestCommentCounts,
  listServiceRequests,
} from '@/lib/internal/service';
import {
  AdminServiceRequestsTable,
  type AdminServiceRequestRow,
} from '@/components/admin/admin-service-requests-table';
import { formatAdminDate, newestFirst } from '@/components/admin/admin-utils';

type AdminServiceRequestsPageProps = {
  params: Promise<{ locale: string }>;
};

export default async function AdminServiceRequestsPage({
  params,
}: AdminServiceRequestsPageProps) {
  const session = await requireAdmin();
  const { locale } = await params;
  assertPermission(session, 'requests.view', locale);
  // Seed next-intl's per-request locale cache before the first translation read.
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.serviceRequests');
  const [serviceRequests, commentCounts] = await Promise.all([
    listServiceRequests(),
    listServiceRequestCommentCounts(),
  ]);

  // Dates are formatted here on the server so the browser never re-renders them differently.
  const rows: AdminServiceRequestRow[] = newestFirst(serviceRequests).map(
    ({ createdAt, ...serviceRequest }) => ({
      ...serviceRequest,
      createdAtLabel: formatAdminDate(createdAt, locale),
    createdAtISO: createdAt,
      commentCount: commentCounts[serviceRequest.id] ?? 0,
    }),
  );

  return (
    <div className="space-y-6">
      <p className="max-w-2xl text-sm text-muted-foreground">{t('subtitle')}</p>
      <AdminServiceRequestsTable serviceRequests={rows} />
    </div>
  );
}
