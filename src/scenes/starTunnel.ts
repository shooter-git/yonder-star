import { Color, Group, MeshStandardMaterial, type Ray, Vector2, Vector3 } from 'three';
import type { Tier } from '../chapters/types.ts';
import { seeded } from '../engine/branches.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import type { Lamp, Lamps } from '../engine/lamps.ts';
import type { Path } from '../engine/rig.ts';
import { glowlit } from '../engine/shared.ts';
import { struts } from './lightTree.ts';
import { TINT } from './wrapped.ts';

const RADIUS = 5.5;
/** How high its half circle stands on its legs (m). */
const LEG = 0.5;
/** From hoop to hoop (m). */
const BAY = 3.4;
const RAYS = 27;
const ICE = new Color(0.16, 0.5, 1);
const DEEP = new Color(0.2, 0.2, 1);
const VIOLET = new Color(0.45, 0.16, 1);
const PALE = new Color(1, 0.86, 0.68);
const GOLD = new Color(1, 0.66, 0.24);

/** The one that's hiding twinkles in the tune's own rhythm (s into four seconds); all the others keep the beat. */
export const CALL = [0.75, 1, 1.25, 1.75];
export const CALL_EVERY = 4;

export interface Pinned {
  at: Vector3;
  /** How far along the road it is (m). */
  s: number;
  /** Which side: −1 left, 1 right. */
  side: number;
  /** Which of the ten notes it sings. */
  note: number;
}

/**
 * The tunnel of stars: strings of white lamps running its whole length, so they burst from the road's
 * vanishing point like rays; hoops of blue and violet; and blue stars pinned between them, every one
 * twinkling in time. All of them can turn gold.
 */
export class StarTunnel {
  readonly group = new Group();
  readonly lamps: Lamp[] = [];
  readonly glow: GlowLight[] = [];
  readonly stars: Pinned[] = [];
  readonly bays: number;
  readonly cells: number;
  /** The one that isn't a lamp at all (its index), or −1. */
  hiding = -1;
  /** How much easier it is to pick out (0–1). */
  hint = 0;
  /** 0–1: everything too bright to see by, for a moment. */
  dazzle = 0;
  private readonly gold: Float32Array;
  private readonly flash: Float32Array;
  private readonly hold: Float32Array;
  private readonly due: { star: number; at: number; strength: number; stay: boolean }[] = [];
  private readonly waves: { s: number; at: number; strength: number }[] = [];
  private readonly made: { dispose(): void }[] = [];
  private readonly p = new Vector2();
  private readonly t = new Vector2();
  private readonly starCell: number;

  constructor(
    private readonly path: Path,
    readonly from: number,
    to: number,
    private readonly first: number,
    tier: Tier,
  ) {
    const rand = seeded(8398);
    const fine = tier === 'high' ? 1 : tier === 'mid' ? 1.3 : 1.8;
    this.bays = Math.round((to - from) / BAY);
    const end = from + this.bays * BAY;

    // Rays: strings from end to end, bowing a little between the hoops.
    for (let k = 0; k < RAYS; k++) {
      const a = (0.035 + (0.93 * k) / (RAYS - 1)) * Math.PI;
      const gap = 0.2 * fine;
      const n = Math.round((this.bays * BAY) / gap);
      for (let i = 0; i < n; i++) {
        const s = from + (i + 0.5) * gap;
        const f = ((s - from) / BAY) % 1;
        const r = RADIUS - 0.05 - 0.1 * Math.sin(Math.PI * f) * (0.8 + 0.4 * Math.sin(k * 2.1));
        this.lamps.push({ at: this.on(s, a + (rand() - 0.5) * 0.006, r), color: PALE, size: 0.05, brightness: 5.4 * Math.sqrt(fine), cell: first + this.bays + 1 + Math.min(this.bays - 1, Math.floor((s - from) / BAY)), own: rand() });
      }
    }
    // Hoops, blue and violet by turns.
    for (let b = 0; b <= this.bays; b++) {
      const s = from + b * BAY;
      const n = Math.round((Math.PI * RADIUS) / (0.115 * fine));
      const c = b % 3 === 1 ? VIOLET : b % 3 === 2 ? ICE : DEEP;
      for (let i = 0; i <= n; i++) this.lamps.push({ at: this.on(s, (i / n) * Math.PI, RADIUS), color: c, size: 0.055, brightness: (c === VIOLET ? 6.5 : 8) * Math.sqrt(fine), cell: first + b, own: rand() });
      for (const e of [0, Math.PI]) for (let y = 0.12; y < LEG; y += 0.12) this.lamps.push({ at: this.on(s, e, RADIUS).setY(y), color: c, size: 0.055, brightness: 6, cell: first + b, own: rand() });
    }

    // The stars, three or four to a bay, never two at the same height side by side.
    this.starCell = first + this.bays * 2 + 1;
    const places: [number, number, number][] = [];
    for (let b = 0; b < this.bays; b++) {
      const many = b % 2 ? 4 : 3;
      for (let j = 0; j < many; j++) {
        const f = (j + 0.5 + (rand() - 0.5) * 0.4) / many;
        places.push([from + (b + 0.3 + ((j * 0.37 + b * 0.21) % 0.45)) * BAY, (0.13 + 0.74 * f) * Math.PI, 0.44 + rand() * 0.2]);
      }
    }
    const N = places.length;
    this.cells = this.bays * 2 + 1 + N * 2;
    this.gold = new Float32Array(N);
    this.flash = new Float32Array(N);
    this.hold = new Float32Array(N);
    places.forEach(([s, a, size], i) => {
      const at = this.on(s, a, RADIUS - 0.42);
      this.path.at(s, this.p, this.t);
      const across = new Vector3(-this.t.y, 0, this.t.x);
      this.stars.push({ at, s, side: Math.cos(a) > 0 ? 1 : -1, note: (i * 3 + (i >> 2)) % 10 });
      const turn = (rand() - 0.5) * 0.5;
      const corner = (k: number) => {
        const r = size * (k % 2 ? 0.42 : 1);
        const w = turn + (k / 10) * Math.PI * 2 + Math.PI / 2;
        return at.clone().addScaledVector(across, Math.cos(w) * r).add(new Vector3(0, Math.sin(w) * r, 0));
      };
      const side = tier === 'low' ? 3 : 5;
      for (let k = 0; k < 10; k++) {
        const p = corner(k);
        const q = corner((k + 1) % 10);
        for (let j = 0; j < side; j++) {
          const at2 = p.clone().lerp(q, j / side);
          const own = rand();
          this.lamps.push({ at: at2, color: ICE, size: 0.05, brightness: 9, cell: this.starCell + i, own });
          this.lamps.push({ at: at2, color: GOLD, size: 0.062, brightness: 9, cell: this.starCell + N + i, own });
        }
      }
    });

    const steel = glowlit(new MeshStandardMaterial({ color: 0x777487, roughness: 0.45, metalness: 0.4 }), { key: 'steel', glow: 0.8 });
    this.made.push(steel);
    const pipes: [Vector3, Vector3, number][] = [];
    for (let b = 0; b <= this.bays; b++) {
      const s = from + b * BAY;
      for (let k = 0; k < 22; k++) pipes.push([this.on(s, (k / 22) * Math.PI, RADIUS + 0.05), this.on(s, ((k + 1) / 22) * Math.PI, RADIUS + 0.05), 0.03]);
      for (const e of [0, Math.PI]) pipes.push([this.on(s, e, RADIUS + 0.05).setY(0), this.on(s, e, RADIUS + 0.05), 0.035]);
    }
    for (const u of [0.02, 0.25, 0.5, 0.75, 0.98]) for (let b = 0; b < this.bays; b++) pipes.push([this.on(from + b * BAY, u * Math.PI, RADIUS + 0.05), this.on(from + (b + 1) * BAY, u * Math.PI, RADIUS + 0.05), 0.016]);
    this.group.add(struts(pipes, steel));

    for (let s = from + 1; s < end; s += 5.1) {
      this.path.at(s, this.p, this.t);
      this.glow.push({ x: this.p.x, z: this.p.y, radius: 9, y: 3.2, color: Math.round(s) % 2 ? new Color(0.3, 0.24, 1) : new Color(0.2, 0.34, 1), intensity: 0.8 });
    }
  }

  /** A place on the tunnel: how far along, how far round (0 on the right, π on the left), how far out. */
  on(s: number, a: number, r: number, out = new Vector3()) {
    this.path.at(s, this.p, this.t);
    const off = Math.cos(a) * r;
    return out.set(this.p.x - this.t.y * off, LEG + Math.sin(a) * r, this.p.y + this.t.x * off);
  }

  /** The best star to hide in, about here and on this side. */
  near(s: number, side: number, height: number): number {
    let best = 0;
    let least = Infinity;
    this.stars.forEach((p, i) => {
      const d = Math.abs(p.s - s) + (p.side === side ? 0 : 3) + Math.abs(p.at.y - height) * 1.3 + (i === this.hiding ? 50 : 0);
      if (d < least) {
        least = d;
        best = i;
      }
    });
    return best;
  }

  /** The star along this ray, or −1. */
  pick(ray: Ray, reach = 26): number {
    let best = -1;
    let least = 1;
    this.stars.forEach((p, i) => {
      const far = p.at.distanceTo(ray.origin);
      if (far > reach) return;
      const d = ray.distanceToPoint(p.at) / (0.62 + far * 0.018);
      if (d < least) {
        least = d;
        best = i;
      }
    });
    return best;
  }

  /** One star rings, gold. */
  ring(i: number, strength = 1) {
    this.gold[i] = Math.max(this.gold[i] as number, strength);
  }

  /**
   * They answer, one after another, outward from here (`now`: the music's clock; `speed`, m a second), and
   * a light runs along the strings with them. `stay`: they stay gold. Returns who answers when, nearest first.
   */
  answer(from: Vector3, s: number, now: number, speed: number, reach: number, stay = false) {
    const out: { star: number; at: number }[] = [];
    this.stars.forEach((p, i) => {
      const d = p.at.distanceTo(from);
      if (d > reach) return;
      // (on the sixteenths, so it's music)
      const at = Math.ceil((now + d / speed) * 8) / 8;
      this.due.push({ star: i, at, strength: 1 - 0.5 * (d / reach), stay });
      out.push({ star: i, at });
    });
    this.waves.push({ s, at: now, strength: stay ? 1 : 0.7 });
    return out.sort((a, b) => a.at - b.at);
  }

  /** A light runs both ways along the strings from here. */
  wave(s: number, now: number, strength = 0.7) {
    this.waves.push({ s, at: now, strength });
  }

  update(dt: number, now: number, lights: Lamps, spread = 14) {
    const N = this.stars.length;
    for (let i = this.due.length - 1; i >= 0; i--) {
      const d = this.due[i] as (typeof this.due)[number];
      if (now < d.at) continue;
      this.gold[d.star] = Math.max(this.gold[d.star] as number, d.strength);
      if (d.stay) this.hold[d.star] = 1;
      this.due.splice(i, 1);
    }
    for (let i = this.waves.length - 1; i >= 0; i--) if (now - (this.waves[i] as { at: number }).at > 9) this.waves.splice(i, 1);
    const fall = Math.exp(-dt * 1.9);
    for (let i = 0; i < N; i++) {
      const rest = (this.hold[i] as number) * (0.42 + 0.4 * Math.exp(-(((now - (i % 4) * 0.5) % 2) + 2) % 2 * 3));
      this.gold[i] = Math.max(rest, (this.gold[i] as number) * fall);
      let f: number;
      if (i === this.hiding) {
        const x = ((now % CALL_EVERY) + CALL_EVERY) % CALL_EVERY;
        f = 0;
        for (const on of CALL) if (x >= on) f = Math.max(f, Math.exp(-(x - on) * 5));
        f *= 1.5 + this.hint;
      } else {
        const x = (((now - (i % 4) * 0.5) % 2) + 2) % 2;
        f = Math.exp(-x * 3.2) * (1 - 0.45 * this.hint);
      }
      const g = this.gold[i] as number;
      lights.set(this.starCell + i, (0.4 + 0.85 * f) * (1 - Math.min(0.85, g)) + this.dazzle * 1.5, Math.min(1, f * 0.4 + this.dazzle));
      lights.set(this.starCell + N + i, g * 1.25, g * 0.5);
    }
    const along = (s: number) => {
      let w = 0;
      for (const v of this.waves) {
        const d = Math.abs(s - v.s) - (now - v.at) * spread;
        w = Math.max(w, v.strength * Math.exp(-((d / 3.4) ** 2)));
      }
      return w;
    };
    for (let b = 0; b <= this.bays; b++) {
      const w = along(this.from + b * BAY);
      // The hoops breathe toward you, one every beat.
      const x = (((now * 2 + b) % 8) + 8) % 8;
      lights.set(this.first + b, 0.72 + 0.35 * Math.exp(-x * 1.4) + w * 1.2 + this.dazzle, w * 0.5 + this.dazzle * 0.6);
      if (b < this.bays) lights.set(this.first + this.bays + 1 + b, 0.62 + 0.9 * along(this.from + (b + 0.5) * BAY) + this.dazzle * 1.3, w * 0.4 + this.dazzle * 0.7);
    }
  }

  dispose() {
    for (const m of this.made) m.dispose();
  }
}

/** Kept where other things can see it: what colour a gold star is. */
export const STAR_GOLD = GOLD;
export const STAR_TINTS = [TINT.blue, TINT.violet];
