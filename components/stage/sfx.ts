/* Sound, made in code: every effect is rendered once into a buffer and then
   just replayed, so there is nothing to download and nothing to decode.

   Browsers keep a page silent until the visitor clicks, taps or presses a
   key (scrolling doesn't count), so the first of those switches it on. */

type Name = "tick" | "key";

const STORE = "sound";
const TAU = Math.PI * 2;

/* ── The effects: sample value at `t` seconds, given white noise ── */
type Voice = { len: number; peak: number; make: (sr: number) => (t: number, n: number) => number; };

/** Resonant band-pass; `f` may move from sample to sample. */
const band = (sr: number, q: number) => {
  let low = 0;
  let mid = 0;
  return (x: number, f: number) => {
    const k = 2 * Math.sin((Math.PI * Math.min(f, sr / 6.5)) / sr);
    low += k * mid;
    mid += k * (x - low - mid / q);
    return mid;
  };
};
const fade = (t: number, tau: number) => (t < 0 ? 0 : Math.exp(-t / tau));
/** Eases in over `d`, so nothing starts with a snap. */
const ease = (t: number, d: number) => (t < d ? Math.sin((t / d) * (Math.PI / 2)) ** 2 : 1);

/* Two sounds, both clicks. Neither has a low end, which is what turns a click
   into a drum. */
export const VOICES: Record<Name, Voice> = {
  // A crosshair snapping to the next bar, or the crown of a watch.
  tick: {
    len: 0.018,
    peak: 0.06,
    make: (sr) => {
      const b = band(sr, 2.2);
      return (t, n) => ease(t, 0.0003) * (b(n, 5200) * fade(t, 0.0008) + 0.5 * Math.sin(TAU * 3100 * t) * fade(t, 0.0017));
    },
  },
  // A thin, quiet key: contact, then the lightest touch of the cap.
  key: {
    len: 0.034,
    peak: 0.085,
    make: (sr) => {
      const b = band(sr, 2);
      const cap = band(sr, 6);
      return (t, n) => {
        const hit = fade(t, 0.0009) * 0.7 + fade(t - 0.0055, 0.0012);
        return ease(t, 0.0003) * (b(n * hit, 4300) + cap(n * hit, 2100) * 0.5);
      };
    },
  },
};

/** Renders one effect, levelled to its peak and faded out at the very end. */
export function render(name: Name, sr: number): Float32Array {
  const { len, peak, make } = VOICES[name];
  const out = new Float32Array(Math.ceil(len * sr));
  const f = make(sr);
  const tail = Math.min(out.length, Math.round(sr * 0.004));
  let max = 0;
  for (let i = 0; i < out.length; i++) {
    out[i] = f(i / sr, Math.random() * 2 - 1) * Math.min(1, (out.length - 1 - i) / tail);
    max = Math.max(max, Math.abs(out[i]));
  }
  for (let i = 0; i < out.length; i++) out[i] *= peak / max;
  return out;
}

/* ── Playing them ── */
let ctx: AudioContext | null = null;
const buffers: Partial<Record<Name, AudioBuffer>> = {};
/** Samples a second. */
const RATE = 44100;
const made: Partial<Record<Name, Float32Array>> = {};
/** One effect, rendered ahead of time when the page is idle. */
const get = (name: Name) => (made[name] ??= render(name, RATE));
let wanted = true; // the visitor's choice, kept between visits
const last: Partial<Record<Name, number>> = {};
const subs = new Set<() => void>();
const tell = () => subs.forEach((fn) => fn());

/** The shortest gap between two of the same, in seconds. */
const GAP: Record<Name, number> = { tick: 0.034, key: 0.022 };

export function play(name: Name, { rate = 1, gain = 1, after = 0 } = {}) {
  const buffer = buffers[name];
  if (!ctx || !buffer || !wanted || ctx.state !== "running") return;
  const at = ctx.currentTime + after;
  // The wall clock, not the audio clock: that one stands still while the device wakes up.
  const now = performance.now() / 1000 + after;
  if (now - (last[name] ?? -1) < GAP[name]) return;
  last[name] = now;
  const src = ctx.createBufferSource();
  const vol = ctx.createGain();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  vol.gain.value = gain;
  src.connect(vol).connect(ctx.destination);
  src.start(at);
}

/** No two presses land quite alike. */
const loose = (amount: number) => 1 + (Math.random() - 0.5) * amount;

export const sfx = {
  /** One notch of scrolling; the way back is a shade lower. */
  tick: (down: boolean, speed: number) =>
    play("tick", { rate: (down ? 1 : 0.86) * loose(0.04), gain: 1 - 0.5 * Math.min(1, speed) }),
  /** Bigger caps are a little deeper. */
  key: (width = 1) => play("key", { rate: (width > 1.4 ? 0.9 : 1) * loose(0.08), gain: loose(0.2) }),
  hover: () => play("tick", { rate: 1.2, gain: 0.45 }),
  press: () => play("key", { rate: 1.1, gain: 0.8 }),
  pop: () => play("key", { rate: 0.95 + Math.random() * 0.5, gain: 1.2 }),
  yes: () => sfx.press(),
  no: () => {
    sfx.key(2);
    play("key", { rate: 0.8, after: 0.09 });
  },
};

function wake(greet: () => void) {
  if (!wanted || ctx?.state === "running") return;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = new AC({ latencyHint: "interactive" });
    ctx = c;
    c.onstatechange = tell;
    (Object.keys(VOICES) as Name[]).forEach((name) => {
      const data = get(name);
      const b = c.createBuffer(1, data.length, RATE);
      b.getChannelData(0).set(data);
      buffers[name] = b;
    });
  }
  ctx.resume().then(greet, () => {});
}

export const soundOn = () => wanted && ctx?.state === "running";
export const onSoundChange = (fn: () => void) => {
  subs.add(fn);
  return () => void subs.delete(fn);
};

export function setSound(on: boolean) {
  wanted = on;
  try {
    localStorage.setItem(STORE, on ? "on" : "off");
  } catch {}
  if (on) {
    if (ctx?.state === "running") sfx.yes();
    else wake(sfx.yes);
  } else ctx?.suspend();
  tell();
}

/** Waits for the first gesture. Returns a cleanup. */
export function armSound() {
  try {
    wanted = localStorage.getItem(STORE) !== "off";
  } catch {}
  const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 1500));
  (Object.keys(VOICES) as Name[]).forEach((name) => idle(() => void get(name)));
  // The header's own switch decides for itself.
  const go = (e: Event) => {
    if (!(e.target instanceof Element && e.target.closest("[data-sound]"))) wake(sfx.press);
  };
  const seen = () => {
    if (!ctx || !wanted) return;
    if (document.hidden) ctx.suspend();
    else ctx.resume().catch(() => {});
  };
  // Coming from another page of the site, it is already allowed.
  if (ctx && wanted) ctx.resume().catch(() => {});
  // Kept for good: phones can silence a page again after a call.
  const on = ["pointerup", "touchend", "keydown"] as const;
  on.forEach((n) => window.addEventListener(n, go, { passive: true }));
  document.addEventListener("visibilitychange", seen);
  return () => {
    on.forEach((n) => window.removeEventListener(n, go));
    document.removeEventListener("visibilitychange", seen);
    ctx?.suspend();
  };
}
