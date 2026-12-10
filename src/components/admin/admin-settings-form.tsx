'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { CheckCircle2, Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
  SECTION_KEYS,
  SETTINGS_SECTIONS,
  type SettingKey,
  type SettingsSection,
  type SettingsValues,
  type SiteAssetKind,
  type SiteAssetView,
} from '@/lib/settings';
import {
  saveSettingsSectionAction,
  sendTestEmailAction,
  uploadSiteAssetAction,
  type AssetActionState,
  type SettingsActionState,
} from '@/app/[locale]/admin/(panel)/settings/actions';
import type { CatalogCategoryView } from '@/lib/internal/catalog-repository';
import { AdminServiceCatalogManager } from './admin-service-catalog-manager';
import { hasPermission, type Permission, type UserRole } from '@/lib/internal/users';

const SECTION_PERMISSION: Record<SettingsSection, Permission> = {
  company: 'settings.general',
  contact: 'settings.general',
  social: 'settings.general',
  billing: 'settings.billing',
  notifications: 'settings.notifications',
  mail: 'settings.mail',
};

const IDLE: SettingsActionState = { status: 'idle' };
const IDLE_ASSET: AssetActionState = { status: 'idle' };

const TEXTAREA_KEYS = new Set<string>(['address_en', 'address_ar', 'maps_embed', 'footer_en', 'footer_ar']);

function SectionForm({
  section,
  values,
}: {
  section: SettingsSection;
  values: SettingsValues;
}) {
  const t = useTranslations('Admin.settings');
  const router = useRouter();
  const [state, action, pending] = useActionState(saveSettingsSectionAction, IDLE);
  const [fields, setFields] = useState<Record<string, string>>(() =>
    Object.fromEntries(SECTION_KEYS[section].map((key) => [key, values[key] ?? ''])),
  );

  const handledRef = useRef<SettingsActionState | null>(null);
  useEffect(() => {
    if (state.status === 'success' && handledRef.current !== state) {
      handledRef.current = state;
      router.refresh();
    }
  }, [state, router]);

  // Humanized fallback so a missing translation can never leak a raw key.
  const fieldLabel = (key: SettingKey) =>
    t.has(`fields.${key}`) ? t(`fields.${key}`) : key.replace(/_/g, ' ');

  const renderField = (key: SettingKey) => (
    <div key={key} className={cn('space-y-1.5', TEXTAREA_KEYS.has(key) && 'sm:col-span-2')}>
      <Label htmlFor={`${section}-${key}`}>{fieldLabel(key)}</Label>
      {TEXTAREA_KEYS.has(key) ? (
        <Textarea
          id={`${section}-${key}`}
          name={key}
          rows={2}
          dir={key.endsWith('_ar') ? 'rtl' : undefined}
          value={fields[key] ?? ''}
          onChange={(e) => setFields((f) => ({ ...f, [key]: e.target.value }))}
        />
      ) : key.endsWith('_secure') ? (
        <select
          id={`${section}-${key}`}
          name={key}
          value={fields[key] ?? 'true'}
          onChange={(e) => setFields((f) => ({ ...f, [key]: e.target.value }))}
          className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="true">SSL/TLS (465)</option>
          <option value="false">STARTTLS / plain (587)</option>
        </select>
      ) : (
        <Input
          id={`${section}-${key}`}
          name={key}
          type={key.endsWith('_pass') ? 'password' : undefined}
          autoComplete={key.endsWith('_pass') ? 'new-password' : undefined}
          dir={key.endsWith('_ar') ? 'rtl' : undefined}
          value={fields[key] ?? ''}
          onChange={(e) => setFields((f) => ({ ...f, [key]: e.target.value }))}
        />
      )}
    </div>
  );

  const smtpKeys = SECTION_KEYS[section].filter((k) => k.startsWith('smtp_') || k === 'email_from');
  const pop3Keys = SECTION_KEYS[section].filter((k) => k.startsWith('pop3_'));
  const isMail = section === 'mail';

  return (
    <>
    <form action={action} className="space-y-4">
      <input type="hidden" name="section" value={section} />
      {isMail ? (
        <>
          <fieldset className="space-y-3 rounded-lg border bg-card p-4">
            <legend className="px-1 font-headline font-semibold">{t('mail.smtpTitle')}</legend>
            <p className="-mt-1 text-sm text-muted-foreground">{t('mail.smtpHint')}</p>
            <div className="grid gap-4 sm:grid-cols-2">{smtpKeys.map(renderField)}</div>
          </fieldset>
          <fieldset className="space-y-3 rounded-lg border bg-card p-4">
            <legend className="px-1 font-headline font-semibold">{t('mail.pop3Title')}</legend>
            <p className="-mt-1 text-sm text-muted-foreground">{t('mail.pop3Hint')}</p>
            <div className="grid gap-4 sm:grid-cols-2">{pop3Keys.map(renderField)}</div>
          </fieldset>
        </>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">{SECTION_KEYS[section].map(renderField)}</div>
      )}
      {state.status === 'success' && (
        <p className="flex items-center gap-2 text-sm text-emerald-600">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> {t('saved')}
        </p>
      )}
      {state.status === 'error' && (
        <p className="text-sm text-destructive">{t('failed')}</p>
      )}
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="h-4 w-4 animate-spin rtl:-scale-x-100" aria-hidden />}
        {pending ? t('saving') : t('save')}
      </Button>
    </form>
    {isMail && <div className="mt-4"><TestEmailForm /></div>}
    </>
  );
}

const IDLE_TEST = { status: 'idle' } as const;

function TestEmailForm() {
  const t = useTranslations('Admin.settings');
  const [state, action, pending] = useActionState(sendTestEmailAction, IDLE_TEST);
  return (
    <div className="space-y-2 rounded-lg border p-4">
      <p className="font-headline font-semibold">{t('mail.testTitle')}</p>
      <p className="text-sm text-muted-foreground">{t('mail.testHint')}</p>
      <form action={action} className="flex flex-wrap items-end gap-2">
        <div className="min-w-[220px] flex-1 space-y-1.5">
          <Label htmlFor="test-to">{t('mail.testTo')}</Label>
          <Input id="test-to" name="to" type="email" dir="ltr" placeholder="you@example.com" required />
        </div>
        <Button type="submit" variant="outline" disabled={pending}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {t('mail.testSend')}
        </Button>
      </form>
      {state.status === 'success' && (
        <p className="text-sm text-emerald-600">{t('mail.testSent')}</p>
      )}
      {state.status === 'error' && (
        <p className="text-sm text-destructive">
          {t('mail.testFailed')}
          {'message' in state && state.message ? `: ${state.message}` : ''}
        </p>
      )}
    </div>
  );
}

function AssetUpload({
  kind,
  asset,
}: {
  kind: SiteAssetKind;
  asset?: SiteAssetView;
}) {
  const t = useTranslations('Admin.settings');
  const router = useRouter();
  const [state, action, pending] = useActionState(uploadSiteAssetAction, IDLE_ASSET);

  const handledAssetRef = useRef<AssetActionState | null>(null);
  useEffect(() => {
    if (state.status === 'success' && handledAssetRef.current !== state) {
      handledAssetRef.current = state;
      router.refresh();
    }
  }, [state, router]);

  const labelKey = kind === 'logo' ? 'logo' : kind === 'icon' ? 'icon' : 'letterhead';

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{t(`branding.${labelKey}`)}</p>
        <p className="truncate text-sm text-muted-foreground">
          {asset ? `${t('branding.current')}: ${asset.originalName}` : t('branding.none')}
        </p>
        <p className="text-xs text-muted-foreground">{t('branding.hint')}</p>
      </div>
      {asset && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={asset.url} alt="" className="h-12 w-auto max-w-[160px] rounded object-contain" />
      )}
      <form action={action} className="flex items-center gap-2">
        <input type="hidden" name="kind" value={kind} />
        <Input type="file" name="file" accept="image/png,image/jpeg,image/webp" className="max-w-[240px]" required />
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Upload className="h-4 w-4" aria-hidden />
          )}
          {t('branding.upload')}
        </Button>
      </form>
      {state.status === 'success' && (
        <p className="flex items-center gap-1 text-sm text-emerald-600">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> {t('branding.uploaded')}
        </p>
      )}
      {state.status === 'error' && <p className="text-sm text-destructive">{t('branding.uploadFailed')}</p>}
    </div>
  );
}

export function AdminSettingsForm({
  values,
  assets,
  catalog = [],
  role,
  canManageBranding = false,
}: {
  values: SettingsValues;
  assets: Partial<Record<SiteAssetKind, SiteAssetView>>;
  catalog?: CatalogCategoryView[];
  role: UserRole;
  canManageBranding?: boolean;
}) {
  const t = useTranslations('Admin.settings');
  const visibleSections = SETTINGS_SECTIONS.filter((s) => hasPermission(role, SECTION_PERMISSION[s]));
  const [section, setSection] = useState<SettingsSection | 'branding'>(visibleSections[0] ?? 'company');
  // Remount section forms when the server values change (after save/refresh).
  const remountKey = JSON.stringify(values) + JSON.stringify(assets) + JSON.stringify(catalog);

  const tabs: Array<{ key: SettingsSection | 'branding'; label: string }> = [
    ...visibleSections.map((key) => ({ key, label: t(`sections.${key}`) })),
    ...(canManageBranding ? [{ key: 'branding' as const, label: t('sections.branding') }] : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label={t('title')}>
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={section === tab.key}
            onClick={() => setSection(tab.key)}
            className={cn(
              'rounded-full border px-4 py-2 text-sm font-medium transition-colors',
              section === tab.key
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-muted-foreground hover:text-foreground',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div key={remountKey}>
        {section === 'branding' ? (
          <div className="space-y-3">
            <AssetUpload kind="logo" asset={assets.logo} />
            <AssetUpload kind="icon" asset={assets.icon} />
            <AssetUpload kind="letterhead" asset={assets.letterhead} />
          </div>
        ) : (
          <>
            <SectionForm section={section} values={values} />
            {section === 'billing' && <AdminServiceCatalogManager catalog={catalog} />}
          </>
        )}
      </div>
    </div>
  );
}
