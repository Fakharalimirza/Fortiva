"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { Check, ArrowRight, ArrowLeft } from "lucide-react";
import { useLocale } from "next-intl";
import { Button } from "@/components/ui/button";

export interface OfferingItem {
  key: string;
  label: string;
}

export default function ServiceOfferings({
  slug,
  items,
  bookLabel,
  emptyTitle,
  emptyDesc,
  bookServiceLabel,
}: {
  slug: string;
  items: OfferingItem[];
  bookLabel: string;
  emptyTitle: string;
  emptyDesc: string;
  bookServiceLabel: string;
}) {
  const locale = useLocale();
  const isRtl = locale === "ar";
  const Arrow = isRtl ? ArrowLeft : ArrowRight;

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-white dark:bg-card p-6 shadow-sm text-center">
        <h3 className="text-xl font-semibold font-headline mb-2">{emptyTitle}</h3>
        <p className="text-muted-foreground mb-5">{emptyDesc}</p>
        <Button asChild size="lg" className="rounded-full">
          <Link href={`/booking?service=${slug}`}>{bookServiceLabel}</Link>
        </Button>
      </div>
    );
  }

  return (
    <motion.ul
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: "-40px" }}
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
      className="grid grid-cols-1 md:grid-cols-2 gap-3"
    >
      {items.map((item) => (
        <motion.li
          key={item.key}
          variants={{ hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } }}
        >
          <Link
            href={`/booking?service=${slug}&item=${encodeURIComponent(item.key)}`}
            className="group flex items-center gap-3 rounded-2xl border border-border bg-white dark:bg-card px-4 py-3.5 shadow-sm transition-all duration-200 hover:border-primary/40 hover:shadow-md active:scale-[0.99] min-h-[56px]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-emerald-900 dark:bg-primary/10 dark:text-primary border border-primary/20">
              <Check className="h-4 w-4" />
            </span>
            <span className="flex-1 text-[15px] font-medium leading-snug">{item.label}</span>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-[13px] font-semibold text-primary-foreground transition-transform duration-200 group-active:scale-95">
              {bookLabel}
              <Arrow className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
            </span>
          </Link>
        </motion.li>
      ))}
    </motion.ul>
  );
}
