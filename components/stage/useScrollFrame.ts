"use client";

import { useEffect, useLayoutEffect, useRef, useState, type DependencyList } from "react";
import { useScroll } from "framer-motion";

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

/* Runs `draw(scrollY)` on every scroll frame, writing styles directly
   rather than through React. `measure` reads layout once up front and
   again only when the page's size changes. */
export function useScrollFrame(draw: (scroll: number) => void, measure: () => void, deps: DependencyList = []) {
  const { scrollY } = useScroll();
  const fns = useRef({ draw, measure });
  fns.current = { draw, measure };

  useIso(() => {
    let raf = 0;
    const layout = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        fns.current.measure();
        fns.current.draw(window.scrollY);
      });
    };
    fns.current.measure();
    fns.current.draw(window.scrollY);
    const ro = new ResizeObserver(layout);
    ro.observe(document.body);
    window.addEventListener("resize", layout);
    document.fonts?.ready.then(layout);
    const off = scrollY.on("change", (v) => fns.current.draw(v));
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", layout);
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollY, ...deps]);
}

/* Reduced motion, resolved after mount: the server can't know it, and
   React keeps the server's class names when hydration disagrees. */
export function useStill() {
  const [still, setStill] = useState(false);
  useIso(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setStill(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return still;
}
