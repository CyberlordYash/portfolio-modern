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
  SCREEN_UP,
  character,
  core,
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

   ── The transformation ── (mech-style, one axis at a time)
   The head is cut into armour panels (see `panelOf`), and the big ones
   into ~3×3 plates. Each plate runs a five-step sequence, every step a
   snappy ease with a beat between:
     1 unlock   slides out along its normal
     2 fold     swings 90° on its inner edge and slides outward, so the
                head fans open like petals and the blue core shows
     3 expand   grows from `compact` to full size; its cubes flip over
                in a ripple, black face turning away, white turning in
     4 unfold   swings back flat and slides home
     5 lock     clamps shut with a small overshoot
   Plates go in order — feet and chassis first, the visor last as the
   reveal, then the antenna telescopes out and the eyes boot up.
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
      transformation expands each plate from this to full size. */
  compact?: number;
  /** Extra body turn, radians (the hero spins during the transformation). */
  spin?: number;
  /** Disintegrate-and-reassemble flight between two placements. When
      set, the parent leaves its group at identity and each cube is
      placed in the parent's space: it leaves the agent drawn at `a`
      (scale `sa`), bursts out, streams across tumbling, and lands in
      the agent drawn at `b` (scale `sb`). `t` runs 0 → 1. */
  flight?: Flight;
};

export type Flight = { a: THREE.Vector3; sa: number; b: THREE.Vector3; sb: number; t: number };

export type AgentHandle = { update: (pose: Pose) => void };

const BODY_BLACK = "#2A2A2E";
const BODY_WHITE = "#FFFFFF";
const EYE_BLACK = "#0B0B0C";
const SWEEP = 1.25; // plate stagger; each plate runs over 1/(1+SWEEP) of the tone ramp
const FOLD = Math.PI / 2; // how far a plate swings open
const SPREAD = 0.9; // outward slide while folded, in voxels
const PLATE = 3; // plate size, in voxels
const RIPPLE = 0.08; // stagger of plates within a panel, centre outward

const FLY_SPREAD = 0.45; // share of the flight over which cubes set off (and land)
const LEAD_R = 2.6; // body radius used to order the sweep, world units
const CURVE = 0.18; // bow of the shared path, as a share of its length
const LIFT = 0.35; // lift-off from the body, world units at scale 1
const TILT = 0.6; // max tilt in transit, radians (returns square)
const SHRINK = 0.45; // cubes shrink by this much mid-flight, opening gaps
const smoother = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

const isAccent = (k: string) => k === "ear" || k === "hand";
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = THREE.MathUtils.smoothstep;
/** A snappy ease over [a, b]: quick move, settled ends. */
const step = (x: number, a: number, b: number) => {
  const t = clamp01((x - a) / (b - a));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
/** 0 → 1 with a small overshoot past 1: the clunk of a plate locking. */
const backOut = (t: number) => {
  const c1 = 2.2;
  return 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

type Skin = {
  body: THREE.Color;
  screen: THREE.Color;
  screenAlt: THREE.Color; // scanline rows
  eye: THREE.Color;
  accent: THREE.Color;
};

type Plate = Panel & {
  c: THREE.Vector3; // centroid, full size, body space
  u: THREE.Vector3; // outward direction within the panel (zero if whole)
  hinge: THREE.Vector3 | null;
  hingeSign: number;
  x: number; // local progress 0..1
  out: number; // unlock (dips < 0 as it clamps shut)
  fold: number; // 0..1
  k: number; // current size
};

const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

const AgentModel = forwardRef<AgentHandle>(function AgentModel(_, ref) {
  const main = useRef<THREE.InstancedMesh>(null);
  const accentMesh = useRef<THREE.InstancedMesh>(null);
  const coreMesh = useRef<THREE.InstancedMesh>(null);
  const tipRef = useRef<THREE.Mesh>(null);

  const { voxels, tip } = useMemo(character, []);
  const coreCells = useMemo(core, []);
  const mainIdx = useMemo(
    () => voxels.map((v, i) => (isAccent(v.kind) ? -1 : i)).filter((i) => i >= 0),
    [voxels],
  );
  const accentIdx = useMemo(
    () => voxels.map((v, i) => (isAccent(v.kind) ? i : -1)).filter((i) => i >= 0),
    [voxels],
  );

  /* Plates: panels, the big ones cut into PLATE×PLATE tiles across
     their face. Each plate hinges on its edge nearest the panel's
     centre, so the panel opens like a flower; inner plates go first. */
  const rig = useMemo(() => {
    const plates: Plate[] = [];
    const byKey = new Map<string, number>();
    const panelOfPlate: string[] = [];
    const counts: number[] = [];
    const w = new THREE.Vector3();
    const plateIdx = voxels.map((vx) => {
      const pp = panelOf(vx);
      if (!pp) return -1;
      let key = pp.key;
      if (pp.panel.plates) {
        const ni = [Math.abs(pp.panel.n.x), Math.abs(pp.panel.n.y), Math.abs(pp.panel.n.z)].indexOf(1);
        const cell = [0, 1, 2]
          .filter((a) => a !== ni)
          .map((a) => Math.floor(vx.g.getComponent(a) / PLATE));
        key += `:${cell.join(":")}`;
      }
      let id = byKey.get(key);
      if (id === undefined) {
        id = plates.length;
        byKey.set(key, id);
        plates.push({
          ...pp.panel,
          c: new THREE.Vector3(),
          u: new THREE.Vector3(),
          hinge: pp.panel.axis,
          hingeSign: pp.panel.sign,
          x: 0,
          out: 0,
          fold: 0,
          k: 1,
        });
        panelOfPlate.push(pp.key);
        counts.push(0);
      }
      plates[id].c.add(toWorld(vx.g, w));
      counts[id]++;
      return id;
    });
    plates.forEach((p, i) => p.c.divideScalar(counts[i] || 1));

    // Per panel: centre, then each plate's outward direction, hinge and order.
    const panelC = new Map<string, { c: THREE.Vector3; n: number; r: number }>();
    plates.forEach((p, i) => {
      const e = panelC.get(panelOfPlate[i]) ?? { c: new THREE.Vector3(), n: 0, r: 0 };
      e.c.addScaledVector(p.c, counts[i]);
      e.n += counts[i];
      panelC.set(panelOfPlate[i], e);
    });
    panelC.forEach((e) => e.c.divideScalar(e.n || 1));
    plates.forEach((p, i) => {
      if (!p.plates) return;
      const e = panelC.get(panelOfPlate[i])!;
      p.u.copy(p.c).sub(e.c);
      p.u.addScaledVector(p.n, -p.u.dot(p.n));
      e.r = Math.max(e.r, p.u.length());
    });
    plates.forEach((p, i) => {
      if (!p.plates) return;
      const e = panelC.get(panelOfPlate[i])!;
      const len = p.u.length();
      p.order += RIPPLE * (e.r ? len / e.r : 0);
      if (len < 1e-3) {
        p.u.set(0, 0, 0);
        return; // the centre plate keeps its panel's hinge
      }
      p.u.divideScalar(len);
      // Hinge on the tangent axis across the outward direction, turning
      // the outer edge up and away from the body.
      const ni = [Math.abs(p.n.x), Math.abs(p.n.y), Math.abs(p.n.z)].indexOf(1);
      const tangents = [0, 1, 2].filter((a) => a !== ni);
      const along = Math.abs(p.u.getComponent(tangents[0])) >= Math.abs(p.u.getComponent(tangents[1]));
      p.hinge = AXES[along ? tangents[1] : tangents[0]];
      p.hingeSign = Math.sign(w.crossVectors(p.hinge, p.u).dot(p.n)) || 1;
    });

    const ys = voxels.map((v) => v.g.y);
    const lo = Math.min(...ys);
    const span = Math.max(...ys) - lo || 1;
    const ripple = voxels.map((v, i) => {
      const h = Math.abs(Math.sin((i + 1) * 12.9898) * 43758.5453) % 1;
      return ((v.g.y - lo) / span) * 0.6 + h * 0.4;
    });
    const antenna = plates.findIndex((p) => p.axis === null);
    const front = plates.map((p, i) => (panelOfPlate[i] === "front" ? i : -1)).filter((i) => i >= 0);
    return { plates, plateIdx, ripple, antenna, front };
  }, [voxels]);

  /* Per-cube flight seeds (the last one is the antenna tip): a little
     jitter on when it sets off, and the axis it tilts about. */
  const seeds = useMemo(() => {
    const h = (n: number) => Math.abs(Math.sin(n * 12.9898 + 78.233) * 43758.5453) % 1;
    return Array.from({ length: voxels.length + 1 }, (_, i) => {
      const r = (k: number) => h(i * 7.31 + k * 1.77);
      return {
        r: r(1),
        axis: new THREE.Vector3(r(2) - 0.5, r(3) - 0.5, r(4) - 0.5).normalize(),
      };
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
      qHinge: new THREE.Quaternion(),
      qFlip: new THREE.Quaternion(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      cA: new THREE.Color(),
      cB: new THREE.Color(),
      fv: new THREE.Vector3(),
      fw: new THREE.Vector3(),
      fdir: new THREE.Vector3(),
      fAB: new THREE.Vector3(),
      fC: new THREE.Vector3(),
      transit: new THREE.Color(ACCENT_ON_DARK),
      qT: new THREE.Quaternion(),
      air: 0,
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

      /** The colour a place shows in a given skin. `boot` 0..1 powers
          the eyes and status lights on. */
      const colour = (vx: Voxel, pose: Pose, skin: Skin, boot: number, out: THREE.Color) => {
        switch (vx.kind) {
          case "screen": {
            const [y, z] = vx.face!;
            const base = y % 2 ? skin.screen : skin.screenAlt;
            if (eyeLit(pose.expr, y, z, pose.dz, pose.dy, pose.blink) || mouthLit(pose.expr, y, z))
              return out.copy(base).lerp(skin.eye, boot);
            return out.copy(base);
          }
          case "led": {
            const on =
              pose.expr === "happy" || pose.expr === "love"
                ? true
                : Math.floor(pose.now * 2.5) % 3 === vx.led;
            return on && boot > 0.5 ? out.copy(skin.accent) : out.copy(skin.body).multiplyScalar(0.5);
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
          const cm = coreMesh.current;
          if (!m || !am || !cm) return;
          const t = tmp;
          const { plates, plateIdx, ripple, antenna, front } = rig;
          const compact = pose.compact ?? 1;
          material.opacity = gradient.opacity = pose.opacity;
          t.q.setFromAxisAngle(Y_AXIS, BODY_YAW + pose.lookYaw + (pose.spin ?? 0));

          /* Each plate's five steps (see the header). */
          for (const p of plates) {
            const x = clamp01(pose.tone * (1 + SWEEP) - p.order * SWEEP);
            p.x = x;
            p.out = step(x, 0, 0.16) * (1 - backOut(clamp01((x - 0.8) / 0.2)));
            p.fold = step(x, 0.18, 0.38) * (1 - step(x, 0.62, 0.8));
            p.k = THREE.MathUtils.lerp(compact, 1, step(x, 0.36, 0.62));
          }
          // Lit eyes come on once the visor has locked; the light skin
          // keeps its eyes until the visor starts to move.
          let visor = 1;
          for (const i of front) visor = Math.min(visor, plates[i].x);
          const bootDark = ss(visor, 0.9, 1);
          const bootLight = 1 - ss(visor, 0, 0.1);

          /* Flight: re-place the cube already set up in t.dummy (model
             space) along its way from agent `a` to agent `b`.

             Kept deliberate rather than explosive: the agent peels away
             in a sweep, starting from the side facing the corner; every
             cube rides the same gentle curve, so the pieces read as one
             ribbon, not a cloud; each lifts off only slightly, tilts a
             little and returns square; and lands in the same order, so
             the corner agent assembles in a sweep too. In transit the
             cubes take the accent (see the colour pass), then settle
             back to their own colour as they lock in. */
          const fl = pose.flight;
          if (fl) {
            t.fAB.copy(fl.b).sub(fl.a);
            const dist = t.fAB.length();
            t.fAB.divideScalar(dist || 1);
            // One curve for every cube: bowed up off the straight line.
            t.fC.copy(fl.a).add(fl.b).multiplyScalar(0.5).addScaledVector(SCREEN_UP, dist * CURVE);
          }
          const fly = (id: number) => {
            if (!fl) return 0;
            const d = t.dummy;
            const sd = seeds[id];
            // Lead: cubes on the side facing the corner go first.
            const lead = clamp01(0.5 + d.position.dot(t.fAB) / (2 * LEAD_R));
            const delay = ((1 - lead) * 0.8 + sd.r * 0.2) * FLY_SPREAD;
            const u = clamp01((fl.t - delay) / (1 - FLY_SPREAD));
            const move = smoother(u);
            const air = Math.sin(Math.PI * move);
            const sc = THREE.MathUtils.lerp(fl.sa, fl.sb, move);
            // Rest places at either end, then a quadratic curve between
            // them through the shared control point.
            t.fv.copy(d.position).multiplyScalar(fl.sa).add(fl.a);
            t.fw.copy(d.position).multiplyScalar(fl.sb).add(fl.b);
            const k0 = (1 - move) * (1 - move);
            const k1 = 2 * move * (1 - move);
            const k2 = move * move;
            t.fv.multiplyScalar(k0).addScaledVector(t.fC, k1).addScaledVector(t.fw, k2);
            // A slight lift off the body as it leaves and onto it as it lands.
            t.fdir.copy(d.position);
            t.fdir.divideScalar(t.fdir.length() || 1);
            t.fv.addScaledVector(t.fdir, LIFT * sc * air);
            d.position.copy(t.fv);
            t.qT.setFromAxisAngle(sd.axis, TILT * air);
            d.quaternion.premultiply(t.qT);
            d.scale.multiplyScalar(sc * (1 - SHRINK * air));
            return air;
          };

          /* Place instance `i`; returns how far it has flipped to the dark skin. */
          const place = (i: number) => {
            const vx = voxels[i];
            const pi = plateIdx[i];
            rest(vx, pose, t.a);

            if (pi < 0) {
              // Thought dots: no plate, they only appear once transformed.
              t.dummy.position.copy(t.a).applyQuaternion(t.q);
              t.dummy.position.y += pose.lift;
              t.dummy.quaternion.copy(t.q);
              const on = clamp01(pose.think - (vx.dot ?? 0));
              t.dummy.scale.setScalar(VS * VOXEL * on * on * (3 - 2 * on));
              fly(i);
              t.dummy.updateMatrix();
              t.air = 0;
              return pose.tone;
            }

            const p = plates[pi];
            // Expand about the body centre, then fold about the plate's centre.
            t.a.multiplyScalar(p.k);
            t.b.copy(p.c).multiplyScalar(p.k);
            t.a.sub(t.b);
            if (p.hinge) {
              t.qHinge.setFromAxisAngle(p.hinge, FOLD * p.hingeSign * p.fold);
              t.a.applyQuaternion(t.qHinge);
            } else t.qHinge.identity();
            t.a.add(t.b);
            t.a.addScaledVector(p.n, p.dist * VS * p.k * p.out);
            t.a.addScaledVector(p.u, SPREAD * VS * p.k * p.fold);

            // Each cube turns over in a ripple while the plate is open.
            const f = ss(p.x, 0.4 + 0.14 * ripple[i], 0.5 + 0.14 * ripple[i]);
            t.qFlip.setFromAxisAngle(p.hinge ?? Y_AXIS, Math.PI * f);

            t.dummy.position.copy(t.a).applyQuaternion(t.q);
            t.dummy.position.y += pose.lift;
            t.dummy.quaternion.copy(t.q).multiply(t.qHinge).multiply(t.qFlip);
            const c = ss(f, 0.35, 0.65);
            const open = Math.max(0, p.out, p.fold);
            t.dummy.scale.setScalar(VS * p.k * THREE.MathUtils.lerp(1, VOXEL, c) * (1 - 0.12 * open));
            t.air = fly(i);
            t.dummy.updateMatrix();
            return c;
          };

          mainIdx.forEach((i, k) => {
            const c = place(i);
            m.setMatrixAt(k, t.dummy.matrix);
            colour(voxels[i], pose, t.light, bootLight, t.cA);
            colour(voxels[i], pose, t.dark, bootDark, t.cB);
            // In transit the cube glints the accent, settling back as it lands.
            m.setColorAt(k, t.cA.lerp(t.cB, c).lerp(t.transit, t.air * 0.9));
          });
          accentIdx.forEach((i, k) => {
            place(i);
            am.setMatrixAt(k, t.dummy.matrix);
          });
          m.instanceMatrix.needsUpdate = true;
          am.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;

          /* The core: lit only mid-transformation, seen through the open plates. */
          const live = ss(pose.tone, 0.02, 0.14) * (1 - ss(pose.tone, 0.86, 0.98));
          const kc = THREE.MathUtils.lerp(compact, 1, pose.tone);
          cm.visible = live > 0.001;
          if (cm.visible) {
            coreCells.forEach((g, k) => {
              toWorld(g, t.a).multiplyScalar(kc).applyQuaternion(t.q);
              t.a.y += pose.lift;
              t.dummy.position.copy(t.a);
              t.dummy.quaternion.copy(t.q);
              const pulse = 1 + 0.08 * Math.sin(pose.now * 7 + k);
              t.dummy.scale.setScalar(VS * kc * 0.8 * live * pulse);
              t.dummy.updateMatrix();
              cm.setMatrixAt(k, t.dummy.matrix);
            });
            cm.instanceMatrix.needsUpdate = true;
          }

          // The tip rides the antenna as it sinks and telescopes back up.
          const tp = tipRef.current;
          if (tp) {
            const p = plates[antenna];
            const k = p ? p.k : 1;
            toWorld(tip, t.a).multiplyScalar(k);
            if (p) t.a.addScaledVector(p.n, p.dist * VS * k * p.out);
            t.a.applyQuaternion(t.q);
            t.a.y += pose.lift;
            t.dummy.position.copy(t.a);
            t.dummy.quaternion.copy(t.q);
            t.dummy.scale.setScalar(VS * 1.25 * k * pose.tipPulse);
            fly(voxels.length);
            tp.position.copy(t.dummy.position);
            tp.quaternion.copy(t.dummy.quaternion);
            tp.scale.copy(t.dummy.scale);
          }
        },
      };
    },
    [voxels, tip, coreCells, rig, seeds, mainIdx, accentIdx, material, gradient, tmp],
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
      <instancedMesh
        ref={coreMesh}
        args={[geometry, gradient, coreCells.length]}
        frustumCulled={false}
        raycast={() => null}
      />
      <mesh ref={tipRef} geometry={geometry} material={gradient} frustumCulled={false} raycast={() => null} />
    </>
  );
});

export default AgentModel;
