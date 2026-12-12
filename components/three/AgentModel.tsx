"use client";

import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import { shadedCube } from "./voxel";
import {
  ACCENT_ON_DARK,
  ACCENT_ON_LIGHT,
  BODY_YAW,
  FACE_PX,
  FACE_PY,
  FACE_PZ,
  INK_ON_LIGHT,
  SCREEN_RECESS,
  VOXEL,
  VS,
  Y_AXIS,
  character,
  eyeLit,
  flowTexture,
  mouthLit,
  panelOf,
  toWorld,
  type Expression,
  type Panel,
  type Voxel,
} from "./pixelAgent";

/* ══════════════════════════════════════════════════════════════════
   AGENT MODEL — draws the pixel agent for one frame of a pose

   Shared by the hero and the companion, which only decide the pose.
   The parent calls `update(pose)` from its own useFrame, so ordering
   between the two frame loops never matters.

   ── Two skins, driven by `tone` (0 = on light ground, 1 = on dark) ──
     light: a solid black body, a white face screen, black eyes
     dark:  a white body, a dark screen, blue eyes, pixel seams
   Ear pods, hands and antenna tip always wear the blue gradient; the
   status lights are blue pixels.

   ── The transformation ──
   Going from one skin to the other is mechanical, not a crossfade.
   The head is cut into armour panels (see `panelOf`). In sequence,
   each panel unlocks along its normal and hinges open, expands from
   the `compact` size to full size, flips its cubes over in a ripple
   (black face turning away, white face turning in), then clamps back
   shut with a small overshoot. Feet and chassis go first, the visor is
   the reveal, and the antenna telescopes back out last.
══════════════════════════════════════════════════════════════════ */

export type Pose = {
  tone: number;
  expr: Expression;
  dz: number; // gaze, −1..1 (−1 is screen-right)
  dy: number; // gaze, −1..1
  blink: boolean;
  lookYaw: number; // extra body turn toward the cursor, radians
  lift: number; // world units: bob + hop
  wave: number; // arm lift in voxels, screen-right arm
  waveLeft: number; // arm lift in voxels, screen-left arm
  think: number; // 0..3, thought dots shown
  tipPulse: number; // antenna tip scale multiplier
  opacity: number;
  now: number; // seconds, for the status lights
  /** Size of the light skin relative to the dark one (≤ 1). The
      transformation expands each panel from this to full size. */
  compact?: number;
};

export type AgentHandle = { update: (pose: Pose) => void };

const BODY_BLACK = "#2A2A2E";
const BODY_WHITE = "#FFFFFF";
const EYE_BLACK = "#0B0B0C";
const SWEEP = 1.6; // panel stagger; each panel runs over 1/(1+SWEEP) of the tone ramp
const HINGE = 0.32; // how far a panel hinges open, radians
const PART = 0.4; // vertical part-off between split side panels, in voxels

const isAccent = (k: string) => k === "ear" || k === "hand";
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = THREE.MathUtils.smoothstep;
/** 0 → 1 with a small overshoot past 1: the clunk of a panel locking. */
const backOut = (t: number) => {
  const c1 = 1.9;
  return 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

type Skin = {
  body: THREE.Color;
  screen: THREE.Color;
  screenAlt: THREE.Color; // scanline rows
  eye: THREE.Color;
  accent: THREE.Color;
};

type PanelState = Panel & {
  c: THREE.Vector3; // centroid, full size, body space
  x: number; // local progress 0..1
  out: number; // unlock amount (dips < 0 as it clamps shut)
  k: number; // current size
};

const AgentModel = forwardRef<AgentHandle>(function AgentModel(_, ref) {
  const main = useRef<THREE.InstancedMesh>(null);
  const accentMesh = useRef<THREE.InstancedMesh>(null);
  const tipRef = useRef<THREE.Mesh>(null);

  const { voxels, tip } = useMemo(character, []);
  const mainIdx = useMemo(
    () => voxels.map((v, i) => (isAccent(v.kind) ? -1 : i)).filter((i) => i >= 0),
    [voxels],
  );
  const accentIdx = useMemo(
    () => voxels.map((v, i) => (isAccent(v.kind) ? i : -1)).filter((i) => i >= 0),
    [voxels],
  );

  /* Panels, each voxel's panel, and its place in the flip ripple
     (bottom-up within the panel, with a little jitter). */
  const rig = useMemo(() => {
    const panels: PanelState[] = [];
    const byKey = new Map<string, number>();
    const counts: number[] = [];
    const panelIdx = voxels.map((vx) => {
      const p = panelOf(vx);
      if (!p) return -1;
      let id = byKey.get(p.key);
      if (id === undefined) {
        id = panels.length;
        byKey.set(p.key, id);
        panels.push({ ...p.panel, c: new THREE.Vector3(), x: 0, out: 0, k: 1 });
        counts.push(0);
      }
      panels[id].c.add(toWorld(vx.g, new THREE.Vector3()));
      counts[id]++;
      return id;
    });
    panels.forEach((p, i) => p.c.divideScalar(counts[i] || 1));
    const ys = voxels.map((v) => v.g.y);
    const lo = Math.min(...ys);
    const span = Math.max(...ys) - lo || 1;
    const ripple = voxels.map((v, i) => {
      const h = Math.abs(Math.sin((i + 1) * 12.9898) * 43758.5453) % 1;
      return ((v.g.y - lo) / span) * 0.7 + h * 0.3;
    });
    const antenna = panels.findIndex((p) => p.axis === null);
    return { panels, panelIdx, ripple, antenna };
  }, [voxels]);

  const geometry = useMemo(() => shadedCube(FACE_PX, FACE_PY, FACE_PZ), []);
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true }),
    [],
  );
  const gradient = useMemo(
    () => new THREE.MeshBasicMaterial({ map: flowTexture(), vertexColors: true, transparent: true }),
    [],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
      gradient.map?.dispose();
      gradient.dispose();
    },
    [geometry, material, gradient],
  );

  const tmp = useMemo(() => {
    // Lit pixels sit on the +X face, which the shading halves, so they
    // are driven past 1 to land at full value.
    const hot = 1 / FACE_PX;
    const light: Skin = {
      body: new THREE.Color(BODY_BLACK),
      screen: new THREE.Color(1, 1, 1).multiplyScalar(hot),
      screenAlt: new THREE.Color(0.9, 0.9, 0.92).multiplyScalar(hot),
      eye: new THREE.Color(EYE_BLACK),
      accent: new THREE.Color(ACCENT_ON_LIGHT).multiplyScalar(hot),
    };
    const dark: Skin = {
      body: new THREE.Color(BODY_WHITE),
      screen: new THREE.Color(INK_ON_LIGHT).multiplyScalar(0.35),
      screenAlt: new THREE.Color(INK_ON_LIGHT).multiplyScalar(0.5),
      eye: new THREE.Color(ACCENT_ON_DARK).multiplyScalar(hot),
      accent: new THREE.Color(ACCENT_ON_DARK).multiplyScalar(hot),
    };
    return {
      light,
      dark,
      dummy: new THREE.Object3D(),
      q: new THREE.Quaternion(),
      qHinge: new THREE.Quaternion(),
      qFlip: new THREE.Quaternion(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      cA: new THREE.Color(),
      cB: new THREE.Color(),
    };
  }, []);

  useImperativeHandle(
    ref,
    () => {
      /** Rest position of a voxel's place, full size, in body space (before yaw). */
      const rest = (vx: Voxel, pose: Pose, out: THREE.Vector3) => {
        toWorld(vx.g, out);
        if (vx.kind === "screen") out.x -= SCREEN_RECESS * VS;
        if (vx.kind === "arm" || vx.kind === "hand") out.y += (vx.side === -1 ? pose.wave : pose.waveLeft) * VS;
        return out;
      };

      /** The colour a place shows in a given skin. */
      const colour = (vx: Voxel, pose: Pose, skin: Skin, out: THREE.Color) => {
        switch (vx.kind) {
          case "screen": {
            const [y, z] = vx.face!;
            if (eyeLit(pose.expr, y, z, pose.dz, pose.dy, pose.blink) || mouthLit(pose.expr, y, z))
              return out.copy(skin.eye);
            return out.copy(y % 2 ? skin.screen : skin.screenAlt);
          }
          case "led": {
            const on =
              pose.expr === "happy" || pose.expr === "love"
                ? true
                : Math.floor(pose.now * 2.5) % 3 === vx.led;
            return on ? out.copy(skin.accent) : out.copy(skin.body).multiplyScalar(0.5);
          }
          case "dot":
            return out.copy(skin.accent);
          case "vent":
          case "panel":
            return out.copy(skin.body).multiplyScalar(0.55);
          case "limb":
          case "stem":
          case "arm":
            return out.copy(skin.body).multiplyScalar(0.72);
          default:
            return out.copy(skin.body);
        }
      };

      return {
        update(pose: Pose) {
          const m = main.current;
          const am = accentMesh.current;
          if (!m || !am) return;
          const t = tmp;
          const { panels, panelIdx, ripple, antenna } = rig;
          const compact = pose.compact ?? 1;
          material.opacity = gradient.opacity = pose.opacity;
          t.q.setFromAxisAngle(Y_AXIS, BODY_YAW + pose.lookYaw);

          /* Each panel's phase: unlock (0 → .28), open + expand + flip,
             clamp shut with an overshoot (.72 → 1). */
          for (const p of panels) {
            const x = clamp01(pose.tone * (1 + SWEEP) - p.order * SWEEP);
            p.x = x;
            p.out = ss(x, 0, 0.28) * (1 - backOut(clamp01((x - 0.72) / 0.28)));
            p.k = THREE.MathUtils.lerp(compact, 1, ss(x, 0.15, 0.78));
          }

          /* Place instance `i`; returns how far it has flipped to the dark skin. */
          const place = (i: number) => {
            const vx = voxels[i];
            const pi = panelIdx[i];
            rest(vx, pose, t.a);

            if (pi < 0) {
              // Thought dots: no panel, they only appear once transformed.
              t.dummy.position.copy(t.a).applyQuaternion(t.q);
              t.dummy.position.y += pose.lift;
              t.dummy.quaternion.copy(t.q);
              const on = clamp01(pose.think - (vx.dot ?? 0));
              t.dummy.scale.setScalar(VS * VOXEL * on * on * (3 - 2 * on));
              t.dummy.updateMatrix();
              return pose.tone;
            }

            const p = panels[pi];
            // Expand about the body centre, then hinge about the panel's own centre.
            t.a.multiplyScalar(p.k);
            t.b.copy(p.c).multiplyScalar(p.k);
            t.a.sub(t.b);
            if (p.axis) {
              t.qHinge.setFromAxisAngle(p.axis, HINGE * p.sign * p.out);
              t.a.applyQuaternion(t.qHinge);
            } else t.qHinge.identity();
            t.a.add(t.b);
            t.a.addScaledVector(p.n, p.dist * VS * p.k * p.out);
            t.a.y += p.split * PART * VS * Math.max(0, p.out);

            // Each cube turns over in a ripple while the panel is open.
            const r = ripple[i];
            const f = ss(p.x, 0.28 + 0.2 * r, 0.52 + 0.2 * r);
            t.qFlip.setFromAxisAngle(p.axis ?? Y_AXIS, Math.PI * f);

            t.dummy.position.copy(t.a).applyQuaternion(t.q);
            t.dummy.position.y += pose.lift;
            t.dummy.quaternion.copy(t.q).multiply(t.qHinge).multiply(t.qFlip);
            const c = ss(f, 0.35, 0.65);
            t.dummy.scale.setScalar(
              VS * p.k * THREE.MathUtils.lerp(1, VOXEL, c) * (1 - 0.14 * Math.max(0, p.out)),
            );
            t.dummy.updateMatrix();
            return c;
          };

          mainIdx.forEach((i, k) => {
            const c = place(i);
            m.setMatrixAt(k, t.dummy.matrix);
            colour(voxels[i], pose, t.light, t.cA);
            colour(voxels[i], pose, t.dark, t.cB);
            m.setColorAt(k, t.cA.lerp(t.cB, c));
          });
          accentIdx.forEach((i, k) => {
            place(i);
            am.setMatrixAt(k, t.dummy.matrix);
          });
          m.instanceMatrix.needsUpdate = true;
          am.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;

          // The tip rides the antenna as it sinks and telescopes back up.
          const tp = tipRef.current;
          if (tp) {
            const p = panels[antenna];
            const k = p ? p.k : 1;
            toWorld(tip, t.a).multiplyScalar(k);
            if (p) t.a.addScaledVector(p.n, p.dist * VS * k * p.out);
            t.a.applyQuaternion(t.q);
            t.a.y += pose.lift;
            tp.position.copy(t.a);
            tp.quaternion.copy(t.q);
            tp.scale.setScalar(VS * 1.25 * k * pose.tipPulse);
          }
        },
      };
    },
    [voxels, tip, rig, mainIdx, accentIdx, material, gradient, tmp],
  );

  return (
    <>
      <instancedMesh
        ref={main}
        args={[geometry, material, mainIdx.length]}
        frustumCulled={false}
        raycast={() => null}
      />
      <instancedMesh
        ref={accentMesh}
        args={[geometry, gradient, accentIdx.length]}
        frustumCulled={false}
        raycast={() => null}
      />
      <mesh ref={tipRef} geometry={geometry} material={gradient} frustumCulled={false} raycast={() => null} />
    </>
  );
});

export default AgentModel;
