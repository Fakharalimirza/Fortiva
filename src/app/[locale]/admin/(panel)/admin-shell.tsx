'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, LayoutDashboard, Users, ClipboardList, Mail, Search } from 'lucide-react';
import { adminSignOut } from '../login/actions';

const NAV_ITEMS = [
  { href: '/en/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/en/admin/customers', label: 'Customers', icon: Users },
  { href: '/en/admin/service-requests', label: 'Service Requests', icon: ClipboardList },
  { href: '/en/admin/leads', label: 'Leads', icon: Mail },
  { href: '/en/admin/tracking', label: 'Tracking', icon: Search },
];

function titleFor(pathname: string): string {
  if (pathname === '/en/admin') return 'Dashboard';
  if (pathname === '/en/admin/customers') return 'Customers';
  if (pathname === '/en/admin/service-requests') return 'Service Requests';
  if (pathname === '/en/admin/leads') return 'Leads';
  if (pathname === '/en/admin/tracking') return 'Tracking';
  return 'Admin';
}

export function AdminShell({
  sessionEmail,
  children,
}: {
  sessionEmail: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const title = titleFor(pathname || '/en/admin');

  return (
    <div className="min-h-screen bg-background">
      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/50 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 start-0 z-[60] w-72 border-e bg-card transition-transform duration-200 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-hidden={!open}
      >
        <div className="flex h-14 items-center justify-between border-b px-4">
          <p className="font-semibold">Fortiva Admin</p>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-accent"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex flex-col gap-1 p-2">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                pathname === item.href
                  ? 'bg-accent text-accent-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
              }`}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="border-t p-2">
          <form action={adminSignOut}>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-md border border-input px-3 py-2 text-sm font-medium hover:bg-accent"
            >
              Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="min-h-screen">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b bg-background px-4">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-accent lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <h1 className="text-lg font-semibold">{title}</h1>
          <div className="ms-auto flex items-center gap-3">
            <span className="text-sm text-muted-foreground">{sessionEmail}</span>
          </div>
        </header>
        <main className="p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
