import { notFound } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { services } from '@/lib/data';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ArrowRight, ChevronRight, ShieldCheck, Languages, Clock } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import React from 'react';
import ServiceOfferings from '@/components/service-offerings';
import ServiceRelated from '@/components/service-related';
import { getSiteSettings } from '@/lib/internal/settings-service';

type Props = {
  params: Promise<{ slug: string; locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Services' });
  unstable_setRequestLocale(locale);
  const service = services.find(s => s.slug === slug);

  if (!service) {
    return {
      title: 'Service Not Found',
    };
  }

  return {
    title: t(service.titleKey),
    description: t(service.descriptionKey),
  };
}

export async function generateStaticParams() {
  return services.map(service => ({
    slug: service.slug,
  }));
}

export default async function ServiceDetailPage({ params }: Props) {
  const { slug, locale } = await params;
  unstable_setRequestLocale(locale);
  const tServices = await getTranslations({ locale, namespace: 'Services' });
  const tGeneral = await getTranslations({ locale, namespace: 'General' });
  const tHeader = await getTranslations({ locale, namespace: 'Header' });
  const settings = await getSiteSettings(locale);
  const service = services.find(s => s.slug === slug);

  if (!service) {
    notFound();
  }

  const isRtl = locale === 'ar';
  const BackIcon = isRtl ? ArrowRight : ArrowLeft;
  const ServiceIcon = service.icon;
  const offerings = (service.subServiceKeys ?? []).map((subKey) => ({
    key: subKey,
    label: tServices(subKey),
  }));
  const previewItems = offerings.slice(0, 3);

  return (
    <div className="relative overflow-hidden">
      <div className="absolute -top-32 -right-32 w-[30rem] h-[30rem] bg-primary/15 dark:bg-primary/10 blur-[80px] rounded-full pointer-events-none" />
      <div className="absolute top-64 -left-40 w-[24rem] h-[24rem] bg-accent/15 dark:bg-accent/10 blur-[80px] rounded-full pointer-events-none" />

      <div className="container py-10 md:py-16 relative">
        {/* Breadcrumbs + back */}
        <nav
          aria-label="Breadcrumb"
          style={{ flexWrap: 'nowrap', whiteSpace: 'nowrap' }}
          className="mb-6 flex w-full max-w-full flex-nowrap items-center gap-1.5 overflow-hidden text-sm text-muted-foreground"
        >
          <Link href="/" className="shrink-0 hover:text-primary transition-colors">{tHeader('home')}</Link>
          <ChevronRight className={`h-4 w-4 shrink-0 ${isRtl ? 'rotate-180' : ''}`} />
          <Link href="/services" className="shrink-0 hover:text-primary transition-colors">{tHeader('services')}</Link>
          <ChevronRight className={`h-4 w-4 shrink-0 ${isRtl ? 'rotate-180' : ''}`} />
          <span className="min-w-0 truncate text-foreground font-medium">{tServices(service.titleKey)}</span>
        </nav>
        <div className="mb-8">
          <Button asChild variant="ghost" size="sm">
            <Link href="/services" className="flex items-center gap-2 text-muted-foreground">
              <BackIcon className="w-4 h-4" />
              {tGeneral('backToServices')}
            </Link>
          </Button>
        </div>

        {/* Split premium hero */}
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left: image + title + details */}
          <div className="lg:col-span-7 space-y-6">
            <div className="relative aspect-video rounded-3xl overflow-hidden shadow-xl border border-border/60 bg-white dark:bg-card group">
              <Image
                src={service.image}
                alt={tServices(service.titleKey)}
                fill
                className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                data-ai-hint={service.dataAiHint}
                priority
                sizes="(max-width: 1024px) 100vw, 60vw"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent pointer-events-none" />
              <div className="absolute bottom-4 left-4 inline-flex items-center gap-2 rounded-full bg-white/90 dark:bg-black/60 backdrop-blur px-4 py-2 text-sm font-semibold shadow">
                <ServiceIcon className="w-4 h-4 text-emerald-800 dark:text-primary" />
                <span className="text-emerald-950 dark:text-white">{tServices(service.titleKey)}</span>
              </div>
            </div>

            <div>
              <span className="inline-block text-[13px] font-bold tracking-widest uppercase text-emerald-800 dark:text-primary bg-primary/10 border border-primary/20 rounded-full px-3 py-1 mb-3">
                {tGeneral('service')}
              </span>
              <h1 className="text-3xl md:text-5xl font-bold font-headline leading-tight">
                {tServices(service.titleKey)}
              </h1>
              <p className="text-base md:text-lg text-muted-foreground mt-4 leading-relaxed">
                {tServices(service.detailsKey)}
              </p>
            </div>
          </div>

          {/* Right: sticky booking card */}
          <aside className="lg:col-span-5">
            <div className="lg:sticky lg:top-24 rounded-3xl border border-border bg-white dark:bg-card p-6 md:p-7 shadow-lg space-y-5">
              <div>
                <h2 className="text-lg font-bold font-headline">{tGeneral('includedTitle')}</h2>
                {previewItems.length > 0 ? (
                  <ul className="mt-3 space-y-2">
                    {previewItems.map((it) => (
                      <li key={it.key} className="flex items-start gap-2.5 text-[15px]">
                        <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-primary mt-0.5 shrink-0" />
                        <span className="text-foreground/90">{it.label}</span>
                      </li>
                    ))}
                    {offerings.length > 3 && (
                      <li className="text-sm text-muted-foreground">
                        +{offerings.length - 3} more below
                      </li>
                    )}
                  </ul>
                ) : (
                  <p className="mt-2 text-[15px] text-muted-foreground">{tServices(service.descriptionKey)}</p>
                )}
              </div>

              <div className="space-y-3">
                <Button asChild size="lg" className="w-full rounded-full text-base shadow-[0_8px_24px_hsl(160_84%_28%/0.30)] min-h-[52px]">
                  <Link href={`/booking?service=${service.slug}`}>{tGeneral('bookThisService')}</Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="w-full rounded-full min-h-[52px]">
                  <a href={settings.whatsapp} target="_blank" rel="noopener noreferrer">
                    {tHeader('whatsApp')}
                  </a>
                </Button>
              </div>

              <div className="flex items-center justify-center gap-4 pt-1 text-[13px] text-muted-foreground">
                <span className="inline-flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-primary" /> Lic. 1653193</span>
                <span className="inline-flex items-center gap-1"><Languages className="w-3.5 h-3.5" /> EN + AR</span>
                <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> 4h reply</span>
              </div>
              <p className="text-center text-xs text-muted-foreground">{tGeneral('trustNote')}</p>
            </div>
          </aside>
        </div>

        {/* Offerings */}
        <section className="mt-12 md:mt-16">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl md:text-3xl font-bold font-headline text-emerald-950 dark:text-primary">
                {tGeneral('ourOfferings')}
              </h2>
              <p className="text-muted-foreground mt-1">Tap any item to book it directly.</p>
            </div>
          </div>
          <ServiceOfferings
            slug={service.slug}
            items={offerings}
            bookLabel={tGeneral('bookItem')}
            emptyTitle={tGeneral('customQuote')}
            emptyDesc={tGeneral('customQuoteDesc')}
            bookServiceLabel={tGeneral('bookThisService')}
          />
        </section>

        {/* Trust + CTA band */}
        <section className="mt-12 md:mt-16 rounded-3xl border border-primary/20 bg-white dark:bg-card p-6 md:p-10 shadow-md text-center relative overflow-hidden">
          <div className="absolute inset-0 -z-0 bg-gradient-to-r from-primary/[0.07] via-accent/[0.07] to-primary/[0.07] pointer-events-none" />
          <div className="relative">
            <h2 className="text-2xl md:text-3xl font-bold font-headline">Ready to book {tServices(service.titleKey)}?</h2>
            <p className="text-muted-foreground mt-2 max-w-xl mx-auto">{tGeneral('trustNote')}</p>
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button asChild size="lg" className="rounded-full px-8 min-h-[52px]">
                <Link href={`/booking?service=${service.slug}`}>{tGeneral('bookThisService')}</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full px-8 min-h-[52px]">
                <a href={settings.whatsapp} target="_blank" rel="noopener noreferrer">
                  {tHeader('whatsApp')}
                </a>
              </Button>
            </div>
          </div>
        </section>

        <ServiceRelated currentSlug={service.slug} locale={locale} />
      </div>
    </div>
  );
}
