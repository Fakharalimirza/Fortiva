'use client';

import { usePathname } from 'next/navigation';
import Header from './header';
import { isAdminPath } from '@/lib/admin-routes';

export default function ClientHeader() {
  const pathname = usePathname();

  if (isAdminPath(pathname)) {
    return null;
  }

  return <Header pathname={pathname} />;
}
