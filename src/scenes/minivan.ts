import { BufferGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Euler, Float32BufferAttribute, Group, type Material, MeshStandardMaterial, Quaternion, Shape, TorusGeometry, Vector3 } from 'three';
import { glowlit } from '../engine/shared.ts';
import type { Kit, Place } from './kit.ts';

const BLACK = 0x101218;
const TRIM = 0x8b919c;
const RIM = 0x4b505b;
const CLOTH = 0x1b1c22;
type P3 = [number, number, number];

/**
 * The family car: a black minivan, nose toward −z, driver on its left (−x). You can see in: two front seats,
 * and behind them two smaller ones, the big one's behind the passenger and the small one's behind the driver.
 * Its sliding doors open by themselves.
 */
export class Minivan {
  /** Two places on its roof, and two on its back seats: the big one's, then the small one's. */
  readonly roof: [Vector3, Vector3];
  readonly seats: [Vector3, Vector3];
  /** Between those two, where a book can be held so that both can see. */
  readonly lap: Vector3;
  /** Beside its open doors, on the way in. */
  readonly step: [Vector3, Vector3];
  /** Its lights: two at the back, two at the front. */
  readonly lights: Vector3[];
  private readonly doors: [Group, Group] = [new Group(), new Group()];
  private readonly inside: MeshStandardMaterial;
  private readonly glass: MeshStandardMaterial;

  /** Built into `k`, its middle at (x, z) on the kit's own axes. */
  constructor(k: Kit, x0: number, z0: number) {
    const paint = k.keep(glowlit(new MeshStandardMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.35 }), { key: 'van', glow: 1.5 }));
    const cloth = k.keep(glowlit(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { key: 'van-cloth', glow: 1.1 }));
    this.inside = k.keep(new MeshStandardMaterial({ color: 0x241d18, roughness: 1, emissive: 0xff9a4e, emissiveIntensity: 0, side: DoubleSide }));
    this.glass = k.keep(glowlit(new MeshStandardMaterial({ color: 0x0a0d14, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.42, depthWrite: false, side: DoubleSide, emissive: 0xff9a4e, emissiveIntensity: 0 }), { key: 'van-glass', glow: 0.7 }));
    const red = k.keep(new MeshStandardMaterial({ color: 0x4a0a08, roughness: 0.25, emissive: 0x2a0402 }));
    const lens = k.keep(new MeshStandardMaterial({ color: 0xa9b1c0, roughness: 0.15, metalness: 0.4, emissive: 0x11141b }));
    const p = (x: number, y: number, z: number, more: Place = {}): Place => ({ x: x0 + x, y, z: z0 + z, ...more });
    /** A post or a rail from point to point. */
    const bar = (a: P3, b: P3, r: number, color: number, material: Material = paint, into?: Group) => {
      const from = new Vector3(...a);
      const along = new Vector3(...b).sub(from);
      const turn = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along.clone().normalize()), 'YXZ');
      const mid = from.addScaledVector(along, 0.5);
      k.rod(r, r, along.length() + r, color, p(mid.x, mid.y, mid.z, { rx: turn.x, ry: turn.y, rz: turn.z }), 8, material, into);
    };
    /** A pane with four corners. */
    const pane = (a: P3, b: P3, c: P3, d: P3, into?: Group) => {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
      g.setAttribute('uv', new Float32BufferAttribute(new Array(12).fill(0), 2));
      g.computeVertexNormals();
      k.part(g, 0xffffff, p(0, 0, 0), this.glass, into);
    };

    // The body, up to the windows: its side drawn once, wheel arches and all, and pulled across.
    const s = new Shape();
    s.moveTo(-2.36, 0.3).lineTo(-1.93, 0.3).absarc(-1.52, 0.34, 0.41, Math.PI, 0, true).lineTo(1.09, 0.3).absarc(1.5, 0.34, 0.41, Math.PI, 0, true);
    s.lineTo(2.32, 0.32).quadraticCurveTo(2.44, 0.36, 2.44, 0.6).lineTo(2.4, 1.05).lineTo(-1.4, 1.02).quadraticCurveTo(-2.1, 0.99, -2.34, 0.84).quadraticCurveTo(-2.46, 0.74, -2.46, 0.5).quadraticCurveTo(-2.46, 0.32, -2.36, 0.3);
    k.part(new ExtrudeGeometry(s, { depth: 1.76, bevelThickness: 0.09, bevelSize: 0.05, bevelSegments: 4, curveSegments: 12 }), BLACK, p(0.88, 0, 0, { ry: -Math.PI / 2 }), paint);
    // The roof and its rails, and the posts that hold it up.
    k.round(1.6, 0.09, 3.0, 0.04, BLACK, p(0, 1.73, 0.68), paint);
    k.round(1.5, 0.05, 0.3, 0.02, BLACK, p(0, 1.735, 2.24, { rx: -0.12 }), paint);
    for (const e of [-1, 1] as const) {
      bar([e * 0.7, 1.83, -0.45], [e * 0.7, 1.83, 1.95], 0.018, RIM, cloth);
      for (const z of [-0.4, 0.75, 1.9]) bar([e * 0.7, 1.76, z], [e * 0.7, 1.82, z], 0.016, TRIM);
      bar([e * 0.86, 1.04, -1.5], [e * 0.75, 1.7, -0.74], 0.036, BLACK);
      bar([e * 0.9, 1.04, -0.24], [e * 0.78, 1.7, -0.22], 0.035, BLACK);
      bar([e * 0.9, 1.04, 1.06], [e * 0.78, 1.7, 1.06], 0.035, BLACK);
      bar([e * 0.88, 1.06, 2.32], [e * 0.76, 1.7, 2.1], 0.06, BLACK);
      // (a bright line under the windows)
      k.box(0.012, 0.018, 3.5, TRIM, p(e * 0.955, 1.045, 0.4), paint);
      pane([e * 0.89, 1.07, -1.42], [e * 0.9, 1.07, -0.26], [e * 0.78, 1.69, -0.24], [e * 0.765, 1.69, -0.72]);
      pane([e * 0.9, 1.07, 1.08], [e * 0.88, 1.07, 2.28], [e * 0.765, 1.69, 2.08], [e * 0.78, 1.69, 1.08]);
      // The mirror; the lights; the wheels.
      k.round(0.2, 0.14, 0.09, 0.04, BLACK, p(e * 1.06, 1.12, -1.16), paint);
      k.round(0.46, 0.15, 0.14, 0.05, 0xffffff, p(e * 0.7, 0.8, -2.44, { ry: e * -0.16 }), lens);
      k.round(0.13, 0.36, 0.1, 0.03, 0xffffff, p(e * 0.86, 0.96, 2.45), red);
      for (const z of [-1.52, 1.5]) {
        k.part(new CylinderGeometry(0.35, 0.35, 0.24, 24), 0x08080a, p(e * 0.86, 0.35, z, { rz: Math.PI / 2 }), cloth);
        k.part(new CylinderGeometry(0.23, 0.23, 0.02, 24), 0x16181d, p(e * 0.98, 0.35, z, { rz: Math.PI / 2 }), cloth);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          bar([e * 0.995, 0.35, z], [e * 0.995, 0.35 + Math.cos(a) * 0.19, z + Math.sin(a) * 0.19], 0.02, RIM, cloth);
        }
      }
      // The sliding door, and what's behind it when it's open.
      const door = this.doors[e < 0 ? 0 : 1];
      k.box(0.012, 0.6, 1.16, 0x000000, p(e * 0.966, 0.72, 0.42), cloth);
      k.round(0.035, 0.7, 1.26, 0.015, BLACK, p(e * 0.982, 0.7, 0.42), paint, door);
      k.round(0.02, 0.03, 0.2, 0.008, TRIM, p(e * 1.004, 0.9, -0.04), paint, door);
      pane([e * 0.905, 1.07, -0.22], [e * 0.905, 1.07, 1.04], [e * 0.785, 1.69, 1.04], [e * 0.785, 1.69, -0.2], door);
      bar([e * 0.915, 1.06, -0.2], [e * 0.795, 1.7, -0.18], 0.022, BLACK, paint, door);
      bar([e * 0.915, 1.06, 1.03], [e * 0.795, 1.7, 1.03], 0.022, BLACK, paint, door);
      k.group.add(door);
    }
    pane([-0.83, 1.05, -1.47], [0.83, 1.05, -1.47], [0.73, 1.69, -0.74], [-0.73, 1.69, -0.74]);
    pane([0.82, 1.1, 2.4], [-0.82, 1.1, 2.4], [-0.72, 1.69, 2.14], [0.72, 1.69, 2.14]);
    // The grille, a number plate with no number on it, the bumpers.
    k.box(0.92, 0.16, 0.03, 0x050507, p(0, 0.72, -2.52), cloth);
    for (const y of [0.67, 0.73, 0.79]) k.box(0.9, 0.012, 0.03, TRIM, p(0, y, -2.53), paint);
    k.box(1.3, 0.12, 0.03, 0x050507, p(0, 0.42, -2.51), cloth);
    k.box(0.42, 0.11, 0.02, 0xb9b4a4, p(0, 0.8, 2.5), cloth);
    k.box(1.2, 0.015, 0.03, TRIM, p(0, 0.93, 2.47), paint);

    // Inside: the dashboard and the wheel; two in front, two behind them, and a bench at the back.
    k.round(1.5, 0.14, 0.4, 0.05, CLOTH, p(0, 1.03, -1.12), cloth);
    k.part(new TorusGeometry(0.17, 0.017, 8, 24), 0x050506, p(-0.42, 1.14, -0.82, { rx: -0.45 }), cloth);
    for (const e of [-1, 1]) {
      k.round(0.46, 0.5, 0.13, 0.05, CLOTH, p(e * 0.42, 1.0, -0.2, { rx: 0.14 }), cloth);
      k.round(0.23, 0.15, 0.09, 0.04, CLOTH, p(e * 0.42, 1.32, -0.15, { rx: 0.1 }), cloth);
      k.round(0.42, 0.44, 0.12, 0.05, 0x39404f, p(e * 0.42, 1.14, 0.86, { rx: 0.12 }), cloth);
      for (const w of [-1, 1]) k.round(0.05, 0.32, 0.2, 0.02, 0x39404f, p(e * 0.42 + w * 0.2, 1.18, 0.77), cloth);
    }
    k.round(1.4, 0.42, 0.14, 0.05, 0xffffff, p(0, 1.12, 1.66, { rx: 0.12 }), this.inside);
    k.box(1.5, 0.008, 2.7, 0xffffff, p(0, 1.68, 0.68), this.inside);

    const at = (x: number, y: number, z: number) => k.at(x0 + x, y, z0 + z);
    this.roof = [at(0.36, 2.08, -0.1), at(-0.34, 1.98, -0.1)];
    this.seats = [at(0.42, 1.51, 0.52), at(-0.42, 1.47, 0.52)];
    this.lap = at(0.02, 1.47, 0.02);
    this.step = [at(1.55, 1.4, 0.45), at(-1.55, 1.3, 0.45)];
    this.lights = [at(-0.86, 0.94, 2.54), at(0.86, 0.94, 2.54), at(-0.72, 0.8, -2.56), at(0.72, 0.8, -2.56)];
  }

  /** How far its sliding doors are open (0–1): out a little, and then back. */
  set open(v: number) {
    const out = Math.min(1, v / 0.18);
    const back = Math.max(0, (v - 0.12) / 0.88);
    this.doors.forEach((d, i) => d.position.set((i ? 1 : -1) * 0.085 * out, 0, 1.12 * back * back * (3 - 2 * back)));
  }

  /** The light inside: 0 off, 1 everybody in. */
  set aboard(v: number) {
    this.inside.emissiveIntensity = 0.55 * v;
    this.glass.emissiveIntensity = 0.16 * v;
  }
}
