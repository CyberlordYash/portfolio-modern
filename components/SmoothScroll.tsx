"use client";

import { useEffect, useRef, useState } from "react";
import { ReactLenis, type LenisRef } from "lenis/react";
import { cancelFrame, frame } from "framer-motion";
import "lenis/dist/lenis.css";
import { setLenis } from "@/lib/smooth-scroll";

/* ══════════════════════════════════════════════════════════════════
   SMOOTH SCROLL

   Lenis drives the *real* document scroll position (no transformed
   wrapper), so `position: sticky/fixed`, IntersectionObserver and
   anchors keep working.

   Its RAF is driven from Framer Motion's frame loop rather than its
   own. With two independent loops, scroll-linked MotionValues
   (hero conversion, parallax) could read the scroll position one frame
   late, which shows up as a faint shimmer on anything pinned. One
   loop: Lenis writes scrollTop, then Framer reads it, same frame.
══════════════════════════════════════════════════════════════════ */

export default function SmoothScroll({
  children,
}: {
  children: React.ReactNode;
}) {
  const ref = useRef<LenisRef>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    /* The instance is created in ReactLenis's own effect and only lands
       on the ref after its re-render, so it's resolved lazily here. */
    const update = (data: { timestamp: number }) => {
      const l = ref.current?.lenis;
      if (!l) return;
      setLenis(l);
      l.raf(data.timestamp);
    };
    frame.update(update, true);
    return () => {
      cancelFrame(update);
      setLenis(null);
    };
  }, []);

  return (
    <ReactLenis
      root
      ref={ref}
      options={{
        autoRaf: false,
        // ~1s to settle: weight without lag.
        lerp: 0.085,
        smoothWheel: !reduced,
        wheelMultiplier: 0.95,
        // Touch already has native inertia; doubling it feels broken.
        syncTouch: false,
        // Plain `<a href="#id">` links get the same eased glide.
        anchors: { duration: 1.5 },
        // A new page starts still, at its top.
        stopInertiaOnNavigate: true,
      }}
    >
      {children}
    </ReactLenis>
  );
}
