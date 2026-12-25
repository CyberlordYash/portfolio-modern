"use client";

import React, { createRef, useEffect, useMemo, useRef, useState } from "react";
import Image, { type StaticImageData } from "next/image";
import { motion, useScroll, useTransform } from "framer-motion";
import { Mask, Rise, Draw } from "@/components/ui/Reveal";
import { scrollToTarget } from "@/lib/smooth-scroll";

import LogoZanskar from "../public/zanskar.jpg";
import LogoOnefinnet from "../public/onefinnet.png";
import LogoAmbill from "../public/ambill.jpg";

/* ══════════════════════════════════════════════════════════════════
   EXPERIENCE

   A CV, set as one. Each role is a two-column spread: identity on the
   left, evidence on the right, a hairline between entries. No cards,
   no centre spine, no glass.

   The previous version rendered a vertical timeline of centred glass
   cards with per-job accent colours, hover states, a scroll-driven
   progress rail and a thumbnail each. All of that framing competed
   with the only thing a reader is here for — what was built and what
   it moved.

   The metrics are the one graphic moment: four numbers set at display
   scale. On a page of body copy, a row of large figures is what the
   eye lands on, and they are the strongest thing in this section.
══════════════════════════════════════════════════════════════════ */

type Job = (typeof JOBS)[number];

const EASE_CSS = "cubic-bezier(0.22, 1, 0.36, 1)";

/* Ink-only at rest. While its entry is being read, the brand colour
   crossfades in over its own white ground (the source files are opaque
   on white). A crossfade, not a filter tween: `mix-blend-mode` can't
   animate, and tweening `invert()` would pass through mid-grey. */
function LogoTile({
  logo,
  alt,
  scale = 1,
  active = false,
}: {
  logo: StaticImageData;
  alt: string;
  scale?: number;
  active?: boolean;
}) {
  const fade = `opacity 1.2s ${EASE_CSS}`;
  return (
    <span className="logo-tile relative block h-16 w-16 shrink-0 overflow-hidden border border-rule">
      <span className="absolute inset-0 p-2" style={{ opacity: active ? 0 : 1, transition: fade }}>
        <Image
          src={logo}
          alt={alt}
          className="logo-ink h-full w-full object-contain"
          style={{ transform: `scale(${scale})` }}
          sizes="96px"
        />
      </span>
      <span
        aria-hidden
        className="absolute inset-0 bg-white p-2"
        style={{ opacity: active ? 1 : 0, transition: fade }}
      >
        <Image
          src={logo}
          alt=""
          className="h-full w-full object-contain"
          style={{ transform: `scale(${scale})` }}
          sizes="96px"
        />
      </span>
    </span>
  );
}

/* ── Tech ↔ bullet matching ────────────────────────────────────
   Derived from the copy itself, so a tag only lights bullets that
   actually mention it. Tags with no mention stay plain (not hoverable)
   rather than pretending to a link they don't have. */
const TECH_ALIASES: Record<string, string> = {
  Golang: "\\bGo(?:lang)?\\b",
  "Azure AI": "Azure AI(?: Services)?",
};
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function techRe(tech: string) {
  // "Go" stays case-sensitive so it can't match the English word.
  return new RegExp(`(${TECH_ALIASES[tech] ?? escapeRe(tech)})`, tech === "Golang" ? "g" : "gi");
}
function mentions(bullet: string, tech: string) {
  return techRe(tech).test(bullet);
}

/* Bullet text with the hovered tech's mentions set in the accent. */
function Highlighted({ text, tech }: { text: string; tech: string | null }) {
  if (!tech) return <>{text}</>;
  const re = techRe(tech);
  return (
    <>
      {text.split(re).map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="text-mark">
            {part}
          </span>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        ),
      )}
    </>
  );
}

/* Years only, for the index: "Jul 2025 — Present" → "2025 — Now". */
function shortPeriod(period: string) {
  const [from, to] = period.split("—").map((p) => p.trim());
  const year = (s: string) => (/present/i.test(s) ? "Now" : s.replace(/^\D+/, ""));
  const a = year(from);
  const b = year(to ?? "");
  return a === b ? a : `${a} — ${b}`;
}

/* ══ Index ═════════════════════════════════════════════════════════
   Sticky on desktop. The role in the reading band carries the blue
   mark (one shared layoutId, so it slides between rows rather than
   blinking), and its rule fills as you read through that entry. */
function IndexRow({
  job,
  active,
  target,
}: {
  job: Job;
  active: boolean;
  target: React.RefObject<HTMLElement>;
}) {
  const { scrollYProgress } = useScroll({
    target,
    offset: ["start 45%", "end 55%"],
  });

  return (
    <li className="relative">
      <button
        type="button"
        onClick={() => scrollToTarget(`job-${job.idx}`)}
        aria-current={active ? "true" : undefined}
        className="group relative block w-full py-5 pl-5 text-left"
      >
        {active && (
          <motion.span
            layoutId="xp-index-mark"
            aria-hidden
            className="block-mark absolute left-0 top-5 h-[calc(100%-2.5rem)] w-[2px]"
            transition={{ type: "spring", stiffness: 380, damping: 36 }}
          />
        )}

        <span className="flex items-baseline gap-3">
          <span
            className="micro num"
            style={{
              color: active ? "var(--mark)" : undefined,
              transition: `color 0.5s ${EASE_CSS}`,
            }}
          >
            {job.idx}
          </span>
          {job.status === "ACTIVE" && (
            <span className="micro text-mark">Current</span>
          )}
        </span>

        <span
          className="display mt-2 block group-hover:text-ink"
          style={{
            fontSize: "clamp(1.15rem, 1.6vw, 1.5rem)",
            lineHeight: 1.1,
            color: active ? "var(--ink)" : "var(--ink-3)",
            transform: active ? "translateX(4px)" : "none",
            transition: `color 0.5s ${EASE_CSS}, transform 0.6s ${EASE_CSS}`,
          }}
        >
          {job.company}
        </span>

        <span className="micro mt-2 block">{shortPeriod(job.period)}</span>
      </button>

      {/* Base rule, plus a fill that tracks reading progress. */}
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-rule" />
      <motion.span
        aria-hidden
        className="block-mark absolute inset-x-0 bottom-0 h-px origin-left"
        style={{
          scaleX: scrollYProgress,
          opacity: active ? 1 : 0,
          transition: `opacity 0.5s ${EASE_CSS}`,
        }}
      />
    </li>
  );
}

function JobIndex({
  active,
  refs,
}: {
  active: string;
  refs: React.RefObject<HTMLElement>[];
}) {
  return (
    <nav aria-label="Roles" className="sticky top-28 pt-14 md:pt-20">
      <Rise>
        <span className="micro">
          Index — {String(JOBS.length).padStart(2, "0")} roles
        </span>
      </Rise>
      <Rise delay={0.06}>
        <ul className="mt-6 border-t border-rule">
          {JOBS.map((job, i) => (
            <IndexRow
              key={job.idx}
              job={job}
              active={active === job.idx}
              target={refs[i]}
            />
          ))}
        </ul>
      </Rise>
    </nav>
  );
}

/* ══ Entry ═════════════════════════════════════════════════════════ */
const Entry = React.forwardRef<HTMLElement, { job: Job; active: boolean }>(function Entry(
  { job, active },
  ref,
) {
  const [tech, setTech] = useState<string | null>(null);

  return (
    <article
      ref={ref}
      id={`job-${job.idx}`}
      data-job={job.idx}
      className="job relative scroll-mt-24 overflow-hidden border-t border-rule py-14 md:py-20"
    >
      {/* Watermark: the company's initial, huge and still. */}
      <span
        aria-hidden
        className="display pointer-events-none absolute right-0 top-6 hidden select-none lg:block"
        style={{
          fontSize: "clamp(14rem, 22vw, 22rem)",
          fontWeight: 300,
          lineHeight: 0.8,
          letterSpacing: "-0.06em",
          color: "rgb(var(--ink-rgb) / 0.045)",
        }}
      >
        {job.company.charAt(0)}
      </span>

      {/* ── Identity ───────────────────────────────────────────── */}
      <div className="relative flex flex-wrap items-start gap-x-5 gap-y-6">
        <Rise>
          <LogoTile logo={job.logo} alt={job.logoAlt} scale={job.logoScale} active={active} />
        </Rise>

        <div className="min-w-0 flex-1">
          <Rise delay={0.04}>
            <div className="flex items-baseline gap-3">
              <span className="micro num">{job.idx}/</span>
              {job.status === "ACTIVE" && (
                <span className="flex items-center gap-1.5">
                  <span className="block-mark h-[5px] w-[5px] rounded-full" />
                  {/* text-mark, not text-accent — shadcn's hsl() wrapper
                      makes `text-accent` an invalid colour here. */}
                  <span className="micro text-mark">Current</span>
                </span>
              )}
            </div>
          </Rise>

          <h3 className="display mt-3" style={{ fontSize: "var(--t-h2)" }}>
            <Mask>{job.company}</Mask>
          </h3>

          <Rise delay={0.08}>
            <div className="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-2">
              <p className="text-[0.95rem] leading-snug text-ink2">{job.role}</p>
              <p className="micro">
                {job.period} · {job.location}
              </p>
              {job.link && (
                <a
                  href={job.link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="elink micro text-ink"
                >
                  {job.link.label} ↗
                </a>
              )}
            </div>
          </Rise>
        </div>
      </div>

      {/* ── Evidence ── indented to the type edge, past the logo. */}
      <div className="relative mt-10 md:pl-[5.25rem]">
        <Rise delay={0.05}>
          <p className="lede max-w-[52ch]">{job.summary}</p>
        </Rise>

        {/* Metrics, sized off the heading scale so they read as type. */}
        <Rise delay={0.12}>
          <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4">
            {job.metrics.map((m) => (
              <div key={m.label}>
                <dt className="sr-only">{m.label}</dt>
                <dd
                  className="display num"
                  style={{ fontSize: "clamp(1.6rem, 3vw, 2.5rem)" }}
                >
                  {m.value}
                </dd>
                <p className="micro mt-2">{m.label}</p>
              </div>
            ))}
          </dl>
        </Rise>

        <Draw delay={0.18} className="mt-10" />

        <Rise delay={0.2}>
          <ul className="mt-8 flex max-w-[68ch] flex-col gap-4">
            {job.bullets.map((b, bi) => {
              const hit = tech ? mentions(b, tech) : null;
              return (
                <li
                  key={bi}
                  className="flex gap-4"
                  style={{
                    opacity: hit === false ? 0.28 : 1,
                    transition: `opacity 0.45s ${EASE_CSS}`,
                  }}
                >
                  <span
                    className="micro num mt-[0.3em] shrink-0"
                    style={{
                      opacity: hit ? 1 : 0.6,
                      color: hit ? "var(--mark)" : undefined,
                      transition: `color 0.45s ${EASE_CSS}, opacity 0.45s ${EASE_CSS}`,
                    }}
                  >
                    {String(bi + 1).padStart(2, "0")}
                  </span>
                  <span
                    className="text-[0.9375rem] leading-relaxed"
                    style={{
                      color: hit ? "var(--ink)" : "var(--ink-2)",
                      transition: `color 0.45s ${EASE_CSS}`,
                    }}
                  >
                    <Highlighted text={b} tech={hit ? tech : null} />
                  </span>
                </li>
              );
            })}
          </ul>

          {/* Hover or focus a tag to light the bullets that use it. */}
          <ul
            className="mt-8 flex flex-wrap gap-x-4 gap-y-1.5"
            onMouseLeave={() => setTech(null)}
          >
            {job.tech.map((t) => {
              const used = job.bullets.some((b) => mentions(b, t));
              const on = tech === t;
              if (!used) {
                return (
                  <li key={t} className="micro">
                    {t}
                  </li>
                );
              }
              return (
                <li key={t}>
                  <button
                    type="button"
                    className="micro cursor-default"
                    onMouseEnter={() => setTech(t)}
                    onFocus={() => setTech(t)}
                    onBlur={() => setTech(null)}
                    onClick={() => setTech(on ? null : t)}
                    aria-pressed={on}
                    style={{
                      color: on ? "var(--mark)" : "var(--ink-2)",
                      textDecoration: "underline",
                      textDecorationStyle: "dotted",
                      textUnderlineOffset: "0.35em",
                      textDecorationColor: on ? "var(--mark)" : "var(--rule-strong)",
                    }}
                  >
                    {t}
                  </button>
                </li>
              );
            })}
          </ul>
        </Rise>
      </div>
    </article>
  );
});

/* Which entry owns the reading band (just above mid-screen). */
function useActiveJob(refs: React.RefObject<HTMLElement>[]) {
  const [active, setActive] = useState(JOBS[0].idx);
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) setActive((e.target as HTMLElement).dataset.job!);
        }),
      { threshold: 0, rootMargin: "-45% 0px -54% 0px" },
    );
    refs.forEach((r) => r.current && obs.observe(r.current));
    return () => obs.disconnect();
  }, [refs]);
  return active;
}

/* A 2px accent hairline across the top of the viewport, filling as
   you read through the roles. Visible only while inside them. */
function ReadingLine({ target }: { target: React.RefObject<HTMLElement> }) {
  const { scrollYProgress } = useScroll({ target, offset: ["start 45%", "end 55%"] });
  const opacity = useTransform(scrollYProgress, [0, 0.01, 0.99, 1], [0, 1, 1, 0]);
  return (
    <motion.div
      aria-hidden
      className="block-mark pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2px] origin-left"
      style={{ scaleX: scrollYProgress, opacity }}
    />
  );
}

const Experience = () => {
  const refs = useMemo(() => JOBS.map(() => createRef<HTMLElement>()), []);
  const active = useActiveJob(refs);
  const roles = useRef<HTMLDivElement>(null);

  return (
    <div>
      <ReadingLine target={roles} />
      {/* Index + entries. The grid ends with the last role, so the
          sticky index releases before "Also worth knowing". */}
      <div ref={roles} className="grid grid-cols-1 lg:grid-cols-12 lg:gap-x-10">
        <aside className="hidden lg:col-span-3 lg:block">
          <JobIndex active={active} refs={refs} />
        </aside>

        <div className="lg:col-span-9">
          {JOBS.map((job, i) => (
            <Entry key={job.idx} job={job} ref={refs[i]} active={active === job.idx} />
          ))}
        </div>
      </div>

      {/* ── Outside the job history ──────────────────────────────── */}
      <div className="border-t border-rule pt-14 md:pt-20">
        <Rise>
          <span className="micro">Also worth knowing</span>
        </Rise>

        <div className="mt-10 grid grid-cols-1 gap-x-10 gap-y-12 md:grid-cols-2">
          {ACHIEVEMENTS.map((a, i) => (
            <Rise key={a.badge} delay={0.06 * i}>
              <div className="flex items-baseline gap-3">
                <span className="sec-num">{a.badge}</span>
              </div>
              <h4 className="h3 mt-5">{a.title}</h4>
              <ul className="mt-4 flex flex-col gap-2">
                {a.points.map((p) => (
                  <li key={p} className="text-[0.9375rem] leading-relaxed text-ink2">
                    {p}
                  </li>
                ))}
              </ul>
            </Rise>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ─── content ─────────────────────────────────────────────────────
   Unchanged from the previous build except for the removal of the
   per-job `accent` and `image` fields, which existed only to colour
   and illustrate the retired cards. */

const JOBS = [
  {
    idx: "01",
    company: "Zanskar Securities",
    logo: LogoZanskar,
    logoAlt: "Zanskar logo",
    logoScale: 1.5,
    role: "Analyst · Software Engineer",
    location: "Bengaluru, India",
    period: "Jul 2025 — Present",
    status: "ACTIVE" as const,
    summary:
      "Building sub-millisecond order execution infrastructure for Nubra — an in-house fintech trading platform serving retail and institutional users.",
    metrics: [
      { value: "50K+", label: "Msg / sec" },
      { value: "35%", label: "P99 drop" },
      { value: "40%", label: "GC saved" },
      { value: "<1ms", label: "Latency" },
    ],
    bullets: [
      "Designed low-latency Golang services using advanced concurrency patterns — goroutines, channels, and worker pools — for high-frequency trading workloads.",
      "Built batch-based WebSocket pipelines that aggregate and stream market and trade data in real time, cutting network overhead and lifting client-side throughput.",
      "Used NATS JetStream for durable event streaming, and integrated Python alerting pipelines for live monitoring.",
      "Distributed the order book across custom ring-buffer structures, cutting GC pressure ~40% and P99 latency 35%, profiled with Go pprof.",
      "Integrated NSE, BSE, MF and IPO platforms over SOAP and Open APIs, enabling real-time data ingestion and order workflows.",
      "Engineered core Nubra modules — order management, portfolio tracking, real-time market feeds, plus eDIS, Early Pay-in and Pledge settlement flows.",
    ],
    link: { label: "nubra.io", href: "https://nubra.io" },
    tech: [
      "Golang",
      "NATS JetStream",
      "Kafka",
      "PostgreSQL",
      "Redis",
      "Python",
      "OpenTelemetry",
    ],
  },
  {
    idx: "02",
    company: "Onefinnet",
    logo: LogoOnefinnet,
    logoAlt: "Onefinnet logo",
    logoScale: 1.1,
    role: "Software Engineering Intern",
    location: "Noida NCR, India",
    period: "Jan 2025 — Jun 2025",
    status: "COMPLETED" as const,
    summary:
      "Worked across the stack — Next.js frontend and high-performance Golang backend — on a fintech platform under production load.",
    metrics: [
      { value: "25%", label: "Throughput" },
      { value: "21%", label: "Manual work ↓" },
      { value: "3", label: "Obs. tools" },
    ],
    bullets: [
      "Contributed to the frontend architecture using Next.js and Material UI.",
      "Engineered high-performance Golang backend services using goroutines and channels for concurrent request handling — improving throughput 25% and reducing latency.",
      "Developed an internal chatbot with Go and Azure AI Services, using concurrency patterns for parallel workflow execution across multiple users, cutting manual tasks 21%.",
      "Enhanced observability with Grafana, Prometheus and Loki — identified slow endpoints and optimised hot paths.",
    ],
    link: { label: "onefinnet.com", href: "https://onefinnet.com/talent" },
    tech: [
      "Golang",
      "Next.js",
      "Material UI",
      "Azure AI",
      "Grafana",
      "Prometheus",
      "Loki",
    ],
  },
  {
    idx: "03",
    company: "Modulus Technologies",
    logo: LogoAmbill,
    logoAlt: "Ambill logo",
    logoScale: 1,
    role: "Software Engineering Intern",
    location: "Remote",
    period: "Jul 2024 — Oct 2024",
    status: "COMPLETED" as const,
    summary:
      "Modernised a billing management platform — front to back — for faster loads and a more robust data layer.",
    metrics: [
      { value: "30%", label: "Faster loads" },
      { value: "SSR", label: "Next.js" },
      { value: "GCP", label: "Deployed" },
    ],
    bullets: [
      "Migrated the billing management system from React to Next.js, reducing page load times 30%.",
      "Designed and implemented a backend architecture using PostgreSQL, FeatherJS and GCP.",
      "Built typed, responsive UI with TypeScript and Tailwind CSS across the billing dashboard.",
    ],
    link: null,
    tech: [
      "Next.js",
      "React",
      "TypeScript",
      "Tailwind CSS",
      "FeatherJS",
      "PostgreSQL",
      "GCP",
    ],
  },
];

const ACHIEVEMENTS = [
  {
    badge: "CP",
    title: "Competitive programming",
    points: [
      "LeetCode Guardian — rating 2200+",
      "CodeChef 4★ — rating 1850+",
      "800+ algorithmic problems solved",
    ],
  },
  {
    badge: "NDA",
    title: "NDA SSB recommended",
    points: [
      "Cleared the NDA SSB — All India Rank 193",
      "Leadership under high-pressure scenarios",
      "Strategic thinking in officer-selection assessments",
    ],
  },
];

export default Experience;
