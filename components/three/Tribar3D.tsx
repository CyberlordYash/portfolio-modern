"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "framer-motion";
import * as THREE from "three";
import { easeInOut, shadedCube, track, usePrefersReducedMotion } from "./voxel";
import {
  ACCENT_ON_DARK,
  ACCENT_ON_LIGHT,
  BLINK_EVERY,
  BODY_YAW,
  CHAR_H,
  DOCK_RIGHT,
  DOCK_Y,
  FACE_PX,
  FACE_PY,
  FACE_PZ,
  HANDOFF,
  INK_ON_DARK,
  INK_ON_LIGHT,
  LOOK_YAW,
  SCREEN_RIGHT,
  SCREEN_UP,
  VIEW_AXIS,
  VOXEL,
  VS,
  Y_AXIS,
  agentBus,
  buddyPx,
  character,
  eyeLit,
  flowTexture,
  toWorld,
  type Expression,
} from "./pixelAgent";

/* ══════════════════════════════════════════════════════════════════
   IMPOSSIBLE TRIBAR → PIXEL AGENT

   ── The construction ──
   Sixteen unit cubes in three arms on an integer lattice. It reads as a
   closed triangle because the last cube differs from the first by
   (5,5,5) — exactly parallel to the orthographic view direction — so
   the far end covers the near one.

   ── The scroll timeline ──
     0.00 → 0.14  the impossible triangle, turning about the view axis.
     0.14 → 0.46  the triangle dissolves into small voxels that fly in
                  and build the pixel character (see pixelAgent.ts) —
                  the blue cube becomes its antenna tip.
     0.44 → 0.56  it arrives and waves.
     0.50 → 0.66  it thinks: eyes glance up at a thought forming dot by
                  dot above it.
     0.66 → 0.74  done — happy ^ ^ eyes.
     afterwards   eyes follow the cursor and blink; it bobs gently.
     0.78 → 0.94  it shrinks and flies to the right edge, where the
                  companion (AgentBuddy) takes over at the same size
                  and position as this one fades out.

   ── Why the faces are painted, not lit ──
   Face values are written into the cube geometry as vertex colours and
   multiplied by a per-instance tint: three flat values, no shading work.
══════════════════════════════════════════════════════════════════ */

const N = 6; // cubes per arm
const TRI = 3 * N - 2; // 16 tribar cubes; the last is the accent

const BASE_ANGLE = -0.42;
const TURN = Math.PI * 1.15;

const FORM = [0.14, 0.46];
const SHRINK = [0.14, 0.3]; // tribar cubes dissolve while the voxels fly out
const AWAKE = [0.42, 0.5];
const WAVE = [0.44, 0.56];
const THINK = [0.5, 0.66];
const HAPPY = [0.66, 0.74];
const DOCK = [0.78, 0.94];

/** Tribar cells in path order, centred; the last is the accent. */
function tribar() {
  const pts: THREE.Vector3[] = [];
  const last = N - 1;
  for (let i = 0; i < N; i++) pts.push(new THREE.Vector3(i, 0, 0));
  for (let j = 1; j < N; j++) pts.push(new THREE.Vector3(last, j, 0));
  for (let k = 1; k < N; k++) pts.push(new THREE.Vector3(last, last, k));
  const c = pts.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(pts.length);
  return pts.map((p) => p.sub(c));
}

function Rig() {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera;
    cam.position.copy(VIEW_AXIS).multiplyScalar(80);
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
  const mesh = useRef<THREE.InstancedMesh>(null);
  const tipRef = useRef<THREE.Mesh>(null);
  const reduced = usePrefersReducedMotion();
  const angle = useRef(BASE_ANGLE);
  const look = useRef({ x: 0, y: 0 });
  const pointer = useRef({ x: 0, y: 0 });
  const { camera, size } = useThree();

  const from = useMemo(tribar, []);
  const { voxels, tip } = useMemo(character, []);
  const total = TRI - 1 + voxels.length;

  /* Each voxel launches from a tribar cube — the one whose path index
     matches its height, so the triangle unspools bottom-up into the
     body — and lands on a stagger by height. */
  const flights = useMemo(() => {
    const ys = voxels.map((v) => v.g.y);
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    return voxels.map((v, j) => {
      const h = Math.abs(Math.sin((j + 1) * 12.9898) * 43758.5453) % 1;
      const level = (v.g.y - lo) / (hi - lo || 1);
      return {
        src: from[Math.min(TRI - 2, Math.floor(level * (TRI - 1)))],
        delay: level * 0.75 + h * 0.25,
      };
    });
  }, [voxels, from]);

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

  const geometry = useMemo(() => shadedCube(FACE_PX, FACE_PY, FACE_PZ), []);
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true }),
    [],
  );
  const tipMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ map: flowTexture(), vertexColors: true, transparent: true }),
    [],
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const qBody = useMemo(() => new THREE.Quaternion(), []);
  const target = useMemo(() => new THREE.Vector3(), []);
  const inkLight = useMemo(() => new THREE.Color(INK_ON_LIGHT), []);
  const inkDark = useMemo(() => new THREE.Color(INK_ON_DARK), []);
  const accentLight = useMemo(() => new THREE.Color(ACCENT_ON_LIGHT), []);
  const accentDark = useMemo(() => new THREE.Color(ACCENT_ON_DARK), []);
  const ink = useMemo(() => new THREE.Color(), []);
  const accent = useMemo(() => new THREE.Color(), []);
  const accentHot = useMemo(() => new THREE.Color(), []);
  const screen = useMemo(() => new THREE.Color(), []);
  const tint = useMemo(() => new THREE.Color(), []);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
      tipMaterial.map?.dispose();
      tipMaterial.dispose();
    },
    [geometry, material, tipMaterial],
  );

  useFrame((state, delta) => {
    const m = mesh.current;
    if (!m) return;
    const p = progress ? progress.get() : 0;
    agentBus.hero = p;
    const now = state.clock.elapsedTime;
    const k = reduced ? 1 : Math.min(1, delta * 6);

    const tone = track(p, [0.28, 0.72], [0, 1]);
    ink.copy(inkLight).lerp(inkDark, tone);
    accent.copy(accentLight).lerp(accentDark, tone);
    accentHot.copy(accent).multiplyScalar(1 / FACE_PX); // lands at full accent on the +X face
    screen.copy(inkLight).multiplyScalar(0.35);

    const fade = track(p, HANDOFF, [1, 0]);
    material.opacity = tipMaterial.opacity = fade;
    m.visible = fade > 0.001;
    if (!m.visible) return;

    const form = track(p, FORM, [0, 1]);
    const awake = track(p, AWAKE, [0, 1]);
    const think = track(p, THINK, [0, 3]);
    const thinking = p >= THINK[0] && p < THINK[1];
    const happy = p >= HAPPY[0] && p < HAPPY[1];
    const dotsOut = track(p, [HAPPY[0], HAPPY[0] + 0.04], [1, 0]);
    const expr: Expression = thinking ? "thinking" : happy ? "happy" : "neutral";

    /* ── Gaze ── follows the cursor; glances up at the thought. */
    const f = Math.min(1, delta * 4);
    look.current.x += ((reduced ? 0 : pointer.current.x) * awake - look.current.x) * f;
    look.current.y += ((reduced ? 0 : pointer.current.y) * awake - look.current.y) * f;
    let dz = Math.round(-look.current.x * 1.2);
    let dy = Math.round(-look.current.y * 1.2);
    if (thinking) {
      dz = 1; // the thought is up and to the left
      dy = 1;
    }
    dz = Math.max(-1, Math.min(1, dz));
    dy = Math.max(-1, Math.min(1, dy));
    const blink = !reduced && expr === "neutral" && awake > 0.5 && now % BLINK_EVERY < 0.14;

    /* ── Body pose ── */
    qBody.setFromAxisAngle(Y_AXIS, BODY_YAW + (reduced ? 0 : look.current.x * LOOK_YAW));
    const bob = reduced ? 0 : Math.sin(now * 1.6) * 0.07 * awake;
    const wave = track(p, WAVE, [0, 1]);
    const waveLift = Math.sin(wave * Math.PI * 4) * Math.sin(wave * Math.PI) * 0.9;

    // Tribar ink cubes dissolve in place as the voxels leave them.
    const shrink = easeInOut(track(p, SHRINK, [0, 1]));
    for (let i = 0; i < TRI - 1; i++) {
      dummy.position.copy(from[i]);
      dummy.quaternion.identity();
      dummy.scale.setScalar(1 - shrink);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, ink);
    }

    for (let j = 0; j < voxels.length; j++) {
      const vx = voxels[j];
      const fl = flights[j];
      const t = easeInOut(Math.min(1, Math.max(0, (form - fl.delay * 0.45) / 0.55)));
      const bump = Math.sin(Math.PI * t);

      toWorld(vx.g, target);
      if (vx.kind === "arm" && vx.side === -1) target.y += waveLift * VS;
      target.applyQuaternion(qBody);
      target.y += bob;

      dummy.position.copy(fl.src).lerp(target, t);
      dummy.position.y += bump * 0.6;
      dummy.quaternion.identity().slerp(qBody, t);
      let s = VS * VOXEL * t;
      if (vx.kind === "dot") {
        const on = easeInOut(Math.min(1, Math.max(0, think - (vx.dot ?? 0)))) * dotsOut;
        s *= on;
        dummy.position.y += reduced ? 0 : Math.sin(now * 3 - (vx.dot ?? 0)) * 0.06;
      }
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      m.setMatrixAt(TRI - 1 + j, dummy.matrix);

      if (vx.kind === "screen" && vx.face) {
        if (eyeLit(expr, vx.face[0], vx.face[1], dz, dy, blink)) tint.copy(accentHot);
        else tint.copy(screen);
        tint.lerp(ink, 1 - t);
      } else if (vx.kind === "dot") {
        tint.copy(accentHot);
      } else if (vx.kind === "limb" || vx.kind === "stem") {
        tint.copy(ink).multiplyScalar(0.7);
      } else {
        tint.copy(ink);
      }
      m.setColorAt(TRI - 1 + j, tint);
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;

    /* ── Antenna tip: the blue cube ── */
    if (tipRef.current) {
      toWorld(tip, target).applyQuaternion(qBody);
      target.y += bob;
      dummy.position.copy(from[TRI - 1]).lerp(target, easeInOut(form));
      dummy.quaternion.identity().slerp(qBody, form);
      const pulse = thinking && !reduced ? 1 + Math.sin(now * 6) * 0.08 : 1;
      dummy.scale.setScalar(THREE.MathUtils.lerp(1, VS * 1.25, easeInOut(form)) * pulse);
      dummy.updateMatrix();
      tipRef.current.matrix.copy(dummy.matrix);
    }

    /* ── Orientation ──
       The tribar turns about the view axis (which keeps the illusion);
       the turn unwinds as the character forms so it lands upright. */
    angle.current += (BASE_ANGLE + p * TURN - angle.current) * k;
    const settle = easeInOut(form);
    m.quaternion.setFromAxisAngle(VIEW_AXIS, angle.current * (1 - settle));

    /* ── Framing ──
       The tribar sits lifted and shifted into the name; both corrections
       ease out as the character forms so it lands dead centre. Then the
       dock flies it to the companion's spot at the companion's size. */
    const zoom = (camera as THREE.OrthographicCamera).zoom || 1;
    const dock = easeInOut(track(p, DOCK, [0, 1]));
    const dockScale = buddyPx(size.width) / (CHAR_H * zoom);
    m.scale.setScalar(THREE.MathUtils.lerp(track(p, [0, 0.62], [1, 1.1]), dockScale, dock));
    const cssShift =
      size.width >= 1024 ? Math.min(Math.max(38.4, size.width * 0.115), 248) * 0.6 : 0;
    const dockDx = size.width / 2 - DOCK_RIGHT;
    const dockDy = size.height / 2 - size.height * DOCK_Y;
    m.position
      .set(0, ((size.height * 0.11) / zoom) * (1 - settle), 0)
      .addScaledVector(SCREEN_RIGHT, (cssShift * settle + dockDx * dock) / zoom)
      .addScaledVector(SCREEN_UP, (dockDy * dock) / zoom);
  });

  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, material, total]}
      frustumCulled={false}
      raycast={() => null}
    >
      {/* Shares the character's transform; its local matrix is written each frame. */}
      <mesh
        ref={tipRef}
        geometry={geometry}
        material={tipMaterial}
        matrixAutoUpdate={false}
        frustumCulled={false}
        raycast={() => null}
      />
    </instancedMesh>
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
