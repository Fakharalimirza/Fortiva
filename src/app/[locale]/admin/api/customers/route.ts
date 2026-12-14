import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/internal/auth';
import { hasPermission } from '@/lib/internal/users';
import { listCustomers } from '@/lib/internal/service';

type AdminApiCustomersRouteContext = {
  params: Promise<{ locale: string }>;
};

export async function GET(
  _request: Request,
  _context: AdminApiCustomersRouteContext,
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!hasPermission(session.role, 'customers.view')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const customers = await listCustomers();
  return NextResponse.json({ customers });
}
