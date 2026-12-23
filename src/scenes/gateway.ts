import { Color, Group, Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three';
import { seeded } from '../engine/branches.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import type { Lamp } from '../engine/lamps.ts';
import { glowlit } from '../engine/shared.ts';
import { struts } from './lightTree.ts';
import { TINT } from './wrapped.ts';

/** The groups its lamps come in: hung strings, the stars along the top, and the three that fall. */
export const GATE_CELLS = 6;

/**
 * The great gate: two towers and a beam of steel, bursts of white lamps standing along the top like
 * stars going off, three of them falling across the front, and strings of light hung down its sides.
 */
export class Gateway {
  readonly group = new Group();
  readonly lamps: Lamp[] = [];
  readonly glow: GlowLight[] = [];
  /** Where the bursts are (for the Star to visit). */
  readonly bursts: Vector3[] = [];
  private readonly made: { dispose(): void }[] = [];

  /** `at`: the middle of the road; `along`: which way the road goes; `first`: its first lamp group. */
  constructor(at: Vector3, along: Vector3, first: number, tier: 'low' | 'mid' | 'high') {
    const rand = seeded(77);
    const side = new Vector3(-along.z, 0, along.x);
    const place = (x: number, y: number, z: number) => new Vector3().copy(at).addScaledVector(side, x).addScaledVector(along, z).setY(y);
    const steel = glowlit(new MeshStandardMaterial({ color: 0x8d8894, roughness: 0.4, metalness: 0.55 }), { key: 'steel', glow: 0.9 });
    this.made.push(steel);
    const W = 5.9;
    const H = 6.3;
    const B = 0.24;
    const D = 2.6;
    const pairs: [Vector3, Vector3, number][] = [];
    // A square truss from one point to another: four rails and the zigzag between them.
    const truss = (a: [number, number, number], b: [number, number, number], u: [number, number, number], v: [number, number, number]) => {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const n = Math.round(long / 0.52);
      const p = (k: number, i: number, j: number) => {
        const f = k / n;
        return place(a[0] + (b[0] - a[0]) * f + (u[0] * i + v[0] * j) * B, a[1] + (b[1] - a[1]) * f + (u[1] * i + v[1] * j) * B, a[2] + (b[2] - a[2]) * f + (u[2] * i + v[2] * j) * B);
      };
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
      corners.forEach(([i, j], c) => {
        pairs.push([p(0, i, j), p(n, i, j), 0.028]);
        const [i2, j2] = corners[(c + 1) % 4] as readonly [number, number];
        for (let k = 0; k < n; k++) pairs.push(k % 2 ? [p(k, i, j), p(k + 1, i2, j2), 0.012] : [p(k, i2, j2), p(k + 1, i, j), 0.012]);
      });
    };
    for (const z of [0, D]) {
      for (const e of [-1, 1]) truss([e * W, 0, z], [e * W, H + 0.5, z], [1, 0, 0], [0, 0, 1]);
      truss([-W, H, z], [W, H, z], [0, 1, 0], [0, 0, 1]);
    }
    for (const e of [-1, 1]) truss([e * W, H, 0], [e * W, H, D], [1, 0, 0], [0, 1, 0]);
    this.group.add(struts(pairs, steel));

    // Bursts: straight strings out from a middle, long ones and short.
    const burst = (x: number, y: number, r: number, cell: number, z = -0.32, points = 12) => {
      const c = place(x, y, z);
      this.bursts.push(c);
      for (let i = 0; i < points; i++) {
        const a = (i / points) * Math.PI * 2 + 0.13;
        const long = r * (i % 2 ? 0.58 : 1);
        const n = Math.max(4, Math.round(long / 0.085));
        for (let k = 1; k <= n; k++) {
          const f = k / n;
          this.lamps.push({ at: place(x + Math.cos(a) * long * f, y + Math.sin(a) * long * f, z - 0.02), color: f > 0.8 ? TINT.white : TINT.warm, size: 0.045, brightness: 7.5 * (1.15 - f * 0.5), cell, own: rand() });
        }
      }
      this.lamps.push({ at: c, color: TINT.white, size: 0.12, brightness: 9, cell });
      const heart = new Mesh(new SphereGeometry(0.07, 12, 10), steel);
      heart.position.copy(c);
      this.made.push(heart.geometry);
      this.group.add(heart);
    };
    burst(0, H + 1.7, 1.25, first + 1, -0.32, 16);
    burst(-2.3, H + 0.95, 0.72, first + 1);
    burst(2.1, H + 1.05, 0.78, first + 1);
    burst(-5.4, H + 0.55, 0.9, first + 1);
    burst(4.4, H + 0.7, 0.6, first + 1);
    burst(5.9, H + 1.15, 0.95, first + 1);
    // Three falling stars across the front of the beam, each with its tail of lamps.
    [[-3.2, H + 0.12, 2.6], [0.9, H - 0.06, 3], [4.3, H + 0.16, 2.2]].forEach(([x, y, long], i) => {
      burst(x as number, y as number, 0.36, first + 2 + i, -0.4, 10);
      const n = 46;
      for (let k = 1; k < n; k++) {
        const f = k / n;
        for (const o of [-1, 0, 1]) {
          if (rand() < f * 0.55) continue;
          this.lamps.push({
            at: place((x as number) - (long as number) * f, (y as number) + 0.34 * Math.sin(f * 2.2) + o * 0.075 * (1 - f * 0.5), -0.4),
            color: f < 0.35 ? TINT.white : f < 0.7 ? TINT.warm : TINT.gold,
            size: 0.04,
            brightness: 6.5 * (1 - f * 0.75),
            cell: first + 2 + i,
            own: rand(),
          });
        }
      }
    });
    // Strings hung down the sides, warm white with a coloured lamp here and there.
    const rows = tier === 'low' ? 9 : 14;
    for (const e of [-1, 1])
      for (let i = 0; i < rows; i++) {
        const z = 0.25 + ((D - 0.5) * i) / (rows - 1);
        const bottom = 0.8 + rand() * 1.2;
        for (let y = H - 0.3; y > bottom; y -= 0.17)
          this.lamps.push({ at: place(e * (W - 0.32) + (rand() - 0.5) * 0.05, y, z), color: rand() < 0.14 ? ([TINT.rose, TINT.blue, TINT.gold][Math.floor(rand() * 3)] as Color) : TINT.warm, size: 0.042, brightness: 5, cell: first, own: rand() });
      }
    for (const e of [-1, 1]) this.glow.push({ ...this.flat(place(e * W * 0.9, 0, 1.2)), radius: 7, y: 3.5, color: TINT.warm, intensity: 0.75 });
    this.glow.push({ ...this.flat(place(0, 0, -1.5)), radius: 9, y: 6, color: TINT.warm, intensity: 0.7 });
  }

  private flat(p: Vector3) {
    return { x: p.x, z: p.z };
  }

  dispose() {
    for (const m of this.made) m.dispose();
  }
}
