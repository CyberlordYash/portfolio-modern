/* Where the keyboard and its rider are, for any scroll position.

   Sections mark themselves with `data-scene`. On layout, every scene's
   box is measured and turned into keyframes in document pixels; the
   model samples between them. x/y are fractions of the viewport from
   its centre (y up), `s` is the board's width as a fraction of `unit`. */

export type Pose = {
  x: number;
  y: number;
  s: number;
  rx: number;
  ry: number;
  rz: number;
  /** Shadow on the ground beneath / on the page behind. */
  floor: number;
  wall: number;
  /** How much scroll speed tilts the board and ripples its keys. */
  cruise: number;
  /** `rx` at rest, without flips: the rider jumps by the difference. */
  base: number;
  /** Rider: 0 on the keys, 1 on the top end of a board hung upright. */
  seat: number;
  /** Rider's sideways lean, degrees. */
  lean: number;
  /** Rider's skin: 1 white for the dark page, 0 black for the paper. */
  tone: number;
};

export type Frame = { at: number; pose: Pose; linear?: boolean };

export const unitOf = (vw: number, vh: number) => (vw < 900 ? vw : Math.min(vw, vh * 1.9));

/** Rides: where the first stop starts, in page widths (on screen already as
    the stage pins), and the share of the scroll the track moves for. */
export const ENTER = 0.7;
export const REST = { early: 0.03, span: 0.95 };

/** Drop of the paper wedge's top edge across the page; matches --wedge. */
export const WEDGE = 0.28;

const BASE: Pose = { x: 0, y: 0, s: 0.3, rx: 40, ry: 0, rz: 0, floor: 0, wall: 0, cruise: 0, base: 40, seat: 0, lean: 0, tone: 1 };
/** Overall size of the board, on top of every `s` below. */
const SIZE = 1.16;

const pose = (p: Partial<Pose>): Pose => {
  const full = { ...BASE, ...p };
  full.s *= SIZE;
  full.base = p.base ?? full.rx;
  // Upright boards tip the rider by how far they sway off the vertical.
  full.lean = p.lean ?? (full.seat ? (full.rz - Math.sign(full.rz) * 90) * 0.8 : full.rz * 0.6);
  return full;
};

/** Where the rider stands while the job panels go by: beside their button,
    which is in the same place on every panel. All in px. */
export type Stand = {
  /** Feet, in the viewport, once a panel is pinned. */
  x: number;
  y: number;
  height: number;
  top: number;
  end: number;
  vh: number;
  /** Scroll from one panel to the next, and how many there are. */
  pitch: number;
  panels: number;
};

export function standOf(vh: number): Stand | null {
  const scene = document.querySelector<HTMLElement>('[data-scene="duties"]');
  const all = scene?.querySelectorAll<HTMLElement>(".duty");
  const panel = all?.[0];
  const button = panel?.querySelector(".duty__open");
  if (!scene || !all || !panel || !button) return null;
  const b = button.getBoundingClientRect();
  const height = b.height * 1.78;
  const top = scene.getBoundingClientRect().top + window.scrollY;
  return {
    x: b.right + 6 + height * 0.8, // room for its arm to point
    y: b.bottom - panel.getBoundingClientRect().top - height * 0.085, // its toes point at the camera, so they reach lower
    height,
    top,
    end: top + scene.offsetHeight - vh,
    vh,
    pitch: panel.offsetHeight + (all[1] ? parseFloat(getComputedStyle(all[1]).marginTop) : 0),
    panels: all.length,
  };
}

export function buildTimeline(vw: number, vh: number): Frame[] {
  const small = vw < 900;
  const frames: Frame[] = [];
  let turns = 0; // full flips so far, so rotations never unwind
  const add = (at: number, p: Partial<Pose>, linear = false) => {
    const full = pose(p);
    full.rx += turns * 360;
    frames.push({ at, pose: full, linear });
  };
  const scene = (name: string) => {
    const el = document.querySelector<HTMLElement>(`[data-scene="${name}"]`);
    if (!el) return null;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const h = el.offsetHeight;
    return { el, top, h, end: top + h - vh, f: (k: number) => top + k * Math.max(0, h - vh) };
  };
  /* The centre of an element, as viewport fractions, once its scene is pinned. */
  const xOf = (el: Element) => {
    const r = el.getBoundingClientRect();
    return (r.left + r.width / 2) / vw - 0.5;
  };

  /* ── Hero ── */
  add(0, small ? { x: 0.03, y: -0.19, s: 0.76, rx: 50, ry: -10, rz: 4, floor: 1 } : { x: 0.01, y: -0.265, s: 0.47, rx: 50, ry: -13, rz: 4, floor: 1 });

  /* Reduced motion: it belongs to the hero and simply scrolls away with it. */
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const rest = frames[0].pose;
    frames.push({ at: vh * 1.2, pose: { ...rest, y: rest.y + 1.2 }, linear: true });
    return frames;
  }

  const cruise: Partial<Pose> = small
    ? { y: -0.33, s: 0.6, rx: 44, floor: 1, cruise: 1 }
    : { y: -0.285, s: 0.29, rx: 40, floor: 1, cruise: 1 };

  /* A ride: cruise at the bottom of the stage, flipping between stations. */
  const ride = (name: string, flips: (i: number) => boolean) => {
    const s = scene(name);
    if (!s) return;
    const n = Number(s.el.dataset.stops ?? 3);
    add(s.top - vh * 0.35, cruise);
    // Scroll share at which the gap after stop `i` is in the middle of the page.
    const track = Array.from(s.el.querySelector(".ride__track")!.children) as HTMLElement[];
    const last = track[track.length - 1];
    const travel = vw * ENTER + last.offsetLeft + last.offsetWidth / 2 - vw / 2;
    const gap = (i: number) => {
      const c = (track[i].offsetLeft + track[i].offsetWidth + track[i + 1].offsetLeft) / 2;
      return ((vw * ENTER - vw / 2 + c) / travel) * REST.span - REST.early;
    };
    for (let i = 0; i < n - 1; i++) {
      const mid = gap(i);
      const d = 0.24 / n;
      if (!flips(i)) continue;
      add(s.f(mid - d), cruise);
      frames.push({
        at: s.f(mid),
        pose: pose({ ...cruise, y: cruise.y! + 0.15, rx: cruise.rx! + turns * 360 + 180, base: cruise.rx, floor: 0.35 }),
      });
      turns += 1;
      add(s.f(mid + d), cruise);
    }
    add(s.f(0.93), { ...cruise, ry: -8 });
    return s;
  };

  const exp = ride("experience", (i) => i === 1);
  if (exp) add(exp.end, small ? { y: -0.24, s: 0.8, rx: 56, ry: 16, rz: -5, floor: 1 } : { y: -0.25, s: 0.36, rx: 54, ry: 20, rz: -5, floor: 1 });

  const duties = scene("duties");
  if (duties) {
    const off: Partial<Pose> = { y: -0.85, s: small ? 0.6 : 0.3, rx: 60 };
    // Full-screen pictures: the board drops away and waits below, while its
    // rider hops off to stand by the button (`standOf`).
    add(duties.top - vh * 0.7, { ...cruise, cruise: 0 });
    add(duties.top - vh * 0.32, off);
    add(duties.end + vh * 0.05, off);
  }

  ride("projects", (i) => i % 2 === 0);

  const ai = scene("ai");
  if (ai) {
    add(ai.top - vh * 0.2, small ? { y: -0.85, s: 0.7, rx: 60 } : { x: 0.38, y: 0.02, s: 0.18, rx: 62, rz: -14, floor: 0.6 });
    // Waits in the empty last column until the copy has gone by.
    add(small ? ai.end : ai.top + vh * 0.5, small ? { y: -0.85, s: 0.7, rx: 60 } : { x: 0.38, y: 0.02, s: 0.18, rx: 66, rz: -8, floor: 0.6 });
  }

  /* ── Tracks: rolls to a stop over the column being read ── */
  const tracks = scene("tracks");
  const stack = scene("stack");
  if (tracks && stack && !small) {
    const cols = Array.from(tracks.el.querySelectorAll("[data-track]"));
    const stop = stack.top - vh; // where the wedge starts to rise
    const span = stop - tracks.top;
    const top: Partial<Pose> = { y: 0.05, s: 0.225, rx: 42, floor: 0.6, cruise: 1 };
    cols.forEach((c, i) => {
      const x = xOf(c);
      const from = tracks.top + (span * (i + 0.12)) / cols.length;
      const to = tracks.top + (span * (i + 0.78)) / cols.length;
      add(from, { ...top, x, rz: i ? -1 : 3 });
      add(to, { ...top, x, rz: i ? 0 : -1 });
    });
  }

  if (stack) {
    /* Down the paper edge: the edge's height at the board's x, less
       half the board, for as long as the wedge is crossing the screen. */
    const slope = (Math.atan(WEDGE) * 180) / Math.PI;
    const unit = unitOf(vw, vh);
    const s = small ? 0.5 : 0.26;
    const lift = (s * SIZE * unit * 0.09) / vh;
    const onEdge = (at: number, x: number) => {
      const edge = stack.top - at + WEDGE * vw * (x + 0.5);
      add(at, { x, y: 0.5 - edge / vh + lift, s, rx: 34, rz: -slope, wall: 0.2 }, true);
    };
    // Phones: stay below the screen until the last track has been read.
    if (small) add(stack.top - vh * 0.95, { y: -0.85, s, rx: 34, rz: -slope });
    onEdge(stack.top - vh * 0.62, small ? -0.1 : -0.2);
    onEdge(stack.top - vh * 0.42, small ? 0.02 : -0.02);
    onEdge(stack.top - vh * 0.18, small ? 0.2 : 0.2);
    if (small) {
      add(stack.top + vh * 0.02, { x: 0.42, y: 0.9, s, rx: 34, rz: -slope });
      add(stack.end, { y: 0.9, s: 0.8, rx: 34, rz: 10 });
    } else {
      const lay: Partial<Pose> = { x: 0.385, y: -0.04, s: 0.29, rx: 90, wall: 1, seat: 1, tone: 0 };
      add(stack.top + vh * 0.22, { ...lay, rz: 93 });
      add(stack.end - vh * 0.1, { ...lay, rz: 88 });
      add(stack.end + vh * 0.24, { ...lay, rz: 88, y: -0.95 }); // down its own column, clear of the list
    }
  }

  /* ── About: rises with the section, always inside its dark, and
     stands over the greeting ── */
  const about = scene("about");
  if (about) {
    const at = (k: number, p: Partial<Pose> = {}, linear = true) =>
      add(
        about.top + vh * k,
        { x: 0, y: 0.19 + k, s: small ? 0.7 : 0.35, rx: 42, ry: -12, rz: 3, floor: 1, ...p },
        linear,
      );
    at(-0.72, { rz: 12, x: small ? 0 : 0.3 }, false);
    at(-0.12);
    at(small ? 0.76 : 0.03);
    // Skates off to the right before the greeting reaches it, then comes
    // back from below, out of sight in between.
    if (!small) {
      at(0.24, { x: 0.8, y: 0.34, rz: 6 }, false);
      at(0.33, { x: 0.8, y: -1, rz: 60 });
    }
  }

  /* ── The index: hung vertically in the first column, swaying ── */
  const index = scene("index");
  if (index && !small) {
    const hang: Partial<Pose> = { x: -0.385, y: -0.05, s: 0.29, rx: 90, wall: 0.4, seat: 1 };
    const n = Math.max(3, Math.round((index.h - vh) / (vh * 0.8)));
    const from = (about?.top ?? index.top - vh) + vh * 0.4;
    add(from, { ...hang, y: -1, rz: 82 });
    add(from + vh * 0.35, { ...hang, rz: 84 });
    add(index.top - vh * 0.42, { ...hang, rz: 90 });
    for (let i = 0; i <= n; i++) add(index.f((i / n) * 0.96), { ...hang, rz: i % 2 ? 83 : 97 });
  }

  const contact = scene("contact");
  if (contact) {
    const box = contact.el.querySelector("[data-inspect]");
    const x = box ? xOf(box) : 0;
    const y = Number((contact.el as HTMLElement).dataset.boxY ?? -0.24);
    const end: Partial<Pose> = small ? { x: 0.01, y: 0.02, s: 0.68, rx: 58, rz: -7 } : { x: x + 0.006, y, s: 0.255, rx: 58, rz: -7 };
    if (small) add(contact.top - vh * 0.4, { y: 0.95, s: 0.74, rx: 58 }); // it left by the top
    add(contact.top + (contact.h - vh) * 0.45, end);
    add(contact.end, end);
    // Leaves with the scene as the footer comes up.
    add(contact.end + vh, { ...end, y: end.y! + 1 }, true);
  }

  return frames.sort((a, b) => a.at - b.at);
}

const KEYS_OF = Object.keys(BASE) as (keyof Pose)[];

export function sample(frames: Frame[], at: number, out: Pose) {
  if (!frames.length) return out;
  let i = 0;
  while (i < frames.length && frames[i].at <= at) i++;
  const a = frames[Math.max(0, i - 1)];
  const b = frames[Math.min(frames.length - 1, i)];
  const span = b.at - a.at;
  let t = span > 0 ? Math.min(1, Math.max(0, (at - a.at) / span)) : 0;
  if (!b.linear) t = t * t * (3 - 2 * t);
  for (const k of KEYS_OF) out[k] = a.pose[k] + (b.pose[k] - a.pose[k]) * t;
  return out;
}

export const newPose = () => ({ ...BASE });
export const POSE_KEYS = KEYS_OF;
