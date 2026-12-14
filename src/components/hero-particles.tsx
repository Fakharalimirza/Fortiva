"use client";
import { useEffect, useRef } from "react";
import { isLowPowerDevice } from "@/hooks/use-touch-device";

export default function HeroParticles() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Both heroes are in the DOM; the one hidden by CSS at this breakpoint has no size — don't animate it.
    if (canvas.offsetWidth === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const isTouch =
      "ontouchstart" in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia("(hover: none)").matches;
    const lowPower = isLowPowerDevice();
    let raf = 0;
    const dpr = lowPower || isTouch ? 1 : 2;
    let w = (canvas.width = canvas.offsetWidth * dpr);
    let h = (canvas.height = canvas.offsetHeight * dpr);
    const count = lowPower ? 22 : isTouch ? 32 : 55;
    const pts = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.6,
      vy: (Math.random() - 0.5) * 0.6,
      r: Math.random() * 1.6 + 0.6,
    }));
    const onResize = () => {
      w = canvas.width = canvas.offsetWidth * dpr;
      h = canvas.height = canvas.offsetHeight * dpr;
    };
    window.addEventListener("resize", onResize);
    const m = { x: -9999, y: -9999 };
    const setM = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      m.x = (clientX - rect.left) * dpr;
      m.y = (clientY - rect.top) * dpr;
    };
    const onMove = (e: MouseEvent) => setM(e.clientX, e.clientY);
    const onTouch = (e: TouchEvent) => {
      if (e.touches.length > 0) setM(e.touches[0].clientX, e.touches[0].clientY);
    };
    const onLeave = () => {
      m.x = -9999;
      m.y = -9999;
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("touchmove", onTouch, { passive: true });
    window.addEventListener("touchstart", onTouch, { passive: true });
    window.addEventListener("mouseleave", onLeave);
    // idle center pulse for touch users with no interaction
    const pulse = setInterval(() => {
      if (m.x < -1000 && !isTouch) return;
      if (m.x < -1000) {
        const rect = canvas.getBoundingClientRect();
        const t = Date.now() / 3000;
        m.x = (rect.width / 2 + Math.cos(t) * rect.width * 0.2) * dpr;
        m.y = (rect.height / 2 + Math.sin(t) * rect.height * 0.15) * dpr;
      }
    }, 3000);
    const isDark = () => document.documentElement.classList.contains("dark");
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const dark = isDark();
      // lines – stronger + darker in light mode for visibility over bright hero
      const maxA = dark ? 0.18 : 0.32;
      const lineLight = dark ? 68 : 42;
      for (let i = 0; i < count; i++) {
        for (let j = i + 1; j < count; j++) {
          const dx = pts[i].x - pts[j].x, dy = pts[i].y - pts[j].y;
          const d = Math.hypot(dx, dy);
          if (d < 180) {
            const a = (1 - d / 180) * maxA;
            ctx.strokeStyle = `hsla(38 62% ${lineLight}% / ${a})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[j].x, pts[j].y);
            ctx.stroke();
          }
        }
      }
      // points + mouse attraction
      for (const p of pts) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
        const md = Math.hypot(p.x - m.x, p.y - m.y);
        if (md < 160) { p.x += (m.x - p.x) * 0.01; p.y += (m.y - p.y) * 0.01; }
        const dotL = document.documentElement.classList.contains("dark") ? 72 : 42;
        ctx.fillStyle = `hsla(38 62% ${dotL}% / 0.95)`;
        ctx.shadowColor = `hsl(38 62% ${dotL}%)`;
        ctx.shadowBlur = document.documentElement.classList.contains("dark") ? (isTouch ? 4 : 8) : 0;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
      }
      raf = onScreen && !document.hidden ? requestAnimationFrame(draw) : 0;
    };
    // Only animate while the hero is on screen and the tab is visible (saves CPU + battery).
    let onScreen = true;
    const resume = () => {
      if (!raf && onScreen && !document.hidden) raf = requestAnimationFrame(draw);
    };
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      resume();
    });
    io.observe(canvas);
    document.addEventListener("visibilitychange", resume);
    // Start after the page has finished its critical work, so particles never compete with first paint.
    // Safari has no requestIdleCallback: fall back to a short timeout.
    const hasRic = typeof window.requestIdleCallback === "function";
    const startId = hasRic ? window.requestIdleCallback(resume, { timeout: 2000 }) : window.setTimeout(resume, 1200);
    return () => {
      if (hasRic) window.cancelIdleCallback(startId);
      else clearTimeout(startId);
      io.disconnect();
      cancelAnimationFrame(raf);
      clearInterval(pulse);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("touchstart", onTouch);
      window.removeEventListener("mouseleave", onLeave);
    };
  }, []);
  return <canvas ref={ref} className="absolute inset-0 w-full h-full pointer-events-none opacity-90 dark:opacity-60" style={{ width: "100%", height: "100%" }} />;
}
