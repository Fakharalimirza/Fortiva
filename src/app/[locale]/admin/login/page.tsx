import { safeAdminNextPath } from '@/lib/admin-routes';
import { AdminLoginForm } from './admin-login-form';

type AdminLoginPageProps = {
  searchParams: Promise<{ next?: string | string[] }>;
};

// Server wrapper: validates the ?next= destination before it reaches the form.
export default async function AdminLoginPage({ searchParams }: AdminLoginPageProps) {
  const next = safeAdminNextPath((await searchParams).next);
  return <AdminLoginForm next={next} />;
}
