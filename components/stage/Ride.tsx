"use client";

import React, { useEffect, useRef } from "react";
import { useScrollFrame, useStill } from "./useScrollFrame";
import { scrollToTarget } from "@/lib/smooth-scroll";
import { typeOut } from "./keys";

/* ══════════════════════════════════════════════════════════════════
   RIDE — vertical scroll becomes a sideways drive past each stop

   The stage pins and its track slides left. Every name and panel turns
   to face the middle of the screen as it passes and dims towards the
   edges. With reduced motion it is a plain vertical list.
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
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export default function Ride({
  id,
  scene,
  title,
  stops,
  end,
}: {
  id: string;
  scene: string;
  title: string;
  stops: Stop[];
  end: React.ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const still = useStill();
  const geo = useRef({ top: 0, run: 1, travel: 0, vw: 1, from: 0, items: [] as { el: HTMLElement; c: number; stop: number }[] });
  const active = useRef(-1);
  const cancel = useRef<() => void>();
  // +1: the closing line is a stop too.
  const n = stops.length + 1;

  const measure = () => {
    if (!root.current || !track.current) return;
    const vw = document.documentElement.clientWidth;
    const r = root.current;
    const t = track.current;
    // Half of each name's last letter goes behind the panel.
    t.querySelectorAll<HTMLElement>(".stop__name > span").forEach((last) => {
      last.closest<HTMLElement>(".stop")!.style.setProperty("--tuck", `${last.offsetWidth / 2}px`);
    });
    const items = Array.from(t.querySelectorAll<HTMLElement>("[data-ride]")).map((el) => {
      // offsetLeft ignores transforms, which is exactly what's wanted here.
      let x = el.offsetWidth / 2;
      for (let n: HTMLElement | null = el; n && n !== t; n = n.offsetParent as HTMLElement | null) x += n.offsetLeft;
      return { el, c: x, stop: Number(el.dataset.ride) };
    });
    const last = t.lastElementChild as HTMLElement;
    const lastC = last.offsetLeft + last.offsetWidth / 2;
    geo.current = {
      top: r.getBoundingClientRect().top + window.scrollY,
      run: Math.max(1, r.offsetHeight - window.innerHeight),
      from: vw * 1.02,
      travel: vw * 1.02 + lastC - vw / 2,
      vw,
      items,
    };
  };

  useScrollFrame(
    (scroll) => {
      if (still) {
        if (!track.current?.style.transform) return;
        track.current.style.transform = "";
        for (const { el } of geo.current.items) el.removeAttribute("style");
        return;
      }
      const g = geo.current;
      if (!track.current) return;
      const p = (scroll - g.top) / g.run;
      if (p < -0.35 || p > 1.35) return;
      // Arrives a little early and rests on the closing line.
      const x = g.from - clamp((p + 0.03) / 0.95, 0, 1) * g.travel;
      track.current.style.transform = `translate3d(${x}px,0,0)`;
      let near = -1;
      let best = 0.3;
      for (const { el, c, stop } of g.items) {
        const off = (c + x - g.vw / 2) / g.vw;
        const a = Math.abs(off);
        if (a > 1.1) {
          el.style.visibility = "hidden";
          continue;
        }
        el.style.visibility = "";
        el.style.transform = `perspective(1300px) rotateY(${clamp(-off * 30, -26, 26)}deg) translateZ(${-a * 90}px)`;
        el.style.setProperty("--dim", String(clamp((a - 0.16) * 1.35, 0, 0.86)));
        if (stop >= 0 && a < best) {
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
    },
    measure,
    [still],
  );

  useEffect(() => () => cancel.current?.(), []);

  /* Tabbing to a stop scrolls the page to it, not the hidden track. */
  const onFocus = (i: number) => () => {
    if (still) return;
    const g = geo.current;
    const el = track.current?.children[i] as HTMLElement | undefined;
    if (!el) return;
    const k = (g.from - g.vw / 2 + el.offsetLeft + el.offsetWidth / 2) / g.travel;
    scrollToTarget(g.top + (k * 0.95 - 0.03) * g.run);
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
      <h2 className="sr-only">{title}</h2>
      <div className="ride__stage">
        <div ref={track} className="ride__track">
          {stops.map((s, i) => {
            const link = s.href ? { href: s.href, target: "_blank", rel: "noopener noreferrer" } : null;
            const inner = (
              <>
                {s.panel}
                <span className="panel3__dim" aria-hidden />
              </>
            );
            return (
              <article key={s.key} className="stop">
                <header className="stop__cap cap" data-ride={-1}>
                  <span>
                    <span className="is-accent">({String(i + 1).padStart(2, "0")})</span> {s.kicker}
                  </span>
                  <span className="stop__tags">{s.tags}</span>
                </header>
                <div className="stop__word" data-ride={i}>
                  <p className="stop__body">{s.body}</p>
                  <h3 className={`stop__name ${s.tint ? "tint" : ""}`} style={{ "--tint": s.tint } as React.CSSProperties} aria-label={s.name}>
                    {s.name.slice(0, -1)}
                    <span>{s.name.slice(-1)}</span>
                  </h3>
                </div>
                <div className="stop__panel" data-ride={-1}>
                  {link ? (
                    <a {...link} onFocus={(e) => e.currentTarget.matches(":focus-visible") && onFocus(i)()} className="panel3" aria-label={`${s.name}: ${s.cta}`}>
                      {inner}
                      <span className="panel3__cta cap">{s.cta}</span>
                    </a>
                  ) : (
                    <div className="panel3">{inner}</div>
                  )}
                  <div className="panel3 panel3--mirror" aria-hidden>
                    {inner}
                  </div>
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
