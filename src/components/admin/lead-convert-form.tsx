'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  convertLeadAction,
  type CustomerActionState,
} from '@/app/[locale]/admin/(panel)/customers/actions';

const IDLE: CustomerActionState = { status: 'idle' };

/**
 * Lead → customer conversion with the duplicate guard (Phase 13b): the first
 * submit checks phone/email against existing customers; on a match the admin
 * chooses “Use existing customer” (link) or “Create new anyway” (force).
 */
export function LeadConvertForm({
  lead,
  onDone,
}: {
  lead: { id: string; phone?: string };
  /** Called when the admin cancels (dialog close). */
  onDone?: () => void;
}) {
  const t = useTranslations('Admin.leads');
  const tc = useTranslations('Admin.customers');
  const locale = useLocale();
  const router = useRouter();
  const [state, action, pending] = useActionState<CustomerActionState, FormData>(convertLeadAction, IDLE);
  const [phone, setPhone] = useState(lead.phone ?? '');
  const [dismissed, setDismissed] = useState(false);
  const handledRef = useRef<CustomerActionState | null>(null);

  useEffect(() => {
    if (state.status === 'success' && handledRef.current !== state) {
      handledRef.current = state;
      router.refresh();
    }
  }, [state, router]);

  const success = state.status === 'success' ? state : null;
  const error = state.status === 'error' ? state : null;
  const warning = state.status === 'warning' && !dismissed ? state : null;
  const createdId = success?.params?.id;
  const createdNo = success?.params?.customerNo;
  const requestId = success?.params?.requestId;
  const requestReference = success?.params?.requestReference;

  if (success && createdId) {
    return (
      <div className="space-y-3">
        <p role="status" className="text-sm text-primary">
          {tc('convertSuccess', { customerNo: String(createdNo) })}
        </p>
        {requestReference ? (
          <p role="status" className="text-sm text-primary">
            {tc('convertSuccessRequest', {
              customerNo: String(createdNo),
              requestReference: String(requestReference),
            })}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {requestId ? (
            <Button asChild size="sm" variant="outline">
              <Link href={`/${locale}/admin/service-requests/${requestId}`}>{String(requestReference)}</Link>
            </Button>
          ) : null}
          <Button asChild size="sm">
            <Link href={`/${locale}/admin/customers/${createdId}`}>{tc('detail.viewCustomer')}</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (warning) {
    return (
      <div className="space-y-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-3">
        <p className="flex items-start gap-2 text-sm font-medium text-amber-700 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {t('duplicateTitle')}
        </p>
        <p className="text-sm text-muted-foreground">{t('duplicateDesc')}</p>
        <ul className="space-y-2">
          {warning.duplicates.map((dup) => (
            <li key={dup.id} className="flex flex-wrap items-center gap-2 rounded-md border bg-background p-2.5">
              <span className="font-mono text-xs">{dup.customerNo}</span>
              <span className="text-sm font-medium">{dup.name}</span>
              <span className="text-sm text-muted-foreground" dir="ltr">{dup.phone}</span>
              {dup.email && <span className="text-sm text-muted-foreground" dir="ltr">{dup.email}</span>}
              <Badge variant="outline">{dup.status}</Badge>
              <form action={action} className="ms-auto">
                <input type="hidden" name="leadId" value={lead.id} />
                <input type="hidden" name="phone" value={phone} />
                <input type="hidden" name="mode" value="link" />
                <input type="hidden" name="customerId" value={dup.id} />
                <Button type="submit" size="sm" disabled={pending}>
                  {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                  {t('useExisting')}
                </Button>
              </form>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <form action={action}>
            <input type="hidden" name="leadId" value={lead.id} />
            <input type="hidden" name="phone" value={phone} />
            <input type="hidden" name="mode" value="force" />
            <Button type="submit" variant="outline" size="sm" disabled={pending}>
              {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
              {t('createAnyway')}
            </Button>
          </form>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setDismissed(true);
              onDone?.();
            }}
          >
            {tc('cancel')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="leadId" value={lead.id} />
      <input type="hidden" name="mode" value="check" />
      <div className="space-y-1.5">
        <Label htmlFor={`lead-convert-phone-${lead.id}`}>{tc('form.phone')}</Label>
        <Input
          id={`lead-convert-phone-${lead.id}`}
          name="phone"
          type="tel"
          dir="ltr"
          required
          autoComplete="tel"
          placeholder="050 123 4567"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          disabled={pending}
        />
        <p className="text-xs text-muted-foreground">{tc('form.phoneHint')}</p>
        {error?.fieldErrors?.phone ? (
          <p role="alert" className="text-sm text-destructive">{tc(error.fieldErrors.phone)}</p>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          {tc(error.messageKey, error.params)}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        {onDone && (
          <Button type="button" variant="ghost" onClick={onDone} disabled={pending}>
            {tc('cancel')}
          </Button>
        )}
        <Button type="submit" disabled={pending}>
          {pending ? tc('saving') : t('convert')}
        </Button>
      </div>
    </form>
  );
}
