// Global, editable site settings (Phase 10).
// Pure types/defaults only — safe to import from client components. The server
// wrapper (settings-service.ts) merges the database values over these defaults.

import { SITE } from './site';

export const SETTINGS_SECTIONS = [
  'company',
  'contact',
  'social',
  'billing',
  'notifications',
  'mail',
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export const SETTING_KEYS = [
  // Company / identity
  'company_name_en',
  'company_name_ar',
  'company_short_en',
  'company_short_ar',
  'tagline_en',
  'tagline_ar',
  'legal_name_en',
  'legal_name_ar',
  'license_no',
  'address_en',
  'address_ar',
  'address_short_en',
  'address_short_ar',
  'maps_url',
  'maps_embed',
  'site_url',
  'domain',
  'hours_mon_fri_en',
  'hours_mon_fri_ar',
  'hours_sat_en',
  'hours_sat_ar',
  'hours_sun_en',
  'hours_sun_ar',
  // Contact
  'email',
  'phone',
  'whatsapp',
  // Social
  'social_facebook',
  'social_instagram',
  'social_linkedin',
  'social_x',
  'social_tiktok',
  'social_youtube',
  // Billing
  'trn',
  'bank_name',
  'account_name',
  'account_number',
  'iban',
  'swift',
  'vat_rate_bp',
  'quote_validity_days',
  'payment_terms_days',
  'footer_en',
  'footer_ar',
  'currency_code',
  'currency_name_en',
  'currency_name_ar',
  'currency_symbol',
  // Notifications
  'billing_email',
  'admin_email',
  // Mail (SMTP for sending; POP3 stored for mail-client access)
  'smtp_host',
  'smtp_port',
  'smtp_secure',
  'smtp_user',
  'smtp_pass',
  'email_from',
  'pop3_host',
  'pop3_port',
  'pop3_secure',
  'pop3_user',
  'pop3_pass',
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];
export type SettingsValues = Record<SettingKey, string>;

export const COMPANY_SETTING_KEYS: SettingKey[] = [
  'company_name_en',
  'company_name_ar',
  'company_short_en',
  'company_short_ar',
  'tagline_en',
  'tagline_ar',
  'legal_name_en',
  'legal_name_ar',
  'license_no',
  'address_en',
  'address_ar',
  'address_short_en',
  'address_short_ar',
  'maps_url',
  'maps_embed',
  'site_url',
  'domain',
  'hours_mon_fri_en',
  'hours_mon_fri_ar',
  'hours_sat_en',
  'hours_sat_ar',
  'hours_sun_en',
  'hours_sun_ar',
];

export const CONTACT_SETTING_KEYS: SettingKey[] = ['email', 'phone', 'whatsapp'];

export const SOCIAL_SETTING_KEYS: SettingKey[] = [
  'social_facebook',
  'social_instagram',
  'social_linkedin',
  'social_x',
  'social_tiktok',
  'social_youtube',
];

export const BILLING_SETTING_KEYS: SettingKey[] = [
  'trn',
  'bank_name',
  'account_name',
  'account_number',
  'iban',
  'swift',
  'vat_rate_bp',
  'quote_validity_days',
  'payment_terms_days',
  'footer_en',
  'footer_ar',
  'currency_code',
  'currency_name_en',
  'currency_name_ar',
  'currency_symbol',
];

export const NOTIFICATION_SETTING_KEYS: SettingKey[] = ['billing_email', 'admin_email'];

export const MAIL_SETTING_KEYS: SettingKey[] = [
  'smtp_host',
  'smtp_port',
  'smtp_secure',
  'smtp_user',
  'smtp_pass',
  'email_from',
  'pop3_host',
  'pop3_port',
  'pop3_secure',
  'pop3_user',
  'pop3_pass',
];

export const SECTION_KEYS: Record<SettingsSection, SettingKey[]> = {
  company: COMPANY_SETTING_KEYS,
  contact: CONTACT_SETTING_KEYS,
  social: SOCIAL_SETTING_KEYS,
  billing: BILLING_SETTING_KEYS,
  notifications: NOTIFICATION_SETTING_KEYS,
  mail: MAIL_SETTING_KEYS,
};

export const DEFAULT_SETTINGS: SettingsValues = {
  company_name_en: SITE.name,
  company_name_ar: 'فورتيفا لخدمات إنجاز المعاملات',
  company_short_en: SITE.shortName,
  company_short_ar: 'فورتيفا',
  tagline_en: SITE.tagline,
  tagline_ar: 'خدمات إنجاز المعاملات',
  legal_name_en: SITE.name,
  legal_name_ar: 'فورتيفا لخدمات إنجاز المعاملات',
  license_no: '1653193',
  address_en: SITE.address,
  address_ar: 'مؤسسة محمد بن راشد لتنمية المشاريع الصغيرة والمتوسطة، دبي — ص.ب 4252',
  address_short_en: SITE.addressShort,
  address_short_ar: 'دبي، الإمارات — ص.ب 4252',
  maps_url: SITE.mapsUrl,
  // Empty = auto-build a valid query embed from the address (see
  // buildSiteSettings). The old hand-made pb= embed is rejected by Google.
  maps_embed: '',
  site_url: SITE.url,
  domain: SITE.domain,
  hours_mon_fri_en: SITE.hours.monFri,
  hours_mon_fri_ar: SITE.hours.monFri,
  hours_sat_en: SITE.hours.sat,
  hours_sat_ar: SITE.hours.sat,
  hours_sun_en: SITE.hours.sun,
  hours_sun_ar: 'مغلق',
  email: SITE.email,
  phone: SITE.phoneDisplay,
  whatsapp: '+971501498991',
  social_facebook: '',
  social_instagram: '',
  social_linkedin: '',
  social_x: '',
  social_tiktok: '',
  social_youtube: '',
  trn: '',
  bank_name: '',
  account_name: '',
  account_number: '',
  iban: '',
  swift: '',
  vat_rate_bp: '500',
  quote_validity_days: '14',
  payment_terms_days: '7',
  footer_en: '',
  footer_ar: '',
  currency_code: 'AED',
  currency_name_en: 'UAE Dirham',
  currency_name_ar: 'درهم إماراتي',
  currency_symbol: 'د.إ',
  billing_email: SITE.email,
  admin_email: SITE.email,
  // Mail defaults are empty = fall back to SMTP_*/EMAIL_FROM_ADDRESS env vars.
  smtp_host: '',
  smtp_port: '465',
  smtp_secure: 'true',
  smtp_user: '',
  smtp_pass: '',
  email_from: '',
  pop3_host: '',
  pop3_port: '995',
  pop3_secure: 'true',
  pop3_user: '',
  pop3_pass: '',
};

export type SiteAssetKind = 'logo' | 'icon' | 'letterhead';
export const SITE_ASSET_KINDS: SiteAssetKind[] = ['logo', 'icon', 'letterhead'];

export type SiteAsset = {
  kind: SiteAssetKind;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storedName: string;
  sha256: string;
  updatedBy: string;
  updatedAt: string;
};

export type SiteAssetView = {
  url: string;
  updatedAt: string;
  originalName: string;
};

export type SocialLink = { key: string; label: string; url: string };

export type SiteSettings = {
  values: SettingsValues;
  locale: 'en' | 'ar';
  companyName: string;
  companyNameEn: string;
  companyNameAr: string;
  shortName: string;
  tagline: string;
  legalName: string;
  address: string;
  addressShort: string;
  email: string;
  phone: string;
  phoneHref: string;
  whatsapp: string;
  mapsUrl: string;
  mapsEmbed: string;
  domain: string;
  url: string;
  logoUrl?: string;
  iconUrl?: string;
  letterheadUrl?: string;
  socials: SocialLink[];
  currency: { code: string; name: string; symbol: string };
  hours: { monFri: string; sat: string; sun: string };
  billingEmail: string;
  adminEmail: string;
};

export function localized(
  values: Pick<SettingsValues, SettingKey>,
  base: string,
  locale: string,
): string {
  const en = values[`${base}_en` as SettingKey];
  const ar = values[`${base}_ar` as SettingKey];
  return (locale === 'ar' ? ar || en : en || ar) || '';
}

export function toPhoneHref(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '';
}

export function toWhatsAppHref(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://wa.me/${trimmed.replace(/\D/g, '')}`;
}

export function numberSetting(values: SettingsValues, key: SettingKey, fallback: number): number {
  const parsed = Number(values[key]);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function buildSiteSettings(
  values: SettingsValues,
  assets: Partial<Record<SiteAssetKind, SiteAssetView>>,
  locale: string,
): SiteSettings {
  const isAr = locale === 'ar';
  const socials: SocialLink[] = [
    { key: 'facebook', label: 'Facebook', url: values.social_facebook },
    { key: 'instagram', label: 'Instagram', url: values.social_instagram },
    { key: 'linkedin', label: 'LinkedIn', url: values.social_linkedin },
    { key: 'x', label: 'X', url: values.social_x },
    { key: 'tiktok', label: 'TikTok', url: values.social_tiktok },
    { key: 'youtube', label: 'YouTube', url: values.social_youtube },
  ].filter((link) => /^https?:\/\//i.test(link.url.trim()));

  const address = localized(values, 'address', locale);

  // Maps embed resolution: accept a real Google embed URL (or a pasted
  // <iframe> snippet), but never the old hand-crafted pb= value — Google
  // rejects it ("Invalid 'pb' parameter"). Fall back to a query-based embed
  // built from the address, which needs no API key and is always valid.
  const rawEmbed = (values.maps_embed ?? '').trim();
  const iframeSrc = rawEmbed.match(/src=["']([^"']+)["']/i)?.[1];
  const embedCandidate = iframeSrc ?? (rawEmbed && rawEmbed !== SITE.mapsEmbed ? rawEmbed : '');
  const mapsEmbed =
    embedCandidate && /^https?:\/\//i.test(embedCandidate)
      ? embedCandidate
      : `https://www.google.com/maps?q=${encodeURIComponent(address || values.address_en)}&z=15&output=embed`;

  return {
    values,
    locale: isAr ? 'ar' : 'en',
    companyName: localized(values, 'company_name', locale) || values.company_name_en,
    companyNameEn: values.company_name_en,
    companyNameAr: values.company_name_ar,
    shortName: localized(values, 'company_short', locale) || values.company_short_en,
    tagline: localized(values, 'tagline', locale),
    legalName: localized(values, 'legal_name', locale) || values.legal_name_en,
    address,
    addressShort: localized(values, 'address_short', locale),
    email: values.email,
    phone: values.phone,
    phoneHref: toPhoneHref(values.phone),
    whatsapp: toWhatsAppHref(values.whatsapp),
    mapsUrl: values.maps_url,
    mapsEmbed,
    domain: values.domain,
    url: values.site_url,
    logoUrl: assets.logo?.url,
    iconUrl: assets.icon?.url,
    letterheadUrl: assets.letterhead?.url,
    socials,
    currency: {
      code: values.currency_code || 'AED',
      name: isAr ? values.currency_name_ar || values.currency_name_en : values.currency_name_en,
      symbol: values.currency_symbol || 'د.إ',
    },
    hours: {
      monFri: localized(values, 'hours_mon_fri', locale),
      sat: localized(values, 'hours_sat', locale),
      sun: localized(values, 'hours_sun', locale),
    },
    billingEmail: values.billing_email || values.email,
    adminEmail: values.admin_email || values.email,
  };
}
