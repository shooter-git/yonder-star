import { Color, Group, MeshStandardMaterial, Vector2, Vector3 } from 'three';
import { seeded } from '../engine/branches.ts';
import type { GlowField, GlowLight } from '../engine/glowfield.ts';
import type { Lamp, Lamps } from '../engine/lamps.ts';
import type { Path } from '../engine/rig.ts';
import { glowlit } from '../engine/shared.ts';
import type { Tier } from '../chapters/types.ts';
import type { Perch } from './bats.ts';
import { struts } from './lightTree.ts';
import { TINT } from './wrapped.ts';

const HALF = 4.8;
const WALL = 2.5;
const PEAK = 5.7;
const ROW = 2.4;
const GOLD = new Color(1, 0.66, 0.24);
const DEEP = new Color(0.07, 0.12, 1);

/** A tunnel thrown over a bend in the road: gold up one side and over, deep blue down the other. */
export class BatTunnel {
  readonly group = new Group();
  readonly lamps: Lamp[] = [];
  readonly glow: GlowLight[] = [];
  readonly rows: number;
  readonly cells: number;
  private readonly ripple: Float32Array;
  private readonly made: { dispose(): void }[] = [];
  private readonly p = new Vector2();
  private readonly t = new Vector2();
  private wave = { at: -99, row: 0 };

  constructor(
    private readonly path: Path,
    readonly from: number,
    to: number,
    readonly first: number,
    tier: Tier,
  ) {
    const rand = seeded(89);
    this.rows = Math.floor((to - from) / ROW);
    this.cells = this.rows * 2;
    this.ripple = new Float32Array(this.cells);
    const fine = tier === 'high' ? 1 : tier === 'mid' ? 0.8 : 0.62;
    // The net, over the top: strings running along the road, sagging from pipe to pipe.
    const lines = Math.round(74 * fine);
    const each = Math.round(9 * fine);
    for (let r = 0; r < this.rows; r++)
      for (let i = 0; i < lines; i++) {
        const u = (i + 0.5) / lines;
        const gold = u < 0.4 + 0.02 * Math.sin(r * 1.9);
        for (let j = 0; j < each; j++) {
          const f = (j + (i % 2) * 0.5 + 0.25) / each;
          this.lamps.push({ at: this.roof(from + (r + f) * ROW, u, -0.12 * Math.sin(Math.PI * f) + (rand() - 0.5) * 0.03), color: gold ? GOLD : DEEP, size: gold ? 0.05 : 0.056, brightness: ((gold ? 4.4 : 9.5) * (0.75 + rand() * 0.5)) / fine, cell: first + r * 2 + (gold ? 0 : 1), own: rand() });
        }
      }
    // Its walls: gold on the inside of the bend, blue on the river side.
    const up = Math.round(13 * fine);
    for (let r = 0; r < this.rows; r++)
      for (const e of [-1, 1])
        for (let i = 0; i < up; i++) {
          const y = 0.3 + ((WALL - 0.35) * (i + 0.5)) / up;
          this.path.at(from + (r + 0.5) * ROW, this.p, this.t);
          const face = Math.atan2(this.t.x, -this.t.y);
          for (let j = 0; j < each; j++) {
            const f = (j + (i % 2) * 0.5 + 0.25) / each;
            this.lamps.push({ at: this.at(from + (r + f) * ROW, e * (HALF - 0.02), y - 0.09 * Math.sin(Math.PI * f)), color: e < 0 ? GOLD : DEEP, size: 0.05, brightness: ((e < 0 ? 4.4 : 9.5) * (0.75 + rand() * 0.5)) / fine, cell: first + r * 2 + (e < 0 ? 0 : 1), own: rand(), face });
          }
        }
    // Short strings hanging in rows across it, like icicles, where the two colours meet and along each mouth.
    for (let r = 0; r <= this.rows; r += 1) {
      const mouth = r === 0 || r === this.rows;
      if (!mouth && r % 2) continue;
      const n = Math.round((mouth ? 90 : 46) * fine);
      for (let i = 0; i < n; i++) {
        const u = mouth ? (i + 0.5) / n : 0.36 + (0.5 * (i + 0.5)) / n;
        const gold = u < 0.4;
        const drop = 2 + ((i * 7) % 5);
        for (let k = 0; k < drop; k++) {
          const at = this.roof(from + r * ROW, u, -0.02);
          at.y -= k * 0.1;
          this.lamps.push({ at, color: mouth && !gold ? new Color(0.35, 0.5, 1) : gold ? GOLD : DEEP, size: 0.044, brightness: (gold ? 4.6 : 9) / fine, cell: first + Math.min(this.rows - 1, r) * 2 + (gold ? 0 : 1), own: rand() });
        }
      }
    }
    const pipe = glowlit(new MeshStandardMaterial({ color: 0x5e5b68, roughness: 0.45, metalness: 0.4 }), { key: 'steel', glow: 0.8 });
    const curb = glowlit(new MeshStandardMaterial({ color: 0x8b2630, roughness: 0.8 }), { key: 'curb', glow: 1 });
    this.made.push(pipe, curb);
    const hoops: [Vector3, Vector3, number][] = [];
    for (let r = 0; r <= this.rows; r += 2) {
      const s = from + r * ROW;
      for (const e of [-1, 1]) hoops.push([this.at(s, e * (HALF + 0.08), 0), this.at(s, e * (HALF + 0.08), WALL), 0.04]);
      for (let k = 0; k < 18; k++) hoops.push([this.roof(s, k / 18, 0.08), this.roof(s, (k + 1) / 18, 0.08), 0.034]);
    }
    for (let r = 0; r < this.rows; r++) for (const u of [0, 0.4, 0.7, 1]) hoops.push([this.roof(from + r * ROW, u, 0.08), this.roof(from + (r + 1) * ROW, u, 0.08), 0.02]);
    this.group.add(struts(hoops, pipe));
    // The painted curb it stands on.
    const curbs: [Vector3, Vector3, number][] = [];
    for (let s = from - 6; s < to + 6; s += 1) for (const e of [-1, 1]) curbs.push([this.at(s, e * (HALF - 0.45), 0.03), this.at(s + 1, e * (HALF - 0.45), 0.03), 0.1]);
    this.group.add(struts(curbs, curb));
    for (let r = 0; r < this.rows; r++)
      for (const e of [-1, 1]) {
        const q = this.at(from + (r + 0.5) * ROW, e * 2.6, 0);
        this.glow.push({ x: q.x, z: q.z, radius: 5.2, y: 3, color: e < 0 ? new Color(1, 0.6, 0.26) : new Color(0.12, 0.13, 1), intensity: e < 0 ? 0.62 : 1.15 });
      }
  }

  at(s: number, off: number, y: number, out = new Vector3()): Vector3 {
    this.path.at(s, this.p, this.t);
    return out.set(this.p.x - this.t.y * off, y, this.p.y + this.t.x * off);
  }

  /** On the roof: `u` from the left wall (0) over the top to the right (1), `outward` from it. */
  roof(s: number, u: number, outward = 0, out = new Vector3()): Vector3 {
    const a = Math.PI * (1 - u);
    const c = Math.cos(a);
    const x = Math.sign(c) * Math.abs(c) ** 0.82;
    const y = Math.sin(a) ** 0.86;
    return this.at(s, x * (HALF + outward), WALL + y * (PEAK - WALL) + outward * Math.sin(a), out);
  }

  /** Where a bat could hang. */
  perch(s: number, u: number, color: Color, size: number): Perch {
    // (hung out from the roof a little and tilted to face whoever's coming)
    const at = this.roof(s, u, -0.42);
    const a = this.roof(s, Math.max(0.02, u - 0.03));
    const b = this.roof(s, Math.min(0.98, u + 0.03));
    const along = this.roof(s + 0.4, u).sub(this.roof(s - 0.4, u)).normalize();
    const out = b.sub(a).normalize().cross(along).normalize();
    if (out.y < 0) out.negate();
    const back = out.clone().multiplyScalar(0.3).addScaledVector(along, 0.95).normalize();
    const head = out.addScaledVector(back, -out.dot(back)).normalize();
    return { at, out: back, along: head, color, size };
  }

  /** They've let go: a wave of light runs both ways from `s`, `now` by our own clock. */
  startle(s: number, now: number) {
    this.wave = { at: now, row: (s - this.from) / ROW };
  }

  update(dt: number, clock: number, lamps: Lamps, glow: GlowField, glowFirst: number) {
    const age = clock - this.wave.at;
    for (let r = 0; r < this.rows; r++) {
      const d = Math.abs(r - this.wave.row);
      const on = age < 0 ? 0 : Math.exp(-((d - age * 7) ** 2) * 0.35) * Math.exp(-age * 0.55);
      for (let e = 0; e < 2; e++) {
        const k = r * 2 + e;
        this.ripple[k] = Math.max((this.ripple[k] as number) * Math.exp(-dt * 3), on);
        const f = this.ripple[k] as number;
        const level = 0.92 + 0.08 * Math.sin(clock * 0.9 + r * 0.6 + e * 2);
        lamps.set(this.first + k, level, f);
        glow.setLevel(glowFirst + k, level * (1 + f * 1.3));
      }
    }
  }

  dispose() {
    for (const m of this.made) m.dispose();
  }
}

export const BAT_COLORS = [TINT.red, TINT.green, TINT.green, TINT.red, new Color(0.4, 0.25, 1), new Color(1, 0.55, 0.15)];
