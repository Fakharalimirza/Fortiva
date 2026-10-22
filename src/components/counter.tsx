"use client";
import { motion, useInView, useMotionValue, useTransform, animate } from "framer-motion";
import { useEffect, useRef } from "react";
import { useLocale } from "next-intl";
export function Counter({ value, suffix = "" }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-30px" });
  const mv = useMotionValue(0);
  const rounded = useTransform(mv, v => Math.round(v).toLocaleString());
  const display = useRef("0");
  useEffect(() => {
    const unsub = rounded.on("change", v => { if (ref.current) ref.current.textContent = v + suffix; display.current = v; });
    return () => unsub();
  }, [rounded, suffix]);
  useEffect(() => { if (inView) animate(mv, value, { duration: 1.6, ease: "easeOut" }); }, [inView, value, mv]);
  return <span ref={ref}>0{suffix}</span>;
}
export function TrustStrip() {
  const locale = useLocale();
  const ar = locale === "ar";
  const items = ar
    ? [
        { n: 6, s: "", label: "خدمات مرخصة" },
        { n: 2, s: "", label: "لغتان (عربي + إنجليزي)" },
        { n: 4, s: "", label: "ساعات للرد" },
        { n: 6, s: "", label: "أيام عمل أسبوعياً" },
      ]
    : [
        { n: 6, s: "", label: "Licensed Services" },
        { n: 2, s: "", label: "Languages (EN + AR)" },
        { n: 4, s: "h", label: "Response Time" },
        { n: 6, s: "", label: "Days Open / Week" },
      ];
  return (
    <div className="border-y border-primary/15 bg-white dark:bg-card/60 backdrop-blur shadow-sm">
      <div className="container py-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
          {items.map((it, i) => (
            <motion.div key={it.label} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.07 }}>
              <div className="text-2xl md:text-3xl font-bold font-headline text-emerald-900 dark:text-primary">
                <Counter value={it.n} suffix={it.s} />
              </div>
              <div className="text-sm text-muted-foreground">{it.label}</div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
