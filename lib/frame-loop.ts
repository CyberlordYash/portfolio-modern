/* One clock for the whole page. SmoothScroll moves the scroll position and
   then calls `pump`, so everything that follows the scroll (the 3D wall, the
   keyboard, the sections) is drawn from the same position in the same frame. */

type OnScroll = (scroll: number) => void;
type OnFrame = (now: number, dt: number) => void;

const scrolls = new Set<OnScroll>();
const frames = new Set<OnFrame>();
let at = -1;
let last = 0;

/** Called whenever the page has moved, once per frame at most. */
export function onScrollFrame(fn: OnScroll) {
  scrolls.add(fn);
  return () => void scrolls.delete(fn);
}

/** Called every frame, after the scroll handlers. `now` in ms, `dt` in seconds. */
export function onFrame(fn: OnFrame) {
  frames.add(fn);
  return () => void frames.delete(fn);
}

export function pump(now: number) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  const y = window.scrollY;
  if (y !== at) {
    at = y;
    scrolls.forEach((fn) => fn(y));
  }
  frames.forEach((fn) => fn(now, dt));
}
