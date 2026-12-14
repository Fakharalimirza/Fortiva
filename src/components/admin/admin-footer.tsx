'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { ExternalLink } from 'lucide-react';
import { useSiteSettings } from '@/components/site-settings-provider';

// Slim footer for the admin area; the public site footer is not rendered here.
export function AdminFooter() {
  const t = useTranslations('Admin.footer');
  const locale = useLocale();
  const settings = useSiteSettings();

  return (
    <footer className="border-t px-4 py-4 sm:px-6">
      <div className="flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>{t('copyright', { year: new Date().getFullYear(), name: settings.companyName.replace(/\.\s*$/, '') })}</p>
        <div className="flex flex-wrap items-center gap-3">
          <span>{t('internalOnly')}</span>
          <span aria-hidden>·</span>
          <Link
            href={`/${locale}`}
            className="inline-flex items-center gap-1 font-medium text-foreground transition-colors hover:text-primary"
          >
            {t('viewWebsite')}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      </div>
    </footer>
  );
}
