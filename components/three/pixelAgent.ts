import * as THREE from "three";

/* ══════════════════════════════════════════════════════════════════
   PIXEL AGENT — the shared character

   Built once on a voxel grid and rendered (by AgentModel) in two
   scenes: the hero (Tribar3D), where it sits in the name, and the
   companion (AgentBuddy), where it lives in the corner for the rest of
   the page. Both use these exact numbers, so the hand-off
   between the two canvases lines up pixel for pixel.

   Grid axes: x depth (front is +X), y up, z width. The head is a
   rounded box (a superellipsoid, power 4), kept as a shell only.

       front   recessed visor with 2×2 pixel eyes; a row of three
               status lights under it
       around  a seam line just under the crown
       top     vents, and the antenna on a two-block stem with the
               blue gradient tip
       sides   blue gradient ear pods, small arms below them
       under   two feet
══════════════════════════════════════════════════════════════════ */

export const VS = 0.44; // voxel pitch, world units
export const VOXEL = 0.9; // voxel size as a share of the pitch — leaves pixel seams
export const BODY_YAW = -0.5; // turns the face toward the camera, showing one side
export const LOOK_YAW = 0.3;
export const BLINK_EVERY = 3.8;

export const ACCENT_ON_LIGHT = "#1A32FF";
export const ACCENT_ON_DARK = "#687CFF";
export const INK_ON_LIGHT = "#3A3A41";
export const INK_ON_DARK = "#FFFFFF";

export const FACE_PX = 0.5;
export const FACE_PY = 1.0;
export const FACE_PZ = 0.26;

const GX = 6;
const GY = 8;
const GZ = 11;
/* Everything is symmetric about x = C.x and z = C.z. */
const C = { x: (GX - 1) / 2, y: (GY - 1) / 2, z: (GZ - 1) / 2 };
const SCREEN = { y0: 2, y1: 5, z0: 1, z1: 9 };
const EYES_Z = [3, 6]; // left column of each 2-wide eye
const HEARTS_Z = [3, 7]; // centre column of each heart
const EYE_Y = 3; // bottom row of the eyes
const SEAM_Y = 6;
const STEM = 2; // antenna stem height in voxels

/** Character height in world units, feet to antenna tip. */
export const CHAR_H = (GY + STEM + 2.2) * VS;

/* ── Companion dock ────────────────────────────────────────────────
   A fixed strip on the right edge. The hero flies the character to
   DOCK_RIGHT/DOCK_Y at buddyPx tall, then the companion takes over. */
export const STRIP_W = 260;
export const DOCK_RIGHT = 60; // px from the viewport's right edge to the character's centre
export const DOCK_Y = 0.85; // share of viewport height
export const buddyPx = (vw: number) => (vw < 768 ? 60 : 88);

/** Written by the hero every frame, read by the companion. */
export const agentBus = { hero: 0 };

/** The hero's fade-out and the companion's fade-in, in hero progress. */
export const HANDOFF = [0.92, 0.96];

export type Kind =
  | "body"
  | "screen"
  | "vent"
  | "panel"
  | "led"
  | "limb"
  | "arm"
  | "hand"
  | "ear"
  | "stem"
  | "dot";
export type Voxel = {
  g: THREE.Vector3; // grid position
  kind: Kind;
  face?: [number, number]; // (y, z) on the face screen
  side?: number; // arm: -1 screen-right, +1 screen-left
  dot?: number; // thought dot order
  led?: number; // status light order
};

function inside(x: number, y: number, z: number) {
  const f = (v: number, c: number, r: number) => Math.pow(Math.abs((v - c) / r), 4);
  return f(x, C.x, GX / 2) + f(y, C.y, GY / 2) + f(z, C.z, GZ / 2) <= 1;
}

export function character(): { voxels: Voxel[]; tip: THREE.Vector3 } {
  const voxels: Voxel[] = [];
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  for (let x = 0; x < GX; x++)
    for (let y = 0; y < GY; y++)
      for (let z = 0; z < GZ; z++) {
        if (!inside(x, y, z)) continue;
        const shell =
          !inside(x + 1, y, z) || !inside(x - 1, y, z) ||
          !inside(x, y + 1, z) || !inside(x, y - 1, z) ||
          !inside(x, y, z + 1) || !inside(x, y, z - 1);
        if (!shell) continue;
        const g = v(x, y, z);
        const front = !inside(x + 1, y, z);
        const top = !inside(x, y + 1, z);
        if (front && y >= SCREEN.y0 && y <= SCREEN.y1 && z >= SCREEN.z0 && z <= SCREEN.z1)
          voxels.push({ g, kind: "screen", face: [y, z] });
        else if (front && y === 1 && Math.abs(z - C.z) <= 1)
          voxels.push({ g, kind: "led", led: z - (C.z - 1) });
        else if (top && y === GY - 1 && (z === C.z - 2 || z === C.z || z === C.z + 2))
          voxels.push({ g, kind: "vent" });
        else if (y === SEAM_Y && !top) voxels.push({ g, kind: "panel" });
        else voxels.push({ g, kind: "body" });
      }
  // Feet.
  for (const z of [3, 7]) for (const x of [2, 3]) voxels.push({ g: v(x, -1, z), kind: "limb" });
  // Ear pods, 2×2 a side — skinned with the blue gradient.
  for (const z of [-1, GZ])
    for (const y of [3, 4]) for (const x of [2, 3]) voxels.push({ g: v(x, y, z), kind: "ear" });
  // Small arms, low on the sides.
  for (const [z, side] of [[-1, -1], [GZ, 1]] as const)
    voxels.push({ g: v(C.x, 1, z), kind: "arm", side });
  // Antenna stem.
  for (let i = 0; i < STEM; i++) voxels.push({ g: v(C.x, GY + i, C.z), kind: "stem" });
  // Thought dots, up and to screen-left (+Z) — away from the right edge
  // the companion lives against.
  [0, 1, 2].forEach((i) =>
    voxels.push({ g: v(C.x, GY + STEM + 0.4 + i * 0.9, GZ + 0.5 + i * 1.3), kind: "dot", dot: i }),
  );
  return { voxels, tip: v(C.x, GY + STEM + 0.1, C.z) };
}

/* ── Armour panels ─────────────────────────────────────────────────
   For the light → dark transformation the head is cut into rigid
   panels, like plating on a machine: each unlocks along its normal,
   hinges open, expands, flips its cubes to the new skin and clamps
   back shut. `order` is when it goes (0 first, 1 last): feet and
   chassis first, sides, crown, ears and arms, the visor as the reveal,
   then the antenna re-extends. */
export type Panel = {
  order: number;
  n: THREE.Vector3; // unlock direction
  axis: THREE.Vector3 | null; // hinge axis (⊥ n)
  sign: number; // hinge direction
  dist: number; // unlock travel, in voxels
  /** Large panels are cut into ~3×3 plates that fan out like petals. */
  plates: boolean;
};

const AX = new THREE.Vector3(1, 0, 0);
const AY = new THREE.Vector3(0, 1, 0);
const AZ = new THREE.Vector3(0, 0, 1);

export function panelOf(vx: Voxel): { key: string; panel: Panel } | null {
  const P = (order: number, n: THREE.Vector3, axis: THREE.Vector3 | null, sign = 1, dist = 1.2, plates = false) => ({
    order,
    n,
    axis,
    sign,
    dist,
    plates,
  });
  const g = vx.g;
  const s = g.z >= C.z ? 1 : -1;
  const lag = s > 0 ? 0.04 : 0; // one side a beat behind the other
  const nz = new THREE.Vector3(0, 0, s);
  switch (vx.kind) {
    case "dot":
      return null;
    case "stem": // sinks into the crown, then telescopes back up
      return { key: "antenna", panel: P(0.9, AY.clone().negate(), null, 1, STEM + 1) };
    case "limb":
      return { key: `foot${s}`, panel: P(0 + lag, AY.clone().negate(), AX, s, 0.9) };
    case "ear":
      return { key: `ear${s}`, panel: P(0.6 + lag, nz, AY, s, 1.6) };
    case "arm":
      return { key: `arm${s}`, panel: P(0.68 + lag, nz, AX, s, 1.4) };
  }
  const dx = (g.x - C.x) / (GX / 2);
  const dy = (g.y - C.y) / (GY / 2);
  const dz = (g.z - C.z) / (GZ / 2);
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const az = Math.abs(dz);
  if (az >= ax && az >= ay) {
    const hi = g.y >= C.y;
    return hi
      ? { key: `side${s}hi`, panel: P(0.38 + lag, nz, AX, s, 1.2, true) }
      : { key: `side${s}lo`, panel: P(0.24 + lag, nz, AX, -s, 1.2, true) };
  }
  if (ay >= ax)
    return dy > 0
      ? { key: "top", panel: P(0.52, AY, AZ, 1, 1.2, true) }
      : { key: "bottom", panel: P(0.06, AY.clone().negate(), AZ, -1, 1.2, true) };
  return dx > 0
    ? { key: "front", panel: P(0.78, AX, AZ, 1, 1.4, true) }
    : { key: "back", panel: P(0.14, AX.clone().negate(), AZ, -1, 1.2, true) };
}

/** The head's hidden interior: the glowing core seen through the gaps
    while the plates are open. */
export function core(): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let x = 1; x < GX - 1; x++)
    for (let y = 1; y < GY - 1; y++)
      for (let z = 1; z < GZ - 1; z++) {
        if (!inside(x, y, z)) continue;
        const deep =
          inside(x + 1, y, z) && inside(x - 1, y, z) &&
          inside(x, y + 1, z) && inside(x, y - 1, z) &&
          inside(x, y, z + 1) && inside(x, y, z - 1);
        if (deep) out.push(new THREE.Vector3(x, y, z));
      }
  return out;
}

export const toWorld = (g: THREE.Vector3, out: THREE.Vector3) =>
  out.set((g.x - C.x) * VS, (g.y - C.y - 1.4) * VS, (g.z - C.z) * VS);

/* ── Expressions ───────────────────────────────────────────────────
   Drawn as lit pixels on the visor. Eyes are 2×2 squares; `dz`/`dy`
   shift the gaze one pixel (−dz is screen-right); `blink` closes them
   to a single row. */
export type Expression =
  | "neutral"
  | "thinking"
  | "happy"
  | "surprised"
  | "love"
  | "focused"
  | "wink"
  | "sleepy";

export function eyeLit(
  expr: Expression,
  y: number,
  z: number,
  dz: number,
  dy: number,
  blink: boolean,
) {
  return EYES_Z.some((ez, e) => {
    const inEye = z === ez || z === ez + 1;
    switch (expr) {
      case "happy": // ◠ ◠
        return (y === EYE_Y + 1 && inEye) || (y === EYE_Y && (z === ez - 1 || z === ez + 2));
      case "surprised": // tall, wide-open
        return inEye && y >= EYE_Y - 1 && y <= EYE_Y + 1;
      case "love": {
        const hz = HEARTS_Z[e];
        const d = Math.abs(z - hz);
        return (y === EYE_Y + 1 && d === 1) || (y === EYE_Y && d <= 1) || (y === EYE_Y - 1 && d === 0);
      }
      case "focused":
        return y === EYE_Y + Math.max(0, dy) && (z === ez + dz || z === ez + dz + 1);
      case "sleepy":
        return y === EYE_Y - 1 && inEye;
      case "wink":
        if (e === 1) return y === EYE_Y && inEye;
      // falls through: the other eye stays open
      default: {
        const cz = ez + dz;
        const cy = EYE_Y + dy;
        const col = z === cz || z === cz + 1;
        return col && (blink ? y === cy : y === cy || y === cy + 1);
      }
    }
  });
}

/** Mouth pixels: only a smile, under happy eyes. */
export function mouthLit(expr: Expression, y: number, z: number) {
  return (expr === "happy" || expr === "wink") && y === EYE_Y - 1 && Math.abs(z - C.z) <= 1;
}

/** How far the face screen sits back into the head, in voxels. */
export const SCREEN_RECESS = 0.3;

/* The accent cube's skin: the grainy blue mesh of .flow-panel, painted
   once into a canvas. */
export function flowTexture() {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1A32FF";
  g.fillRect(0, 0, S, S);
  const pools: [number, number, number, string][] = [
    [0.05, 0.0, 0.75, "40,22,170"],
    [0.95, 0.1, 0.6, "130,150,255"],
    [0.8, 0.75, 0.6, "80,56,240"],
    [0.3, 1.05, 0.8, "30,130,255"],
  ];
  for (const [x, y, r, rgb] of pools) {
    const grad = g.createRadialGradient(x * S, y * S, 0, x * S, y * S, r * S);
    grad.addColorStop(0, `rgba(${rgb},0.95)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
  }
  const img = g.getImageData(0, 0, S, S);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 34;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Screen axes for the iso camera on (1,1,1). */
export const SCREEN_RIGHT = new THREE.Vector3(1, 0, -1).normalize();
export const SCREEN_UP = new THREE.Vector3(-1, 2, -1).normalize();
export const VIEW_AXIS = new THREE.Vector3(1, 1, 1).normalize();
export const Y_AXIS = new THREE.Vector3(0, 1, 0);
