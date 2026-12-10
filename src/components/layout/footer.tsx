'use client';

import Link from 'next/link';
import { Phone, Mail, MapPin } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { motion } from 'framer-motion';
import SiteWordmark from '@/components/site-wordmark';
import { useSiteSettings } from '@/components/site-settings-provider';
import { isAdminPath } from '@/lib/admin-routes';

const quickLinks = [
  { href: '/', labelKey: 'home' },
  { href: '/services', labelKey: 'services' },
  { href: '/track', labelKey: 'track' },
  { href: '/about', labelKey: 'about' },
  { href: '/contact', labelKey: 'contact' },
  { href: '/booking', labelKey: 'bookNow' },
  { href: '/privacy-policy', labelKey: 'privacyPolicy' },
] as const;

export default function Footer() {
  const pathname = usePathname();
  const t = useTranslations('Footer');
  const tHeader = useTranslations('Header');
  const settings = useSiteSettings();

  if (isAdminPath(pathname)) {
    return null;
  }


  const getTranslation = (key: string) => {
    if (key === 'privacyPolicy') {
      return t('privacyPolicy');
    }
    return tHeader(key as any);
  };

  return (
    <footer className="bg-card border-t text-muted-foreground text-sm relative overflow-hidden print:hidden">
      <motion.div
        className="absolute top-0 left-0 right-0 h-6 -mt-6 overflow-hidden pointer-events-none"
        aria-hidden
        initial={{ scaleX: 1 }}
        whileInView={{ scaleX: [1, 1.02, 1] }}
        viewport={{ once: false, amount: 0.5 }}
        transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
        style={{ originX: 0.5 }}
      >
        <svg viewBox="0 0 1200 24" preserveAspectRatio="none" className="w-full h-full">
          <path d="M0,12 C 150,0 350,24 600,12 C 850,0 1050,24 1200,12 L1200,24 L0,24 Z" className="fill-card" />
        </svg>
      </motion.div>
      <div className="absolute inset-0 pointer-events-none opacity-[0.04]" style={{ backgroundImage: "radial-gradient(circle at 1px 1px, hsl(var(--primary)) 1px, transparent 0)", backgroundSize: "22px 22px" }} />
      <div className="container max-w-screen-xl mx-auto py-12 px-4 sm:px-6 lg:px-8 relative">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 text-start">
          {/* About */}
          <div className="space-y-6 text-start">
            <SiteWordmark />
            <p>
              {t('about')}
            </p>
          </div>

          {/* Quick Links */}
          <div className="space-y-4 text-start">
            <h3 className="text-lg font-semibold text-foreground">{t('quickLinks')}</h3>
            <ul className="space-y-2">
              {quickLinks.map(link => (
                <li key={link.href}>
                  <Link href={link.href} className="hover:text-primary transition-colors">
                    {getTranslation(link.labelKey)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact Info */}
          <div className="space-y-4 text-start">
            <h3 className="text-lg font-semibold text-foreground">{t('contactUs')}</h3>
            <ul className="space-y-3">
              <li className="flex items-start gap-3">
                <MapPin className="h-5 w-5 mt-1 shrink-0" />
                <a
                  href={settings.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-primary transition-colors"
                >
                  {settings.address}
                </a>
              </li>
              <li className="flex items-center gap-3">
                <Mail className="h-5 w-5 shrink-0" />
                <a href={`mailto:${settings.email}`} className="hover:text-primary transition-colors">
                  <span dir="ltr">{settings.email}</span>
                </a>
              </li>
              <li className="flex items-center gap-3">
                <Phone className="h-5 w-5 shrink-0" />
                <a href={settings.phoneHref} className="hover:text-primary transition-colors">
                  <span className="tracking-wider" dir="ltr">{settings.phone}</span>
                </a>
              </li>
            </ul>
          </div>

          {/* Office Hours + Socials */}
          <div className="space-y-4 text-start">
            <h3 className="text-lg font-semibold text-foreground">{t('officeHours')}</h3>
            <ul className="space-y-2">
              <li>
                <strong>{t('hours.mon_fri')}</strong> {settings.hours.monFri}
              </li>
              <li>
                <strong>{t('hours.sat')}</strong> {settings.hours.sat}
              </li>
              <li>
                <strong>{t('hours.sun')}</strong> {settings.hours.sun}
              </li>
            </ul>
            {settings.socials.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {settings.socials.map((social) => (
                  <a
                    key={social.key}
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border border-border px-3 py-1 text-xs font-semibold transition-colors hover:border-primary hover:text-primary"
                  >
                    {social.label}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-10 border-t pt-6 text-center text-xs">
          <p>{t('copyright', { year: new Date().getFullYear() })}</p>
        </div>
      </div>
    </footer>
  );
}
