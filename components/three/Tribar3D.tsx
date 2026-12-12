"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "framer-motion";
import * as THREE from "three";
import { easeInOut, track, usePrefersReducedMotion } from "./voxel";
import AgentModel, { type AgentHandle, type Pose } from "./AgentModel";
import {
  BLINK_EVERY,
  CHAR_H,
  DOCK_RIGHT,
  DOCK_Y,
  HANDOFF,
  LOOK_YAW,
  SCREEN_RIGHT,
  SCREEN_UP,
  VIEW_AXIS,
  agentBus,
  buddyPx,
} from "./pixelAgent";

/* ══════════════════════════════════════════════════════════════════
   HERO MARK — the pixel agent (see pixelAgent.ts / AgentModel.tsx)

   ── The scroll timeline ──
     0.00         the agent sits in the gap between YASH and SACHAN: a
                  solid black body, white face screen, black eyes, blue
                  gradient arms and antenna. It blinks and its eyes
                  follow the cursor from the first frame.
     0.14 → 0.46  it moves to the centre of the stage as the name clears.
     0.08 → 0.58  it transforms, mech-style, turning a full circle as it
                  goes: plates unlock, fan open on the glowing core, expand,
                  flip to the white skin and clamp shut one after another;
                  the eyes boot last (see AgentModel). The size change
                  happens inside the transformation, never as a plain zoom.
     0.56 → 0.66  it waves.
     0.62 → 0.72  it thinks: eyes glance up at a thought forming dot by
                  dot above it.
     0.72 → 0.77  done — happy ^ ^ eyes.
     0.78 → 0.94  it shrinks and walks on its little feet to the
                  bottom-right corner, where
                  the companion (AgentBuddy) takes over at the same size
                  and position as this one fades out.
══════════════════════════════════════════════════════════════════ */

const CENTRE = [0.14, 0.46];
const TONE = [0.08, 0.58]; // the transformation, compact black → full-size white
const WAVE = [0.56, 0.66];
const THINK = [0.62, 0.72];
const HAPPY = [0.72, 0.77];
const DOCK = [0.78, 0.94];
const WALK_STEPS = 10; // steps taken on the way to the corner
/* ── At the top of the page ──
   Once the loader clears it says hi — a wave, a hop and a smile, no
   text — then every few seconds plays one small action from IDLE
   while the reader is still at the top. All of it fades out within the
   first few percent of scroll, before the transformation starts, and
   it says hi again when the reader comes back up. */
const HI_DELAY = 1.1; // s after the loader
const HI_FOR = 2.8; // s
const AT_TOP = [0.012, 0.06]; // idle behaviour fades out over this
type Act = "look" | "hop" | "spin" | "ping" | "wink" | "idea" | "scan" | "stretch";
const IDLE: Record<Act, number> = {
  look: 1.8,
  hop: 1.0,
  spin: 1.2,
  ping: 1.3,
  wink: 1.1,
  idea: 2.4,
  scan: 1.7,
  stretch: 1.4,
};
const ACTS = Object.keys(IDLE) as Act[];
const MID_SCALE = 1.25; // full size, relative to the Rig's zoom
const CHAR_W = 5.4; // projected width in world units, ear pod to ear pod
const FIT_W = 1.2; // may overlap the letters a little either side (side by side)
const FIT_H = 1.15;

/* Where the name's two words are, for fitting the agent between them.
   Hero.tsx tags both layouts (side by side, stacked); only the visible
   one has a size. */
function nameGap() {
  const parts = Array.from(document.querySelectorAll<HTMLElement>("[data-name-part]"))
    .map((el) => ({ part: el.dataset.namePart, r: el.getBoundingClientRect() }))
    .filter((x) => x.r.width > 0);
  const a = parts.find((x) => x.part === "first")?.r;
  const b = parts.find((x) => x.part === "last")?.r;
  if (!a || !b) return null;
  if (b.top >= a.bottom - 4) {
    // Stacked (phones, portrait tablets): sit in the gap between lines.
    return {
      x: (a.left + b.right) / 2,
      y: (a.bottom + b.top) / 2,
      w: Math.min(b.right - a.left, window.innerWidth) * 0.6,
      h: b.top - a.bottom,
    };
  }
  // Side by side: sit in the gap between the words.
  return {
    x: (a.right + b.left) / 2,
    y: (a.top + a.bottom + b.top + b.bottom) / 4,
    w: (b.left - a.right) * FIT_W,
    h: ((a.height + b.height) / 2) * FIT_H,
  };
}

function Rig() {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera;
    cam.position.set(1, 1, 1).normalize().multiplyScalar(80);
    cam.lookAt(0, 0, 0);
    /* Desktop sizes off the same clamp the h1 uses
       (`clamp(2.4rem, 11.5vw, 15.5rem)` in Hero.tsx) so the mark keeps its
       proportion to the name; narrow screens size off the viewport. */
    const wide = size.width >= 1024;
    const facePx = Math.min(Math.max(38.4, size.width * 0.115), 248);
    const target = wide ? facePx * 2.3 : Math.min(size.width * 0.58, 380);
    cam.zoom = Math.max(20, target / 10);
    cam.updateProjectionMatrix();
  }, [camera, size.width]);
  return null;
}

function Agent({ progress, ready }: { progress?: MotionValue<number>; ready: boolean }) {
  const group = useRef<THREE.Group>(null);
  const model = useRef<AgentHandle>(null);
  const reduced = usePrefersReducedMotion();
  const look = useRef({ x: 0, y: 0 });
  const pointer = useRef({ x: 0, y: 0 });
  const { camera, gl } = useThree();
  const fit = useRef<{ x?: number; y?: number; s: number }>({ s: 0.8 });
  const top = useRef({
    hiAt: -1, // clock time the hello starts; −1 = armed
    readyAt: -1,
    act: null as Act | null,
    actAt: 0,
    nextAt: 0,
    away: false, // scrolled off the top since the last hello
  });
  const pose = useMemo<Pose>(
    () => ({
      tone: 0,
      expr: "neutral",
      dz: 0,
      dy: 0,
      blink: false,
      lookYaw: 0,
      lift: 0,
      wave: 0,
      waveLeft: 0,
      think: 0,
      tipPulse: 1,
      opacity: 1,
      now: 0,
    }),
    [],
  );

  // The canvas sits under a pointer-events:none layer, so track the
  // cursor on the window instead of through R3F.
  useEffect(() => {
    const move = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);

  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    const p = progress ? progress.get() : 0;
    agentBus.hero = p;
    const now = state.clock.elapsedTime;

    pose.opacity = track(p, HANDOFF, [1, 0]);
    g.visible = pose.opacity > 0.001;
    if (!g.visible) return;

    const thinking = p >= THINK[0] && p < THINK[1];
    const happy = p >= HAPPY[0] && p < HAPPY[1];
    pose.expr = thinking ? "thinking" : happy ? "happy" : "neutral";
    pose.waveLeft = 0;
    // Linear: the panel sequence carries its own easing.
    pose.tone = track(p, TONE, [0, 1]);
    pose.spin = reduced ? 0 : Math.PI * 2 * easeInOut(track(p, [TONE[0] + 0.04, TONE[1] - 0.06], [0, 1]));
    pose.now = now;
    pose.think = track(p, THINK, [0, 3]) * track(p, [HAPPY[0], HAPPY[0] + 0.04], [1, 0]);

    /* ── Gaze ── follows the cursor; glances up at the thought. */
    const f = Math.min(1, delta * 4);
    look.current.x += ((reduced ? 0 : pointer.current.x) - look.current.x) * f;
    look.current.y += ((reduced ? 0 : pointer.current.y) - look.current.y) * f;
    const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));
    pose.dz = thinking ? 1 : clamp1(Math.round(-look.current.x * 1.2));
    pose.dy = thinking ? 1 : clamp1(Math.round(-look.current.y * 1.2));
    pose.blink = !reduced && pose.expr === "neutral" && now % BLINK_EVERY < 0.14;
    pose.lookYaw = reduced ? 0 : look.current.x * LOOK_YAW;

    pose.lift = reduced ? 0 : Math.sin(now * 1.6) * 0.07;
    const wave = track(p, WAVE, [0, 1]);
    pose.wave = Math.sin(wave * Math.PI * 4) * Math.sin(wave * Math.PI) * 0.9;
    pose.tipPulse = thinking && !reduced ? 1 + Math.sin(now * 6) * 0.08 : 1;

    /* ── Walk to the corner ── on the way to the dock it walks on its
       little feet: steps tied to scroll distance (so it only walks while
       it moves), a bounce per step, arms swinging against the legs, a
       slight side-to-side rock, turned and looking where it's going. */
    const walkT = track(p, DOCK, [0, 1]);
    const walk = reduced ? 0 : Math.min(1, walkT / 0.1, (1 - walkT) / 0.1);
    let rock = 0;
    pose.stride = walk;
    if (walk > 0) {
      const ph = walkT * WALK_STEPS * Math.PI;
      pose.step = ph;
      pose.lift += Math.abs(Math.sin(ph)) * 0.22 * walk;
      pose.wave = Math.sin(ph) * 0.35 * walk;
      pose.waveLeft = -Math.sin(ph) * 0.35 * walk;
      pose.lookYaw += 0.45 * walk;
      pose.dz = -1;
      pose.dy = -1;
      pose.expr = "neutral";
      pose.blink = false;
      rock = Math.sin(ph) * 0.07 * walk;
    }

    /* ── At the top: hello, then small idle actions ── */
    const tp = top.current;
    const atTop = 1 - track(p, AT_TOP, [0, 1]);
    if (ready && tp.readyAt < 0) tp.readyAt = now;
    if (p > 0.2) tp.away = true;
    if (tp.readyAt >= 0 && tp.hiAt < 0) tp.hiAt = tp.readyAt + HI_DELAY;
    if (tp.away && p < 0.005) {
      // Back at the top: say hi again.
      tp.away = false;
      tp.hiAt = now + 0.3;
      tp.act = null;
    }
    const hiT = tp.hiAt < 0 ? -1 : now - tp.hiAt;
    const hello = hiT >= 0 && hiT < HI_FOR && atTop > 0;
    if (atTop > 0 && !reduced) {
      const env = (u: number, d: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, u / d)));
      if (hello) {
        pose.expr = "happy";
        pose.waveLeft = Math.sin(hiT * 9) * 0.9 * env(hiT, HI_FOR) * atTop;
        pose.lift += Math.max(0, Math.sin(Math.min(1, hiT / 0.45) * Math.PI)) * 0.4 * atTop;
        tp.nextAt = tp.hiAt + HI_FOR + 2.2;
      } else if (hiT >= HI_FOR) {
        if (!tp.act && now >= tp.nextAt) {
          const pick = ACTS.filter((a) => a !== tp.act);
          tp.act = pick[Math.floor(Math.random() * pick.length)];
          tp.actAt = now;
        }
        const a = tp.act;
        const u = now - tp.actAt;
        if (a && u >= IDLE[a]) {
          tp.act = null;
          tp.nextAt = now + 3 + Math.random() * 2.5;
        } else if (a) {
          const d = IDLE[a];
          const e = env(u, d) * atTop;
          switch (a) {
            case "look": // glance screen-right, then screen-left
              pose.dz = u < d / 2 ? -1 : 1;
              pose.dy = 0;
              pose.lookYaw += (u < d / 2 ? -1 : 1) * 0.3 * e;
              break;
            case "hop": // two little hops
              pose.expr = "happy";
              pose.lift += Math.abs(Math.sin((u / d) * Math.PI * 2)) * 0.35 * e;
              break;
            case "spin": // one quick turn on the spot
              pose.spin = (pose.spin ?? 0) + Math.PI * 2 * easeInOut(Math.min(1, u / d)) * atTop;
              pose.lift += e * 0.12;
              break;
            case "ping": // antenna pings, eyes pop
              if (u < 0.5) pose.expr = "surprised";
              pose.tipPulse = 1 + 0.7 * Math.max(0, Math.sin(u * 14)) * (1 - u / d) * atTop;
              break;
            case "wink":
              pose.expr = "wink";
              pose.lift += e * 0.06;
              break;
            case "idea": // thinks, then gets it
              if (u < 1.4) {
                pose.expr = "thinking";
                pose.dz = pose.dy = 1;
                pose.think = Math.min(3, u * 2.6) * atTop;
              } else {
                pose.expr = "happy";
                pose.tipPulse = 1 + 0.5 * Math.max(0, Math.sin((u - 1.4) * 9)) * atTop;
                pose.lift += Math.max(0, Math.sin(Math.min(1, (u - 1.4) / 0.4) * Math.PI)) * 0.3 * atTop;
              }
              break;
            case "scan": // eyes sweep across the name
              pose.expr = "focused";
              pose.dz = Math.round(Math.sin((u / d) * Math.PI * 2) * 1.4);
              pose.dy = 0;
              break;
            case "stretch": // both arms up
              pose.wave = pose.waveLeft = 1.1 * e;
              pose.lift += 0.1 * e;
              break;
          }
          if (pose.expr !== "neutral") pose.blink = false;
        }
      }
    }

    /* ── Framing, in screen pixels ──
       Three places: fitted into the gap in the name (measured from the
       DOM, so it holds at every viewport and layout), the centre of the
       stage, and the companion's corner. Converted to world units
       through the canvas's own rect, so the CSS offset on the canvas
       (`.mark-offset`) never needs correcting by hand. */
    const zoom = (camera as THREE.OrthographicCamera).zoom || 1;
    const cr = gl.domElement.getBoundingClientRect();
    const cx = cr.left + cr.width / 2;
    const cy = cr.top + cr.height / 2;
    const vw = document.documentElement.clientWidth;

    const centre = easeInOut(track(p, CENTRE, [0, 1]));
    const dock = easeInOut(track(p, DOCK, [0, 1]));
    if (centre < 1) {
      const gap = nameGap();
      if (gap) {
        fit.current.x = gap.x;
        fit.current.y = gap.y;
        fit.current.s = THREE.MathUtils.clamp(
          Math.min(gap.h / (CHAR_H * zoom), gap.w / (CHAR_W * zoom)),
          0.3,
          MID_SCALE,
        );
      }
    }
    const x = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(fit.current.x ?? vw / 2, vw / 2, centre),
      vw - DOCK_RIGHT,
      dock,
    );
    const y = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(fit.current.y ?? cy, cy, centre),
      window.innerHeight * DOCK_Y,
      dock,
    );
    /* The group holds full size; the fitted-in-the-name size lives in
       the model as `compact`, so the panels themselves do the growing. */
    const dockScale = buddyPx(vw) / (CHAR_H * zoom);

    pose.compact = fit.current.s / MID_SCALE;
    g.scale.setScalar(THREE.MathUtils.lerp(MID_SCALE, dockScale, dock));
    model.current?.update(pose);
    g.position
      .set(0, 0, 0)
      .addScaledVector(SCREEN_RIGHT, (x - cx) / zoom)
      .addScaledVector(SCREEN_UP, (cy - y) / zoom);
    g.quaternion.setFromAxisAngle(VIEW_AXIS, rock);
  });

  return (
    <group ref={group}>
      <AgentModel ref={model} />
    </group>
  );
}

export default function Tribar3D({
  className,
  progress,
  ready = true,
}: {
  className?: string;
  progress?: MotionValue<number>;
  /** False until the page loader clears; the hello waits for it. */
  ready?: boolean;
}) {
  return (
    <div className={`relative ${className ?? ""}`}>
      <Canvas
        className="!h-full !w-full"
        orthographic
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
        style={{ background: "transparent" }}
      >
        <Rig />
        <Agent progress={progress} ready={ready} />
      </Canvas>
    </div>
  );
}
