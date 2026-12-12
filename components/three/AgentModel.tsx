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
  isCheek,
  mirrorPairs,
  mouthLit,
  toWorld,
  type Expression,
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
   Ear pods and antenna tip always wear the blue gradient; cheeks and
   status lights are blue pixels.

   ── The rebuild ──
   Going from one skin to the other is not a crossfade. Every cube
   lifts off, swings half a turn around the body and lands in the place
   of its mirror partner (see `mirrorPairs`), taking on that place's
   part and the new skin on the way. Cubes go on a bottom-up stagger,
   so while scrolling the agent visibly rebuilds itself from the feet.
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
};

export type AgentHandle = { update: (pose: Pose) => void };

const BODY_BLACK = "#2A2A2E";
const BODY_WHITE = "#FFFFFF";
const EYE_BLACK = "#0B0B0C";
const SWEEP = 3; // stagger; each cube travels over 1/(1+SWEEP) of the tone ramp
const SWING = 0.55; // how far a cube swings out from the body mid-flight (world units)

const isAccent = (k: string) => k === "ear";

type Skin = {
  body: THREE.Color;
  screen: THREE.Color;
  screenAlt: THREE.Color; // scanline rows
  eye: THREE.Color;
  accent: THREE.Color;
};

const AgentModel = forwardRef<AgentHandle>(function AgentModel(_, ref) {
  const main = useRef<THREE.InstancedMesh>(null);
  const accentMesh = useRef<THREE.InstancedMesh>(null);
  const tipRef = useRef<THREE.Mesh>(null);

  const { voxels, tip } = useMemo(character, []);
  const pair = useMemo(() => mirrorPairs(voxels), [voxels]);
  const mainIdx = useMemo(
    () => voxels.map((v, i) => (isAccent(v.kind) ? -1 : i)).filter((i) => i >= 0),
    [voxels],
  );
  const accentIdx = useMemo(
    () => voxels.map((v, i) => (isAccent(v.kind) ? i : -1)).filter((i) => i >= 0),
    [voxels],
  );

  /* Flight order: feet first, antenna last, with a little jitter so
     rows don't lift as slabs. */
  const order = useMemo(() => {
    const ys = voxels.map((v) => v.g.y);
    const lo = Math.min(...ys);
    const span = Math.max(...ys) - lo || 1;
    return voxels.map((v, i) => {
      const h = Math.abs(Math.sin((i + 1) * 12.9898) * 43758.5453) % 1;
      return Math.min(1, ((v.g.y - lo) / span) * 0.85 + h * 0.15);
    });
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
      qSpin: new THREE.Quaternion(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      swing: new THREE.Vector3(),
      cA: new THREE.Color(),
      cB: new THREE.Color(),
    };
  }, []);

  useImperativeHandle(
    ref,
    () => {
      /** Rest position of a voxel's place, in body space (before yaw). */
      const rest = (vx: Voxel, pose: Pose, out: THREE.Vector3) => {
        toWorld(vx.g, out);
        if (vx.kind === "screen") out.x -= SCREEN_RECESS * VS;
        if (vx.kind === "arm") out.y += (vx.side === -1 ? pose.wave : pose.waveLeft) * VS;
        return out;
      };

      /** The colour a place shows in a given skin. */
      const colour = (vx: Voxel, pose: Pose, skin: Skin, out: THREE.Color) => {
        switch (vx.kind) {
          case "screen": {
            const [y, z] = vx.face!;
            if (eyeLit(pose.expr, y, z, pose.dz, pose.dy, pose.blink) || mouthLit(pose.expr, y, z))
              return out.copy(skin.eye);
            if (isCheek(y, z)) return out.copy(skin.accent);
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
          material.opacity = gradient.opacity = pose.opacity;
          t.q.setFromAxisAngle(Y_AXIS, BODY_YAW + pose.lookYaw);

          /* Place instance `i`: it starts at its own place in the light
             skin and ends at its partner's place in the dark one. */
          const place = (i: number) => {
            const x = Math.min(1, Math.max(0, pose.tone * (1 + SWEEP) - order[i] * SWEEP));
            const e = x * x * (3 - 2 * x);
            const bump = Math.sin(Math.PI * e);
            const j = pair[i];

            rest(voxels[i], pose, t.a);
            rest(voxels[j], pose, t.b);
            // Swing half a turn about the vertical axis, correcting onto
            // the partner's exact place (recess, waving arm) as it lands.
            const ang = Math.PI * e;
            t.swing.copy(t.a).applyAxisAngle(Y_AXIS, ang);
            t.a.applyAxisAngle(Y_AXIS, Math.PI);
            t.swing.addScaledVector(t.b.sub(t.a), e);
            // Out from the body and up a little mid-flight.
            const r = Math.hypot(t.swing.x, t.swing.z) || 1;
            t.swing.x += (t.swing.x / r) * SWING * bump;
            t.swing.z += (t.swing.z / r) * SWING * bump;
            t.swing.y += 0.35 * bump;

            t.dummy.position.copy(t.swing).applyQuaternion(t.q);
            t.dummy.position.y += pose.lift;
            t.qSpin.setFromAxisAngle(Y_AXIS, ang);
            t.dummy.quaternion.copy(t.q).multiply(t.qSpin);

            let s = VS * THREE.MathUtils.lerp(1, VOXEL, e) * (1 - 0.25 * bump);
            const vx = voxels[i];
            if (vx.kind === "dot") {
              const on = Math.min(1, Math.max(0, pose.think - (vx.dot ?? 0)));
              s = VS * VOXEL * on * on * (3 - 2 * on);
            }
            t.dummy.scale.setScalar(s);
            t.dummy.updateMatrix();
            return e;
          };

          mainIdx.forEach((i, k) => {
            const e = place(i);
            m.setMatrixAt(k, t.dummy.matrix);
            colour(voxels[i], pose, t.light, t.cA);
            colour(voxels[pair[i]], pose, t.dark, t.cB);
            m.setColorAt(k, t.cA.lerp(t.cB, e));
          });
          accentIdx.forEach((i, k) => {
            place(i);
            am.setMatrixAt(k, t.dummy.matrix);
          });
          m.instanceMatrix.needsUpdate = true;
          am.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;

          const tp = tipRef.current;
          if (tp) {
            toWorld(tip, t.a).applyQuaternion(t.q);
            t.a.y += pose.lift;
            tp.position.copy(t.a);
            tp.quaternion.copy(t.q);
            tp.scale.setScalar(VS * 1.25 * pose.tipPulse);
          }
        },
      };
    },
    [voxels, tip, pair, order, mainIdx, accentIdx, material, gradient, tmp],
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
