"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { easeInOut, shadedCube, track, usePrefersReducedMotion } from "@/components/three/voxel";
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
  STRIP_W,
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
} from "@/components/three/pixelAgent";

/* ══════════════════════════════════════════════════════════════════
   AGENT BUDDY — the pixel agent, living on the right edge

   Takes over from the hero at the end of its track (see HANDOFF): the
   hero flies its character here at this size, then fades as this one
   fades in, so it reads as one character that has stepped aside.

   From then on it reacts to the page:
     · each section gives it a mood (SECTION_MOOD)
     · scrolling fast startles it; leaving it alone sends it to sleep
     · it drifts along the edge, leans into the scroll, lags behind
       a flick and catches up, and hops when its mood changes
     · its eyes follow the cursor
     · it re-inks itself for the light or dark block it sits over
══════════════════════════════════════════════════════════════════ */

const SECTION_MOOD: [string, Expression][] = [
  ["work", "neutral"],
  ["projects", "surprised"],
  ["stack", "thinking"],
  ["about", "happy"],
  ["credentials", "wink"],
  ["approach", "focused"],
  ["contact", "love"],
];
const STARTLE_SPEED = 38; // px per frame
const SLEEP_AFTER = 9; // seconds without input

type Page = {
  sections: { el: HTMLElement; mood: Expression }[];
  blocks: HTMLElement[];
  home: HTMLElement | null;
};

function Rig() {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera;
    cam.position.copy(VIEW_AXIS).multiplyScalar(80);
    cam.lookAt(0, 0, 0);
    cam.zoom = buddyPx(window.innerWidth) / CHAR_H;
    cam.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

function Buddy() {
  const group = useRef<THREE.Group>(null);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const tipRef = useRef<THREE.Mesh>(null);
  const reduced = usePrefersReducedMotion();
  const { camera, size } = useThree();

  const { voxels, tip } = useMemo(character, []);
  const page = useRef<Page>({ sections: [], blocks: [], home: null });
  const pointer = useRef({ x: 0, y: 0 });
  const s = useRef({
    look: { x: 0, y: 0 },
    lastY: 0,
    vel: 0,
    lag: 0,
    lean: 0,
    tone: 1,
    lastInput: 0,
    startledAt: -10,
    expr: "neutral" as Expression,
    exprAt: 0,
  });

  useEffect(() => {
    page.current = {
      sections: SECTION_MOOD.flatMap(([id, mood]) => {
        const el = document.getElementById(id);
        return el ? [{ el, mood }] : [];
      }),
      blocks: Array.from(document.querySelectorAll<HTMLElement>("[data-tone-block]")),
      home: document.getElementById("home"),
    };
    s.current.lastY = window.scrollY;
    const move = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
      s.current.lastInput = performance.now() / 1000;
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
  const screen = useMemo(() => new THREE.Color(INK_ON_LIGHT).multiplyScalar(0.35), []);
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
    const g = group.current;
    const m = mesh.current;
    if (!g || !m) return;
    const st = s.current;
    const now = state.clock.elapsedTime;
    const wall = performance.now() / 1000;

    const vis = track(agentBus.hero, HANDOFF, [0, 1]);
    material.opacity = tipMaterial.opacity = vis;
    g.visible = vis > 0.001;

    /* ── Scroll ── */
    const sy = window.scrollY;
    const raw = sy - st.lastY;
    st.lastY = sy;
    st.vel += (raw - st.vel) * Math.min(1, delta * 10);
    if (Math.abs(raw) > 0.5) st.lastInput = wall;
    if (!g.visible) return;

    const vh = window.innerHeight;
    const anchorY = size.height * DOCK_Y;

    /* ── Where are we ── mood from the section at mid-screen, tone from
       the block behind the character. Over the hero it's always dark. */
    let mood: Expression = "neutral";
    for (const sec of page.current.sections) {
      const r = sec.el.getBoundingClientRect();
      if (r.top <= vh * 0.45 && r.bottom > vh * 0.45) mood = sec.mood;
    }
    let toneTarget = 1;
    for (const b of page.current.blocks) {
      const r = b.getBoundingClientRect();
      if (r.top <= anchorY && r.bottom > anchorY) toneTarget = b.dataset.tone === "light" ? 0 : 1;
    }
    st.tone += (toneTarget - st.tone) * Math.min(1, delta * 5);

    if (Math.abs(st.vel) > STARTLE_SPEED) st.startledAt = wall;
    let expr = mood;
    if (wall - st.startledAt < 0.6) expr = "surprised";
    else if (wall - st.lastInput > SLEEP_AFTER) expr = "sleepy";
    if (expr !== st.expr) {
      st.expr = expr;
      st.exprAt = now;
    }
    const since = now - st.exprAt;

    ink.copy(inkLight).lerp(inkDark, st.tone);
    accent.copy(accentLight).lerp(accentDark, st.tone);
    accentHot.copy(accent).multiplyScalar(1 / FACE_PX);

    /* ── Gaze ── */
    const f = Math.min(1, delta * 4);
    st.look.x += ((reduced ? 0 : pointer.current.x) - st.look.x) * f;
    st.look.y += ((reduced ? 0 : pointer.current.y) - st.look.y) * f;
    // It sits at the right edge, so most of the page is to its left.
    let dz = Math.round(-(st.look.x - 0.6) * 1.1);
    let dy = Math.round(-(st.look.y - (DOCK_Y * 2 - 1)) * 1.1);
    if (expr === "thinking") {
      dz = 1;
      dy = 1;
    }
    dz = Math.max(-1, Math.min(1, dz));
    dy = Math.max(-1, Math.min(1, dy));
    const blink = !reduced && (expr === "neutral" || expr === "thinking") && now % BLINK_EVERY < 0.14;

    /* ── Motion ── */
    const sleepy = expr === "sleepy";
    const bob = reduced ? 0 : Math.sin(now * (sleepy ? 0.8 : 1.6)) * (sleepy ? 0.04 : 0.07);
    const hop = reduced ? 0 : Math.max(0, Math.sin(Math.min(1, since / 0.45) * Math.PI)) * 0.55;
    const wave =
      expr === "love" && !reduced ? Math.sin(now * 9) * 0.9 * (Math.sin(now * 1.2) > 0 ? 1 : 0) : 0;
    const face = (st.look.x - 0.6) * 0.5; // turns a little toward the cursor
    qBody.setFromAxisAngle(Y_AXIS, BODY_YAW + (reduced ? 0 : face * LOOK_YAW));

    const tFade = Math.min(1, since / 0.25);
    for (let j = 0; j < voxels.length; j++) {
      const vx = voxels[j];
      toWorld(vx.g, target);
      if (vx.kind === "arm" && vx.side === 1) target.y += wave * VS;
      target.applyQuaternion(qBody);
      target.y += bob + hop;
      dummy.position.copy(target);
      dummy.quaternion.copy(qBody);
      let sc = VS * VOXEL;
      if (vx.kind === "dot") {
        const on = expr === "thinking" ? easeInOut(Math.min(1, Math.max(0, since * 1.6 - (vx.dot ?? 0)))) : 0;
        sc *= on;
        dummy.position.y += reduced ? 0 : Math.sin(now * 3 - (vx.dot ?? 0)) * 0.06;
      }
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      m.setMatrixAt(j, dummy.matrix);

      if (vx.kind === "screen" && vx.face) {
        const lit = eyeLit(expr, vx.face[0], vx.face[1], dz, dy, blink);
        tint.copy(lit ? accentHot : screen);
        // New expressions light up quickly rather than snapping.
        if (lit) tint.lerp(screen, 1 - tFade);
      } else if (vx.kind === "dot") {
        tint.copy(accentHot);
      } else if (vx.kind === "limb" || vx.kind === "stem") {
        tint.copy(ink).multiplyScalar(0.7);
      } else {
        tint.copy(ink);
      }
      m.setColorAt(j, tint);
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;

    if (tipRef.current) {
      toWorld(tip, target).applyQuaternion(qBody);
      target.y += bob + hop;
      dummy.position.copy(target);
      dummy.quaternion.copy(qBody);
      const pulse = expr === "thinking" && !reduced ? 1 + Math.sin(now * 6) * 0.08 : 1;
      dummy.scale.setScalar(VS * 1.25 * pulse);
      dummy.updateMatrix();
      tipRef.current.matrix.copy(dummy.matrix);
    }

    /* ── Place it on the edge ──
       Drifts slowly up and down the edge with scroll, lags behind a
       flick and springs back, and leans into the direction of travel.
       The drift is zero at the hand-off so it starts where the hero
       left it. */
    const home = page.current.home;
    const heroEnd = home ? home.offsetTop + home.offsetHeight - vh : 0;
    const drift = reduced ? 0 : Math.sin(((sy - heroEnd) / vh) * 1.1) * vh * 0.07;
    st.lag += ((reduced ? 0 : THREE.MathUtils.clamp(-st.vel * 1.4, -60, 60)) - st.lag) * Math.min(1, delta * 4);
    st.lean += ((reduced ? 0 : THREE.MathUtils.clamp(st.vel * 0.005, -0.22, 0.22)) - st.lean) * Math.min(1, delta * 5);

    const zoom = (camera as THREE.OrthographicCamera).zoom || 1;
    const dx = STRIP_W / 2 - DOCK_RIGHT;
    const dyPx = size.height / 2 - (anchorY + drift + st.lag);
    g.position
      .set(0, 0, 0)
      .addScaledVector(SCREEN_RIGHT, dx / zoom)
      .addScaledVector(SCREEN_UP, dyPx / zoom);
    g.quaternion.setFromAxisAngle(VIEW_AXIS, st.lean);
  });

  return (
    <group ref={group} visible={false}>
      <instancedMesh
        ref={mesh}
        args={[geometry, material, voxels.length]}
        frustumCulled={false}
        raycast={() => null}
      />
      <mesh
        ref={tipRef}
        geometry={geometry}
        material={tipMaterial}
        matrixAutoUpdate={false}
        frustumCulled={false}
        raycast={() => null}
      />
    </group>
  );
}

export default function AgentBuddy() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed right-0 top-0 z-30 h-screen"
      style={{ width: STRIP_W }}
    >
      <Canvas
        className="!h-full !w-full"
        orthographic
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
        style={{ background: "transparent", pointerEvents: "none" }}
      >
        <Rig />
        <Buddy />
      </Canvas>
    </div>
  );
}
