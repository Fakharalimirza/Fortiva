
'use server';

import { z } from 'zod';
import { after } from 'next/server';
import { render } from '@react-email/render';
import AdminContactNoticeEmail from '@/emails/admin-contact-notice';
import { resolveTransporter, resolveFromAddress, resolveAdminRecipients } from '@/lib/mailer';
import { createLead } from '@/lib/internal/service';
import * as React from 'react';

const contactSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().max(30).optional().or(z.literal('')),
  subject: z.string().min(3),
  message: z.string().min(10),
  consent: z.boolean().refine((v) => v === true),
});

export type ContactFormValues = z.infer<typeof contactSchema>;

export async function submitContactForm(data: ContactFormValues) {
  const validatedData = contactSchema.safeParse(data);

  if (!validatedData.success) {
    console.error('Server-side validation failed:', validatedData.error.flatten().fieldErrors);
    return { success: false, error: 'Invalid data provided.' };
  }

  // Internal management system first: a Contact message becomes a Website Lead.
  // If it cannot be recorded, tell the visitor instead of pretending success —
  // otherwise the message would be lost whenever the mailbox is also down.
  let leadRecorded = false;
  try {
    const lead = await createLead({
      name: validatedData.data.name,
      email: validatedData.data.email,
      phone: validatedData.data.phone || undefined,
      subject: validatedData.data.subject,
      message: validatedData.data.message,
      source: 'website',
    });
    leadRecorded = Boolean(lead);
  } catch (internalError) {
    console.error('Lead creation failed:', internalError);
  }
  if (!leadRecorded) {
    return { success: false, error: 'Could not record your message. Please try again or contact us.' };
  }

  // Email is best-effort and runs after the response is sent.
  const contact = validatedData.data;
  after(async () => {
    try {
      const fromAddress = await resolveFromAddress();
      const adminRecipients = await resolveAdminRecipients('CONTACT');
      if (adminRecipients.length === 0) {
        console.error('No admin recipient configured (Settings → Notifications or ADMIN_EMAIL_CONTACT, non-fatal).');
        return;
      }
      const html = await render(React.createElement(AdminContactNoticeEmail, { data: contact }));
      await (await resolveTransporter()).sendMail({
        from: fromAddress,
        to: adminRecipients,
        subject: `New Contact Message: ${contact.subject}`,
        replyTo: contact.email,
        html,
      });
    } catch (emailError) {
      console.error('Contact notification email failed (non-fatal):', emailError);
    }
  });

  return { success: true };
}
