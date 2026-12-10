// Outgoing mail transport (Phase 10 settings-aware).
// Live flows resolve the SMTP config from Settings → Email (SMTP/POP3),
// falling back to SMTP_*/EMAIL_FROM_ADDRESS env vars. The synchronous
// getTransporter()/getFromAddress() remain for the preserved legacy booking
// flow (booking/actions.tsx) and use the last resolved config or env.

import nodemailer, { type Transporter } from 'nodemailer';
import { getSettingsValues } from './internal/settings-service';
import { getSettingsRepository } from './internal/settings-repository';

export type MailConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
};

let _transporter: Transporter | null = null;
let _transporterKey = '';
let _lastConfig: MailConfig | null = null;

function envConfig(): MailConfig {
  return {
    host: process.env.SMTP_HOST || '',
    port: parseInt(process.env.SMTP_PORT || '465', 10),
    secure: (process.env.SMTP_SECURE || 'true').toLowerCase() === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.EMAIL_FROM_ADDRESS || 'Fortiva Website <website-form@fortivaservice.com>',
  };
}

/** Settings (Settings → Email) merged over env vars. Empty settings fall back to env. */
export async function resolveMailConfig(): Promise<MailConfig> {
  const env = envConfig();
  const normalizeFrom = (from: string, user: string) =>
    from && !from.includes('@') && user.includes('@')
      ? `"${from.replace(/"/g, '')}" <${user}>`
      : from;
  try {
    const values = await getSettingsValues();
    // No SMTP host configured in Settings → env config wins wholesale
    // (an explicitly saved host also requires its port/user/pass fields).
    if (!values.smtp_host?.trim()) {
      _lastConfig = { ...env, from: normalizeFrom(values.email_from?.trim() || env.from, env.user) };
      return _lastConfig;
    }
    const pick = (setting: string, fallback: string) =>
      values[setting as keyof typeof values]?.trim() ? values[setting as keyof typeof values].trim() : fallback;
    const config: MailConfig = {
      host: pick('smtp_host', env.host),
      port: parseInt(pick('smtp_port', String(env.port)), 10) || env.port,
      secure: pick('smtp_secure', String(env.secure)).toLowerCase() === 'true',
      user: pick('smtp_user', env.user),
      pass: pick('smtp_pass', env.pass),
      from: pick('email_from', env.from),
    };
    // A bare display name ("Fortiva Servises") has no address — nodemailer
    // would send with a generated @localhost envelope. Normalize it to
    // "Name <smtp-user>" so the sender identity is the authenticated mailbox.
    config.from = normalizeFrom(config.from, config.user);
    _lastConfig = config;
    return config;
  } catch (error) {
    console.error('[mailer] could not read mail settings, using env', error);
    _lastConfig = env;
    return env;
  }
}

function buildTransporter(config: MailConfig): Transporter {
  if (!config.host || !config.user) {
    throw new Error('SMTP host/user is not configured (Settings → Email or SMTP_* env vars).');
  }
  const key = JSON.stringify(config);
  if (_transporter && _transporterKey === key) return _transporter;
  _transporterKey = key;
  _transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.pass },
    tls: { minVersion: 'TLSv1.2' },
  });
  return _transporter;
}

/** Async, settings-aware transporter — use this in all live flows. */
export async function resolveTransporter(): Promise<Transporter> {
  return buildTransporter(await resolveMailConfig());
}

export async function resolveFromAddress(): Promise<string> {
  return (await resolveMailConfig()).from;
}

/** Sync transporter (legacy flow): last resolved settings config, else env. */
export function getTransporter(): Transporter {
  return buildTransporter(_lastConfig ?? envConfig());
}

export function getFromAddress(): string {
  return _lastConfig?.from || envConfig().from;
}

function parseRecipients(raw: string): string[] {
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

/** Parse comma-separated admin list, e.g. "a@x, b@x" (env-based, legacy-safe). */
export function getAdminRecipients(kind: 'BOOKING' | 'CONTACT'): string[] {
  const raw =
    kind === 'BOOKING'
      ? process.env.ADMIN_EMAIL_BOOKING || ''
      : process.env.ADMIN_EMAIL_CONTACT || '';
  return parseRecipients(raw);
}

/**
 * Recipient resolution: an explicitly saved Settings → Notifications inbox
 * wins; otherwise the per-kind env list (ADMIN_EMAIL_BOOKING/CONTACT, with
 * ADMIN_EMAIL_BILLING for billing); otherwise the built-in default inbox.
 */
export async function resolveAdminRecipients(kind: 'BOOKING' | 'CONTACT' | 'BILLING'): Promise<string[]> {
  const settingKey = kind === 'BILLING' ? 'billing_email' : 'admin_email';
  try {
    const stored = await getSettingsRepository().getAll();
    const explicit = parseRecipients(stored[settingKey] || '');
    if (explicit.length > 0) return explicit;
  } catch {
    /* fall through to env/defaults */
  }
  if (kind === 'BILLING') {
    const envList = parseRecipients(process.env.ADMIN_EMAIL_BILLING || '');
    if (envList.length > 0) return envList;
  } else {
    const envList = getAdminRecipients(kind);
    if (envList.length > 0) return envList;
  }
  try {
    const values = await getSettingsValues();
    return parseRecipients(values[settingKey] || '');
  } catch {
    return [];
  }
}

export async function verifySmtp(): Promise<void> {
  await (await resolveTransporter()).verify();
}
