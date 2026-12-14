
'use server';

import { z } from 'zod';
import { after } from 'next/server';
import { render } from '@react-email/render';
import AdminServiceRequestEmail from '@/emails/admin-service-request';
import CustomerRequestConfirmationEmail from '@/emails/customer-request-confirmation';
import { resolveTransporter, resolveFromAddress, resolveAdminRecipients } from '@/lib/mailer';
import { createLead } from '@/lib/internal/service';
import * as React from 'react';

// Fortiva service-request flow (documents clearing). The legacy home-visit
// booking flow lives in ./actions.tsx and is preserved for the cleaning business.
const serviceRequestSchema = z.object({
  name: z.string().min(2),
  phone: z.string().min(9),
  // Optional on the form: empty string or a valid address.
  email: z.union([z.literal(''), z.string().trim().email()]).optional().default(''),
  service: z.string().min(1),
  serviceLabel: z.string().min(1),
  subService: z.string().optional().default(''),
  subServiceLabel: z.string().optional().default(''),
  contactMethod: z.enum(['call', 'whatsapp', 'email']),
  message: z.string().min(10),
  consent: z.boolean().refine((v) => v === true),
});

export type ServiceRequestData = z.infer<typeof serviceRequestSchema>;
export type ServiceRequestValues = z.infer<typeof serviceRequestSchema>;

export async function submitServiceRequest(
  data: ServiceRequestValues
): Promise<{ success: true; reference: string | null } | { success: false; error: string }> {
  const validatedData = serviceRequestSchema.safeParse(data);

  if (!validatedData.success) {
    console.error('Server-side validation failed:', validatedData.error.flatten().fieldErrors);
    return { success: false, error: 'Invalid data provided.' };
  }

  const requestData = validatedData.data;

  // Phase 13 — NOTHING from the public website goes direct: a booking lands
  // as a CRM Lead first. Staff qualify it in Admin → Leads; converting the
  // lead creates the customer AND (for booking leads) its service request.
  let leadId: string | null = null;
  try {
    const lead = await createLead({
      name: requestData.name,
      email: requestData.email,
      phone: requestData.phone,
      subject: requestData.serviceLabel,
      message: requestData.message,
      source: 'booking',
      subServiceLabel: requestData.subServiceLabel || undefined,
      contactMethod: requestData.contactMethod,
      status: 'new',
    });
    leadId = lead?.id ?? null;
  } catch (internalError) {
    console.error('Lead creation failed:', internalError);
  }
  if (!leadId) {
    return { success: false, error: 'Could not record your request. Please try again or contact us.' };
  }

  // Emails are best-effort and run AFTER the response is sent, so the visitor
  // never waits on SMTP (a dead mailbox used to add 5–7 s to every submit).
  // The lead is already recorded above, so a mail failure loses nothing.
  after(async () => {
    try {
      const fromAddress = await resolveFromAddress();
      const adminRecipients = await resolveAdminRecipients('BOOKING');
      const transporter = await resolveTransporter();

      if (adminRecipients.length > 0) {
        try {
          const adminHtml = await render(
            React.createElement(AdminServiceRequestEmail, { data: requestData })
          );
          await transporter.sendMail({
            from: fromAddress,
            to: adminRecipients,
            subject: `New lead: ${requestData.serviceLabel}`,
            html: adminHtml,
            replyTo: requestData.email || undefined,
          });
        } catch (emailError) {
          console.error('Admin notification email failed (non-fatal):', emailError);
        }
      } else {
        console.error('No admin recipient configured (non-fatal; lead recorded).');
      }

      if (requestData.email) {
        try {
          const customerHtml = await render(
            React.createElement(CustomerRequestConfirmationEmail, { data: requestData })
          );
          await transporter.sendMail({
            from: fromAddress,
            to: requestData.email,
            subject: 'We received your request — Fortiva',
            html: customerHtml,
          });
        } catch (emailError) {
          console.error('Customer confirmation email failed (non-fatal):', emailError);
        }
      }
    } catch (error) {
      console.error('Mail stage failed after lead recorded (non-fatal):', error);
    }
  });

  return { success: true, reference: null };
}
