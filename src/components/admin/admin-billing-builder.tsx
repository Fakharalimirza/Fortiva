'use client';

import { useActionState, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  computeDocument,
  computeLine,
  dirhamsToFils,
  filsToDirhams,
  quantityToMilli,
  type BillingLineInput,
} from '@/lib/internal/billing/rules';
import {
  createInvoiceAction,
  createQuotationAction,
  updateInvoiceAction,
  updateQuotationAction,
  type BillingActionState,
} from '@/app/[locale]/admin/(panel)/billing/actions';
import { BILLING_IDLE } from './admin-billing-shared';
import { billingMessageKey, formatAed } from './admin-utils';
import { SearchableSelect, type SearchableOption } from './searchable-select';

export type CatalogOption = {
  id: string;
  nameEn: string;
  nameAr?: string;
  items: Array<{
    id: string;
    descriptionEn: string;
    descriptionAr?: string;
    defaultPriceFils: number;
    vatRateBp: number;
  }>;
};

type CustomerOption = { id: string; name: string; email?: string; phone: string; status: string };
type RequestOption = { id: string; reference: string; customerId: string; service: string };

type Row = {
  description: string;
  quantity: string;
  unitPrice: string;
  discount: string;
  vatRateBp: number;
};

const emptyRow = (vatRateBp: number): Row => ({
  description: '',
  quantity: '1',
  unitPrice: '',
  discount: '0',
  vatRateBp,
});

export type BillingBuilderInitial = {
  customerId: string;
  requestId?: string;
  issueDate: string;
  validUntil?: string;
  dueDate?: string;
  supplyDate?: string;
  notes?: string;
  terms?: string;
  lines: Array<{
    description: string;
    quantityMilli: number;
    unitPriceFils: number;
    discountFils: number;
    vatRateBp: number;
  }>;
};

export function AdminBillingBuilder({
  kind,
  mode,
  documentId,
  version,
  customers,
  requests,
  catalog = [],
  initial,
  defaultVatRateBp,
}: {
  kind: 'quotation' | 'invoice';
  mode: 'create' | 'edit';
  documentId?: string;
  version?: number;
  customers: CustomerOption[];
  requests: RequestOption[];
  catalog?: CatalogOption[];
  initial: BillingBuilderInitial;
  defaultVatRateBp: number;
}) {
  const t = useTranslations('Admin.billing');
  const locale = useLocale();
  const router = useRouter();
  const isQuote = kind === 'quotation';

  const action = isQuote
    ? mode === 'create'
      ? createQuotationAction
      : updateQuotationAction
    : mode === 'create'
      ? createInvoiceAction
      : updateInvoiceAction;
  const [state, formAction, pending] = useActionState<BillingActionState, FormData>(action, BILLING_IDLE);

  const [customerId, setCustomerId] = useState(initial.customerId);
  const [requestId, setRequestId] = useState(initial.requestId ?? '');
  const [rows, setRows] = useState<Row[]>(() =>
    initial.lines.length > 0
      ? initial.lines.map((l) => ({
          description: l.description,
          quantity: String(l.quantityMilli / 1000),
          unitPrice: filsToDirhams(l.unitPriceFils),
          discount: filsToDirhams(l.discountFils),
          vatRateBp: l.vatRateBp,
        }))
      : [emptyRow(defaultVatRateBp === 0 ? 0 : 500)],
  );

  const parsedLines: BillingLineInput[] = useMemo(
    () =>
      rows.map((row) => ({
        description: row.description,
        quantityMilli: quantityToMilli(row.quantity) ?? 0,
        unitPriceFils: dirhamsToFils(row.unitPrice) ?? 0,
        discountFils: dirhamsToFils(row.discount || '0') ?? 0,
        vatRateBp: row.vatRateBp,
      })),
    [rows],
  );
  const totals = useMemo(() => computeDocument(parsedLines), [parsedLines]);
  const customerRequests = requests.filter((r) => r.customerId === customerId);
  const selectedCustomer = customers.find((c) => c.id === customerId);

  const [catalogCategoryId, setCatalogCategoryId] = useState('');
  const [catalogItemId, setCatalogItemId] = useState('');
  const catalogCategories = catalog.filter((c) => c.items.length > 0);
  const catalogItems = catalogCategories.find((c) => c.id === catalogCategoryId)?.items ?? [];
  const addCatalogLine = () => {
    const item = catalogItems.find((i) => i.id === catalogItemId);
    if (!item) return;
    setRows((prev) => [
      ...prev,
      {
        description: locale === 'ar' ? item.descriptionAr || item.descriptionEn : item.descriptionEn,
        quantity: '1',
        unitPrice: filsToDirhams(item.defaultPriceFils),
        discount: '0',
        vatRateBp: item.vatRateBp === 0 ? 0 : 500,
      },
    ]);
    setCatalogItemId('');
  };

  // Guard: refresh/push exactly once per success state. Without this, a new
  // router identity after refresh can refire the effect → update loop.
  const handledStateRef = useRef<BillingActionState | null>(null);
  useEffect(() => {
    if (state.status === 'success' && handledStateRef.current !== state) {
      handledStateRef.current = state;
      if (state.redirectId && state.redirectKind) {
        router.push(`/${locale}/admin/billing/${state.redirectKind === 'quotation' ? 'quotations' : 'invoices'}/${state.redirectId}`);
      } else {
        router.refresh();
      }
    }
  }, [state, locale, router]);

  const updateRow = (index: number, patch: Partial<Row>) =>
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const linesJson = JSON.stringify(parsedLines);
  const errorKey =
    state.status === 'error'
      ? state.reason === 'validation'
        ? 'messages.validation'
        : billingMessageKey(state.reason)
      : null;

  return (
    <form action={formAction} className="space-y-6">
      {documentId && <input type="hidden" name="id" value={documentId} />}
      {version !== undefined && <input type="hidden" name="version" value={version} />}
      <input type="hidden" name="linesJson" value={linesJson} />

      <div className="grid gap-4 sm:grid-cols-2">
        {mode === 'create' && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="billing-customer">{t('form.customer')}</Label>
              <SearchableSelect
                id="billing-customer"
                name="customerId"
                required
                value={customerId}
                onChange={(value) => {
                  setCustomerId(value);
                  setRequestId('');
                }}
                placeholder={t('form.searchCustomer')}
                options={customers.map<SearchableOption>((customer) => ({
                  value: customer.id,
                  label: `${customer.name} — ${customer.phone}${customer.email ? ` · ${customer.email}` : ''}`,
                }))}
              />
              {selectedCustomer && !selectedCustomer.email && (
                <p className="text-xs text-amber-600">{t('form.emailRequired')}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="billing-request">{t('form.requestReference')}</Label>
              <SearchableSelect
                id="billing-request"
                name="requestId"
                value={requestId}
                onChange={(value) => {
                  setRequestId(value);
                  const request = customerRequests.find((r) => r.id === value);
                  if (request) {
                    setRows((prev) =>
                      prev.map((row, i) =>
                        i === 0 && !row.description.trim() ? { ...row, description: request.service } : row,
                      ),
                    );
                  }
                }}
                placeholder={t('form.searchRequest')}
                options={customerRequests.map<SearchableOption>((request) => ({
                  value: request.id,
                  label: `${request.reference} — ${request.service}`,
                }))}
              />
            </div>
          </>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="billing-issue-date">{t('form.issueDate')}</Label>
          <Input id="billing-issue-date" name="issueDate" type="date" defaultValue={initial.issueDate} required />
        </div>
        {isQuote ? (
          <div className="space-y-1.5">
            <Label htmlFor="billing-valid-until">{t('form.validUntil')}</Label>
            <Input id="billing-valid-until" name="validUntil" type="date" defaultValue={initial.validUntil ?? ''} />
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="billing-due-date">{t('form.dueDate')}</Label>
              <Input id="billing-due-date" name="dueDate" type="date" defaultValue={initial.dueDate ?? ''} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="billing-supply-date">{t('form.supplyDate')}</Label>
              <Input id="billing-supply-date" name="supplyDate" type="date" defaultValue={initial.supplyDate ?? ''} />
            </div>
          </>
        )}
      </div>

      {/* Catalog picker: reusable lines from Settings → Billing catalog */}
      {catalogCategories.length > 0 && (
        <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-muted/20 p-3">
          <div className="min-w-[180px] flex-1 space-y-1.5">
            <Label htmlFor="catalog-category">{t('form.catalogCategory')}</Label>
            <SearchableSelect
              id="catalog-category"
              value={catalogCategoryId}
              onChange={(value) => {
                setCatalogCategoryId(value);
                setCatalogItemId('');
              }}
              placeholder={t('form.catalogCategory')}
              options={catalogCategories.map((category) => ({
                value: category.id,
                label: locale === 'ar' ? category.nameAr || category.nameEn : category.nameEn,
              }))}
            />
          </div>
          <div className="min-w-[220px] flex-1 space-y-1.5">
            <Label htmlFor="catalog-item">{t('form.catalogItem')}</Label>
            <SearchableSelect
              id="catalog-item"
              value={catalogItemId}
              onChange={setCatalogItemId}
              placeholder={t('form.catalogItem')}
              disabled={!catalogCategoryId}
              options={catalogItems.map((item) => ({
                value: item.id,
                label: `${locale === 'ar' ? item.descriptionAr || item.descriptionEn : item.descriptionEn} — ${formatAed(item.defaultPriceFils)}`,
              }))}
            />
          </div>
          <Button type="button" variant="outline" disabled={!catalogItemId} onClick={addCatalogLine}>
            <Plus className="h-4 w-4" aria-hidden /> {t('form.catalogAdd')}
          </Button>
        </div>
      )}

      {/* Lines */}
      <div className="space-y-3">
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-start">
                <th className="p-2 text-start font-medium">{t('form.description')}</th>
                <th className="w-24 p-2 text-start font-medium">{t('form.quantity')}</th>
                <th className="w-36 p-2 text-start font-medium">{t('form.unitPrice')}</th>
                <th className="w-28 p-2 text-start font-medium">{t('form.discount')}</th>
                <th className="w-24 p-2 text-start font-medium">{t('form.vatRate')}</th>
                <th className="w-32 p-2 text-start font-medium">{t('form.lineTotal')}</th>
                <th className="w-12 p-2" aria-label={t('form.removeLine')} />
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const computed = computeLine(parsedLines[index]);
                return (
                  <tr key={index} className="border-b last:border-0">
                    <td className="p-2">
                      <Input
                        value={row.description}
                        onChange={(e) => updateRow(index, { description: e.target.value })}
                        placeholder={t('form.description')}
                        aria-label={t('form.description')}
                      />
                    </td>
                    <td className="p-2">
                      <Input
                        inputMode="decimal"
                        value={row.quantity}
                        onChange={(e) => updateRow(index, { quantity: e.target.value })}
                        aria-label={t('form.quantity')}
                      />
                    </td>
                    <td className="p-2">
                      <Input
                        inputMode="decimal"
                        value={row.unitPrice}
                        onChange={(e) => updateRow(index, { unitPrice: e.target.value })}
                        aria-label={t('form.unitPrice')}
                      />
                    </td>
                    <td className="p-2">
                      <Input
                        inputMode="decimal"
                        value={row.discount}
                        onChange={(e) => updateRow(index, { discount: e.target.value })}
                        aria-label={t('form.discount')}
                      />
                    </td>
                    <td className="p-2">
                      <select
                        value={row.vatRateBp}
                        onChange={(e) => updateRow(index, { vatRateBp: Number(e.target.value) })}
                        className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm"
                        aria-label={t('form.vatRate')}
                      >
                        <option value={500}>5%</option>
                        <option value={0}>0%</option>
                      </select>
                    </td>
                    <td className="whitespace-nowrap p-2 font-medium">{formatAed(computed.totalFils)}</td>
                    <td className="p-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={rows.length === 1}
                        onClick={() => setRows((prev) => prev.filter((_, i) => i !== index))}
                        aria-label={t('form.removeLine')}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setRows((prev) => [...prev, emptyRow(defaultVatRateBp === 0 ? 0 : 500)])}
        >
          <Plus className="h-4 w-4" aria-hidden /> {t('form.addLine')}
        </Button>
      </div>

      {/* Totals preview (server recomputes) */}
      <dl className="ms-auto w-full max-w-xs space-y-1 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">{t('form.subtotal')}</dt>
          <dd>{formatAed(totals.subtotalFils)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">{t('form.discountTotal')}</dt>
          <dd>−{formatAed(totals.discountFils)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">{t('form.vatTotal')}</dt>
          <dd>{formatAed(totals.vatFils)}</dd>
        </div>
        <div className="flex justify-between border-t pt-1 text-base font-bold">
          <dt>{t('form.grandTotal')}</dt>
          <dd>{formatAed(totals.totalFils)}</dd>
        </div>
      </dl>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="billing-notes">{t('form.notes')}</Label>
          <Textarea id="billing-notes" name="notes" rows={3} defaultValue={initial.notes ?? ''} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="billing-terms">{t('form.terms')}</Label>
          <Textarea id="billing-terms" name="terms" rows={3} defaultValue={initial.terms ?? ''} />
        </div>
      </div>

      {errorKey && state.status === 'error' && (
        <p className="text-sm text-destructive">
          {t.has(errorKey) ? t(errorKey) : t('messages.failed')}
        </p>
      )}
      {state.status === 'success' && (
        <p className="text-sm text-emerald-600">{t('messages.updated')}</p>
      )}

      <Button type="submit" disabled={pending || (mode === 'create' && !customerId)}>
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {pending ? t('common.saving') : mode === 'create' ? t('common.saveDraft') : t('common.saveChanges')}
      </Button>
    </form>
  );
}
