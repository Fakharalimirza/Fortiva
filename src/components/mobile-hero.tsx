"use client";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { useLocale, useTranslations } from "next-intl";
import { MessageCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import HeroParticles from "@/components/hero-particles";
import MagneticButton from "@/components/magnetic-button";
import { RotatingWord, Typewriter, HeroStats, TickerInner, type HeroChip } from "@/components/hero-motion";
import { services } from "@/lib/data";
import { useSiteSettings } from "@/components/site-settings-provider";

/**
 * Dedicated hero for phones + tablets (< lg).
 * Compact stacked layout: everything visible in one 100svh glance,
 * swipeable service pills instead of floating ones, stacked CTAs
 * (request + WhatsApp) sized for thumbs.
 */
export default function MobileHero() {
  const locale = useLocale();
  const settings = useSiteSettings();
  const tHome = useTranslations("Home");
  const tServices = useTranslations("Services");
  const heroWords = tHome.raw("heroWords") as unknown as string[];
  const chips = tHome.raw("heroChips") as unknown as HeroChip[];
  const tickerTitles = [
    ...services.map((s) => tServices(`${s.slug}.title`)),
    ...services.map((s) => tServices(`${s.slug}.title`)),
  ];

  return (
    <section className="relative flex h-[calc(100vh-5rem)] min-h-[540px] w-full flex-col overflow-hidden text-center text-white lg:hidden">
      {/* Backdrop */}
      <div className="absolute inset-0">
        <Image
          src="/Images/service-placeholder.svg"
          alt="Fortiva Documents Clearing Services"
          fill
          className="object-cover"
          priority
          fetchPriority="high"
          sizes="100vw"
        />
      </div>
      <div className="absolute inset-0 bg-black/60" />
      <div className="absolute inset-0">
        <HeroParticles />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />

      {/* Content */}
      <div className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-2 px-5 pb-12 pt-14 sm:gap-2.5 sm:pb-14 sm:pt-20">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] backdrop-blur-md sm:text-xs [@media(max-height:700px)]:hidden"
        >
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          {locale === "ar" ? "تخليص معاملات مرخص • دبي" : "Licensed Documents Clearing • Dubai"}
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.25 }}
          className="text-sheen font-headline text-[clamp(1.9rem,8.5vw,2.9rem)] font-bold leading-[1.15] drop-shadow-[0_2px_16px_rgba(0,0,0,0.4)]"
        >
          {tHome("heroTitle")}
        </motion.h1>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
        >
          <span className="inline-block rounded-full border border-accent/40 bg-accent/20 px-4 py-1 text-lg font-bold font-headline shadow-[0_0_24px_hsl(var(--accent)/0.35)] sm:text-xl [@media(max-height:700px)]:text-base">
            <RotatingWord words={heroWords} />
          </span>
        </motion.div>

        <p className="max-w-md text-[13px] leading-relaxed text-white/90 min-h-[3.2em]">
          <Typewriter key={tHome("heroSubtitle")} text={tHome("heroSubtitle")} />
        </p>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.55 }}
          className="flex w-full max-w-sm flex-col gap-2 sm:gap-2.5 [@media(max-height:700px)]:gap-1.5"
        >
          <MagneticButton>
            <Button asChild className="pulse-ring relative w-full rounded-full text-base shadow-[0_8px_30px_hsl(var(--primary)/0.45)] shimmer">
              <Link href="/booking">{tHome("heroButton")}</Link>
            </Button>
          </MagneticButton>
          <Button asChild className="w-full rounded-full bg-green-500 text-base text-white hover:bg-green-600">
            <a href={settings.whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2">
              <MessageCircle className="h-5 w-5" />
              {locale === "ar" ? "واتساب" : "WhatsApp"}
            </a>
          </Button>
        </motion.div>

        {/* Swipeable service pills */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="-mx-5 hidden w-screen max-w-xl snap-x snap-mandatory gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:flex [&::-webkit-scrollbar]:hidden"
        >
          {services.map((s) => (
            <Link
              key={s.slug}
              href={`/services/${s.slug}`}
              className="flex shrink-0 snap-start items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold backdrop-blur-md transition-transform active:scale-95"
            >
              <s.icon className="h-3.5 w-3.5 text-accent" />
              {tServices(`${s.slug}.title`)}
            </Link>
          ))}
        </motion.div>

        <HeroStats items={chips} />
      </div>

      {/* Ticker pinned to hero bottom */}
      <div className="absolute inset-x-0 bottom-0 z-10 overflow-hidden bg-primary/95 text-primary-foreground backdrop-blur">
        <TickerInner row={tickerTitles} />
      </div>
    </section>
  );
}
