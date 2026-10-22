
'use server';

import { z } from 'zod';
import { render } from '@react-email/render';
import AdminServiceRequestEmail from '@/emails/admin-service-request';
import CustomerRequestConfirmationEmail from '@/emails/customer-request-confirmation';
import { getTransporter, getFromAddress, getAdminRecipients } from '@/lib/mailer';
import { isErpConfigured, findCustomerByPhone, createCustomer, createWebsiteIssue } from '@/lib/erpnext';
import * as React from 'react';

// Fortiva service-request flow (documents clearing). The legacy home-visit
// booking flow lives in ./actions.tsx and is preserved for the cleaning business.
const serviceRequestSchema = z.object({
  name: z.string().min(2),
  phone: z.string().min(9),
  email: z.string().email().optional().or(z.literal('')),
  service: z.string().min(1),
  serviceLabel: z.string().min(1),
  subService: z.string().optional().default(''),
  subServiceLabel: z.string().optional().default(''),
  contactMethod: z.enum(['call', 'whatsapp', 'email']),
  message: z.string().min(10),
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

  const fromAddress = getFromAddress();
  const adminRecipients = getAdminRecipients('BOOKING');
  if (adminRecipients.length === 0) {
    throw new Error('ADMIN_EMAIL_BOOKING environment variable is not set.');
  }

  const requestData = validatedData.data;

  // Website → ERPNext bridge FIRST: Customer upsert + Issue (tracking reference).
  // The ERP record is the source of truth — email is best-effort (mailbox may
  // not exist yet) and must never fail the submission.
  let reference: string | null = null;
  if (isErpConfigured()) {
    try {
      const existing = await findCustomerByPhone(requestData.phone);
      const customer =
        existing ??
        (await createCustomer(requestData.name, requestData.phone, requestData.email || undefined));
      if (customer) {
        const lines = [
          `Service: ${requestData.serviceLabel}`,
          requestData.subServiceLabel ? `Sub-service: ${requestData.subServiceLabel}` : null,
          `Preferred contact: ${requestData.contactMethod}`,
          '',
          requestData.message,
        ].filter((l) => l !== null);
        const issue = await createWebsiteIssue({
          subject: `${requestData.serviceLabel} — ${requestData.name}`,
          customer: customer.name,
          description: lines.join('\n'),
        });
        reference = issue?.name ?? null;
      }
    } catch (bridgeError) {
      console.error('ERPNext bridge failed (non-fatal):', bridgeError);
    }
  }

  // Emails are best-effort: SMTP may be unconfigured (ENOTFOUND etc.).
  // Log and continue — the request is already accepted above.
  try {
    const transporter = getTransporter();

    const adminHtml = await render(
      React.createElement(AdminServiceRequestEmail, { data: requestData })
    );

    try {
      await transporter.sendMail({
        from: fromAddress,
        to: adminRecipients,
        subject: `New Service Request: ${requestData.serviceLabel}`,
        html: adminHtml,
        replyTo: requestData.email || undefined,
      });
    } catch (emailError) {
      console.error('Admin notification email failed (non-fatal):', emailError);
    }

    // Send confirmation email to customer (only if they shared an email)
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

    return { success: true, reference };
  } catch (error) {
    console.error('Error in submitServiceRequest:', error);
    if (error instanceof Error) {
       return { success: false, error: error.message };
    }
    return { success: false, error: 'An unexpected error occurred on the server.' };
  }
}
