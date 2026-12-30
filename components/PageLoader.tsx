"use client";

import { useEffect, useState } from "react";
import { loaderHeld, signalLoaderDone } from "@/lib/loader-ready";

/* A black hole seen edge-on: its bright line draws out from the centre
   while the page loads, reaches both edges, then splits in two and the
   dark parts between the halves.

   Every move is CSS on `transform`, which the browser runs away from the
   page's own work: it starts with the first paint, before any script, and
   stays smooth while the page is busy. */

const DRAW_MS = 620; // the line holds at REST for at least this long in all
const FULL_MS = 460;
const OPEN_MS = 950;
const HOLD_MS = 1600; // longest wait for the 3D scene once the page has loaded
const FALLBACK_MS = 5000;
const REST = 0.22; // share of the width it holds at until the page has loaded


export default function PageLoader() {
  const [phase, setPhase] = useState<"draw" | "full" | "open" | "gone">("draw");

  useEffect(() => {
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let loadedAt = 0;
    // A timer, not frames: those stop in a background tab, and `load` can hang.
    const poll = setInterval(() => {
      const now = performance.now(); // since the visit began, as the line has been drawing all along
      if (document.readyState === "complete") loadedAt ||= now;
      const ready = loadedAt > 0 && (!loaderHeld() || now - loadedAt > HOLD_MS);
      if (now < FALLBACK_MS && !(ready && now > (quick ? 100 : DRAW_MS))) return;
      clearInterval(poll);
      setPhase("full");
    }, 40);
    return () => clearInterval(poll);
  }, []);

  useEffect(() => {
    if (phase === "full") {
      const t = setTimeout(() => setPhase("open"), FULL_MS);
      return () => clearTimeout(t);
    }
    if (phase === "open") {
      signalLoaderDone();
      const t = setTimeout(() => setPhase("gone"), OPEN_MS + 50);
      return () => clearTimeout(t);
    }
  }, [phase]);

  if (phase === "gone") return null;
  const open = phase === "open";
  const half = "absolute inset-x-0 h-[calc(50%+1px)] bg-paper will-change-transform transition-transform ease-[cubic-bezier(0.7,0,0.12,1)] motion-reduce:transition-none";
  return (
    <div aria-hidden className={`fixed inset-0 z-[9999] overflow-hidden ${open ? "pointer-events-none" : ""}`}>
      {/* Each half carries its own copy of the line on its edge, so the line itself seems to split. */}
      <div className={`${half} top-0 ${open ? "-translate-y-full" : ""}`} style={{ transitionDuration: `${OPEN_MS}ms` }}>
        {open && <span className="horizon bottom-0" />}
      </div>
      <div className={`${half} bottom-0 ${open ? "translate-y-full" : ""}`} style={{ transitionDuration: `${OPEN_MS}ms` }}>
        {open && <span className="horizon top-0" />}
      </div>
      {!open && (
        <div
          className="absolute inset-x-0 top-1/2 will-change-transform"
          style={{ transform: `scaleX(${phase === "full" ? 1 : REST})`, transition: `transform ${FULL_MS}ms cubic-bezier(0.6, 0, 0.2, 1)` }}
        >
          <span className="horizon horizon--draw">
            <i />
          </span>
        </div>
      )}
    </div>
  );
}
