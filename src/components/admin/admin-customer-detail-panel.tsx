'use client';

import { useEffect, useActionState, useState, type ComponentProps, type ReactNode } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import {
  AlertTriangle,
  Archive,
  GitMerge,
  Pencil,
  RotateCcw,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  mergeCustomersAction,
  setCustomerStatusAction,
  updateCustomerAction,
  type CustomerActionState,
} from '@/app/[locale]/admin/(panel)/customers/actions';
import type { InternalCustomer } from '@/lib/internal/types';
import { AdminCustomerStatusBadge } from './admin-customer-status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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

/** Detail row prepared on the server: customer + display-ready dates. */
export type CustomerDetailData = InternalCustomer & {
  createdAtLabel: string;
  updatedAtLabel: string;
  mergedInto: { id: string; customerNo: string } | null;
};

type Translate = (key: string, values?: Record<string, string | number>) => string;

const IDLE: CustomerActionState = { status: 'idle' };

/** Error/success line shared by the three action forms on this panel. */
function StateMessage({ state, t }: { state: CustomerActionState; t: Translate }) {
  if (state.status !== 'error' && state.status !== 'success') return null;
  const isError = state.status === 'error';
  // The status action returns the raw status key — translate the label here.
  const text =
    state.messageKey === 'statusSuccess' && state.params?.status
      ? t('statusSuccess', { status: t(`statuses.${String(state.params.status)}`) })
      : t(state.messageKey, state.params);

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

/**
 * One lifecycle transition = one form. The target status travels in a hidden
 * field rather than the submit button's name/value — server actions do not
 * reliably receive submitter values. `id` exists for the archive form, whose
 * confirm button lives in a portal and points back at it by id.
 */
function LifecycleForm({
  action,
  to,
  customer,
  id,
  className,
  children,
}: {
  action: NonNullable<ComponentProps<'form'>['action']>;
  to: InternalCustomer['status'];
  customer: InternalCustomer;
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <form id={id} action={action} className={className}>
      <input type="hidden" name="id" value={customer.id} />
      <input type="hidden" name="version" value={customer.version} />
      <input type="hidden" name="to" value={to} />
      {children}
    </form>
  );
}

/**
 * Customer detail interactive layer: profile edit (optimistic concurrency via
 * `version`), lifecycle transitions (guarded server-side) and merge.
 * Requests + activity timeline are rendered by the server page around this.
 */
export function AdminCustomerDetailPanel({ customer }: { customer: CustomerDetailData }) {
  const t = useTranslations('Admin.customers');
  const locale = useLocale();

  const [editState, editFormAction, editPending] = useActionState<CustomerActionState, FormData>(
    updateCustomerAction,
    IDLE,
  );
  const [lifeState, lifeFormAction, lifePending] = useActionState<
    CustomerActionState,
    FormData
  >(setCustomerStatusAction, IDLE);
  const [mergeState, mergeFormAction, mergePending] = useActionState<
    CustomerActionState,
    FormData
  >(mergeCustomersAction, IDLE);

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(customer.name);
  const [phone, setPhone] = useState(customer.phone);
  const [email, setEmail] = useState(customer.email ?? '');
  const [notes, setNotes] = useState(customer.notes ?? '');

  // A successful edit closes the form; the sync effect below then refreshes
  // the fields from the revalidated server copy.
  useEffect(() => {
    if (editState.status === 'success') setEditing(false);
  }, [editState]);

  // Keep the fields in step with the server copy whenever we're not editing
  // (initial mount, cancel, and after every successful save).
  useEffect(() => {
    if (editing) return;
    setName(customer.name);
    setPhone(customer.phone);
    setEmail(customer.email ?? '');
    setNotes(customer.notes ?? '');
  }, [customer, editing]);

  const editErrors = editState.status === 'error' ? editState.fieldErrors : undefined;
  const mergeErrors = mergeState.status === 'error' ? mergeState.fieldErrors : undefined;
  const isMerged = customer.mergedInto !== null;

  return (
    <div className="space-y-6">
      {isMerged ? (
        <p className="rounded-md border bg-muted/50 p-3 text-sm text-muted-foreground">
          {t('detail.mergedInto', { customerNo: customer.mergedInto!.customerNo })}{' '}
          <Link
            href={`/${locale}/admin/customers/${customer.mergedInto!.id}`}
            className="font-medium text-foreground underline underline-offset-2"
          >
            {t('detail.viewCustomer')}
          </Link>
        </p>
      ) : null}

      {/* Profile ------------------------------------------------------- */}
      <section className="rounded-lg border bg-card p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-headline text-lg font-semibold">{t('detail.profile')}</h2>
          {!editing && !isMerged ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil aria-hidden className="me-1 h-4 w-4" />
              {t('detail.edit')}
            </Button>
          ) : null}
        </div>

        {editing ? (
          <form action={editFormAction} className="mt-4 space-y-4">
            <input type="hidden" name="id" value={customer.id} />
            <input type="hidden" name="version" value={customer.version} />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="detail-name">{t('name')}</Label>
                <Input
                  id="detail-name"
                  name="name"
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
                {editErrors?.name ? (
                  <p role="alert" className="text-sm text-destructive">
                    {t(editErrors.name)}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="detail-phone">{t('phone')}</Label>
                <Input
                  id="detail-phone"
                  name="phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                />
                {editErrors?.phone ? (
                  <p role="alert" className="text-sm text-destructive">
                    {t(editErrors.phone)}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="detail-email">{t('form.email')}</Label>
                <Input
                  id="detail-email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
                {editErrors?.email ? (
                  <p role="alert" className="text-sm text-destructive">
                    {t(editErrors.email)}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="detail-notes">{t('detail.notes')}</Label>
                <Textarea
                  id="detail-notes"
                  name="notes"
                  rows={3}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </div>
            </div>

            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={editPending}>
                {editPending ? t('saving') : t('detail.saveChanges')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setEditing(false)}
                disabled={editPending}
              >
                {t('cancel')}
              </Button>
            </div>
          </form>
        ) : (
          <dl className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">{t('name')}</dt>
              <dd className="text-sm font-medium">{customer.name}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t('phone')}</dt>
              <dd className="font-mono text-sm">{customer.phone}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t('email')}</dt>
              <dd className="text-sm">{customer.email || t('detail.noEmail')}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t('source')}</dt>
              <dd>
                <Badge variant="outline">{t(`sources.${customer.source}`)}</Badge>
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm text-muted-foreground">{t('detail.notes')}</dt>
              <dd className="whitespace-pre-wrap text-sm">{customer.notes || t('detail.noNotes')}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t('detail.created')}</dt>
              <dd className="text-sm text-muted-foreground">{customer.createdAtLabel}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">{t('detail.updated')}</dt>
              <dd className="text-sm text-muted-foreground">{customer.updatedAtLabel}</dd>
            </div>
          </dl>
        )}

        {/* Rendered outside the form: a successful save closes the form, which
            would otherwise unmount the message along with it. */}
        {editing && editState.status === 'success' ? null : (
          <div className="mt-4">
            <StateMessage state={editState} t={t} />
          </div>
        )}
      </section>

      {/* Lifecycle ----------------------------------------------------- */}
      <section className="space-y-3 rounded-lg border bg-card p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-headline text-lg font-semibold">{t('detail.lifecycle')}</h2>
          <AdminCustomerStatusBadge status={customer.status} />
        </div>

        {isMerged ? (
          <p className="text-sm text-muted-foreground">{t('detail.mergedNote')}</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {customer.status === 'active' ? (
                <LifecycleForm
                  action={lifeFormAction}
                  to="inactive"
                  customer={customer}
                  className="flex"
                >
                  <Button type="submit" variant="outline" size="sm" disabled={lifePending}>
                    <UserX aria-hidden className="me-1 h-4 w-4" />
                    {t('detail.deactivate')}
                  </Button>
                </LifecycleForm>
              ) : null}
              {customer.status !== 'active' && customer.status !== 'archived' ? (
                <LifecycleForm
                  action={lifeFormAction}
                  to="active"
                  customer={customer}
                  className="flex"
                >
                  <Button type="submit" variant="outline" size="sm" disabled={lifePending}>
                    <UserCheck aria-hidden className="me-1 h-4 w-4" />
                    {t('detail.reactivate')}
                  </Button>
                </LifecycleForm>
              ) : null}
              {customer.status === 'archived' ? (
                <LifecycleForm
                  action={lifeFormAction}
                  to="active"
                  customer={customer}
                  className="flex"
                >
                  <Button type="submit" variant="outline" size="sm" disabled={lifePending}>
                    <RotateCcw aria-hidden className="me-1 h-4 w-4" />
                    {t('detail.restore')}
                  </Button>
                </LifecycleForm>
              ) : null}
              {customer.status !== 'archived' ? (
                <LifecycleForm
                  id="archive-form"
                  action={lifeFormAction}
                  to="archived"
                  customer={customer}
                  className="flex"
                >
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button type="button" variant="destructive" size="sm" disabled={lifePending}>
                        <Archive aria-hidden className="me-1 h-4 w-4" />
                        {t('detail.archive')}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t('detail.archiveConfirmTitle')}</AlertDialogTitle>
                        <AlertDialogDescription>
                          {t('detail.archiveConfirmBody')}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                        <AlertDialogAction asChild>
                          {/* Portalled outside the form — it submits by id. */}
                          <Button
                            type="submit"
                            form="archive-form"
                            variant="destructive"
                            disabled={lifePending}
                          >
                            {t('detail.archive')}
                          </Button>
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </LifecycleForm>
              ) : null}
            </div>
            <StateMessage state={lifeState} t={t} />
          </>
        )}
      </section>

      {/* Danger zone: merge -------------------------------------------- */}
      {!isMerged ? (
        <section className="space-y-3 rounded-lg border border-destructive/30 p-4 sm:p-6">
          <div className="flex items-center gap-2 text-destructive">
            <AlertTriangle aria-hidden className="h-4 w-4" />
            <h2 className="font-headline text-lg font-semibold">{t('detail.mergeZone')}</h2>
          </div>
          <p className="text-sm text-muted-foreground">{t('detail.mergeBody')}</p>

          <form
            id="merge-form"
            action={mergeFormAction}
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <input type="hidden" name="sourceId" value={customer.id} />
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="merge-target">{t('detail.mergeTarget')}</Label>
              <Input
                id="merge-target"
                name="targetNo"
                placeholder="CUS-2026-000001"
                autoComplete="off"
                disabled={mergePending}
              />
              {mergeErrors?.targetNo ? (
                <p role="alert" className="text-sm text-destructive">
                  {t(mergeErrors.targetNo)}
                </p>
              ) : null}
            </div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="destructive" disabled={mergePending}>
                  <GitMerge aria-hidden className="me-1 h-4 w-4" />
                  {t('detail.mergeConfirm')}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t('detail.mergeConfirmTitle')}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {t('detail.mergeConfirmBody')}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                  <AlertDialogAction asChild>
                    <Button type="submit" form="merge-form" variant="destructive" disabled={mergePending}>
                      {t('detail.mergeConfirm')}
                    </Button>
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </form>
        </section>
      ) : null}

      {/* Lives outside the danger zone: a successful merge unmounts that
          section, and the confirmation must survive it. */}
      <StateMessage state={mergeState} t={t} />
    </div>
  );
}
