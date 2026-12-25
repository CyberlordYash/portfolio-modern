"use client";

import { useEffect, useRef, useState } from "react";
import { signalLoaderDone } from "@/lib/loader-ready";

/* A line draws out from the centre while the page loads, reaches both
   edges, and the cover parts along it. */

const DRAW_MS = 850;
const REST = 0.22; // share of the width it holds at until the page has loaded
const OPEN_MS = 700;
const FALLBACK_MS = 4500;

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

export default function PageLoader() {
  const [phase, setPhase] = useState<"draw" | "open" | "gone">("draw");
  const line = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0;
    let loaded = document.readyState === "complete";
    let fullAt = 0;
    const onLoad = () => (loaded = true);
    window.addEventListener("load", onLoad, { once: true });

    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = quick ? 200 : DRAW_MS;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / (draw * 0.6));
      let k = REST * easeOut(t);
      if (t === 1 && loaded) {
        fullAt ||= now;
        const u = Math.min(1, (now - fullAt) / (draw * 0.4));
        k += (1 - REST) * u * u * (3 - 2 * u);
        if (u === 1) return setPhase("open");
      }
      if (line.current) line.current.style.transform = `scaleX(${k})`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // Frames stop in a background tab and `load` can hang: never trap the page.
    const fallback = setTimeout(() => setPhase((p) => (p === "draw" ? "open" : p)), FALLBACK_MS);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(fallback);
      window.removeEventListener("load", onLoad);
    };
  }, []);

  useEffect(() => {
    if (phase !== "open") return;
    signalLoaderDone();
    const t = setTimeout(() => setPhase("gone"), OPEN_MS + 50);
    return () => clearTimeout(t);
  }, [phase]);

  if (phase === "gone") return null;
  const open = phase === "open";
  const half = "absolute inset-x-0 h-[calc(50%+1px)] bg-paper transition-transform ease-[cubic-bezier(0.76,0,0.24,1)] motion-reduce:transition-none";
  return (
    <div aria-hidden className={`fixed inset-0 z-[9999] overflow-hidden ${open ? "pointer-events-none" : ""}`}>
      <div className={`${half} top-0 ${open ? "-translate-y-full" : ""}`} style={{ transitionDuration: `${OPEN_MS}ms` }} />
      <div className={`${half} bottom-0 ${open ? "translate-y-full" : ""}`} style={{ transitionDuration: `${OPEN_MS}ms` }} />
      <span
        ref={line}
        className="absolute inset-x-0 top-1/2 -mt-px h-[2px] bg-mark transition-opacity duration-300"
        style={{ transform: open ? "none" : "scaleX(0)", opacity: open ? 0 : 1 }}
      />
    </div>
  );
}
