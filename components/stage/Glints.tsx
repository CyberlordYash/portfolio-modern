"use client";

import { useEffect, useRef } from "react";

/* One shine that crosses the name from left to right and lights only the
   letters' edges. The lit outline is drawn once and never moves: a soft
   window slides over it, and the drawing slides back by the same amount.
   Transforms alone, so nothing repaints. */

/* Contours of Inter Tight Light, 1000 units to the em, y = 0 at cap height. */
const EDGE: Record<string, string> = {
  y: "M13 0H89L305 346H312L527 0H604L341 413V728H275V413Z",
  a: "M82 728H12L277 0H348L613 728H543L465 509H160ZM310 87H315L444 449H181Z",
  s: "M298 740Q224 740 169 716Q114 691 83 648Q52 604 48 546H116Q120 589 144 619Q169 649 209 664Q249 680 298 680Q352 680 395 662Q437 643 462 610Q486 577 486 534Q486 497 467 472Q447 447 413 430Q379 413 334 400L247 374Q161 349 114 304Q67 258 67 188Q67 130 98 85Q130 41 184 15Q237 -10 304 -10Q372 -10 424 15Q476 41 507 84Q538 127 540 182H476Q470 122 422 86Q375 50 302 50Q252 50 213 67Q175 85 153 116Q131 146 131 186Q131 224 153 249Q174 275 208 291Q241 307 276 318L353 340Q387 350 422 365Q457 380 486 402Q515 425 532 457Q550 490 550 535Q550 593 520 639Q490 686 433 713Q377 740 298 740Z",
  h: "M81 728V0H147V334H560V0H626V728H560V394H147V728Z",
  c: "M363 738Q271 738 200 692Q129 646 89 562Q48 478 48 365Q48 251 89 167Q129 83 200 37Q271 -9 363 -9Q421 -9 469 9Q518 27 556 59Q593 91 617 135Q642 178 650 228H584Q576 191 557 159Q537 127 508 103Q479 79 442 66Q406 53 363 53Q294 53 237 89Q180 125 146 194Q112 264 112 365Q112 466 146 535Q180 604 237 640Q294 676 363 676Q406 676 442 662Q479 649 508 625Q537 602 557 570Q576 538 584 500H650Q642 551 617 594Q593 637 556 669Q518 701 469 720Q421 738 363 738Z",
  n: "M648 0V728H583L153 119H147V728H81V0H145L576 610H582V0Z",
};
/* [width, colour]: a glow falling away from a bright edge. */
const STROKES: [number, string][] = [
  [64, "rgb(104 124 255 / 0.08)"],
  [44, "rgb(104 124 255 / 0.12)"],
  [28, "rgb(122 141 255 / 0.2)"],
  [15, "rgb(150 167 255 / 0.5)"],
  [7, "#fff"],
];
const CROSS = 2400;
const REST = 2600;
const WINDOW = 0.34; // of the name's width
const PAD = 0.1; // ems around the name, for the glow

/** Where the browser puts the baseline in a line box: font metrics and half-leading are whole pixels. */
function baseline(height: number, em: number) {
  const up = Math.round(0.969 * em);
  const down = Math.round(0.242 * em);
  return Math.floor((height - up - down) / 2 + up);
}

export default function Glints({ name }: { name: string }) {
  const band = useRef<HTMLSpanElement>(null);
  const letters = Array.from(name).filter((c) => EDGE[c]);

  useEffect(() => {
    const el = band.current;
    const sheet = el?.firstElementChild as SVGSVGElement | null;
    const line = el?.closest<HTMLElement>(".hero__line");
    if (!el || !sheet || !line) return;
    let runs: Animation[] = [];
    let timer: ReturnType<typeof setTimeout>;

    const pass = () => {
      const box = line.getBoundingClientRect();
      if (!document.hidden && box.bottom > 0) {
        const em = parseFloat(getComputedStyle(line).fontSize);
        const pad = Math.round(PAD * em);
        const width = line.offsetWidth + pad * 2;
        const win = Math.max(width * WINDOW, 200);
        line.style.setProperty("--pad", `${pad}px`);
        el.style.width = `${win}px`;
        sheet.style.width = `${width}px`;
        const chars = Array.from(line.querySelectorAll<HTMLElement>(".hero__char")).filter((c) => EDGE[c.textContent ?? ""]);
        // One drawing for all: separate boxes would each snap to whole pixels and leave the text.
        Array.from(sheet.children).forEach((g, i) => {
          if (!chars[i]) return;
          const at = chars[i].getBoundingClientRect();
          const x = at.left - box.left + pad;
          const y = at.top - box.top + baseline(at.height, em) - 0.728 * em + pad;
          g.setAttribute("transform", `translate(${x} ${y}) scale(${em / 1000})`);
        });
        const time = { duration: CROSS, easing: "cubic-bezier(0.45, 0.05, 0.55, 0.95)" };
        const slide = (a: number, b: number) => [{ transform: `translateX(${a}px)` }, { transform: `translateX(${b}px)` }];
        runs = [el.animate(slide(-win, width), time), sheet.animate(slide(win, -width), time)];
      }
      timer = setTimeout(pass, CROSS + REST);
    };

    timer = setTimeout(pass, 500);
    return () => {
      clearTimeout(timer);
      runs.forEach((a) => a.cancel());
    };
  }, []);

  return (
    <span className="glints">
      <span ref={band} className="glints__window">
        <svg className="glints__sheet">
          {letters.map((c, i) => (
            <g key={i}>
              {STROKES.map(([width, stroke]) => (
                <path key={width} d={EDGE[c]} strokeWidth={width} stroke={stroke} />
              ))}
            </g>
          ))}
        </svg>
      </span>
    </span>
  );
}
