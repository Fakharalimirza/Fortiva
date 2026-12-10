// Server-side settings facade. Public pages read the merged values through
// React's per-request cache; admin saves write the key/value rows and audit.

import { cache } from 'react';
import { createHash } from 'crypto';
import {
  buildSiteSettings,
  DEFAULT_SETTINGS,
  SECTION_KEYS,
  SETTING_KEYS,
  SITE_ASSET_KINDS,
  type SettingKey,
  type SettingsSection,
  type SettingsValues,
  type SiteAsset,
  type SiteAssetKind,
  type SiteAssetView,
  type SiteSettings,
} from '../settings';
import { getDocumentStorage } from './document-storage';
import { getInternalRepository } from './repository';
import { getSettingsRepository } from './settings-repository';

const repository = getSettingsRepository();

/** Database values merged over defaults; failures fall back to defaults so the site still renders. */
export const getSettingsValues = cache(async (): Promise<SettingsValues> => {
  let stored: Record<string, string> = {};
  try {
    stored = await repository.getAll();
  } catch (error) {
    console.error('[settings] falling back to defaults', error);
  }
  const merged = { ...DEFAULT_SETTINGS };
  for (const key of SETTING_KEYS) {
    if (typeof stored[key] === 'string' && stored[key].trim() !== '') {
      merged[key] = stored[key];
    }
  }
  return merged;
});

function assetUrl(kind: SiteAssetKind, updatedAt: string): string {
  const version = Date.parse(updatedAt) || Date.now();
  return `/api/site-assets/${kind}?v=${version}`;
}

export function toAssetView(asset: SiteAsset): SiteAssetView {
  return {
    url: assetUrl(asset.kind, asset.updatedAt),
    updatedAt: asset.updatedAt,
    originalName: asset.originalName,
  };
}

export const getSiteAssetViews = cache(
  async (): Promise<Partial<Record<SiteAssetKind, SiteAssetView>>> => {
    try {
      const assets = await repository.getAssets();
      const out: Partial<Record<SiteAssetKind, SiteAssetView>> = {};
      for (const asset of assets) out[asset.kind] = toAssetView(asset);
      return out;
    } catch (error) {
      console.error('[settings] could not read site assets', error);
      return {};
    }
  },
);

export async function getSiteSettings(locale: string): Promise<SiteSettings> {
  const [values, assets] = await Promise.all([getSettingsValues(), getSiteAssetViews()]);
  return buildSiteSettings(values, assets, locale);
}

export async function getSiteAsset(kind: SiteAssetKind): Promise<SiteAsset | null> {
  try {
    return await repository.getAsset(kind);
  } catch (error) {
    console.error('[settings] could not read asset', kind, error);
    return null;
  }
}

export type SettingsUpdateResult = { ok: true } | { ok: false; reason: 'validation' | 'failed' };

export async function updateSettingsSection(input: {
  section: SettingsSection;
  values: Record<string, string>;
  actor: string;
}): Promise<SettingsUpdateResult> {
  const allowed = new Set<SettingKey>(SECTION_KEYS[input.section] ?? []);
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(input.values)) {
    if (!allowed.has(key as SettingKey)) continue;
    clean[key] = String(value ?? '').trim().slice(0, 4000);
  }
  if (Object.keys(clean).length === 0) return { ok: false, reason: 'validation' };

  try {
    await repository.setSection(input.section, clean, input.actor);
    await getInternalRepository().insertAudit({
      entityType: 'settings',
      entityId: input.section,
      action: 'settings_updated',
      actor: input.actor,
      detail: Object.keys(clean).join(', '),
    });
    return { ok: true };
  } catch (error) {
    console.error('[settings] save failed', input.section, error);
    return { ok: false, reason: 'failed' };
  }
}

const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

const startsWith = (bytes: Uint8Array, signature: number[]): boolean =>
  signature.every((byte, index) => bytes[index] === byte);

function imageMime(bytes: Uint8Array, extension: string): string | null {
  if (extension === 'png' && startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return IMAGE_TYPES.png;
  }
  if ((extension === 'jpg' || extension === 'jpeg') && startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return IMAGE_TYPES.jpeg;
  }
  if (
    extension === 'webp' &&
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  ) {
    return IMAGE_TYPES.webp;
  }
  return null;
}

export type SaveAssetResult =
  | { ok: true; asset: SiteAsset }
  | { ok: false; reason: 'no_file' | 'too_large' | 'type_not_allowed' | 'failed' };

const MAX_ASSET_BYTES = 2 * 1024 * 1024;

export async function saveSiteAsset(input: {
  kind: SiteAssetKind;
  name: string;
  bytes: Uint8Array;
  actor: string;
}): Promise<SaveAssetResult> {
  if (!SITE_ASSET_KINDS.includes(input.kind)) return { ok: false, reason: 'failed' };
  const name = input.name.split(/[\\/]/).pop()?.trim() ?? '';
  if (!name || input.bytes.length === 0) return { ok: false, reason: 'no_file' };
  if (input.bytes.length > MAX_ASSET_BYTES) return { ok: false, reason: 'too_large' };

  const extension = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '';
  const mimeType = imageMime(input.bytes, extension);
  if (!mimeType) return { ok: false, reason: 'type_not_allowed' };

  const storage = getDocumentStorage();
  let storedName = '';
  try {
    const stored = await storage.put(input.bytes);
    storedName = stored.storedName;
    const asset: SiteAsset = {
      kind: input.kind,
      originalName: name.slice(0, 200),
      mimeType,
      sizeBytes: input.bytes.length,
      storedName,
      sha256: createHash('sha256').update(input.bytes).digest('hex'),
      updatedBy: input.actor,
      updatedAt: new Date().toISOString(),
    };
    await repository.putAsset(asset);
    await getInternalRepository().insertAudit({
      entityType: 'settings',
      entityId: 'branding',
      action: 'site_asset_updated',
      actor: input.actor,
      detail: `${input.kind}: ${name}`,
    });
    // Remove the previous file only after the row points at the new one.
    return { ok: true, asset };
  } catch (error) {
    console.error('[settings] asset save failed', input.kind, error);
    if (storedName) await storage.remove(storedName);
    return { ok: false, reason: 'failed' };
  }
}

export async function openSiteAsset(
  kind: SiteAssetKind,
): Promise<{ asset: SiteAsset; stream: ReadableStream; size: number } | null> {
  const asset = await getSiteAsset(kind);
  if (!asset) return null;
  const opened = await getDocumentStorage().open(asset.storedName);
  if (!opened) return null;
  return { asset, ...opened };
}
