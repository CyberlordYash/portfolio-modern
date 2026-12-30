import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import "../../stage.css";
import "./case.css";
import { Figure } from "@/components/case/Figures";
import CaseIndex from "@/components/case/CaseIndex";
import { Masthead } from "@/components/stage/Chrome";
import Rise from "@/components/stage/Rise";
import { Sound } from "@/components/stage/Sound";
import { EMAIL, JOBS } from "@/data/portfolio";
import { CASES } from "@/data/work";

type Props = { params: { slug: string } };

export const dynamicParams = false;
export const generateStaticParams = () => CASES.map(({ slug }) => ({ slug }));

const find = (slug: string) => CASES.find((c) => c.slug === slug);

export function generateMetadata({ params }: Props): Metadata {
  const c = find(params.slug);
  if (!c) return {};
  const title = `${JOBS[c.job].company} | Yash Sachan`;
  const url = `https://www.yashsachan.com/work/${c.slug}`;
  const images = [{ url: "https://www.yashsachan.com/opengraph-image.jpg", width: 1200, height: 630 }];
  return {
    title: { absolute: title },
    description: c.about,
    alternates: { canonical: url },
    openGraph: { title, description: c.about, url, type: "article", images },
    twitter: { card: "summary_large_image", title, description: c.about, images },
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

export default function CasePage({ params }: Props) {
  const c = find(params.slug);
  if (!c) notFound();
  const job = JOBS[c.job];
  const next = CASES[(CASES.indexOf(c) + 1) % CASES.length];

  return (
    <div className="stage case" data-tone="dark" style={{ "--tint": job.tint } as React.CSSProperties}>
      <div className="ground" aria-hidden />
      <Masthead away />
      <Sound />
      <Rise />

      <header id="home" className="case__top">
        <p className="case__line cap">
          <span>
            <span className="is-accent">({job.idx})</span> {c.fields.join(" · ")}
          </span>
          <a href={job.app.href} target="_blank" rel="noopener noreferrer">
            {job.app.cta}
          </a>
        </p>
        <h1 className="tint" data-rise>{job.company}</h1>
        <dl className="case__facts cap" data-rise>
          {[
            ["Role", job.role.replace(" · ", " ")],
            ["Product", c.product],
            ["When", job.period],
            ["Where", job.location],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <picture className="case__hero" data-rise>
          <source media="(max-width: 899px)" srcSet={`/work/${c.slug}-m.webp`} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/work/${c.slug}-d.webp`} alt="" decoding="sync" />
        </picture>
      </header>

      <div className="case__body grid4">
        <aside>
          <div className="case__side">
            <p className="case__name" data-rise>{job.short}</p>
            <p className="case__about" data-rise>
              {c.lead} {c.about}
            </p>
            <CaseIndex items={c.sections.map((s) => ({ id: s.id, label: s.nav }))} />
            <a className="case__btn cap" href={job.app.href} target="_blank" rel="noopener noreferrer">
              <span className="solid">{job.app.cta}</span>
            </a>
          </div>
        </aside>

        <div className="case__list">
          {c.sections.map((s, i) => (
            <section key={s.id} id={s.id}>
              <p className="case__line cap">
                <span>
                  <span className="is-accent">{pad(i + 1)}</span> — {s.nav}
                </span>
                <span className="cap--dim">{job.short}</span>
              </p>
              <h2 data-rise>
                {s.title} <span>{s.sub}</span>
              </h2>
              {s.shot && (
                <figure data-rise>
                  <picture>
                    <source media="(max-width: 600px)" srcSet={`/work/${c.slug}-${s.id}-m.webp`} width={780} height={780} />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/work/${c.slug}-${s.id}.webp`} alt={s.shot} width={1500} height={900} loading="lazy" className="case__shot" />
                  </picture>
                  <figcaption className="cap cap--dim">{s.shot}</figcaption>
                </figure>
              )}
              {s.fig && (
                <figure data-rise>
                  <Figure fig={s.fig} slug={c.slug} alt={s.caption ?? s.nav} />
                  <figcaption className="cap cap--dim">{s.caption}</figcaption>
                </figure>
              )}
              <dl className="case__why">
                {[
                  ["Problem", s.problem],
                  ["What I did", s.work],
                  ["Optimising for", s.goal],
                ].map(([k, v]) => (
                  <div key={k} data-rise>
                    <dt className="cap">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <p className="case__tech cap cap--dim">Built with {job.tech.join(" · ")}</p>
        </div>
      </div>

      <footer className="case__end">
        <Link href={`/work/${next.slug}`} className="case__next" data-rise>
          <span className="cap">Next</span>
          <span className="tint" style={{ "--tint": JOBS[next.job].tint } as React.CSSProperties}>
            {JOBS[next.job].company} →
          </span>
        </Link>
        <p className="case__line cap">
          <Link href="/#duties">← All work</Link>
          <a href={`mailto:${EMAIL}`} className="is-accent">
            Get in touch →
          </a>
        </p>
      </footer>
    </div>
  );
}
