"use client";
import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";

/**
 * Desktop hero shell: the only part of the hero that needs scroll-linked JS.
 * Everything passed in (`background`, `children`) is rendered on the server.
 */
export default function HeroParallax({
  background,
  children,
  className,
}: {
  background: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "18%"]);
  const scale = useTransform(scrollYProgress, [0, 1], [1, 1.08]);
  const opacity = useTransform(scrollYProgress, [0, 1], [1, 0.86]);
  return (
    <motion.section ref={ref} className={className} style={{ opacity }}>
      <motion.div className="absolute inset-0" style={{ y, scale }}>
        {background}
      </motion.div>
      {children}
    </motion.section>
  );
}
