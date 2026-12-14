// Pure helpers shared by the admin list views: search, filter options, sorting,
// pagination and date display. No React imports, so the logic can be run directly.

export const ADMIN_PAGE_SIZE = 8;

/** Case-insensitive substring match: true when the query is empty or any field contains it. */
export function matchesQuery(
  fields: ReadonlyArray<string | null | undefined>,
  query: string,
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return fields.some((field) => (field ?? '').toLowerCase().includes(needle));
}

/** Newest first. `createdAt` values are ISO strings, so plain string order is chronological. */
export function newestFirst<T extends { createdAt: string }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    if (a.createdAt === b.createdAt) return 0;
    return a.createdAt < b.createdAt ? 1 : -1;
  });
}

/** Sorted list of distinct non-empty values, used to build filter options from the data. */
export function distinctValues(values: ReadonlyArray<string | null | undefined>): string[] {
  const seen = new Set<string>();
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed) seen.add(trimmed);
  }
  return Array.from(seen).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** Slices rows for the requested page; the page number is clamped to the available pages. */
export function paginate<T>(rows: readonly T[], requestedPage: number) {
  const pageCount = Math.max(1, Math.ceil(rows.length / ADMIN_PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.floor(requestedPage) || 1), pageCount);
  const start = (page - 1) * ADMIN_PAGE_SIZE;
  return { rows: rows.slice(start, start + ADMIN_PAGE_SIZE), page, pageCount };
}

/**
 * Formats an ISO date for the admin tables in Dubai time.
 * Only call this while rendering on the server, so server and browser never
 * produce different text for the same page.
 */
/** True when the ISO date/datetime falls inside [from, to] (YYYY-MM-DD, inclusive). */
export function inDateRange(iso: string | undefined, from: string, to: string): boolean {
  if (!iso) return false;
  const day = iso.slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

/** Billing money display (integer fils → "AED 1,102.50", Latin numerals). Safe for server + client. */
export function formatAed(fils: number): string {
  const sign = fils < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(fils));
  const whole = Math.floor(abs / 100).toLocaleString('en-US');
  return `${sign}AED ${whole}.${String(abs % 100).padStart(2, '0')}`;
}

export function formatAdminDate(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Dubai',
  }).format(date);
}

/**
 * Server actions return snake_case reason codes (`missing_seller_trn`), while the
 * `AdminBilling.messages` translation keys are camelCase (`missingSellerTrn`).
 * Without this mapping every multi-word reason fell back to "Something went wrong".
 */
export function billingMessageKey(reason: string): string {
  return `messages.${reason.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase())}`;
}
