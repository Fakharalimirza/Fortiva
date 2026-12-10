// Service catalog service (Phase 10b): categories + reusable billing lines,
// managed in Settings → Billing and consumed by the quotation/invoice
// builders. Every mutation is audited.

import { randomUUID } from 'crypto';
import { getCatalogRepository, type CatalogCategoryView, type CatalogItem, type ServiceCategory } from './catalog-repository';
import { getInternalRepository } from './repository';

const repo = getCatalogRepository();
const now = () => new Date().toISOString();
const clean = (v: string, max = 500) => v.trim().slice(0, max);

export async function listCatalog(): Promise<CatalogCategoryView[]> {
  const [categories, items] = await Promise.all([repo.listCategories(), repo.listItems()]);
  return categories
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt))
    .map((category) => ({
      ...category,
      items: items.filter((i) => i.categoryId === category.id),
    }));
}

async function audit(actor: string, detail: string) {
  await getInternalRepository().insertAudit({
    entityType: 'service_catalog',
    entityId: 'catalog',
    action: 'service_catalog_updated',
    actor,
    detail,
  });
}

export type CatalogResult<T> = { ok: true; value: T } | { ok: false; reason: 'validation' | 'not_found' };

export async function saveCategory(input: {
  id?: string;
  nameEn: string;
  nameAr?: string;
  sortOrder?: number;
  actor: string;
}): Promise<CatalogResult<ServiceCategory>> {
  const nameEn = clean(input.nameEn, 255);
  if (!nameEn) return { ok: false, reason: 'validation' };
  const existing = input.id ? (await repo.listCategories()).find((c) => c.id === input.id) : undefined;
  const row: ServiceCategory = {
    id: input.id ?? randomUUID(),
    nameEn,
    nameAr: clean(input.nameAr ?? '', 255) || undefined,
    sortOrder: Number.isSafeInteger(input.sortOrder) ? (input.sortOrder as number) : existing?.sortOrder ?? 0,
    createdAt: existing?.createdAt ?? now(),
    updatedAt: now(),
  };
  await repo.putCategory(row);
  await audit(input.actor, `category ${row.nameEn}`);
  return { ok: true, value: row };
}

export async function deleteCategory(input: { id: string; actor: string }): Promise<CatalogResult<boolean>> {
  const existing = (await repo.listCategories()).find((c) => c.id === input.id);
  if (!existing) return { ok: false, reason: 'not_found' };
  await repo.removeCategory(input.id);
  await audit(input.actor, `category deleted ${existing.nameEn}`);
  return { ok: true, value: true };
}

export async function saveCatalogItem(input: {
  id?: string;
  categoryId: string;
  descriptionEn: string;
  descriptionAr?: string;
  defaultPriceFils: number;
  vatRateBp: number;
  actor: string;
}): Promise<CatalogResult<CatalogItem>> {
  const descriptionEn = clean(input.descriptionEn);
  if (!descriptionEn) return { ok: false, reason: 'validation' };
  if (!Number.isSafeInteger(input.defaultPriceFils) || input.defaultPriceFils < 0)
    return { ok: false, reason: 'validation' };
  if (![0, 500].includes(input.vatRateBp)) return { ok: false, reason: 'validation' };
  const categories = await repo.listCategories();
  if (!categories.some((c) => c.id === input.categoryId)) return { ok: false, reason: 'validation' };
  const existing = input.id ? (await repo.listItems()).find((i) => i.id === input.id) : undefined;
  const row: CatalogItem = {
    id: input.id ?? randomUUID(),
    categoryId: input.categoryId,
    descriptionEn,
    descriptionAr: clean(input.descriptionAr ?? '') || undefined,
    defaultPriceFils: input.defaultPriceFils,
    vatRateBp: input.vatRateBp,
    createdBy: existing?.createdBy ?? input.actor,
    createdAt: existing?.createdAt ?? now(),
    updatedAt: now(),
  };
  await repo.putItem(row);
  await audit(input.actor, `item ${row.descriptionEn}`);
  return { ok: true, value: row };
}

export async function deleteCatalogItem(input: { id: string; actor: string }): Promise<CatalogResult<boolean>> {
  const existing = (await repo.listItems()).find((i) => i.id === input.id);
  if (!existing) return { ok: false, reason: 'not_found' };
  await repo.removeItem(input.id);
  await audit(input.actor, `item deleted ${existing.descriptionEn}`);
  return { ok: true, value: true };
}
