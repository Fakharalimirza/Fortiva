import Link from 'next/link';
import { useLocale } from 'next-intl';
import { useSiteSettings } from '@/components/site-settings-provider';
import { cn } from '@/lib/utils';

// Dynamic text/logo wordmark (Phase 10). When an admin uploads a logo it is
// rendered instead of the placeholder "F" tile; the company name comes from
// settings so a rename updates every surface at once.
export default function SiteWordmark({
  onClick,
  className,
  compact = false,
}: {
  onClick?: () => void;
  className?: string;
  compact?: boolean;
}) {
  const locale = useLocale();
  const isAr = locale === 'ar';
  const settings = useSiteSettings();
  const accentLetter = (settings.shortName || settings.companyNameEn || 'F').trim().charAt(0).toUpperCase() || 'F';

  return (
    <Link
      href="/"
      onClick={onClick}
      aria-label={settings.companyName}
      className={cn('flex items-center gap-2.5 font-headline', className)}
    >
      {settings.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={settings.logoUrl}
          alt={settings.companyName}
          className="h-9 w-auto max-w-[140px] shrink-0 object-contain"
        />
      ) : (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground text-xl font-extrabold shadow-sm">
          {accentLetter}
        </span>
      )}
      <span className="flex flex-col leading-none">
        <span className={cn('font-extrabold tracking-wide text-foreground', compact ? 'text-lg' : 'text-xl')}>
          {isAr ? settings.shortName : settings.shortName.toUpperCase()}
        </span>
        {!compact && (
          <span className="text-[11px] font-body font-medium text-muted-foreground">
            {isAr ? settings.tagline || 'لخدمات متابعة المعاملات' : settings.tagline || 'Documents Clearing Services'}
          </span>
        )}
      </span>
    </Link>
  );
}
