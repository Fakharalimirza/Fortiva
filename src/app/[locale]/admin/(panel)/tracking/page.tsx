'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Search } from 'lucide-react';
import { lookupTracking } from './actions';
import type { InternalTracking } from '@/lib/internal/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatAdminDate } from '@/components/admin/admin-utils';

type LookupState =
  | { status: 'idle' }
  | { status: 'pending' }
  | { status: 'found'; result: InternalTracking }
  | { status: 'not-found' }
  | { status: 'failed' };

export default function AdminTrackingPage() {
  const t = useTranslations('Admin.tracking');
  const tServiceRequests = useTranslations('Admin.serviceRequests');
  const locale = useLocale();
  const [reference, setReference] = useState('');
  const [state, setState] = useState<LookupState>({ status: 'idle' });

  const labelFor = (group: 'statuses' | 'stages', value: string) => {
    const key = `${group}.${value}`;
    return tServiceRequests.has(key) ? tServiceRequests(key) : value;
  };

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state.status === 'pending') return;
    setState({ status: 'pending' });
    try {
      const result = await lookupTracking(reference);
      setState(result ? { status: 'found', result } : { status: 'not-found' });
    } catch {
      setState({ status: 'failed' });
    }
  };

  const pending = state.status === 'pending';
  const result = state.status === 'found' ? state.result : null;
  const details: Array<[string, string]> = result
    ? [
        [t('fields.customer'), result.name],
        [t('fields.service'), result.subject],
        [t('fields.status'), labelFor('statuses', result.status)],
        [t('fields.stage'), labelFor('stages', result.stage)],
        // Rendered only after a lookup, never during server rendering, so client-side formatting is safe.
        [t('fields.updated'), formatAdminDate(result.modified, locale)],
      ]
    : [];

  return (
    <div className="max-w-3xl space-y-6">
      <p className="text-sm text-muted-foreground">{t('subtitle')}</p>

      <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
        <Input
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          placeholder={t('placeholder')}
          aria-label={t('fields.reference')}
          autoComplete="off"
          disabled={pending}
          className="sm:max-w-xs"
        />
        <Button type="submit" disabled={pending} className="transform-none hover:translate-y-0 hover:shadow-none sm:shrink-0">
          <Search aria-hidden />
          {pending ? t('searching') : t('button')}
        </Button>
      </form>

      {state.status === 'idle' && (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {t('hint')}
        </p>
      )}

      {(state.status === 'not-found' || state.status === 'failed') && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {state.status === 'failed' ? t('failed') : t('notFound')}
        </p>
      )}

      {result && (
        <section className="rounded-lg border bg-card p-5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-mono text-base font-semibold">{result.reference}</h2>
            <Badge variant="secondary">{labelFor('statuses', result.status)}</Badge>
          </div>
          <dl className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-1 break-words text-sm font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
