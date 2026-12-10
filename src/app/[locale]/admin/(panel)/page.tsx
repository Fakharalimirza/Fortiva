import Link from 'next/link';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { ClipboardList, Mail, Search, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { assertPermission, requireAdmin } from '@/lib/internal/auth';
import { listCustomers, listLeads, listServiceRequests } from '@/lib/internal/service';
import { Button } from '@/components/ui/button';

type AdminDashboardPageProps = {
  params: Promise<{ locale: string }>;
};

export default async function AdminDashboardPage({ params }: AdminDashboardPageProps) {
  const session = await requireAdmin();
  const { locale } = await params;
  assertPermission(session, 'dashboard.view', locale);
  // Seed next-intl's per-request locale cache before the first translation read.
  unstable_setRequestLocale(locale);
  const t = await getTranslations('Admin.dashboard');
  const tTracking = await getTranslations('Admin.tracking');

  const [customers, serviceRequests, leads] = await Promise.all([
    listCustomers(),
    listServiceRequests(),
    listLeads(),
  ]);
  const base = `/${locale}`;

  const stats: Array<{ label: string; href: string; value: number; icon: LucideIcon }> = [
    { label: t('stats.customers'), href: `${base}/admin/customers`, value: customers.length, icon: Users },
    {
      label: t('stats.serviceRequests'),
      href: `${base}/admin/service-requests`,
      value: serviceRequests.length,
      icon: ClipboardList,
    },
    { label: t('stats.leads'), href: `${base}/admin/leads`, value: leads.length, icon: Mail },
  ];

  return (
    <div className="space-y-6">
      <p className="max-w-2xl text-sm text-muted-foreground">{t('subtitle')}</p>

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <Link
            key={stat.href}
            href={stat.href}
            className="group rounded-lg border bg-card p-5 transition-colors hover:border-primary/40 hover:bg-accent/40"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">{stat.label}</p>
              <stat.icon
                className="h-5 w-5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
                aria-hidden
              />
            </div>
            <p className="mt-3 text-3xl font-semibold">{stat.value}</p>
          </Link>
        ))}
      </div>

      <section className="rounded-lg border bg-card p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-headline text-base font-semibold">{tTracking('title')}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{tTracking('subtitle')}</p>
          </div>
          <Button asChild variant="outline" className="sm:shrink-0">
            <Link href={`${base}/admin/tracking`}>
              <Search aria-hidden />
              {t('openTracking')}
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
