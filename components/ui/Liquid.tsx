"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/utils/cn";

/* ═══════════════════════════════════════════════════════════════
   LIQUID — the surface of every solid button: a bead of royal blue
   metal, flowing slowly, that leans toward the pointer.

   One small WebGL canvas, shared by the whole page, draws each button
   in turn and is copied onto it. It only runs while a button is on
   screen. Without WebGL the CSS gradient underneath stands in.
   ═══════════════════════════════════════════════════════════════ */

const PAD = 14; // room around the button for its glow, in px
const FPS = 40;

const VERT = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `
precision highp float;
uniform vec2 size;    // button, px
uniform vec2 pointer; // px from its centre
uniform float near;   // 0..1, how close the pointer is
uniform float radius;
uniform float ratio;  // device pixels per px
uniform float time;
uniform float seed;

float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

// Ribbons sliding over one another: each climbs slowly out of the dark and
// drops away sharply at its crest, the way mercury holds a reflection.
float ribbon(float h) {
  float s = fract(h);
  return s * (1.0 - smoothstep(0.86, 1.0, s));
}

vec3 metal(float v) {
  vec3 night = vec3(0.006, 0.014, 0.13);
  vec3 royal = vec3(0.070, 0.135, 0.84);
  vec3 bright = vec3(0.26, 0.36, 1.0);
  vec3 c = mix(night, royal, smoothstep(0.02, 0.58, v));
  return mix(c, bright, smoothstep(0.58, 0.86, v));
}

void main() {
  vec2 p = gl_FragCoord.xy / ratio - size * 0.5 - ${PAD.toFixed(1)};
  vec2 b = size * 0.5;
  float d = box(p, b, radius);
  vec2 e = vec2(0.75, 0.0);
  vec2 n = vec2(box(p + e.xy, b, radius) - box(p - e.xy, b, radius), box(p + e.yx, b, radius) - box(p - e.yx, b, radius));

  float inside = -d;

  // Pushed aside by the pointer, as if it pressed on the surface.
  vec2 to = p - pointer;
  float pull = near * exp(-dot(to, to) / 900.0);
  vec2 q = p / 34.0 - to / 34.0 * pull * 0.55;
  float t = time * 0.55 + seed;
  float up = dot(normalize(n + 1e-4), normalize(vec2(-0.45, 0.9)));

  // One sheet of metal, edge to edge; it rounds over at the lip, which
  // bends the ribbons and catches the light.
  float lip = 1.0 - smoothstep(0.0, 6.0, inside);
  float swell = sin(q.y * 1.7 + t) * 0.24 + sin(q.x * 1.45 - t * 0.7) * 0.20 + sin((q.x + q.y) * 0.8 + t * 0.45) * 0.16;
  float h = q.x * 0.40 - q.y * 0.36 + swell - t * 0.22 - dot(n, vec2(0.6, 0.8)) * lip * lip * 0.34;

  // Red and blue bend a little differently, as they do through a droplet.
  vec3 col = vec3(metal(ribbon(h - 0.012)).r, metal(ribbon(h)).g, metal(ribbon(h + 0.02)).b);
  float crest = smoothstep(0.66, 0.86, ribbon(h));
  // Crests catch a little pale blue on the lip; the rest stays royal.
  col = mix(col, vec3(0.50, 0.60, 1.0), crest * lip * lip * 0.55);
  col += vec3(0.10, 0.14, 0.45) * pull;
  col += vec3(0.24, 0.32, 0.95) * smoothstep(1.3, 0.0, abs(inside - 0.8)) * (0.14 + 0.32 * max(0.0, up));

  float a = smoothstep(0.5, -0.5, d);
  float halo = exp(-max(d, 0.0) / 4.6) * (0.20 + 0.22 * near) * (0.85 + 0.5 * swell) * smoothstep(${PAD.toFixed(1)}, ${(PAD - 8).toFixed(1)}, d);
  vec3 glow = vec3(0.12, 0.20, 1.0);
  gl_FragColor = vec4(col * a + glow * halo * (1.0 - a), max(a, halo * (1.0 - a)));
}`;

type Bead = { box: HTMLElement; canvas: HTMLCanvasElement; w: number; h: number; r: number; on: boolean; near: number; seed: number };

/** The page's single painter; `null` where WebGL isn't available. */
let painter: ReturnType<typeof makePainter> | undefined;

function makePainter() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;

  const program = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, "p");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(
    ["size", "pointer", "near", "radius", "ratio", "time", "seed"].map((n) => [n, gl.getUniformLocation(program, n)]),
  );

  const beads = new Set<Bead>();
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mouse = { x: -1e4, y: -1e4 };
  let raf = 0;
  let last = 0;

  const measure = (b: Bead) => {
    b.w = b.box.offsetWidth;
    b.h = b.box.offsetHeight;
    b.r = Math.min(parseFloat(getComputedStyle(b.box).borderTopLeftRadius) || 0, b.h / 2);
  };

  const paint = (b: Bead, time: number) => {
    const ctx = b.canvas.getContext("2d");
    if (!ctx || !b.w || gl.isContextLost()) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.ceil((b.w + PAD * 2) * ratio);
    const H = Math.ceil((b.h + PAD * 2) * ratio);
    if (b.canvas.width !== W || b.canvas.height !== H) {
      b.canvas.width = W;
      b.canvas.height = H;
    }
    // Only ever grows, so buttons of different sizes don't fight over it.
    if (canvas.width < W || canvas.height < H) {
      canvas.width = Math.max(canvas.width, W);
      canvas.height = Math.max(canvas.height, H);
    }
    const at = b.box.getBoundingClientRect();
    const x = mouse.x - at.left - at.width / 2;
    const y = at.top + at.height / 2 - mouse.y;
    const far = Math.hypot(Math.max(0, Math.abs(x) - at.width / 2), Math.max(0, Math.abs(y) - at.height / 2));
    b.near += (Math.max(0, 1 - far / 70) - b.near) * 0.14;

    gl.viewport(0, 0, W, H);
    gl.uniform2f(u.size, b.w, b.h);
    gl.uniform2f(u.pointer, x, y);
    gl.uniform1f(u.near, b.near);
    gl.uniform1f(u.radius, b.r);
    gl.uniform1f(u.ratio, ratio);
    gl.uniform1f(u.time, time);
    gl.uniform1f(u.seed, b.seed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(canvas, 0, canvas.height - H, W, H, 0, 0, W, H);
    b.box.dataset.live = "";
  };

  const tick = (now: number) => {
    raf = 0;
    const live = Array.from(beads).filter((b) => b.on);
    if (!live.length) return;
    if (now - last >= 1000 / FPS - 2) {
      last = now;
      live.forEach((b) => paint(b, still.matches ? 0 : now / 1000));
    }
    if (!still.matches) raf = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  const find = (el: Element) => Array.from(beads).find((b) => b.box === el);
  const seen = new IntersectionObserver((es) => {
    es.forEach((e) => {
      const b = find(e.target);
      if (b) b.on = e.isIntersecting;
    });
    wake();
  });
  const sized = new ResizeObserver((es) => {
    es.forEach((e) => {
      const b = find(e.target);
      if (b) measure(b);
    });
    wake();
  });
  window.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse") return;
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    },
    { passive: true },
  );

  return {
    add(box: HTMLElement, canvas: HTMLCanvasElement) {
      const b: Bead = { box, canvas, w: 0, h: 0, r: 0, on: false, near: 0, seed: beads.size * 7.3 };
      beads.add(b);
      measure(b);
      seen.observe(box);
      sized.observe(box);
      return () => {
        beads.delete(b);
        seen.unobserve(box);
        sized.unobserve(box);
      };
    },
  };
}

/** Wraps a button's or link's label; the element around it stays the control. */
export default function Liquid({ children, className }: { children: React.ReactNode; className?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!box.current || !canvas.current) return;
    painter = painter === undefined ? makePainter() : painter;
    return painter?.add(box.current, canvas.current);
  }, []);
  return (
    <span ref={box} className={cn("liquid", className)}>
      <canvas ref={canvas} aria-hidden />
      <span>{children}</span>
    </span>
  );
}
