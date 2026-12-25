import type Lenis from "lenis";

/* Module-level handle on the root Lenis instance, so plain functions
   (nav handlers, "back to top" buttons) can drive the same eased scroll
   instead of calling native smooth scroll, which fights Lenis's loop. */
let lenis: Lenis | null = null;

export const setLenis = (l: Lenis | null) => {
  lenis = l;
};

/* Expo-out: fast departure, long settle — matches the reveal curve. */
export const SCROLL_EASE = (t: number) =>
  t === 1 ? 1 : 1 - Math.pow(2, -10 * t);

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
    lenis.scrollTo(el, {
      offset: opts.offset ?? 0,
      immediate: opts.immediate,
      duration: 1.5,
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
