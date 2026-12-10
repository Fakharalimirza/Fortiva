'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2, Plus, ShieldCheck, UserX, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  inviteUserAction,
  setUserRoleAction,
  setUserStatusAction,
  adminResetPasswordAction,
  type UsersActionState,
} from '@/app/[locale]/admin/(panel)/users/actions';
import { USER_ROLES, type UserRole, type UserView } from '@/lib/internal/users';
import { formatAdminDate } from './admin-utils';

const IDLE: UsersActionState = { status: 'idle' };

function useRefresh(state: UsersActionState) {
  const router = useRouter();
  const handled = useRef<UsersActionState | null>(null);
  useEffect(() => {
    if (state.status === 'success' && handled.current !== state) {
      handled.current = state;
      router.refresh();
    }
  }, [state, router]);
}

function InviteForm() {
  const t = useTranslations('Admin.users');
  const locale = useLocale();
  const [state, action, pending] = useActionState(inviteUserAction, IDLE);
  useRefresh(state);
  return (
    <form action={action} className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <h2 className="font-headline font-semibold sm:col-span-2">{t('inviteTitle')}</h2>
      <div className="space-y-1.5">
        <Label htmlFor="invite-name">{t('name')}</Label>
        <Input id="invite-name" name="name" required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="invite-email">{t('email')}</Label>
        <Input id="invite-email" name="email" type="email" dir="ltr" required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="invite-role">{t('role')}</Label>
        <select id="invite-role" name="role" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" defaultValue="customer_service">
          {USER_ROLES.map((role) => (
            <option key={role} value={role}>{t(`roles.${role}`)}</option>
          ))}
        </select>
      </div>
      <div className="flex items-end gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
          {t('invite')}
        </Button>
        {state.status === 'success' && <span className="text-sm text-emerald-600">{t('invited')}</span>}
        {state.status === 'error' && <span className="text-sm text-destructive">{t(`errors.${state.reason}`)}</span>}
      </div>
    </form>
  );
}

function RoleForm({ user }: { user: UserView }) {
  const t = useTranslations('Admin.users');
  const [state, action, pending] = useActionState(setUserRoleAction, IDLE);
  useRefresh(state);
  const [role, setRole] = useState<UserRole>(user.role);
  return (
    <form action={action} className="flex items-center gap-1.5">
      <input type="hidden" name="userId" value={user.id} />
      <select
        name="role"
        aria-label={t('role')}
        value={role}
        onChange={(e) => setRole(e.target.value as UserRole)}
        className="h-9 rounded-md border border-input bg-background px-2 text-sm"
      >
        {USER_ROLES.map((r) => (
          <option key={r} value={r}>{t(`roles.${r}`)}</option>
        ))}
      </select>
      <Button type="submit" variant="outline" size="sm" disabled={pending || role === user.role}>
        {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
        {t('saveRole')}
      </Button>
      {state.status === 'error' && <span className="text-xs text-destructive">{t(`errors.${state.reason}`)}</span>}
    </form>
  );
}

function StatusToggle({ user }: { user: UserView }) {
  const t = useTranslations('Admin.users');
  const [state, action, pending] = useActionState(setUserStatusAction, IDLE);
  useRefresh(state);
  if (user.status === 'invited') return <span className="text-sm text-muted-foreground">—</span>;
  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="userId" value={user.id} />
      <input type="hidden" name="status" value={user.status === 'disabled' ? 'active' : 'disabled'} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {pending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
        ) : user.status === 'disabled' ? (
          <UserCheck className="h-3.5 w-3.5" aria-hidden />
        ) : (
          <UserX className="h-3.5 w-3.5" aria-hidden />
        )}
        {user.status === 'disabled' ? t('enable') : t('disable')}
      </Button>
      {state.status === 'error' && <span className="text-xs text-destructive">{t(`errors.${state.reason}`)}</span>}
    </form>
  );
}

function ResetButton({ user }: { user: UserView }) {
  const t = useTranslations('Admin.users');
  const locale = useLocale();
  const [state, action, pending] = useActionState(adminResetPasswordAction, IDLE);
  useRefresh(state);
  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="userId" value={user.id} />
      <input type="hidden" name="locale" value={locale} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending}>
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <KeyRound className="h-3.5 w-3.5" aria-hidden />}
        {t('resetPassword')}
      </Button>
      {state.status === 'success' && <span className="text-xs text-emerald-600">{t('resetSent')}</span>}
      {state.status === 'error' && <span className="text-xs text-destructive">{t(`errors.${state.reason}`)}</span>}
    </form>
  );
}

const STATUS_STYLES: Record<string, string> = {
  active: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  invited: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  disabled: 'border-muted-foreground/30 text-muted-foreground line-through',
};

export function AdminUsersManager({ users, currentUserId }: { users: UserView[]; currentUserId: string }) {
  const t = useTranslations('Admin.users');
  const locale = useLocale();
  return (
    <div className="space-y-6">
      <InviteForm />
      <section className="overflow-hidden rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="text-start">{t('name')}</TableHead>
              <TableHead className="text-start">{t('email')}</TableHead>
              <TableHead className="text-start">{t('role')}</TableHead>
              <TableHead className="text-start">{t('status')}</TableHead>
              <TableHead className="hidden text-start md:table-cell">{t('lastLogin')}</TableHead>
              <TableHead className="text-start">{t('actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                  {t('empty')}
                </TableCell>
              </TableRow>
            ) : (
              users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="font-medium">
                    {user.name}
                    {user.id === currentUserId && (
                      <span className="ms-2 inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> {t('you')}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground" dir="ltr">{user.email}</TableCell>
                  <TableCell><RoleForm user={user} /></TableCell>
                  <TableCell>
                    <Badge variant="outline" className={STATUS_STYLES[user.status]}>
                      {t(`statuses.${user.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground md:table-cell">
                    {user.lastLoginAt ? formatAdminDate(user.lastLoginAt, locale) : '—'}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusToggle user={user} />
                      <ResetButton user={user} />
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
