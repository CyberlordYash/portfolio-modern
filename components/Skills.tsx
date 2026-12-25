"use client";

import React, { useRef } from "react";
import dynamic from "next/dynamic";
import { useInView } from "framer-motion";
import { Mask, Rise, Draw } from "@/components/ui/Reveal";
import AIEngineering from "@/components/AIEngineering";
import { SiTerraform, SiAnsible, SiGo, SiCplusplus, SiRust } from "react-icons/si";

/* ══════════════════════════════════════════════════════════════════
   STACK

   Two halves. The core — Go, C++ and Rust, the languages the work
   revolves around — set large, with a sentence each explaining why. Then
   everything else as a ruled index, grouped by domain.

   Brand marks are kept only where they earn it: beside the core three,
   and in the infrastructure-as-code row. The index below stays plain
   text — at that density nineteen brand colours would be nineteen
   accents in a palette that allows one.

   The hierarchy also does something the old flat grid could not: it
   says these three matter more than everything else, which is the
   single most useful thing this section can communicate.
══════════════════════════════════════════════════════════════════ */

/* The AI panel's spark. It stays home in the panel (travel is off —
   see TRAVEL in SparkTravel). A fixed overlay, loaded lazily and
   mounted only while this block is near the viewport. */
const SparkTravel = dynamic(() => import("@/components/three/SparkTravel"), {
  ssr: false,
});

const Skills = () => {
  const region = useRef<HTMLDivElement>(null);
  const near = useInView(region, { margin: "300px" });
  return (
  <div ref={region} className="flex flex-col gap-24 md:gap-32">
    {near && <SparkTravel />}
    <AIEngineering />

    {/* ══ Core ═══════════════════════════════════════════════════ */}
    <div className="grid grid-cols-1 gap-x-10 gap-y-14 md:grid-cols-3">
      {CORE.map((c, i) => (
        <div key={c.name} data-spark-anchor className="spark-stop">
          <Rise delay={i * 0.06}>
            <span className="micro spark-hl">{c.label}</span>
          </Rise>

          <div
            data-spark-point
            className="mt-4 flex items-center gap-[0.35em]"
            style={{ fontSize: "clamp(2.5rem, 5.5vw, 5rem)" }}
          >
            <Rise delay={0.08 + i * 0.06} y={10}>
              <c.Icon aria-hidden className="h-[0.9em] w-[0.9em]" style={{ color: c.color }} />
            </Rise>
            <h3 className="display spark-hl" style={{ fontSize: "1em" }}>
              <Mask delay={i * 0.06}>{c.name}</Mask>
            </h3>
          </div>

          <Draw delay={0.1 + i * 0.06} className="mt-6" />

          <Rise delay={0.16 + i * 0.06}>
            <p className="copy mt-6 max-w-[38ch]">{c.desc}</p>
          </Rise>
        </div>
      ))}
    </div>

    {/* ══ Infrastructure as code ════════════════════════════════
        One compact row of vendor marks — the one place brand marks
        are kept. Terraform keeps its purple; Ansible's mark is
        monochrome anyway, so it takes the ink. */}
    <Rise className="-mt-12 md:-mt-20">
      <div data-spark-anchor className="spark-stop flex flex-wrap items-center gap-x-10 gap-y-4">
      <span className="micro spark-hl">Infrastructure as code</span>
      {IAC.map((t) => (
        <span key={t.name} className="flex items-center gap-3">
          <t.Icon aria-hidden className="h-7 w-7 shrink-0" style={{ color: t.color }} />
          <span className="h3 text-ink spark-hl" style={{ fontSize: "1.375rem" }}>{t.name}</span>
        </span>
      ))}
      </div>
    </Rise>

    {/* ══ Everything else ════════════════════════════════════════
        A ruled index: domain on the left, the tools in it on the
        right. Two columns of text, one hairline per row. */}
    <div>
      <Rise className="mb-8 flex items-baseline justify-between gap-4">
        <span className="micro">Working knowledge</span>
        <span className="micro num">
          {TECH_COUNT} tools · {DOMAINS.length} domains
        </span>
      </Rise>

      <dl className="border-t border-rule">
        {DOMAINS.map((d, i) => (
          <Rise key={d.id} delay={i * 0.04}>
            <div
              data-spark-anchor
              className="spark-stop spark-row grid grid-cols-1 gap-x-10 gap-y-3 border-b border-rule py-6 md:grid-cols-12 md:py-7"
            >
              <dt data-spark-point className="micro spark-hl md:col-span-4">{d.label}</dt>
              <dd className="md:col-span-8">
                <ul className="flex flex-wrap gap-x-5 gap-y-2">
                  {d.techs.map((t) => (
                    <li
                      key={t.name}
                      title={t.note}
                      className="spark-hl text-[0.9375rem] tracking-[-0.01em] text-ink"
                    >
                      {t.name}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          </Rise>
        ))}
      </dl>
    </div>
  </div>
  );
};

/* ─── content ─────────────────────────────────────────────────────
   The explanatory `note` is retained as a title attribute. */

const CORE = [
  {
    name: "Go",
    label: "Primary language",
    Icon: SiGo,
    color: "#00ADD8",
    desc: "My go-to for pretty much everything I ship. Trading engines, real-time pipelines, backend services. Goroutines make concurrency feel easy, and latency stays predictable even when things get busy.",
  },
  {
    name: "C++",
    label: "Performance language",
    Icon: SiCplusplus,
    color: "#00599C",
    desc: "What I reach for when every microsecond counts, like order books and memory-tight engines. It's also the language I learned to think in through competitive programming.",
  },
  {
    name: "Rust",
    label: "Systems language",
    Icon: SiRust,
    color: "#CE422B",
    desc: "I like it for the stuff where GC pauses just aren't okay. You get the speed without worrying about memory, and the compiler catches the nasty concurrency bugs before they ever run.",
  },
];

const IAC = [
  { name: "Terraform", Icon: SiTerraform, color: "#7B42BC" },
  { name: "Ansible", Icon: SiAnsible, color: "var(--ink)" },
];

const DOMAINS = [
  {
    id: "lang",
    label: "Languages",
    techs: [
      { name: "Go", note: "Primary language — trading systems, services" },
      { name: "C++", note: "Low-latency paths, competitive programming" },
      { name: "Rust", note: "Memory-safe systems code, no GC" },
      { name: "TypeScript", note: "Full-stack type safety" },
      { name: "Java", note: "Enterprise services, Spring ecosystem" },
      { name: "Python", note: "Tooling, automation, data scripts" },
    ],
  },
  {
    id: "infra",
    label: "Infra & observability",
    techs: [
      { name: "Google Cloud", note: "Cloud-native deployments" },
      { name: "Docker", note: "Containerised builds and runtimes" },
      { name: "Kubernetes", note: "Service orchestration" },
      { name: "Terraform", note: "Infrastructure as code" },
      { name: "Ansible", note: "Configuration management" },
      { name: "Prometheus", note: "Metrics and alerting" },
      { name: "Grafana", note: "Dashboards and visualisation" },
    ],
  },
  {
    id: "be",
    label: "Backend",
    techs: [
      { name: "Node.js", note: "Real-time APIs and services" },
      { name: "Spring Boot", note: "JVM microservices" },
    ],
  },
  {
    id: "data",
    label: "Data & storage",
    techs: [
      { name: "PostgreSQL", note: "Relational modelling, query tuning" },
      { name: "MongoDB", note: "Document stores" },
      { name: "Redis", note: "Caching, pub/sub" },
    ],
  },
  {
    id: "msg",
    label: "Messaging & streaming",
    techs: [
      { name: "Kafka", note: "Event streaming backbones" },
      { name: "NATS", note: "JetStream messaging" },
    ],
  },
  {
    id: "ai",
    label: "AI & retrieval",
    techs: [
      { name: "RAG pipelines", note: "Retrieval-augmented generation over private corpora" },
      { name: "pgvector", note: "Vector search inside PostgreSQL" },
      { name: "Qdrant", note: "Dedicated vector store" },
      { name: "LangChain", note: "LLM orchestration" },
      { name: "OpenAI API", note: "Embeddings and completions" },
    ],
  },
  {
    id: "fe",
    label: "Frontend",
    techs: [
      { name: "React", note: "Component-driven UIs" },
      { name: "Next.js", note: "App Router, RSC — this site" },
      { name: "Tailwind CSS", note: "Design systems" },
    ],
  },
];

const TECH_COUNT = DOMAINS.reduce((n, d) => n + d.techs.length, 0);

export default Skills;
