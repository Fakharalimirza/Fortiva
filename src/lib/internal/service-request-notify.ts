// Best-effort customer notification for public service-request changes.
// Any missing SMTP config or transport error is logged and swallowed — an
// email problem must never roll back or block an admin/customer action.

import { createElement } from 'react';
import type { ServiceRequestAction } from './types';

export type ServiceRequestUpdateEmailInput = {
  to?: string;
  name: string;
  reference: string;
  service: string;
  status: string;
  stage: string;
  message?: string;
  actionType?: ServiceRequestAction | null;
  locale?: string;
};

export async function sendServiceRequestUpdateEmail(
  input: ServiceRequestUpdateEmailInput,
): Promise<boolean> {
  const to = input.to?.trim();
  if (!to) return false;

  try {
    const [{ render }, { default: Template }, { resolveTransporter, resolveFromAddress }] =
      await Promise.all([
        import('@react-email/render'),
        import('@/emails/service-request-update'),
        import('@/lib/mailer'),
      ]);

    const html = await render(
      createElement(Template, {
        name: input.name,
        reference: input.reference,
        service: input.service,
        status: input.status,
        stage: input.stage,
        message: input.message,
        actionType: input.actionType ?? null,
        locale: input.locale ?? 'en',
      }),
    );

    await (await resolveTransporter()).sendMail({
      from: await resolveFromAddress(),
      to,
      subject: `Update on your request ${input.reference}`,
      html,
    });
    return true;
  } catch (error) {
    console.error('[service-request] update email skipped', input.reference, error);
    return false;
  }
}
