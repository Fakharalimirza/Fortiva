'use client';

import { useState, useEffect, useActionState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import {
  ArrowLeft,
  ArrowRight,
  CircleCheck,
  Mail,
  Pause,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import {
  saveServiceRequestNoteAction,
  setServiceRequestStageAction,
  setServiceRequestStatusAction,
  type ServiceRequestActionState,
} from '@/app/[locale]/admin/(panel)/service-requests/actions';
import type { InternalServiceRequest, ServiceRequestStage } from '@/lib/internal/types';
import { SERVICE_REQUEST_STAGES } from '@/lib/internal/types';
import { nextStage } from '@/lib/internal/service-request-rules';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

export type ServiceRequestDetailData = InternalServiceRequest & {
  createdAtLabel: string;
  updatedAtLabel: string;
  customerEmail?: string;
};

export type ServiceRequestCustomerLink = {
  id: string;
  customerNo: string;
  name: string;
} | null;

const IDLE: ServiceRequestActionState = { status: 'idle' };

function StateMessage({
  state,
  t,
}: {
  state: ServiceRequestActionState;
  t: {
    (key: string, values?: Record<string, string | number>): string;
    has: (key: string) => boolean;
  };
}) {
  if (state.status !== 'error' && state.status !== 'success') return null;
  const isError = state.status === 'error';
  let text = t(state.messageKey, state.params);
  // Status/stage success messages carry the raw value — translate the label here.
  if (state.messageKey === 'messages.statusSuccess' && state.params?.status) {
    const key = `statuses.${String(state.params.status)}`;
    text = t(state.messageKey, {
      status: t.has(key) ? t(key) : String(state.params.status),
    });
  }
  if (state.messageKey === 'messages.stageSuccess' && state.params?.stage) {
    const key = `stages.${String(state.params.stage)}`;
    text = t(state.messageKey, {
      stage: t.has(key) ? t(key) : String(state.params.stage),
    });
  }
  return (
    <p
      role={isError ? 'alert' : 'status'}
      className={
        isError
          ? 'rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive'
          : 'rounded-md border border-primary/30 bg-primary/5 p-3 text-sm text-primary'
      }
    >
      {text}
    </p>
  );
}

function NotifyCheckbox({ t }: { t: (key: string) => string }) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      <input
        type="checkbox"
        name="notify"
        value="1"
        defaultChecked
        className="h-4 w-4 accent-primary"
      />
      {t('detail.emailCustomer')}
    </label>
  );
}

function HiddenRequestFields({
  request,
  customerId,
}: {
  request: InternalServiceRequest;
  customerId?: string;
}) {
  return (
    <>
      <input type="hidden" name="id" value={request.id} />
      <input type="hidden" name="version" value={request.version} />
      {customerId ? <input type="hidden" name="customerId" value={customerId} /> : null}
    </>
  );
}

export function AdminServiceRequestDetail({
  request,
  customer,
}: {
  request: ServiceRequestDetailData;
  customer: ServiceRequestCustomerLink;
}) {
  const t = useTranslations('Admin.serviceRequests');
  const locale = useLocale();

  const [lifecycleState, lifecycleFormAction, lifecyclePending] = useActionState<
    ServiceRequestActionState,
    FormData
  >(setServiceRequestStatusAction, IDLE);
  const [stageState, stageFormAction, stagePending] = useActionState<
    ServiceRequestActionState,
    FormData
  >(setServiceRequestStageAction, IDLE);
  const [noteState, noteFormAction, notePending] = useActionState<
    ServiceRequestActionState,
    FormData
  >(saveServiceRequestNoteAction, IDLE);

  const [notes, setNotes] = useState(request.internalNotes ?? '');
  const [stage, setStage] = useState<ServiceRequestStage>(request.stage);
  const [statusReason, setStatusReason] = useState('');

  // The server copy wins after a successful stage change or another user's edit.
  useEffect(() => {
    setStage(request.stage);
  }, [request.stage]);

  const label = (group: 'statuses' | 'stages', value: string) => {
    const key = `${group}.${value}`;
    return t.has(key) ? t(key) : value;
  };

  const currentStageIndex = SERVICE_REQUEST_STAGES.indexOf(request.stage);
  const next = nextStage(request.stage);
  const isOpen = request.status === 'Open';
  const isOnHold = request.status === 'On Hold';
  const isFinished = request.status === 'Closed' || request.status === 'Cancelled';
  const customerId = customer?.id;

  return (
    <div className="space-y-6">
      {/* Header ------------------------------------------------------- */}
      <div>
        <Link
          href={`/${locale}/admin/service-requests`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
          {t('detail.back')}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <span className="font-mono text-sm text-muted-foreground">{request.reference}</span>
          <h1 className="text-2xl font-bold tracking-tight">{request.service}</h1>
          <Badge variant={isFinished ? 'outline' : 'secondary'}>
            {label('statuses', request.status)}
          </Badge>
          <Badge variant="outline">{label('stages', request.stage)}</Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('detail.created')} {request.createdAtLabel} · {t('detail.updated')}{' '}
          {request.updatedAtLabel}
        </p>
      </div>

      {/* Overview ----------------------------------------------------- */}
      <section className="rounded-lg border bg-card p-4 sm:p-6">
        <h2 className="font-headline text-lg font-semibold">{t('detail.overview')}</h2>
        <div className="mt-4 grid gap-6 md:grid-cols-[1fr_18rem]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t('detail.description')}
            </p>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{request.description}</p>
          </div>
          <div className="rounded-md border bg-muted/30 p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t('detail.customer')}
            </p>
            {customer ? (
              <div className="mt-2 space-y-2">
                <Link
                  href={`/${locale}/admin/customers/${customer.id}`}
                  className="block font-medium text-foreground underline underline-offset-2"
                >
                  {customer.name}
                </Link>
                <span className="font-mono text-xs text-muted-foreground">
                  {customer.customerNo}
                </span>
                {request.customerEmail ? (
                  <p className="flex items-center gap-1.5 text-muted-foreground">
                    <Mail aria-hidden className="h-4 w-4" />
                    <span dir="ltr">{request.customerEmail}</span>
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 font-medium">{request.customerName}</p>
            )}
          </div>
        </div>
      </section>

      {/* Lifecycle ---------------------------------------------------- */}
      <section className="rounded-lg border bg-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-headline text-lg font-semibold">{t('detail.lifecycle')}</h2>
          <span className="text-sm text-muted-foreground">
            {t('detail.stage')}: {label('stages', request.stage)}
          </span>
        </div>

        {/* Stage rail */}
        <ol className="mt-4 flex flex-wrap gap-2">
          {SERVICE_REQUEST_STAGES.map((value, index) => {
            const done = index < currentStageIndex;
            const current = index === currentStageIndex;
            return (
              <li
                key={value}
                className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${
                  current
                    ? 'border-primary bg-primary/10 font-semibold text-primary'
                    : done
                      ? 'border-primary/40 text-foreground'
                      : 'text-muted-foreground'
                }`}
              >
                {done ? <CircleCheck aria-hidden className="h-3.5 w-3.5" /> : null}
                {label('stages', value)}
              </li>
            );
          })}
        </ol>

        {isOpen && next ? (
          <form action={stageFormAction} className="mt-4">
            <HiddenRequestFields request={request} customerId={customerId} />
            <input type="hidden" name="stage" value={next} />
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" size="sm" disabled={stagePending}>
                <ArrowRight aria-hidden className="me-1 h-4 w-4 rtl:rotate-180" />
                {t('detail.advance', { stage: label('stages', next) })}
              </Button>
              <NotifyCheckbox t={t} />
            </div>
          </form>
        ) : null}

        {isOpen ? (
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="stage-select">{t('detail.changeStage')}</Label>
              <select
                id="stage-select"
                value={stage}
                onChange={(event) => setStage(event.target.value as ServiceRequestStage)}
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              >
                {SERVICE_REQUEST_STAGES.map((value) => (
                  <option key={value} value={value}>
                    {label('stages', value)}
                  </option>
                ))}
              </select>
            </div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="outline" disabled={stagePending || stage === request.stage}>
                  {t('detail.updateStage')}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <form action={stageFormAction} className="space-y-4">
                  <HiddenRequestFields request={request} customerId={customerId} />
                  <input type="hidden" name="stage" value={stage} />
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t('detail.stageConfirmTitle')}</AlertDialogTitle>
                    <AlertDialogDescription>
                      {t('detail.stageConfirmBody', {
                        from: label('stages', request.stage),
                        to: label('stages', stage),
                      })}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <NotifyCheckbox t={t} />
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t('detail.cancel')}</AlertDialogCancel>
                    <AlertDialogAction asChild>
                      <Button type="submit" disabled={stagePending}>
                        {t('detail.updateStage')}
                      </Button>
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </form>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        ) : (
          <p className="mt-4 rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
            {t('detail.stageLocked')}
          </p>
        )}

        {/* Status actions */}
        <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">
          {isOpen ? (
            <form action={lifecycleFormAction}>
              <HiddenRequestFields request={request} customerId={customerId} />
              <input type="hidden" name="to" value="On Hold" />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" size="sm" variant="outline" disabled={lifecyclePending}>
                  <Pause aria-hidden className="me-1 h-4 w-4" />
                  {t('detail.hold')}
                </Button>
                <NotifyCheckbox t={t} />
              </div>
            </form>
          ) : null}
          {isOnHold ? (
            <form action={lifecycleFormAction}>
              <HiddenRequestFields request={request} customerId={customerId} />
              <input type="hidden" name="to" value="Open" />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" size="sm" variant="outline" disabled={lifecyclePending}>
                  <Play aria-hidden className="me-1 h-4 w-4" />
                  {t('detail.resume')}
                </Button>
                <NotifyCheckbox t={t} />
              </div>
            </form>
          ) : null}
          {isOpen || isOnHold ? (
            <>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    size="sm"
                    disabled={lifecyclePending}
                    onClick={() => setStatusReason('')}
                  >
                    <CircleCheck aria-hidden className="me-1 h-4 w-4" />
                    {t('detail.close')}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <form action={lifecycleFormAction} className="space-y-4">
                    <HiddenRequestFields request={request} customerId={customerId} />
                    <input type="hidden" name="to" value="Closed" />
                    <AlertDialogHeader>
                      <AlertDialogTitle>{t('detail.closeConfirmTitle')}</AlertDialogTitle>
                      <AlertDialogDescription>
                        {t('detail.closeConfirmBody')}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    {request.stage !== 'Delivered' ? (
                      <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">
                        {t('detail.closeBeforeDelivered')}
                      </p>
                    ) : null}
                    <div className="space-y-1.5">
                      <Label htmlFor="close-reason">{t('detail.reason')}</Label>
                      <Textarea
                        id="close-reason"
                        name="reason"
                        required
                        minLength={2}
                        maxLength={500}
                        value={statusReason}
                        onChange={(event) => setStatusReason(event.target.value)}
                        placeholder={t('detail.reasonPlaceholder')}
                      />
                    </div>
                    <NotifyCheckbox t={t} />
                    <AlertDialogFooter>
                      <AlertDialogCancel>{t('detail.cancel')}</AlertDialogCancel>
                      <AlertDialogAction asChild>
                        <Button type="submit" disabled={lifecyclePending}>
                          {t('detail.close')}
                        </Button>
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </form>
                </AlertDialogContent>
              </AlertDialog>

              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={lifecyclePending}
                    onClick={() => setStatusReason('')}
                  >
                    <XCircle aria-hidden className="me-1 h-4 w-4" />
                    {t('detail.cancelRequest')}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <form action={lifecycleFormAction} className="space-y-4">
                    <HiddenRequestFields request={request} customerId={customerId} />
                    <input type="hidden" name="to" value="Cancelled" />
                    <AlertDialogHeader>
                      <AlertDialogTitle>{t('detail.cancelConfirmTitle')}</AlertDialogTitle>
                      <AlertDialogDescription>
                        {t('detail.cancelConfirmBody')}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="space-y-1.5">
                      <Label htmlFor="cancel-reason">{t('detail.reason')}</Label>
                      <Textarea
                        id="cancel-reason"
                        name="reason"
                        required
                        minLength={2}
                        maxLength={500}
                        value={statusReason}
                        onChange={(event) => setStatusReason(event.target.value)}
                        placeholder={t('detail.reasonPlaceholder')}
                      />
                    </div>
                    <NotifyCheckbox t={t} />
                    <AlertDialogFooter>
                      <AlertDialogCancel>{t('detail.cancel')}</AlertDialogCancel>
                      <AlertDialogAction asChild>
                        <Button type="submit" variant="destructive" disabled={lifecyclePending}>
                          {t('detail.cancelRequest')}
                        </Button>
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </form>
                </AlertDialogContent>
              </AlertDialog>
            </>
          ) : null}
          {isFinished ? (
            <form action={lifecycleFormAction}>
              <HiddenRequestFields request={request} customerId={customerId} />
              <input type="hidden" name="to" value="Open" />
              <Button type="submit" size="sm" variant="outline" disabled={lifecyclePending}>
                <RotateCcw aria-hidden className="me-1 h-4 w-4" />
                {t('detail.reopen')}
              </Button>
              <NotifyCheckbox t={t} />
            </form>
          ) : null}
        </div>

        <div className="mt-4 space-y-2">
          <StateMessage state={lifecycleState} t={t} />
          <StateMessage state={stageState} t={t} />
        </div>
      </section>

      {/* Internal notes ---------------------------------------------- */}
      <section className="rounded-lg border bg-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-headline text-lg font-semibold">{t('detail.notes')}</h2>
          <p className="text-xs text-muted-foreground">{t('detail.notesHint')}</p>
        </div>
        <form action={noteFormAction} className="mt-4 space-y-3">
          <HiddenRequestFields request={request} customerId={customerId} />
          <Textarea
            name="notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            maxLength={5000}
            rows={5}
            placeholder={t('detail.notesPlaceholder')}
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              {t('detail.characters', { count: notes.length, max: 5000 })}
            </span>
            <Button type="submit" size="sm" disabled={notePending}>
              {t('detail.saveNotes')}
            </Button>
          </div>
        </form>
        {/* Outside the form: the form re-renders after a successful save. */}
        <div className="mt-3">
          <StateMessage state={noteState} t={t} />
        </div>
      </section>
    </div>
  );
}
