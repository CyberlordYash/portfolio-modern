/* The keyboard's layout, and a small bus so any section can press its
   keys (and hear about keys clicked on the 3D model). */

import { sfx } from "./sfx";

export type KeyDef = {
  id: string;
  label: string;
  /** Width in key units. */
  w: number;
  /** Depth in key units; only the numpad's + and enter are taller than one. */
  d: number;
  /** Centre, in key units from the middle of the board. */
  x: number;
  z: number;
  kind: "alpha" | "mod" | "accent";
};

type Raw = [id: string, w?: number, label?: string];

const ROWS: Raw[][] = [
  [["ESC", 1, "esc"], ..."1234567890-=".split("").map((c): Raw => [c]), ["BACKSPACE", 2, "delete"]],
  [["TAB", 1.5, "tab"], ..."QWERTYUIOP[]".split("").map((c): Raw => [c]), ["\\", 1.5]],
  [["CAPS", 1.75, "caps"], ..."ASDFGHJKL;'".split("").map((c): Raw => [c]), ["ENTER", 2.25, "return"]],
  [["LSHIFT", 2.25, "shift"], ..."ZXCVBNM,./".split("").map((c): Raw => [c]), ["RSHIFT", 2.75, "shift"]],
  [
    ["LCTRL", 1.25, "ctrl"],
    ["LALT", 1.25, "opt"],
    ["LMETA", 1.25, "cmd"],
    ["SPACE", 6.25, ""],
    ["RMETA", 1.25, "cmd"],
    ["RALT", 1.25, "opt"],
    ["FN", 1.25, "fn"],
    ["RCTRL", 1.25, "ctrl"],
  ],
];

/* Beside the main block: arrows, then a number pad. Full size makes the
   board four times as long as it is deep, which is a skateboard. */
const MAIN_W = 15;
const GAP = 0.4;
export const NAV_X = MAIN_W + GAP;
export const PAD_X = NAV_X + 3 + GAP;
export const BOARD_W = PAD_X + 4;
export const BOARD_D = 5;

type Extra = [id: string, label: string, col: number, row: number, w?: number, d?: number];
const EXTRA: Extra[] = [
  ["INSERT", "ins", 0, 0], ["HOME", "home", 1, 0], ["PAGEUP", "pgup", 2, 0],
  ["DELETE", "del", 0, 1], ["END", "end", 1, 1], ["PAGEDOWN", "pgdn", 2, 1],
  ["ARROWUP", "↑", 1, 3], ["ARROWLEFT", "←", 0, 4], ["ARROWDOWN", "↓", 1, 4], ["ARROWRIGHT", "→", 2, 4],
].map(([id, label, c, r]) => [id, label, NAV_X + (c as number), r] as Extra);
const PAD: Extra[] = [
  ["NUMLOCK", "num", 0, 0], ["NUM/", "/", 1, 0], ["NUM*", "*", 2, 0], ["NUM-", "-", 3, 0],
  ["NUM7", "7", 0, 1], ["NUM8", "8", 1, 1], ["NUM9", "9", 2, 1], ["NUM+", "+", 3, 1, 1, 2],
  ["NUM4", "4", 0, 2], ["NUM5", "5", 1, 2], ["NUM6", "6", 2, 2],
  ["NUM1", "1", 0, 3], ["NUM2", "2", 1, 3], ["NUM3", "3", 2, 3], ["NUMENTER", "enter", 3, 3, 1, 2],
  ["NUM0", "0", 0, 4, 2], ["NUM.", ".", 2, 4],
];

const MAIN: KeyDef[] = ROWS.flatMap((row, r) => {
  let x = -BOARD_W / 2;
  return row.map(([id, w = 1, label]) => {
    const def: KeyDef = {
      id,
      w,
      d: 1,
      label: label ?? id,
      x: x + w / 2,
      z: r - (BOARD_D - 1) / 2,
      kind: id === "ESC" || id === "ENTER" ? "accent" : id.length > 1 && id !== "SPACE" ? "mod" : "alpha",
    };
    x += w;
    return def;
  });
});

export const KEYS: KeyDef[] = [
  ...MAIN,
  ...[...EXTRA, ...PAD.map(([id, l, c, r, w, d]): Extra => [id, l, PAD_X + c, r, w, d])].map(
    ([id, label, left, row, w = 1, d = 1]): KeyDef => ({
      id,
      label,
      w,
      d,
      x: left + w / 2 - BOARD_W / 2,
      z: row + d / 2 - BOARD_D / 2,
      kind: id === "NUMENTER" ? "accent" : /^NUM.$/.test(id) && !/[-+*/]$/.test(id) ? "alpha" : "mod",
    }),
  ),
];

const INDEX = new Map(KEYS.map((k, i) => [k.id, i]));

/** 1 while a key should be held down; the model springs towards it. */
export const held = new Float32Array(KEYS.length);

const CODES: Record<string, string> = {
  " ": "SPACE",
  Enter: "ENTER",
  Backspace: "BACKSPACE",
  Tab: "TAB",
  Escape: "ESC",
  Shift: "LSHIFT",
  Control: "LCTRL",
  Alt: "LALT",
  Meta: "LMETA",
  CapsLock: "CAPS",
};

/** Key id for a character or a KeyboardEvent.key. */
export const idOf = (key: string) => CODES[key] ?? key.toUpperCase();

/** `heard`: a visitor's own finger, not the page typing by itself. */
export function hold(key: string, down: boolean, heard = false) {
  const i = INDEX.get(idOf(key));
  if (i === undefined) return;
  if (down && !held[i]) {
    presses.count++;
    if (heard) sfx.key(KEYS[i].w);
  }
  held[i] = down ? 1 : 0;
}

/** Counts key-downs, so the rider can feel them underfoot. */
export const presses = { count: 0 };

/* What the page wants the rider to express. */
export type Cue = "hello" | "happy" | "surprised" | "love";
export const cue = { name: "hello" as Cue, count: 0 };
export function signal(name: Cue) {
  cue.name = name;
  cue.count++;
}

export function tap(key: string, ms = 95) {
  hold(key, true);
  setTimeout(() => hold(key, false), ms);
}

export const releaseAll = () => held.fill(0);

/** Tap out a word. Returns a cancel function. */
export function typeOut(word: string, every = 70) {
  const timers = Array.from(word).map((c, i) => setTimeout(() => tap(c), i * every));
  return () => timers.forEach(clearTimeout);
}

/* Keys clicked on the model, reported as KeyboardEvent.key-style names. */
type Listener = (key: string) => void;
const listeners = new Set<Listener>();
export const onModelKey = (fn: Listener) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export function emitModelKey(id: string) {
  if (/^NUM.$/.test(id)) return listeners.forEach((fn) => fn(id[3]));
  if (id === "NUMENTER") return listeners.forEach((fn) => fn("Enter"));
  const named = Object.entries(CODES).find(([, v]) => v === id)?.[0];
  listeners.forEach((fn) => fn(named ?? id.toLowerCase()));
}
