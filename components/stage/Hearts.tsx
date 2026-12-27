"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { sfx } from "./sfx";

/* Strings of red pixel hearts going off like firecrackers over the hero.
   One canvas, alive only while it is mounted. */

const HEART = ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"];
const REDS = ["#ff1f3d", "#ff3b52", "#e3122f", "#ff5a6e"];
const POPS = 13;
const EVERY = 210; // ms between pops
const LIFE = 1.25; // seconds a heart stays up

type Bit = { x: number; y: number; vx: number; vy: number; px: number; turn: number; born: number; life: number; red: string };

export default function Hearts() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = w * dpr;
    canvas.height = h * dpr;

    const unit = Math.min(1, 0.55 + w / 2400); // smaller hearts on a phone
    const bits: Bit[] = [];
    const flashes: { x: number; y: number; born: number }[] = [];
    let popped = 0;
    let raf = 0;
    let last = 0;
    let start = 0;

    const pop = (now: number) => {
      // Alternate sides so the pops never pile up in one spot.
      const side = popped % 3;
      const x = w * (0.1 + (side + Math.random()) * 0.267);
      const y = h * (0.16 + Math.random() * 0.46);
      flashes.push({ x, y, born: now });
      const n = w < 900 ? 13 : 20;
      for (let i = 0; i < n; i++) {
        const a = ((i + Math.random() * 0.7) / n) * Math.PI * 2;
        const v = (260 + Math.random() * 420) * unit;
        bits.push({
          x,
          y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - 120 * unit,
          px: Math.max(1.5, (1.6 + Math.random() * 3.2) * unit),
          turn: (Math.random() - 0.5) * 0.9,
          born: now,
          life: LIFE * (0.7 + Math.random() * 0.3),
          red: REDS[(Math.random() * REDS.length) | 0],
        });
      }
      popped++;
      sfx.sparkle();
    };

    const frame = (ms: number) => {
      const now = ms / 1000;
      if (!start) start = last = now;
      const dt = Math.min(0.04, now - last);
      last = now;
      while (popped < POPS && now - start >= (popped * EVERY) / 1000) pop(now);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      for (const f of flashes) {
        const t = (now - f.born) / 0.16;
        if (t >= 1) continue;
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = "#ff8a98";
        ctx.lineWidth = 2 * (1 - t);
        ctx.beginPath();
        ctx.arc(f.x, f.y, (4 + t * 34) * unit, 0, Math.PI * 2);
        ctx.stroke();
      }
      const drag = Math.exp(-2.6 * dt);
      let alive = false;
      for (const b of bits) {
        const t = (now - b.born) / b.life;
        if (t >= 1) continue;
        alive = true;
        b.vx *= drag;
        b.vy = b.vy * drag + 620 * unit * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        const s = b.px * Math.min(1, t * 9 + 0.3);
        const r = b.turn * t;
        const tall = s * 1.15; // rows overlap, so a tilted heart shows no seams
        ctx.globalAlpha = t < 0.6 ? 1 : (1 - t) / 0.4;
        ctx.setTransform(dpr * Math.cos(r), dpr * Math.sin(r), -dpr * Math.sin(r), dpr * Math.cos(r), b.x * dpr, b.y * dpr);
        ctx.fillStyle = b.red;
        ctx.beginPath();
        HEART.forEach((row, j) => {
          const from = row.indexOf("1");
          // The top row has a notch; the others are one solid run.
          if (j === 0) {
            ctx.rect(-2.5 * s, -3 * s, 2 * s, tall);
            ctx.rect(0.5 * s, -3 * s, 2 * s, tall);
          } else ctx.rect((from - 3.5) * s, (j - 3) * s, (row.lastIndexOf("1") - from + 1) * s, tall);
        });
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (alive || popped < POPS) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return createPortal(<canvas ref={ref} className="hearts" aria-hidden />, document.body);
}
