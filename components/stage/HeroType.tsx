"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { EMAIL, LINKS } from "@/data/portfolio";
import { useLoaderDone } from "@/lib/loader-ready";
import { scrollToTarget } from "@/lib/smooth-scroll";
import Hearts from "./Hearts";
import { onModelKey, signal, tap } from "./keys";
import { sfx } from "./sfx";

/* ══════════════════════════════════════════════════════════════════
   HERO — a wordmark you can type into

   The 3D keyboard types the name. From then on the giant line is a real
   prompt: whatever the visitor types (or clicks on the model) replaces
   it, and Enter runs it as a command. When they stop, the name returns.
══════════════════════════════════════════════════════════════════ */

const NAME = "yash sachan";
const MAX = 18;
const STEP = 85;
const PAUSE = 900; // no key for this long means they have stopped
const PHONE = "(max-width: 899px)";
const SOMEONE = 92584221; // one word gets a different answer
const print = (t: string) => Array.from(t).reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 0);
const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

const COMMANDS: Record<string, string> = {
  work: "#work",
  experience: "#work",
  projects: "#projects",
  ai: "#ai",
  stack: "#stack",
  about: "#about",
  certs: "#index",
  contact: "#contact",
  github: LINKS.github,
  linkedin: LINKS.linkedin,
  leetcode: LINKS.leetcode,
  email: `mailto:${EMAIL}`,
};

export default function HeroType() {
  const ready = useLoaderDone();
  const reduced = useReducedMotion();
  const root = useRef<HTMLElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLSpanElement>(null);
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [love, setLove] = useState(false);
  const [size, setSize] = useState(0);
  const [stacked, setStacked] = useState(false); // phones: a new line at the first space

  const cur = useRef("");
  const mine = useRef(false); // the visitor has taken over
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const inView = useRef(true);

  const write = useCallback((t: string) => {
    cur.current = t;
    setText(t);
  }, []);
  const stop = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  /* Clear the line, then type `word`, pressing the real keys as it goes. */
  const play = useCallback(
    (word: string, done?: () => void) => {
      stop();
      const from = cur.current;
      const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));
      let t = 0;
      for (let i = from.length - 1; i >= 0; i--) {
        later(() => {
          tap("Backspace", 40);
          write(from.slice(0, i));
        }, (t += 38));
      }
      t += from ? 180 : 0;
      Array.from(word).forEach((c, i) => {
        // A slightly uneven hand reads as typing; a metronome doesn't.
        t += STEP + (i % 3) * 22 + (c === " " ? 60 : 0);
        later(() => {
          tap(c);
          write(word.slice(0, i + 1));
        }, t);
      });
      if (done) later(done, t + 320);
    },
    [stop, write],
  );

  const run = useCallback(
    (raw: string) => {
      const cmd = raw.trim().toLowerCase();
      const to = COMMANDS[cmd];
      if (!cmd) return;
      if (!to) {
        setNote(`${cmd}: command not found`);
        signal("surprised");
        sfx.no();
        return;
      }
      setNote(`→ ${cmd}`);
      signal("happy");
      sfx.yes();
      if (to.startsWith("#")) scrollToTarget(to);
      else if (to.startsWith("mailto:")) window.location.href = to;
      else window.open(to, "_blank", "noopener,noreferrer");
      // Back to the name for when they return.
      timers.current.push(
        setTimeout(() => {
          mine.current = false;
          setNote(null);
          write(NAME);
        }, 1600),
      );
    },
    [write],
  );

  /* ── First words ── */
  useEffect(() => {
    if (!ready) return;
    if (reduced) {
      write(NAME);
      return;
    }
    const t = setTimeout(() => play(NAME, () => signal("hello")), 250);
    return () => {
      clearTimeout(t);
      stop();
    };
  }, [ready, reduced, play, stop, write]);

  useEffect(() => {
    if (!root.current) return;
    const io = new IntersectionObserver(([e]) => (inView.current = e.intersectionRatio > 0.35), {
      threshold: [0, 0.35, 0.7],
    });
    io.observe(root.current);
    return () => io.disconnect();
  }, []);

  /* ── The prompt ── */
  useEffect(() => {
    if (!ready) return;
    let idle: ReturnType<typeof setTimeout>;

    // The moment they stop, the name is simply back.
    const rest = (ms: number) => {
      clearTimeout(idle);
      idle = setTimeout(() => {
        mine.current = false;
        setNote(null);
        setLove(false);
        write(NAME);
      }, ms);
    };

    const feed = (key: string) => {
      if (!inView.current) return false;
      const printable = key.length === 1 && /[a-z0-9 .\-+/]/i.test(key);
      if (!printable && key !== "Backspace" && key !== "Enter") return false;
      if (key === " " && !mine.current) return false; // Space still scrolls until they've begun typing
      if (key === "Enter") {
        if (!mine.current) return false;
        if (print(cur.current) === SOMEONE) return true;
        stop();
        run(cur.current);
        rest(PAUSE * 2); // long enough to read the reply
        return true;
      }
      stop();
      setNote(null);
      if (!mine.current) {
        mine.current = true;
        write(key === "Backspace" ? cur.current.slice(0, -1) : key.toLowerCase());
      } else if (key === "Backspace") write(cur.current.slice(0, -1));
      else if (cur.current.length < MAX) write(cur.current + key.toLowerCase());
      const found = print(cur.current) === SOMEONE;
      setLove(found);
      if (found) signal("love");
      rest(found ? 4200 : PAUSE);
      return true;
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input,textarea,select,[contenteditable]")) return;
      // A focused link or button keeps its own Enter and Space.
      if ((e.key === "Enter" || e.key === " ") && t?.closest("a,button")) return;
      if (feed(e.key)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    const off = onModelKey(feed);
    return () => {
      window.removeEventListener("keydown", onKey);
      off();
      clearTimeout(idle);
    };
  }, [ready, play, run, stop, write]);

  /* ── Fit: the name spans the page; longer input shrinks to stay on it ── */
  const rows = (t: string) => {
    const at = stacked ? t.indexOf(" ") : -1;
    return at < 0 ? [t] : [t.slice(0, at), t.slice(at + 1)];
  };
  const longest = (t: string) => Math.max(...rows(t).map((r) => r.length));
  const fitted = longest(text) > longest(NAME) ? text : NAME;
  const lines = rows(text);
  useIso(() => {
    const fit = () => {
      if (!line.current || !ruler.current) return;
      setStacked(window.matchMedia(PHONE).matches);
      const w = line.current.clientWidth;
      const per = ruler.current.getBoundingClientRect().width / 100;
      if (per) setSize(Math.min(w / (per + 0.17), window.innerHeight * (stacked ? 0.16 : 0.42)));
    };
    fit();
    document.fonts.ready.then(fit);
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [fitted, stacked]);

  return (
    <section ref={root} id="home" className="hero" data-ready={ready || undefined}>
      <div className="grid4 hero__top">
        <p className="cap hero__no" data-rise>(01) Software engineer</p>
        <p className="hero__say" data-rise>
          I build backend systems that stay fast under load, and correct while they do.
        </p>
      </div>

      <h1 className="sr-only">Yash Sachan, software engineer</h1>
      <div ref={line} className="hero__line" data-love={love || undefined} aria-hidden style={{ fontSize: size || undefined, opacity: size ? 1 : 0 }}>
        <span ref={ruler} className="hero__ruler">
          {rows(fitted).join("\n")}
        </span>
        {lines.map((row, r) => (
          <span key={r} className="hero__text">
            {Array.from(row).map((c, i) => (
              <span key={`${i}${c}`} className="hero__char">
                {c}
              </span>
            ))}
            {r === lines.length - 1 &&
              (love ? (
                <svg className="hero__heart" viewBox="0 0 7 6" shapeRendering="crispEdges">
                  <path d="M1 0h2v1h1V0h2v1h1v2H6v1H5v1H4v1H3V5H2V4H1V3H0V1h1z" />
                </svg>
              ) : (
                <i className="hero__caret" />
              ))}
          </span>
        ))}
      </div>

      {love && <Hearts />}

      {/* Speaks only to answer a command. */}
      <p className="hero__note cap" aria-live="polite">
        {note}
      </p>
    </section>
  );
}
