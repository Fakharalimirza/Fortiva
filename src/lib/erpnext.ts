// Minimal ERPNext REST client for the website bridge.
// Server-only by convention: imported exclusively from 'use server' modules.
// Missing env → every helper returns null and callers skip silently,
// so the site (emails included) keeps working without ERPNext.

const BASE = (process.env.ERPNEXT_URL || '').replace(/\/$/, '');
const KEY = process.env.ERPNEXT_API_KEY || '';
const SECRET = process.env.ERPNEXT_API_SECRET || '';

export function isErpConfigured(): boolean {
  return Boolean(BASE && KEY && SECRET);
}

function authHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `token ${KEY}:${SECRET}`,
  };
}

async function erpPost<T>(path: string, body: unknown): Promise<T | null> {
  if (!isErpConfigured()) return null;
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    if (!res.ok) {
      console.error(`ERPNext POST ${path} failed:`, res.status, await res.text().then((t) => t.slice(0, 300)));
      return null;
    }
    const json = (await res.json()) as { data?: T };
    return json.data ?? null;
  } catch (error) {
    console.error(`ERPNext POST ${path} error:`, error);
    return null;
  }
}

async function erpGet<T>(path: string): Promise<T | null> {
  if (!isErpConfigured()) return null;
  try {
    const res = await fetch(`${BASE}${path}`, {
      headers: { Authorization: `token ${KEY}:${SECRET}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: T };
    return json.data ?? null;
  } catch (error) {
    console.error(`ERPNext GET ${path} error:`, error);
    return null;
  }
}

export function erpCompany(): string {
  return process.env.ERPNEXT_COMPANY || '';
}

interface ErpCustomer {
  name: string;
}

export async function findCustomerByPhone(phone: string): Promise<ErpCustomer | null> {
  const digits = phone.replace(/\D/g, '').slice(-9);
  if (!digits) return null;
  const filters = encodeURIComponent(JSON.stringify([['mobile_no', 'like', `%${digits}`]]));
  const list = await erpGet<ErpCustomer[]>(`/api/resource/Customer?filters=${filters}&fields=["name"]&limit_page_length=1`);
  return list && list.length > 0 ? list[0] : null;
}

export async function createCustomer(name: string, phone: string, email?: string): Promise<ErpCustomer | null> {
  return erpPost<ErpCustomer>('/api/resource/Customer', {
    customer_name: name,
    customer_type: 'Individual',
    customer_group: 'Individual',
    mobile_no: phone,
    ...(email ? { email_id: email } : {}),
  });
}

interface ErpIssue {
  name: string;
}

export interface WebsiteIssueInput {
  subject: string;
  customer: string;
  description: string;
}

export async function createWebsiteIssue(input: WebsiteIssueInput): Promise<ErpIssue | null> {
  return erpPost<ErpIssue>('/api/resource/Issue', {
    subject: input.subject,
    customer: input.customer,
    status: 'Open',
    transaction_stage: 'Received',
    description: input.description,
    company: erpCompany() || undefined,
  });
}

interface ErpLead {
  name: string;
}

export async function createWebsiteLead(input: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<ErpLead | null> {
  const company = erpCompany();
  const lead = await erpPost<ErpLead>('/api/resource/Lead', {
    lead_name: input.name,
    email_id: input.email,
    source: 'Website',
    ...(company ? { company } : {}),
  });
  if (lead) {
    // Attach the message as a comment; failure must not break the flow.
    await erpPost('/api/resource/Comment', {
      comment_type: 'Info',
      reference_doctype: 'Lead',
      reference_name: lead.name,
      content: `Subject: ${input.subject}\n\n${input.message}`,
    });
  }
  return lead;
}

export interface TrackingInfo {
  name: string;
  subject: string;
  stage: string;
  status: string;
  modified: string;
}

/** Public tracking lookup — returns only non-financial fields. */
export async function getIssueTracking(reference: string): Promise<TrackingInfo | null> {
  const ref = reference.trim().toUpperCase();
  if (!/^ISS-\d{4}-\d+$/.test(ref)) return null;
  const doc = await erpGet<Record<string, unknown>>(
    `/api/resource/Issue/${encodeURIComponent(ref)}?fields=["name","subject","status","transaction_stage","modified"]`
  );
  if (!doc || typeof doc.name !== 'string') return null;
  return {
    name: doc.name as string,
    subject: (doc.subject as string) || '',
    stage: (doc.transaction_stage as string) || 'Received',
    status: (doc.status as string) || 'Open',
    modified: (doc.modified as string) || '',
  };
}
