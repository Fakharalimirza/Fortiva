'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { filsToDirhams } from '@/lib/internal/billing/rules';
import type { CatalogCategoryView, CatalogItem } from '@/lib/internal/catalog-repository';
import {
  deleteCatalogItemAction,
  deleteCategoryAction,
  saveCatalogItemAction,
  saveCategoryAction,
  type CatalogActionState,
} from '@/app/[locale]/admin/(panel)/settings/actions';
import { formatAed } from './admin-utils';

const IDLE: CatalogActionState = { status: 'idle' };

function useCatalogAction(action: (prev: CatalogActionState, fd: FormData) => Promise<CatalogActionState>) {
  const [state, formAction, pending] = useActionState(action, IDLE);
  const router = useRouter();
  const handledRef = useRef<CatalogActionState | null>(null);
  useEffect(() => {
    if (state.status === 'success' && handledRef.current !== state) {
      handledRef.current = state;
      router.refresh();
    }
  }, [state, router]);
  return { state, formAction, pending };
}

function CategoryCreateForm() {
  const t = useTranslations('Admin.settings');
  const { formAction, pending } = useCatalogAction(saveCategoryAction);
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 rounded-lg border bg-card p-3">
      <div className="min-w-[160px] flex-1 space-y-1">
        <Label htmlFor="new-cat-en">{t('catalog.categoryEn')}</Label>
        <Input id="new-cat-en" name="nameEn" required />
      </div>
      <div className="min-w-[160px] flex-1 space-y-1">
        <Label htmlFor="new-cat-ar">{t('catalog.categoryAr')}</Label>
        <Input id="new-cat-ar" name="nameAr" dir="rtl" />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
        {t('catalog.addCategory')}
      </Button>
    </form>
  );
}

function CategoryEditForm({ category }: { category: CatalogCategoryView }) {
  const t = useTranslations('Admin.settings');
  const { formAction, pending } = useCatalogAction(saveCategoryAction);
  const [nameEn, setNameEn] = useState(category.nameEn);
  const [nameAr, setNameAr] = useState(category.nameAr ?? '');
  return (
    <form action={formAction} className="flex flex-1 flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={category.id} />
      <div className="min-w-[140px] flex-1 space-y-1">
        <Label htmlFor={`cat-en-${category.id}`}>{t('catalog.categoryEn')}</Label>
        <Input id={`cat-en-${category.id}`} name="nameEn" required value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
      </div>
      <div className="min-w-[140px] flex-1 space-y-1">
        <Label htmlFor={`cat-ar-${category.id}`}>{t('catalog.categoryAr')}</Label>
        <Input id={`cat-ar-${category.id}`} name="nameAr" dir="rtl" value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
      </div>
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
        {t('catalog.save')}
      </Button>
    </form>
  );
}

function ItemFields({
  item,
  prefix,
}: {
  item?: CatalogItem;
  prefix: string;
}) {
  const t = useTranslations('Admin.settings');
  const [descEn, setDescEn] = useState(item?.descriptionEn ?? '');
  const [descAr, setDescAr] = useState(item?.descriptionAr ?? '');
  const [price, setPrice] = useState(item ? filsToDirhams(item.defaultPriceFils) : '');
  const [vat, setVat] = useState(item?.vatRateBp === 0 ? 0 : 500);
  return (
    <>
      <div className="min-w-[160px] flex-1 space-y-1">
        <Label htmlFor={`${prefix}-en`}>{t('catalog.descriptionEn')}</Label>
        <Input id={`${prefix}-en`} name="descriptionEn" required value={descEn} onChange={(e) => setDescEn(e.target.value)} />
      </div>
      <div className="min-w-[160px] flex-1 space-y-1">
        <Label htmlFor={`${prefix}-ar`}>{t('catalog.descriptionAr')}</Label>
        <Input id={`${prefix}-ar`} name="descriptionAr" dir="rtl" value={descAr} onChange={(e) => setDescAr(e.target.value)} />
      </div>
      <div className="w-32 space-y-1">
        <Label htmlFor={`${prefix}-price`}>{t('catalog.price')}</Label>
        <Input id={`${prefix}-price`} name="price" inputMode="decimal" required value={price} onChange={(e) => setPrice(e.target.value)} />
      </div>
      <div className="w-24 space-y-1">
        <Label htmlFor={`${prefix}-vat`}>{t('catalog.vat')}</Label>
        <select
          id={`${prefix}-vat`}
          name="vatRateBp"
          value={vat}
          onChange={(e) => setVat(Number(e.target.value))}
          className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm"
        >
          <option value={500}>5%</option>
          <option value={0}>0%</option>
        </select>
      </div>
    </>
  );
}

function ItemCreateForm({ categoryId }: { categoryId: string }) {
  const t = useTranslations('Admin.settings');
  const { formAction, pending } = useCatalogAction(saveCatalogItemAction);
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2 border-t pt-3">
      <input type="hidden" name="categoryId" value={categoryId} />
      <ItemFields prefix={`new-${categoryId}`} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Plus className="h-3.5 w-3.5" aria-hidden />}
        {t('catalog.addItem')}
      </Button>
    </form>
  );
}

function ItemEditForm({ item }: { item: CatalogItem }) {
  const t = useTranslations('Admin.settings');
  const { formAction, pending } = useCatalogAction(saveCatalogItemAction);
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={item.id} />
      <input type="hidden" name="categoryId" value={item.categoryId} />
      <ItemFields item={item} prefix={`item-${item.id}`} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
        {t('catalog.save')}
      </Button>
    </form>
  );
}

function DeleteCategoryButton({ id }: { id: string }) {
  const t = useTranslations('Admin.settings');
  const { formAction, pending } = useCatalogAction(deleteCategoryAction);
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(t('catalog.confirmDeleteCategory'))) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="icon" disabled={pending} aria-label={t('catalog.delete')}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />}
      </Button>
    </form>
  );
}

function DeleteItemButton({ id }: { id: string }) {
  const t = useTranslations('Admin.settings');
  const { formAction, pending } = useCatalogAction(deleteCatalogItemAction);
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="icon" disabled={pending} aria-label={t('catalog.delete')}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />}
      </Button>
    </form>
  );
}

export function AdminServiceCatalogManager({ catalog }: { catalog: CatalogCategoryView[] }) {
  const t = useTranslations('Admin.settings');
  return (
    <section className="space-y-4 border-t pt-6">
      <div>
        <h2 className="font-headline text-lg font-semibold">{t('catalog.title')}</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t('catalog.subtitle')}</p>
      </div>
      <CategoryCreateForm />
      {catalog.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('catalog.noCategories')}</p>
      ) : (
        catalog.map((category) => (
          <div key={category.id} className="space-y-3 rounded-lg border bg-card p-4">
            <div className="flex items-start gap-2">
              <CategoryEditForm category={category} />
              <DeleteCategoryButton id={category.id} />
            </div>
            {category.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('catalog.noItems')}</p>
            ) : (
              <ul className="space-y-3">
                {category.items.map((item) => (
                  <li key={item.id} className="flex items-start gap-2 rounded-md border p-3">
                    <div className="min-w-0 flex-1 space-y-2">
                      <p className="text-sm font-medium">
                        {item.descriptionEn}
                        {item.descriptionAr && <span className="text-muted-foreground"> · {item.descriptionAr}</span>}
                        <span className="ms-2 text-muted-foreground">
                          {formatAed(item.defaultPriceFils)} · VAT {item.vatRateBp / 100}%
                        </span>
                      </p>
                      <ItemEditForm item={item} />
                    </div>
                    <DeleteItemButton id={item.id} />
                  </li>
                ))}
              </ul>
            )}
            <ItemCreateForm categoryId={category.id} />
          </div>
        ))
      )}
    </section>
  );
}
