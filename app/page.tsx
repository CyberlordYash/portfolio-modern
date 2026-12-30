"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import "./stage.css";
import { JOBS, LINKS, PROJECT_SHORT } from "@/data/portfolio";
import { projects } from "@/data";
import { Sound } from "@/components/stage/Sound";
import { Masthead, Strip } from "@/components/stage/Chrome";
import HeroType from "@/components/stage/HeroType";
import Ride, { type Stop } from "@/components/stage/Ride";
import Rise from "@/components/stage/Rise";
import { AI, About, Duties, Index, Stack, Tracks } from "@/components/stage/Sections";
import Contact from "@/components/stage/Contact";
import { comeback } from "@/components/stage/comeback";
import { holdLoader, useLoaderDone } from "@/lib/loader-ready";
import { scrollToTarget } from "@/lib/smooth-scroll";

const Keyboard3D = dynamic(() => import("@/components/stage/Keyboard3D"), { ssr: false });

/* These files are already small and sized for the page, so they skip the
   on-demand resizer (slow on its first hit after a deploy) and load with the
   page instead of on approach. Every strip shares the one download, and
   decodes before it is painted, so a panel never arrives blank. */
// A plain <img>: next/image forces decoding="async".
const Shot = ({ src }: { src: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={src} alt="" loading="eager" decoding="sync" className="shot" />
);

const jobStops: Stop[] = JOBS.map((j) => ({
  key: j.idx,
  name: j.short,
  kicker: j.period,
  tags: j.role,
  body: j.summary,
  tint: j.tint,
  href: j.app.href,
  cta: j.app.cta,
  panel: <Shot src={j.app.img} />,
  film: j.app.film,
}));

const projectStops: Stop[] = projects.map((p) => ({
  key: String(p.id),
  name: PROJECT_SHORT[p.id] ?? p.title,
  kicker: `${p.tag} — ${p.year}`,
  tags: p.tech.join(" · "),
  body: p.title === (PROJECT_SHORT[p.id] ?? p.title) ? p.des : `${p.title}. ${p.des}`,
  href: p.link || undefined,
  cta: p.link.includes("github.com") ? "View source ↗" : "Visit live site ↗",
  panel: <Shot src={p.img} />,
}));

export default function Home() {
  const ready = useLoaderDone();
  const [gl, setGl] = useState(false);
  const release = useRef(() => {});
  useEffect(() => {
    const c = document.createElement("canvas");
    const ok = !!(c.getContext("webgl2") || c.getContext("webgl"));
    setGl(ok);
    if (!ok) return;
    // The curtain opens on a keyboard that has already been drawn once.
    release.current = holdLoader();
    return () => release.current();
  }, []);

  useEffect(() => {
    if (!comeback.back) return;
    comeback.back = false;
    // Once the new page has been laid out.
    const raf = requestAnimationFrame(() => scrollToTarget(comeback.y, { immediate: true }));
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="stage" data-tone="dark">
      <div className="ground" aria-hidden />
      <Masthead />
      <Sound />
      <Rise />
      <Strip until="about" />
      {gl && (
        <div className="kbd-layer" data-on={ready || undefined}>
          <Keyboard3D onDrawn={() => release.current()} />
        </div>
      )}

      <HeroType />

      <Ride
        id="work"
        scene="experience"
        title="Work experience"
        stops={jobStops}
        end={
          <div className="outro" data-leaf={0} data-ride={3}>
            <p>
              I build the parts nobody sees<span className="is-accent">.</span>
            </p>
            <span className="cap cap--dim">
              <i /> Order execution · event pipelines · storage
            </span>
          </div>
        }
      />
      <Duties />
      <Ride
        id="projects"
        scene="projects"
        title="Built for timepass"
        label
        stops={projectStops}
        end={
          <div className="outro" data-leaf={0} data-ride={projectStops.length}>
            <p>
              <a href={LINKS.github} target="_blank" rel="noopener noreferrer">
                More on GitHub <span className="is-accent">↗</span>
              </a>
            </p>
            <span className="cap cap--dim">
              <i /> {projects.length} shown · designed, built and shipped end to end
            </span>
          </div>
        }
      />
      <AI />
      <Tracks />
      <Stack />
      <About />
      <Index />
      <Contact />
    </div>
  );
}
