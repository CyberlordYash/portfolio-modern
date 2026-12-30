"use client";

import React, { useEffect, useRef } from "react";
import { useScrollFrame, useStill } from "./useScrollFrame";
import { onFrame } from "@/lib/frame-loop";
import { scrollToTarget } from "@/lib/smooth-scroll";
import { settled, spring, step } from "@/lib/spring";
import { typeOut } from "./keys";
import { ENTER, REST } from "./timeline";
import Film from "./Film";

/* ══════════════════════════════════════════════════════════════════
   RIDE — vertical scroll becomes a sideways drive past each stop

   The stage pins and the reader stands inside a round room whose wall
   turns past them. Names are bent onto the wall letter by letter and
   panels slice by slice, hung a little in front of it, so everything
   shares one camera: the sides swing in close, the middle sits back.
   The wall hangs on a spring: it trails a quick scroll, then swings past
   its mark and settles. With reduced motion it is a plain vertical list.
══════════════════════════════════════════════════════════════════ */

export type Stop = {
  key: string;
  name: string;
  kicker: string;
  tags: string;
  body: string;
  /** Tints the name with a light gradient. */
  tint?: string;
  href?: string;
  cta?: string;
  panel: React.ReactNode;
  /** A looping video over the panel; the panel must be its first frame. */
  film?: string;
};

/** Flat strips that make up one curved panel. */
const SLICES = 10;
/** How far panels hang in front of the wall, as a share of the page. */
const LIFT = 0.035;

/* One flat piece of the wall, in px along it: its own centre in the layout,
   the centre of the group it curves with, and how far round it can go, in
   page widths, before it is out of sight. */
type Leaf = { el: HTMLElement; own: number; group: number; lift: number; reach: number; hidden: boolean };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** The furthest the wall can trail the scroll, as a share of the page. */
const SWAY = 0.045;

export default function Ride({
  id,
  scene,
  title,
  label,
  stops,
  end,
}: {
  id: string;
  scene: string;
  title: string;
  /** Shows the title, small, above the wall for as long as it turns. */
  label?: boolean;
  stops: Stop[];
  end: React.ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const still = useStill();
  const stage = useRef<HTMLDivElement>(null);
  const geo = useRef({ top: 0, run: 1, travel: 0, vw: 1, from: 0, radius: 1, leaves: [] as Leaf[], stops: [] as { c: number; stop: number }[] });
  const active = useRef(-1);
  const inRange = useRef(false);
  const sway = useRef(spring());
  const cancel = useRef<() => void>();
  // +1: the closing line is a stop too.
  const n = stops.length + 1;

  const measure = () => {
    if (!root.current || !track.current) return;
    const vw = document.documentElement.clientWidth;
    const r = root.current;
    const t = track.current;
    // The end of each name's last letter goes behind the panel, but never so much that a
    // thin r or t is left as a bare stem. One gradient spans the whole name.
    t.querySelectorAll<HTMLElement>(".stop__name").forEach((name) => {
      const last = name.lastElementChild as HTMLElement;
      const css = getComputedStyle(last);
      const w = last.offsetWidth - parseFloat(css.paddingRight);
      const tuck = clamp(w - parseFloat(css.fontSize) * 0.27, 0, w * 0.38);
      name.closest<HTMLElement>(".stop")!.style.setProperty("--tuck", `${tuck}px`);
      const x0 = (name.firstElementChild as HTMLElement).offsetLeft;
      name.style.setProperty("--w", `${last.offsetLeft + last.offsetWidth - x0}px`);
      Array.from(name.children).forEach((l) => (l as HTMLElement).style.setProperty("--x", `${x0 - (l as HTMLElement).offsetLeft}px`));
    });
    // Strips a whole number of pixels wide, or rounding leaves hairlines between them.
    t.querySelectorAll<HTMLElement>(".stop__panel").forEach((panel) => {
      panel.style.width = "";
      if (!still) panel.style.width = `${Math.round(panel.offsetWidth / SLICES) * SLICES}px`;
    });
    // Offsets ignore transforms, which is exactly what's wanted here.
    const leftOf = (el: HTMLElement) => {
      let x = 0;
      for (let n: HTMLElement | null = el; n && n !== t; n = n.offsetParent as HTMLElement | null) x += n.offsetLeft;
      return x;
    };
    const mid = (el: HTMLElement) => leftOf(el) + el.offsetWidth / 2;
    const leaves: Leaf[] = Array.from(t.querySelectorAll<HTMLElement>("[data-leaf]")).map((el) => ({
      el,
      own: mid(el),
      group: mid(el),
      lift: Number(el.dataset.leaf) * vw,
      reach: 0.56 + el.offsetWidth / 2 / vw,
      hidden: false,
    }));
    t.querySelectorAll<HTMLElement>(".stop__panel").forEach((panel) => {
      const x = leftOf(panel);
      const w = panel.offsetWidth;
      panel.querySelectorAll<HTMLElement>(".slice").forEach((el, k) =>
        leaves.push({ el, own: x + ((k + 0.5) / SLICES) * w, group: x + w / 2, lift: LIFT * vw, reach: 0.56 + w / SLICES / 2 / vw, hidden: false }),
      );
    });
    const marks = Array.from(t.querySelectorAll<HTMLElement>("[data-ride]")).map((el) => ({ c: mid(el), stop: Number(el.dataset.ride) }));
    const last = t.lastElementChild as HTMLElement;
    const lastC = last.offsetLeft + last.offsetWidth / 2;
    leaves.forEach((l) => (l.el.style.visibility = ""));
    geo.current = {
      top: r.getBoundingClientRect().top + window.scrollY,
      run: Math.max(1, r.offsetHeight - window.innerHeight),
      from: vw * ENTER,
      travel: vw * ENTER + lastC - vw / 2,
      vw,
      radius: vw * (vw < 900 ? 1.6 : 1),
      leaves,
      stops: marks,
    };
  };

  const draw = (scroll: number) => {
    const g = geo.current;
    if (still) {
      for (const { el } of g.leaves) el.style.transform = el.style.visibility = "";
      return;
    }
    if (!track.current) return;
    const p = (scroll - g.top) / g.run;
    // Only while some of the stage is on screen.
    inRange.current = scroll > g.top - window.innerHeight * 1.1 && scroll < g.top + g.run + window.innerHeight * 1.1;
    if (!inRange.current) return;
    const { vw, radius } = g;
    // Arrives a little early and rests on the closing line.
    const x = g.from - clamp((p + REST.early) / REST.span, 0, 1) * g.travel + sway.current.x * vw;
    for (const leaf of g.leaves) {
      const { el, own, group, lift } = leaf;
      const r = radius - lift;
      const angle = (group + x - vw / 2) / radius + (own - group) / r;
      const hidden = Math.abs((angle * radius) / vw) > leaf.reach;
      if (hidden !== leaf.hidden) {
        leaf.hidden = hidden;
        el.style.visibility = hidden ? "hidden" : "";
      }
      if (hidden) continue;
      el.style.transform = `translate3d(${(vw / 2 + r * Math.sin(angle) - own).toFixed(2)}px,0,${(radius - r * Math.cos(angle)).toFixed(2)}px) rotateY(${(-angle * 57.2958).toFixed(3)}deg)`;
    }
    let near = -1;
    let best = 0.3;
    for (const { c, stop } of g.stops) {
      const a = Math.abs(c + x - vw / 2) / vw;
      if (a < best) {
        best = a;
        near = stop;
      }
    }
    // The board types each name as it pulls in.
    if (near !== active.current) {
      active.current = near;
      cancel.current?.();
      if (near >= 0 && near < stops.length) cancel.current = typeOut(stops[near].name.replace(/[^a-z ]/gi, ""), 65);
    }
  };
  useScrollFrame(draw, measure, [still]);

  /* The spring, and the camera: it leans a little with the pointer, so near
     things slide over far ones. Both rest as soon as they have settled. */
  const latest = useRef(draw);
  latest.current = draw;
  useEffect(() => {
    if (still) return;
    const to = { x: 0, y: 0 };
    const cam = { x: spring(), y: spring() };
    let was = window.scrollY;
    const off = onFrame((_, dt) => {
      const y = window.scrollY;
      const moved = y - was;
      was = y;
      if (!inRange.current) return;
      const { vw } = geo.current;
      // A jump across the page isn't speed.
      const speed = Math.abs(moved) > window.innerHeight ? 0 : moved / dt / vw;
      const pull = clamp(speed * 0.014, -SWAY, SWAY);
      if (pull || !settled(sway.current, 0, 0.00008)) {
        step(sway.current, pull, 1.5, 0.42, dt);
        latest.current(y);
      }
      if (stage.current && !(settled(cam.x, to.x, 0.002) && settled(cam.y, to.y, 0.002))) {
        step(cam.x, to.x, 0.9, 0.8, dt);
        step(cam.y, to.y, 0.9, 0.8, dt);
        stage.current.style.perspectiveOrigin = `${(50 + cam.x.x * 14).toFixed(2)}% ${(42 + cam.y.x * 9).toFixed(2)}%`;
      }
    });
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      to.x = e.clientX / window.innerWidth - 0.5;
      to.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      off();
      window.removeEventListener("pointermove", move);
    };
  }, [still]);

  useEffect(() => () => cancel.current?.(), []);

  /* Tabbing to a stop scrolls the page to it, not the hidden track. */
  const onFocus = (i: number) => () => {
    if (still) return;
    const g = geo.current;
    const el = track.current?.children[i] as HTMLElement | undefined;
    if (!el) return;
    const k = (g.from - g.vw / 2 + el.offsetLeft + el.offsetWidth / 2) / g.travel;
    scrollToTarget(g.top + (k * REST.span - REST.early) * g.run);
  };

  return (
    <section
      ref={root}
      id={id}
      data-scene={scene}
      data-stops={n}
      className={`ride ${still ? "ride--still" : ""}`}
      style={still ? undefined : { height: `${100 + n * 78}vh` }}
    >
      {!label && <h2 className="sr-only">{title}</h2>}
      <div ref={stage} className="ride__stage">
        {label && <h2 className="ride__label">{title}</h2>}
        <div ref={track} className="ride__track">
          {stops.map((s, i) => {
            const link = s.href ? { href: s.href, target: "_blank", rel: "noopener noreferrer" } : null;
            const film = still ? undefined : s.film;
            const inner = (
              <>
                {Array.from({ length: SLICES }, (_, k) => (
                  <span key={k} className="slice" style={{ "--k": k } as React.CSSProperties}>
                    <span className="slice__win">
                      <span className="slice__pic">{s.panel}</span>
                      {film && <canvas data-film="main" aria-hidden />}
                    </span>
                    <span className="slice__win slice__win--mirror" aria-hidden>
                      <span className="slice__pic">{s.panel}</span>
                      {film && <canvas data-film="mirror" />}
                    </span>
                  </span>
                ))}
              </>
            );
            return (
              <article key={s.key} className="stop">
                <header className="stop__cap cap">
                  <span data-leaf={0}>
                    <span className="is-accent">({String(i + 1).padStart(2, "0")})</span> {s.kicker}
                  </span>
                  <span className="stop__tags" data-leaf={0}>
                    {s.tags}
                  </span>
                </header>
                <div className="stop__word" data-ride={i}>
                  <p className="stop__body" data-leaf={0}>
                    {s.body}
                  </p>
                  <h3 className="stop__name" style={{ "--tint": s.tint } as React.CSSProperties} aria-label={s.name}>
                    {Array.from(s.name).map((c, k) => (
                      <span key={k} data-leaf={0} data-c={c} aria-hidden>
                        {c}
                      </span>
                    ))}
                  </h3>
                </div>
                <div className="stop__panel" style={{ "--n": SLICES } as React.CSSProperties}>
                  {film && <Film src={film} order={i} />}
                  {link ? (
                    <a {...link} onFocus={(e) => e.currentTarget.matches(":focus-visible") && onFocus(i)()} className="panel3" aria-label={`${s.name}: ${s.cta}`}>
                      {inner}
                      <span className="panel3__cta cap" data-leaf={LIFT + 0.006}>
                        <b>{s.cta}</b>
                      </span>
                    </a>
                  ) : (
                    <div className="panel3">{inner}</div>
                  )}
                </div>
              </article>
            );
          })}
          <div className="ride__end">{end}</div>
        </div>
      </div>
    </section>
  );
}
