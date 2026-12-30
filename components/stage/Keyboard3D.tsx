"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { onFrame } from "@/lib/frame-loop";
import { spring, step, type Spring } from "@/lib/spring";
import Rider, { type RiderHandle, type Spot } from "./Rider";
import Thrusters, { type ThrusterHandle } from "./Thrusters";
import { BOARD_D, BOARD_W, KEYS, NAV_X, PAD_X, emitModelKey, held, hold, presses, releaseAll, tap, type KeyDef } from "./keys";
import { sfx } from "./sfx";
import { POSE_KEYS, buildTimeline, newPose, sample, unitOf, standOf, type Frame, type Stand } from "./timeline";

/* ══════════════════════════════════════════════════════════════════
   THE KEYBOARD — one fixed canvas over the page. It rides through every
   section on the timeline in timeline.ts, its keys follow whatever is
   typed, and it can be grabbed and flicked with a mouse. The pixel robot
   in Rider.tsx skates it.
══════════════════════════════════════════════════════════════════ */

const CAP = {
  alpha: { bg: "#303138", fg: "#ffffff" },
  mod: { bg: "#141518", fg: "#c9ccd8" },
  accent: { bg: "#1a32ff", fg: "#ffffff" },
} as const;

const OUTER_W = BOARD_W + 0.9;
const OUTER_D = BOARD_D + 0.9;
const CELL = 204;
const GRID = 10;

/** Solid parts of the deck, in key units from its back left: x0, x1, z0, z1. */
const FILL = [
  [15.07, NAV_X - 0.07, 0, 5],
  [NAV_X + 3.07, PAD_X - 0.07, 0, 5],
  [NAV_X - 0.07, NAV_X + 3.07, 2.05, 2.95],
  [NAV_X - 0.07, NAV_X + 0.95, 2.95, 3.95],
  [NAV_X + 2.05, NAV_X + 3.07, 2.95, 3.95],
];

/** Screws in the underside. */
const SCREWS = [-0.46, -0.16, 0.16, 0.46].flatMap((x) => [-1, 1].map((z) => [x * OUTER_W, z * (OUTER_D / 2 - 0.3)]));

/** Height of the caps' centres. */
const CAP_Y = 0.62;
/** Each row of caps leans towards the middle one, radians. */
const SCULPT = [0.1, 0.06, 0, -0.045, -0.06];

const RAD = Math.PI / 180;
const FOV = 25;
const CAM_Z = 40;
/** Parts of the pose that move on a spring. */
const SPRUNG = ["x", "y", "s", "ry", "rz"] as const;
const TRICK_FOR = 0.95;
/** Seconds the rider takes to hop off the board, or back on. */
const STEP_FOR = 0.62;
const VIEW_H = 2 * CAM_Z * Math.tan((FOV / 2) * RAD);

/* Every legend on one texture: a cell per key, filled with the cap colour.
   `willReadFrequently` keeps the canvas on the CPU: uploading a
   GPU-rasterised one intermittently gave black keycaps. */
function drawAtlas(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  const family = getComputedStyle(document.body).getPropertyValue("--font-display") || "sans-serif";
  KEYS.forEach((k, i) => {
    const c = CAP[k.kind];
    g.save();
    g.translate((i % GRID) * CELL, Math.floor(i / GRID) * CELL);
    g.fillStyle = c.bg;
    g.fillRect(0, 0, CELL, CELL);
    // Cells are square, keys are not: undo the stretch.
    g.scale(CELL / 256 / k.w, CELL / 256 / k.d);
    g.fillStyle = c.fg;
    const word = k.label.length > 1;
    g.font = `500 ${word ? 62 : 108}px ${family}`;
    g.textBaseline = "middle";
    if (word) g.fillText(k.label, 34, 256 * k.d - 77);
    else {
      g.textAlign = "center";
      g.fillText(k.label, 128 * k.w, 128 * k.d + 8);
    }
    g.restore();
  });
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* A rounded box lists every triangle's corners on their own. All caps have
   the same net, so which corners are really one point is worked out once. */
const ROUND = 3; // segments per rounded edge
function capNet() {
  const net = new THREE.BoxGeometry(1, 1, 1, ROUND * 2 + 1, ROUND * 2 + 1, ROUND * 2 + 1);
  const at = net.attributes.position;
  const ids = new Map<string, number>();
  const from: number[] = []; // for each point, one of the box's corners that has it
  const index = Array.from(net.index!.array, (v, n) => {
    const key = `${at.getX(v).toFixed(3)} ${at.getY(v).toFixed(3)} ${at.getZ(v).toFixed(3)}`;
    let id = ids.get(key);
    if (id === undefined) {
      ids.set(key, (id = from.length));
      from.push(n);
    }
    return id;
  });
  net.dispose();
  return { index, from };
}

/* A sculpted cap: rounded box, tapered towards a slightly dished top,
   with the legend projected straight down onto it. Placed on the board. */
function capGeometry(k: KeyDef, i: number, net: ReturnType<typeof capNet>) {
  const w = k.w - 0.07;
  const d = k.d - 0.07;
  const h = 0.66;
  const box = new RoundedBoxGeometry(w, h, d, ROUND, 0.075);
  const count = net.from.length;
  const at = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const shade = new Float32Array(count * 3);
  const src = box.attributes.position;
  const inset = 0.15;
  const topW = w / 2 - inset;
  const topD = d / 2 - inset;
  const cx = i % GRID;
  const cy = Math.floor(i / GRID);
  for (let n = 0; n < count; n++) {
    let x = src.getX(net.from[n]);
    let y = src.getY(net.from[n]);
    let z = src.getZ(net.from[n]);
    const t = smooth(-h / 2, h / 2, y);
    x -= Math.sign(x) * inset * t * Math.min(1, Math.abs(x) / (w / 2));
    z -= Math.sign(z) * inset * t * Math.min(1, Math.abs(z) / (d / 2)) + 0.03 * t;
    if (y > h / 2 - 0.02) {
      const across = Math.min(1, Math.abs(x) / topW);
      y -= 0.05 * (1 - across * across) * (k.id === "SPACE" ? -0.6 : 1);
    }
    at.set([x, y, z], n * 3);
    // Light doesn't reach down between the caps.
    shade.fill(0.12 + 0.88 * smooth(-h * 0.5, h * 0.42, y), n * 3, n * 3 + 3);
    const u = Math.min(0.985, Math.max(0.015, x / (2 * topW) + 0.5));
    const v = Math.min(0.985, Math.max(0.015, (z + 0.03) / (2 * topD) + 0.5));
    uv.set([(cx + u) / GRID, 1 - (cy + v) / GRID], n * 2);
  }
  box.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setIndex(net.index);
  geo.setAttribute("position", new THREE.BufferAttribute(at, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(shade, 3));
  geo.setAttribute("aKey", new THREE.BufferAttribute(new Float32Array(count).fill(i), 1));
  geo.computeVertexNormals();
  geo.rotateX(SCULPT[Math.min(4, Math.floor(k.z + 2.5))]);
  geo.translate(k.x, CAP_Y, k.z);
  return geo;
}

/* The whole set of caps is one mesh, so it is one draw instead of a hundred;
   each key's travel is read from `uPress` by its number. */
function capsGeometry() {
  const net = capNet();
  const parts = KEYS.map((k, i) => capGeometry(k, i, net));
  const all = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return all;
}
const PRESS_SLOTS = Math.ceil(KEYS.length / 4);
function pressable(m: THREE.Material, uPress: { value: Float32Array }) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uPress = uPress;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float aKey;\nuniform vec4 uPress[${PRESS_SLOTS}];`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nint key = int(aKey + 0.5);\ntransformed.y -= uPress[key / 4][key % 4] * 0.27;");
  };
  return m;
}

function roundedRect(shape: THREE.Shape | THREE.Path, w: number, d: number, r: number) {
  const x = w / 2;
  const y = d / 2;
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r);
  shape.lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
}

function caseGeometry() {
  const s = new THREE.Shape();
  roundedRect(s, OUTER_W, OUTER_D, 0.18);
  const hole = new THREE.Path();
  roundedRect(hole, BOARD_W + 0.14, BOARD_D + 0.14, 0.06);
  s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.78,
    bevelEnabled: true,
    bevelSize: 0.075,
    bevelThickness: 0.075,
    bevelSegments: 1, // one flat cut, so the edge draws a clean line of light
    curveSegments: 12,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.42, 0);
  return toCreasedNormals(geo, 0.5);
}

function baseGeometry() {
  const s = new THREE.Shape();
  roundedRect(s, OUTER_W, OUTER_D, 0.18);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1, curveSegments: 12 });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, -0.3, 0);
  return toCreasedNormals(geo, 0.5);
}

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.filter = "blur(16px)";
  g.fillStyle = "#000";
  g.beginPath();
  g.roundRect(44, 40, 168, 48, 12);
  g.fill();
  return new THREE.CanvasTexture(c);
}

/* Soft boxes for the reflections, baked once before the first frame. */
function Studio() {
  const { gl, scene } = useThree();
  useLayoutEffect(() => {
    const room = new THREE.Scene();
    const quad = new THREE.PlaneGeometry(1, 1);
    const mats: THREE.Material[] = [];
    const box = (color: string, power: number, at: [number, number, number], w: number, h: number) => {
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide });
      mats.push(m);
      const mesh = new THREE.Mesh(quad, m);
      mesh.position.set(...at);
      mesh.scale.set(w, h, 1);
      mesh.lookAt(0, 0, 0);
      room.add(mesh);
    };
    // A dark room with long lamps: surfaces go from black to a clean streak.
    box("#ffffff", 14, [0, 2.4, -10], 20, 0.9); // back edge
    box("#ffffff", 5, [2.5, 9, -1.5], 5, 2.2); // streak across the caps
    box("#eef0ff", 1.5, [-3.2, 8, 7], 4, 1); // glass and shell
    box("#8d9dff", 9, [-9, 5, -4.5], 1.6, 7); // left end
    box("#ffffff", 6, [10, 4, -2], 1.2, 8); // right end
    box("#e6e9ff", 4, [0, -2.2, 12], 18, 1.1); // front edge
    box("#7c8dff", 2.2, [0, -9, 5], 14, 1.8); // underside, mid-flip
    const pmrem = new THREE.PMREMGenerator(gl);
    const target = pmrem.fromScene(room, 0.012);
    scene.environment = target.texture;
    return () => {
      scene.environment = null;
      target.dispose();
      pmrem.dispose();
      quad.dispose();
      mats.forEach((m) => m.dispose());
    };
  }, [gl, scene]);
  return null;
}

function Board({ onDrawn }: { onDrawn?: () => void }) {
  const drawn = useRef(false);
  const spin = useRef<THREE.Group>(null);
  const root = useRef<THREE.Group>(null);
  const rider = useRef<RiderHandle>(null);
  const nitro = useRef<ThrusterHandle>(null);
  const shown = useRef(true);
  const floor = useRef<THREE.Mesh>(null);
  const wall = useRef<THREE.Mesh>(null);
  const led = useRef<THREE.MeshStandardMaterial>(null);
  const { camera, gl, scene, size } = useThree();

  const { atlas, canvas } = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = CELL * GRID;
    drawAtlas(canvas);
    const atlas = new THREE.CanvasTexture(canvas);
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.anisotropy = 8;
    return { atlas, canvas };
  }, []);

  // Legends are drawn again once the real typeface is in.
  useEffect(() => {
    let live = true;
    document.fonts.ready.then(() => {
      if (!live) return;
      drawAtlas(canvas);
      atlas.needsUpdate = true;
    });
    return () => {
      live = false;
    };
  }, [atlas, canvas]);

  const geo = useMemo(
    () => ({ caps: capsGeometry(), frame: caseGeometry(), base: baseGeometry(), shadow: shadowTexture(),
      screw: new THREE.CylinderGeometry(0.13, 0.15, 0.05, 28),
      socket: new THREE.CylinderGeometry(0.065, 0.065, 0.03, 6),
      steel: new THREE.MeshStandardMaterial({ color: "#c3c6d2", roughness: 0.25, metalness: 1 }),
      black: new THREE.MeshBasicMaterial({ color: "#050506" }),
    }),
    [],
  );
  const uPress = useMemo(() => ({ value: new Float32Array(PRESS_SLOTS * 4) }), []);
  const capMat = useMemo(
    () => pressable(new THREE.MeshPhysicalMaterial({ map: atlas, vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.32 }), uPress),
    [atlas, uPress],
  );
  const capDepth = useMemo(() => pressable(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), uPress), [uPress]);
  /* Which cap is under the pointer, from the board's own flat layout. */
  const capHit = useMemo(() => {
    const inv = new THREE.Matrix4();
    const local = new THREE.Ray();
    const box = new THREE.Box3(new THREE.Vector3(-BOARD_W / 2, 0.3, -BOARD_D / 2), new THREE.Vector3(BOARD_W / 2, 0.95, BOARD_D / 2));
    const p = new THREE.Vector3();
    return function (this: THREE.Mesh, ray: THREE.Raycaster, hits: THREE.Intersection[]) {
      local.copy(ray.ray).applyMatrix4(inv.copy(this.matrixWorld).invert());
      if (!local.intersectBox(box, p)) return;
      const k = KEYS.find((k) => Math.abs(k.x - p.x) <= k.w / 2 && Math.abs(k.z - p.z) <= k.d / 2);
      const point = p.clone().applyMatrix4(this.matrixWorld);
      if (k) hits.push({ distance: ray.ray.origin.distanceTo(point), point, object: this, instanceId: KEYS.indexOf(k) });
    };
  }, []);
  const caseMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#3b3c43", roughness: 0.3, metalness: 1, clearcoat: 0.4, clearcoatRoughness: 0.2 }), []);

  const live = useRef({
    frames: [] as Frame[],
    stand: null as Stand | null,
    /** 0 on the board, 1 on the job panels. */
    off: 0,
    /** 1 while it ducks, as the next panel slides over. */
    duck: 0,
    want: newPose(),
    at: newPose(),
    first: true,
    lastScroll: 0,
    vel: 0,
    press: KEYS.map(() => spring()),
    body: Object.fromEntries(SPRUNG.map((k) => [k, 0])) as Record<(typeof SPRUNG)[number], number>,
    // Mouse play: an extra rotation with inertia that springs home.
    drag: null as null | { x: number; y: number; moved: number; key: string | null; rider: boolean },
    splash: -10,
    slow: 0,
    // Unprompted kickflips while the hero is on screen.
    trick: { at: -10, dir: 1, next: 7, presses: 0 },
    reduced: false,
    rx: 0,
    ry: 0,
    vx: 0,
    vy: 0,
  });

  /* ── Timeline: rebuilt whenever the page's height or the window changes ── */
  useEffect(() => {
    let raf = 0;
    const build = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        live.current.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        live.current.frames = buildTimeline(document.documentElement.clientWidth, window.innerHeight);
        live.current.stand = live.current.reduced ? null : standOf(window.innerHeight);
      });
    };
    build();
    const ro = new ResizeObserver(build);
    ro.observe(document.body);
    window.addEventListener("resize", build);
    window.addEventListener("load", build);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", build);
      window.removeEventListener("load", build);
    };
  }, []);

  /* ── Hands: real typing, clicking caps, grabbing and flicking ──
     The canvas ignores the pointer so the page stays clickable; hits are
     tested from window events instead. */
  useEffect(() => {
    const ray = new THREE.Raycaster();
    const at = new THREE.Vector2();
    const pick = (e: PointerEvent) => {
      if (!root.current?.visible) return null;
      const r = gl.domElement.getBoundingClientRect();
      at.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(at, camera);
      const hit = ray.intersectObject(root.current, true).find((h) => !h.object.userData.shadow);
      return hit ? { key: hit.instanceId === undefined ? null : KEYS[hit.instanceId].id, rider: !!hit.object.userData.rider } : null;
    };
    const interactive = (t: EventTarget | null) =>
      t instanceof Element && !!t.closest("a,button,input,textarea,select,label,[role=button]");

    const down = (e: PointerEvent) => {
      if (e.button !== 0 || interactive(e.target)) return;
      const hit = pick(e);
      if (!hit) return;
      live.current.drag = { x: e.clientX, y: e.clientY, moved: 0, ...hit };
      if (e.pointerType === "mouse") {
        e.preventDefault();
        document.body.style.userSelect = "none";
        if (hit.key) hold(hit.key, true, true);
      }
    };
    const move = (e: PointerEvent) => {
      const s = live.current;
      if (!s.drag || e.pointerType !== "mouse") return;
      const dx = e.clientX - s.drag.x;
      const dy = e.clientY - s.drag.y;
      s.drag.x = e.clientX;
      s.drag.y = e.clientY;
      s.drag.moved += Math.abs(dx) + Math.abs(dy);
      if (s.drag.moved < 6) return;
      if (s.drag.key) hold(s.drag.key, false);
      s.ry += dx * 0.009;
      s.rx += dy * 0.009;
      s.vy = dx * 0.55;
      s.vx = dy * 0.55;
    };
    const up = (e: PointerEvent) => {
      const d = live.current.drag;
      live.current.drag = null;
      document.body.style.userSelect = "";
      if (!d) return;
      if (d.rider && d.moved < 6) rider.current?.poke();
      if (d.key) {
        hold(d.key, false);
        if (d.moved < 6) {
          if (e.pointerType !== "mouse") sfx.key();
          tap(d.key);
          emitModelKey(d.key);
        }
      }
    };
    const cancel = () => {
      const d = live.current.drag;
      if (d?.key) hold(d.key, false);
      live.current.drag = null;
      document.body.style.userSelect = "";
    };

    const key = (on: boolean) => (e: KeyboardEvent) => hold(e.key, on, true);
    const kd = key(true);
    const ku = key(false);

    window.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("blur", releaseAll);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", releaseAll);
      releaseAll();
    };
  }, [camera, gl]);

  useFrame(({ clock, gl: r, setDpr }, delta) => {
    const g = root.current;
    const sp = spin.current;
    const s = live.current;
    if (!g || !sp || !s.frames.length) return;
    const dt = Math.min(delta, 0.05);
    const time = clock.elapsedTime;

    // Struggling for a couple of seconds: trade sharpness for speed.
    s.slow = delta < 0.25 ? Math.max(0, s.slow + (delta > 1 / 38 ? delta : -delta * 2)) : 0;
    if (s.slow > 2 && r.getPixelRatio() > 1) {
      s.slow = 0;
      setDpr(Math.max(1, r.getPixelRatio() - 0.4));
    }
    const scroll = window.scrollY;

    const v = (scroll - s.lastScroll) / size.height / Math.max(dt, 0.001);
    s.lastScroll = scroll;
    s.vel += ((s.first ? 0 : v) - s.vel) * (1 - Math.exp(-dt * 7));

    sample(s.frames, scroll, s.want);
    // A jump across the page (nav, back to top) shouldn't replay every flip.
    const off = s.want.rx - s.at.rx;
    if (Math.abs(off) > 540) s.at.rx += Math.round(off / 360) * 360;
    const k = s.first ? 1 : 1 - Math.exp(-dt * 11);
    for (const p of POSE_KEYS) {
      if (s.first || s.reduced || !(p in s.body)) s.at[p] += (s.want[p] - s.at[p]) * k;
      else {
        // Where it is and how it sits are sprung: it carries a little past its mark.
        const q = p as (typeof SPRUNG)[number];
        const b: Spring = { x: s.at[p], v: s.body[q] };
        s.at[p] = step(b, s.want[p], 2.1, 0.7, dt);
        s.body[q] = b.v;
      }
    }
    s.first = false;
    const p = s.at;

    /* Mouse spin: coast, then settle on the nearest whole turn. */
    if (!s.drag) {
      const turn = Math.PI * 2;
      const pull = (a: number, vel: number) => {
        const home = Math.round((a + vel * 0.35) / turn) * turn;
        return vel + ((home - a) * 26 - vel * 5.2) * dt;
      };
      s.vx = pull(s.rx, s.vx);
      s.vy = pull(s.ry, s.vy);
      s.rx += s.vx * dt;
      s.ry += s.vy * dt;
    }

    /* A kickflip every few seconds in the hero, never over someone typing,
       dragging or scrolling away. */
    const tr = s.trick;
    if (presses.count !== tr.presses) {
      tr.presses = presses.count;
      tr.next = Math.max(tr.next, time + 3.6);
    }
    if (s.drag || scroll > size.height * 0.2) tr.next = Math.max(tr.next, time + 2);
    else if (!s.reduced && time > tr.next) {
      tr.at = time + 0.13; // knees first
      tr.dir = Math.random() < 0.7 ? 1 : -1;
      tr.next = time + 4.5 + Math.random() * 5;
      rider.current?.brace();
    }
    const u = Math.min(1, Math.max(0, (time - tr.at) / TRICK_FOR));
    const flip = u < 1 ? tr.dir * Math.PI * 2 * u * u * (3 - 2 * u) : 0;
    const pop = u < 1 ? Math.sin(Math.PI * u) : 0;

    const world = VIEW_H / size.height;
    const vel = Math.max(-1.6, Math.min(1.6, s.vel));
    const scale = (p.s * unitOf(size.width, size.height) * world) / OUTER_W;
    const float = Math.sin(time * 1.1) * 0.05;
    g.position.set(p.x * size.width * world, p.y * VIEW_H + float + pop * VIEW_H * 0.05, 0);
    g.scale.setScalar(scale);
    const seen = Math.abs(p.y) < 0.8 && Math.abs(p.x) < 0.85;

    /* On the job panels the rider steps off and the board leaves alone. The
       hop runs on its own clock, so stopping mid-scroll never leaves it hanging. */
    const st = s.stand;
    const aside = !!st && scroll > st.top - st.vh * 0.55 && scroll < st.end + st.vh * 0.42;
    s.off = Math.min(1, Math.max(0, s.off + (aside ? dt : -dt) / STEP_FOR));
    let spot: Spot | null = null;
    if (st && s.off > 0) {
      const ride = Math.max(0, st.top - scroll) + Math.min(0, st.end - scroll); // with the panel, before and after it is pinned
      // Until its panel is up, it peeks over the bottom of the page. Between two
      // panels it ducks the same way, then rises with the next one's button.
      const peek = st.vh + st.height * 0.3;
      const past = Math.max(0, scroll - st.top);
      const n = Math.min(st.panels - 1, Math.floor(past / st.pitch));
      // How far the next panel has come up, 0..1; it only starts after a hold.
      const rest = n < st.panels - 1 ? Math.max(0, (past - n * st.pitch - st.pitch) / st.vh + 1) : 0;
      s.duck = Math.min(1, Math.max(0, s.duck + (rest > 0.4 ? dt : -dt) / 0.3));
      const low = rest > 0 ? Math.min(st.y + (1 - rest) * st.vh, peek) : st.y;
      const y = Math.min(st.y + ride, peek) + (low - st.y) * s.duck * s.duck * (3 - 2 * s.duck);
      spot = {
        k: s.off,
        x: ((st.x - size.width / 2) * world - g.position.x) / scale,
        y: ((size.height / 2 - y) * world - g.position.y) / scale,
        height: (st.height * world) / scale,
        sx: st.x / size.width,
        sy: y / size.height,
        panel: rest > 0.97 ? n + 1 : n,
      };
    }
    g.visible = seen || !!spot;
    sp.visible = seen;
    if (floor.current) floor.current.visible = seen;
    if (wall.current) wall.current.visible = seen;

    sp.rotation.set(
      p.rx * RAD + s.rx + flip + Math.sin(time * 0.9) * 0.012,
      p.ry * RAD + s.ry,
      p.rz * RAD - vel * 0.1 * p.cruise + pop * Math.cos(Math.PI * u) * 0.16,
      "ZYX",
    );

    // The lamps drift, and swing as it moves, so highlights travel over it.
    if (!s.reduced) scene.environmentRotation.set(0, Math.sin(time * 0.35) * 0.3 + vel * 0.35, Math.sin(time * 0.23) * 0.12);

    if (g.visible) {
      const landed = rider.current?.update({
        pose: p, spinX: s.rx + flip, spinY: s.ry, vel, time, dt, scroll,
        vw: size.width, vh: size.height, reduced: s.reduced, spot,
      });
      if (landed) s.splash = time;
      const inAir = Math.abs(Math.sin(((p.rx - p.base) * RAD + s.rx + flip) / 2));
      nitro.current?.update(
        Math.min(1.15, 0.36 + Math.min(0.75, Math.abs(vel) * 0.7) + inAir * 0.8),
        s.reduced ? 0 : time,
        s.reduced ? 0 : dt,
      );
    }

    /* Keys: fast down, softer up, with a wave running through while it rides. */
    const ripple = Math.min(1, Math.abs(vel) * 0.9) * p.cruise;
    const since = time - s.splash;
    for (let i = 0; seen && i < KEYS.length; i++) {
      const wave = ripple > 0.02 ? Math.max(0, Math.sin(KEYS[i].x * 0.62 + KEYS[i].z * 0.35 - scroll * 0.012)) ** 6 * ripple : 0;
      // A ring running out from where the rider lands.
      const ring = since < 0.6 ? Math.max(0, 1 - Math.abs(Math.hypot(KEYS[i].x, KEYS[i].z * 1.4) - since * 16) / 1.6) : 0;
      const to = Math.max(held[i], wave, ring);
      const b = s.press[i];
      if (to === 0 && b.x === 0 && b.v === 0) continue;
      step(b, to, to > b.x ? 10 : 6, to > b.x ? 0.9 : 0.42, dt); // pops back up past level
      if (to === 0 && Math.abs(b.x) < 0.001 && Math.abs(b.v) < 0.01) b.x = b.v = 0;
      uPress.value[i] = b.x;
    }
    if (led.current) led.current.emissiveIntensity = 1.6 + Math.sin(time * 2.4) * 0.7;

    if (floor.current) {
      const m = floor.current.material as THREE.MeshBasicMaterial;
      m.opacity = p.floor * 0.75;
      floor.current.position.set(0, -3.1, -1.5);
      floor.current.rotation.z = p.rz * RAD * 0.6;
      floor.current.scale.set(1, 0.42, 1);
    }
    if (wall.current) {
      const m = wall.current.material as THREE.MeshBasicMaterial;
      m.opacity = p.wall * 0.42;
      wall.current.rotation.z = p.rz * RAD;
      wall.current.position.set(0.35, -0.75, -2.5);
    }

    // Nothing in view: wipe the canvas once, then leave it alone.
    if (g.visible) r.render(scene, camera);
    else if (shown.current) r.clear();
    shown.current = g.visible;
    if (!drawn.current) {
      drawn.current = true;
      if (!g.visible) r.compile(scene, camera); // arrived mid-page: be ready for when it shows
      onDrawn?.();
    }
  }, 1);

  return (
    <group ref={root}>
      <mesh ref={floor} renderOrder={-2} userData={{ shadow: true }}>
        <planeGeometry args={[37, 12.5]} />
        <meshBasicMaterial map={geo.shadow} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={wall} renderOrder={-1} userData={{ shadow: true }}>
        <planeGeometry args={[36.5, 16]} />
        <meshBasicMaterial map={geo.shadow} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      <Rider ref={rider} />

      <group ref={spin}>
        <mesh geometry={geo.frame} material={caseMat} castShadow receiveShadow />
        <mesh geometry={geo.base} material={caseMat} />
        <Thrusters ref={nitro} />
        {/* Plate under the caps */}
        <mesh position={[0, -0.12, 0]} receiveShadow>
          <boxGeometry args={[BOARD_W + 0.14, 0.1, BOARD_D + 0.14]} />
          <meshStandardMaterial color="#0f0f11" roughness={0.8} />
        </mesh>
        {/* Case between the key blocks and around the arrows */}
        {FILL.map(([x0, x1, z0, z1]) => (
          <mesh key={`${x0}${z0}`} material={caseMat} position={[(x0 + x1 - BOARD_W) / 2, 0.14, (z0 + z1 - BOARD_D) / 2]} receiveShadow>
            <boxGeometry args={[x1 - x0, 0.62, z1 - z0]} />
          </mesh>
        ))}
        <mesh geometry={geo.caps} material={capMat} customDepthMaterial={capDepth} raycast={capHit} castShadow receiveShadow />
        {/* Status light, top right of the bezel */}
        <mesh position={[OUTER_W / 2 - 0.7, 0.5, -OUTER_D / 2 + 0.2]}>
          <boxGeometry args={[0.32, 0.03, 0.08]} />
          <meshStandardMaterial ref={led} color="#687cff" emissive="#687cff" emissiveIntensity={2} />
        </mesh>
        {/* Underside: rubber feet and a blue label, seen mid-flip */}
        {[-1, 1].map((sx) =>
          [-1, 1].map((sz) => (
            <mesh key={`${sx}${sz}`} position={[sx * (OUTER_W / 2 - 1.4), -0.56, sz * (OUTER_D / 2 - 0.7)]}>
              <boxGeometry args={[1.5, 0.12, 0.34]} />
              <meshStandardMaterial color="#0c0c0d" roughness={0.95} />
            </mesh>
          )),
        )}
        {SCREWS.map(([x, z]) => (
          <group key={`${x}${z}`} position={[x, -0.52, z]}>
            <mesh geometry={geo.screw} material={geo.steel} />
            <mesh geometry={geo.socket} material={geo.black} position={[0, -0.02, 0]} />
          </group>
        ))}
        <mesh position={[0, -0.535, 0]}>
          <boxGeometry args={[4.2, 0.02, 1.5]} />
          <meshStandardMaterial color="#1a32ff" roughness={0.6} />
        </mesh>
      </group>
    </group>
  );
}

/* Drawn by the page's own clock, right after the scroll has moved. */
function Clock() {
  const advance = useThree((s) => s.advance);
  useEffect(() => onFrame((now) => advance(now / 1000)), [advance]);
  return null;
}

/** `onDrawn` runs once, after the first frame. */
export default function Keyboard3D({ onDrawn }: { onDrawn?: () => void }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[45]">
      <Canvas
        frameloop="never"
        shadows="percentage"
        dpr={[1, 1.75]}
        camera={{ position: [0, 0, CAM_Z], fov: FOV, near: 5, far: 90 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        style={{ pointerEvents: "none" }}
      >
        <ambientLight intensity={0.05} />
        {/* Rim lights from behind */}
        <directionalLight position={[8, 12, -14]} intensity={1.3} color="#dfe4ff" />
        <directionalLight position={[-16, 5, -6]} intensity={2} color="#5a70ff" />
        <directionalLight
          position={[-17, 13, 12]}
          intensity={2.3}
          color="#ffffff"
          castShadow
          shadow-mapSize={[1024, 768]}
          shadow-camera-left={-12}
          shadow-camera-right={12}
          shadow-camera-top={9}
          shadow-camera-bottom={-9}
          shadow-camera-far={60}
          shadow-bias={-0.0008}
          shadow-normalBias={0.03}
        />
        <Clock />
        <Studio />
        <Board onDrawn={onDrawn} />
      </Canvas>
    </div>
  );
}
