"use client";

import type { IconType } from "react-icons";
import { SiAnsible, SiCplusplus, SiGo, SiRust, SiTerraform } from "react-icons/si";
import React, { useRef, useState } from "react";
import Image from "next/image";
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
import TerminalSnake from "@/app/TerminalSnake";
import { Masthead } from "./Chrome";
import Sea from "./Sea";
import { useScrollFrame, useStill } from "./useScrollFrame";

const pad = (n: number) => String(n).padStart(2, "0");
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/* ══ (03) On the job ═══════════════════════════════════════════════
   The role stays pinned on the left while its work scrolls past on the
   right, each line lighting up word by word as it's reached. */
export function Duties() {
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const rows = useRef<{ el: HTMLElement; top: number; h: number; job: number; words: HTMLElement[]; lit: number }[]>([]);

  useScrollFrame(
    (scroll) => {
      const vh = window.innerHeight;
      let job = 0;
      for (const r of rows.current) {
        const y = r.top - scroll;
        if (y < vh * 0.62) job = r.job;
        const lit = Math.round(clamp01((vh * 0.84 - y) / (vh * 0.3 + r.h * 0.5)) * r.words.length);
        if (lit === r.lit) continue;
        r.words.forEach((w, i) => (w.style.opacity = i < lit ? "1" : ""));
        r.lit = lit;
      }
      setActive(job);
    },
    () => {
      if (!root.current) return;
      rows.current = Array.from(root.current.querySelectorAll<HTMLElement>("[data-duty]")).map((el) => ({
        el,
        top: el.getBoundingClientRect().top + window.scrollY,
        h: el.offsetHeight,
        job: Number(el.dataset.duty),
        words: Array.from(el.querySelectorAll<HTMLElement>("[data-w]")),
        lit: -1,
      }));
    },
  );

  return (
    <section ref={root} id="duties" data-scene="duties" className="duties grid4">
      <aside className="duties__side">
        <p className="cap sec">
          <i className="dot" /> On the job · {pad(JOBS.length)} roles
        </p>
        <div className="duties__card">
          {JOBS.map((j, i) => (
            <div key={j.idx} className="jobcard" style={{ "--tint": j.tint } as React.CSSProperties} data-on={i === active || undefined} aria-hidden={i !== active}>
              <span className="jobcard__logo">
                <Image src={j.logo} alt="" fill sizes="96px" loading="eager" />
              </span>
              <div>
                <p className="jobcard__name tint">{j.company}</p>
                <p className="cap">{j.role}</p>
                <p className="cap cap--dim">
                  {j.period}
                  <br />
                  {j.location}
                </p>
                {j.link && (
                  <a className="pill cap" href={j.link.href} target="_blank" rel="noopener noreferrer" tabIndex={i === active ? 0 : -1}>
                    {j.link.label} ↗
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </aside>

      <div className="duties__list">
        {JOBS.map((j, ji) => (
          <div key={j.idx} id={`job-${j.idx}`} className="duties__job" style={{ "--tint": j.tint } as React.CSSProperties}>
            <header>
              <h3 className="tint">{j.company}</h3>
              <p>{j.summary}</p>
            </header>
            <ol>
              {j.bullets.map((b, bi) => (
                <li key={b} data-duty={ji}>
                  <p className="cap duties__no">
                    <span className="is-accent">
                      {pad(bi + 1)} / {pad(j.bullets.length)}
                    </span>
                    <i />
                  </p>
                  <p className="duties__text">
                    {b.split(" ").map((w, i) => (
                      <React.Fragment key={i}>
                        <span data-w>{w}</span>{" "}
                      </React.Fragment>
                    ))}
                  </p>
                </li>
              ))}
            </ol>
            <p className="cap cap--dim duties__tech">{j.tech.join(" · ")}</p>
          </div>
        ))}
      </div>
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
        <h2 className="big">
          I ship with agents,
          <br />
          <span className="dim">not autocomplete.</span>
        </h2>
        <div className="ai__cols">
          <p className="mono">
            I run Claude Code as a harness: parallel sub-agents explore, plan and build, while I own the architecture
            and review every diff.
          </p>
          <dl className="spec">
            {AI_WORKFLOW.map((w, i) => (
              <div key={w.k} data-on={i === step || undefined}>
                <dt>
                  <span>{pad(i + 1)}</span> {w.k}
                </dt>
                <dd>{w.v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="cap cap--dim">{AI_TOOLS.join(" · ")}</p>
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
        <h2 className="big">
          What I reach
          <br />
          for first.
        </h2>
        <ul className="core">
          {CORE.map((c) => {
            const Logo = LOGOS[c.name];
            return (
              <li key={c.name}>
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
          <p className="cap">Infrastructure as code</p>
          <p className="iac__tool">
            <SiTerraform aria-hidden />
            Terraform
          </p>
          <p className="iac__tool">
            <SiAnsible aria-hidden />
            Ansible
          </p>
        </div>
        <div className="domains">
          <p className="cap sec">Working knowledge</p>
          <dl>
            {DOMAINS.map((d) => (
              <div key={d.label}>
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
        <h2 className="big">Hi, I’m Yash.</h2>
        <p className="mono">
          Order execution, event pipelines, the storage underneath: the machinery that only gets noticed when it stops.
          Most of my time goes to making things faster without making them wrong, which is a harder trade than it sounds.
        </p>
        <p className="mono">
          I’m from Greater Noida, now based in Bengaluru. I studied Computer Science at IIIT Sonepat, and spent most of
          those evenings on competitive programming. It still shows in how I approach a problem: work out the bound
          first, then write the code. Outside work I lift, and I write up what I learn.
        </p>
        <dl className="facts">
          {FACTS.map((f) => (
            <div key={f.k} className="facts__row">
              <dt className="cap cap--dim">{f.k}</dt>
              <dd>{f.v}</dd>
            </div>
          ))}
          <div>
            <dt className="cap cap--dim">Education · 2021 — 2025</dt>
            <dd>
              B.Tech, Computer Science &amp; Engineering
              <br />
              IIIT Sonepat, Haryana
            </dd>
          </div>
          <div className="facts__links">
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
   floats it next to the cursor. */
export function Index() {
  const peek = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(-1);
  const move = (e: React.PointerEvent) => {
    const el = peek.current;
    if (!el || e.pointerType !== "mouse") return;
    const x = Math.min(e.clientX + 28, window.innerWidth - el.offsetWidth - 24);
    const y = Math.min(Math.max(e.clientY - el.offsetHeight / 2, 110), window.innerHeight - el.offsetHeight - 24);
    el.style.transform = `translate3d(${x}px,${y}px,0)`;
  };
  return (
    <section id="index" data-scene="index" className="index grid4">
      <div className="index__main">
        <p className="cap sec">(08) Credentials</p>
        <h2 className="big">Paper that backs it up.</h2>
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
              <li key={c.title} onPointerEnter={() => setShown(i)}>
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
        <h2 className="big">How I go about it.</h2>
        <ol className="phases">
          {PHASES.map((p, i) => (
            <li key={p.title}>
              <span className="cap cap--dim">{pad(i + 1)}</span>
              <h3>{p.title}</h3>
              <p className="mono">{p.body}</p>
            </li>
          ))}
        </ol>
      </div>
      <div ref={peek} className="peek" data-on={shown >= 0 || undefined} aria-hidden>
        {CERTS.map((c, i) => (
          <Image key={c.title} src={c.image} alt="" sizes="360px" style={{ opacity: i === shown ? 1 : 0 }} />
        ))}
      </div>
    </section>
  );
}
