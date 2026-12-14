"use client";

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { motion } from 'framer-motion';
import {
  Search,
  Loader2,
  CheckCircle2,
  Circle,
  FileSearch,
  Lock,
  MessageSquare,
  ReceiptText,
  Send,
  Upload,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  replyToAction,
  lookupTracking,
  uploadToAction,
  verifyTrackingAction,
} from '@/app/[locale]/track/actions';
import { SERVICE_REQUEST_STAGES as STAGES } from '@/lib/internal/types';
import type {
  InternalTrackingDetails,
  PublicTrackingComment,
  ServiceRequestAction,
} from '@/lib/internal/types';
import { formatBytes } from '@/lib/internal/documents';
import {
  CUSTOMER_UPLOAD_MAX_FILE_BYTES,
  CUSTOMER_UPLOAD_MAX_FILES,
  CUSTOMER_UPLOAD_MAX_TOTAL_BYTES,
} from '@/lib/internal/service-request-rules';

const STAGE_KEYS = ['received', 'in_preparation', 'submitted', 'attestation', 'ready', 'delivered'] as const;

type TrackingResult = {
  reference: string;
  name: string;
  subject: string;
  stage: string;
  status: string;
  modified: string;
};

type VerifyState = 'locked' | 'checking' | 'unlocked' | 'failed' | 'limited';

export default function TrackLookup() {
  const searchParams = useSearchParams();
  const t = useTranslations('TrackPage');
  const locale = useLocale();
  const [ref, setRef] = React.useState(searchParams.get('ref') || '');
  const [state, setState] = React.useState<'idle' | 'loading' | 'found' | 'missing'>('idle');
  const [result, setResult] = React.useState<TrackingResult | null>(null);

  // Messages require the last 4 digits of the phone on file.
  const [last4, setLast4] = React.useState('');
  const [verifyState, setVerifyState] = React.useState<VerifyState>('locked');
  const [details, setDetails] = React.useState<InternalTrackingDetails | null>(null);

  const [replyBody, setReplyBody] = React.useState('');
  const [replyPending, setReplyPending] = React.useState(false);
  const [uploadPending, setUploadPending] = React.useState(false);
  const fileInput = React.useRef<HTMLInputElement>(null);
  const [actionMessage, setActionMessage] = React.useState<
    { kind: 'ok' | 'error'; text: string } | null
  >(null);
  const [skipped, setSkipped] = React.useState<{ name: string; reason: string }[]>([]);

  async function doLookup(value: string) {
    const v = value.trim();
    if (!v) return;
    setState('loading');
    setResult(null);
    setDetails(null);
    setVerifyState('locked');
    setLast4('');
    setActionMessage(null);
    try {
      const res = await lookupTracking(v);
      if (res.success) {
        setResult(res.info);
        setState('found');
      } else {
        setState('missing');
      }
    } catch {
      setState('missing');
    }
  }

  React.useEffect(() => {
    const preset = searchParams.get('ref');
    if (preset) doLookup(preset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function verify() {
    if (!result) return;
    setVerifyState('checking');
    setActionMessage(null);
    try {
      const res = await verifyTrackingAction(result.reference, last4);
      if (res.success) {
        setDetails(res.info);
        setVerifyState('unlocked');
      } else {
        setVerifyState(res.reason === 'rate_limited' ? 'limited' : 'failed');
      }
    } catch {
      setVerifyState('failed');
    }
  }

  async function refreshDetails() {
    if (!result) return;
    try {
      const res = await verifyTrackingAction(result.reference, last4);
      if (res.success) setDetails(res.info);
    } catch {
      /* keep the current thread visible */
    }
  }

  async function submitReply(commentId: string) {
    if (!replyBody.trim()) return;
    setReplyPending(true);
    setActionMessage(null);
    try {
      const res = await replyToAction({
        reference: result?.reference ?? ref,
        phoneLast4: last4,
        commentId,
        body: replyBody,
      });
      if (!res.success) {
        setActionMessage({ kind: 'error', text: t(`errors.${res.reason}`) });
      } else {
        setReplyBody('');
        setActionMessage({ kind: 'ok', text: t('comments.replySent') });
        await refreshDetails();
      }
    } catch {
      setActionMessage({ kind: 'error', text: t('errors.generic') });
    } finally {
      setReplyPending(false);
    }
  }

  async function submitUpload(commentId: string) {
    const files = fileInput.current?.files;
    if (!files || files.length === 0) {
      setActionMessage({ kind: 'error', text: t('errors.noFiles') });
      return;
    }
    setUploadPending(true);
    setActionMessage(null);
    setSkipped([]);
    try {
      const data = new FormData();
      data.set('reference', result?.reference ?? ref);
      data.set('phoneLast4', last4);
      data.set('commentId', commentId);
      for (const file of Array.from(files)) data.append('files', file);

      const res = await uploadToAction(data);
      if (!res.success) {
        setActionMessage({ kind: 'error', text: t(`errors.${res.reason}`) });
      } else {
        setSkipped(res.skipped);
        if (res.savedCount > 0) {
          setActionMessage({ kind: 'ok', text: t('comments.uploadSent') });
          if (fileInput.current) fileInput.current.value = '';
          await refreshDetails();
        } else {
          setActionMessage({ kind: 'error', text: t('comments.uploadNone') });
        }
      }
    } catch {
      setActionMessage({ kind: 'error', text: t('errors.generic') });
    } finally {
      setUploadPending(false);
    }
  }

  const currentIndex = result ? Math.max(0, STAGES.indexOf(result.stage as (typeof STAGES)[number])) : -1;
  const limits = {
    maxFiles: CUSTOMER_UPLOAD_MAX_FILES,
    maxSize: formatBytes(CUSTOMER_UPLOAD_MAX_FILE_BYTES),
    maxTotal: formatBytes(CUSTOMER_UPLOAD_MAX_TOTAL_BYTES),
  };

  const pendingAction = details?.pendingAction ?? null;

  return (
    <div className="space-y-6">
      <form
        onSubmit={(e) => { e.preventDefault(); doLookup(ref); }}
        className="flex flex-col sm:flex-row gap-3"
      >
        <Input
          value={ref}
          onChange={(e) => setRef(e.target.value.toUpperCase())}
          placeholder={t('placeholder')}
          dir="ltr"
          className="min-h-[52px] text-center sm:text-start font-mono tracking-wide"
        />
        <Button type="submit" size="lg" className="rounded-full min-h-[52px] px-8" disabled={state === 'loading'}>
          {state === 'loading' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4 me-2" />}
          {state === 'loading' ? t('searching') : t('button')}
        </Button>
      </form>

      {state === 'missing' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center text-center py-8 space-y-3">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <FileSearch className="h-7 w-7" />
          </span>
          <h3 className="text-lg font-bold font-headline">{t('notFoundTitle')}</h3>
          <p className="text-muted-foreground max-w-sm">{t('notFoundDesc')}</p>
        </motion.div>
      )}

      {state === 'found' && result && (
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
          <Card className="bg-white dark:bg-card border-border shadow-md overflow-hidden">
            <CardContent className="p-6 md:p-8">
              <div className="text-center mb-6">
                {details?.name && (
                  <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{details.name}</p>
                )}
                <h3 className="text-xl font-bold font-headline mt-1">{result.subject}</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  {t('updatedOn')}: {new Date(result.modified).toLocaleDateString()}
                </p>
                <div className="mt-2">
                  <Badge variant={result.status === 'Closed' || result.status === 'Cancelled' ? 'outline' : 'secondary'}>
                    {t(`statuses.${result.status}`)}
                  </Badge>
                </div>
              </div>
              <ol className="space-y-0">
                {STAGES.map((stage, i) => {
                  const done = i < currentIndex;
                  const current = i === currentIndex;
                  return (
                    <li key={stage} className="flex gap-4">
                      <div className="flex flex-col items-center">
                        <span className={`flex h-8 w-8 items-center justify-center rounded-full border-2 shrink-0 ${
                          done
                            ? 'bg-primary border-primary text-primary-foreground'
                            : current
                              ? 'border-primary text-primary bg-primary/10 shadow-[0_0_14px_hsl(var(--primary)/0.4)]'
                              : 'border-border text-muted-foreground'
                        }`}>
                          {done ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-3 w-3" />}
                        </span>
                        {i < STAGES.length - 1 && (
                          <span className={`w-0.5 flex-1 min-h-[20px] ${i < currentIndex ? 'bg-primary' : 'bg-border'}`} />
                        )}
                      </div>
                      <div className="pb-6">
                        <p className={`font-semibold ${current ? 'text-primary' : done ? '' : 'text-muted-foreground'}`}>
                          {t(`stages.${STAGE_KEYS[i]}`)}
                        </p>
                        {current && (
                          <p className="text-xs text-muted-foreground mt-0.5">{t('currentStage')}</p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>

          {/* Messages / customer actions -------------------------------- */}
          <Card className="border-border shadow-md overflow-hidden">
            <CardContent className="p-6 md:p-8 space-y-4">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <MessageSquare className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-headline text-lg font-bold">{t('comments.title')}</h3>
                  <p className="text-sm text-muted-foreground">{t('verify.description')}</p>
                </div>
              </div>

              {verifyState !== 'unlocked' ? (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                    <div className="space-y-1.5">
                      <label htmlFor="track-last4" className="text-sm font-medium">
                        {t('verify.label')}
                      </label>
                      <Input
                        id="track-last4"
                        value={last4}
                        onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={4}
                        dir="ltr"
                        placeholder={t('verify.placeholder')}
                        className="w-40 text-center font-mono tracking-[0.4em]"
                      />
                    </div>
                    <Button
                      type="button"
                      onClick={() => void verify()}
                      disabled={verifyState === 'checking' || last4.length !== 4}
                    >
                      {verifyState === 'checking' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Lock className="h-4 w-4 me-2" />
                      )}
                      {verifyState === 'checking' ? t('verify.checking') : t('verify.button')}
                    </Button>
                  </div>
                  {verifyState === 'failed' && (
                    <p role="alert" className="text-sm text-destructive">{t('verify.failed')}</p>
                  )}
                  {verifyState === 'limited' && (
                    <p role="alert" className="text-sm text-destructive">{t('verify.rateLimited')}</p>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {details && details.comments.length > 0 ? (
                    <ul className="space-y-3">
                      {details.comments.map((comment) => (
                        <CommentBubble key={comment.id} comment={comment} t={t} />
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">{t('comments.empty')}</p>
                  )}

                  {details?.billing &&
                    (details.billing.quotations.length > 0 || details.billing.invoices.length > 0) && (
                      <div className="rounded-lg border p-4 space-y-4">
                        <div className="flex items-start gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <ReceiptText className="h-5 w-5" />
                          </span>
                          <div>
                            <h4 className="font-headline font-bold">{t('billing.title')}</h4>
                            <p className="text-sm text-muted-foreground">{t('billing.staffNote')}</p>
                          </div>
                        </div>

                        {details.billing.quotations.length > 0 && (
                          <div>
                            <p className="mb-2 text-sm font-semibold">{t('billing.quotations')}</p>
                            <ul className="space-y-2">
                              {details.billing.quotations.map((quote) => (
                                <li key={quote.id} className="flex flex-wrap items-center gap-2 rounded-md border p-3">
                                  <span className="font-mono text-sm font-medium">{quote.number}</span>
                                  <Badge variant="outline">{t(`billing.statuses.${quote.status}`)}</Badge>
                                  <span className="text-sm text-muted-foreground">
                                    {t('billing.total')}: {formatTrackMoney(quote.totalFils)} · {t('billing.validUntil')} {quote.validUntil}
                                  </span>
                                  <Link
                                    href={`/${locale}/track/document/${quote.viewToken}`}
                                    className="ms-auto text-sm font-semibold text-primary hover:underline"
                                  >
                                    {t('billing.viewPrint')}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {details.billing.invoices.length > 0 && (
                          <div>
                            <p className="mb-2 text-sm font-semibold">{t('billing.invoices')}</p>
                            <ul className="space-y-2">
                              {details.billing.invoices.map((invoice) => (
                                <li key={invoice.id} className="flex flex-wrap items-center gap-2 rounded-md border p-3">
                                  <span className="font-mono text-sm font-medium">{invoice.number}</span>
                                  <Badge variant="outline">
                                    {t(`billing.statuses.${invoice.displayStatus ?? invoice.status}`)}
                                  </Badge>
                                  <span className="text-sm text-muted-foreground">
                                    {t('billing.balance')}: {formatTrackMoney(invoice.balanceFils ?? 0)}
                                    {invoice.dueDate && <> · {t('billing.dueDate')} {invoice.dueDate}</>}
                                  </span>
                                  <Link
                                    href={`/${locale}/track/document/${invoice.viewToken}`}
                                    className="ms-auto text-sm font-semibold text-primary hover:underline"
                                  >
                                    {t('billing.viewPrint')}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}

                  {actionMessage && (
                    <p
                      role={actionMessage.kind === 'error' ? 'alert' : 'status'}
                      className={
                        actionMessage.kind === 'error'
                          ? 'rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive'
                          : 'rounded-md border border-primary/30 bg-primary/5 p-3 text-sm text-primary'
                      }
                    >
                      {actionMessage.text}
                    </p>
                  )}

                  {skipped.length > 0 && (
                    <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">
                      <p className="font-medium">{t('comments.rejectedTitle')}</p>
                      <ul className="mt-1 list-disc ps-5">
                        {skipped.map((item) => (
                          <li key={`${item.name}-${item.reason}`}>
                            {item.name} — {t(`comments.reasons.${item.reason}`)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {pendingAction ? (
                    <ActionForm
                      action={pendingAction.type}
                      commentId={pendingAction.commentId}
                      replyBody={replyBody}
                      setReplyBody={setReplyBody}
                      replyPending={replyPending}
                      uploadPending={uploadPending}
                      fileInput={fileInput}
                      limits={limits}
                      t={t}
                      onReply={submitReply}
                      onUpload={submitUpload}
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">{t('comments.readOnlyNote')}</p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}
    </div>
  );
}

function formatTrackMoney(fils: number): string {
  const sign = fils < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(fils));
  const whole = Math.floor(abs / 100).toLocaleString('en-US');
  return `${sign}AED ${whole}.${String(abs % 100).padStart(2, '0')}`;
}

function CommentBubble({
  comment,
  t,
}: {
  comment: PublicTrackingComment;
  t: (key: string, values?: Record<string, string | number>) => string;
}) {
  const author =
    comment.authorType === 'customer' ? t('comments.you') : t('comments.fortivaTeam');
  return (
    <li
      className={`rounded-lg border p-4 ${
        comment.authorType === 'customer' ? 'bg-muted/40' : 'bg-background'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">{author}</span>
        <span>·</span>
        <time>{new Date(comment.createdAt).toLocaleString()}</time>
        {comment.requiresAction ? (
          <Badge variant="outline">
            {t(
              comment.requiresAction === 'upload'
                ? 'comments.uploadRequested'
                : 'comments.replyRequested',
            )}
          </Badge>
        ) : null}
        {comment.requiresAction && comment.actionStatus ? (
          <Badge variant={comment.actionStatus === 'pending' ? 'destructive' : 'secondary'}>
            {t(`comments.actionStatus.${comment.actionStatus}`)}
          </Badge>
        ) : null}
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{comment.body}</p>
      {comment.files.length > 0 ? (
        <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
          {comment.files.map((file) => (
            <li key={`${file.originalName}-${file.createdAt}`} className="flex items-center gap-2">
              <Upload className="h-3.5 w-3.5" />
              <span className="font-medium text-foreground">{file.originalName}</span>
              <span>({formatBytes(file.sizeBytes)})</span>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function ActionForm({
  action,
  commentId,
  replyBody,
  setReplyBody,
  replyPending,
  uploadPending,
  fileInput,
  limits,
  t,
  onReply,
  onUpload,
}: {
  action: ServiceRequestAction;
  commentId: string;
  replyBody: string;
  setReplyBody: (value: string) => void;
  replyPending: boolean;
  uploadPending: boolean;
  fileInput: React.RefObject<HTMLInputElement>;
  limits: { maxFiles: number; maxSize: string; maxTotal: string };
  t: (key: string, values?: Record<string, string | number>) => string;
  onReply: (commentId: string) => void;
  onUpload: (commentId: string) => void;
}) {
  if (action === 'reply') {
    return (
      <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-3">
        <p className="text-sm font-medium">{t('comments.replyPrompt')}</p>
        <Textarea
          value={replyBody}
          onChange={(event) => setReplyBody(event.target.value)}
          rows={3}
          maxLength={2000}
          placeholder={t('comments.replyPlaceholder')}
        />
        <div className="flex justify-end">
          <Button
            type="button"
            onClick={() => onReply(commentId)}
            disabled={replyPending || !replyBody.trim()}
          >
            {replyPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4 me-2" />
            )}
            {t('comments.sendReply')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-3">
      <p className="text-sm font-medium">{t('comments.uploadPrompt')}</p>
      <input
        ref={fileInput}
        type="file"
        multiple
        accept=".pdf,.jpg,.jpeg,.png,.webp,.heic"
        className="block w-full text-sm text-muted-foreground file:me-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary-foreground"
      />
      <p className="text-xs text-muted-foreground">
        {t('comments.uploadLimits', limits)}
      </p>
      <div className="flex justify-end">
        <Button type="button" onClick={() => onUpload(commentId)} disabled={uploadPending}>
          {uploadPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Upload className="h-4 w-4 me-2" />
          )}
          {t('comments.uploadButton')}
        </Button>
      </div>
    </div>
  );
}
