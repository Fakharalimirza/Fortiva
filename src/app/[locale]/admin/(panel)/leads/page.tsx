export const dynamic = 'force-dynamic';

import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { CheckCircle2, Clock, Star, UserCheck, Users } from 'lucide-react';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import { getLeadStats, listLeads } from '@/lib/internal/service';
import { getReviewStats } from '@/lib/internal/review-service';
import { AdminLeadsTable, type AdminLeadRow } from '@/components/admin/admin-leads-table';
import { formatAdminDate, newestFirst } from '@/components/admin/admin-utils';

type AdminLeadsPageProps = {
  params: Promise<{ locale: string }>;
};

export default async function AdminLeadsPage({ params }: AdminLeadsPageProps) {
  const session = await requireAdmin();
  const { locale } = await params;
  assertPermission(session, 'leads.view', locale);
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.leads');
  const [leads, stats, reviewStats] = await Promise.all([
    listLeads(),
    getLeadStats(),
    getReviewStats(),
  ]);

  const rows: AdminLeadRow[] = newestFirst(leads).map(({ createdAt, ...lead }) => ({
    ...lead,
    createdAtLabel: formatAdminDate(createdAt, locale),
    createdAtISO: createdAt,
  }));

  const cards = [
    { label: t('stats.total'), value: String(stats.total), icon: Users },
    { label: t('stats.open'), value: String(stats.openCount), icon: Clock },
    { label: t('stats.qualified'), value: String(stats.byStatus['qualified'] ?? 0), icon: UserCheck },
    {
      label: t('stats.converted'),
      value: `${stats.converted} (${stats.conversionRate}%)`,
      icon: CheckCircle2,
    },
    { label: t('stats.unassigned'), value: String(stats.unassigned), icon: Users },
    {
      label: t('stats.avgRating'),
      value: reviewStats.averageRating ? `${reviewStats.averageRating}/5 (${reviewStats.submitted})` : '—',
      icon: Star,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('title')}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map((card) => (
          <div key={card.label} className="rounded-lg border bg-card p-4">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <card.icon className="h-4 w-4 shrink-0" aria-hidden /> {card.label}
            </p>
            <p className="mt-2 text-xl font-bold">{card.value}</p>
          </div>
        ))}
      </div>
      <AdminLeadsTable leads={rows} currentUserEmail={session.email} />
    </div>
  );
}
