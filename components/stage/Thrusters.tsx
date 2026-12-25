"use client";

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import { BOARD_W } from "./keys";

/* Two low-profile thrusters set into the left edge of the case. They
   always idle; `power` (scroll speed, kickflips) opens them up. */

const SIDES = [-1.25, 1.25];

export type ThrusterHandle = { update: (power: number, time: number, dt: number) => void };

const JET_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
/* A soft jet: hot at the throat, narrowing and fading along its length,
   with faint shock bands once it is open. x runs away from the nozzle. */
const JET_FRAG = `
uniform float uPower; uniform float uTime; varying vec2 vUv;
void main(){
  float t = vUv.x;
  float y = abs(vUv.y - 0.5) * 2.0;
  float w = mix(0.44, 0.1, pow(t, 0.8));
  float body = exp(-(y * y) / (w * w));
  float core = exp(-(y * y) / (w * w * 0.16));
  float bands = 1.0 + 0.3 * uPower * sin(t * 30.0 - uTime * 5.0) * (1.0 - t);
  float fade = pow(1.0 - t, 1.9);
  vec3 c = mix(vec3(0.02, 0.05, 0.95), vec3(0.16, 0.24, 1.0), body);
  c = mix(c, vec3(0.86, 0.9, 1.0), core * bands * pow(1.0 - t, 2.4) * (0.35 + 0.6 * uPower));
  gl_FragColor = vec4(c, clamp(body * fade * bands * (0.3 + 0.4 * uPower), 0.0, 1.0));
  #include <colorspace_fragment>
}`;

/** Outer skin, lip and throat of one nozzle, turned on a lathe. */
function nozzleGeometry() {
  const p = (r: number, y: number) => new THREE.Vector2(r, y);
  const geo = new THREE.LatheGeometry(
    [p(0.37, 0), p(0.37, 0.1), p(0.345, 0.12), p(0.345, 0.17), p(0.365, 0.19), p(0.355, 0.32), p(0.325, 0.44), p(0.29, 0.52), p(0.262, 0.53), p(0.25, 0.51), p(0.2, 0.3), p(0.17, 0.2)],
    48,
  );
  return geo.rotateZ(Math.PI / 2);
}

const Thrusters = forwardRef<ThrusterHandle>(function Thrusters(_, ref) {
  const jets = useRef<(THREE.Group | null)[]>([]);
  const power = useRef(0.25);

  const kit = useMemo(
    () => ({
      nozzle: nozzleGeometry(),
      // From the throat towards -x.
      plane: new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0).rotateY(Math.PI),
      metal: new THREE.MeshStandardMaterial({ color: "#1b1b1e", roughness: 0.36, metalness: 0.75, side: THREE.DoubleSide }),
      steel: new THREE.MeshStandardMaterial({ color: "#a9abb5", roughness: 0.28, metalness: 0.9 }),
      throat: new THREE.MeshBasicMaterial({ color: "#4a60ff" }),
      jet: new THREE.ShaderMaterial({
        vertexShader: JET_VERT,
        fragmentShader: JET_FRAG,
        uniforms: { uPower: { value: 0.25 }, uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    }),
    [],
  );
  useEffect(() => () => Object.values(kit).forEach((k) => k.dispose()), [kit]);

  useImperativeHandle(
    ref,
    () => ({
      update(want, time, dt) {
        // Opens fast, dies down slowly.
        const was = power.current;
        const p = (power.current = was + (want - was) * (1 - Math.exp(-dt * (want > was ? 14 : 3.5))));
        kit.jet.uniforms.uPower.value = p;
        kit.jet.uniforms.uTime.value = time;
        kit.throat.color.setRGB(0.1 + p * 0.5, 0.16 + p * 0.55, 1);
        jets.current.forEach((j, i) => {
          const flick = 1 + Math.sin(time * 41 + i * 2.1) * 0.025 + Math.sin(time * 23 + i) * 0.02;
          j?.scale.set((0.9 + p * 3.4) * flick, 0.8 + p * 0.22, 0.8 + p * 0.22);
        });
      },
    }),
    [kit],
  );

  return (
    <group position={[-(BOARD_W + 0.9) / 2 - 0.06, -0.04, 0]}>
      {SIDES.map((z, i) => (
        <group key={z} position={[0, 0, z]} scale={0.74}>
          <mesh castShadow receiveShadow geometry={kit.nozzle} material={kit.metal} />
          {/* The one bright line: a machined ring in the groove */}
          <mesh position={[-0.145, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={kit.steel}>
            <torusGeometry args={[0.345, 0.012, 8, 56]} />
          </mesh>
          <mesh position={[-0.2, 0, 0]} rotation={[0, -Math.PI / 2, 0]} material={kit.throat}>
            <circleGeometry args={[0.18, 32]} />
          </mesh>
          <group
            ref={(g) => {
              jets.current[i] = g;
            }}
            position={[-0.34, 0, 0]}
          >
            {/* Three crossed sheets, so it has body from any side */}
            {[0, 1, 2].map((n) => (
              <mesh key={n} geometry={kit.plane} material={kit.jet} rotation={[(n * Math.PI) / 3, 0, 0]} raycast={() => null} />
            ))}
          </group>
        </group>
      ))}
    </group>
  );
});

export default Thrusters;
