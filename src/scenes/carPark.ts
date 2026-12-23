import { AdditiveBlending, Color, ConeGeometry, CylinderGeometry, DoubleSide, MeshStandardMaterial, ShaderMaterial, Vector3 } from 'three';
import type { GlowLight } from '../engine/glowfield.ts';
import type { Lamp } from '../engine/lamps.ts';
import { glowlit } from '../engine/shared.ts';
import { Kit } from './kit.ts';
import { Minivan } from './minivan.ts';

const AMBER = new Color(1, 0.66, 0.34);
/** How high the lamps hang (m). */
const HIGH = 5.4;
const PAINT = [0x5c1d22, 0x7c8188, 0x24365c, 0x1d2024, 0x8d8f86, 0x23473f, 0x39324f];

/**
 * Where the night ends: a row of parked cars under two or three lamps on posts, one of them yours, beside an
 * empty space you can walk through. The lamps are hooded and shine down, so they can only be lamps (bare
 * lights, that far off and that high, look like moons).
 */
export class CarPark {
  readonly kit: Kit;
  readonly lamps: Lamp[] = [];
  readonly glow: GlowLight[] = [];
  /** The car that's yours. */
  readonly van: Minivan;
  /** The middle of it, on the ground. */
  readonly middle: Vector3;
  readonly solids: { x: number; z: number; r: number }[] = [];

  /** `yaw`: which way the cars' backs face. */
  constructor(position: Vector3, yaw: number) {
    const k = (this.kit = new Kit(position, yaw, 0.42));
    const body = k.keep(glowlit(new MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.15 }), { key: 'car', glow: 0.9 }));
    const glass = k.keep(glowlit(new MeshStandardMaterial({ color: 0x0b1018, roughness: 0.12, metalness: 0.2 }), { key: 'car-glass', glow: 0.9 }));
    const front = k.keep(new MeshStandardMaterial({ color: 0x8f97a6, roughness: 0.18, metalness: 0.4, emissive: 0x0c0e14 }));
    const lens = k.keep(new MeshStandardMaterial({ color: 0x3a0806, roughness: 0.3, emissive: 0x240302 }));
    const shade = k.keep(new MeshStandardMaterial({ color: 0x2b2d33, roughness: 0.7, side: DoubleSide }));
    const bulb = k.keep(new MeshStandardMaterial({ color: 0x000000, emissive: 0xffb469, emissiveIntensity: 2.4 }));

    // The cars, backs toward you, not quite in line.
    const row = [-12.4, -9.3, -6.2, 0, 3.2, 6.3, 12.2];
    const YOURS = 3;
    const back = (i: number) => -2.3 + 0.35 * Math.sin(i * 2.7);
    row.forEach((x, i) => {
      if (i === YOURS) return;
      const z = back(i);
      const ry = 0.05 * Math.sin(i * 4.1);
      const tall = i % 3 === 1;
      const at = (dx: number, y: number, dz: number, more = {}) => ({ x: x + dx * Math.cos(ry) + dz * Math.sin(ry), y, z: z - dx * Math.sin(ry) + dz * Math.cos(ry), ry, ...more });
      const color = PAINT[(i * 3) % PAINT.length] as number;
      k.round(1.78, 0.62, 4.3, 0.2, color, at(0, 0.66, 0), body);
      k.round(1.6, tall ? 0.82 : 0.6, tall ? 3 : 2.1, 0.26, color, at(0, tall ? 1.24 : 1.12, tall ? -0.35 : -0.15), body);
      k.round(1.36, tall ? 0.44 : 0.36, 0.06, 0.03, 0xffffff, at(0, tall ? 1.36 : 1.2, tall ? 1.14 : 0.9), glass);
      k.round(1.36, tall ? 0.44 : 0.36, 0.06, 0.03, 0xffffff, at(0, tall ? 1.36 : 1.2, tall ? -1.84 : -1.2), glass);
      for (const e of [-1, 1]) {
        k.round(0.05, tall ? 0.42 : 0.32, tall ? 2.3 : 1.5, 0.02, 0xffffff, at(e * 0.79, tall ? 1.36 : 1.2, tall ? -0.35 : -0.15), glass);
        k.round(0.3, 0.17, 0.06, 0.03, 0xffffff, at(e * 0.68, 0.79, 2.14), lens);
        k.round(0.34, 0.15, 0.06, 0.03, 0xffffff, at(e * 0.66, 0.75, -2.14), front);
        for (const w of [-1.32, 1.3]) k.part(new CylinderGeometry(0.33, 0.33, 0.22, 18), 0x0c0c0e, at(e * 0.8, 0.33, w, { rz: Math.PI / 2 }), body);
      }
      k.box(0.44, 0.1, 0.02, 0xb9b4a4, at(0, 0.62, 2.16), body);
      k.box(0.7, 0.13, 0.02, 0x0b0c0f, at(0, 0.6, -2.16), body);
      for (const dz of [-1.35, 0, 1.35]) {
        const p = k.at(x + dz * Math.sin(ry), 0, z + dz * Math.cos(ry));
        this.solids.push({ x: p.x, z: p.z, r: 1.05 });
      }
    });
    const z = back(YOURS);
    this.van = new Minivan(k, 0, z);
    for (const dz of [-1.5, -0.5, 0.5, 1.5]) {
      const p = k.at(0, 0, z + dz);
      this.solids.push({ x: p.x, z: p.z, r: 1.6 });
    }
    this.middle = k.at(0, 0, z);

    // The lamps: a post, an arm, a hood, and the light falling out of it.
    const cone = k.keep(
      new ShaderMaterial({
        vertexShader: /* glsl */ `
          varying float vDown;
          varying vec3 vN;
          varying vec3 vTo;
          void main() {
            vDown = 1.0 - uv.y;
            vec4 p = modelMatrix * vec4(position, 1.0);
            vN = normalize(mat3(modelMatrix) * normal);
            vTo = normalize(cameraPosition - p.xyz);
            gl_Position = projectionMatrix * viewMatrix * p;
          }`,
        fragmentShader: /* glsl */ `
          varying float vDown;
          varying vec3 vN;
          varying vec3 vTo;
          void main() {
            float soft = pow(min(1.0, abs(dot(normalize(vN), normalize(vTo)))), 1.6);
            float down = pow(max(0.0, 1.0 - vDown), 1.7) * smoothstep(0.0, 0.05, vDown);
            gl_FragColor = vec4(vec3(1.0, 0.62, 0.3) * soft * down * 0.085, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
      }),
    );
    for (const [x, z] of [[-8.2, -5.4], [6, -5.6], [18.5, -4.4]] as const) {
      k.rod(0.1, 0.065, HIGH + 0.3, 0x5a5e6c, { x, y: (HIGH + 0.3) / 2, z }, 10);
      k.rod(0.2, 0.17, 0.34, 0x4a4d58, { x, y: 0.17, z }, 10);
      const foot = k.at(x, 0, z);
      this.solids.push({ x: foot.x, z: foot.z, r: 0.35 });
      k.rod(0.035, 0.035, 1.5, 0x5a5e6c, { x, y: HIGH + 0.24, z: z + 0.68, rx: Math.PI / 2 - 0.12 }, 8);
      k.part(new CylinderGeometry(0.12, 0.42, 0.3, 20, 1, true), 0xffffff, { x, y: HIGH + 0.22, z: z + 1.4 }, shade);
      k.part(new CylinderGeometry(0.2, 0.2, 0.05, 16), 0xffffff, { x, y: HIGH + 0.12, z: z + 1.4 }, bulb);
      k.part(new ConeGeometry(2.7, HIGH, 28, 1, true), 0xffffff, { x, y: HIGH / 2 + 0.12, z: z + 1.4 }, cone);
      // (a small warm glow just under the hood: never a bare ball of light)
      this.lamps.push({ at: k.at(x, HIGH + 0.04, z + 1.4), color: AMBER, size: 0.2, brightness: 3.2 });
      const p = k.at(x, 0, z + 1.6);
      this.glow.push({ x: p.x, z: p.z, radius: 9.5, y: 4, color: new Color(1, 0.62, 0.3), intensity: 1.05 });
    }
    k.done();
  }

  dispose() {
    this.kit.dispose();
  }
}
