'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  saveCustomerBillingProfileAction,
} from '@/app/[locale]/admin/(panel)/billing/actions';
import { AdminBillingStatusBadge, BILLING_IDLE } from './admin-billing-shared';
import { billingMessageKey, formatAed } from './admin-utils';

type CustomerBilling = {
  id: string;
  version: number;
  email?: string;
  billingAddress?: string;
  trn?: string;
  preferredLocale?: 'en' | 'ar';
  readOnly: boolean;
};

type DocSummary = {
  id: string;
  label: string;
  status: string;
  totalFils: number;
  meta: string;
};

/** Billing section on the customer detail page: summary, profile form, documents. */
export function AdminCustomerBilling({
  customer,
  outstandingFils,
  overdueCount,
  awaitingCount,
  lifetimeBilledFils,
  lifetimePaidFils,
  quotations,
  invoices,
}: {
  customer: CustomerBilling;
  outstandingFils: number;
  overdueCount: number;
  awaitingCount: number;
  lifetimeBilledFils: number;
  lifetimePaidFils: number;
  quotations: DocSummary[];
  invoices: DocSummary[];
}) {
  const t = useTranslations('Admin.billing');
  const locale = useLocale();
  const router = useRouter();
  const [state, action, pending] = useActionState(saveCustomerBillingProfileAction, BILLING_IDLE);
  const [billingAddress, setBillingAddress] = useState(customer.billingAddress ?? '');
  const [trn, setTrn] = useState(customer.trn ?? '');
  const [preferredLocale, setPreferredLocale] = useState<'en' | 'ar'>(customer.preferredLocale ?? 'en');
  const [email, setEmail] = useState(customer.email ?? '');

  const handledRef = useRef<typeof state | null>(null);
  useEffect(() => {
    if (state.status === 'success' && handledRef.current !== state) {
      handledRef.current = state;
      router.refresh();
    }
  }, [state, router]);

  return (
    <section className="space-y-5 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-headline text-lg font-semibold">{t('customerSection.title')}</h2>
        <span className="ms-auto flex flex-wrap gap-4 text-sm">
          <span>
            <span className="text-muted-foreground">{t('customerSection.outstanding')}: </span>
            <strong>{formatAed(outstandingFils)}</strong>
            {overdueCount > 0 && (
              <span className="text-destructive"> · {overdueCount} {t('customerSection.overdueCount')}</span>
            )}
          </span>
          <span>
            <span className="text-muted-foreground">{t('customerSection.lifetimeBilled')}: </span>
            {formatAed(lifetimeBilledFils)}
          </span>
          <span>
            <span className="text-muted-foreground">{t('customerSection.lifetimePaid')}: </span>
            {formatAed(lifetimePaidFils)}
          </span>
          {awaitingCount > 0 && (
            <span>
              {awaitingCount} {t('customerSection.awaiting')}
            </span>
          )}
        </span>
      </div>

      {!customer.readOnly && (
        <form action={action} className="grid gap-3 border-t pt-4 sm:grid-cols-2">
          <input type="hidden" name="customerId" value={customer.id} />
          <input type="hidden" name="version" value={customer.version} />
          <h3 className="font-medium sm:col-span-2">{t('customerSection.billingProfile')}</h3>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="cust-bill-address">{t('customerSection.address')}</Label>
            <Textarea
              id="cust-bill-address"
              name="billingAddress"
              rows={2}
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cust-bill-email">{t('customerSection.email')}</Label>
            <Input
              id="cust-bill-email"
              name="email"
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cust-bill-trn">{t('customerSection.trn')}</Label>
            <Input
              id="cust-bill-trn"
              name="trn"
              dir="ltr"
              inputMode="numeric"
              value={trn}
              onChange={(e) => setTrn(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cust-bill-locale">{t('customerSection.preferredLocale')}</Label>
            <select
              id="cust-bill-locale"
              name="preferredLocale"
              value={preferredLocale}
              onChange={(e) => setPreferredLocale(e.target.value === 'ar' ? 'ar' : 'en')}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="en">English</option>
              <option value="ar">العربية</option>
            </select>
          </div>
          <div className="flex items-end gap-3">
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {t('customerSection.saveProfile')}
            </Button>
            {state.status === 'success' && (
              <span className="text-sm text-emerald-600">{t('messages.profileSaved')}</span>
            )}
            {state.status === 'error' && (
              <span className="text-sm text-destructive">
                {t.has(billingMessageKey(state.reason)) ? t(billingMessageKey(state.reason) as 'messages.created') : t('messages.failed')}
              </span>
            )}
          </div>
        </form>
      )}

      <div className="grid gap-4 border-t pt-4 md:grid-cols-2">
        <DocList
          title={t('customerSection.recentQuotes')}
          docs={quotations}
          href={(id) => `/${locale}/admin/billing/quotations/${id}`}
          createHref={`/${locale}/admin/billing/quotations/new?customerId=${customer.id}`}
          createLabel={t('common.newQuotation')}
          readOnly={customer.readOnly}
          emptyLabel={t('customerSection.noDocuments')}
        />
        <DocList
          title={t('customerSection.recentInvoices')}
          docs={invoices}
          href={(id) => `/${locale}/admin/billing/invoices/${id}`}
          createHref={`/${locale}/admin/billing/invoices/new?customerId=${customer.id}`}
          createLabel={t('common.newInvoice')}
          readOnly={customer.readOnly}
          emptyLabel={t('customerSection.noDocuments')}
        />
      </div>
    </section>
  );
}

function DocList({
  title,
  docs,
  href,
  createHref,
  createLabel,
  readOnly,
  emptyLabel,
}: {
  title: string;
  docs: DocSummary[];
  href: (id: string) => string;
  createHref: string;
  createLabel: string;
  readOnly: boolean;
  emptyLabel: string;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        {!readOnly && (
          <Button asChild variant="outline" size="sm" className="ms-auto">
            <Link href={createHref}>{createLabel}</Link>
          </Button>
        )}
      </div>
      {docs.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyLabel}</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {docs.slice(0, 5).map((doc) => (
            <li key={doc.id} className="flex flex-wrap items-center gap-2 p-2.5">
              <Link href={href(doc.id)} className="font-mono text-sm font-medium hover:text-primary hover:underline">
                {doc.label}
              </Link>
              <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                {doc.meta} · {formatAed(doc.totalFils)}
              </span>
              <AdminBillingStatusBadge status={doc.status} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
