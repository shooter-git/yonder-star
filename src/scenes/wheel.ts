import { Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, type MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import type { Tier } from '../chapters/types.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import { type Lamp, Lamps } from '../engine/lamps.ts';
import { Kit, paint } from './kit.ts';
import { TINT } from './wrapped.ts';

export const CARS = 16;
const STEP = (Math.PI * 2) / CARS;
/** Groups of lamps: round the wheel, out from its middle, and in each of three colours. */
const BANDS = 6;
const HUES = 3;
/** From where a car hangs down to its floor. */
export const DROP = 2.95;
const SPREAD = 1.5;

/**
 * The great wheel. It turns about an axis lying along x, so you walk up to the whole face of it; the cars
 * rise on the river's side and come down over the road. Its lamps are drawn in red, white and blue at once,
 * and a pattern decides which of them you see.
 */
export class Wheel {
  /** What stands still, and what turns. */
  readonly frame: Kit;
  readonly turning: Kit;
  readonly glow: GlowLight[] = [];
  readonly cars: { at: Vector3; swing: number }[] = Array.from({ length: CARS }, () => ({ at: new Vector3(), swing: 0 }));
  /** How far round it has gone, and how fast it's going (radians). */
  angle = 0.1;
  speed = 0.085;
  /** 0–1: everything on it at once. */
  flash = 0;
  readonly group = new Group();
  private readonly lamps: Lamps;
  private readonly bodies: InstancedMesh[] = [];
  private readonly strings: Mesh[] = [];
  private readonly string: Lamps;
  private readonly made: { dispose(): void }[] = [];
  private stopAt: { from: number; to: number; t: number; seconds: number; car: number } | null = null;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly one = new Vector3(1, 1, 1);
  private readonly axis = new Vector3(1, 0, 0);

  constructor(
    readonly centre: Vector3,
    readonly radius: number,
    tier: Tier,
    road: { mask: import('three').Texture; bounds: import('three').Vector4 },
  ) {
    const R = radius;
    const steel = 0x3c4258;
    const t = new Kit(centre, 0, 0.45);
    this.turning = t;
    for (const x of [-SPREAD, SPREAD]) {
      for (const [r, w] of [[R, 0.045], [R + 0.7, 0.06], [R * 0.56, 0.035]] as const) t.part(new TorusGeometry(r, w, 6, 96), steel, { x, ry: Math.PI / 2 });
      for (let i = 0; i < CARS; i++) {
        const a = i * STEP;
        t.rod(0.045, 0.026, R - 0.7, steel, { x: x * 0.86, y: Math.sin(a) * (R + 0.9) * 0.5, z: -Math.cos(a) * (R + 0.9) * 0.5, rx: -(Math.PI / 2 - a) * 1 }, 6);
      }
    }
    for (let i = 0; i < CARS; i++) t.rod(0.05, 0.05, SPREAD * 2, steel, { y: Math.sin(i * STEP) * R, z: -Math.cos(i * STEP) * R, rz: Math.PI / 2 }, 8);
    t.rod(0.95, 0.95, SPREAD * 2 + 0.3, 0xc9b98a, { rz: Math.PI / 2 }, 24);
    for (const x of [-SPREAD - 0.2, SPREAD + 0.2]) t.part(new SphereGeometry(0.8, 20, 12), 0xe9d9a4, { x, sx: 0.45 });
    t.done();

    const every = tier === 'low' ? 1.8 : tier === 'mid' ? 1.35 : 1;
    const lamps: Lamp[] = [];
    const hue = [TINT.white, new Color(1, 0.035, 0.03), new Color(0.05, 0.13, 1)];
    const power = [4.2, 5.4, 9.5];
    const put = (x: number, a: number, r: number, band: number) => {
      const sector = ((Math.round(a / STEP) % CARS) + CARS) % CARS;
      for (let h = 0; h < HUES; h++)
        lamps.push({ at: new Vector3(x, Math.sin(a) * r, -Math.cos(a) * r), color: hue[h] as Color, size: 0.115, brightness: (power[h] as number) * 1.25, cell: (sector * BANDS + band) * HUES + h, own: (lamps.length * 0.618) % 1 });
    };
    for (const e of [-1, 1]) {
      const face = e * (SPREAD + 0.1);
      const ring = (r: number, band: number, gap: number) => {
        const n = Math.round((2 * Math.PI * r) / (gap * every));
        for (let i = 0; i < n; i++) put(face, (i / n) * Math.PI * 2, r, band);
      };
      ring(R + 0.76, 5, 0.27);
      ring(R, 5, 0.55);
      ring(R * 0.56, 4, 0.34);
      for (let i = 0; i < CARS; i++) {
        const n = Math.round((R - 2.4) / (0.32 * every));
        for (let k = 0; k < n; k++) {
          const f = (k + 0.5) / n;
          put(e * (SPREAD * (0.9 + 0.1 * f) + 0.08), i * STEP, 1.5 + f * (R - 2.4), Math.min(3, Math.floor(f * 4)));
        }
      }
      ring(1.05, 0, 0.3);
    }
    this.lamps = new Lamps(lamps, { cells: CARS * BANDS * HUES, road: { ...road, every: tier === 'high' ? 5 : 8, gain: 1.5 } });
    t.group.add(this.lamps.mesh);

    // What holds it up: two great legs each side, a deck to step off, and a rail round it.
    const f = new Kit(new Vector3(centre.x, 0, centre.z), 0, 0.5);
    this.frame = f;
    const H = centre.y;
    for (const e of [-1, 1]) {
      for (const s of [-1, 1]) {
        const foot = R * 0.52;
        const long = Math.hypot(H, foot);
        const lean = Math.atan2(foot, H);
        f.rod(0.26, 0.17, long, 0x7d86a4, { x: e * (SPREAD + 0.75), y: H / 2, z: (s * foot) / 2, rx: -s * lean }, 10);
        f.string([[e * (SPREAD + 1.02), 0.6, s * foot * (1 - 0.6 / H)], [e * (SPREAD + 1.02), H - 0.6, s * foot * (0.6 / H)]], 0.42 * every, [TINT.warm], { size: 0.06, brightness: 4.5 });
        f.box(1.5, 0.5, 1.5, 0x565d72, { x: e * (SPREAD + 0.75), y: 0.25, z: s * foot });
      }
      f.rod(0.14, 0.14, R * 0.5, 0x8d94a8, { x: e * (SPREAD + 0.75), y: H * 0.5, rx: Math.PI / 2 }, 8);
    }
    f.round(4.6, 0.62, 6.4, 0.08, 0x7a4a30, { y: 0.32, z: 2.3 });
    for (let i = 0; i < 8; i++) f.box(4.5, 0.03, 0.72, i % 2 ? 0x8b5a3c : 0x7c4d33, { y: 0.645, z: -0.5 + i * 0.8 });
    for (const e of [-1, 1]) {
      f.string([[e * 2.2, 1.55, -0.6], [e * 2.2, 1.55, 5.3]], 0.3, [TINT.warm, new Color(1, 0.1, 0.06)], { size: 0.045, brightness: 5 });
      for (let i = 0; i < 5; i++) f.rod(0.04, 0.04, 1, 0xe8dcc0, { x: e * 2.2, y: 1.1, z: -0.6 + i * 1.47 }, 8);
      f.box(0.07, 0.07, 6, 0xe8dcc0, { x: e * 2.2, y: 1.55, z: 2.35 });
    }
    for (let i = 0; i < 3; i++) f.round(3, 0.21, 0.42, 0.03, 0x6b4029, { y: 0.52 - i * 0.2, z: 5.7 + i * 0.36 });
    f.done();
    f.shine(0, 1, 3, 9, TINT.warm, 0.9);
    this.glow.push(...f.glow, { x: centre.x + 9, z: centre.z, radius: 25, y: 4, color: new Color(1, 0.8, 0.75), intensity: 0.55 }, { x: centre.x - 9, z: centre.z, radius: 25, y: 4, color: new Color(0.7, 0.75, 1), intensity: 0.5 });

    // The cars: a round tub, a bench, four posts, a scalloped roof.
    const car = new Kit(new Vector3(), 0, 0.42);
    const both = car.keep(paint(0.45, 1.3));
    both.side = DoubleSide;
    const y = -DROP;
    car.part(new CylinderGeometry(1.2, 0.98, 0.78, 28, 1, true), 0xf1e6cd, { y: y + 0.39 }, both);
    for (let i = 0; i < 14; i++) car.part(new CylinderGeometry(1.215, 1.01, 0.62, 3, 1, true, (i / 14) * Math.PI * 2, Math.PI / 14), 0xb9252a, { y: y + 0.4 }, both);
    car.part(new CylinderGeometry(0.98, 0.98, 0.06, 28), 0x6b4029, { y: y + 0.02 }, both);
    car.part(new TorusGeometry(1.21, 0.05, 8, 40), 0xe9c667, { y: y + 0.78, rx: Math.PI / 2 }, both);
    car.part(new TorusGeometry(0.99, 0.045, 8, 40), 0xe9c667, { y: y + 0.03, rx: Math.PI / 2 }, both);
    car.part(new CylinderGeometry(1.04, 1.04, 0.07, 28, 1, false), 0x000000, { y: y - 0.02 }, both);
    // (two posts, in the wheel's own plane: nothing stands between you and the view)
    for (let i = 0; i < 2; i++) {
      const a = Math.PI / 2 + i * Math.PI;
      car.rod(0.02, 0.02, 1.36, 0xe9c667, { x: Math.cos(a) * 1.1, y: y + 1.45, z: Math.sin(a) * 1.1 }, 8, both);
    }
    car.rod(0.035, 0.035, 0.62, 0xe9c667, { y: -0.3 }, 8, both);
    // (the valance: cream, in scallops)
    for (let i = 0; i < 20; i++) {
      const a = ((i + 0.5) / 20) * Math.PI * 2;
      car.part(new CylinderGeometry(0.21, 0.21, 0.02, 14, 1, false, -Math.PI / 2, Math.PI), 0xf6ecd6, { x: Math.sin(a) * 1.33, y: y + 2.13, z: Math.cos(a) * 1.33, ry: a, rx: Math.PI / 2 }, both);
    }
    car.done();
    const roofs = new Kit(new Vector3(), 0, 0.5);
    const cloth = roofs.keep(paint(0.6, 1.3));
    cloth.side = DoubleSide;
    for (let i = 0; i < 10; i++) roofs.part(new ConeGeometry(1.36, 0.42, 2, 1, true, (i / 10) * Math.PI * 2, Math.PI / 5), i % 2 ? 0xffffff : 0x8f8f8f, { y: y + 2.33 }, cloth);
    roofs.part(new SphereGeometry(0.09, 12, 8), 0xffffff, { y: y + 2.56 }, cloth);
    roofs.done();
    const tints = [0xe0393a, 0xf0b13a, 0x3f63e0, 0xf3ead4].map((c) => new Color(c));
    for (const [kit, tint] of [[car, false], [roofs, true]] as const)
      for (const c of kit.group.children) {
        const im = new InstancedMesh((c as Mesh).geometry, (c as Mesh).material as MeshStandardMaterial, CARS);
        im.frustumCulled = false;
        if (tint) for (let i = 0; i < CARS; i++) im.setColorAt(i, tints[i % 4] as Color);
        this.bodies.push(im);
        this.group.add(im);
      }
    this.made.push(car, roofs);
    const ring: Lamp[] = [];
    const n = tier === 'low' ? 12 : 20;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      ring.push({ at: new Vector3(Math.cos(a) * 1.4, y + 2.13, Math.sin(a) * 1.4), color: TINT.warm, size: 0.045, brightness: 4.5 });
    }
    this.string = new Lamps(ring);
    for (let i = 0; i < CARS; i++) {
      const s = i === 0 ? this.string.mesh : new Mesh(this.string.mesh.geometry, this.string.mesh.material);
      s.frustumCulled = false;
      s.renderOrder = 10;
      if (i) s.onBeforeRender = this.string.mesh.onBeforeRender;
      this.strings.push(s);
      this.group.add(s);
    }
    this.group.add(t.group, f.group);
    this.place(0);
  }

  /** Where a car's floor is. */
  floor(car: number, out = new Vector3()): Vector3 {
    return out.copy((this.cars[car] as { at: Vector3 }).at).setY((this.cars[car] as { at: Vector3 }).at.y - DROP);
  }

  /** Slows down and stops with the next car that comes round at the deck, and says which one it'll be and when. */
  stopForYou(): { car: number; seconds: number } {
    const bottom = -Math.PI / 2;
    let best = 0;
    let least = 1e9;
    for (let i = 0; i < CARS; i++) {
      const a = this.angle + i * STEP;
      const to = (((bottom - a) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (to > 0.12 && to < least) {
        least = to;
        best = i;
      }
    }
    const seconds = Math.max(0.6, (2 * least) / Math.max(0.05, this.speed));
    this.stopAt = { from: this.angle, to: this.angle + least, t: 0, seconds, car: best };
    return { car: best, seconds };
  }

  update(dt: number, clock: number, beat: number, held: boolean) {
    const before = this.angle;
    if (this.stopAt) {
      const s = this.stopAt;
      s.t = Math.min(s.seconds, s.t + dt);
      const k = s.t / s.seconds;
      this.angle = s.from + (s.to - s.from) * (1 - (1 - k) * (1 - k));
      if (k >= 1) {
        this.stopAt = null;
        this.speed = 0;
      }
    } else if (!held) this.angle += this.speed * dt;
    this.place(dt > 0 ? (this.angle - before) / dt : 0, dt, clock);
    this.pattern(beat);
    this.flash = Math.max(0, this.flash - dt * 0.9);
  }

  private place(rate: number, dt = 0, clock = 0) {
    this.turning.group.rotation.x = this.angle;
    for (let i = 0; i < CARS; i++) {
      const c = this.cars[i] as { at: Vector3; swing: number };
      const a = this.angle + i * STEP;
      c.at.set(this.centre.x, this.centre.y + Math.sin(a) * this.radius, this.centre.z - Math.cos(a) * this.radius);
      const want = rate * 0.35 * Math.cos(a) + 0.012 * Math.sin(clock * 0.9 + i * 1.7);
      c.swing += (want - c.swing) * (1 - Math.exp(-dt * 1.2));
      this.m.compose(c.at, this.q.setFromAxisAngle(this.axis, c.swing), this.one);
      for (const b of this.bodies) b.setMatrixAt(i, this.m);
      const s = this.strings[i] as Mesh;
      s.position.copy(c.at);
      s.quaternion.copy(this.q);
    }
    for (const b of this.bodies) b.instanceMatrix.needsUpdate = true;
  }

  /** What its lamps are doing, by where the music is (s): four figures of eight bars, one melting into the next. */
  private pattern(beat: number) {
    const long = 16;
    const which = Math.floor(beat / long);
    const into = beat / long - which;
    const mix = Math.min(1, Math.max(0, (into - 0.9) / 0.1));
    const step = beat * 4; // eighths
    const mixOf = (n: number, s: number, b: number): [number, number, number] => {
      const out = b / (BANDS - 1);
      if (n % 4 === 0) {
        // Thirds of red, white and blue, going round.
        const k = ((((s - step * 0.25) / CARS) % 1) + 1) % 1;
        const w = [0, 1, 2].map((h) => Math.max(0, 1 - Math.abs(((k * 3 - h + 4.5) % 3) - 1.5) * 1.15)) as [number, number, number];
        return [w[0] * 0.9, w[1], w[2]];
      }
      if (n % 4 === 1) {
        // Rings opening from the middle on the beat.
        const k = (((out * 1.5 - step * 0.125) % 1) + 1) % 1;
        const on = 0.12 + 0.88 * k ** 2.2;
        return b === 5 ? [0.2 + on * 0.5, 0.08, 0.5] : [on, 0.05, 0.35 * (1 - on)];
      }
      if (n % 4 === 2) {
        // A pinwheel.
        const k = (((s * 4) / CARS + out * 1.1 - step * 0.125) % 1 + 1) % 1;
        const on = k < 0.5 ? 1 : 0;
        return [on ? 0.18 : 0.85, on, b === 5 ? 0.7 : 0.05];
      }
      // Blue, with white running through it in threes and twos.
      const beatOf = [0, 3, 6].includes(Math.floor(step) % 8) ? 1 : 0;
      const run = (s * 3 + Math.floor(step)) % 8 === 0 ? 1 : 0;
      return [run * 0.95 + beatOf * 0.18 * (1 - out), b === 5 ? 0.55 : 0, 0.75];
    };
    for (let s = 0; s < CARS; s++)
      for (let b = 0; b < BANDS; b++) {
        const now = mixOf(which, s, b);
        const next = mix > 0 ? mixOf(which + 1, s, b) : now;
        for (let h = 0; h < HUES; h++) {
          const v = (now[h] as number) * (1 - mix) + (next[h] as number) * mix;
          this.lamps.set((s * BANDS + b) * HUES + h, v * (1 - this.flash) + this.flash * (h === 0 ? 1.4 : 0.35), this.flash * 0.6);
        }
      }
  }

  dispose() {
    this.lamps.dispose();
    this.string.dispose();
    this.frame.dispose();
    this.turning.dispose();
    for (const b of this.bodies) b.dispose();
    for (const m of this.made) m.dispose();
  }
}
