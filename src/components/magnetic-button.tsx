"use client";
import { useRef } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";
export default function MagneticButton({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0), y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 180, damping: 12 }), sy = useSpring(y, { stiffness: 180, damping: 12 });
  const isTouchDevice = () =>
    typeof window !== "undefined" &&
    ("ontouchstart" in window || window.matchMedia("(hover: none)").matches);
  return (
    <motion.div
      ref={ref}
      style={{ x: sx, y: sy }}
      whileTap={{ scale: 0.96 }}
      onMouseMove={e => {
        if (isTouchDevice()) return;
        const r = ref.current?.getBoundingClientRect(); if (!r) return;
        x.set((e.clientX - (r.left + r.width / 2)) * 0.18);
        y.set((e.clientY - (r.top + r.height / 2)) * 0.24);
      }}
      onMouseLeave={() => { x.set(0); y.set(0); }}
      onTouchStart={() => {
        // subtle tap feedback for touch users
        x.set(0); y.set(-2);
        setTimeout(() => { x.set(0); y.set(0); }, 150);
      }}
    >
      {children}
    </motion.div>
  );
}
