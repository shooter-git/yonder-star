import { Color, Group, MeshStandardMaterial, type Ray, Vector2, Vector3 } from 'three';
import type { AudioDirector } from '../engine/audio.ts';
import { seeded } from '../engine/branches.ts';
import type { GlowField, GlowLight } from '../engine/glowfield.ts';
import type { Lamp, Lamps } from '../engine/lamps.ts';
import type { Path } from '../engine/rig.ts';
import { glowlit } from '../engine/shared.ts';
import type { Tier } from '../chapters/types.ts';
import { struts } from './lightTree.ts';
import { TINT } from './wrapped.ts';

/** Patches from one side of the road, over the top, to the other: two up each wall, nine across the roof. */
const ACROSS = 13;
const ROOF = 9;
/** Half the tunnel's width, how high its walls go and how high its roof (m). */
const HALF = 4.7;
const WALL = 3.15;
const PEAK = 5.7;
/** How long a patch is, along the road (m). */
const PATCH = 2.6;

/** The music's grid: eighth notes at 120 to the minute, sixteen of them (two bars) round and round. */
const STEP = 0.25;
const STEPS = 16;
/** Which step each row falls on as you wake it: threes and twos, filling the gaps as you go. */
const ORDER = [0, 6, 3, 12, 9, 14, 5, 2, 11, 8, 15, 4, 10, 1, 13, 7];
/** Which of the ten notes each row plays: it climbs, falls back and climbs further, as a tune does. */
const TUNE = [0, 2, 4, 3, 5, 1, 6, 4, 7, 5, 2, 8, 6, 3, 9, 7, 5, 8, 4, 6, 9, 7];

/**
 * The tunnel of colors: a patchwork quilt of small lamps thrown right over the road. Asleep, it
 * glimmers. Every row you walk under wakes, rings, and goes on ringing every two bars, in time with
 * the music, so by the far end the tunnel is playing a rhythm made of how you walked it.
 */
export class Quilt {
  readonly group = new Group();
  readonly lamps: Lamp[] = [];
  readonly glow: GlowLight[] = [];
  readonly rows: number;
  readonly cells: number;
  /** How many rows are awake. */
  woken = 0;
  private readonly tints: Color[] = [];
  private readonly level: Float32Array;
  private readonly flash: Float32Array;
  /** Per row: when it woke (the music's clock), or −1. */
  private readonly woke: Float32Array;
  /** Per row: the step it rings on, its note, and the last time round it was given to the sound. */
  private readonly beat: { step: number; note: number; pan: number; last: number; since: number; column: number }[] = [];
  private readonly rings: { at: number; row: number; column: number; strength: number }[] = [];
  private readonly made: { dispose(): void }[] = [];
  private readonly p = new Vector2();
  private readonly t = new Vector2();

  constructor(
    private readonly path: Path,
    readonly from: number,
    to: number,
    /** Its first lamp group. */
    readonly first: number,
    tier: Tier,
  ) {
    const rand = seeded(2126);
    this.rows = Math.floor((to - from) / PATCH);
    this.cells = this.rows * ACROSS;
    this.level = new Float32Array(this.cells).fill(0.34);
    this.flash = new Float32Array(this.cells);
    this.woke = new Float32Array(this.rows).fill(-1);
    for (let r = 0; r < this.rows; r++)
      this.beat.push({ step: ORDER[r % STEPS] as number, note: TUNE[r % TUNE.length] as number, pan: r % 2 ? 0.35 : -0.35, last: -1, since: 0, column: 2 + ((r * 5) % ROOF) });

    // Its colours: never the same as the patch before it or beside it.
    const cloth = [TINT.red, TINT.green, TINT.blue, TINT.violet, TINT.gold, TINT.rose, TINT.blue, TINT.green];
    for (let i = 0; i < this.cells; i++) {
      let c = cloth[Math.floor(rand() * cloth.length)] as Color;
      for (let k = 0; k < 20 && (c === this.tints[i - 1] || c === this.tints[i - ACROSS]); k++) c = cloth[Math.floor(rand() * cloth.length)] as Color;
      this.tints.push(c);
    }

    const fine = tier === 'high' ? 1 : tier === 'mid' ? 0.8 : 0.62;
    const bright = (c: Color) => (c === TINT.gold ? 3.4 : c === TINT.blue ? 7 : c === TINT.violet ? 5.4 : 4.6) / fine;
    // The roof: nets, each patch a grid of lamps, sagging a little between the pipes.
    const m = Math.round(9 * fine);
    const n = Math.round(11 * fine);
    for (let r = 0; r < this.rows; r++)
      for (let k = 0; k < ROOF; k++) {
        const cell = r * ACROSS + 2 + k;
        const color = this.tints[cell] as Color;
        for (let i = 0; i < m; i++)
          for (let j = 0; j < n; j++) {
            const u = (k + (i + 0.5) / m) / ROOF;
            const f = (j + 0.5 + (i % 2) * 0.5 - 0.25) / n;
            const sag = 0.07 * Math.sin(Math.PI * f) * (0.7 + 0.6 * Math.sin(i * 1.7 + r));
            this.lamps.push({ at: this.roof(from + (r + f) * PATCH, u, -sag + (rand() - 0.5) * 0.02), color, size: 0.052, brightness: bright(color) * (0.8 + rand() * 0.4), cell: first + cell, own: rand() });
          }
      }
    // The walls: open strings from pipe to pipe, so the park shows through.
    const lines = tier === 'low' ? 7 : 10;
    const each = tier === 'low' ? 7 : 10;
    for (let r = 0; r < this.rows; r++)
      for (const e of [-1, 1])
        for (let i = 0; i < lines; i++) {
          const low = i < lines / 2;
          const cell = r * ACROSS + (e < 0 ? (low ? 0 : 1) : low ? 12 : 11);
          const color = this.tints[cell] as Color;
          const y = 0.55 + ((WALL - 0.75) * (i + 0.5)) / lines;
          this.path.at(from + (r + 0.5) * PATCH, this.p, this.t);
          const face = Math.atan2(this.t.x, -this.t.y);
          for (let j = 0; j < each; j++) {
            const f = (j + 0.5) / each;
            this.lamps.push({ at: this.at(from + (r + f) * PATCH, e * (HALF + (rand() - 0.5) * 0.04), y - 0.13 * Math.sin(Math.PI * f)), color, size: 0.05, brightness: bright(color) * (0.85 + rand() * 0.4), cell: first + cell, own: rand(), face });
          }
        }
    // Its mouth: a fringe of short strings in every colour.
    for (let i = 0; i < (tier === 'low' ? 40 : 74); i++) {
      const u = (i + 0.5) / (tier === 'low' ? 40 : 74);
      const c = cloth[(i * 3) % cloth.length] as Color;
      for (let k = 0; k < 3 + ((i * 7) % 4); k++) this.lamps.push({ at: this.roof(from - 0.06, u, -0.1 - k * 0.11), color: c, size: 0.045, brightness: bright(c) * 1.15, own: rand() });
    }

    // Pipes: a hoop at every other seam, and rails along the walls' feet.
    const pipe = glowlit(new MeshStandardMaterial({ color: 0x6d6a78, roughness: 0.45, metalness: 0.4 }), { key: 'steel', glow: 0.8 });
    const paint = glowlit(new MeshStandardMaterial({ color: 0xd9d6dc, roughness: 0.55 }), { key: 'paint', glow: 0.8 });
    this.made.push(pipe, paint);
    const hoops: [Vector3, Vector3, number][] = [];
    for (let r = 0; r <= this.rows; r += 2) {
      const s = from + r * PATCH;
      for (const e of [-1, 1]) hoops.push([this.at(s, e * (HALF + 0.07), 0), this.at(s, e * (HALF + 0.07), WALL), 0.035]);
      for (let k = 0; k < 16; k++) hoops.push([this.roof(s, k / 16, 0.07), this.roof(s, (k + 1) / 16, 0.07), 0.03]);
    }
    for (let r = 0; r < this.rows; r++) for (const u of [0, 0.25, 0.5, 0.75, 1]) hoops.push([this.roof(from + r * PATCH, u, 0.07), this.roof(from + (r + 1) * PATCH, u, 0.07), 0.018]);
    this.group.add(struts(hoops, pipe));
    const rails: [Vector3, Vector3, number][] = [];
    const R = HALF - 0.42;
    for (let s = from - 7; s < to + 7; s += 1.3)
      for (const e of [-1, 1]) {
        rails.push([this.at(s, e * R, 0), this.at(s, e * R, 0.92), 0.022]);
        for (const y of [0.92, 0.5]) rails.push([this.at(s, e * R, y), this.at(s + 1.3, e * R, y), 0.02]);
      }
    this.group.add(struts(rails, paint));

    // Its colours pooled on the road, three to a row.
    for (let r = 0; r < this.rows; r++)
      for (const e of [-1, 0, 1]) {
        const mid = r * ACROSS + 6 + e * 4;
        const c = new Color(0, 0, 0);
        for (let k = -2; k <= 2; k++) c.add(this.tints[Math.max(r * ACROSS, Math.min(r * ACROSS + 12, mid + k))] as Color);
        c.multiplyScalar(0.2).lerp(new Color(0.5, 0.2, 0.9), 0.2);
        const q = this.at(from + (r + 0.5) * PATCH, e * 3.1, 0);
        this.glow.push({ x: q.x, z: q.z, radius: 4.6, y: 3.2, color: c, intensity: 0.95 });
      }
  }

  /** A place beside the road: `s` along, `off` to the right, `y` up. */
  at(s: number, off: number, y: number, out = new Vector3()): Vector3 {
    this.path.at(s, this.p, this.t);
    return out.set(this.p.x - this.t.y * off, y, this.p.y + this.t.x * off);
  }

  /** A place on the roof: `u` from the left wall (0) over the top to the right (1), `out` outward. */
  roof(s: number, u: number, outward = 0, out = new Vector3()): Vector3 {
    const a = Math.PI * (1 - u);
    // Flatter than a circle, with rounded shoulders.
    const c = Math.cos(a);
    const x = Math.sign(c) * Math.abs(c) ** 0.8;
    const y = Math.sin(a) ** 0.85;
    return this.at(s, x * (HALF + outward), WALL + y * (PEAK - WALL) + outward * Math.sin(a), out);
  }

  /** Wakes a row at `now` (the music's clock); it rings at the next step, and then on its own. */
  wake(row: number, now: number, strength = 1) {
    if (row < 0 || row >= this.rows || (this.woke[row] as number) >= 0) return;
    this.woke[row] = now;
    this.woken++;
    const b = this.beat[row] as (typeof this.beat)[number];
    b.since = now;
    this.rings.push({ at: now, row, column: b.column, strength });
  }

  /** The patch a line of sight meets, if it meets one. */
  hit(ray: Ray): { row: number; column: number } | null {
    const q = new Vector3();
    for (let d = 0.8; d < 34; d += 0.3) {
      ray.at(d, q);
      if (q.y < 0) return null;
      const n = this.path.nearest(new Vector2(q.x, q.z));
      const row = Math.floor((n.s - this.from) / PATCH);
      if (row < 0 || row >= this.rows) continue;
      if (q.y < WALL) {
        if (Math.abs(n.lateral) >= HALF) return { row, column: (n.lateral < 0 ? 0 : 11) + (n.lateral < 0 === q.y > 1.85 ? 1 : 0) };
        continue;
      }
      const up = Math.min(1, (q.y - WALL) / (PEAK - WALL)) ** (1 / 0.85);
      const over = Math.sign(n.lateral) * Math.min(1, Math.abs(n.lateral) / HALF) ** 1.25;
      if (up * up + over * over >= 1) return { row, column: 2 + Math.min(ROOF - 1, Math.floor((1 - Math.atan2(up, over) / Math.PI) * ROOF)) };
    }
    return null;
  }

  /** Touches a patch: it rings at the next step, and its whole row has that note from now on. */
  touch(row: number, column: number, now: number) {
    const b = this.beat[row] as (typeof this.beat)[number];
    b.note = Math.min(9, Math.round((column / (ACROSS - 1)) * 9));
    b.column = column;
    b.pan = (column / (ACROSS - 1) - 0.5) * 1.2;
    if ((this.woke[row] as number) < 0) this.wake(row, now);
    else {
      b.since = now;
      this.rings.push({ at: now, row, column, strength: 1 });
    }
  }

  /** The music's clock has jumped (another piece has begun): everything keeps its place in time. */
  shift(by: number) {
    for (let r = 0; r < this.rows; r++) {
      if ((this.woke[r] as number) < 0) continue;
      this.woke[r] = Math.max(0, (this.woke[r] as number) + by);
      const b = this.beat[r] as (typeof this.beat)[number];
      b.since += by;
      b.last = -1;
    }
    for (const g of this.rings) g.at += by;
  }

  /** The Star brushing along the inside: the patch it passes glows. */
  brush(s: number, angle: number) {
    const r = this.rowAt(s);
    if (r < 0 || Math.sin(angle) < -0.2) return;
    const c = Math.sin(angle) < 0.15 ? (Math.cos(angle) < 0 ? 1 : 11) : 2 + Math.min(ROOF - 1, Math.floor((1 - angle / Math.PI) * ROOF));
    const k = r * ACROSS + c;
    this.flash[k] = Math.max(this.flash[k] as number, 0.6);
  }

  /** Which row this is under, or −1. */
  rowAt(s: number): number {
    const r = Math.floor((s - this.from) / PATCH);
    return r >= 0 && r < this.rows ? r : -1;
  }

  /**
   * `clock` is a time that runs with the music (s since the piece began) and `toAudio` turns it into the
   * audio clock's, or is null when there's no music to play along with (it still shines in time).
   */
  update(dt: number, clock: number, toAudio: ((t: number) => number) | null, lamps: Lamps, glow: GlowField, glowFirst: number, audio: AudioDirector, here: number) {
    // Give the sound each row's next ring a moment ahead, so it lands exactly.
    const ahead = clock + 0.16;
    for (let r = 0; r < this.rows; r++) {
      const w = this.woke[r] as number;
      if (w < 0) continue;
      const b = this.beat[r] as (typeof this.beat)[number];
      const round = Math.floor((ahead / STEP - b.step) / STEPS);
      const at = (round * STEPS + b.step) * STEP;
      if (round === b.last || at < clock - 0.02 || at < w) continue;
      b.last = round;
      // New ones ring out; the ones behind you settle into the pattern.
      const age = Math.max(0, clock - b.since);
      const far = Math.abs((r + 0.5) * PATCH + this.from - here);
      const volume = (0.3 + 0.7 * Math.exp(-age / 7)) * (1 / (1 + far * 0.035));
      this.rings.push({ at, row: r, column: b.column, strength: 0.35 + 0.65 * Math.exp(-age / 9) });
      if (toAudio) audio.note('patch', b.note, toAudio(at), { volume: volume * 0.62, pan: b.pan });
    }

    // Rings run out across the quilt from the patch that sounded.
    const decay = Math.exp(-dt * 3.4);
    for (let i = 0; i < this.cells; i++) this.flash[i]! *= decay;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const g = this.rings[i] as (typeof this.rings)[number];
      const age = clock - g.at;
      if (age < 0) continue;
      if (age > 0.6) {
        this.rings.splice(i, 1);
        continue;
      }
      const reach = age * 16;
      for (let dr = -1; dr <= 1; dr++) {
        const r = g.row + dr;
        if (r < 0 || r >= this.rows) continue;
        for (let c = 0; c < ACROSS; c++) {
          const d = Math.hypot(c - g.column, dr * 2.6);
          const on = Math.exp(-((d - reach) ** 2) * 0.9) * g.strength * Math.exp(-d * 0.2) * (dr ? 0.4 : 1);
          const k = r * ACROSS + c;
          if (on > (this.flash[k] as number)) this.flash[k] = on;
        }
      }
    }
    for (let r = 0; r < this.rows; r++) {
      const awake = (this.woke[r] as number) >= 0;
      let sum = 0;
      for (let c = 0; c < ACROSS; c++) {
        const k = r * ACROSS + c;
        const to = awake ? 0.82 : 0.34 + 0.05 * Math.sin(clock * 0.8 + r * 0.7 + c * 1.3);
        this.level[k]! += (to - (this.level[k] as number)) * (1 - Math.exp(-dt * 2.2));
        lamps.set(this.first + k, this.level[k] as number, this.flash[k] as number);
        sum += (this.level[k] as number) * (1 + 1.6 * (this.flash[k] as number));
      }
      for (let e = 0; e < 3; e++) glow.setLevel(glowFirst + r * 3 + e, (sum / ACROSS) * 1.15);
    }
  }

  dispose() {
    for (const m of this.made) m.dispose();
  }
}
