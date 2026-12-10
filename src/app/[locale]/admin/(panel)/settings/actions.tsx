'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin, requirePermissionForAction } from '@/lib/internal/auth';
import type { Permission } from '@/lib/internal/users';
import {
  saveSiteAsset,
  updateSettingsSection,
} from '@/lib/internal/settings-service';
import {
  SETTINGS_SECTIONS,
  SITE_ASSET_KINDS,
  type SettingKey,
  type SettingsSection,
  type SiteAssetKind,
} from '@/lib/settings';

export type SettingsActionState =
  | { status: 'idle' }
  | { status: 'success'; section: string }
  | { status: 'error'; reason: 'validation' | 'failed' | 'forbidden' | 'no_file' | 'too_large' | 'type_not_allowed' };

const sectionSchema = z.object({
  section: z.enum(SETTINGS_SECTIONS),
});

const valueSchema = z.string().max(4000);

function revalidatePublicSite() {
  revalidatePath('/', 'layout');
  revalidatePath('/en', 'layout');
  revalidatePath('/ar', 'layout');
}

export async function saveSettingsSectionAction(
  _prev: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const sectionRaw = String(formData.get('section') ?? '');
  const parsedSection = sectionSchema.safeParse({ section: sectionRaw });
  if (!parsedSection.success) return { status: 'error', reason: 'validation' };
  const section = parsedSection.data.section as SettingsSection;

  // Per-section permission (Phase 14): mail settings are super-admin only
  // (settings.mail exists solely in the super_admin role set).
  const permissionBySection: Record<SettingsSection, Permission> = {
    company: 'settings.general',
    contact: 'settings.general',
    social: 'settings.general',
    billing: 'settings.billing',
    notifications: 'settings.notifications',
    mail: 'settings.mail',
  };
  const session = await requirePermissionForAction(permissionBySection[section]);
  if (!session) return { status: 'error', reason: 'forbidden' };

  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (key === 'section' || !valueSchema.safeParse(String(value)).success) continue;
    values[key as SettingKey] = String(value);
  }

  const result = await updateSettingsSection({ section, values, actor: session.email });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidatePublicSite();
  revalidatePath('/en/admin/settings', 'page');
  revalidatePath('/ar/admin/settings', 'page');
  return { status: 'success', section };
}

export type AssetActionState =
  | { status: 'idle' }
  | { status: 'success'; kind: string }
  | { status: 'error'; reason: 'no_file' | 'too_large' | 'type_not_allowed' | 'failed' | 'validation' | 'forbidden' };

export async function uploadSiteAssetAction(
  _prev: AssetActionState,
  formData: FormData,
): Promise<AssetActionState> {
  const session = await requirePermissionForAction('settings.general');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const kindRaw = String(formData.get('kind') ?? '') as SiteAssetKind;
  if (!SITE_ASSET_KINDS.includes(kindRaw)) return { status: 'error', reason: 'validation' };

  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) return { status: 'error', reason: 'no_file' };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const result = await saveSiteAsset({
    kind: kindRaw,
    name: file.name,
    bytes,
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidatePublicSite();
  revalidatePath('/en/admin/settings', 'page');
  revalidatePath('/ar/admin/settings', 'page');
  return { status: 'success', kind: kindRaw };
}

// ---------------------------------------------------------------------------
// Service catalog (Settings → Billing) actions
// ---------------------------------------------------------------------------

import {
  deleteCatalogItem,
  deleteCategory,
  saveCatalogItem,
  saveCategory,
} from '@/lib/internal/catalog-service';
import { dirhamsToFils } from '@/lib/internal/billing/rules';

export type CatalogActionState =
  | { status: 'idle' }
  | { status: 'success' }
  | { status: 'error'; reason: 'validation' | 'not_found' | 'forbidden' };

function revalidateCatalog() {
  revalidatePath('/en/admin/settings', 'page');
  revalidatePath('/ar/admin/settings', 'page');
  revalidatePath('/en/admin/billing', 'layout');
  revalidatePath('/ar/admin/billing', 'layout');
}

const cStr = (formData: FormData, key: string) => String(formData.get(key) ?? '').trim();

export async function saveCategoryAction(
  _prev: CatalogActionState,
  formData: FormData,
): Promise<CatalogActionState> {
  const session = await requirePermissionForAction('settings.billing');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await saveCategory({
    id: cStr(formData, 'id') || undefined,
    nameEn: cStr(formData, 'nameEn'),
    nameAr: cStr(formData, 'nameAr'),
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateCatalog();
  return { status: 'success' };
}

export async function deleteCategoryAction(
  _prev: CatalogActionState,
  formData: FormData,
): Promise<CatalogActionState> {
  const session = await requirePermissionForAction('settings.billing');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await deleteCategory({ id: cStr(formData, 'id'), actor: session.email });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateCatalog();
  return { status: 'success' };
}

export async function saveCatalogItemAction(
  _prev: CatalogActionState,
  formData: FormData,
): Promise<CatalogActionState> {
  const session = await requirePermissionForAction('settings.billing');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const priceFils = dirhamsToFils(cStr(formData, 'price'));
  const vatRateBp = Number(cStr(formData, 'vatRateBp'));
  if (priceFils === null) return { status: 'error', reason: 'validation' };
  const result = await saveCatalogItem({
    id: cStr(formData, 'id') || undefined,
    categoryId: cStr(formData, 'categoryId'),
    descriptionEn: cStr(formData, 'descriptionEn'),
    descriptionAr: cStr(formData, 'descriptionAr'),
    defaultPriceFils: priceFils,
    vatRateBp,
    actor: session.email,
  });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateCatalog();
  return { status: 'success' };
}

export async function deleteCatalogItemAction(
  _prev: CatalogActionState,
  formData: FormData,
): Promise<CatalogActionState> {
  const session = await requirePermissionForAction('settings.billing');
  if (!session) return { status: 'error', reason: 'forbidden' };
  const result = await deleteCatalogItem({ id: cStr(formData, 'id'), actor: session.email });
  if (!result.ok) return { status: 'error', reason: result.reason };
  revalidateCatalog();
  return { status: 'success' };
}

// ---------------------------------------------------------------------------
// Test email (Settings → Email diagnostics)
// ---------------------------------------------------------------------------

export type TestEmailActionState =
  | { status: 'idle' }
  | { status: 'success' }
  | { status: 'error'; message: string };

export async function sendTestEmailAction(
  _prev: TestEmailActionState,
  formData: FormData,
): Promise<TestEmailActionState> {
  const session = await requirePermissionForAction('settings.mail');
  if (!session) return { status: 'error', message: 'Forbidden: SMTP settings are super-admin only.' };
  const to = cStr(formData, 'to');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return { status: 'error', message: 'Enter a valid email address.' };
  }
  try {
    const { resolveTransporter, resolveFromAddress, resolveMailConfig } =
      await import('@/lib/mailer');
    const config = await resolveMailConfig();
    const info = await (await resolveTransporter()).sendMail({
      from: await resolveFromAddress(),
      to,
      subject: 'Fortiva test email — SMTP settings work',
      text: `This test email was sent from Fortiva admin settings.\nSMTP server: ${config.host}:${config.port}\nIf you received this, outgoing mail is working.`,
    });
    console.log('[settings] test email accepted:', info.response);
    return { status: 'success' };
  } catch (error) {
    const e = error as { response?: string; message?: string; code?: string };
    console.error('[settings] test email failed', error);
    return {
      status: 'error',
      message: (e.response || e.message || e.code || 'Unknown SMTP error').slice(0, 220),
    };
  }
}
