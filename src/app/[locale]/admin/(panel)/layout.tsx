import { requireAdmin } from '@/lib/internal/auth';
import { AdminShell } from '@/components/admin/admin-shell';

export default async function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAdmin();
  return (
    <AdminShell
      user={{ email: session.email, name: session.name, role: session.role }}
    >
      {children}
    </AdminShell>
  );
}
