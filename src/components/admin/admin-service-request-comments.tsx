'use client';

import { useEffect, useMemo, useState, useActionState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  CheckCircle2,
  Download,
  MessageSquarePlus,
  Paperclip,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  addServiceRequestCommentAction,
  completeServiceRequestActionAction,
  deleteServiceRequestCommentAction,
  type ServiceRequestActionState,
} from '@/app/[locale]/admin/(panel)/service-requests/actions';
import type {
  InternalServiceRequestComment,
  ServiceRequestAction,
  ServiceRequestStatus,
} from '@/lib/internal/types';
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

export type ServiceRequestCommentView = InternalServiceRequestComment & {
  createdAtLabel: string;
  files: { id: string; originalName: string; sizeLabel: string }[];
};

const IDLE: ServiceRequestActionState = { status: 'idle' };

function StateMessage({
  state,
  t,
}: {
  state: ServiceRequestActionState;
  t: (key: string, values?: Record<string, string | number>) => string;
}) {
  if (state.status !== 'error' && state.status !== 'success') return null;
  const isError = state.status === 'error';
  return (
    <p
      role={isError ? 'alert' : 'status'}
      className={
        isError
          ? 'rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive'
          : 'rounded-md border border-primary/30 bg-primary/5 p-3 text-sm text-primary'
      }
    >
      {t(state.messageKey, state.params)}
    </p>
  );
}

type Filter = 'all' | 'internal' | 'customer';

export function AdminServiceRequestComments({
  requestId,
  customerId,
  requestStatus,
  comments,
}: {
  requestId: string;
  customerId?: string;
  requestStatus: ServiceRequestStatus;
  comments: ServiceRequestCommentView[];
}) {
  const t = useTranslations('Admin.serviceRequests');
  const locale = useLocale();

  const [addState, addFormAction, addPending] = useActionState<
    ServiceRequestActionState,
    FormData
  >(addServiceRequestCommentAction, IDLE);
  const [actionState, actionFormAction, actionPending] = useActionState<
    ServiceRequestActionState,
    FormData
  >(completeServiceRequestActionAction, IDLE);
  const [deleteState, deleteFormAction, deletePending] = useActionState<
    ServiceRequestActionState,
    FormData
  >(deleteServiceRequestCommentAction, IDLE);

  const [filter, setFilter] = useState<Filter>('all');
  const [visibility, setVisibility] = useState<'internal' | 'customer'>('internal');
  const [action, setAction] = useState<'' | ServiceRequestAction>('');
  const [body, setBody] = useState('');

  // A successful add clears the composer (the server copy re-renders the thread).
  useEffect(() => {
    if (addState.status === 'success') {
      setBody('');
      setAction('');
    }
  }, [addState]);

  const pending = comments.find(
    (comment) => comment.actionStatus === 'pending' && comment.requiresAction,
  );
  const visible = useMemo(
    () =>
      comments.filter((comment) =>
        filter === 'all' ? true : comment.visibility === filter,
      ),
    [comments, filter],
  );

  const isFinished = requestStatus === 'Closed' || requestStatus === 'Cancelled';

  return (
    <section className="rounded-lg border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <h2 className="font-headline text-lg font-semibold">{t('detail.comments')}</h2>
        <div className="flex flex-wrap gap-1">
          {(['all', 'internal', 'customer'] as const).map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={filter === value ? 'secondary' : 'ghost'}
              onClick={() => setFilter(value)}
            >
              {t(`detail.filter.${value}`)}
            </Button>
          ))}
        </div>
      </div>

      {/* Composer */}
      <div className="border-b p-4">
        {pending ? (
          <p className="mb-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">
            {t('detail.pendingActionNotice')}
          </p>
        ) : null}
        <form action={addFormAction} className="space-y-3">
          <input type="hidden" name="requestId" value={requestId} />
          {customerId ? <input type="hidden" name="customerId" value={customerId} /> : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="comment-visibility">{t('detail.visibilityLabel')}</Label>
              <select
                id="comment-visibility"
                name="visibility"
                value={visibility}
                onChange={(event) => {
                  const value = event.target.value === 'customer' ? 'customer' : 'internal';
                  setVisibility(value);
                  if (value === 'internal') setAction('');
                }}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="internal">{t('detail.visibility.internal')}</option>
                <option value="customer">{t('detail.visibility.customer')}</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="comment-action">{t('detail.actionLabel')}</Label>
              <select
                id="comment-action"
                name="action"
                value={action}
                disabled={visibility !== 'customer' || Boolean(pending) || isFinished}
                onChange={(event) =>
                  setAction(event.target.value as '' | ServiceRequestAction)
                }
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60"
              >
                <option value="">{t('detail.action.none')}</option>
                <option value="reply">{t('detail.action.reply')}</option>
                <option value="upload">{t('detail.action.upload')}</option>
              </select>
            </div>
          </div>

          <Textarea
            name="body"
            required
            maxLength={2000}
            rows={4}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder={t('detail.commentPlaceholder')}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              {t('detail.characters', { count: body.length, max: 2000 })}
            </span>
            <div className="flex items-center gap-3">
              {visibility === 'customer' ? (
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
              ) : null}
              <Button type="submit" size="sm" disabled={addPending}>
                <MessageSquarePlus aria-hidden className="me-1 h-4 w-4" />
                {t('detail.addComment')}
              </Button>
            </div>
          </div>
        </form>
        <div className="mt-3">
          <StateMessage state={addState} t={t} />
        </div>
      </div>

      {/* Thread */}
      {visible.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">
          {comments.length === 0 ? t('detail.commentsEmpty') : t('detail.filterEmpty')}
        </p>
      ) : (
        <ul className="divide-y">
          {visible.map((comment) => (
            <li key={comment.id} className="space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium">
                    {comment.authorType === 'customer'
                      ? t('detail.customerAuthor')
                      : comment.author}
                  </span>
                  <Badge variant={comment.visibility === 'customer' ? 'secondary' : 'outline'}>
                    {t(`detail.visibility.${comment.visibility}`)}
                  </Badge>
                  {comment.requiresAction ? (
                    <Badge variant="outline">
                      {t(`detail.action.${comment.requiresAction}`)}
                    </Badge>
                  ) : null}
                  {comment.requiresAction && comment.actionStatus ? (
                    <Badge
                      variant={comment.actionStatus === 'pending' ? 'destructive' : 'secondary'}
                    >
                      {t(`detail.actionStatus.${comment.actionStatus}`)}
                    </Badge>
                  ) : null}
                </div>
                <time className="text-xs text-muted-foreground">{comment.createdAtLabel}</time>
              </div>

              <p className="whitespace-pre-wrap text-sm leading-6">{comment.body}</p>

              {comment.files.length > 0 ? (
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t('detail.files')}
                  </p>
                  <ul className="space-y-1">
                    {comment.files.map((file) => (
                      <li key={file.id} className="flex flex-wrap items-center gap-2 text-sm">
                        <Paperclip aria-hidden className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium">{file.originalName}</span>
                        <span className="text-xs text-muted-foreground">{file.sizeLabel}</span>
                        <a
                          href={`/${locale}/admin/api/service-requests/${requestId}/files/${file.id}`}
                          className="inline-flex items-center gap-1 text-xs text-primary underline underline-offset-2"
                          download
                        >
                          <Download aria-hidden className="h-3.5 w-3.5" />
                          {t('detail.download')}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                {comment.requiresAction && comment.actionStatus === 'pending' ? (
                  <>
                    <form action={actionFormAction}>
                      <input type="hidden" name="requestId" value={requestId} />
                      <input type="hidden" name="commentId" value={comment.id} />
                      <input type="hidden" name="outcome" value="completed" />
                      {customerId ? (
                        <input type="hidden" name="customerId" value={customerId} />
                      ) : null}
                      <Button type="submit" size="sm" variant="outline" disabled={actionPending}>
                        <CheckCircle2 aria-hidden className="me-1 h-4 w-4" />
                        {t('detail.markCompleted')}
                      </Button>
                    </form>

                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button type="button" size="sm" variant="ghost" disabled={actionPending}>
                          <XCircle aria-hidden className="me-1 h-4 w-4" />
                          {t('detail.cancelAction')}
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <form action={actionFormAction} className="space-y-4">
                          <input type="hidden" name="requestId" value={requestId} />
                          <input type="hidden" name="commentId" value={comment.id} />
                          <input type="hidden" name="outcome" value="cancelled" />
                          {customerId ? (
                            <input type="hidden" name="customerId" value={customerId} />
                          ) : null}
                          <AlertDialogHeader>
                            <AlertDialogTitle>{t('detail.cancelActionTitle')}</AlertDialogTitle>
                            <AlertDialogDescription>
                              {t('detail.cancelActionBody')}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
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
                          <AlertDialogFooter>
                            <AlertDialogCancel>{t('detail.cancel')}</AlertDialogCancel>
                            <AlertDialogAction asChild>
                              <Button type="submit" variant="destructive">
                                {t('detail.cancelAction')}
                              </Button>
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </form>
                      </AlertDialogContent>
                    </AlertDialog>
                  </>
                ) : null}

                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button type="button" size="sm" variant="ghost" disabled={deletePending}>
                      <Trash2 aria-hidden className="me-1 h-4 w-4" />
                      {t('detail.deleteComment')}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <form action={deleteFormAction} className="space-y-4">
                      <input type="hidden" name="requestId" value={requestId} />
                      <input type="hidden" name="commentId" value={comment.id} />
                      {customerId ? (
                        <input type="hidden" name="customerId" value={customerId} />
                      ) : null}
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t('detail.deleteCommentTitle')}</AlertDialogTitle>
                        <AlertDialogDescription>
                          {t('detail.deleteCommentBody')}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{t('detail.cancel')}</AlertDialogCancel>
                        <AlertDialogAction asChild>
                          <Button type="submit" variant="destructive">
                            {t('detail.deleteComment')}
                          </Button>
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </form>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </li>
          ))}
        </ul>
      )}

      {isFinished ? (
        <p className="border-t p-4 text-xs text-muted-foreground">
          {t('detail.finishedNote')}
        </p>
      ) : null}

      <div className="space-y-2 p-4">
        <StateMessage state={actionState} t={t} />
        <StateMessage state={deleteState} t={t} />
      </div>
    </section>
  );
}
