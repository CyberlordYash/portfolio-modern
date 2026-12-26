"use client";

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import AgentModel, { type AgentHandle, type Pose as AgentPose } from "../three/AgentModel";
import { BLINK_EVERY, LOOK_YAW, type Expression } from "../three/pixelAgent";
import { easeInOut } from "../three/voxel";
import { BOARD_W, cue, presses } from "./keys";
import type { Pose } from "./timeline";

/* ══════════════════════════════════════════════════════════════════
   THE RIDER — the pixel robot, skating the keyboard.

   It lives in the board's own units but is never glued to it: when the
   board flips, the robot jumps and the board turns over underneath.
   Where the board hangs on a wall (`seat` = 1) it stands on the top end.
══════════════════════════════════════════════════════════════════ */

const RAD = Math.PI / 180;
const SIZE = 0.86;
const FEET = 2.79; // model origin to soles
const DECK = 0.9; // top of the keycaps
const JUMP = 4.4; // clears the board standing on edge
const PITCH = 25; // leans back from the board so the face stays in view
const HELLO_FOR = 1.9;
const SLEEP_AFTER = 40;

const ACTS = { look: 1.8, wink: 0.9, ping: 1.1, stretch: 1.4, hop: 0.9, spin: 1 } as const;
type Act = keyof typeof ACTS;
const ACT_NAMES = Object.keys(ACTS) as Act[];

export type RiderFrame = {
  pose: Pose;
  /** Mouse-made rotation on top of the pose, radians. */
  spinX: number;
  spinY: number;
  vel: number;
  time: number;
  dt: number;
  scroll: number;
  vw: number;
  vh: number;
  reduced: boolean;
};
export type RiderHandle = {
  /** Returns true on the frame it touches down after a jump. */
  update: (f: RiderFrame) => boolean;
  poke: () => void;
  /** Bend the knees before a jump. */
  brace: () => void;
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const arc = (u: number, d: number) => Math.sin(Math.PI * clamp(u / d, 0, 1));

const Rider = forwardRef<RiderHandle>(function Rider(_, ref) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const model = useRef<AgentHandle>(null);

  const st = useRef({
    px: 0,
    py: 0,
    lookX: 0,
    lookY: 0,
    input: 0, // performance.now() of the last sign of life
    air: false,
    squash: 0,
    squashV: 0,
    cue: cue.count,
    presses: presses.count,
    mood: null as Expression | null,
    moodUntil: 0,
    hello: -10,
    away: false,
    poke: -10,
    pokes: 0,
    poked: false,
    act: null as Act | null,
    actAt: 0,
    nextAct: 6,
  });

  useEffect(() => {
    const s = st.current;
    const alive = () => (s.input = performance.now());
    const move = (e: PointerEvent) => {
      s.px = e.clientX / window.innerWidth;
      s.py = e.clientY / window.innerHeight;
      alive();
    };
    s.px = s.py = 0.5;
    alive();
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("keydown", alive);
    window.addEventListener("scroll", alive, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("keydown", alive);
      window.removeEventListener("scroll", alive);
    };
  }, []);

  // Its shadow on the keys is what plants it there.
  useEffect(() => {
    body.current?.traverse((o) => {
      if (o instanceof THREE.Mesh && !o.userData.rider) o.castShadow = true;
    });
  }, []);

  const t = useMemo(
    () => ({
      e: new THREE.Euler(0, 0, 0, "ZYX"),
      deck: new THREE.Vector3(),
      end: new THREE.Vector3(),
      agent: {
        tone: 1, expr: "neutral", dz: 0, dy: 0, blink: false, lookYaw: 0, lift: 0,
        wave: 0, waveLeft: 0, think: 0, tipPulse: 1, opacity: 1, now: 0, spin: 0,
      } as AgentPose,
    }),
    [],
  );

  useImperativeHandle(
    ref,
    () => ({
      poke: () => {
        st.current.poked = true;
      },
      brace: () => {
        st.current.squashV -= 3;
      },
      update({ pose: p, spinX, spinY, vel, time, dt, scroll, vw, vh, reduced }) {
        const g = root.current;
        const b = body.current;
        if (!g || !b) return false;
        const s = st.current;
        const a = t.agent;

        /* ── Where it stands ── */
        const jump = Math.abs(Math.sin(((p.rx - p.base) * RAD + spinX) / 2)) * (1 - p.seat);
        const rz = p.rz * RAD - vel * 0.1 * p.cruise;
        t.e.set(p.base * RAD, p.ry * RAD + spinY, rz);
        t.deck.set(0, DECK, 0.35).applyEuler(t.e);
        // The upper end of a board hung on its side, whichever end that is.
        t.end.set((Math.sin(rz) * (BOARD_W + 0.9)) / 2, 0, 0).applyAxisAngle(Z, rz);
        t.end.z += 0.2;
        g.position.lerpVectors(t.deck, t.end, p.seat);
        g.position.y += jump * JUMP;
        t.e.set(
          THREE.MathUtils.lerp(Math.min(p.base, PITCH), 20, p.seat) * RAD,
          p.ry * RAD * 0.3 + spinY,
          p.lean * RAD - vel * 0.17 * p.cruise,
        );
        g.setRotationFromEuler(t.e);

        /* ── Touchdown: knees bend, keys splash ── */
        let landed = false;
        if (jump > 0.4) s.air = true;
        else if (s.air && jump < 0.09) {
          s.air = false;
          landed = true;
          s.squashV -= 3.4;
          s.mood = "happy";
          s.moodUntil = time + 1.1;
        }

        /* ── Cues from the page ── */
        if (cue.count !== s.cue) {
          s.cue = cue.count;
          if (cue.name === "hello") s.hello = time;
          else {
            s.mood = cue.name;
            s.moodUntil = time + (cue.name === "love" ? 4 : 1.5);
            if (cue.name !== "surprised") s.poke = time;
          }
          s.act = null;
        }
        if (presses.count !== s.presses) {
          s.presses = presses.count;
          s.squashV -= 0.55; // feels every key go down
          s.nextAct = Math.max(s.nextAct, time + 2.5);
          s.act = null;
        }
        if (s.poked) {
          s.poked = false;
          s.poke = time;
          s.mood = (["love", "wink", "surprised", "happy"] as const)[s.pokes++ % 4];
          s.moodUntil = time + 1.4;
          s.act = null;
        }
        if (scroll > vh * 0.8) s.away = true;
        else if (s.away && scroll < vh * 0.03) {
          s.away = false;
          s.hello = time;
        }

        s.squashV += (-s.squash * 210 - s.squashV * 15) * dt;
        s.squash = clamp(s.squash + s.squashV * dt, -0.2, 0.12);
        const q = reduced ? 0 : s.squash;
        b.scale.set(SIZE * (1 - q * 0.5), SIZE * (1 + q), SIZE * (1 - q * 0.5));

        /* ── Face ── */
        const rx = p.x + 0.5;
        const ry = 0.5 - p.y - 0.1;
        const f = 1 - Math.exp(-dt * 5);
        s.lookX += ((reduced ? 0 : clamp((s.px - rx) * 2.4, -1, 1)) - s.lookX) * f;
        s.lookY += ((reduced ? 0 : clamp((s.py - ry) * 2.4, -1, 1)) - s.lookY) * f;
        a.now = time;
        a.tone = p.tone;
        a.dz = Math.round(-s.lookX * 1.2) || 0;
        a.dy = Math.round(-s.lookY * 1.2) || 0;
        a.lookYaw = s.lookX * LOOK_YAW;
        a.expr = "neutral";
        a.lift = 0;
        a.spin = 0;
        a.tipPulse = 1;
        a.think = 0;

        // Arms out for balance, higher in the air.
        const speed = Math.min(1, Math.abs(vel)) * p.cruise;
        const balance = Math.max(jump * 1.5, speed * 0.7);
        a.wave = balance + Math.sin(time * 7) * 0.18 * speed;
        a.waveLeft = balance - Math.sin(time * 7) * 0.18 * speed;

        if (!reduced) {
          const hi = time - s.hello;
          if (hi >= 0 && hi < HELLO_FOR) {
            a.expr = "happy";
            a.waveLeft += (0.7 + Math.sin(hi * 11) * 0.8) * arc(hi, HELLO_FOR);
            a.lift += arc(hi, 0.42) * 0.55;
            s.nextAct = time + 4;
          }
          const pk = time - s.poke;
          if (pk >= 0 && pk < 0.7) {
            a.lift += arc(pk, 0.5) * 0.9;
            a.wave += arc(pk, 0.7);
            a.waveLeft += arc(pk, 0.7);
            if (s.pokes % 3 === 0) a.spin += Math.PI * 2 * easeInOut(clamp(pk / 0.65, 0, 1));
          }

          /* Standing still: small things to do. */
          const still = jump < 0.02 && speed < 0.06 && time > s.moodUntil && hi > HELLO_FOR;
          if (!still) {
            s.act = null;
            s.nextAct = Math.max(s.nextAct, time + 2);
          } else if (!s.act && time > s.nextAct) {
            s.act = ACT_NAMES[Math.floor(Math.random() * ACT_NAMES.length)];
            s.actAt = time;
          }
          if (s.act) {
            const d = ACTS[s.act];
            const u = time - s.actAt;
            const e = arc(u, d);
            if (u >= d) {
              s.act = null;
              s.nextAct = time + 3 + Math.random() * 3;
            } else if (s.act === "look") {
              a.dz = u < d / 2 ? -1 : 1;
              a.dy = 0;
              a.lookYaw += (u < d / 2 ? 1 : -1) * 0.3 * e;
            } else if (s.act === "wink") a.expr = "wink";
            else if (s.act === "ping") {
              if (u < 0.5) a.expr = "surprised";
              a.tipPulse = 1 + 0.7 * Math.max(0, Math.sin(u * 14)) * (1 - u / d);
            } else if (s.act === "stretch") {
              a.wave += 1.2 * e;
              a.waveLeft += 1.2 * e;
            } else if (s.act === "hop") {
              a.expr = "happy";
              a.lift += Math.abs(Math.sin((u / d) * Math.PI * 2)) * 0.45 * e;
            } else {
              a.spin += Math.PI * 2 * easeInOut(u / d);
              a.lift += e * 0.15;
            }
          }

          if (s.mood && time < s.moodUntil) a.expr = s.mood;
          if (jump > 0.3) a.expr = "surprised";
          if ((performance.now() - s.input) / 1000 > SLEEP_AFTER && a.expr === "neutral") a.expr = "sleepy";
          a.blink = a.expr === "neutral" && time % BLINK_EVERY < 0.14;
        }
        model.current?.update(a);
        return landed;
      },
    }),
    [t],
  );

  return (
    <group ref={root}>
      <group ref={body}>
        {/* The model is drawn for a camera on (1,1,1): turn that to face ours. */}
        <group position={[0, FEET, 0]} rotation={[0, -Math.PI / 4, 0]}>
          <AgentModel ref={model} />
        </group>
        <mesh position={[0, 2.3, 0]} userData={{ rider: true }}>
          <boxGeometry args={[4.6, 4.6, 3.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      </group>
    </group>
  );
});

const Z = new THREE.Vector3(0, 0, 1);

export default Rider;
