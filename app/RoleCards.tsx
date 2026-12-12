"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Rise } from "@/components/ui/Reveal";

/* ══════════════════════════════════════════════════════════════════
   ROLE STRIP — where the AI work lands

   Editorial, not cards: three columns split by hairlines under an ink
   rule. The middle column is the one solid block, so it alone carries
   the blue mesh (.flow-panel) and flips to the dark tone. Each column
   has a small live diagram drawn in the tone tokens, so it inverts
   with the block it sits in.
══════════════════════════════════════════════════════════════════ */

const INK = (a: number) => `rgb(var(--ink-rgb) / ${a})`;
const MARK = "var(--mark)";

/* ── Retrieval: a query lands in embedding space and its nearest
   neighbours light up in turn. ─────────────────────────────────── */
function RetrievalArt({ live }: { live: boolean }) {
  const pts = [
    [18, 22], [44, 70], [70, 34], [98, 84], [120, 18], [150, 60],
    [176, 26], [196, 78], [60, 96], [136, 100], [26, 88], [184, 104],
  ];
  const q = [112, 56];
  const near = [3, 5, 2];
  return (
    <svg viewBox="0 0 214 120" className="h-[96px] w-[172px] overflow-visible">
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.5" fill={INK(0.35)} />
      ))}
      {near.map((n, k) => (
        <motion.line
          key={n}
          x1={q[0]}
          y1={q[1]}
          x2={pts[n][0]}
          y2={pts[n][1]}
          stroke={MARK}
          strokeWidth="1"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={
            live
              ? { pathLength: [0, 1, 1, 0], opacity: [0, 1, 1, 0] }
              : { pathLength: 1, opacity: 1 }
          }
          transition={{
            duration: 3.2,
            delay: k * 0.25,
            repeat: live ? Infinity : 0,
            ease: "easeInOut",
          }}
        />
      ))}
      {near.map((n) => (
        <circle
          key={`n${n}`}
          cx={pts[n][0]}
          cy={pts[n][1]}
          r="4"
          fill="none"
          stroke={MARK}
        />
      ))}
      <rect x={q[0] - 6} y={q[1] - 6} width="12" height="12" fill={MARK} />
    </svg>
  );
}

/* ── Agents: one orchestrator fans out to sub-agents, their work
   converges into a single reviewed diff. ───────────────────────── */
function AgentsArt({ live }: { live: boolean }) {
  const lanes = [22, 60, 98];
  return (
    <svg viewBox="0 0 220 120" className="h-[96px] w-[176px] overflow-visible">
      {lanes.map((y) => (
        <g key={y}>
          <path
            d={`M24 60 C60 60 60 ${y} 96 ${y} L124 ${y} C160 ${y} 160 60 196 60`}
            fill="none"
            stroke={INK(0.35)}
          />
          <circle cx="110" cy={y} r="7" fill="none" stroke={INK(0.7)} />
        </g>
      ))}
      {lanes.map((y, i) => (
        <motion.circle
          key={`p${y}`}
          r="2.5"
          fill={INK(1)}
          style={{
            offsetPath: `path("M24 60 C60 60 60 ${y} 96 ${y} L124 ${y} C160 ${y} 160 60 196 60")`,
          }}
          initial={{ offsetDistance: "0%" }}
          animate={live ? { offsetDistance: ["0%", "100%"] } : {}}
          transition={{
            duration: 2.4,
            delay: i * 0.35,
            repeat: Infinity,
            repeatDelay: 0.6,
            ease: "easeInOut",
          }}
        />
      ))}
      <circle cx="24" cy="60" r="10" fill={INK(1)} />
      <rect x="186" y="50" width="20" height="20" fill="none" stroke={INK(1)} />
      <path d="M190 60 l4 4 l8 -8" fill="none" stroke={INK(1)} strokeWidth="1.5" />
    </svg>
  );
}

/* ── Production LLM: tokens stream out of a Go service, line by
   line, with a cursor. ─────────────────────────────────────────── */
function StreamArt({ live }: { live: boolean }) {
  const rows = [118, 84, 140, 60];
  return (
    <svg viewBox="0 0 200 112" className="h-[92px] w-[164px] overflow-visible">
      <rect x="0.5" y="0.5" width="199" height="111" fill="none" stroke={INK(0.35)} />
      <line x1="0.5" y1="18" x2="199.5" y2="18" stroke={INK(0.35)} />
      <text
        x="10"
        y="12.5"
        fontSize="7"
        letterSpacing="0.14em"
        fill={INK(0.5)}
        fontFamily="var(--font-mono), monospace"
      >
        STREAM · 42 TOK/S
      </text>
      {rows.map((w, i) => (
        <motion.rect
          key={i}
          x="12"
          y={32 + i * 18}
          height="6"
          fill={i === rows.length - 1 ? MARK : INK(0.18)}
          initial={{ width: live ? 0 : w }}
          animate={live ? { width: [0, w, w, 0] } : { width: w }}
          transition={{
            duration: 4,
            times: [0, 0.35, 0.85, 1],
            delay: i * 0.45,
            repeat: live ? Infinity : 0,
            ease: "linear",
          }}
        />
      ))}
    </svg>
  );
}

const ROLES = [
  {
    n: "01",
    label: "Retrieval & RAG",
    title: ["Answers grounded", "in your own data."],
    body: "Embedding pipelines, hybrid search and re-ranking over Postgres and vector stores, so the model cites what you actually have.",
    stack: "pgvector · Qdrant · LangChain",
    Art: RetrievalArt,
    featured: false,
  },
  {
    n: "02",
    label: "Agentic engineering",
    title: ["Agents that plan and build,", "I own the review."],
    body: "Claude Code run as a harness: parallel sub-agents explore, plan and implement while every diff passes through me.",
    stack: "Claude Code · sub-agents · MCP",
    Art: AgentsArt,
    featured: true,
  },
  {
    n: "03",
    label: "LLMs in production",
    title: ["Models wired into", "low-latency backends."],
    body: "Streaming inference behind Go services, with gRPC between them, events on NATS, and token cost and latency in Grafana.",
    stack: "Go · OpenAI API · NATS · Prometheus",
    Art: StreamArt,
    featured: false,
  },
];

export default function RoleCards() {
  const live = !useReducedMotion();

  return (
    <div>
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <span className="micro">Where the AI work lands</span>
        <span className="micro num">
          <span className="text-mark">●</span> {ROLES.length} tracks
        </span>
      </div>

      {/* Phone: a swipe strip of narrow columns instead of three tall
          stacked ones. md+: the three-column grid. */}
      <div className="-mx-[var(--gutter)] flex snap-x snap-mandatory scroll-px-[var(--gutter)] overflow-x-auto border-t border-ink px-[var(--gutter)] [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden">
        {ROLES.map(({ n, label, title, body, stack, Art, featured }, i) => (
          <Rise
            key={n}
            delay={i * 0.08}
            className={`relative flex w-[74vw] max-w-[300px] shrink-0 snap-start flex-col md:w-auto md:max-w-none ${
              featured
                ? "flow-panel text-ink"
                : `border-rule ${i > 0 ? "border-l" : ""}`
            }`}
          >
            <div
              data-tone={featured ? "dark" : undefined}
              className="flex h-full flex-col"
            >
              <div className="flex items-baseline justify-between px-4 pt-3 md:px-5 md:pt-4">
                <span className={`micro ${featured ? "!text-ink" : ""}`}>
                  <span className={featured ? "" : "text-mark"}>{n}</span>
                  <span className="mx-2 opacity-50">/</span>
                  {label}
                </span>
                {featured && (
                  <span className="micro !text-ink">
                    <span className="mr-1.5 animate-pulse inline-block h-1.5 w-1.5 rounded-full bg-ink align-middle" />
                    Daily
                  </span>
                )}
              </div>

              <div
                className="mx-4 mt-3 flex h-[84px] items-center justify-center md:mx-5 md:mt-4 md:h-[124px] [&>svg]:scale-[0.7] md:[&>svg]:scale-100"
                style={{
                  backgroundImage: `radial-gradient(${INK(
                    featured ? 0.22 : 0.14,
                  )} 1px, transparent 1px)`,
                  backgroundSize: "12px 12px",
                }}
              >
                <Art live={live} />
              </div>

              <div className="flex flex-1 flex-col px-4 pb-4 pt-3 md:px-5 md:pb-5 md:pt-5">
                <h3 className="h3 !text-[16px] !leading-[1.2] text-ink md:!text-[19px]">
                  {title[0]}
                  <br />
                  <span className="ink-italic">{title[1]}</span>
                </h3>
                <p
                  className={`mt-2 text-[12.5px] leading-[1.55] md:mt-3 md:text-[13.5px] md:leading-[1.65] ${
                    featured ? "text-ink/80" : "text-ink2"
                  }`}
                >
                  {body}
                </p>
                <div className="mt-auto pt-3 md:pt-5">
                  <p
                    className={`micro border-t pt-3 !tracking-[0.14em] ${
                      featured ? "border-ink/25 !text-ink/80" : "border-rule"
                    }`}
                  >
                    {stack}
                  </p>
                </div>
              </div>
            </div>
          </Rise>
        ))}
      </div>
    </div>
  );
}
