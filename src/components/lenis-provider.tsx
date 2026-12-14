"use client";
import { useEffect } from "react";
import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { isAdminPath } from "@/lib/admin-routes";
export default function LenisProvider() {
  const pathname = usePathname();
  // Smooth scrolling is a public-site effect; the admin area uses native scrolling.
  const admin = isAdminPath(pathname);

  useEffect(() => {
    if (admin) return;
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Phones/tablets already scroll smoothly natively; hijacking touch scroll costs CPU on every frame.
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const lenis = new Lenis({
      duration: 1.05,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    } as any);
    let raf = 0;
    const loop = (time: number) => { lenis.raf(time); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); lenis.destroy(); };
  }, [admin]);
  return null;
}
