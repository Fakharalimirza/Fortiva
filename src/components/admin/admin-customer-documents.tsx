'use client';

import {
  startTransition,
  useEffect,
  useRef,
  useState,
  useActionState,
  type DragEvent,
  type FormEvent,
} from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  CloudUpload,
  Download,
  File as FileIcon,
  FileImage,
  FileSpreadsheet,
  FileText,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteCustomerDocumentAction,
  uploadCustomerDocumentsAction,
  type DocumentActionState,
} from '@/app/[locale]/admin/(panel)/customers/actions';
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_TYPES,
  extensionOf,
  formatBytes,
  documentLimits,
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENTS_PER_UPLOAD,
  MAX_UPLOAD_TOTAL_BYTES,
} from '@/lib/internal/documents';
import type { InternalCustomerDocument } from '@/lib/internal/types';
import { cn } from '@/lib/utils';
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
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

/** Document row prepared on the server: stored fields + display-ready size and date. */
export type CustomerDocumentItem = InternalCustomerDocument & {
  sizeLabel: string;
  createdAtLabel: string;
};

type Translate = (key: string, values?: Record<string, string | number>) => string;

const IDLE: DocumentActionState = { status: 'idle' };

function DocumentTypeIcon({ mimeType, className }: { mimeType: string; className?: string }) {
  if (mimeType === 'application/pdf') return <FileText aria-hidden className={className} />;
  if (mimeType.startsWith('image/')) return <FileImage aria-hidden className={className} />;
  if (mimeType.includes('excel') || mimeType.includes('sheet')) {
    return <FileSpreadsheet aria-hidden className={className} />;
  }
  return <FileIcon aria-hidden className={className} />;
}

/** Outcome of the last upload or delete, including every file that was skipped. */
function DocumentsMessage({ state, t }: { state: DocumentActionState; t: Translate }) {
  if (state.status !== 'success' && state.status !== 'error') return null;
  const isError = state.status === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={
        isError
          ? 'rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive'
          : 'rounded-md border border-primary/30 bg-primary/5 p-3 text-sm text-primary'
      }
    >
      <p>{t(state.messageKey, state.params)}</p>
      {state.skipped && state.skipped.length > 0 ? (
        <ul className="mt-1 list-inside list-disc space-y-0.5">
          {state.skipped.map((item, index) => (
            <li key={`${item.name}-${index}`}>
              <span className="font-medium">{item.name}</span> — {t(item.messageKey, item.params)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * Documents attached to a customer profile (Phase 8.5). Several files can be
 * chosen (or dropped) at once; the service enforces every rule and reports each
 * skipped file, so this component only mirrors the count/total limits to avoid
 * a pointless round-trip. `readOnly` marks a merged record.
 */
export function AdminCustomerDocuments({
  customerId,
  documents,
  readOnly = false,
}: {
  customerId: string;
  documents: CustomerDocumentItem[];
  readOnly?: boolean;
}) {
  const t = useTranslations('Admin.customers');
  const locale = useLocale();
  const limits = documentLimits();

  const [uploadState, uploadAction, uploadPending] = useActionState<
    DocumentActionState,
    FormData
  >(uploadCustomerDocumentsAction, IDLE);
  const [deleteState, deleteAction, deletePending] = useActionState<
    DocumentActionState,
    FormData
  >(deleteCustomerDocumentAction, IDLE);

  const [selected, setSelected] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // A finished upload clears the selection so the next one starts clean.
  useEffect(() => {
    if (uploadState.status === 'success') {
      setSelected([]);
      if (inputRef.current) inputRef.current.value = '';
    }
  }, [uploadState]);

  const addFiles = (incoming: FileList | File[]) => {
    setSelected((current) => {
      const seen = new Set(
        current.map((file) => `${file.name}:${file.size}:${file.lastModified}`),
      );
      const additions: File[] = [];
      for (const file of Array.from(incoming)) {
        const key = `${file.name}:${file.size}:${file.lastModified}`;
        if (seen.has(key)) continue;
        seen.add(key);
        additions.push(file);
      }
      return [...current, ...additions];
    });
  };

  const totalBytes = selected.reduce((sum, file) => sum + file.size, 0);
  // A single oversized file is skipped by the server while the rest are saved,
  // so it is only flagged here; too many files / too much in total would make
  // the whole upload pointless, so those disable the button.
  const clientIssue =
    selected.length > MAX_DOCUMENTS_PER_UPLOAD
      ? { messageKey: 'documents.reasons.tooMany', params: { maxFiles: limits.maxFiles } }
      : totalBytes > MAX_UPLOAD_TOTAL_BYTES
        ? { messageKey: 'documents.reasons.tooLargeTotal', params: { maxTotal: limits.maxTotal } }
        : null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (selected.length === 0 || clientIssue !== null || uploadPending) return;
    const data = new FormData();
    data.set('id', customerId);
    for (const file of selected) data.append('files', file, file.name);
    // The action is dispatched by hand (the form is built here so files can be
    // removed from the selection first), so it has to run inside a transition
    // for the pending state to be tracked — a plain <form action> gets this
    // for free.
    startTransition(() => {
      uploadAction(data);
    });
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    if (!uploadPending) addFiles(event.dataTransfer.files);
  };

  const downloadHref = (documentId: string) =>
    `/${locale}/admin/api/customers/${customerId}/documents/${documentId}`;

  return (
    <section className="overflow-hidden rounded-lg border bg-card">
      <div className="space-y-1 border-b p-4">
        <h2 className="font-headline text-lg font-semibold">{t('documents.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('documents.description')}</p>
      </div>

      <div className="space-y-4 p-4 sm:p-6">
        {readOnly ? null : (
          <form onSubmit={handleSubmit} className="space-y-3" aria-label={t('documents.title')}>
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={cn(
                'rounded-lg border-2 border-dashed p-5 text-center transition-colors',
                dragActive ? 'border-primary bg-primary/5' : 'border-input bg-background',
                uploadPending && 'pointer-events-none opacity-60',
              )}
            >
              <CloudUpload aria-hidden className="mx-auto h-6 w-6 text-muted-foreground" />
              <label
                htmlFor="customer-documents-input"
                className="mt-2 block cursor-pointer text-sm font-medium hover:text-primary"
              >
                {t('documents.choose')}
              </label>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('documents.accepted')} ·{' '}
                {t('documents.limits', {
                  maxFiles: limits.maxFiles,
                  maxSize: limits.maxSize,
                  maxTotal: limits.maxTotal,
                })}
              </p>
              <input
                ref={inputRef}
                id="customer-documents-input"
                type="file"
                multiple
                accept={DOCUMENT_ACCEPT}
                className="sr-only"
                onChange={(event) => {
                  addFiles(event.target.files ?? []);
                  // Reset so choosing the same file again still fires a change.
                  event.target.value = '';
                }}
                disabled={uploadPending}
              />
            </div>

            {selected.length > 0 ? (
              <ul className="space-y-1.5" aria-label={t('documents.selected', { count: selected.length })}>
                {selected.map((file, index) => {
                  const tooLarge = file.size > MAX_DOCUMENT_BYTES;
                  return (
                    <li
                      key={`${file.name}-${index}`}
                      className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <DocumentTypeIcon
                          mimeType={DOCUMENT_TYPES[extensionOf(file.name)]?.mimeType ?? ''}
                          className="h-4 w-4 shrink-0 text-muted-foreground"
                        />
                        <span className="truncate" title={file.name}>
                          {file.name}
                        </span>
                        <span
                          className={cn(
                            'shrink-0 text-xs',
                            tooLarge ? 'text-destructive' : 'text-muted-foreground',
                          )}
                        >
                          {formatBytes(file.size)}
                          {tooLarge
                            ? ` · ${t('documents.reasons.tooLarge', { maxSize: limits.maxSize })}`
                            : ''}
                        </span>
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0"
                        aria-label={t('documents.removeSelected')}
                        onClick={() =>
                          setSelected((current) =>
                            current.filter((_, position) => position !== index),
                          )
                        }
                        disabled={uploadPending}
                      >
                        <X aria-hidden className="h-4 w-4" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                size="sm"
                disabled={uploadPending || selected.length === 0 || clientIssue !== null}
              >
                {uploadPending ? t('documents.uploading') : t('documents.upload')}
              </Button>
              {selected.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelected([])}
                  disabled={uploadPending}
                >
                  {t('documents.clear')}
                </Button>
              ) : null}
              <span className="text-xs text-muted-foreground">
                {t('documents.selected', { count: selected.length })}
              </span>
            </div>

            {clientIssue ? (
              <p role="alert" className="text-sm text-destructive">
                {t(clientIssue.messageKey, clientIssue.params)}
              </p>
            ) : null}

            <DocumentsMessage state={uploadState} t={t} />
          </form>
        )}

        {documents.length === 0 ? (
          <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
            {t('documents.empty')}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="text-start">{t('documents.file')}</TableHead>
                <TableHead className="hidden text-start sm:table-cell">
                  {t('documents.size')}
                </TableHead>
                <TableHead className="hidden text-start md:table-cell">
                  {t('documents.uploadedBy')}
                </TableHead>
                <TableHead className="hidden text-start md:table-cell">
                  {t('documents.uploadedAt')}
                </TableHead>
                <TableHead className="text-end">{t('documents.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {documents.map((document) => (
                <TableRow key={document.id}>
                  <TableCell>
                    <span className="flex items-center gap-2 font-medium">
                      <DocumentTypeIcon
                        mimeType={document.mimeType}
                        className="h-4 w-4 shrink-0 text-muted-foreground"
                      />
                      <span className="truncate" title={document.originalName}>
                        {document.originalName}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                    {document.sizeLabel}
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                    {document.uploadedBy}
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground md:table-cell">
                    {document.createdAtLabel}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button asChild variant="ghost" size="icon" className="h-8 w-8">
                        <a
                          href={downloadHref(document.id)}
                          download
                          aria-label={t('documents.download')}
                          title={t('documents.download')}
                        >
                          <Download aria-hidden className="h-4 w-4" />
                        </a>
                      </Button>
                      {readOnly ? null : (
                        <>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive hover:text-destructive"
                                aria-label={t('documents.remove')}
                                title={t('documents.remove')}
                                disabled={deletePending}
                              >
                                <Trash2 aria-hidden className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>{t('documents.deleteConfirmTitle')}</AlertDialogTitle>
                                <AlertDialogDescription>
                                  {t('documents.deleteConfirmBody', {
                                    name: document.originalName,
                                  })}
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                                <AlertDialogAction asChild>
                                  {/* Lives in a portal — submits the hidden form by id. */}
                                  <Button
                                    type="submit"
                                    form={`document-delete-${document.id}`}
                                    variant="destructive"
                                    disabled={deletePending}
                                  >
                                    {t('documents.remove')}
                                  </Button>
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                          {/* The row's id travels in hidden fields, never on the button. */}
                          <form id={`document-delete-${document.id}`} action={deleteAction} className="hidden">
                            <input type="hidden" name="id" value={customerId} />
                            <input type="hidden" name="documentId" value={document.id} />
                          </form>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {readOnly ? null : <DocumentsMessage state={deleteState} t={t} />}
      </div>
    </section>
  );
}
