"use client";

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import { eyeLit, mouthLit, type Expression } from "../three/pixelAgent";

/* ══════════════════════════════════════════════════════════════════
   THE ROBOT — a moulded shell with a glass visor, pixel eyes behind it,
   and jointed limbs. Origin at the soles, facing +Z.

   Rider.tsx decides the pose; the knees and elbows are solved here.
══════════════════════════════════════════════════════════════════ */

export type RobotPose = {
  expr: Expression;
  /** Gaze, whole pixels: −dz is screen-right. */
  dz: number;
  dy: number;
  blink: boolean;
  /** Turn and nod of the head towards the cursor, radians. */
  lookYaw: number;
  nod: number;
  lift: number;
  /** Arm raise, 0 at rest and about 1.5 fully up: screen-right, screen-left. */
  wave: number;
  waveLeft: number;
  /** 0..1: the screen-left arm straightens out to point sideways. */
  point: number;
  tipPulse: number;
  /** 0..1: knees bent; feet pulled up in the air. */
  crouch: number;
  tuck: number;
  spin: number;
  /** 1 white shell, 0 graphite. */
  tone: number;
};
export type RobotHandle = { update: (p: RobotPose) => void };

const YAW = 0.26; // stands three-quarters on
const HEAD = { a: 2, b: 1.34, c: 1.36, n: 3.6 };
const VISOR = { w: 1.56, h: 0.86 };
const THIGH = 0.46;
const SHIN = 0.46;
const UPPER = 0.78;
const FORE = 0.74;
const WHITE = new THREE.Color("#d3d5de");
const GRAPHITE = new THREE.Color("#2b2c32");
const UP = new THREE.Vector3(0, 1, 0);

/** Superellipsoid: a box whose curvature never breaks, so reflections flow
    over it the way they do on a moulded part. */
function squircle(a: number, b: number, c: number, n = 3.6, seg = 24) {
  const geo = new THREE.BoxGeometry(2, 2, 2, seg, seg, seg);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const pow = (x: number, e: number) => Math.sign(x) * Math.abs(x) ** e;
  for (let i = 0; i < pos.count; i++) {
    // Spread the grid evenly before pushing it out to the surface.
    v.fromBufferAttribute(pos, i).set(Math.tan(v.x * 0.72), Math.tan(v.y * 0.72), Math.tan(v.z * 0.72));
    v.divideScalar((Math.abs(v.x) ** n + Math.abs(v.y) ** n + Math.abs(v.z) ** n) ** (1 / n));
    pos.setXYZ(i, v.x * a, v.y * b, v.z * c);
    v.set(pow(v.x, n - 1) / a, pow(v.y, n - 1) / b, pow(v.z, n - 1) / c).normalize();
    nor.setXYZ(i, v.x, v.y, v.z);
  }
  return geo;
}

/** Depth of the head's surface at a point on its face. */
const faceZ = (x: number, y: number) =>
  HEAD.c * Math.max(0, 1 - Math.abs(x / HEAD.a) ** HEAD.n - Math.abs(y / HEAD.b) ** HEAD.n) ** (1 / HEAD.n);

/** A rounded panel that follows the face, `lift` above it, its edge turned in. */
function facePanel(w: number, h: number, lift: number) {
  const RINGS = 14;
  const AROUND = 72;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let r = 0; r <= RINGS; r++) {
    const k = Math.sin(((r / RINGS) * Math.PI) / 2);
    for (let i = 0; i < AROUND; i++) {
      const t = (i / AROUND) * Math.PI * 2;
      const c = Math.cos(t);
      const s = Math.sin(t);
      const e = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** -0.2;
      const x = c * e * k * w;
      const y = s * e * k * h;
      pos.push(x, y, faceZ(x, y) + lift - (r === RINGS ? lift + 0.03 : 0));
      uv.push(x / (2 * w) + 0.5, y / (2 * h) + 0.5);
      if (r < RINGS) {
        const a = r * AROUND + i;
        const b = r * AROUND + ((i + 1) % AROUND);
        idx.push(a, a + AROUND, b, b, a + AROUND, b + AROUND);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** The parting line where the crown meets the head. */
function seam(y: number) {
  const k = (1 - Math.abs(y / HEAD.b) ** HEAD.n) ** (1 / HEAD.n);
  const pts = Array.from({ length: 96 }, (_, i) => {
    const t = (i / 96) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const e = (Math.abs(c) ** HEAD.n + Math.abs(s) ** HEAD.n) ** (-1 / HEAD.n);
    return new THREE.Vector3(c * e * k * HEAD.a, y, s * e * k * HEAD.c);
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, 0.016, 5, true);
}

const COLS = 9;
const ROWS = 4;
const CELL = 74;
const SCREEN = { w: 836, h: 460 };

function drawFace(g: CanvasRenderingContext2D, p: RobotPose) {
  g.clearRect(0, 0, SCREEN.w, SCREEN.h);
  g.fillStyle = "#000";
  g.fillRect(0, 0, SCREEN.w, SCREEN.h);
  const x0 = (SCREEN.w - COLS * CELL) / 2;
  const y0 = (SCREEN.h - ROWS * CELL) / 2;
  for (let c = 0; c < COLS; c++)
    for (let r = 0; r < ROWS; r++) {
      const z = 9 - c;
      const y = 5 - r;
      const on = eyeLit(p.expr, y, z, p.dz, p.dy, p.blink) || mouthLit(p.expr, y, z);
      g.shadowBlur = on ? 34 : 0;
      g.shadowColor = "#4a62ff";
      g.fillStyle = on ? "#7d90ff" : "#06070d";
      g.beginPath();
      g.roundRect(x0 + c * CELL + 4, y0 + r * CELL + 4, CELL - 8, CELL - 8, 9);
      g.fill();
    }
}

const Robot = forwardRef<RobotHandle>(function Robot(_, ref) {
  const all = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const tip = useRef<THREE.Mesh>(null);
  const finger = useRef<THREE.Group>(null);
  /** Per limb: upper, lower, joint, end. Arms right, left; legs right, left. */
  const limbs = useRef<(THREE.Object3D | null)[][]>([[], [], [], []]);

  const kit = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = SCREEN.w;
    canvas.height = SCREEN.h;
    const face = new THREE.CanvasTexture(canvas);
    face.colorSpace = THREE.SRGBColorSpace;
    face.anisotropy = 8;
    return {
      ctx: canvas.getContext("2d", { willReadFrequently: true })!,
      face,
      geo: {
        head: squircle(HEAD.a, HEAD.b, HEAD.c, HEAD.n, 30),
        gasket: facePanel(VISOR.w + 0.07, VISOR.h + 0.07, 0.012),
        visor: facePanel(VISOR.w, VISOR.h, 0.045),
        seam: seam(0.98),
        torso: squircle(0.86, 0.56, 0.62, 2.8, 16),
        hips: squircle(0.56, 0.26, 0.44, 2.8, 10),
        ear: new THREE.CylinderGeometry(0.5, 0.54, 0.24, 48).rotateZ(Math.PI / 2),
        earRing: new THREE.TorusGeometry(0.5, 0.035, 10, 56).rotateY(Math.PI / 2),
        earCap: new THREE.SphereGeometry(0.33, 32, 20).scale(0.4, 1, 1),
        stem: new THREE.CylinderGeometry(0.045, 0.06, 0.56, 16),
        collar: new THREE.CylinderGeometry(0.15, 0.2, 0.12, 28),
        bulb: new THREE.SphereGeometry(0.17, 28, 20),
        neck: new THREE.CylinderGeometry(0.4, 0.46, 0.4, 32),
        led: new THREE.SphereGeometry(0.045, 12, 10),
        bone: new THREE.CapsuleGeometry(0.13, 0.42, 6, 18),
        shell: squircle(0.215, 0.33, 0.215, 2.6, 10),
        joint: new THREE.SphereGeometry(0.175, 20, 16),
        hand: squircle(0.25, 0.26, 0.23, 2.5, 10),
        thumb: new THREE.CapsuleGeometry(0.075, 0.12, 5, 12),
        finger: new THREE.CapsuleGeometry(0.1, 0.42, 5, 14),
        boot: squircle(0.34, 0.2, 0.5, 3, 12),
        sole: squircle(0.37, 0.075, 0.53, 4, 12),
      },
      mat: {
        shell: new THREE.MeshPhysicalMaterial({ color: WHITE, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.08 }),
        dark: new THREE.MeshStandardMaterial({ color: "#17181c", roughness: 0.45, metalness: 0.7 }),
        rubber: new THREE.MeshStandardMaterial({ color: "#0b0b0d", roughness: 0.85 }),
        steel: new THREE.MeshStandardMaterial({ color: "#c3c6d2", roughness: 0.22, metalness: 1 }),
        blue: new THREE.MeshPhysicalMaterial({ color: "#1a32ff", roughness: 0.3, metalness: 0.45, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
        glass: new THREE.MeshPhysicalMaterial({
          color: "#020204", roughness: 0.09, clearcoat: 1, clearcoatRoughness: 0.03,
          emissive: "#ffffff", emissiveMap: face, emissiveIntensity: 1.35,
        }),
        glow: new THREE.MeshStandardMaterial({ color: "#3a50ff", emissive: "#4a60ff", emissiveIntensity: 1.5, roughness: 0.3 }),
      },
      drawn: "",
      v: Array.from({ length: 5 }, () => new THREE.Vector3()),
    };
  }, []);

  useEffect(
    () => () => {
      Object.values(kit.geo).forEach((g) => g.dispose());
      Object.values(kit.mat).forEach((m) => m.dispose());
      kit.face.dispose();
    },
    [kit],
  );

  useImperativeHandle(
    ref,
    () => {
      const [a, b, mid, dir, pole] = kit.v;
      const lay = (o: THREE.Object3D | null, from: THREE.Vector3, to: THREE.Vector3) => {
        if (!o) return;
        o.position.addVectors(from, to).multiplyScalar(0.5);
        o.quaternion.setFromUnitVectors(UP, dir.subVectors(to, from).normalize());
      };

      return {
        update(p) {
          if (!all.current || !torso.current || !head.current) return;

          const face = `${p.expr}${p.dz}${p.dy}${p.blink}`;
          if (face !== kit.drawn) {
            kit.drawn = face;
            drawFace(kit.ctx, p);
            kit.face.needsUpdate = true;
          }
          kit.mat.shell.color.lerpColors(GRAPHITE, WHITE, p.tone);

          all.current.rotation.y = YAW + p.spin;
          all.current.position.y = p.lift;
          const drop = p.crouch * 0.3;
          const hips = 0.98 - drop;
          torso.current.position.set(0, hips, 0);
          torso.current.rotation.set(p.crouch * 0.12, p.lookYaw * 0.35, 0);
          head.current.position.set(0, 2.86 - drop * 1.15, 0.05 + p.crouch * 0.1);
          head.current.rotation.set(p.nod, p.lookYaw, (p.waveLeft - p.wave) * 0.045);
          tip.current?.scale.setScalar(p.tipPulse);

          for (const side of [1, -1]) {
            const i = side > 0 ? 0 : 1;

            // Legs: feet planted wide, knees forward and out.
            const [thigh, shin, knee, boot] = limbs.current[2 + i];
            a.set(side * 0.36, hips - 0.12, 0);
            b.set(side * (0.8 - p.tuck * 0.12), 0.3 + p.tuck * 0.34, 0.04);
            dir.subVectors(b, a);
            const d = Math.min(dir.length(), THIGH + SHIN - 0.002);
            dir.normalize();
            const along = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d);
            pole.set(side * 0.55, 0, 1).addScaledVector(dir, -pole.dot(dir)).normalize();
            mid.copy(a).addScaledVector(dir, along).addScaledVector(pole, Math.sqrt(Math.max(0, THIGH * THIGH - along * along)));
            knee?.position.copy(mid);
            if (boot) {
              boot.position.set(b.x, b.y - 0.3, b.z + 0.1);
              boot.rotation.set(p.tuck * 0.3, side * 0.32, 0);
            }
            lay(thigh, a, mid);
            lay(shin, mid, b);

            // Arms: out from the body as they rise, forearms leading.
            const [upper, fore, elbow, hand] = limbs.current[i];
            const r = Math.max(-0.1, Math.min(1.15, (side > 0 ? p.wave : p.waveLeft) / 1.5));
            const aim = side < 0 ? p.point : 0;
            const s = THREE.MathUtils.lerp(0.62 + r * 1.0, 1.42, aim);
            const f = THREE.MathUtils.lerp(0.28 + r * 2.1, 1.84, aim);
            a.set(side * 0.78, hips + 0.56, 0.02);
            // Its arms are short beside that head, so they reach out to point.
            const u = UPPER * (1 + aim * 0.3);
            const w = FORE * (1 + aim * 0.6);
            mid.set(a.x + side * Math.sin(s) * u, a.y - Math.cos(s) * u, 0.1 + aim * 0.25);
            b.set(mid.x + side * Math.sin(f) * w, mid.y - Math.cos(f) * w, 0.34 + aim * 0.3);
            upper?.scale.setY(1 + aim * 0.3);
            fore?.scale.setY(1 + aim * 0.6);
            if (side < 0) finger.current?.scale.set(1, Math.max(0.001, aim), 1);
            elbow?.position.copy(mid);
            lay(upper, a, mid);
            lay(fore, mid, b);
            if (hand) {
              hand.position.copy(b);
              hand.quaternion.setFromUnitVectors(UP, dir.subVectors(mid, b).normalize());
            }
          }
        },
      };
    },
    [kit],
  );

  const { geo, mat } = kit;
  const part = (limb: number, n: number) => (o: THREE.Object3D | null) => {
    limbs.current[limb][n] = o;
  };

  return (
    <group ref={all}>
      <group ref={head}>
        <mesh geometry={geo.head} material={mat.shell} castShadow receiveShadow />
        <mesh geometry={geo.seam} material={mat.rubber} />
        <mesh geometry={geo.gasket} material={mat.rubber} />
        <mesh geometry={geo.visor} material={mat.glass} />
        {[1, -1].map((s) => (
          <group key={s} position={[s * 2.02, 0.02, 0]} scale={[s, 1, 1]}>
            <mesh geometry={geo.ear} material={mat.dark} castShadow />
            <mesh geometry={geo.earRing} material={mat.steel} position={[0.12, 0, 0]} />
            <mesh geometry={geo.earCap} material={mat.blue} position={[0.11, 0, 0]} />
          </group>
        ))}
        <mesh geometry={geo.collar} material={mat.dark} position={[0, 1.37, 0]} />
        <mesh geometry={geo.stem} material={mat.steel} position={[0, 1.66, 0]} castShadow />
        <mesh ref={tip} geometry={geo.bulb} material={mat.glow} position={[0, 2.02, 0]} />
      </group>

      <group ref={torso}>
        <mesh geometry={geo.neck} material={mat.dark} position={[0, 0.84, 0]} />
        <mesh geometry={geo.torso} material={mat.shell} position={[0, 0.42, 0]} castShadow receiveShadow />
        <mesh geometry={geo.hips} material={mat.dark} position={[0, -0.08, 0]} castShadow />
        {[-0.15, 0, 0.15].map((x) => (
          <mesh key={x} geometry={geo.led} material={mat.glow} position={[x, 0.36, 0.61]} />
        ))}
      </group>

      {[0, 1, 2, 3].map((i) => (
        <group key={i}>
          <mesh ref={part(i, 0)} geometry={geo.bone} material={mat.dark} castShadow />
          <mesh ref={part(i, 1)} geometry={geo.shell} material={mat.shell} castShadow receiveShadow />
          <mesh ref={part(i, 2)} geometry={geo.joint} material={mat.dark} />
          <group ref={part(i, 3)}>
            {i < 2 ? (
              <>
                <mesh geometry={geo.hand} material={mat.blue} castShadow />
                {i === 1 && (
                  <group ref={finger} position={[0, -0.18, 0]}>
                    <mesh geometry={geo.finger} material={mat.blue} position={[0, -0.24, 0]} />
                  </group>
                )}
                <mesh geometry={geo.thumb} material={mat.blue} position={[i ? 0.2 : -0.2, 0.02, 0.1]} rotation={[0, 0, i ? -0.6 : 0.6]} />
              </>
            ) : (
              <>
                <mesh geometry={geo.sole} material={mat.steel} position={[0, 0.08, 0]} castShadow />
                <mesh geometry={geo.boot} material={mat.blue} position={[0, 0.26, 0]} castShadow receiveShadow />
              </>
            )}
          </group>
        </group>
      ))}
    </group>
  );
});

export default Robot;
