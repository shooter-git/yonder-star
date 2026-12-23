import { Color, Vector2, Vector3 } from 'three';
import type { Tier } from '../chapters/types.ts';
import { seeded } from '../engine/branches.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import type { Lamp } from '../engine/lamps.ts';
import { Path } from '../engine/rig.ts';
import type { Grove } from './grove.ts';
import { TINT } from './wrapped.ts';

/** How many stretches of the way can brighten one after another. */
export const STRETCHES = 40;

/**
 * The way you've come, as it looks from high up: a river of colour through the dark park, with everything
 * you've walked past set small along it, in order: the gate and its tunnel, the sugar road, the wrapped
 * trees, the workshop and the letter tent, and the tunnel with bats in it.
 */
export class TrailBelow {
  readonly path: Path;
  /** Where a light running along it has got to (0 the gate, 1 here); below zero, there isn't one. */
  pulse = -1;
  readonly lamps: Lamp[] = [];
  private readonly level = new Float32Array(STRETCHES).fill(1);

  constructor(points: [number, number][], private readonly firstCell: number, tier: Tier, grove: Grove, glow: GlowLight[]) {
    this.path = new Path(points, () => 7);
    const L = this.path.length;
    const rand = seeded(61);
    const thin = tier === 'low' ? 2 : tier === 'mid' ? 1.4 : 1;
    const v = new Vector2();
    const t = new Vector2();
    const cell = (f: number) => firstCell + Math.min(STRETCHES - 1, Math.max(0, Math.floor(f * STRETCHES)));
    const put = (f: number, off: number, y: number, color: Color, size: number, brightness: number) => {
      this.path.at(Math.max(0, Math.min(L, f * L)), v, t);
      this.lamps.push({ at: new Vector3(v.x - t.y * off, y, v.y + t.x * off), color, size, brightness, cell: cell(f), own: rand() });
    };
    /** Hoops over the road, from one place to another (m along). */
    const hoops = (from: number, to: number, gap: number, r: number, color: (s: number, u: number) => Color) => {
      for (let s = from; s <= to; s += gap * thin) for (let i = 0; i <= 14; i++) { const u = i / 14; put(s / L, Math.cos(u * Math.PI) * r, Math.sin(u * Math.PI) * r * 1.05, color(s, u), 0.3, 8); }
    };
    // Strings along both edges, all the way: gold, broken by every colour there is.
    const every = [TINT.gold, TINT.warm, TINT.red, TINT.blue, TINT.green, TINT.violet, TINT.rose, TINT.teal];
    for (let s = 0; s < L; s += 0.95 * thin)
      for (const e of [-1, 1]) put(s / L, e * 4.3, 1.5 + 0.55 * Math.abs(Math.sin(s * 0.35)), rand() < 0.62 ? (every[Math.floor(s / 14) % 8] as Color) : TINT.warm, 0.3, 7.5);
    // 1. The gate, and the quilt over the road.
    hoops(4, 8, 0.7, 6.5, () => TINT.warm);
    hoops(14, 62, 1.15, 4.6, (s, u) => every[(Math.floor(s / 4) * 3 + Math.floor(u * 7) * 5) % 8] as Color);
    // 2. The sugar road: striped canes, two by two, and sweets.
    for (let s = 78; s < 142; s += 6.5)
      for (const e of [-1, 1]) for (let k = 0; k < 11; k++) { const a = Math.max(0, k - 7) * 0.8; put(s / L, e * (5.6 - Math.sin(a) * 1.1), Math.min(k, 7) * 0.52 + (1 - Math.cos(a)) * 0.6, k % 2 ? TINT.red : TINT.white, 0.3, 8); }
    for (let i = 0; i < 46 / thin; i++) put((80 + rand() * 60) / L, (rand() < 0.5 ? -1 : 1) * (8 + rand() * 5), 0.5 + rand() * 1.6, i % 3 ? TINT.rose : TINT.teal, 0.3, 5);
    // 3. The six that light for you.
    // (every tree on the way is one of the grove's: these are the big ones)
    const tint = [TINT.rose, TINT.green, TINT.blue, new Color(1, 0.3, 0.07), TINT.white, TINT.violet];
    const plant = (s: number, off: number, height: number, color: Color, seed: number, bright = 12) => {
      this.path.at(s, v, t);
      grove.plant({ x: v.x - t.y * off, z: v.y + t.x * off, height, seed, color, far: true, brightness: bright, size: 0.17, depth: tier === 'high' ? 3 : 2, pitch: 0.55 * thin, shine: 0.7, cell: cell(s / L) });
    };
    for (let i = 0; i < 6; i++) plant(168 + i * 15, (i % 2 ? 1 : -1) * 12, 12 + (i % 3), tint[i] as Color, 700 + i, 14);
    // 4. The workshop, its snow, and the tent.
    const house = (s: number, off: number, wide: number, tall: number, colors: Color[]) => {
      for (let i = 0; i < 90 / thin; i++) {
        const k = rand();
        const x = (rand() - 0.5) * wide;
        put((s + x) / L, off + (rand() - 0.5) * wide * 0.7 * (1 - k * 0.8), 0.6 + k * tall, colors[i % colors.length] as Color, 0.28, 7);
      }
    };
    house(286, -13, 9, 5.5, [TINT.white, TINT.warm, TINT.red]);
    house(306, 11, 5, 4, [TINT.red, TINT.white]);
    for (let i = 0; i < 4; i++) house(318 + i * 5, -10, 4, 2, [i % 2 ? TINT.red : TINT.green, TINT.warm]);
    // 5. The tunnel: gold on one side, blue on the other.
    hoops(346, 386, 0.95, 4.6, (_s, u) => (u < 0.5 ? TINT.gold : TINT.blue));
    // And trees, trees, trees.
    let n = 0;
    for (let s = 6; s < L - 16; s += 8.5 * (tier === 'low' ? 1.5 : 1)) {
      const e = n % 2 ? 1 : -1;
      if (!(s > 160 && s < 260)) plant(s, e * (11 + rand() * 7), 8 + rand() * 5, every[(n * 5) % 8] as Color, 720 + n);
      if (n % 3 === 0) plant(s + 4, -e * (24 + rand() * 12), 8 + rand() * 4, every[(n * 3 + 2) % 8] as Color, 780 + n, 9);
      n++;
    }
    for (let s = 4; s < L - 26; s += 13) {
      this.path.at(s, v, t);
      glow.push({ x: v.x, z: v.y, radius: 15, y: 1.5, color: every[Math.floor(s / 14) % 8] as Color, intensity: 1.5 });
    }
  }

  at(f: number, y = 0, out = new Vector3()): Vector3 {
    const p = this.path.at(Math.max(0, Math.min(1, f)) * this.path.length);
    return out.set(p.x, y, p.y);
  }

  /** Lets the running light pass, and says how bright each stretch is. */
  update(dt: number, set: (cell: number, level: number, flash: number) => void) {
    for (let i = 0; i < STRETCHES; i++) {
      const behind = this.pulse * STRETCHES - i;
      const want = this.pulse < 0 ? 1 : behind < 0 ? 0.42 : 1 + 2.4 * Math.exp(-behind * 0.55) + 0.25;
      this.level[i] = (this.level[i] as number) + (want - (this.level[i] as number)) * (1 - Math.exp(-dt * 6));
      set(this.firstCell + i, this.level[i] as number, this.pulse >= 0 && behind > 0 ? 0.5 * Math.exp(-behind * 0.7) : 0);
    }
  }
}

/** Bats, still going round and round over the river, no bigger than sparks. */
export function sparks(at: Vector3, count: number): Lamp[] {
  const rand = seeded(71);
  const tint = [TINT.red, TINT.green, TINT.warm, new Color(0.5, 0.45, 1)];
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 1.5 + rand() * 0.3;
    const r = 22 + rand() * 9 + 6 * Math.sin(a * 2);
    return { at: at.clone().add(new Vector3(Math.cos(a) * r * 1.6, rand() * 5 + 4 * Math.sin(a * 3), Math.sin(a) * r)), color: tint[i % 4] as Color, size: 0.2, brightness: 7, own: rand() };
  });
}
