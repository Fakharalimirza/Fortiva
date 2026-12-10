"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { isAdminPath } from "@/lib/admin-routes";
export default function Spotlight() {
  const pathname = usePathname();
  // The cursor spotlight is a public-site effect and is not shown in the admin area.
  const admin = isAdminPath(pathname);
  const [pos, setPos] = useState({ x: -999, y: -999 });
  const [visible, setVisible] = useState(false);
  const [isDark, setIsDark] = useState(false);
  useEffect(() => {
    if (admin) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const onMove = (e: MouseEvent) => {
      setPos({ x: e.clientX, y: e.clientY });
      setVisible(true);
    };
    let tapTimer: ReturnType<typeof setTimeout>;
    const onTouch = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        setPos({ x: e.touches[0].clientX, y: e.touches[0].clientY });
        setVisible(true);
        clearTimeout(tapTimer);
        tapTimer = setTimeout(() => setVisible(false), 900);
      }
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("touchstart", onTouch, { passive: true });
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("touchstart", onTouch);
      clearTimeout(tapTimer);
    };
  }, [admin]);
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
    const obs = new MutationObserver(() =>
      setIsDark(document.documentElement.classList.contains("dark"))
    );
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  if (admin) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-30 transition-opacity duration-300"
      style={{
        opacity: visible ? 1 : 0,
        background: isDark
          ? `radial-gradient(520px circle at ${pos.x}px ${pos.y}px, hsl(var(--primary)/0.10), transparent 70%)`
          : `radial-gradient(520px circle at ${pos.x}px ${pos.y}px, hsl(160 84% 28% / 0.16), hsl(82 85% 36% / 0.08), transparent 70%)`,
      }}
      aria-hidden
    />
  );
}
