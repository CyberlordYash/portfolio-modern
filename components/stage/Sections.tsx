"use client";

import type { IconType } from "react-icons";
import { SiAnsible, SiCplusplus, SiGo, SiRust, SiTerraform } from "react-icons/si";
import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AI_TOOLS,
  AI_TRACKS,
  AI_WORKFLOW,
  CERTS,
  CORE,
  DOMAINS,
  FACTS,
  JOBS,
  PHASES,
  RECOGNITION,
} from "@/data/portfolio";
import { CASES } from "@/data/work";
import { onFrame } from "@/lib/frame-loop";
import { spring, step } from "@/lib/spring";
import TerminalSnake from "@/app/TerminalSnake";
import { Masthead } from "./Chrome";
import Sea from "./Sea";
import { comeback } from "./comeback";
import { useScrollFrame, useStill } from "./useScrollFrame";

const pad = (n: number) => String(n).padStart(2, "0");
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/* ══ (03) On the job ═══════════════════════════════════════════════
   One full-screen panel per job over a wall of the product's own screens.
   Each slides over the last, and opens that job's page. Its picture eases
   back to size as it arrives, and dims as the next one covers it. */
export function Duties() {
  const root = useRef<HTMLElement>(null);
  const box = useRef({ top: 0, pitch: 1, pics: [] as HTMLElement[] });
  const still = useStill();
  useScrollFrame(
    (scroll) => {
      const { top, pitch, pics } = box.current;
      const vh = window.innerHeight;
      const arrived = (i: number) => (still ? 1 : clamp01((scroll + vh - top - i * pitch) / vh));
      pics.forEach((pic, i) => {
        const scale = `scale(${(1 + 0.16 * (1 - arrived(i)) ** 1.6).toFixed(4)})`;
        const img = pic.lastElementChild as HTMLElement;
        if (img.style.transform !== scale) img.style.transform = scale;
        const seen = String(i < pics.length - 1 && !still ? 1 - 0.65 * arrived(i + 1) : 1);
        if (pic.style.opacity !== seen) pic.style.opacity = seen;
      });
    },
    () => {
      const el = root.current;
      if (!el) return;
      const [first, second] = Array.from(el.querySelectorAll<HTMLElement>(".duty"));
      box.current = {
        top: el.getBoundingClientRect().top + window.scrollY,
        pitch: first.offsetHeight + parseFloat(getComputedStyle(second).marginTop),
        pics: Array.from(el.querySelectorAll("picture")),
      };
    },
    [still],
  );
  return (
    <section ref={root} id="duties" data-scene="duties" className="duties" aria-label="On the job">
      {CASES.map((c) => {
        const j = JOBS[c.job];
        return (
          <article key={c.slug} id={`job-${j.idx}`} className="duty" style={{ "--tint": j.tint } as React.CSSProperties}>
            <picture>
              <source media="(max-width: 899px)" srcSet={`/work/${c.slug}-m.webp`} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/work/${c.slug}-d.webp`} alt="" loading="eager" decoding="async" />
            </picture>
            <div className="duty__in">
              <p className="duty__at cap" data-rise>
                <span>
                  <span className="is-accent">({j.idx})</span> {j.company}
                </span>
                <span>{j.role}</span>
              </p>
              <h3 data-rise>
                {c.verb} <span className="tint">{c.made}</span>
              </h3>
              <p className="duty__lead" data-rise>{c.behind}</p>
              <p className="duty__about" data-rise>{c.focus}</p>
              <ul className="cap" data-rise>
                {c.fields.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <Link href={`/work/${c.slug}`} className="duty__open cap" onClick={() => (comeback.y = window.scrollY)} aria-label={`Open my work on ${c.made}, at ${j.company}`}>
                {/* The robot stands by the link, so only what is inside it moves. */}
                <span className="solid" data-rise>
                  Open the work →
                </span>
              </Link>
            </div>
          </article>
        );
      })}
    </section>
  );
}

/* ══ (05) AI engineering ═══════════════════════════════════════════
   Claude's colour, as an accent only. Scrolling turns the spark and
   walks the workflow. */
const RAYS = 12;

export function AI() {
  const card = useRef<HTMLDivElement>(null);
  const spark = useRef<SVGGElement>(null);
  const box = useRef({ top: 0, h: 1 });
  const [step, setStep] = useState(0);
  const still = useStill();

  useScrollFrame(
    (scroll) => {
      const vh = window.innerHeight;
      // 0 as the card's middle enters the screen, 1 as it nears the top.
      const p = clamp01((scroll + vh - box.current.top - box.current.h * 0.5) / (vh * 0.75));
      setStep(Math.min(AI_WORKFLOW.length - 1, Math.floor(p * AI_WORKFLOW.length)));
      if (spark.current) spark.current.style.transform = still ? "" : `rotate(${(p * 120).toFixed(2)}deg)`;
    },
    () => {
      if (!card.current) return;
      box.current = { top: card.current.getBoundingClientRect().top + window.scrollY, h: card.current.offsetHeight };
    },
    [still],
  );

  return (
    <section id="ai" data-scene="ai" className="ai grid4">
      <div>
        <p className="cap sec">(05) AI engineering</p>
        <svg className="ai__spark" viewBox="-100 -100 200 200" aria-hidden>
          <g ref={spark}>
            {Array.from({ length: RAYS }, (_, i) => (
              <path
                key={i}
                d={i % 2 ? "M-4 -8 L-7.5 -76 Q0 -83 7.5 -76 L4 -8Z" : "M-4 -8 L-8.5 -92 Q0 -100 8.5 -92 L4 -8Z"}
                transform={`rotate(${i * (360 / RAYS)})`}
              />
            ))}
          </g>
        </svg>
      </div>
      <div ref={card} className="ai__main">
        <h2 className="big" data-rise>
          I ship with agents,
          <br />
          <span className="dim">not autocomplete.</span>
        </h2>
        <div className="ai__cols">
          <p className="mono" data-rise>
            I run Claude Code as a harness: parallel sub-agents explore, plan and build, while I own the architecture
            and review every diff.
          </p>
          <dl className="spec">
            {AI_WORKFLOW.map((w, i) => (
              <div key={w.k} data-rise data-on={i === step || undefined}>
                <dt>
                  <span>{pad(i + 1)}</span> {w.k}
                </dt>
                <dd>{w.v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="cap cap--dim" data-rise>{AI_TOOLS.join(" · ")}</p>
      </div>
    </section>
  );
}

/* The board parks above each column in turn; its column lights up. */
export function Tracks() {
  const root = useRef<HTMLElement>(null);
  const box = useRef({ top: 0, span: 1 });
  const [on, setOn] = useState(0);
  useScrollFrame(
    (scroll) => {
      const p = (scroll - box.current.top) / box.current.span;
      setOn(Math.min(AI_TRACKS.length - 1, Math.max(0, Math.floor(p * AI_TRACKS.length + 0.08))));
    },
    () => {
      if (!root.current) return;
      // The last screen of this section is the wedge rising over it.
      box.current = {
        top: root.current.getBoundingClientRect().top + window.scrollY,
        span: Math.max(1, root.current.offsetHeight - window.innerHeight * 2),
      };
    },
  );
  return (
    <section ref={root} data-scene="tracks" className="tracks">
      <div className="tracks__stage grid4">
        <h3 className="cap sec">Where the AI work lands</h3>
        {AI_TRACKS.map((t, i) => (
          <article key={t.label} data-track data-on={i === on || undefined} className="track">
            <p className="cap is-accent">{pad(i + 1)}</p>
            <h4>{t.label}</h4>
            <p className="track__title">{t.title}</p>
            <p className="track__body">{t.body}</p>
            <p className="cap cap--dim">{t.stack}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ══ (06) Stack ════════════════════════════════════════════════════
   A sheet of paper cut on the diagonal. It carries its own dark copy
   of the masthead, so the masthead changes colour along the cut. */
const LOGOS: Record<string, IconType> = { Go: SiGo, "C++": SiCplusplus, Rust: SiRust };

export function Stack() {
  return (
    <section id="stack" data-scene="stack" data-tone="light" className="stack">
      <Masthead ghost />
      <div className="stack__in">
        <p className="cap sec">(06) Stack</p>
        <h2 className="big" data-rise>
          What I reach
          <br />
          for first.
        </h2>
        <ul className="core">
          {CORE.map((c) => {
            const Logo = LOGOS[c.name];
            return (
              <li key={c.name} data-rise>
                <h3>
                  <Logo aria-hidden />
                  {c.name}
                </h3>
                <p className="cap">{c.label}</p>
                <p className="mono">{c.desc}</p>
              </li>
            );
          })}
        </ul>
        <div className="iac">
          <p className="cap" data-rise>Infrastructure as code</p>
          <p className="iac__tool" data-rise>
            <SiTerraform aria-hidden />
            Terraform
          </p>
          <p className="iac__tool" data-rise>
            <SiAnsible aria-hidden />
            Ansible
          </p>
        </div>
        <div className="domains">
          <p className="cap sec">Working knowledge</p>
          <dl>
            {DOMAINS.map((d) => (
              <div key={d.label} data-rise>
                <dt className="cap">{d.label}</dt>
                <dd>{d.techs.join(", ")}</dd>
              </div>
            ))}
          </dl>
        </div>
        <TerminalSnake />
      </div>
    </section>
  );
}

/* ══ (07) About ════════════════════════════════════════════════════ */
export function About() {
  return (
    <section id="about" data-scene="about" className="about">
      <Sea />
      <div className="about__caps cap">
        <span>(07) About</span>
      </div>
      <div className="grid4 about__in">
        <h2 className="big" data-rise>Hi, I’m Yash.</h2>
        <p className="mono" data-rise>
          Order execution, event pipelines, the storage underneath: the machinery that only gets noticed when it stops.
          Most of my time goes to making things faster without making them wrong, which is a harder trade than it sounds.
        </p>
        <p className="mono" data-rise>
          I’m from Greater Noida, now based in Bengaluru. I studied Computer Science at IIIT Sonepat, and spent most of
          those evenings on competitive programming. It still shows in how I approach a problem: work out the bound
          first, then write the code. Outside work I lift, and I write up what I learn.
        </p>
        <dl className="facts">
          {FACTS.map((f) => (
            <div key={f.k} className="facts__row" data-rise>
              <dt className="cap cap--dim">{f.k}</dt>
              <dd>{f.v}</dd>
            </div>
          ))}
          <div data-rise>
            <dt className="cap cap--dim">Education · 2021 — 2025</dt>
            <dd>
              B.Tech, Computer Science &amp; Engineering
              <br />
              IIIT Sonepat, Haryana
            </dd>
          </div>
          <div className="facts__links" data-rise>
            <dt className="cap cap--dim">Recognition</dt>
            {RECOGNITION.map((r) => (
              <dd key={r.label}>
                {r.href ? (
                  <a href={r.href} target="_blank" rel="noopener noreferrer">
                    {r.label} ↗
                  </a>
                ) : (
                  r.label
                )}
              </dd>
            ))}
          </div>
        </dl>
      </div>
    </section>
  );
}

/* ══ (08) Credentials · (09) Method ════════════════════════════════
   One long index beside the upright board and its rider. Hovering a certificate
   floats it next to the cursor, trailing it on a spring. */
export function Index() {
  const peek = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(-1);
  const still = useStill();
  const to = useRef({ x: 0, y: 0 });
  const seen = useRef(false);
  const move = (e: React.PointerEvent) => {
    const el = peek.current;
    if (!el || e.pointerType !== "mouse") return;
    to.current = {
      x: Math.min(e.clientX + 28, window.innerWidth - el.offsetWidth - 24),
      y: Math.min(Math.max(e.clientY - el.offsetHeight / 2, 110), window.innerHeight - el.offsetHeight - 24),
    };
  };
  const on = shown >= 0;
  useEffect(() => {
    const el = peek.current;
    seen.current = false;
    if (!on || !el) return;
    const [x, y, s] = [spring(), spring(), spring(0.86)];
    return onFrame((_, dt) => {
      if (!to.current.x) return;
      if (!seen.current || still) {
        // Opens where the cursor is, rather than flying in from the last place.
        seen.current = true;
        Object.assign(x, spring(to.current.x));
        Object.assign(y, spring(to.current.y));
        if (still) s.x = 1;
      }
      step(x, to.current.x, 2.6, 0.72, dt);
      step(y, to.current.y, 2.6, 0.72, dt);
      step(s, 1, 2.6, 0.55, dt);
      const lean = Math.max(-7, Math.min(7, x.v * 0.006));
      el.style.transform = `translate3d(${x.x.toFixed(1)}px,${y.x.toFixed(1)}px,0) rotate(${lean.toFixed(2)}deg) scale(${s.x.toFixed(4)})`;
    });
  }, [on, still]);
  return (
    <section id="index" data-scene="index" className="index grid4">
      <div className="index__main">
        <p className="cap sec">(08) Credentials</p>
        <h2 className="big" data-rise>Paper that backs it up.</h2>
        <ul className="certs" onPointerMove={move} onPointerLeave={() => setShown(-1)}>
          {CERTS.map((c, i) => {
            const row = (
              <>
                <span className="certs__name">{c.title}</span>
                <span className="cap cap--dim">
                  {c.issuer} · {c.category}
                </span>
                <span className="cap cap--dim certs__year">{c.year ?? ""}</span>
                <span className="cap certs__go">{c.link ? "View ↗" : "On file"}</span>
              </>
            );
            return (
              <li key={c.title} data-rise onPointerEnter={() => setShown(i)}>
                {c.link ? (
                  <a href={c.link} target="_blank" rel="noopener noreferrer">
                    {row}
                  </a>
                ) : (
                  <div>{row}</div>
                )}
              </li>
            );
          })}
        </ul>

        <p className="cap sec index__method">(09) Method</p>
        <h2 className="big" data-rise>How I go about it.</h2>
        <ol className="phases">
          {PHASES.map((p, i) => (
            <li key={p.title} data-rise>
              <span className="cap cap--dim">{pad(i + 1)}</span>
              <h3>{p.title}</h3>
              <p className="mono">{p.body}</p>
            </li>
          ))}
        </ol>
      </div>
      <div ref={peek} className="peek" data-on={on || undefined} aria-hidden>
        {CERTS.map((c, i) => (
          <Image key={c.title} src={c.image} alt="" sizes="360px" style={{ opacity: i === shown ? 1 : 0 }} />
        ))}
      </div>
    </section>
  );
}
