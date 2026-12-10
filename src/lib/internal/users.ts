// User roles & permissions (Phase 14). Pure constants + types — safe to import
// from client components (sidebar nav filtering) and server guards alike.
// Owner-confirmed 2026-12-11: Accounts can edit customers; Customer Service
// can create quotations; SMTP settings are super-admin only.

export const USER_ROLES = ['super_admin', 'admin', 'accounts', 'customer_service', 'viewer'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ['invited', 'active', 'disabled'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const PERMISSIONS = [
  'dashboard.view',
  'customers.view',
  'customers.edit',
  'customers.documents',
  'leads.view',
  'leads.edit',
  'leads.convert',
  'requests.view',
  'requests.edit',
  'billing.view',
  'billing.quotations',
  'billing.invoices',
  'billing.payments',
  'billing.credit_notes',
  'reviews.ask',
  'settings.general',
  'settings.billing',
  'settings.mail',
  'settings.notifications',
  'users.manage',
  'audit.view',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ALL: Permission[] = [...PERMISSIONS];

const VIEW_ONLY: Permission[] = [
  'dashboard.view',
  'customers.view',
  'leads.view',
  'requests.view',
  'billing.view',
  'audit.view',
];

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  super_admin: ALL,
  admin: [
    'dashboard.view',
    'customers.view',
    'customers.edit',
    'customers.documents',
    'leads.view',
    'leads.edit',
    'leads.convert',
    'requests.view',
    'requests.edit',
    'billing.view',
    'billing.quotations',
    'billing.invoices',
    'billing.payments',
    'billing.credit_notes',
    'reviews.ask',
    'settings.general',
    'settings.billing',
    'settings.notifications',
    'audit.view',
  ],
  accounts: [
    'dashboard.view',
    'customers.view',
    'customers.edit',
    'customers.documents',
    'leads.view',
    'requests.view',
    'billing.view',
    'billing.quotations',
    'billing.invoices',
    'billing.payments',
    'billing.credit_notes',
    'audit.view',
  ],
  customer_service: [
    'dashboard.view',
    'customers.view',
    'customers.edit',
    'customers.documents',
    'leads.view',
    'leads.edit',
    'leads.convert',
    'requests.view',
    'requests.edit',
    'billing.view',
    'billing.quotations',
    'reviews.ask',
    'audit.view',
  ],
  viewer: VIEW_ONLY,
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export type InternalUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  /** Stored scrypt hash; never sent to client components. */
  passwordHash?: string;
  mustChangePassword: boolean;
  sessionVersion: number;
  lastLoginAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

/** Client-safe user shape (no hash). */
export type UserView = Omit<InternalUser, 'passwordHash'>;

export function toUserView(user: InternalUser): UserView {
  const { passwordHash: _passwordHash, ...view } = user;
  return view;
}
