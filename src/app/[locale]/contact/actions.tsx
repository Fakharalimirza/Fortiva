
'use server';

import { z } from 'zod';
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

  // Internal management system first: a Contact message becomes a Website Lead
  // so nothing is ever lost to a dead mailbox. Email below is best-effort.
  try {
    await createLead({
      name: validatedData.data.name,
      email: validatedData.data.email,
      phone: validatedData.data.phone || undefined,
      subject: validatedData.data.subject,
      message: validatedData.data.message,
      source: 'website',
    });
  } catch (internalError) {
    console.error('Internal service failed (non-fatal):', internalError);
  }

  try {
    const fromAddress = await resolveFromAddress();
    const adminRecipients = await resolveAdminRecipients('CONTACT');
    if (adminRecipients.length === 0) {
      console.error('No admin recipient configured (Settings → Notifications or ADMIN_EMAIL_CONTACT, non-fatal).');
      return { success: true };
    }

    const html = await render(
      React.createElement(AdminContactNoticeEmail, { data: validatedData.data })
    );

    try {
      await (await resolveTransporter()).sendMail({
        from: fromAddress,
        to: adminRecipients,
        subject: `New Contact Message: ${validatedData.data.subject}`,
        replyTo: validatedData.data.email,
        html,
      });
    } catch (emailError) {
      console.error('Contact notification email failed (non-fatal):', emailError);
    }

    return { success: true };
  } catch (error) {
    console.error('Error in submitContactForm:', error);
    if (error instanceof Error) {
       return { success: false, error: error.message };
    }
    return { success: false, error: 'An unexpected error occurred on the server.' };
  }
}
