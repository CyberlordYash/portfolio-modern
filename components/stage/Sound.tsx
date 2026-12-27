"use client";

import { useEffect, useSyncExternalStore } from "react";
import { armSound, note, onSoundChange, setSound, sfx, soundOn } from "./sfx";

/** Scrolling this far, in px, moves one notch. */
const NOTCH = 96;

/* What the page as a whole sounds like: notches while it scrolls, a rising
   note as each section arrives, and links that click. The keyboard and the
   hero make their own noises where they happen. */
export function Sound() {
  useEffect(() => {
    const disarm = armSound();

    let y = window.scrollY;
    let at = performance.now();
    let run = 0;
    let speed = 0;
    let scene = -1;
    let tops: number[] = [];
    const measure = () => {
      tops = Array.from(document.querySelectorAll<HTMLElement>("[data-scene]"))
        .map((el) => el.getBoundingClientRect().top + window.scrollY)
        .sort((a, b) => a - b);
      scene = where();
    };
    const where = () => tops.filter((t) => t <= window.scrollY + window.innerHeight * 0.5).length;

    const scroll = () => {
      const now = performance.now();
      const d = window.scrollY - y;
      y = window.scrollY;
      // px per ms, against a brisk 6.
      speed += (Math.min(1, Math.abs(d) / Math.max(8, now - at) / 6) - speed) * 0.3;
      at = now;
      if (Math.sign(d) !== Math.sign(run)) run = 0;
      run += d;
      if (Math.abs(run) >= NOTCH) {
        run %= NOTCH;
        sfx.tick(d > 0, speed);
      }
      const s = where();
      if (s !== scene) {
        scene = s;
        note(s - 2);
      }
    };

    const link = (t: EventTarget | null) => (t instanceof Element ? t.closest("a,button") : null);
    let over: Element | null = null;
    const hover = (e: PointerEvent) => {
      const el = link(e.target);
      if (el && el !== over && e.pointerType === "mouse") sfx.hover();
      over = el;
    };
    const press = (e: PointerEvent) => {
      if (e.button === 0 && link(e.target)) sfx.press();
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("pointerover", hover, { passive: true });
    window.addEventListener("pointerdown", press, { passive: true });
    return () => {
      disarm();
      ro.disconnect();
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("pointerover", hover);
      window.removeEventListener("pointerdown", press);
    };
  }, []);
  return null;
}

export function SoundSwitch({ tabIndex }: { tabIndex?: number }) {
  const on = useSyncExternalStore(onSoundChange, soundOn, () => false) ?? false;
  return (
    <button type="button" data-sound tabIndex={tabIndex} className="snd" aria-pressed={on} onClick={() => setSound(!on)}>
      <svg viewBox="0 0 11 10" aria-hidden shapeRendering="crispEdges">
        {(on ? [4, 8, 6, 10] : [2, 2, 2, 2]).map((h, i) => (
          <rect key={i} x={i * 3} y={10 - h} width="2" height={h} />
        ))}
      </svg>
      Sound {on ? "on" : "off"}
    </button>
  );
}
