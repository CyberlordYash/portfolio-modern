import type Lenis from "lenis";

/* Module-level handle on the root Lenis instance, so plain functions
   (nav handlers, "back to top" buttons) can drive the same eased scroll
   instead of calling native smooth scroll, which fights Lenis's loop. */
let lenis: Lenis | null = null;

export const setLenis = (l: Lenis | null) => {
  lenis = l;
};

/* Gathers speed, then a long settle. */
export const SCROLL_EASE = (t: number) => (t * t) / (t * t + 0.35 * Math.pow(1 - t, 3));

/** Seconds: further takes longer, though never in proportion. */
const timeFor = (px: number) => Math.min(2.4, 1 + Math.sqrt(Math.abs(px) / window.innerHeight) * 0.3);

export function scrollToTarget(
  target: string | HTMLElement | number,
  opts: { offset?: number; immediate?: boolean } = {},
) {
  const el =
    typeof target === "string"
      ? document.getElementById(target.replace(/^#/, ""))
      : target;
  if (el == null) return;

  if (lenis) {
    const to = typeof el === "number" ? el : el.getBoundingClientRect().top + window.scrollY;
    lenis.scrollTo(el, {
      offset: opts.offset ?? 0,
      immediate: opts.immediate,
      duration: timeFor(to - window.scrollY),
      easing: SCROLL_EASE,
    });
    return;
  }
  if (typeof el === "number") window.scrollTo({ top: el, behavior: "smooth" });
  else el.scrollIntoView({ behavior: "smooth" });
}

/* Freeze/unfreeze the page (menus, modals). `body.overflow` alone
   doesn't stop Lenis from consuming wheel input. */
export function lockScroll(locked: boolean) {
  if (!lenis) return;
  if (locked) lenis.stop();
  else lenis.start();
}
