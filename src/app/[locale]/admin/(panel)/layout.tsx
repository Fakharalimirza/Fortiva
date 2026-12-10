import { requireAdmin } from '@/lib/internal/auth';
import { AdminShell } from '@/components/admin/admin-shell';

export default async function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAdmin();
  return <AdminShell sessionEmail={session.email}>{children}</AdminShell>;
}
