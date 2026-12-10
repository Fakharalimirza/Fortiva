import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/internal/auth';
import { listCustomers } from '@/lib/internal/service';

type AdminApiCustomersRouteContext = {
  params: Promise<{ locale: string }>;
};

export async function GET(
  _request: Request,
  context: AdminApiCustomersRouteContext,
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const customers = await listCustomers();
  return NextResponse.json({ customers });
}
