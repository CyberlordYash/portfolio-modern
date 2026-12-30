"use client";

import { useEffect, useRef } from "react";
import { useScrollFrame } from "./useScrollFrame";

/* A looping film on a curved panel. The panel is cut into strips, so one
   hidden video paints them all: each strip (and its reflection) has a
   canvas over the still picture showing its own part of the frame. It
   plays only while the panel is in sight; the picture underneath is the
   film's first frame, and stays if the film can't play. */
export default function Film({ src, order }: { src: string; order: number }) {
  const video = useRef<HTMLVideoElement>(null);
  const strips = useRef<{ leaf: HTMLElement; ctx: CanvasRenderingContext2D; k: number; n: number; w: number; mirror: boolean }[]>([]);
  /* The frame, unpacked once at the size it is shown, for the strips to copy from. */
  const sheet = useRef<CanvasRenderingContext2D | null>(null);
  const painted = useRef(0);
  const range = useRef({ top: 0, end: 0 });
  const seen = useRef(false);

  const asked = useRef(0);
  const look = () => {
    asked.current = 0;
    const v = video.current;
    if (!v) return;
    const { top, end } = range.current;
    const now = window.scrollY > top && window.scrollY < end && strips.current.some(({ leaf }) => leaf.style.visibility !== "hidden");
    if (now === seen.current) return;
    seen.current = now;
    if (!now) v.pause();
    else if (v.src) v.play().catch(() => {});
  };

  const paint = () => {
    const v = video.current;
    const s = sheet.current;
    if (!v || !s || v.readyState < 2) return;
    const { width: W, height: H } = s.canvas;
    s.drawImage(v, 0, 0, W, H);
    // The reflections are too dim to need every frame.
    const mirrors = painted.current++ % 4 === 0;
    for (const { leaf, ctx, k, n, w, mirror } of strips.current) {
      if (leaf.style.visibility === "hidden" || (mirror && !mirrors)) continue;
      // Windows are a pixel wider than their share, to close the seams.
      const part = W / n;
      ctx.drawImage(s.canvas, k * part, 0, (part * w) / (w - 1), H, 0, 0, ctx.canvas.width, ctx.canvas.height);
    }
  };

  useScrollFrame(
    () => {
      // Asked a frame later, once the ride has moved its strips. One already
      // on its way is left alone, or a steady scroll would put it off forever.
      if (!asked.current) asked.current = requestAnimationFrame(look);
    },
    () => {
      const panel = video.current?.closest<HTMLElement>(".stop__panel");
      const ride = panel?.closest<HTMLElement>(".ride");
      if (!panel || !ride) return;
      const top = ride.getBoundingClientRect().top + window.scrollY;
      range.current = { top: top - window.innerHeight, end: top + ride.offsetHeight };
      const leaves = Array.from(panel.querySelectorAll<HTMLElement>(".slice"));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      sheet.current ??= document.createElement("canvas").getContext("2d", { alpha: false });
      if (sheet.current) {
        const { canvas } = sheet.current;
        const W = Math.min(1152, Math.round(panel.offsetWidth * dpr));
        const H = Math.round((W * 10) / 16);
        if (canvas.width !== W || canvas.height !== H) Object.assign(canvas, { width: W, height: H });
      }
      painted.current = 0;
      strips.current = leaves.flatMap((leaf, k) =>
        Array.from(leaf.querySelectorAll("canvas")).flatMap((c) => {
          const w = c.offsetWidth;
          const ctx = w > 1 && c.getContext("2d", { alpha: false });
          if (!ctx) return [];
          const mirror = c.dataset.film === "mirror";
          const res = dpr * (mirror ? 0.4 : 1);
          const W = Math.round(w * res);
          const H = Math.round(c.offsetHeight * res);
          if (c.width !== W || c.height !== H) {
            c.width = W;
            c.height = H;
          }
          return [{ leaf, ctx, k, n: leaves.length, w, mirror }];
        }),
      );
      paint();
    },
  );

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;

    let frame = 0;
    const smart = "requestVideoFrameCallback" in v;
    const next = () => (frame = smart ? v.requestVideoFrameCallback(tick) : requestAnimationFrame(tick));
    const tick = () => {
      if (!v.paused) next();
      paint();
    };
    const stop = () => (smart ? v.cancelVideoFrameCallback(frame) : cancelAnimationFrame(frame));
    const start = () => {
      stop();
      next();
      // Shown only once painted: an empty canvas would black out the picture.
      paint();
      v.closest(".stop__panel")?.setAttribute("data-film", "");
    };
    v.addEventListener("playing", start);

    // Fetched once the page itself is done, one after another, so it's
    // ready before the reader gets there.
    let timer: ReturnType<typeof setTimeout>;
    const load = () => {
      timer = setTimeout(() => {
        v.src = src;
        if (seen.current) v.play().catch(() => {});
      }, 600 + order * 900);
    };
    if (document.readyState === "complete") load();
    else window.addEventListener("load", load, { once: true });
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(asked.current);
      asked.current = 0;
      window.removeEventListener("load", load);
      v.removeEventListener("playing", start);
      stop();
      v.pause();
    };
  }, [src, order]);

  return <video ref={video} className="film" muted loop playsInline preload="auto" tabIndex={-1} aria-hidden />;
}
