'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Loader2, Lock, MailQuestion, StickyNote } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  addLeadNoteAction,
  askCustomerAction,
  updateLeadAction,
  type LeadActionState,
} from '@/app/[locale]/admin/(panel)/leads/actions';
import { LeadConvertForm } from './lead-convert-form';
import { LEAD_PRIORITIES, LEAD_STATUSES, type InternalLead } from '@/lib/internal/types';

const IDLE_LEAD: LeadActionState = { status: 'idle' };

export type LeadDetailData = InternalLead & {
  createdAtLabel: string;
  convertedAtLabel?: string;
};

export type LeadNoteView = {
  id: string;
  body: string;
  author: string;
  createdAtLabel: string;
};

function useRefreshOnSuccess<T extends { status: string }>(state: T) {
  const router = useRouter();
  const handledRef = useRef<T | null>(null);
  useEffect(() => {
    if (state.status === 'success' && handledRef.current !== state) {
      handledRef.current = state;
      router.refresh();
    }
  }, [state, router]);
}

export function AdminLeadDetailPanel({
  lead,
  teamEmails,
  notes,
}: {
  lead: LeadDetailData;
  teamEmails: string[];
  notes: LeadNoteView[];
}) {
  const t = useTranslations('Admin.leads');
  const [state, action, pending] = useActionState(updateLeadAction, IDLE_LEAD);
  useRefreshOnSuccess(state);

  const [status, setStatus] = useState(lead.status);
  const [assignedTo, setAssignedTo] = useState(lead.assignedTo ?? '');
  const [priority, setPriority] = useState(lead.priority);
  const [phone, setPhone] = useState(lead.phone ?? '');

  const assigneeOptions = [...new Set([assignedTo, ...teamEmails].filter(Boolean))];
  const converted = Boolean(lead.convertedCustomerId);

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-lg border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-headline text-lg font-semibold">{t('detail.profile')}</h2>
          <Badge variant="outline">{t(`statuses.${lead.status}`)}</Badge>
          <Badge variant={lead.priority === 'high' ? 'destructive' : 'outline'}>
            {t(`priorities.${lead.priority}`)}
          </Badge>
          <span className="text-sm text-muted-foreground">
            {t('createdAt')}: {lead.createdAtLabel}
          </span>
        </div>

        <div className="grid gap-2 text-sm sm:grid-cols-2">
          <p><span className="text-muted-foreground">{t('name')}:</span> {lead.name}</p>
          <p><span className="text-muted-foreground">{t('email')}:</span> <span dir="ltr">{lead.email}</span></p>
          <p><span className="text-muted-foreground">{t('subject')}:</span> {lead.subject}</p>
          <p><span className="text-muted-foreground">{t('source')}:</span> {lead.source}</p>
        </div>
        <div className="rounded-md border bg-muted/20 p-3 text-sm whitespace-pre-wrap">{lead.message}</div>

        <form action={action} className="grid gap-3 border-t pt-4 sm:grid-cols-2">
          <input type="hidden" name="id" value={lead.id} />
          <input type="hidden" name="version" value={lead.version} />
          <div className="space-y-1.5">
            <Label htmlFor="lead-status">{t('detail.status')}</Label>
            <select
              id="lead-status"
              name="status"
              value={status}
              disabled={converted}
              onChange={(e) => setStatus(e.target.value as typeof status)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60"
            >
              {LEAD_STATUSES.map((s) => (
                <option key={s} value={s}>{t(`statuses.${s}`)}</option>
              ))}
            </select>
            {converted && <p className="text-xs text-muted-foreground">{t('detail.convertedLocked')}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lead-assignee">{t('detail.assignedTo')}</Label>
            <select
              id="lead-assignee"
              name="assignedTo"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">{t('detail.unassigned')}</option>
              {assigneeOptions.map((email) => (
                <option key={email} value={email}>{email}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lead-priority">{t('detail.priority')}</Label>
            <select
              id="lead-priority"
              name="priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as typeof priority)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {LEAD_PRIORITIES.map((p) => (
                <option key={p} value={p}>{t(`priorities.${p}`)}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lead-phone">{t('detail.phone')}</Label>
            <Input id="lead-phone" name="phone" type="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="flex items-end gap-3 sm:col-span-2">
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {t('detail.save')}
            </Button>
            {state.status === 'success' && <span className="text-sm text-emerald-600">{t('detail.saved')}</span>}
            {state.status === 'error' && (
              <span className="text-sm text-destructive">{t(`errors.${state.reason}`)}</span>
            )}
          </div>
        </form>
      </section>

      {!converted && <ConvertLeadSection lead={lead} />}

      <LeadNotesSection leadId={lead.id} notes={notes} />
    </div>
  );
}

function ConvertLeadSection({ lead }: { lead: LeadDetailData }) {
  const t = useTranslations('Admin.leads');
  return (
    <section className="space-y-3 rounded-lg border bg-card p-4">
      <h2 className="font-headline font-semibold">{t('convertTitle')}</h2>
      <p className="text-sm text-muted-foreground">{t('detail.convertHint')}</p>
      <LeadConvertForm lead={lead} />
    </section>
  );
}

function LeadNotesSection({ leadId, notes }: { leadId: string; notes: LeadNoteView[] }) {
  const t = useTranslations('Admin.leads');
  const [state, action, pending] = useActionState(addLeadNoteAction, IDLE_LEAD);
  const [body, setBody] = useState('');
  useRefreshOnSuccess(state);

  return (
    <section className="space-y-3 rounded-lg border bg-card p-4">
      <h2 className="flex flex-wrap items-center gap-2 font-headline font-semibold">
        <StickyNote className="h-4 w-4" aria-hidden /> {t('detail.notes')}
        <span className="inline-flex items-center gap-1 rounded-full border border-muted-foreground/30 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          <Lock className="h-3 w-3" aria-hidden /> {t('detail.internalOnly')}
        </span>
      </h2>
      <p className="text-sm text-muted-foreground">{t('detail.notesHint')}</p>
      {notes.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('detail.noNotes')}</p>
      ) : (
        <ul className="divide-y">
          {notes.map((note) => (
            <li key={note.id} className="py-3">
              <p className="whitespace-pre-wrap text-sm">{note.body}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {note.author} · {note.createdAtLabel}
              </p>
            </li>
          ))}
        </ul>
      )}
      <form
        action={(fd) => {
          action(fd);
          setBody('');
        }}
        className="space-y-2 border-t pt-3"
      >
        <input type="hidden" name="leadId" value={leadId} />
        <Label htmlFor="lead-note-body">{t('detail.addNote')}</Label>
        <Textarea
          id="lead-note-body"
          name="body"
          rows={3}
          required
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={t('detail.notePlaceholder')}
        />
        <div className="flex items-center gap-3">
          <Button type="submit" size="sm" disabled={pending || !body.trim()}>
            {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
            {t('detail.addNote')}
          </Button>
          {state.status === 'error' && (
            <span className="text-sm text-destructive">{t(`errors.${state.reason}`)}</span>
          )}
        </div>
      </form>

      <AskCustomerForm leadId={leadId} />
    </section>
  );
}

function AskCustomerForm({ leadId }: { leadId: string }) {
  const t = useTranslations('Admin.leads');
  const [state, action, pending] = useActionState(askCustomerAction, IDLE_LEAD);
  const [question, setQuestion] = useState('');
  useRefreshOnSuccess(state);

  return (
    <form
      action={(fd) => {
        action(fd);
        setQuestion('');
      }}
      className="space-y-2 border-t pt-3"
    >
      <input type="hidden" name="leadId" value={leadId} />
      <p className="flex items-center gap-2 text-sm font-medium">
        <MailQuestion className="h-4 w-4" aria-hidden /> {t('detail.askCustomer')}
      </p>
      <p className="text-xs text-muted-foreground">{t('detail.askHint')}</p>
      <Label htmlFor="lead-ask-question" className="sr-only">{t('detail.askCustomer')}</Label>
      <Textarea
        id="lead-ask-question"
        name="question"
        rows={2}
        required
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        placeholder={t('detail.askPlaceholder')}
      />
      <div className="flex items-center gap-3">
        <Button type="submit" variant="outline" size="sm" disabled={pending || !question.trim()}>
          {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
          {t('detail.askSend')}
        </Button>
        {state.status === 'success' && (
          <span className="text-sm text-emerald-600">{t('detail.askSent')}</span>
        )}
        {state.status === 'error' && (
          <span className="text-sm text-destructive">
            {state.reason === 'missing_email' ? t('detail.askNoEmail') : t(`errors.${state.reason}`)}
          </span>
        )}
      </div>
    </form>
  );
}
