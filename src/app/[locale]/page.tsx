import Image from 'next/image';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { services } from '@/lib/data';
import { Users, DollarSign, Clock, LifeBuoy, Sparkles } from 'lucide-react';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import HeroParticles from '@/components/hero-particles';
import MobileHero from '@/components/mobile-hero';
import TiltCard from '@/components/tilt-card';
import MagneticButton from '@/components/magnetic-button';
import ScrollProgress from '@/components/scroll-progress';
import { TrustStrip } from '@/components/counter';
import HeroParallax from '@/components/home/hero-parallax';
import HomeTestimonials from '@/components/home/home-testimonials';
import RevealObserver from '@/components/reveal-observer';
import { RotatingWord, Typewriter, HeroStats, TickerInner } from '@/components/hero-motion';

/*
 * Home page is a Server Component: all static markup and translations are rendered
 * on the server and ship no JavaScript. Only the interactive islands imported above
 * (hero effects, parallax shell, carousel, counters) hydrate in the browser.
 */

const whyChooseUsKeys = ['experienced', 'affordable', 'reliable', 'support'] as const;
const testimonialKeys = ['ahmed', 'fatima', 'john'] as const;

const whyChooseUsIcons: Record<typeof whyChooseUsKeys[number], React.ElementType> = {
  experienced: Users,
  affordable: DollarSign,
  reliable: Clock,
  support: LifeBuoy,
};

function KineticTitle({ text }: { text: string }) {
  const words = text.split(" ");
  return (
    <span className="inline-block">
      {words.map((w, i) => (
        <span key={i} className="inline-block mr-[0.28em] last:mr-0">
          {w}
        </span>
      ))}
    </span>
  );
}

function FloatingPills({ pills }: { pills: { slug: string; word: string; icon: React.ElementType; pos: string; hide: string; dur: number }[] }) {
  return (
    <div className="absolute inset-0 z-[5] pointer-events-none" aria-hidden={false}>
      {pills.map((p, i) => (
        <div key={p.slug} className={`absolute pill-float ${p.pos} ${p.hide}`} style={{ '--fx': i % 2 ? '8px' : '-8px', '--fd': `${p.dur}s` } as React.CSSProperties}>
          <Link
            href={`/services/${p.slug}`}
            className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-[#0B1120]/55 border border-white/25 px-3 py-1.5 text-xs font-semibold text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
          >
            <p.icon className="w-3.5 h-3.5 text-accent" />
            {p.word}
          </Link>
        </div>
      ))}
    </div>
  );
}

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  unstable_setRequestLocale(locale);
  const tHome = await getTranslations({ locale, namespace: 'Home' });
  const tServices = await getTranslations({ locale, namespace: 'Services' });
  const tGeneral = await getTranslations({ locale, namespace: 'General' });

  const heroWords = tHome.raw('heroWords') as unknown as string[];
  const testimonials = testimonialKeys.map((k) => ({
    name: tHome(`testimonials.${k}.name`),
    title: tHome(`testimonials.${k}.title`),
    quote: tHome(`testimonials.${k}.quote`),
  }));
  const heroTickerTitles = [...services.map((s) => tServices(`${s.slug}.title`)), ...services.map((s) => tServices(`${s.slug}.title`))];
  const pillSlots = [
    { pos: 'top-[13%] left-[5%]', hide: '', dur: 5 },
    { pos: 'top-[17%] right-[6%]', hide: '', dur: 6 },
    { pos: 'bottom-[28%] left-[4%]', hide: 'hidden sm:flex', dur: 7 },
    { pos: 'bottom-[32%] right-[4%]', hide: 'hidden sm:flex', dur: 5.5 },
    { pos: 'top-[44%] left-[2%]', hide: 'hidden lg:flex', dur: 6.5 },
    { pos: 'top-[48%] right-[2%]', hide: 'hidden lg:flex', dur: 7.5 },
  ];
  const floatingPills = services.map((s, i) => ({
    slug: s.slug,
    word: heroWords[i % heroWords.length],
    icon: s.icon,
    ...pillSlots[i % pillSlots.length],
  }));

  return (
    <div className="flex flex-col">
      <ScrollProgress />
      <RevealObserver />
      {/* Mobile + tablet hero (< lg) */}
      <MobileHero />
      {/* Desktop hero (lg+) */}
      <HeroParallax
        className="relative h-[calc(100vh-5rem)] min-h-[540px] w-full hidden lg:flex items-center justify-center text-center text-white overflow-hidden"
        background={
          /* Ken Burns fallback: slow zoom works on touch with no hover needed */
          <div className="absolute inset-0 ken-burns">
            <Image
              src="/Images/service-placeholder.svg"
              alt="Fortiva Documents Clearing Services"
              fill
              className="object-cover"
              priority
              fetchPriority="high"
              sizes="100vw"
              data-ai-hint="documents office"
            />
          </div>
        }
      >
        <div className="absolute inset-0 bg-black/55 dark:bg-black/45" />
        <div className="absolute inset-0 opacity-50" style={{ backgroundImage: "radial-gradient(600px 300px at 30% 20%, hsl(var(--primary)/0.22), transparent 60%), radial-gradient(700px 400px at 80% 80%, hsl(var(--accent)/0.18), transparent 65%)" }} />
        <div className="absolute inset-0">
          <HeroParticles />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/45 to-transparent" />
        {/* floating blobs – stronger in light so they survive bright hero overlay */}
        <div aria-hidden className="absolute -top-12 -left-16 w-72 h-72 rounded-full bg-primary/30 dark:bg-primary/20 blur-[70px] pointer-events-none" />
        <div aria-hidden className="absolute -bottom-20 -right-10 w-[28rem] h-[28rem] rounded-full bg-accent/30 dark:bg-accent/20 blur-[80px] pointer-events-none" />
        <FloatingPills pills={floatingPills} />
        <div className="relative z-10 max-w-4xl mx-auto px-4 pb-14 flex flex-col items-center gap-2.5 md:gap-3.5">
          <div className="hero-in inline-flex items-center gap-2 bg-white/10 backdrop-blur-md border border-white/20 rounded-full px-4 py-1.5 text-xs md:text-sm">
            <Sparkles className="w-4 h-4 text-primary" /> {locale === 'ar' ? 'تخليص معاملات مرخص • دبي' : 'Licensed Documents Clearing • Dubai'}
          </div>
          <h1 className="text-sheen text-[clamp(2rem,8vw,4.5rem)] font-bold font-headline leading-tight drop-shadow-[0_2px_18px_rgba(0,0,0,0.35)]">
            <KineticTitle key={tHome('heroTitle')} text={tHome('heroTitle')} />
          </h1>
          <div className="hero-in" style={{ animationDelay: '0.3s' }}>
            <span className="inline-block rounded-full bg-accent/20 border border-accent/40 px-5 py-1.5 shadow-[0_0_28px_hsl(var(--accent)/0.35)] text-2xl md:text-4xl font-bold font-headline">
              <RotatingWord words={heroWords} />
            </span>
          </div>
          <p className="text-sm md:text-lg max-w-xl text-white/90 min-h-[3.5em] md:min-h-[3em]">
            <Typewriter key={tHome('heroSubtitle')} text={tHome('heroSubtitle')} />
          </p>
          <div className="hero-in" style={{ animationDelay: '0.45s' }}>
            <MagneticButton>
              <Button asChild size="lg" className="pulse-ring relative rounded-full px-8 py-6 text-base shadow-[0_8px_30px_hsl(var(--primary)/0.45)] shimmer">
                <Link href="/booking">{tHome('heroButton')}</Link>
              </Button>
            </MagneticButton>
          </div>
          <HeroStats items={tHome.raw('heroChips') as unknown as { value: number; suffix: string; label: string }[]} />
        </div>
        <div className="absolute bottom-0 inset-x-0 z-10 bg-primary/95 backdrop-blur text-primary-foreground overflow-hidden">
          <TickerInner row={heroTickerTitles} />
        </div>
      </HeroParallax>
      <TrustStrip />

      {/* Services Overview */}
      <section id="services" className="py-16 md:py-24 relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-transparent via-primary/[0.08] dark:via-primary/[0.04] to-transparent pointer-events-none" />
        <div className="container">
          <div className="reveal text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold font-headline text-primary">{tHome('servicesTitle')}</h2>
            <p className="text-lg text-muted-foreground mt-2 max-w-2xl mx-auto">{tHome('servicesSubtitle')}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-8" style={{ perspective: 1200 }}>
            {services.map((service, i) => (
              <div key={service.slug} className="reveal w-full sm:basis-[calc(50%-1rem)] lg:basis-[calc(33.333%-1.34rem)]" style={{ transitionDelay: `${(i % 3) * 0.12}s` }}>
                <TiltCard className="h-full">
                  <Card className="text-center glow-border bg-white dark:bg-card h-full flex flex-col overflow-hidden shadow-sm active:border-primary/40">
                    <CardHeader>
                      <div className="float-y mx-auto bg-primary/15 text-primary dark:bg-primary/10 dark:text-primary border border-primary/20 rounded-full p-4 w-fit mb-4">
                        <service.icon className="w-8 h-8" />
                      </div>
                      <CardTitle className="font-headline">{tServices(`${service.slug}.title`)}</CardTitle>
                    </CardHeader>
                    <CardContent className="flex-grow flex flex-col justify-between">
                      <p className="text-muted-foreground mb-4">{tServices(`${service.slug}.description`)}</p>
                      <Button asChild variant="outline" className="rounded-full">
                        <Link href={`/services/${service.slug}`}>{tGeneral('viewDetails')}</Link>
                      </Button>
                    </CardContent>
                  </Card>
                </TiltCard>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why Choose Us */}
      <section className="py-16 md:py-24 bg-white dark:bg-card/50 border-y border-primary/10 relative overflow-hidden">
        <div className="absolute -top-24 right-0 w-96 h-96 bg-accent/25 dark:bg-accent/10 blur-[70px] rounded-full pointer-events-none" />
        <div className="container relative">
          <div className="reveal text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold font-headline text-primary">{tHome('whyChooseUsTitle')}</h2>
            <p className="text-lg text-muted-foreground mt-2">{tHome('whyChooseUsSubtitle')}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {whyChooseUsKeys.map((itemKey, i) => {
              const Icon = whyChooseUsIcons[itemKey];
              return (
                <div key={itemKey} style={{ transitionDelay: `${i * 0.08}s` }} className="reveal flex flex-col items-center text-center p-6 rounded-2xl bg-white dark:bg-background/60 backdrop-blur border border-border shadow-sm hover:border-primary/40 hover:shadow-[0_8px_30px_hsl(160_84%_28%/0.15)] transition-all duration-300">
                  <div className="float-y bg-accent/25 text-accent dark:bg-accent/20 border border-accent/30 p-4 rounded-full mb-4" style={{ animationDuration: `${3 + i * 0.3}s` }}>
                    <Icon className="w-8 h-8" />
                  </div>
                  <h3 className="text-xl font-semibold mb-2">{tHome(`whyChooseUsItems.${itemKey}.title`)}</h3>
                  <p className="text-muted-foreground">{tHome(`whyChooseUsItems.${itemKey}.description`)}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="py-16 md:py-24 relative">
        <div className="container">
          <div className="reveal text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold font-headline text-primary">{tHome('testimonialsTitle')}</h2>
            <p className="text-lg text-muted-foreground mt-2">{tHome('testimonialsSubtitle')}</p>
          </div>
          <HomeTestimonials items={testimonials} />
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 text-[#F3E3C3] relative overflow-hidden border-y border-[#E2C08D]/30">
        <div className="absolute inset-0 bg-gradient-to-r from-[#070B14] via-[#1C2A4A] to-[#070B14]" />
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)", backgroundSize: "22px 22px" }} />
        <div className="container text-center relative">
          <h2 className="reveal text-3xl font-bold font-headline mb-4">{tHome('ctaTitle')}</h2>
          <p style={{ transitionDelay: '0.1s' }} className="reveal text-lg mb-8 max-w-2xl mx-auto opacity-95">{tHome('ctaSubtitle')}</p>
          <MagneticButton>
            <Button asChild size="lg" className="lux-off rounded-full px-8 text-[#0B1120] [background-image:var(--lux-gold)] shadow-[0_8px_24px_rgba(226,192,141,0.35)]">
              <Link href="/booking">{tHome('ctaButton')}</Link>
            </Button>
          </MagneticButton>
        </div>
      </section>
    </div>
  );
}
