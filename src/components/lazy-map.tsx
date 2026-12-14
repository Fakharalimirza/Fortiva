"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Google Maps embed that is only inserted when it is about to scroll into view.
 *
 * The native `loading="lazy"` on iframes still fetches ~1250–2500px ahead of the
 * viewport, so on the Contact page the map (~450 KB from Google) loaded during the
 * initial page load. Mounting it via IntersectionObserver keeps it out of the
 * critical path; a same-size placeholder avoids any layout shift.
 */
export default function LazyMap({ src, title, height = 260 }: { src: string; title: string; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      setShow(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShow(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} style={{ height }} className="bg-muted">
      {show && (
        <iframe
          src={src}
          width="100%"
          height={height}
          style={{ border: 0 }}
          allowFullScreen
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          title={title}
        />
      )}
    </div>
  );
}
