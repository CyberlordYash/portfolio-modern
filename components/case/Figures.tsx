/* Small diagrams for the work pages: plain boxes and lines, so they stay
   readable at phone size. None of them shows real data. */
import React from "react";
import type { Section } from "@/data/work";

const times = (n: number) => Array.from({ length: n }, (_, i) => i);

const Batch = () => (
  <div className="fig fig--rows">
    {[
      ["One message per change", 12, 1],
      ["Batched", 3, 4],
    ].map(([label, n, load]) => (
      <div key={label} className="batch">
        <p>{label}</p>
        <div>
          {times(n as number).map((i) => (
            <span key={i} style={{ flexGrow: load as number }}>
              <i />
              {times(load as number).map((k) => (
                <b key={k} />
              ))}
            </span>
          ))}
        </div>
      </div>
    ))}
    <p className="fig__key">
      <i className="on" /> Wrapping <i /> Prices
    </p>
  </div>
);

const Ring = () => {
  const n = 28;
  const at = (i: number, r: number) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return `${(200 + Math.cos(a) * r).toFixed(1)} ${(200 + Math.sin(a) * r).toFixed(1)}`;
  };
  return (
    <div className="fig fig--ring">
      <svg viewBox="0 0 400 400" role="img" aria-label="A ring of slots. New orders are written at the head, over the oldest ones.">
        {times(n).map((i) => (
          <path
            key={i}
            d={`M${at(i + 0.06, 180)}A180 180 0 0 1 ${at(i + 0.94, 180)}L${at(i + 0.92, 128)}A128 128 0 0 0 ${at(i + 0.08, 128)}Z`}
            className={i === 0 ? "head" : i > n - 17 ? "full" : ""}
            style={i > n - 17 ? { opacity: 0.2 + ((i - (n - 17)) / 16) * 0.75 } : undefined}
          />
        ))}
        <text x="200" y="194">Write here,</text>
        <text x="200" y="218" className="dimmed">over the oldest</text>
        <path d="M200 84V112" className="arrow" />
        <path d="M194 90l6-7 6 7" className="arrow" />
      </svg>
    </div>
  );
};

const Hub = () => (
  <div className="fig hub">
    <ul>
      {[
        ["NSE", "Stock exchange"],
        ["BSE", "Stock exchange"],
        ["CDSL", "Depository"],
        ["IPO", "New listings"],
        ["Mutual funds", "Funds"],
      ].map(([a, b]) => (
        <li key={a}>
          <b>{a}</b>
          <span>{b}</span>
          <i />
        </li>
      ))}
    </ul>
    <div>
      <b>Nubra</b>
      <span>Data and orders</span>
    </div>
  </div>
);

const Tenants = () => (
  <div className="fig tenants">
    <p>Kubernetes</p>
    <div>
      {["A", "B", "C"].map((t) => (
        <div key={t} className="tenant">
          <span>Tenant {t}</span>
          <div>
            <span>Sandbox</span>
            <b>Strategy</b>
          </div>
          <em>Own network rules</em>
        </div>
      ))}
    </div>
  </div>
);

type Bar = [from: number, len: number, on?: boolean, label?: string];
const Rows = ({ rows, first }: { rows: { label: string; bars: Bar[] }[]; first?: string }) => (
  <div className="fig fig--rows">
    {rows.map((r) => (
      <div key={r.label} className="lane">
        <p>{r.label}</p>
        <div>
          {r.bars.map(([from, len, on, label], i) => (
            <span key={i} className={on ? "on" : ""} style={{ left: `${from}%`, width: `${len}%`, top: label === undefined ? `${i * 14}px` : 0 }}>
              {label}
            </span>
          ))}
        </div>
      </div>
    ))}
    <p className="fig__key">{first ?? "Time →"}</p>
  </div>
);

const Chain = ({ steps }: { steps: (string | string[])[] }) => (
  <div className="fig chain">
    {steps.map((s, i) => (
      <React.Fragment key={i}>
        {i > 0 && <i aria-hidden>→</i>}
        <div>{(Array.isArray(s) ? s : [s]).map((t) => <b key={t} className={i === 1 ? "on" : ""}>{t}</b>)}</div>
      </React.Fragment>
    ))}
  </div>
);

const Endpoints = () => (
  <div className="fig endpoints">
    {[30, 24, 88, 36, 28, 22].map((w, i) => (
      <div key={i} className={w > 80 ? "slow" : ""}>
        <span>Endpoint {i + 1}</span>
        <i style={{ width: `${w * 0.62}%` }} />
        {w > 80 && <b>Fix this first</b>}
      </div>
    ))}
    <p className="fig__key">Made-up times, for illustration</p>
  </div>
);

export function Figure({ fig, slug, alt }: { fig: NonNullable<Section["fig"]>; slug: string; alt: string }) {
  switch (fig) {
    case "screens":
    case "ai":
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/work/${slug}-${fig}.webp`} alt={alt} width={1500} height={900} loading="lazy" className="fig__img" />
      );
    case "batch":
      return <Batch />;
    case "ring":
      return <Ring />;
    case "hub":
      return <Hub />;
    case "tenants":
      return <Tenants />;
    case "lanes":
      return (
        <Rows
          rows={[
            { label: "Before", bars: [[0, 24], [24, 24], [48, 24], [72, 24]] },
            { label: "After", bars: [[0, 24, true], [0, 21, true], [0, 26, true], [0, 18, true]] },
          ]}
        />
      );
    case "ssr":
      return (
        <Rows
          rows={[
            { label: "React, in the browser", bars: [[0, 34, false, "Download"], [34.6, 34, false, "Run"], [69.2, 30.8, true, "Page"]] },
            { label: "Next.js, on the server", bars: [[0, 34, false, "Download"], [34.6, 65.4, true, "Page"]] },
          ]}
          first="Time → · not to scale"
        />
      );
    case "agents":
      return <Chain steps={["Question", "Chatbot in Go", ["Workflow 1", "Workflow 2", "Workflow 3"], "Answer"]} />;
    case "chain":
      return <Chain steps={["Dashboard", "REST API, FeathersJS", "PostgreSQL"]} />;
    case "endpoints":
      return <Endpoints />;
  }
}
