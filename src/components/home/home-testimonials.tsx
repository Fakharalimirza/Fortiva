"use client";
import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, type CarouselApi } from "@/components/ui/carousel";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

export interface Testimonial {
  name: string;
  title: string;
  quote: string;
}

/** Testimonial carousel + quote marquee. Strings are translated on the server and passed in. */
export default function HomeTestimonials({ items }: { items: Testimonial[] }) {
  const [api, setApi] = useState<CarouselApi | undefined>();
  const [paused, setPaused] = useState(false);

  // Auto-advance, but only while the carousel is on screen and the tab is visible.
  useEffect(() => {
    if (!api) return;
    const root = api.rootNode();
    let onScreen = false;
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; });
    io.observe(root);
    const id = setInterval(() => { if (onScreen && !document.hidden) api.scrollNext(); }, 3800);
    return () => { clearInterval(id); io.disconnect(); };
  }, [api]);

  // Marquee: pause on touch, resume after a moment.
  useEffect(() => {
    if (!paused) return;
    const t = setTimeout(() => setPaused(false), 1600);
    return () => clearTimeout(t);
  }, [paused]);

  return (
    <>
      <Carousel opts={{ align: "start", loop: true }} setApi={setApi} className="w-full max-w-5xl mx-auto">
        <CarouselContent>
          {items.map((it, index) => (
            <CarouselItem key={index} className="md:basis-1/2 lg:basis-1/3">
              <div className="p-2 h-full">
                <div className="h-full transition-transform duration-300 hover:-translate-y-1.5">
                  <Card className="h-full glow-border bg-white dark:bg-card/90 shadow-sm">
                    <CardContent className="flex flex-col items-center text-center p-6 h-full">
                      <Avatar className="w-20 h-20 mb-4 border-2 border-primary bg-primary/15 shadow-[0_0_10px_hsl(var(--primary)/0.2)] dark:shadow-[0_0_18px_hsl(var(--primary)/0.35)]">
                        <AvatarFallback className="bg-primary/15 text-primary text-2xl font-bold font-headline">{it.name.charAt(0)}</AvatarFallback>
                      </Avatar>
                      <p className="text-muted-foreground italic mb-4 flex-grow">&ldquo;{it.quote}&rdquo;</p>
                      <p className="font-semibold">{it.name}</p>
                      <p className="text-sm text-muted-foreground">{it.title}</p>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious className="hidden md:flex" />
        <CarouselNext className="hidden md:flex" />
      </Carousel>
      {/* marquee second row – touch pause on tap, hover pause on desktop */}
      <div
        className="relative mt-8 overflow-hidden"
        onTouchStart={() => setPaused(true)}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <div className={`marquee flex gap-4${paused ? " is-paused" : ""}`} style={{ width: "200%" }}>
          {[...items, ...items, ...items].map((it, i) => (
            <div key={i} className="min-w-[320px] max-w-[360px] flex-shrink-0">
              <Card className="glow-border bg-card/90 p-4 h-full opacity-90">
                <p className="text-sm italic text-muted-foreground">&ldquo;{it.quote}&rdquo;</p>
                <p className="font-medium mt-2 text-sm">{it.name} — <span className="text-muted-foreground">{it.title}</span></p>
              </Card>
            </div>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-background to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-20 bg-gradient-to-l from-background to-transparent" />
      </div>
    </>
  );
}
