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
     0.28 → 0.72  it inverts with the ground: white body, dark screen,
                  blue eyes.
     0.44 → 0.56  it waves.
     0.50 → 0.66  it thinks: eyes glance up at a thought forming dot by
                  dot above it.
     0.66 → 0.74  done — happy ^ ^ eyes.
     0.78 → 0.94  it shrinks and flies to the bottom-right corner, where
                  the companion (AgentBuddy) takes over at the same size
                  and position as this one fades out.
══════════════════════════════════════════════════════════════════ */

const CENTRE = [0.14, 0.46];
const TONE = [0.28, 0.72];
const WAVE = [0.44, 0.56];
const THINK = [0.5, 0.66];
const HAPPY = [0.66, 0.74];
const DOCK = [0.78, 0.94];
const SCALE = [0.78, 1.25]; // sitting in the name, then mid-track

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

function Agent({ progress }: { progress?: MotionValue<number> }) {
  const group = useRef<THREE.Group>(null);
  const model = useRef<AgentHandle>(null);
  const reduced = usePrefersReducedMotion();
  const look = useRef({ x: 0, y: 0 });
  const pointer = useRef({ x: 0, y: 0 });
  const { camera, size } = useThree();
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
    pose.tone = easeInOut(track(p, TONE, [0, 1]));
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
    model.current?.update(pose);

    /* ── Framing ──
       In the name it sits lifted and shifted (the CSS `.mark-offset`
       pulls the canvas left; this cancels it). Both corrections ease
       out as it moves to centre. Then the dock flies it to the
       companion's corner at the companion's size. */
    const zoom = (camera as THREE.OrthographicCamera).zoom || 1;
    const centre = easeInOut(track(p, CENTRE, [0, 1]));
    const dock = easeInOut(track(p, DOCK, [0, 1]));
    const dockScale = buddyPx(size.width) / (CHAR_H * zoom);
    g.scale.setScalar(THREE.MathUtils.lerp(track(p, [0, 0.62], SCALE), dockScale, dock));
    const cssShift =
      size.width >= 1024 ? Math.min(Math.max(38.4, size.width * 0.115), 248) * 0.6 : 0;
    const dockDx = size.width / 2 - DOCK_RIGHT;
    const dockDy = size.height / 2 - size.height * DOCK_Y;
    g.position
      .set(0, ((size.height * 0.08) / zoom) * (1 - centre), 0)
      .addScaledVector(SCREEN_RIGHT, (cssShift * centre + dockDx * dock) / zoom)
      .addScaledVector(SCREEN_UP, (dockDy * dock) / zoom);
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
}: {
  className?: string;
  progress?: MotionValue<number>;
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
        <Agent progress={progress} />
      </Canvas>
    </div>
  );
}
