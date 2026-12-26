import { useId } from "react";

/* The mark: a Y standing inside an S. Both are drawn with one stroke width and
   one gap, and every edge sits at 0, 30, 60 or 90 degrees. The S is a ribbon
   folded four times: each fold is a shade darker, so it seems to dip behind
   the Y. The lower half is the upper half turned round, with a longer tail.
   The Y is the inside corner of a cube, one blue per face; its stem crosses
   over the S, which darkens as it passes underneath. */

const S = "M86.28 4L27 4L8 14.97L8 34.7L21.96 42.76L29.71 29.34L23.5 25.75L23.5 23.92L31.15 19.5L77.33 19.5ZM13.72 96L73 96L92 85.03L92 65.3L70.5 52.89L62.75 57.36L62.75 66.31L76.5 74.25L76.5 76.08L68.85 80.5L22.67 80.5Z";
const Y = "M34.04 31.84L50 41.05L92 16.8L92 34.7L57.75 54.47L57.75 96L42.25 96L42.25 54.47L26.29 45.26Z";
const TAIL = "M8 34.7L29.5 47.11L37.25 42.64L37.25 33.69L23.5 25.75Z";
const UNDER = "M31.25 80.5L68.75 80.5L68.75 96L31.25 96Z"; // the stretch of the S that the Y's stem crosses
const FOLDS = [
  { d: "M86.28 4L27 4L31.15 19.5L77.33 19.5Z", from: [81.81, 11.75], to: [29.07, 11.75] },
  { d: "M27 4L8 14.97L23.5 23.92L31.15 19.5Z", from: [29.07, 11.75], to: [15.75, 19.45] },
  { d: "M8 14.97L8 34.7L23.5 25.75L23.5 23.92Z", from: [15.75, 19.45], to: [15.75, 30.23] },
  { d: "M8 34.7L21.96 42.76L29.71 29.34L23.5 25.75Z", from: [15.75, 30.23], to: [25.84, 36.05] },
];
const ARMS = [
  { d: "M34.04 31.84L50 41.05L42.25 54.47L26.29 45.26Z", from: [50, 50], to: [34.04, 31.84] },
  { d: "M50 41.05L92 16.8L92 34.7L57.75 54.47L42.25 54.47Z", from: [50, 50], to: [92, 16.8] },
  { d: "M42.25 54.47L57.75 54.47L57.75 96L42.25 96Z", from: [50, 50], to: [57.75, 96] },
];

const TONES = {
  dark: { s: [["#ffffff", "#f1f3f9"], ["#e3e7f2", "#d9deec"], ["#ccd2e4", "#bcc4da"], ["#aab3cf", "#8791b5"]], y: [["#2038ff", "#3a53ff"], ["#4a62ff", "#8c9dff"], ["#1a32ff", "#0f1fc4"]] },
  paper: { s: [["#0b0b0c", "#15161b"], ["#1d1f27", "#23262f"], ["#2c303c", "#363b4a"], ["#444a5d", "#5d6580"]], y: [["#1a32ff", "#3049ff"], ["#3550ff", "#5f76ff"], ["#1226d8", "#0c1aa8"]] },
};

export function Logo({ className, on = "dark" }: { className?: string; on?: keyof typeof TONES }) {
  const id = useId();
  const tone = TONES[on];
  const shade = tone.s[3][1];
  const ribbon = (tail?: string) =>
    FOLDS.map((f, i) => <path key={i} fill={`url(#${id}s${i})`} d={(i === 3 && tail) || f.d} />);
  const fades = (key: "s" | "y", parts: typeof FOLDS) =>
    parts.map(({ from, to }, i) => (
      <linearGradient key={key + i} id={id + key + i} gradientUnits="userSpaceOnUse" x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]}>
        <stop stopColor={tone[key][i][0]} />
        <stop offset="1" stopColor={tone[key][i][1]} />
      </linearGradient>
    ));
  return (
    <svg className={className} viewBox="8 4 84 92" aria-hidden focusable="false">
      <defs>
        {fades("s", FOLDS)}
        {fades("y", ARMS)}
        <linearGradient id={`${id}u`} gradientUnits="userSpaceOnUse" x1="31.25" y1="0" x2="68.75" y2="0">
          <stop stopColor={shade} stopOpacity="0" />
          <stop offset="0.29" stopColor={shade} />
          <stop offset="0.71" stopColor={shade} />
          <stop offset="1" stopColor={shade} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path fill={tone.s[2][0]} d={S} />
      {ribbon()}
      <g transform="rotate(180 50 50)">{ribbon(TAIL)}</g>
      <path fill={`url(#${id}u)`} d={UNDER} />
      {/* The whole shape sits under its parts, so no gap shows along the joins. */}
      <path fill={tone.y[1][0]} d={Y} />
      {ARMS.map((a, i) => <path key={i} fill={`url(#${id}y${i})`} d={a.d} />)}
    </svg>
  );
}
