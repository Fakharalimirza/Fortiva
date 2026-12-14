'use client';

import { useActionState, useEffect, useRef, type ComponentProps } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  convertQuotationAction,
  duplicateQuotationAction,
  issueCreditNoteAction,
  issueInvoiceAction,
  markQuotationAcceptedAction,
  markQuotationDeclinedAction,
  recordPaymentAction,
  sendInvoiceAction,
  sendQuotationAction,
  sendReminderAction,
  voidCreditNoteAction,
  voidInvoiceAction,
  voidPaymentAction,
  voidQuotationAction,
  type BillingActionState,
} from '@/app/[locale]/admin/(panel)/billing/actions';
import { BILLING_IDLE } from './admin-billing-shared';
import { billingMessageKey } from './admin-utils';

type BillingServerAction = (
  prev: BillingActionState,
  formData: FormData,
) => Promise<BillingActionState>;

function useBillingAction(action: BillingServerAction) {
  const [state, formAction, pending] = useActionState(action, BILLING_IDLE);
  const router = useRouter();
  const locale = useLocale();
  const handledRef = useRef<BillingActionState | null>(null);
  useEffect(() => {
    if (state.status === 'success' && handledRef.current !== state) {
      handledRef.current = state;
      if (state.redirectId && state.redirectKind) {
        router.push(
          `/${locale}/admin/billing/${state.redirectKind === 'quotation' ? 'quotations' : 'invoices'}/${state.redirectId}`,
        );
      } else {
        router.refresh();
      }
    }
  }, [state, locale, router]);
  return { state, formAction, pending };
}

function ActionMessage({ state }: { state: BillingActionState }) {
  const t = useTranslations('Admin.billing');
  if (state.status === 'success')
    return (
      <p className={state.message === 'emailFailed' ? 'text-sm text-amber-600' : 'text-sm text-emerald-600'}>
        {t(`messages.${state.message}` as 'messages.created')}
      </p>
    );
  if (state.status === 'error') {
    const key = billingMessageKey(state.reason);
    return <p className="text-sm text-destructive">{t.has(key) ? t(key as 'messages.created') : t('messages.failed')}</p>;
  }
  return null;
}

function ActionForm({
  action,
  confirmKey,
  children,
  submitLabel,
  variant = 'outline',
  className,
}: {
  action: BillingServerAction;
  confirmKey?: string;
  children?: React.ReactNode;
  submitLabel: string;
  variant?: ComponentProps<typeof Button>['variant'];
  className?: string;
}) {
  const t = useTranslations('Admin.billing');
  const { state, formAction, pending } = useBillingAction(action);
  return (
    <div className="space-y-1.5">
      <form
        action={formAction}
        className={className ?? 'flex flex-wrap items-end gap-2'}
        onSubmit={(e) => {
          if (confirmKey && !window.confirm(t(confirmKey as 'confirm.voidDoc'))) {
            e.preventDefault();
          }
        }}
      >
        {children}
        <Button type="submit" variant={variant} disabled={pending}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {submitLabel}
        </Button>
      </form>
      <ActionMessage state={state} />
    </div>
  );
}

const hidden = (name: string, value: string | number) => (
  <input type="hidden" name={name} value={value} />
);

export function SendQuotationButton({ id, version }: { id: string; version: number }) {
  const t = useTranslations('Admin.billing');
  return (
    <ActionForm action={sendQuotationAction} confirmKey="confirm.sendQuote" submitLabel={t('common.send')}>
      {hidden('id', id)}
      {hidden('version', version)}
    </ActionForm>
  );
}

export function MarkAcceptedButton({ id, version }: { id: string; version: number }) {
  const t = useTranslations('Admin.billing');
  return (
    <ActionForm action={markQuotationAcceptedAction} confirmKey="confirm.acceptQuote" submitLabel={t('common.markAccepted')}>
      {hidden('id', id)}
      {hidden('version', version)}
    </ActionForm>
  );
}

export function MarkDeclinedButton({ id, version }: { id: string; version: number }) {
  return <DeclinedForm id={id} version={version} />;
}

function DeclinedForm({ id, version }: { id: string; version: number }) {
  const t = useTranslations('Admin.billing');
  const { state, formAction, pending } = useBillingAction(markQuotationDeclinedAction);
  return (
    <div className="space-y-1.5">
      <form
        action={formAction}
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          if (!window.confirm(t('confirm.declineQuote'))) e.preventDefault();
        }}
      >
        {hidden('id', id)}
        {hidden('version', version)}
        <Input
          name="responseNote"
          placeholder={`${t('form.reason')} (${t('common.markDeclined')})`}
          aria-label={t('form.reason')}
          className="w-44"
        />
        <Button type="submit" variant="outline" disabled={pending}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {t('common.markDeclined')}
        </Button>
      </form>
      <ActionMessage state={state} />
    </div>
  );
}

export function ConvertQuotationButton({ id, version }: { id: string; version: number }) {
  const t = useTranslations('Admin.billing');
  return (
    <ActionForm action={convertQuotationAction} confirmKey="confirm.convertQuote" submitLabel={t('common.convert')}>
      {hidden('id', id)}
      {hidden('version', version)}
    </ActionForm>
  );
}

export function DuplicateQuotationButton({ id }: { id: string }) {
  const t = useTranslations('Admin.billing');
  return (
    <ActionForm action={duplicateQuotationAction} submitLabel={t('common.duplicateRevision')}>
      {hidden('id', id)}
    </ActionForm>
  );
}

export function VoidQuotationForm({ id, version }: { id: string; version: number }) {
  const t = useTranslations('Admin.billing');
  return (
    <ActionForm action={voidQuotationAction} confirmKey="confirm.voidDoc" submitLabel={t('common.void')}>
      {hidden('id', id)}
      {hidden('version', version)}
      <Input name="reason" required placeholder={t('form.reason')} aria-label={t('form.reason')} />
    </ActionForm>
  );
}

export function IssueInvoiceButton({ id, version }: { id: string; version: number }) {
  const t = useTranslations('Admin.billing');
  return (
    <ActionForm action={issueInvoiceAction} confirmKey="confirm.issueInvoice" submitLabel={t('common.issue')} variant="default">
      {hidden('id', id)}
      {hidden('version', version)}
    </ActionForm>
  );
}

export function SendInvoiceButton({ id, version }: { id: string; version: number }) {
  const t = useTranslations('Admin.billing');
  return (
    <ActionForm action={sendInvoiceAction} submitLabel={t('common.send')}>
      {hidden('id', id)}
      {hidden('version', version)}
    </ActionForm>
  );
}

export function VoidInvoiceForm({ id, version }: { id: string; version: number }) {
  const t = useTranslations('Admin.billing');
  return (
    <ActionForm action={voidInvoiceAction} confirmKey="confirm.voidDoc" submitLabel={t('common.void')}>
      {hidden('id', id)}
      {hidden('version', version)}
      <Input name="reason" required placeholder={t('form.reason')} aria-label={t('form.reason')} />
    </ActionForm>
  );
}

export function SendReminderButton({
  kind,
  id,
  size: _size = 'sm',
}: {
  kind: 'quotation' | 'invoice';
  id: string;
  size?: 'sm' | 'default';
}) {
  const t = useTranslations('Admin.billing');
  return (
    <ActionForm action={sendReminderAction} confirmKey="confirm.reminder" submitLabel={t('common.sendReminder')}>
      {hidden('kind', kind)}
      {hidden('id', id)}
    </ActionForm>
  );
}

export function RecordPaymentForm({ invoiceId, today }: { invoiceId: string; today: string }) {
  const t = useTranslations('Admin.billing');
  const { state, formAction, pending } = useBillingAction(recordPaymentAction);
  return (
    <div className="space-y-2">
      <form action={formAction} className="grid gap-3 sm:grid-cols-2">
        {hidden('invoiceId', invoiceId)}
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground" htmlFor="pay-amount">{t('form.amount')}</label>
          <Input id="pay-amount" name="amount" inputMode="decimal" required />
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground" htmlFor="pay-method">{t('form.method')}</label>
          <select id="pay-method" name="method" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
            <option value="cash">{t('methods.cash')}</option>
            <option value="bank_transfer">{t('methods.bank_transfer')}</option>
            <option value="card">{t('methods.card')}</option>
            <option value="cheque">{t('methods.cheque')}</option>
            <option value="other">{t('methods.other')}</option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground" htmlFor="pay-ref">{t('form.reference')}</label>
          <Input id="pay-ref" name="reference" />
          <p className="text-[11px] text-muted-foreground">{t('form.referenceHint')}</p>
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground" htmlFor="pay-date">{t('form.paidAt')}</label>
          <Input id="pay-date" name="paidAt" type="date" defaultValue={today} required />
        </div>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {t('common.recordPayment')}
          </Button>
        </div>
      </form>
      <ActionMessage state={state} />
    </div>
  );
}

export function VoidPaymentForm({ paymentId }: { paymentId: string }) {
  const t = useTranslations('Admin.billing');
  return (
    <ActionForm action={voidPaymentAction} confirmKey="confirm.voidDoc" submitLabel={t('payments.voidPaymentAction')}>
      {hidden('paymentId', paymentId)}
      <Input name="reason" required placeholder={t('form.reason')} aria-label={t('form.reason')} />
    </ActionForm>
  );
}

export function IssueCreditNoteForm({ invoiceId }: { invoiceId: string }) {
  const t = useTranslations('Admin.billing');
  const { state, formAction, pending } = useBillingAction(issueCreditNoteAction);
  return (
    <div className="space-y-2">
      <form action={formAction} className="grid gap-3 sm:grid-cols-2">
        {hidden('invoiceId', invoiceId)}
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground" htmlFor="cn-desc">{t('form.creditDescription')}</label>
          <Input id="cn-desc" name="description" required />
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground" htmlFor="cn-reason">{t('form.reason')}</label>
          <Input id="cn-reason" name="reason" required />
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground" htmlFor="cn-net">{t('form.netAmount')}</label>
          <Input id="cn-net" name="netAmount" inputMode="decimal" required />
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground" htmlFor="cn-vat">{t('form.vatRate')}</label>
          <select id="cn-vat" name="vatRateBp" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
            <option value={500}>5%</option>
            <option value={0}>0%</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <Button type="submit" variant="outline" disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {t('common.issueCreditNote')}
          </Button>
        </div>
      </form>
      <ActionMessage state={state} />
    </div>
  );
}

export function VoidCreditNoteForm({ id }: { id: string }) {
  const t = useTranslations('Admin.billing');
  return (
    <ActionForm action={voidCreditNoteAction} confirmKey="confirm.voidDoc" submitLabel={t('creditNotes.voidAction')}>
      {hidden('id', id)}
      <Input name="reason" required placeholder={t('form.reason')} aria-label={t('form.reason')} />
    </ActionForm>
  );
}
