/* A damped spring, stepped finely enough to stay stable on a slow frame.
   `hz` is how quick it is; `damping` 1 settles without passing the target,
   and anything under that overshoots a little, which is the bounce. */
export type Spring = { x: number; v: number };

export const spring = (x = 0): Spring => ({ x, v: 0 });

export function step(s: Spring, to: number, hz: number, damping: number, dt: number) {
  const w = hz * Math.PI * 2;
  const n = Math.ceil(dt / 0.006);
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    s.v += ((to - s.x) * w * w - 2 * damping * w * s.v) * h;
    s.x += s.v * h;
  }
  return s.x;
}

/** Near enough to its target, and slow enough, to stop drawing. */
export const settled = (s: Spring, to: number, near: number) => Math.abs(s.x - to) < near && Math.abs(s.v) < near * 8;
