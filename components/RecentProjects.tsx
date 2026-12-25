"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useInView } from "framer-motion";
import { projects } from "@/data";
import { Mask, Rise, EASE } from "@/components/ui/Reveal";

/* ══════════════════════════════════════════════════════════════════
   SELECTED WORK

   A white card set into the dark block: an eyebrow, a large lowercase
   heading with a short note beside it, then a ruled register of
   projects. One row is open at a time — its brief sits under the
   title and three tiles (screenshot, stack, link) sit to the right.
   Closed rows show only number, title and "See more".
══════════════════════════════════════════════════════════════════ */

type Project = (typeof projects)[number];

const pad = (n: number) => String(n).padStart(2, "0");

// Same `sizes` for the preload and the tile so both request the identical URL.
const SHOT_SIZES = "(max-width: 1024px) 50vw, 320px";

function linkMeta(link: string) {
  if (!link) return null;
  const host = new URL(link).host.replace(/^www\./, "");
  const isRepo = host === "github.com";
  return { host, label: isRepo ? "View source" : "Visit live site" };
}

/* ── Tiles ──────────────────────────────────────────────────────── */
function Shot({ p }: { p: Project }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className="ptile relative overflow-hidden bg-[rgb(var(--ink-rgb)/0.05)]">
      <Image
        src={p.img}
        alt={`${p.title} — screenshot`}
        fill
        sizes={SHOT_SIZES}
        loading="eager"
        onLoad={() => setLoaded(true)}
        className={`object-cover object-top transition-opacity duration-500 ${loaded ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}

function StackTile({ tech }: { tech: string[] }) {
  return (
    <div className="ptile flex flex-col justify-between bg-[#0c0c0d] p-4 text-white">
      <span className="micro text-white/50">Stack</span>
      <ul className="flex flex-wrap gap-x-2.5 gap-y-1">
        {tech.slice(0, 6).map((t) => (
          <li key={t} className="micro normal-case tracking-[0.04em] text-white/85">
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

function LinkTile({ p }: { p: Project }) {
  const meta = linkMeta(p.link);
  const body = (
    <>
      <span className="micro text-white/70">{p.tag}</span>
      <span className="flex items-end justify-between gap-2">
        <span className="text-sm font-medium leading-tight">
          {meta ? meta.label : p.year}
        </span>
        {meta && (
          <span aria-hidden className="text-lg leading-none transition-transform duration-500 group-hover:-translate-y-0.5 group-hover:translate-x-0.5">
            ↗
          </span>
        )}
      </span>
    </>
  );
  const cls = "ptile ptile--accent group flex flex-col justify-between p-4 text-white";
  return meta ? (
    <a href={p.link} target="_blank" rel="noopener noreferrer" className={cls}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/* ── Head ───────────────────────────────────────────────────────── */
function Head() {
  const years = projects.map((p) => Number(p.year));
  return (
    <div className="grid grid-cols-1 items-end gap-8 lg:grid-cols-12">
      <div className="lg:col-span-8">
        <Rise>
          <div className="flex items-center gap-3">
            <span aria-hidden className="h-px w-10 bg-[var(--rule-strong)]" />
            <span className="micro">02 · Selected work</span>
          </div>
        </Rise>
        <h2 className="display mt-5" style={{ fontSize: "clamp(2.2rem, 5vw, 4.25rem)" }}>
          <Mask delay={0.05}>things i built</Mask>
        </h2>
      </div>

      <Rise delay={0.1} className="lg:col-span-4 lg:pb-3">
        <p className="copy max-w-sm text-sm lg:ml-auto">
          Trading engines, storage platforms and real-time systems — designed, built and shipped end to end.
        </p>
        <p className="micro mt-3 lg:text-right">
          <span className="num text-ink">{pad(projects.length)}</span> projects
          <span className="px-2 opacity-40">·</span>
          <span className="num">
            {Math.min(...years)}—{Math.max(...years)}
          </span>
        </p>
      </Rise>
    </div>
  );
}

/* ── Row ────────────────────────────────────────────────────────── */
function Row({
  p,
  n,
  open,
  onToggle,
}: {
  p: Project;
  n: number;
  open: boolean;
  onToggle: () => void;
}) {
  const panelId = `project-${p.id}`;
  return (
    <li className="border-b border-rule">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className="prow2 group"
      >
        <span className={`micro num w-12 shrink-0 transition-colors duration-300 md:w-24 ${open ? "text-mark" : ""}`}>
          P/{pad(n)}
        </span>
        <span className="prow2__title">{p.title}</span>
        <span className="micro hidden shrink-0 transition-colors duration-300 group-hover:text-ink sm:inline">
          {open ? "Close" : "See more"}
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            key="panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.6, ease: EASE }}
            className="overflow-hidden"
          >
            <div className="grid grid-cols-1 gap-8 pb-8 md:pl-[calc(6rem+clamp(1rem,3vw,3rem))] lg:grid-cols-12 lg:gap-10">
              <div className="flex flex-col gap-3 lg:col-span-5">
                <p className="copy max-w-md text-sm">{p.des}</p>
                <p className="micro">
                  {p.tag} <span className="px-1.5 opacity-40">·</span>
                  <span className="num">{p.year}</span>
                </p>
              </div>
              <div className="grid w-full max-w-[460px] grid-cols-3 gap-2.5 lg:col-span-7 lg:ml-auto">
                <Shot p={p} />
                <StackTile tech={p.tech} />
                <LinkTile p={p} />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

/* ── Section ────────────────────────────────────────────────────── */
const RecentProjects = () => {
  const [open, setOpen] = useState<number | null>(projects[0]?.id ?? null);
  // Warm the screenshots well before the list is reached, so opening a row is instant.
  const root = useRef<HTMLDivElement>(null);
  const near = useInView(root, { once: true, margin: "1200px 0px" });

  return (
    /* Light tone inside the dark block: every token in here flips to
       ink-on-paper. `data-tone-block` lets the masthead read it too. */
    <div ref={root} data-tone="light" data-tone-block className="pcard">
      {near && (
        <div aria-hidden className="pointer-events-none fixed left-0 top-0 h-px w-px overflow-hidden opacity-0">
          {projects.map((p) => (
            <div key={p.id} className="relative h-px w-px">
              <Image src={p.img} alt="" fill sizes={SHOT_SIZES} loading="eager" />
            </div>
          ))}
        </div>
      )}
      <Head />

      <ul className="mt-8 border-t border-rule md:mt-12">
        {projects.map((p, i) => (
          <Row
            key={p.id}
            p={p}
            n={i + 1}
            open={open === p.id}
            onToggle={() => setOpen((o) => (o === p.id ? null : p.id))}
          />
        ))}
      </ul>
    </div>
  );
};

export default RecentProjects;
