"use client";

import { useEffect, useRef } from "react";
import { useScrollFrame } from "./useScrollFrame";

/* Strips far round the curve are off screen or nearly black. */
const inSight = (leaf: HTMLElement) =>
  leaf.style.visibility !== "hidden" && parseFloat(leaf.style.getPropertyValue("--d0") || "0") < 0.6;

/* A looping film on a curved panel. The panel is cut into strips, so one
   hidden video paints them all: each strip (and its reflection) has a
   canvas over the still picture showing its own part of the frame. It
   plays only while the panel is in sight; the picture underneath is the
   film's first frame, and stays if the film can't play. */
export default function Film({ src, order }: { src: string; order: number }) {
  const video = useRef<HTMLVideoElement>(null);
  const strips = useRef<{ leaf: HTMLElement; ctx: CanvasRenderingContext2D; k: number; n: number; w: number }[]>([]);
  const range = useRef({ top: 0, end: 0 });
  const seen = useRef(false);

  const asked = useRef(0);
  const look = () => {
    asked.current = 0;
    const v = video.current;
    if (!v) return;
    const { top, end } = range.current;
    const now = window.scrollY > top && window.scrollY < end && strips.current.some(({ leaf }) => inSight(leaf));
    if (now === seen.current) return;
    seen.current = now;
    if (!now) v.pause();
    else if (v.src) v.play().catch(() => {});
  };

  const paint = () => {
    const v = video.current;
    if (!v || v.readyState < 2) return;
    for (const { leaf, ctx, k, n, w } of strips.current) {
      if (leaf.style.visibility === "hidden") continue;
      const { width, height } = ctx.canvas;
      // Windows are a pixel wider than their share, to close the seams.
      const part = v.videoWidth / n;
      ctx.drawImage(v, k * part, 0, (part * w) / (w - 1), v.videoHeight, 0, 0, width, height);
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
      strips.current = leaves.flatMap((leaf, k) =>
        Array.from(leaf.querySelectorAll("canvas")).flatMap((c) => {
          const w = c.offsetWidth;
          const ctx = w > 1 && c.getContext("2d", { alpha: false });
          if (!ctx) return [];
          // The reflection is dim and small in the eye: half the detail will do.
          const res = Math.min(window.devicePixelRatio || 1, 2) * (c.dataset.film === "mirror" ? 0.5 : 1);
          const W = Math.round(w * res);
          const H = Math.round(c.offsetHeight * res);
          if (c.width !== W || c.height !== H) {
            c.width = W;
            c.height = H;
          }
          return [{ leaf, ctx, k, n: leaves.length, w }];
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
