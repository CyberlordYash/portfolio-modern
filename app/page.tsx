"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useState } from "react";
import "./stage.css";
import { JOBS, LINKS, PROJECT_SHORT } from "@/data/portfolio";
import { projects } from "@/data";
import { Masthead, Strip } from "@/components/stage/Chrome";
import HeroType from "@/components/stage/HeroType";
import Ride, { type Stop } from "@/components/stage/Ride";
import { AI, About, Duties, Index, Stack, Tracks } from "@/components/stage/Sections";
import Contact from "@/components/stage/Contact";
import { useLoaderDone } from "@/lib/loader-ready";

const Keyboard3D = dynamic(() => import("@/components/stage/Keyboard3D"), { ssr: false });

const jobStops: Stop[] = JOBS.map((j) => ({
  key: j.idx,
  name: j.short,
  kicker: j.period,
  tags: j.role,
  body: j.summary,
  tint: j.tint,
  href: j.app.href,
  cta: j.app.cta,
  panel: <Image src={j.app.img} alt="" fill sizes="(max-width: 900px) 86vw, 40vw" className="shot" />,
}));

const projectStops: Stop[] = projects.map((p) => ({
  key: String(p.id),
  name: PROJECT_SHORT[p.id] ?? p.title,
  kicker: `${p.tag} — ${p.year}`,
  tags: p.tech.join(" · "),
  body: p.title === (PROJECT_SHORT[p.id] ?? p.title) ? p.des : `${p.title}. ${p.des}`,
  href: p.link || undefined,
  cta: p.link.includes("github.com") ? "View source ↗" : "Visit live site ↗",
  panel: <Image src={p.img} alt="" fill sizes="(max-width: 900px) 86vw, 40vw" className="shot" />,
}));

export default function Home() {
  const ready = useLoaderDone();
  const [gl, setGl] = useState(false);
  useEffect(() => {
    const c = document.createElement("canvas");
    setGl(!!(c.getContext("webgl2") || c.getContext("webgl")));
  }, []);

  return (
    <div className="stage" data-tone="dark">
      <div className="ground" aria-hidden />
      <Masthead />
      <Strip until="about" />
      {gl && (
        <div className="kbd-layer" data-on={ready || undefined}>
          <Keyboard3D />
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
        title="Projects"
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
