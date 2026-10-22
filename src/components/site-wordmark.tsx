import Link from 'next/link';
import { useLocale } from 'next-intl';
import { SITE } from '@/lib/site';
import { cn } from '@/lib/utils';

// Generic text wordmark placeholder until the final Fortiva logo is supplied.
// Swap the inner content with <Image> logos when ready — all usages update at once.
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
  return (
    <Link
      href="/"
      onClick={onClick}
      aria-label={SITE.name}
      className={cn('flex items-center gap-2.5 font-headline', className)}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground text-xl font-extrabold shadow-sm">
        F
      </span>
      <span className="flex flex-col leading-none">
        <span className={cn('font-extrabold tracking-wide text-foreground', compact ? 'text-lg' : 'text-xl')}>
          {isAr ? 'فورتيفا' : 'FORTIVA'}
        </span>
        {!compact && (
          <span className="text-[11px] font-body font-medium text-muted-foreground">
            {isAr ? 'لخدمات متابعة المعاملات' : 'Documents Clearing Services'}
          </span>
        )}
      </span>
    </Link>
  );
}
