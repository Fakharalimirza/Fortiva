"use client";
import Image from 'next/image';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, type CarouselApi } from '@/components/ui/carousel';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { services } from '@/lib/data';
import { Users, DollarSign, Clock, LifeBuoy, Sparkles } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { motion, useScroll, useTransform } from 'framer-motion';
import { useEffect, useState, useRef } from 'react';
import HeroParticles from '@/components/hero-particles';
import MobileHero from '@/components/mobile-hero';
import TiltCard from '@/components/tilt-card';
import MagneticButton from '@/components/magnetic-button';
import ScrollProgress from '@/components/scroll-progress';
import { TrustStrip } from '@/components/counter';

const whyChooseUsKeys = ['experienced', 'affordable', 'reliable', 'support'] as const;
const testimonialKeys = ['ahmed', 'fatima', 'john'] as const;

const whyChooseUsIcons: Record<typeof whyChooseUsKeys[number], React.ElementType> = {
  experienced: Users,
  affordable: DollarSign,
  reliable: Clock,
  support: LifeBuoy,
};

const containerVariant = { hidden: {}, show: { transition: { staggerChildren: 0.12 } } } as const;
const cardVariant = { hidden: { opacity: 0, y: 28 }, show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: "easeOut" } } } as const;

function KineticTitle({ text }: { text: string }) {
  const words = text.split(" ");
  return (
    <motion.span
      initial="hidden"
      animate="show"
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.3 } } }}
      className="inline-block"
    >
      {words.map((w, i) => (
        <motion.span
          key={i}
          variants={{ hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.45 } } }}
          className="inline-block mr-[0.28em] last:mr-0"
        >
          {w}
        </motion.span>
      ))}
    </motion.span>
  );
}

import { RotatingWord, Typewriter, HeroStats, TickerInner } from '@/components/hero-motion';

function FloatingPills({ pills }: { pills: { slug: string; word: string; icon: React.ElementType; pos: string; hide: string; dur: number }[] }) {
  return (
    <div className="absolute inset-0 z-[5] pointer-events-none" aria-hidden={false}>
      {pills.map((p, i) => (
        <motion.div key={p.slug} className={`absolute ${p.pos} ${p.hide}`} animate={{ y: [0, -10, 0], x: [0, i % 2 ? 8 : -8, 0] }} transition={{ duration: p.dur, repeat: Infinity, ease: 'easeInOut' }}>
          <Link
            href={`/services/${p.slug}`}
            className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/25 px-3 py-1.5 text-xs font-semibold text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
          >
            <p.icon className="w-3.5 h-3.5 text-accent" />
            {p.word}
          </Link>
        </motion.div>
      ))}
    </div>
  );
}

export default function Home() {
  const locale = useLocale();
  const tHome = useTranslations('Home');
  const tServices = useTranslations('Services');
  const tGeneral = useTranslations('General');
  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const heroY = useTransform(scrollYProgress, [0, 1], ["0%", "18%"]);
  const heroScale = useTransform(scrollYProgress, [0, 1], [1, 1.08]);
  const heroOpacity = useTransform(scrollYProgress, [0, 1], [1, 0.86]);
  const [carouselApi, setCarouselApi] = useState<CarouselApi | undefined>();
  const [marqueePaused, setMarqueePaused] = useState(false);
  useEffect(() => {
    if (!carouselApi) return;
    const id = setInterval(() => carouselApi.scrollNext(), 3800);
    return () => clearInterval(id);
  }, [carouselApi]);
  // pause marquee on touch, resume after delay
  useEffect(() => {
    if (!marqueePaused) return;
    const t = setTimeout(() => setMarqueePaused(false), 1600);
    return () => clearTimeout(t);
  }, [marqueePaused]);

  const heroWords = tHome.raw('heroWords') as unknown as string[];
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
      {/* Mobile + tablet hero (< lg) */}
      <MobileHero />
      {/* Desktop hero (lg+) */}
      <motion.section
        ref={heroRef}
        className="relative h-[calc(100vh-5rem)] min-h-[540px] w-full hidden lg:flex items-center justify-center text-center text-white overflow-hidden"
        style={{ opacity: heroOpacity }}
      >
        <motion.div className="absolute inset-0" style={{ y: heroY, scale: heroScale }}>
          {/* Ken Burns fallback: slow zoom works on touch with no hover needed */}
          <motion.div
            className="absolute inset-0"
            animate={{ scale: [1, 1.06, 1] }}
            transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
          >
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
          </motion.div>
        </motion.div>
        <div className="absolute inset-0 bg-black/55 dark:bg-black/45" />
        <motion.div className="absolute inset-0 opacity-50" animate={{ backgroundPosition: ["0% 0%", "100% 0%"] }} transition={{ duration: 12, repeat: Infinity, ease: "linear" }} style={{ backgroundImage: "radial-gradient(600px 300px at 30% 20%, hsl(var(--primary)/0.22), transparent 60%), radial-gradient(700px 400px at 80% 80%, hsl(var(--accent)/0.18), transparent 65%)" }} />
        <div className="absolute inset-0">
          <HeroParticles />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/45 to-transparent" />
        {/* floating blobs – stronger in light so they survive bright hero overlay */}
        <motion.div aria-hidden className="absolute -top-12 -left-16 w-72 h-72 rounded-full bg-primary/30 dark:bg-primary/20 blur-[70px] pointer-events-none" animate={{ x: [0, 18, 0], y: [0, -12, 0] }} transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }} />
        <motion.div aria-hidden className="absolute -bottom-20 -right-10 w-[28rem] h-[28rem] rounded-full bg-accent/30 dark:bg-accent/20 blur-[80px] pointer-events-none" animate={{ x: [0, -14, 0], y: [0, 10, 0] }} transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }} />
        <FloatingPills pills={floatingPills} />
        <div className="relative z-10 max-w-4xl mx-auto px-4 pb-14 flex flex-col items-center gap-2.5 md:gap-3.5">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md border border-white/20 rounded-full px-4 py-1.5 text-xs md:text-sm">
            <Sparkles className="w-4 h-4 text-primary" /> {locale === 'ar' ? 'تخليص معاملات مرخص • دبي' : 'Licensed Documents Clearing • Dubai'}
          </motion.div>
          <motion.h1 className="text-sheen text-[clamp(2rem,8vw,4.5rem)] font-bold font-headline leading-tight drop-shadow-[0_2px_18px_rgba(0,0,0,0.35)]">
            <KineticTitle key={tHome('heroTitle')} text={tHome('heroTitle')} />
          </motion.h1>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.45 }}
          >
            <span className="inline-block rounded-full bg-accent/20 border border-accent/40 px-5 py-1.5 shadow-[0_0_28px_hsl(var(--accent)/0.35)] text-2xl md:text-4xl font-bold font-headline">
              <RotatingWord words={tHome.raw('heroWords') as unknown as string[]} />
            </span>
          </motion.div>
          <motion.p className="text-sm md:text-lg max-w-xl text-white/90 min-h-[3.5em] md:min-h-[3em]">
            <Typewriter key={tHome('heroSubtitle')} text={tHome('heroSubtitle')} />
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.65 }}>
            <MagneticButton>
              <Button asChild size="lg" className="pulse-ring relative rounded-full px-8 py-6 text-base shadow-[0_8px_30px_hsl(var(--primary)/0.45)] shimmer">
                <Link href="/booking">{tHome('heroButton')}</Link>
              </Button>
            </MagneticButton>
          </motion.div>
          <HeroStats items={tHome.raw('heroChips') as unknown as { value: number; suffix: string; label: string }[]} />
        </div>
        <div className="absolute bottom-0 inset-x-0 z-10 bg-primary/95 backdrop-blur text-primary-foreground overflow-hidden">
          <TickerInner row={heroTickerTitles} />
        </div>
      </motion.section>
      <TrustStrip />

      {/* Services Overview */}
      <section id="services" className="py-16 md:py-24 relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-transparent via-primary/[0.08] dark:via-primary/[0.04] to-transparent pointer-events-none" />
        <div className="container">
          <motion.div initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold font-headline text-primary">{tHome('servicesTitle')}</h2>
            <p className="text-lg text-muted-foreground mt-2 max-w-2xl mx-auto">{tHome('servicesSubtitle')}</p>
          </motion.div>
          <motion.div variants={containerVariant} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-60px" }} className="flex flex-wrap justify-center gap-8" style={{ perspective: 1200 } as any}>
            {services.map((service) => (
              <motion.div key={service.slug} variants={cardVariant} className="w-full sm:basis-[calc(50%-1rem)] lg:basis-[calc(33.333%-1.34rem)]">
                <TiltCard className="h-full">
                  <Card className="text-center glow-border bg-white dark:bg-card h-full flex flex-col overflow-hidden shadow-sm active:border-primary/40">
                    <CardHeader>
                      <motion.div
                        className="mx-auto bg-primary/15 text-emerald-900 dark:bg-primary/10 dark:text-primary border border-primary/20 rounded-full p-4 w-fit mb-4 cursor-pointer"
                        animate={{ y: [0, -4, 0] }}
                        transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                        whileTap={{ scale: 1.2, rotate: 12 }}
                      >
                        <service.icon className="w-8 h-8" />
                      </motion.div>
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
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Why Choose Us */}
      <section className="py-16 md:py-24 bg-white dark:bg-card/50 border-y border-primary/10 relative overflow-hidden">
        <motion.div className="absolute -top-24 right-0 w-96 h-96 bg-accent/25 dark:bg-accent/10 blur-[70px] rounded-full pointer-events-none" animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 6, repeat: Infinity }} />
        <div className="container relative">
          <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold font-headline text-primary">{tHome('whyChooseUsTitle')}</h2>
            <p className="text-lg text-muted-foreground mt-2">{tHome('whyChooseUsSubtitle')}</p>
          </motion.div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {whyChooseUsKeys.map((itemKey, i) => {
              const Icon = whyChooseUsIcons[itemKey];
              return (
                <motion.div key={itemKey} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }} className="flex flex-col items-center text-center p-6 rounded-2xl bg-white dark:bg-background/60 backdrop-blur border border-border shadow-sm hover:border-primary/40 hover:shadow-[0_8px_30px_hsl(160_84%_28%/0.15)] transition-all duration-300">
                  <motion.div className="bg-accent/25 text-lime-800 dark:bg-accent/20 dark:text-accent border border-accent/30 p-4 rounded-full mb-4" animate={{ y: [0, -5, 0] }} transition={{ duration: 3 + i * 0.3, repeat: Infinity }}>
                    <Icon className="w-8 h-8" />
                  </motion.div>
                  <h3 className="text-xl font-semibold mb-2">{tHome(`whyChooseUsItems.${itemKey}.title`)}</h3>
                  <p className="text-muted-foreground">{tHome(`whyChooseUsItems.${itemKey}.description`)}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="py-16 md:py-24 relative">
        <div className="container">
          <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold font-headline text-primary">{tHome('testimonialsTitle')}</h2>
            <p className="text-lg text-muted-foreground mt-2">{tHome('testimonialsSubtitle')}</p>
          </motion.div>
          <Carousel opts={{ align: 'start', loop: true }} setApi={setCarouselApi} className="w-full max-w-5xl mx-auto">
            <CarouselContent>
              {testimonialKeys.map((testimonialKey, index) => (
                <CarouselItem key={index} className="md:basis-1/2 lg:basis-1/3">
                  <div className="p-2 h-full">
                    <motion.div whileHover={{ y: -6 }} transition={{ type: "spring", stiffness: 300 }}>
                      <Card className="h-full glow-border bg-white dark:bg-card/70 backdrop-blur-md shadow-sm">
                        <CardContent className="flex flex-col items-center text-center p-6 h-full">
                          <Avatar className="w-20 h-20 mb-4 border-2 border-primary bg-primary/15 shadow-[0_0_10px_hsl(160_84%_28%/0.25)] dark:shadow-[0_0_18px_hsl(var(--primary)/0.35)]">
                            <AvatarFallback className="bg-primary/15 text-emerald-900 dark:text-primary text-2xl font-bold font-headline">{tHome(`testimonials.${testimonialKey}.name`).charAt(0)}</AvatarFallback>
                          </Avatar>
                          <p className="text-muted-foreground italic mb-4 flex-grow">"{tHome(`testimonials.${testimonialKey}.quote`)}"</p>
                          <p className="font-semibold">{tHome(`testimonials.${testimonialKey}.name`)}</p>
                          <p className="text-sm text-muted-foreground">{tHome(`testimonials.${testimonialKey}.title`)}</p>
                        </CardContent>
                      </Card>
                    </motion.div>
                  </div>
                </CarouselItem>
              ))}
            </CarouselContent>
            <CarouselPrevious className="hidden md:flex" />
            <CarouselNext className="hidden md:flex" />
          </Carousel>
          {/* marquee second row – touch pause on tap, hover pause on desktop */}
          <div
            className="relative mt-8 overflow-hidden"
            onTouchStart={() => setMarqueePaused(true)}
            onMouseEnter={() => setMarqueePaused(true)}
            onMouseLeave={() => setMarqueePaused(false)}
          >
            <motion.div
              className="flex gap-4"
              animate={{ x: ["0%", "-50%"] }}
              transition={{ duration: 22, repeat: Infinity, ease: "linear" }}
              style={{ width: "200%", animationPlayState: marqueePaused ? "paused" : "running" } as any}
            >
              {[...testimonialKeys, ...testimonialKeys, ...testimonialKeys].map((k, i) => (
                <div key={i} className="min-w-[320px] max-w-[360px] flex-shrink-0">
                  <Card className="glow-border bg-card/60 backdrop-blur p-4 h-full opacity-90">
                    <p className="text-sm italic text-muted-foreground">"{tHome(`testimonials.${k}.quote`)}"</p>
                    <p className="font-medium mt-2 text-sm">{tHome(`testimonials.${k}.name`)} — <span className="text-muted-foreground">{tHome(`testimonials.${k}.title`)}</span></p>
                  </Card>
                </div>
              ))}
            </motion.div>
            <div className="pointer-events-none absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-background to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-20 bg-gradient-to-l from-background to-transparent" />
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 text-primary-foreground relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-primary via-accent to-primary" style={{ backgroundSize: "200% 100%", animation: "gradient-shift 8s ease infinite" }} />
        <motion.div className="absolute inset-0 opacity-20" animate={{ backgroundPosition: ["0% 0%", "100% 100%"] }} transition={{ duration: 10, repeat: Infinity }} style={{ backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)", backgroundSize: "22px 22px" }} />
        <div className="container text-center relative">
          <motion.h2 initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-3xl font-bold font-headline mb-4 drop-shadow-lg">{tHome('ctaTitle')}</motion.h2>
          <motion.p initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.1 }} className="text-lg mb-8 max-w-2xl mx-auto opacity-95">{tHome('ctaSubtitle')}</motion.p>
          <MagneticButton>
            <Button asChild size="lg" variant="secondary" className="rounded-full px-8 shadow-xl">
              <Link href="/booking">{tHome('ctaButton')}</Link>
            </Button>
          </MagneticButton>
        </div>
      </section>
    </div>
  );
}
