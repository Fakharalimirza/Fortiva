// Best-effort billing emails (Phase 10). Inline HTML (no template files):
// every send is try/catch + logged and NEVER fails the calling mutation,
// mirroring service-request-notify.ts. Missing SMTP config → false.

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export type BillingEmailInput = {
  to?: string;
  subject: string;
  /** Already-escaped or plain lines; plain text is escaped here. */
  heading: string;
  lines: string[];
  linkLabel?: string;
  linkUrl?: string;
};

export async function sendBillingEmail(input: BillingEmailInput): Promise<boolean> {
  const to = input.to?.trim();
  if (!to) return false;
  try {
    const { resolveTransporter, resolveFromAddress } = await import('@/lib/mailer');
    const rows = input.lines
      .map((line) => `<p style="margin:8px 0;color:#333;font-size:15px;line-height:1.5">${escapeHtml(line)}</p>`)
      .join('');
    const link = input.linkUrl
      ? `<p style="margin:16px 0"><a href="${escapeHtml(input.linkUrl)}" style="background:#0f766e;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:600">${escapeHtml(input.linkLabel ?? 'View document')}</a></p>`
      : '';
    const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;background:#f6f7f8;padding:24px">
      <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;padding:24px">
      <h1 style="font-size:20px;margin:0 0 12px">${escapeHtml(input.heading)}</h1>${rows}${link}
      <p style="color:#888;font-size:12px;margin-top:20px">Fortiva Conveniencer Documents Clearing Services EST. — Dubai, UAE</p>
      </div></body></html>`;
    const text = `${input.heading}\n\n${input.lines.join('\n')}${input.linkUrl ? `\n\n${input.linkLabel ?? 'View'}: ${input.linkUrl}` : ''}`;
    await (await resolveTransporter()).sendMail({
      from: await resolveFromAddress(),
      to,
      subject: input.subject,
      html,
      text,
    });
    return true;
  } catch (error) {
    console.error('[billing] email skipped', input.subject, error);
    return false;
  }
}
