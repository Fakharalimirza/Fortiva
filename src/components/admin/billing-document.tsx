import { getTranslations } from 'next-intl/server';
import type { SettingsValues } from '@/lib/settings';
import type { CreditNote, Invoice, Quotation } from '@/lib/internal/billing/rules';

// Bilingual (English + Arabic) printable billing document (Phase 10).
// Always renders both languages: English block LTR first, Arabic labels in the
// same table headers, Latin numerals for money/numbers in both languages.

function money(fils: number): string {
  const sign = fils < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(fils));
  const whole = Math.floor(abs / 100).toLocaleString('en-US');
  return `${sign}${whole}.${String(abs % 100).padStart(2, '0')}`;
}

function quantity(milli: number): string {
  const whole = Math.floor(milli / 1000);
  const frac = String(milli % 1000).padStart(3, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : String(whole);
}

type DocProps =
  | { kind: 'quotation'; doc: Quotation; values: SettingsValues; letterheadUrl?: string; locale: string }
  | {
      kind: 'invoice';
      doc: Invoice & { paidFils?: number; creditedFils?: number; balanceFils?: number };
      values: SettingsValues;
      letterheadUrl?: string;
      locale: string;
    }
  | {
      kind: 'creditNote';
      doc: CreditNote;
      invoiceNumber?: string;
      values: SettingsValues;
      letterheadUrl?: string;
      locale: string;
    };

export async function BillingDocument(props: DocProps) {
  const { values, locale } = props;
  const t = await getTranslations({ locale, namespace: 'Admin.billing.print' });
  const v = values;

  const title =
    props.kind === 'quotation'
      ? `${t('quotation')} / عرض سعر`
      : props.kind === 'invoice'
        ? `${t('taxInvoice')} / فاتورة ضريبية`
        : `${t('creditNote')} / إشعار دائن`;
  const number =
    props.kind === 'creditNote' ? props.doc.number : (props.doc.number ?? t('draftWatermark'));
  const isDraft = props.kind !== 'creditNote' && !props.doc.number;

  const bankLines = [
    v.bank_name,
    v.account_name,
    v.account_number,
    v.iban ? `IBAN: ${v.iban}` : '',
    v.swift ? `SWIFT: ${v.swift}` : '',
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-[820px] bg-white p-8 text-black shadow print:shadow-none print:p-0" dir="ltr">
      <style>{`
        @page { size: A4; margin: 14mm; }
        @media print { body { background: #fff !important; } }
      `}</style>

      {props.letterheadUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={props.letterheadUrl} alt="" className="mb-6 w-full object-contain" />
      )}

      {/* Seller header — bilingual */}
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-neutral-800 pb-4">
        <div>
          <p className="text-lg font-bold">{v.legal_name_en || v.company_name_en}</p>
          <p className="text-base font-semibold" dir="rtl" lang="ar">{v.legal_name_ar || v.company_name_ar}</p>
          <p className="mt-1 text-sm text-neutral-700">{v.address_en}</p>
          <p className="text-sm text-neutral-700" dir="rtl" lang="ar">{v.address_ar}</p>
          <p className="text-sm text-neutral-700">
            {v.email} · <span dir="ltr">{v.phone}</span>
          </p>
          {v.license_no && <p className="text-sm text-neutral-700">License No. {v.license_no}</p>}
        </div>
        <div className="text-end">
          <h1 className="text-2xl font-extrabold">{title}</h1>
          <p className="mt-1 font-mono text-base font-bold">{number}</p>
          {v.trn && (
            <p className="text-sm text-neutral-700">
              TRN: <span dir="ltr">{v.trn}</span> · الرقم الضريبي
            </p>
          )}
          {isDraft && (
            <p className="mt-2 inline-block rounded bg-neutral-200 px-2 py-0.5 text-xs font-bold tracking-widest">
              {t('draftWatermark')}
            </p>
          )}
        </div>
      </header>

      {/* Meta + parties */}
      <section className="mt-5 grid gap-4 sm:grid-cols-3">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
            {t('from')} / من
          </h2>
          {props.kind === 'creditNote' ? (
            <>
              <p className="mt-1 font-semibold">{v.legal_name_en || v.company_name_en}</p>
              <p className="text-sm">{v.address_en}</p>
              {v.trn && <p className="text-sm">TRN: {v.trn}</p>}
            </>
          ) : (
            <>
              <p className="mt-1 font-semibold">{props.doc.seller.name}</p>
              {props.doc.seller.address && <p className="text-sm">{props.doc.seller.address}</p>}
              {props.doc.seller.trn && <p className="text-sm">TRN: {props.doc.seller.trn}</p>}
              {props.doc.seller.email && <p className="text-sm">{props.doc.seller.email}</p>}
              {props.doc.seller.phone && <p className="text-sm">{props.doc.seller.phone}</p>}
            </>
          )}
        </div>
        {props.kind !== 'creditNote' && (
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
              {t('billTo')} / إلى
            </h2>
            <p className="mt-1 font-semibold">{props.doc.customer.name}</p>
            {props.doc.customer.address && <p className="whitespace-pre-wrap text-sm">{props.doc.customer.address}</p>}
            {props.doc.customer.trn && <p className="text-sm">TRN: {props.doc.customer.trn}</p>}
            {props.doc.customer.email && <p className="text-sm">{props.doc.customer.email}</p>}
            {props.doc.customer.phone && <p className="text-sm">{props.doc.customer.phone}</p>}
          </div>
        )}
        <div className="text-sm">
          {props.kind === 'creditNote' ? (
            <>
              <Meta label={`${t('number')} / رقم`} value={props.doc.number} />
              <Meta label={`${t('issueDate')} / تاريخ الإصدار`} value={props.doc.issueDate} />
              {props.invoiceNumber && (
                <Meta label={`Invoice / الفاتورة الأصلية`} value={props.invoiceNumber} />
              )}
            </>
          ) : (
            <>
              <Meta label={`${t('issueDate')} / تاريخ الإصدار`} value={props.doc.issueDate} />
              {props.kind === 'quotation' && (
                <Meta label={`${t('validUntil')} / صالح حتى`} value={props.doc.validUntil} />
              )}
              {props.kind === 'invoice' && (
                <>
                  {props.doc.dueDate && (
                    <Meta label={`${t('dueDate')} / تاريخ الاستحقاق`} value={props.doc.dueDate} />
                  )}
                  {props.doc.supplyDate && (
                    <Meta label={`${t('supplyDate')} / تاريخ التوريد`} value={props.doc.supplyDate} />
                  )}
                </>
              )}
              {props.doc.requestId && <Meta label={`${t('reference')} / مرجع الطلب`} value={props.doc.requestId} />}
            </>
          )}
        </div>
      </section>

      {/* Credit note body */}
      {props.kind === 'creditNote' && (
        <section className="mt-6">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-y-2 border-neutral-800 bg-neutral-100 text-start">
                <th className="p-2 text-start">{t('description')} / الوصف</th>
                <th className="p-2 text-start">{t('net')} / الصافي</th>
                <th className="p-2 text-start">{t('vatRate')} / الضريبة %</th>
                <th className="p-2 text-start">{t('vat')} / الضريبة</th>
                <th className="p-2 text-end">{t('total')} / المجموع</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b">
                <td className="p-2">{props.doc.description}</td>
                <td className="p-2">{money(props.doc.netFils)}</td>
                <td className="p-2">{props.doc.vatRateBp / 100}%</td>
                <td className="p-2">{money(props.doc.vatFils)}</td>
                <td className="p-2 text-end font-semibold">{money(props.doc.totalFils)}</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-3 whitespace-pre-wrap text-sm">
            <strong>{t('notes')} / السبب:</strong> {props.doc.reason}
          </p>
          <Totals
            rows={[
              [`${t('net')} / الصافي`, money(props.doc.netFils)],
              [`${t('vat')} / الضريبة`, money(props.doc.vatFils)],
              [`${t('grandTotal')} / المجموع`, money(props.doc.totalFils), true],
            ]}
          />
        </section>
      )}

      {/* Quotation / invoice lines */}
      {props.kind !== 'creditNote' && (
        <section className="mt-6">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-y-2 border-neutral-800 bg-neutral-100">
                <th className="p-2 text-start">{t('description')} / الوصف</th>
                <th className="p-2 text-start">{t('qty')} / الكمية</th>
                <th className="p-2 text-start">{t('unitPrice')} / سعر الوحدة</th>
                <th className="p-2 text-start">{t('discount')} / الخصم</th>
                <th className="p-2 text-start">{t('vatRate')} / الضريبة %</th>
                <th className="p-2 text-start">{t('net')} / الصافي</th>
                <th className="p-2 text-start">{t('vat')} / الضريبة</th>
                <th className="p-2 text-end">{t('total')} / المجموع</th>
              </tr>
            </thead>
            <tbody>
              {props.doc.lines.map((line, i) => (
                <tr key={i} className="border-b align-top">
                  <td className="p-2">{line.description}</td>
                  <td className="p-2">{quantity(line.quantityMilli)}</td>
                  <td className="p-2">{money(line.unitPriceFils)}</td>
                  <td className="p-2">{line.discountFils ? money(line.discountFils) : '—'}</td>
                  <td className="p-2">{line.vatRateBp / 100}%</td>
                  <td className="p-2">{money(line.netFils)}</td>
                  <td className="p-2">{money(line.vatFils)}</td>
                  <td className="p-2 text-end font-semibold">{money(line.totalFils)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <Totals
            rows={[
              [`${t('subtotal')} / المجموع الفرعي`, money(props.doc.totals.subtotalFils)],
              ...(props.doc.totals.discountFils > 0
                ? [[`${t('discount')} / الخصم`, `−${money(props.doc.totals.discountFils)}`] as [string, string]]
                : []),
              [`${t('vat')} / الضريبة`, money(props.doc.totals.vatFils)],
              [`${t('grandTotal')} / المبلغ الإجمالي (AED / درهم)`, money(props.doc.totals.totalFils), true],
              ...(props.kind === 'invoice' && props.doc.paidFils !== undefined
                ? ([[`${t('amountPaid')} / المدفوع`, money(props.doc.paidFils ?? 0)]] as Array<[string, string, boolean?]>)
                : []),
              ...(props.kind === 'invoice' && (props.doc.creditedFils ?? 0) > 0
                ? ([[`${t('credited')} / الدائن`, money(props.doc.creditedFils ?? 0)]] as Array<[string, string, boolean?]>)
                : []),
              ...(props.kind === 'invoice' && props.doc.balanceFils !== undefined
                ? ([[`${t('balanceDue')} / الرصيد المستحق`, money(props.doc.balanceFils ?? 0), true]] as Array<[string, string, boolean?]>)
                : []),
            ]}
          />
        </section>
      )}

      {props.kind !== 'creditNote' && props.doc.notes && (
        <section className="mt-6 text-sm">
          <h3 className="font-bold">{t('notes')} / ملاحظات</h3>
          <p className="mt-1 whitespace-pre-wrap">{props.doc.notes}</p>
        </section>
      )}
      {props.kind !== 'creditNote' && props.doc.terms && (
        <section className="mt-4 text-sm">
          <h3 className="font-bold">{t('terms')} / الشروط</h3>
          <p className="mt-1 whitespace-pre-wrap">{props.doc.terms}</p>
        </section>
      )}

      {props.kind === 'invoice' && bankLines.length > 0 && (
        <section className="mt-6 border-t pt-3 text-sm">
          <h3 className="font-bold">{t('bankDetails')} / تفاصيل البنك</h3>
          {bankLines.map((line, i) => (
            <p key={i} dir="ltr" className="text-start">{line}</p>
          ))}
        </section>
      )}

      <footer className="mt-8 border-t pt-3 text-xs text-neutral-600">
        {(locale === 'ar' ? v.footer_ar || v.footer_en : v.footer_en || v.footer_ar) && (
          <p className="whitespace-pre-wrap">
            {locale === 'ar' ? v.footer_ar || v.footer_en : v.footer_en || v.footer_ar}
          </p>
        )}
        <p className="mt-2">
          {v.legal_name_en} · {v.address_en} · {v.email} · {v.phone}
          {v.trn ? ` · TRN ${v.trn}` : ''}
        </p>
        <p dir="rtl" lang="ar" className="text-start">
          {v.legal_name_ar} · {v.address_ar}
        </p>
        <p className="mt-1 text-neutral-500">Currency: AED (UAE Dirham) · العملة: درهم إماراتي</p>
      </footer>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <p className="py-0.5">
      <span className="text-neutral-500">{label}:</span>{' '}
      <span className="font-medium">{value}</span>
    </p>
  );
}

function Totals({ rows }: { rows: Array<[string, string, boolean?] | [string, string]> }) {
  return (
    <dl className="ms-auto mt-4 w-full max-w-sm space-y-1 text-sm">
      {rows.map(([label, value, strong], i) => (
        <div key={i} className={strong ? 'flex justify-between border-t-2 border-neutral-800 pt-1 text-base font-bold' : 'flex justify-between'}>
          <dt className={strong ? '' : 'text-neutral-600'}>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
