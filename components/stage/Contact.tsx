"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { EMAIL, LINKS, PHASES } from "@/data/portfolio";
import { go } from "./Chrome";
import { useScrollFrame, useStill } from "./useScrollFrame";

/* ══════════════════════════════════════════════════════════════════
   (10) CONTACT — the page zooms out of its own last section and turns
   out to be one frame on a board. The empty one is theirs; the keyboard
   sits underneath, selected in an inspector.
══════════════════════════════════════════════════════════════════ */

const Mini = {
  hero: (
    <div className="mini mini--mid">
      <b style={{ fontSize: "3em" }}>yash sachan</b>
    </div>
  ),
  ride: (
    <div className="mini mini--mid mini--row">
      <b style={{ fontSize: "2.4em" }}>Zanska</b>
      <span className="mini__board">
        <Image src="/work/nubra-poster.webp" alt="" fill unoptimized />
      </span>
    </div>
  ),
  duties: (
    <div className="mini mini--mid">
      <Image src="/work/zanskar-d.webp" alt="" fill unoptimized style={{ objectFit: "cover", objectPosition: "100% 40%" }} />
      <b style={{ fontSize: "2em", position: "relative" }}>Open the work</b>
    </div>
  ),
  projects: (
    <div className="mini mini--mid mini--row">
      <span className="mini__shot">
        <Image src="/projects/oms.webp" alt="" fill unoptimized />
      </span>
      <b style={{ fontSize: "2.8em" }}>OMS</b>
    </div>
  ),
  ai: (
    <div className="mini mini--pad">
      <b style={{ fontSize: "1.7em" }}>
        I ship with agents,
        <br />
        <span className="dim">not autocomplete.</span>
      </b>
    </div>
  ),
  stack: (
    <div className="mini mini--pad mini--paper">
      <b style={{ fontSize: "1.9em" }}>
        What I reach
        <br />
        for first.
      </b>
      <span>Go · C++ · Rust</span>
    </div>
  ),
  method: (
    <div className="mini mini--method">
      <b style={{ fontSize: "1.5em" }}>How I go about it.</b>
      {PHASES.map((p) => (
        <span key={p.title}>
          <b>{p.title}</b>
        </span>
      ))}
    </div>
  ),
};

const FRAMES: { name: string; to: string; body: React.ReactNode }[] = [
  { name: "Hero", to: "home", body: Mini.hero },
  { name: "Work", to: "work", body: Mini.ride },
  { name: "On the job", to: "duties", body: Mini.duties },
  { name: "Projects", to: "projects", body: Mini.projects },
  { name: "AI", to: "ai", body: Mini.ai },
  { name: "Stack", to: "stack", body: Mini.stack },
  { name: "Method", to: "index", body: Mini.method },
];
const FOCUS = 6; // the frame it zooms out of

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

export default function Contact() {
  const root = useRef<HTMLElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const low = useRef<HTMLDivElement>(null);
  const still = useStill();
  const g = useRef({ top: 0, run: 1, s: 4, x: 0, y: 0 });
  const [copied, setCopied] = useState(false);

  useScrollFrame(
    (scroll) => {
      const el = grid.current;
      if (!el || !low.current) return;
      if (still || window.innerWidth < 900) {
        el.style.transform = "";
        el.style.opacity = "";
        low.current.style.opacity = "1";
        low.current.style.transform = "";
        return;
      }
      const p = Math.min(1, Math.max(0, (scroll - g.current.top) / g.current.run));
      const t = ease(Math.min(1, Math.max(0, (p - 0.04) / 0.6)));
      const s = g.current.s + (1 - g.current.s) * t;
      el.style.transform = `translate3d(${g.current.x * (1 - t)}px,${g.current.y * (1 - t)}px,0) scale(${s})`;
      // Held back until the scene pins, or its opening frame would scroll
      // in as a second copy of the section above.
      el.style.opacity = String(Math.min(1, Math.max(0, p / 0.05)));
      const seen = Math.min(1, Math.max(0, (p - 0.5) / 0.2));
      low.current.style.opacity = String(seen);
      low.current.style.transform = `translate3d(0,${((1 - seen) ** 2 * 36).toFixed(1)}px,0)`;
    },
    () => {
      const r = root.current;
      const el = grid.current;
      const f = el?.children[FOCUS]?.querySelector<HTMLElement>("[data-screen]");
      if (!r || !el || !f) return;
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      // Frame box relative to the grid, untouched by the live transform.
      let fx = f.offsetWidth / 2;
      let fy = f.offsetHeight / 2;
      for (let n: HTMLElement | null = f; n && n !== el; n = n.offsetParent as HTMLElement | null) {
        fx += n.offsetLeft;
        fy += n.offsetTop;
      }
      const s = (vw / f.offsetWidth) * 1.02;
      // Origin is top-left: put the frame's centre at the screen's centre.
      g.current = {
        top: r.getBoundingClientRect().top + window.scrollY,
        run: Math.max(1, r.offsetHeight - vh),
        s,
        x: vw / 2 - (el.offsetLeft + fx * s),
        y: vh / 2 - (el.offsetTop + fy * s),
      };
    },
    [still],
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard over plain HTTP; the mailto link beside it still works.
    }
  };

  return (
    <>
      <section ref={root} id="contact" data-scene="contact" data-box-y={-0.275} className={`contact ${still ? "contact--still" : ""}`}>
        <div className="contact__stage">
          <div ref={grid} className="frames">
            {FRAMES.map((f, i) => (
              <a key={f.name} href={`#${f.to}`} onClick={go(f.to)} className="frame">
                <span className="cap cap--dim frame__cap">
                  <span>
                    0{i + 1}&ensp;{f.name}
                  </span>
                  <span>1440 × 900</span>
                </span>
                <span data-screen className="frame__screen" aria-hidden>
                  {f.body}
                </span>
              </a>
            ))}
            <a href={`mailto:${EMAIL}`} className="frame frame--yours">
              <span className="cap frame__cap">
                <span className="is-accent">08&ensp;Your system</span>
                <span className="cap--dim">1440 × 900</span>
              </span>
              <span data-screen className="frame__screen">
                +
              </span>
            </a>
          </div>

          <div ref={low} className="contact__low">
            <div className="contact__ask">
              <p className="cap">(10) Contact</p>
              <h2>
                Got something that
                <br />
                needs to stay up?
              </h2>
            </div>
            <div className="inspect" data-inspect aria-hidden>
              <span className="cap">canvas#rider · 1 robot, 88 keys</span>
              <i />
              <i />
              <i />
              <i />
            </div>
            <div className="contact__do">
              <p className="mono">
                I’m open to backend and infrastructure roles, and happy to talk through anything involving latency,
                throughput, or systems that have outgrown their original design.
              </p>
              <a className="btn cap" href={`mailto:${EMAIL}`}>
                <span className="solid">Get in touch →</span>
              </a>
              <button type="button" className="cap contact__copy" onClick={copy} aria-live="polite">
                {copied ? "Copied ✓" : EMAIL}
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer className="foot">
        <a className="foot__mail" data-rise href={`mailto:${EMAIL}`}>
          {EMAIL}
        </a>
        <div className="grid4 foot__cols">
          <dl data-rise>
            <dt className="cap cap--dim">Role</dt>
            <dd>Software Engineer, Zanskar Securities</dd>
            <dt className="cap cap--dim">Location</dt>
            <dd>Bengaluru, IN · IST</dd>
            <dt className="cap cap--dim">Response</dt>
            <dd>Within 24 hours</dd>
          </dl>
          <ul data-rise>
            <li className="cap cap--dim">Elsewhere</li>
            {Object.entries({ GitHub: LINKS.github, LinkedIn: LINKS.linkedin, LeetCode: LINKS.leetcode, CodeChef: LINKS.codechef }).map(
              ([k, v]) => (
                <li key={k}>
                  <a href={v} target="_blank" rel="noopener noreferrer">
                    {k} ↗
                  </a>
                </li>
              ),
            )}
          </ul>
          <ul data-rise>
            <li className="cap cap--dim">On this site</li>
            {[
              ["Worklog (private)", "/worklog"],
              ["Gym (private)", "/gym"],
            ].map(([k, v]) => (
              <li key={v}>
                <Link href={v}>{k}</Link>
              </li>
            ))}
          </ul>
          <p className="cap cap--dim foot__end">
            © {new Date().getFullYear()} Yash Sachan
            <br />
            <a href="#home" onClick={go("home")}>
              Back to top ↑
            </a>
          </p>
        </div>
      </footer>
    </>
  );
}
