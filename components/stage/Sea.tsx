"use client";

import { useEffect, useRef } from "react";

/* ══════════════════════════════════════════════════════════════════
   SEA — the night behind About

   A blue horizon, a few stars, and ridgelines in perspective, drawn far
   to near with each one hiding what's behind it. A still picture: it is
   painted once and again only when the section changes size, so it costs
   nothing while scrolling.
══════════════════════════════════════════════════════════════════ */

const LINES = 44;
const HORIZON = 0.235; // of the viewport's height, from the section's top

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function paint(cv: HTMLCanvasElement) {
  const ctx = cv.getContext("2d");
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  if (!ctx || !w || !h) return;
  const vh = window.innerHeight;
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const small = w < 900;
  const y0 = vh * HORIZON;

  const sky = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  sky.addColorStop(0, "rgb(92 116 255 / 0.8)");
  sky.addColorStop(0.22, "rgb(38 60 255 / 0.46)");
  sky.addColorStop(0.6, "rgb(20 32 150 / 0.16)");
  sky.addColorStop(1, "rgb(0 0 0 / 0)");
  ctx.save();
  ctx.translate(w / 2, y0);
  ctx.scale(w * (small ? 0.85 : 0.52), y0 * 1.05);
  ctx.fillStyle = sky;
  ctx.fillRect(-1, -1, 2, 1);
  ctx.restore();

  // The same scatter every time, not Math.random.
  ctx.fillStyle = "#cfd7ff";
  for (let i = 1; i < w / 16; i++) {
    const r = (k: number) => Math.abs(Math.sin(i * k) * 43758.5453) % 1;
    const y = r(78.233) * y0;
    const s = r(37.719);
    const d = s > 0.8 ? 1.8 : 1.1;
    ctx.globalAlpha = (0.15 + 0.6 * s) * (1 - y / y0) ** 0.5;
    ctx.fillRect(r(12.9898) * w, y, d, d);
  }

  const ink = ctx.createLinearGradient(0, 0, w, 0);
  ink.addColorStop(0, "rgb(40 62 255 / 0.25)");
  ink.addColorStop(0.24, "#3148ff");
  ink.addColorStop(0.5, "#b9c5ff");
  ink.addColorStop(0.76, "#3148ff");
  ink.addColorStop(1, "rgb(40 62 255 / 0.25)");
  ctx.strokeStyle = ink;
  ctx.fillStyle = "#000";
  ctx.lineJoin = "round";
  for (let i = 0; i < LINES; i++) {
    const k = i / (LINES - 1);
    const near = k ** 2.1; // lines bunch up towards the horizon
    const y = mix(y0, h, near);
    const spread = mix(0.34, 1.5, near) * (small ? 420 : 760);
    const amp = mix(1.5, vh * 0.075, near ** 0.8);
    const deep = i * 0.42;
    // Full strength around the board, a whisper behind the copy.
    const quiet = mix(1, 0.28, smooth(vh * 0.44, vh * 0.62, y)) * (1 - smooth(h * 0.72, h * 0.98, y));
    const crest = new Path2D();
    for (let x = 0; x <= w + 6; x += 6) {
      const u = (x - w / 2) / spread;
      const a = Math.sin(u * 3.1 + deep * 0.7 + 1.5);
      const b = Math.sin(u * 7.3 - deep * 1.3 - 2.2) * 0.45;
      const c = Math.sin(u * 1.2 + deep * 0.35 + 0.8);
      const yy = y - Math.max(0, (a + b) * 0.6 + c * 0.5) ** 1.6 * amp;
      if (x) crest.lineTo(x, yy);
      else crest.moveTo(x, yy);
    }
    // Black water first, hiding the lines further back; then its crest.
    const body = new Path2D(crest);
    body.lineTo(w + 6, y + 80);
    body.lineTo(0, y + 80);
    ctx.globalAlpha = 1;
    ctx.fill(body);
    ctx.globalAlpha = mix(0.35, 0.95, smooth(0, 0.35, k)) * quiet;
    ctx.lineWidth = mix(0.7, 1.35, near);
    ctx.stroke(crest);
  }
}

export default function Sea() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    // Also fires once on observe, which is the first paint.
    const ro = new ResizeObserver(() => paint(cv));
    ro.observe(cv);
    return () => ro.disconnect();
  }, []);
  return <canvas ref={ref} className="sea" aria-hidden />;
}
