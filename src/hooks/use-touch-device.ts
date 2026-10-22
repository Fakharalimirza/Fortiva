"use client";
import { useEffect, useState } from "react";

export function useTouchDevice() {
  const [isTouch, setIsTouch] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const touch =
      typeof window !== "undefined" &&
      ("ontouchstart" in window ||
        navigator.maxTouchPoints > 0 ||
        window.matchMedia("(hover: none)").matches);
    const mobile =
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 768px)").matches;
    const rm =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setIsTouch(touch);
    setIsMobile(mobile);
    setReducedMotion(rm);
  }, []);

  return { isTouch, isMobile, reducedMotion };
}

export function isLowPowerDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  try {
    const nav = navigator as any;
    const mem = nav.deviceMemory ?? 8;
    const cores = nav.hardwareConcurrency ?? 8;
    const saveData = nav.connection?.saveData === true;
    return mem <= 4 || cores <= 4 || saveData;
  } catch {
    return false;
  }
}
