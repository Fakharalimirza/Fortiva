"use client";
import { useRef, useState } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
export default function TiltCard({ children, className, glow = true }: { children: React.ReactNode; className?: string; glow?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hovering, setHovering] = useState(false);
  const x = useMotionValue(0), y = useMotionValue(0);
  // subtle tilt (±5deg) + no preserve-3d / no translateZ → keeps text crisp
  const rx = useSpring(useTransform(y, [-0.5, 0.5], [5, -5]), { stiffness: 260, damping: 22 });
  const ry = useSpring(useTransform(x, [-0.5, 0.5], [-5, 5]), { stiffness: 260, damping: 22 });
  function setFromPoint(clientX: number, clientY: number) {
    const r = ref.current?.getBoundingClientRect(); if (!r) return;
    x.set((clientX - r.left) / r.width - 0.5);
    y.set((clientY - r.top) / r.height - 0.5);
  }
  function onMove(e: React.MouseEvent) {
    setFromPoint(e.clientX, e.clientY);
  }
  function onTouch(e: React.TouchEvent) {
    if (e.touches.length > 0) setFromPoint(e.touches[0].clientX, e.touches[0].clientY);
  }
  function onLeave() { x.set(0); y.set(0); setHovering(false); }
  return (
    <motion.div
      ref={ref}
      onMouseMove={onMove}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={onLeave}
      onTouchMove={onTouch}
      onTouchEnd={onLeave}
      style={{
        rotateX: rx,
        rotateY: ry,
        transformPerspective: 900,
        willChange: hovering ? "transform" : "auto",
      }}
      className={className}
      whileTap={{ scale: 0.99 }}
      transition={{ type: "spring", stiffness: 260, damping: 22 }}
      data-glow={glow && hovering ? "on" : "off"}
    >
      <div className="[backface-visibility:hidden] [-webkit-font-smoothing:antialiased]">{children}</div>
    </motion.div>
  );
}
