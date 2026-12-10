'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import {
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  ReceiptText,
  Search,
  Settings as SettingsIcon,
  UserRound,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { useSiteSettings } from '@/components/site-settings-provider';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AdminAvatar } from './admin-avatar';
import { AdminFooter } from './admin-footer';
import { adminSignOut } from '@/app/[locale]/admin/login/actions';
import { cn } from '@/lib/utils';
import { hasPermission, type Permission, type UserRole } from '@/lib/internal/users';

type NavKey = 'dashboard' | 'customers' | 'leads' | 'serviceRequests' | 'tracking' | 'billing' | 'settings' | 'users' | 'profile';
type SectionKey = 'overview' | 'crm' | 'finance' | 'operations' | 'system' | 'administration';

type NavItem = { key: NavKey; segment: string; icon: LucideIcon; permission: Permission | Permission[] };

const NAV_SECTIONS: ReadonlyArray<{ key: SectionKey; items: ReadonlyArray<NavItem> }> = [
  {
    key: 'overview',
    items: [{ key: 'dashboard', segment: '', icon: LayoutDashboard, permission: 'dashboard.view' }],
  },
  {
    key: 'crm',
    items: [
      { key: 'customers', segment: 'customers', icon: Users, permission: 'customers.view' },
      { key: 'leads', segment: 'leads', icon: Mail, permission: 'leads.view' },
    ],
  },
  {
    key: 'finance',
    items: [{ key: 'billing', segment: 'billing', icon: ReceiptText, permission: 'billing.view' }],
  },
  {
    key: 'operations',
    items: [
      { key: 'serviceRequests', segment: 'service-requests', icon: ClipboardList, permission: 'requests.view' },
      { key: 'tracking', segment: 'tracking', icon: Search, permission: 'requests.view' },
    ],
  },
  {
    key: 'system',
    items: [
      {
        key: 'settings',
        segment: 'settings',
        icon: SettingsIcon,
        permission: ['settings.general', 'settings.billing', 'settings.notifications', 'settings.mail'],
      },
    ],
  },
  {
    key: 'administration',
    items: [{ key: 'users', segment: 'users', icon: UsersRound, permission: 'users.manage' }],
  },
];

// Must match the `lg` breakpoint where the sidebar switches from drawer to static.
const DESKTOP_QUERY = '(min-width: 1024px)';

export function AdminShell({
  user,
  children,
}: {
  user: { email: string; name: string; role: UserRole };
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const locale = useLocale();
  const t = useTranslations('Admin');
  const tNav = useTranslations('Admin.nav');
  const settings = useSiteSettings();
  const visibleSections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) =>
      Array.isArray(item.permission)
        ? item.permission.some((p) => hasPermission(user.role, p))
        : hasPermission(user.role, item.permission),
    ),
  })).filter((section) => section.items.length > 0);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  const adminBase = `/${locale}/admin`;

  const activeSection = pathname?.startsWith(`${adminBase}/`)
    ? pathname.slice(adminBase.length + 1).split('/')[0]
    : '';
  const activeItem = NAV_SECTIONS.flatMap((section) => section.items).find(
    (item) => item.segment === activeSection,
  );
  const activeKey: NavKey =
    activeSection === 'profile' ? 'profile' : (activeItem?.key ?? 'dashboard');

  // While the drawer is open: lock page scroll, close on Escape, focus its close button.
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia(DESKTOP_QUERY);
    const onBreakpointChange = () => {
      if (desktop.matches) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    desktop.addEventListener('change', onBreakpointChange);
    // The sidebar transitions from `invisible` to `visible`; focus() is a no-op
    // while computed visibility is still hidden (the first frames of the
    // transition), so move focus once the 200ms transition has finished.
    const focusTimer = window.setTimeout(() => closeButtonRef.current?.focus(), 250);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      desktop.removeEventListener('change', onBreakpointChange);
    };
  }, [open]);

  // After the drawer closes, hand focus back to the menu button.
  useEffect(() => {
    if (!open && wasOpen.current) {
      menuButtonRef.current?.focus();
    }
    wasOpen.current = open;
  }, [open]);

  return (
    <div className="min-h-screen bg-background lg:flex">
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setOpen(false)}
          aria-hidden
        />
      )}

      <aside
        id="admin-sidebar"
        className={cn(
          'fixed inset-y-0 start-0 z-50 flex w-72 flex-col border-e bg-card transition-[transform,visibility] duration-200 ease-out',
          // Closed state slides off-canvas per direction (`rtl:` variants
          // out-sort `lg:` in the generated CSS, so the desktop reset must be
          // `!important` — otherwise the RTL sidebar stays translated
          // off-screen at ≥lg). Open state dedupes these via tailwind-merge.
          'invisible -translate-x-full rtl:translate-x-full lg:visible lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:!translate-x-0',
          open && 'visible translate-x-0 rtl:translate-x-0',
        )}
      >
        <div className="flex h-16 shrink-0 items-center gap-3 border-b px-4">
          {settings.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={settings.logoUrl} alt="" className="h-8 w-auto max-w-[110px] shrink-0 object-contain" />
          ) : (
            <span
              aria-hidden
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-base font-extrabold text-primary-foreground"
            >
              {(settings.shortName || 'F').trim().charAt(0).toUpperCase() || 'F'}
            </span>
          )}
          <Link
            href={adminBase}
            onClick={() => setOpen(false)}
            className="truncate font-headline text-sm font-bold"
          >
            {t('brand')}
          </Link>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t('menuClose')}
            className="ms-auto inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-accent lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3">
          {visibleSections.map((section) => (
            <div key={section.key} className="mb-5 last:mb-0">
              <p className="px-3 pb-1 pt-2 text-xs font-semibold text-muted-foreground">
                {t(section.key)}
              </p>
              <ul className="space-y-1">
                {section.items.map((item) => {
                  const href = item.segment ? `${adminBase}/${item.segment}` : adminBase;
                  const active = item.key === activeKey;
                  return (
                    <li key={item.key}>
                      <Link
                        href={href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                          active
                            ? 'bg-primary/10 text-primary'
                            : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                        )}
                      >
                        <item.icon className="h-4 w-4 shrink-0" aria-hidden />
                        {tNav(item.key)}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 space-y-2 border-t p-3">
          <Link
            href={`${adminBase}/profile`}
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <UserRound className="h-4 w-4 shrink-0" aria-hidden />
            {tNav('profile')}
          </Link>
          <form action={adminSignOut}>
            <Button type="submit" variant="outline" className="w-full justify-start gap-2">
              <LogOut className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
              {t('signOut')}
            </Button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur sm:px-6">
          <Button
            ref={menuButtonRef}
            type="button"
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setOpen(true)}
            aria-label={t('menuOpen')}
            aria-expanded={open}
            aria-controls="admin-sidebar"
          >
            <Menu className="h-5 w-5" aria-hidden />
          </Button>
          <h1 className="truncate font-headline text-base font-semibold sm:text-lg">
            {tNav(activeKey)}
          </h1>
          <div className="ms-auto flex items-center gap-3">
            <span className="hidden max-w-xs truncate text-sm text-muted-foreground lg:inline">
              {user.name} · {tNav(`roles.${user.role}`)}
            </span>
            <AdminAvatar email={user.email} />
          </div>
        </header>

        <div className="p-4 sm:p-6">{children}</div>

        <AdminFooter />
      </div>
    </div>
  );
}
