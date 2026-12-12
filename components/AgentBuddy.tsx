"use client";

import React, { useEffect, useMemo, useRef, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { track, usePrefersReducedMotion } from "@/components/three/voxel";
import AgentModel, { type AgentHandle, type Pose } from "@/components/three/AgentModel";
import {
  BLINK_EVERY,
  CHAR_H,
  DOCK_RIGHT,
  DOCK_Y,
  HANDOFF,
  LOOK_YAW,
  SCREEN_RIGHT,
  SCREEN_UP,
  STRIP_W,
  VIEW_AXIS,
  agentBus,
  buddyPx,
  type Expression,
} from "@/components/three/pixelAgent";

/* ══════════════════════════════════════════════════════════════════
   AGENT BUDDY — the pixel agent, living in the bottom-right corner

   Takes over from the hero at the end of its track (see HANDOFF): the
   hero flies its character here at this size, then fades as this one
   fades in, so it reads as one character that has stepped aside.

   From then on it reacts to the page:
     · each section gives it a mood (SECTION_MOOD)
     · scrolling fast startles it; leaving it alone sends it to sleep
     · it drifts a little, leans into the scroll, lags behind a flick
       and catches up, and hops when its mood changes
     · its eyes follow the cursor
     · it re-skins itself for the light or dark block behind it, with
       the same bottom-up sweep the hero uses
     · it introduces each section once as the reader arrives at it
       (SECTION_LINE), typed into the same bubble as the hello
══════════════════════════════════════════════════════════════════ */

const SECTION_MOOD: [string, Expression][] = [
  ["work", "neutral"],
  ["ai-roles", "focused"],
  ["projects", "surprised"],
  ["stack", "thinking"],
  ["about", "happy"],
  ["credentials", "wink"],
  ["approach", "focused"],
  ["contact", "love"],
];
/* What it says on arriving at each section — once per arrival, after
   the reader has settled there for a beat (so a fast scroll past
   doesn't spray bubbles). Spoken as the site's owner. */
const SECTION_LINE: Record<string, string> = {
  work: "My experience",
  "ai-roles": "My AI work",
  projects: "Things I've built",
  stack: "What I know",
  about: "A bit about me",
  credentials: "My certifications",
  approach: "How I work",
  contact: "Let's talk",
};
const LINE_SETTLE = 0.35; // s in a section before it speaks
const LINE_HOLD = 1.8; // s the full line stays up after typing
const STARTLE_SPEED = 38; // px per frame
/* On reaching Experience — the moment it lands in the corner from the
   hero — it says hello: a short bubble beside it, a smile and a wave,
   then introduces the section. Re-arms only when it goes back into the
   hero. */
const HELLO = "Hello";
const HELLO_FOR = 2.6; // seconds
const TYPE_RATE = 12; // characters per second
const SLEEP_AFTER = 9; // seconds without input

type Page = {
  sections: { id: string; el: HTMLElement; mood: Expression }[];
  blocks: HTMLElement[];
  home: HTMLElement | null;
};

function Rig() {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera;
    cam.position.copy(VIEW_AXIS).multiplyScalar(80);
    cam.lookAt(0, 0, 0);
    cam.zoom = buddyPx(document.documentElement.clientWidth) / CHAR_H;
    cam.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

function Buddy({
  bubble,
  bubbleText,
}: {
  bubble: RefObject<HTMLDivElement>;
  bubbleText: RefObject<HTMLSpanElement>;
}) {
  const group = useRef<THREE.Group>(null);
  const model = useRef<AgentHandle>(null);
  const reduced = usePrefersReducedMotion();
  const { camera, size } = useThree();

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
    helloAt: -1,
    shown: -1,
    shownText: "",
    seen: "", // section under the reader now
    seenAt: 0,
    announced: "", // last section it introduced
    line: "",
    lineAt: -10,
    bubbleDark: false,
  });
  const pose = useMemo<Pose>(
    () => ({
      tone: 1,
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
      opacity: 0,
      now: 0,
    }),
    [],
  );

  useEffect(() => {
    page.current = {
      sections: SECTION_MOOD.flatMap(([id, mood]) => {
        const el = document.getElementById(id);
        return el ? [{ id, el, mood }] : [];
      }),
      blocks: Array.from(document.querySelectorAll<HTMLElement>("[data-tone-block]")),
      home: document.getElementById("home"),
    };
    s.current.lastY = window.scrollY;
    s.current.lastInput = performance.now() / 1000;
    const move = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
      s.current.lastInput = performance.now() / 1000;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);

  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    const st = s.current;
    const now = state.clock.elapsedTime;
    const wall = performance.now() / 1000;

    pose.opacity = track(agentBus.hero, HANDOFF, [0, 1]);
    g.visible = pose.opacity > 0.001;

    /* ── Scroll ── */
    const sy = window.scrollY;
    const raw = sy - st.lastY;
    st.lastY = sy;
    st.vel += (raw - st.vel) * Math.min(1, delta * 10);
    if (Math.abs(raw) > 0.5) st.lastInput = wall;
    if (!g.visible) {
      st.helloAt = -1;
      st.announced = "";
      st.line = "";
      if (bubble.current) bubble.current.style.opacity = "0";
      return;
    }

    const vh = window.innerHeight;
    const anchorY = window.innerHeight * DOCK_Y; // matches the hero's dock

    /* ── Where are we ── mood from the section at mid-screen, tone from
       the block behind the character. Over the hero it's always dark. */
    let mood: Expression = "neutral";
    let section = "";
    for (const sec of page.current.sections) {
      const r = sec.el.getBoundingClientRect();
      if (r.top <= vh * 0.45 && r.bottom > vh * 0.45) {
        mood = sec.mood;
        section = sec.id;
      }
    }
    // Hello happens once per arrival, and only if it arrives at
    // Experience (the hand-off from the hero). Arriving anywhere else —
    // a deep link, a reload mid-page — it stays quiet.
    if (st.helloAt < 0 && pose.opacity > 0.98)
      st.helloAt = section === "work" || section === "" ? now : now - HELLO_FOR - 1;
    const helloFor = st.helloAt < 0 ? Infinity : now - st.helloAt;
    const hello = helloFor < HELLO_FOR;

    /* Section line: once the reader has settled in a new section (and
       isn't flicking past), say its line. Queued behind the hello. */
    if (section !== st.seen) {
      st.seen = section;
      st.seenAt = now;
    }
    if (
      !hello &&
      section &&
      section !== st.announced &&
      SECTION_LINE[section] &&
      now - st.seenAt > LINE_SETTLE &&
      Math.abs(st.vel) < STARTLE_SPEED * 0.5
    ) {
      st.announced = section;
      st.line = SECTION_LINE[section];
      st.lineAt = now;
    }
    const lineFor = now - st.lineAt;
    const lineDur = st.line.length / TYPE_RATE + 0.2 + LINE_HOLD;
    const speaking = !hello && !!st.line && lineFor < lineDur;
    let toneTarget = 1;
    for (const b of page.current.blocks) {
      const r = b.getBoundingClientRect();
      if (r.top <= anchorY && r.bottom > anchorY) toneTarget = b.dataset.tone === "light" ? 0 : 1;
    }
    // Linear, so the rebuild runs at an even pace (~0.9s) whichever way it goes.
    st.tone += THREE.MathUtils.clamp(toneTarget - st.tone, -delta * 1.1, delta * 1.1);

    if (Math.abs(st.vel) > STARTLE_SPEED) st.startledAt = wall;
    let expr = mood;
    if (wall - st.startledAt < 0.6) expr = "surprised";
    else if (wall - st.lastInput > SLEEP_AFTER) expr = "sleepy";
    if (hello) expr = "happy";
    if (expr !== st.expr) {
      st.expr = expr;
      st.exprAt = now;
    }
    const since = now - st.exprAt;

    /* ── Gaze ── it sits at the right edge, so most of the page is to its left. */
    const f = Math.min(1, delta * 4);
    st.look.x += ((reduced ? 0 : pointer.current.x) - st.look.x) * f;
    st.look.y += ((reduced ? 0 : pointer.current.y) - st.look.y) * f;
    const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));
    const thinking = expr === "thinking";
    pose.expr = expr;
    pose.tone = st.tone;
    pose.now = now;
    pose.dz = thinking ? 1 : clamp1(Math.round(-(st.look.x - 0.8) * 1.1));
    pose.dy = thinking ? 1 : clamp1(Math.round(-(st.look.y - (DOCK_Y * 2 - 1)) * 1.1));
    pose.blink = !reduced && (expr === "neutral" || thinking) && now % BLINK_EVERY < 0.14;
    pose.lookYaw = reduced ? 0 : (st.look.x - 0.8) * 0.5 * LOOK_YAW;

    /* ── Motion ── */
    const sleepy = expr === "sleepy";
    const bob = reduced ? 0 : Math.sin(now * (sleepy ? 0.8 : 1.6)) * (sleepy ? 0.04 : 0.07);
    const hop = reduced ? 0 : Math.max(0, Math.sin(Math.min(1, since / 0.45) * Math.PI)) * 0.55;
    // A small hop as it starts each line.
    const cue = speaking && !reduced ? Math.max(0, Math.sin(Math.min(1, lineFor / 0.4) * Math.PI)) * 0.35 : 0;
    pose.lift = bob + hop + cue;
    pose.wave = 0;
    pose.waveLeft =
      expr === "love" && !reduced ? Math.sin(now * 9) * 0.9 * (Math.sin(now * 1.2) > 0 ? 1 : 0) : 0;
    if (hello && !reduced)
      pose.waveLeft = Math.sin(helloFor * 9) * 0.9 * Math.sin((helloFor / HELLO_FOR) * Math.PI);
    pose.think = thinking ? Math.min(3, since * 1.6) : 0;
    pose.tipPulse = thinking && !reduced ? 1 + Math.sin(now * 6) * 0.08 : 1;
    if (speaking && !reduced && lineFor < st.line.length / TYPE_RATE + 0.2)
      pose.tipPulse = 1 + Math.abs(Math.sin(now * 14)) * 0.15; // antenna flickers while it "talks"
    model.current?.update(pose);

    /* ── Place it in the corner ──
       Drifts a little with scroll, lags behind a flick and springs back,
       and leans into the direction of travel. The drift is zero at the
       hand-off so it starts where the hero left it. */
    const home = page.current.home;
    const heroEnd = home ? home.offsetTop + home.offsetHeight - vh : 0;
    const drift = reduced ? 0 : Math.sin(((sy - heroEnd) / vh) * 1.1) * vh * 0.025;
    st.lag += ((reduced ? 0 : THREE.MathUtils.clamp(-st.vel * 0.9, -30, 30)) - st.lag) * Math.min(1, delta * 4);
    st.lean += ((reduced ? 0 : THREE.MathUtils.clamp(st.vel * 0.005, -0.22, 0.22)) - st.lean) * Math.min(1, delta * 5);

    const zoom = (camera as THREE.OrthographicCamera).zoom || 1;
    const dx = STRIP_W / 2 - DOCK_RIGHT;
    const dyPx = size.height / 2 - (anchorY + drift + st.lag);
    g.position
      .set(0, 0, 0)
      .addScaledVector(SCREEN_RIGHT, dx / zoom)
      .addScaledVector(SCREEN_UP, dyPx / zoom);
    g.quaternion.setFromAxisAngle(VIEW_AXIS, st.lean);

    /* ── Hello bubble ── to the agent's left (the page side), tail
       pointing at it, inked for the block behind it. */
    const el = bubble.current;
    const txt = bubbleText.current;
    if (el && txt) {
      const msg = hello ? HELLO : speaking ? st.line : "";
      const t = hello ? helloFor : lineFor;
      const dur = hello ? HELLO_FOR : lineDur;
      const o = msg ? Math.min(1, t / 0.25) * Math.min(1, (dur - t) / 0.4) * pose.opacity : 0;
      el.style.opacity = String(o);
      if (o > 0) {
        const n = reduced ? msg.length : Math.min(msg.length, Math.floor((t - 0.15) * TYPE_RATE));
        if (n !== st.shown || msg !== st.shownText) {
          txt.textContent = msg.slice(0, Math.max(0, n));
          st.shown = n;
          st.shownText = msg;
        }
        const dark = st.tone > 0.5;
        if (dark !== st.bubbleDark) {
          st.bubbleDark = dark;
          el.style.setProperty("--b-ink", dark ? "241 241 242" : "11 11 12");
          el.style.setProperty("--b-paper", dark ? "12 12 13" : "242 242 243");
          el.style.setProperty("--b-accent", dark ? "104 124 255" : "26 50 255");
        }
        const px = buddyPx(document.documentElement.clientWidth);
        const right = DOCK_RIGHT + px * 0.62; // from the strip's right edge
        const top = anchorY + drift + st.lag - px * 0.18;
        el.style.transform = `translate(${STRIP_W - right}px, ${top}px) translate(-100%, -50%) translateX(${(1 - o) * 6}px)`;
      }
    }
  });

  return (
    <group ref={group} visible={false}>
      <AgentModel ref={model} />
    </group>
  );
}

export default function AgentBuddy() {
  const bubble = useRef<HTMLDivElement>(null);
  const bubbleText = useRef<HTMLSpanElement>(null);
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
        <Buddy bubble={bubble} bubbleText={bubbleText} />
      </Canvas>
      <div
        ref={bubble}
        className="absolute left-0 top-0 whitespace-nowrap"
        style={
          {
            opacity: 0,
            willChange: "transform, opacity",
            "--b-ink": "241 241 242",
            "--b-paper": "12 12 13",
            "--b-accent": "104 124 255",
          } as React.CSSProperties
        }
      >
        <div
          className="micro relative rounded-[4px] border px-3 py-2"
          style={{
            fontSize: "0.75rem",
            letterSpacing: "0.14em",
            color: "rgb(var(--b-ink))",
            background: "rgb(var(--b-paper))",
            borderColor: "rgb(var(--b-ink) / 0.85)",
          }}
        >
          <span ref={bubbleText} />
          <span
            className="ml-1 inline-block h-[0.95em] w-[0.5em] animate-pulse align-[-0.12em]"
            style={{ background: "rgb(var(--b-accent))" }}
          />
          <span
            className="absolute -right-[5px] top-1/2 h-[9px] w-[9px] -translate-y-1/2 rotate-45 border-r border-t"
            style={{ background: "rgb(var(--b-paper))", borderColor: "rgb(var(--b-ink) / 0.85)" }}
          />
        </div>
      </div>
    </div>
  );
}
