"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { isAdminPath } from "@/lib/admin-routes";

/**
 * Cursor spotlight (public site, mouse devices only).
 *
 * Performance: the glow is a fixed-size circle moved with `transform`, written
 * straight to the DOM at most once per frame. That stays on the compositor — no
 * React re-render and no full-screen repaint per mouse move (the previous version
 * did both). Touch devices get nothing: there is no cursor to follow.
 */
export default function Spotlight() {
  const pathname = usePathname();
  // The cursor spotlight is a public-site effect and is not shown in the admin area.
  const admin = isAdminPath(pathname);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (admin) return;
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    let x = 0;
    let y = 0;
    let frame = 0;
    const paint = () => {
      frame = 0;
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      el.style.opacity = "1";
    };
    const onMove = (e: MouseEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onLeave = () => {
      el.style.opacity = "0";
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("mousemove", onMove);
      document.documentElement.removeEventListener("mouseleave", onLeave);
    };
  }, [admin]);

  if (admin) return null;

  return (
    <div
      ref={ref}
      aria-hidden
      className="spotlight pointer-events-none fixed left-0 top-0 z-30 -ml-[520px] -mt-[520px] h-[1040px] w-[1040px] rounded-full opacity-0 transition-opacity duration-300 will-change-transform"
    />
  );
}
