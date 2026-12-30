"use client";

import { useEffect, useLayoutEffect } from "react";
import { useLoaderDone } from "@/lib/loader-ready";

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

/* Anything marked `data-rise` springs into place the first time it is
   scrolled to; what arrives together follows one after another. The marks
   do nothing without this, or for a visitor who prefers less motion. */
export default function Rise() {
  const ready = useLoaderDone();

  useIso(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.documentElement.dataset.motion = "";
    return () => void delete document.documentElement.dataset.motion;
  }, []);

  useEffect(() => {
    if (!ready || document.documentElement.dataset.motion === undefined) return;
    const io = new IntersectionObserver(
      (entries) => {
        let i = 0;
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          (target as HTMLElement).style.setProperty("--i", String(Math.min(i++, 7)));
          (target as HTMLElement).dataset.in = "";
          io.unobserve(target);
        }
      },
      // Everything already scrolled past counts as seen.
      { rootMargin: "99999px 0px -7% 0px" },
    );
    document.querySelectorAll("[data-rise]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [ready]);

  return null;
}
