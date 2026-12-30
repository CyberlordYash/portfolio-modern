"use client";

import { useEffect, useState } from "react";

// Lets home-screen entrances wait for PageLoader to finish instead of playing behind it.
const EVENT = "page-loader:done";
let done = false;
let holds = 0;

export function signalLoaderDone() {
  if (done) return;
  done = true;
  window.dispatchEvent(new Event(EVENT));
}

/** Keeps the loader up for something slow to start (it still has its own
    limit). Returns the release, safe to call more than once. */
export function holdLoader() {
  let held = true;
  holds++;
  return () => {
    if (held) holds--;
    held = false;
  };
}
export const loaderHeld = () => holds > 0;

export function useLoaderDone() {
  const [ready, setReady] = useState(done);

  useEffect(() => {
    if (done) {
      setReady(true);
      return;
    }
    const on = () => setReady(true);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);

  return ready;
}
