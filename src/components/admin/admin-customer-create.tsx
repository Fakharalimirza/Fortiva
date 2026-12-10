'use client';

import { useEffect, useActionState, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { AlertTriangle } from 'lucide-react';
import {
  createCustomerAction,
  type CustomerActionState,
} from '@/app/[locale]/admin/(panel)/customers/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

const IDLE: CustomerActionState = { status: 'idle' };

/**
 * Off-canvas "Add customer" form. Phone is mandatory; email/notes optional.
 * Phone/email matches are ADVISORY only (duplicates are legal): the first
 * submit returns a warning with links to matching records, the second
 * ("Save anyway") proceeds. Fields are controlled — React resets uncontrolled
 * inputs after every form action.
 */
export function AdminCustomerCreate({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (customerNo: string) => void;
}) {
  const t = useTranslations('Admin.customers');
  const locale = useLocale();
  const [state, formAction, pending] = useActionState<CustomerActionState, FormData>(
    createCustomerAction,
    IDLE,
  );
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');

  // Success: flash the new number in the list, clear the fields, close the sheet.
  useEffect(() => {
    if (state.status === 'success' && state.params?.customerNo) {
      onCreated(String(state.params.customerNo));
      setName('');
      setPhone('');
      setEmail('');
      setNotes('');
      onOpenChange(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const fieldErrors = state.status === 'error' ? state.fieldErrors : undefined;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b p-4 text-start">
          <SheetTitle>{t('addTitle')}</SheetTitle>
          <SheetDescription>{t('addDescription')}</SheetDescription>
        </SheetHeader>

        <form action={formAction} className="flex-1 space-y-4 overflow-y-auto p-4">
          {/* Once the advisory warning is on screen the next submit is the
              confirmation. It rides in a hidden field: server actions do not
              reliably receive submit-button name/value pairs. */}
          {state.status === 'warning' ? (
            <input type="hidden" name="confirmed" value="1" />
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="customer-name">{t('form.name')}</Label>
            <Input
              id="customer-name"
              name="name"
              required
              autoComplete="off"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            {fieldErrors?.name ? (
              <p role="alert" className="text-sm text-destructive">
                {t(fieldErrors.name)}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="customer-phone">{t('form.phone')}</Label>
            <Input
              id="customer-phone"
              name="phone"
              type="tel"
              required
              autoComplete="tel"
              placeholder="050 123 4567"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">{t('form.phoneHint')}</p>
            {fieldErrors?.phone ? (
              <p role="alert" className="text-sm text-destructive">
                {t(fieldErrors.phone)}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="customer-email">{t('form.email')}</Label>
            <Input
              id="customer-email"
              name="email"
              type="email"
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            {fieldErrors?.email ? (
              <p role="alert" className="text-sm text-destructive">
                {t(fieldErrors.email)}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="customer-notes">{t('form.notes')}</Label>
            <Textarea
              id="customer-notes"
              name="notes"
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
            {fieldErrors?.notes ? (
              <p role="alert" className="text-sm text-destructive">
                {t(fieldErrors.notes)}
              </p>
            ) : null}
          </div>

          {state.status === 'warning' ? (
            <div
              role="status"
              className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
            >
              <p className="flex items-center gap-2 font-medium">
                <AlertTriangle aria-hidden className="h-4 w-4 shrink-0" />
                {t('duplicateWarning', { count: state.duplicates.length })}
              </p>
              <ul className="mt-2 space-y-1">
                {state.duplicates.map((duplicate) => (
                  <li key={duplicate.id}>
                    <Link
                      href={`/${locale}/admin/customers/${duplicate.id}`}
                      target="_blank"
                      className="underline underline-offset-2"
                    >
                      {duplicate.customerNo} — {duplicate.name}
                    </Link>
                    <span className="text-muted-foreground"> · {duplicate.phone}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {state.status === 'error' ? (
            <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              {t(state.messageKey, state.params)}
            </p>
          ) : null}

          <div className="flex flex-col gap-2 pt-2">
            {state.status === 'warning' ? (
              <>
                <Button type="submit" disabled={pending} className="w-full">
                  {pending ? t('saving') : t('saveAnyway')}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onOpenChange(false)}
                  className="w-full"
                >
                  {t('cancel')}
                </Button>
              </>
            ) : (
              <Button type="submit" disabled={pending} className="w-full">
                {pending ? t('saving') : t('save')}
              </Button>
            )}
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
