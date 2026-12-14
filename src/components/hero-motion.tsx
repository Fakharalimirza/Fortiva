"use client";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useRef, useState } from "react";

/** True when the element is not rendered (e.g. inside the CSS-hidden hero on the other breakpoint). */
const isHidden = (el: HTMLElement | null) => !el || el.offsetParent === null;
import { Counter } from "@/components/counter";

/** Continuously flipping keyword. Timer-based (touch-safe), pauses when tab hidden. */
export function RotatingWord({ words }: { words: string[] }) {
  const [index, setIndex] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (isHidden(ref.current)) return;
    let visible = true;
    const onVis = () => { visible = !document.hidden; };
    document.addEventListener("visibilitychange", onVis);
    const id = setInterval(() => { if (visible) setIndex((i) => (i + 1) % words.length); }, 2800);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, [words.length]);
  return (
    <span ref={ref} className="block h-[1.25em] overflow-hidden" aria-live="off">
      <AnimatePresence mode="wait">
        <motion.span
          key={words[index]}
          initial={{ y: "70%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={{ y: "-70%", opacity: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 26 }}
          className="block text-[#F3E3C3] drop-shadow-[0_2px_14px_rgba(0,0,0,0.4)]"
        >
          {words[index]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** Letter-by-letter subtitle. Prints instantly under reduced-motion. */
export function Typewriter({ text }: { text: string }) {
  const [len, setLen] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    setLen(0);
    if (isHidden(ref.current) || (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
      setLen(text.length);
      return;
    }
    let i = 0;
    let visible = true;
    let interval: ReturnType<typeof setInterval> | undefined;
    const onVis = () => { visible = !document.hidden; };
    document.addEventListener("visibilitychange", onVis);
    const start = setTimeout(() => {
      interval = setInterval(() => {
        if (!visible) return;
        i += 1;
        setLen(i);
        if (i >= text.length && interval) clearInterval(interval);
      }, 26);
    }, 900);
    return () => {
      clearTimeout(start);
      if (interval) clearInterval(interval);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [text]);
  return <span ref={ref} className={len < text.length ? "type-caret" : undefined}>{text.slice(0, len)}</span>;
}

export interface HeroChip {
  value: number;
  suffix: string;
  label: string;
}

/** Count-up stat chips that animate on mount (hero is always in view). */
export function HeroStats({ items }: { items: HeroChip[] }) {
  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.12, delayChildren: 1.1 } } }}
      className="flex flex-wrap items-center justify-center gap-2 md:gap-3"
    >
      {items.map((it) => (
        <motion.span
          key={it.label}
          variants={{ hidden: { opacity: 0, scale: 0.8 }, show: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 320, damping: 20 } } }}
          className="inline-flex items-center gap-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 px-3 py-1 text-xs md:text-sm font-semibold"
        >
          <Counter value={it.value} suffix={it.suffix} />
          <span className="text-white/85">{it.label}</span>
        </motion.span>
      ))}
    </motion.div>
  );
}

/** Seamless service-name marquee. Pure CSS motion + touch/hover pause. */
export function TickerInner({ row }: { row: string[] }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!paused) return;
    const t = setTimeout(() => setPaused(false), 1600);
    return () => clearTimeout(t);
  }, [paused]);
  return (
    <div
      className="ticker-track flex w-max items-center gap-8 whitespace-nowrap px-4 py-2.5 text-sm font-semibold tracking-wide"
      style={paused ? { animationPlayState: "paused" } : undefined}
      onTouchStart={() => setPaused(true)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {row.map((title, i) => (
        <span key={i} className="flex items-center gap-8">
          <span>{title}</span>
          <span aria-hidden className="opacity-60">✦</span>
        </span>
      ))}
    </div>
  );
}
