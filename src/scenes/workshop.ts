import { BoxGeometry, CanvasTexture, CircleGeometry, Color, ConeGeometry, CylinderGeometry, Group, MeshStandardMaterial, PlaneGeometry, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, type Vector3 } from 'three';
import { seeded } from '../engine/branches.ts';
import { glowlit } from '../engine/shared.ts';
import { Kit, snowy } from './kit.ts';
import { Puffs } from './puffs.ts';
import { TINT } from './wrapped.ts';

const W = 10.5;
const D = 7.6;
const EAVE = 3.05;
const RIDGE = 6.5;
const ICE = new Color(0.72, 0.86, 1);

/** A thick lie of snow: a slab with a rounded, uneven top and soft drooping edges. */
export function drift(long: number, thick: number, deep: number, seed: number): BoxGeometry {
  const geo = new BoxGeometry(long, thick, deep, Math.ceil(long * 5), 3, Math.ceil(deep * 5));
  const p = geo.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const u = 1 - Math.abs(x) / (long / 2);
    const v = 1 - Math.abs(z) / (deep / 2);
    const lumps = Math.sin(x * 1.7 + seed) * Math.sin(z * 1.3 + seed * 2.1) * 0.35 + Math.sin(x * 4.1 + z * 3.3 + seed) * 0.16;
    const edge = Math.max(0, Math.min(1, Math.min(u * long, v * deep) / 0.55));
    const round = Math.sqrt(1 - (1 - edge) ** 2);
    if (y > 0) p.setY(i, y * (0.35 + 0.65 * round) + lumps * thick * 0.42 * round);
    else p.setY(i, y - (1 - round) * thick * (0.25 + 0.3 * Math.sin(x * 2.3 + z * 2.9 + seed)));
    const out = 1 + (Math.sin(x * 3.1 + z * 2.7 + seed * 1.7) * 0.02 + (y > 0 ? -0.012 : 0.006));
    p.setX(i, x * out);
    p.setZ(i, z * out);
  }
  geo.computeVertexNormals();
  return geo;
}

/** What you see through its windows: lamplight, shelves, and a great many toys nearly finished. */
function shelves(seed: number): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 288;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const rand = seeded(seed);
  const back = g.createRadialGradient(190, 60, 10, 190, 130, 260);
  back.addColorStop(0, '#ffd890');
  back.addColorStop(0.45, '#e8932f');
  back.addColorStop(1, '#6e2c0a');
  g.fillStyle = back;
  g.fillRect(0, 0, 384, 288);
  const toys = ['#8e1b1b', '#1d4f7a', '#2c6b3a', '#5b2b70', '#8a4a12', '#23323f'];
  const shelf = (y: number) => {
    g.fillStyle = '#3a1705';
    g.fillRect(0, y, 384, 9);
    let x = 12 + rand() * 14;
    while (x < 360) {
      const h = 28 + rand() * 34;
      g.fillStyle = toys[Math.floor(rand() * toys.length)] as string;
      const k = Math.floor(rand() * 7);
      g.beginPath();
      if (k === 0) g.arc(x + h * 0.35, y - h * 0.35, h * 0.35, 0, 7); // a ball
      else if (k === 1) {
        // a drum
        g.rect(x, y - h * 0.62, h * 0.8, h * 0.62);
        g.fill();
        g.fillStyle = '#f0d9a8';
        g.fillRect(x, y - h * 0.62, h * 0.8, 4);
        g.beginPath();
      } else if (k === 2) {
        // blocks
        for (const [i, j] of [[0, 0], [1, 0], [0.5, 1]] as const) g.rect(x + i * h * 0.42, y - (j + 1) * h * 0.4, h * 0.38, h * 0.38);
      } else if (k === 3) {
        // a boat
        g.moveTo(x, y - h * 0.3);
        g.lineTo(x + h, y - h * 0.3);
        g.lineTo(x + h * 0.8, y);
        g.lineTo(x + h * 0.2, y);
        g.closePath();
        g.moveTo(x + h * 0.5, y - h);
        g.lineTo(x + h * 0.5, y - h * 0.38);
        g.lineTo(x + h * 0.95, y - h * 0.38);
      } else if (k === 4) {
        // a rocking horse, more or less
        g.ellipse(x + h * 0.5, y - h * 0.45, h * 0.32, h * 0.16, 0, 0, 7);
        g.rect(x + h * 0.7, y - h * 0.95, h * 0.14, h * 0.5);
        g.ellipse(x + h * 0.84, y - h * 0.9, h * 0.17, h * 0.1, 0.5, 0, 7);
        g.rect(x + h * 0.25, y - h * 0.4, h * 0.08, h * 0.35);
        g.rect(x + h * 0.66, y - h * 0.4, h * 0.08, h * 0.35);
      } else if (k === 5) {
        // a top
        g.moveTo(x, y - h * 0.55);
        g.lineTo(x + h * 0.7, y - h * 0.55);
        g.lineTo(x + h * 0.35, y);
        g.closePath();
        g.rect(x + h * 0.31, y - h * 0.8, h * 0.08, h * 0.3);
      } else {
        // a small house
        g.rect(x, y - h * 0.55, h * 0.7, h * 0.55);
        g.moveTo(x - 3, y - h * 0.55);
        g.lineTo(x + h * 0.35, y - h);
        g.lineTo(x + h * 0.7 + 3, y - h * 0.55);
      }
      g.fill();
      x += h * 0.95 + 10 + rand() * 16;
    }
  };
  shelf(96);
  shelf(186);
  shelf(279);
  // A lamp on a cord.
  g.strokeStyle = '#2a1204';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(190, 0);
  g.lineTo(190, 26);
  g.stroke();
  g.fillStyle = '#fff3cf';
  g.beginPath();
  g.arc(190, 34, 11, 0, 7);
  g.fill();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * The workshop: a log house under too much snow, lamplight and shelves of toys in its windows, and a
 * brass key in its side, as big as a cartwheel, that somebody keeps wound. It ticks round a notch on
 * every beat, and every other bar the chimney blows a smoke ring made of sparks.
 */
export class Workshop {
  readonly kit: Kit;
  readonly puffs: Puffs;
  private readonly key = new Group();
  private readonly panes: MeshStandardMaterial[] = [];
  private notch = 0;
  private turned = 0;
  private lastBar = -1;
  private warm = 0;

  constructor(position: Vector3, yaw: number, cell: number) {
    const kit = (this.kit = new Kit(position, yaw, 0.82));
    const snow = kit.keep(snowy());
    const rand = seeded(61);
    const F = D / 2;
    const log = [0x7a4a28, 0x86532e, 0x6c4022, 0x8f5c35];
    // Walls: whole logs, notched at the corners, round the door and windows.
    const holes: [number, number, number, number][] = [
      [-1.05, 1.05, 0, 2.5],
      [-4.15, -1.95, 0.95, 2.45],
      [1.95, 4.15, 0.95, 2.45],
    ];
    const r = 0.18;
    for (let i = 0, y = r; y < RIDGE - 0.35; i++, y += r * 1.86) {
      const half = y < EAVE ? W / 2 + 0.24 : ((W / 2) * (RIDGE - y)) / (RIDGE - EAVE) - 0.12;
      let from = -half;
      const cuts = holes.filter(([, , a, b]) => y > a - 0.02 && y < b + 0.02).sort((a, b) => a[0] - b[0]);
      const runs: [number, number][] = [];
      for (const [a, b] of cuts) {
        runs.push([from, a]);
        from = b;
      }
      runs.push([from, half]);
      for (const [a, b] of runs) {
        const c = log[Math.floor(rand() * log.length)] as number;
        kit.rod(r, r * (0.94 + rand() * 0.08), b - a, c, { x: (a + b) / 2, y, z: F, rz: Math.PI / 2 }, 10);
        if (y < EAVE) for (const e of [a, b]) if (Math.abs(e) > W / 2) kit.part(new CircleGeometry(r * 0.96, 10), 0xc99a66, { x: e + Math.sign(e) * 0.004, y, z: F, ry: (Math.sign(e) * Math.PI) / 2 });
      }
      if (y < EAVE) for (const e of [-1, 1]) kit.rod(r, r, D + 0.5, log[(i + 1) % 4] as number, { x: e * (W / 2), y: y + r * 0.9, z: 0, rx: Math.PI / 2 }, 10);
    }
    kit.box(W - 0.2, EAVE + 0.1, D - 0.25, 0x3a2010, { y: EAVE / 2, z: -0.04 });
    const gable = new Shape();
    gable.moveTo(-W / 2, EAVE);
    gable.lineTo(0, RIDGE);
    gable.lineTo(W / 2, EAVE);
    for (const z of [F - 0.08, -F]) kit.part(new ShapeGeometry(gable), 0x3a2010, { z, ry: z < 0 ? Math.PI : 0 });

    // Windows: four panes, a painted frame, shutters, and snow on the sill.
    for (const [i, e] of [-1, 1].entries()) {
      const map = kit.keep(shelves(70 + i));
      const pane = kit.keep(glowlit(new MeshStandardMaterial({ color: 0x120a06, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 1.5, roughness: 0.2 }), { key: 'pane', glow: 0.3 }));
      this.panes.push(pane);
      const x = e * 3.05;
      kit.part(new PlaneGeometry(2.2, 1.5), 0xffffff, { x, y: 1.7, z: F + 0.02 }, pane);
      for (const o of [-1.1, 0, 1.1]) kit.box(o ? 0.13 : 0.06, 1.62, 0.1, 0xf2ead8, { x: x + o, y: 1.7, z: F + 0.13 });
      for (const o of [-0.75, 0, 0.75]) kit.box(2.3, o ? 0.13 : 0.06, 0.1, 0xf2ead8, { x, y: 1.7 + o, z: F + 0.13 });
      for (const o of [-1, 1]) {
        kit.round(0.62, 1.56, 0.07, 0.02, 0x1f5c3c, { x: x + o * 1.5, y: 1.7, z: F + 0.2 });
        for (const h of [-0.4, 0.4]) kit.part(new ShapeGeometry(heart(0.13)), 0xf2ead8, { x: x + o * 1.5, y: 1.7 + h, z: F + 0.245 });
      }
      kit.part(drift(2.5, 0.16, 0.34, 3 + i), 0xffffff, { x, y: 0.98, z: F + 0.22 }, snow);
      kit.shine(x, 1.2, F + 1.4, 4.2, new Color(1, 0.58, 0.22), 1.25);
      // A string of small colours round each.
      kit.string([[x - 1.18, 0.95, F + 0.24], [x - 1.18, 2.52, F + 0.24], [x + 1.18, 2.52, F + 0.24], [x + 1.18, 0.95, F + 0.24]], 0.15, [TINT.red, TINT.green, TINT.gold, TINT.blue, TINT.rose], { size: 0.042, brightness: 5, cell });
    }
    // The door: red planks, a round top, a wreath.
    for (let i = 0; i < 6; i++) kit.round(0.3, 2.38 - Math.abs(i - 2.5) * 0.06, 0.1, 0.02, i % 2 ? 0xa8201c : 0xb82a22, { x: -0.77 + i * 0.308, y: 1.19 - Math.abs(i - 2.5) * 0.03, z: F + 0.06 });
    for (const e of [-1, 1]) kit.box(0.17, 2.6, 0.2, 0xf2ead8, { x: e * 1.02, y: 1.3, z: F + 0.12 });
    kit.box(2.4, 0.2, 0.24, 0xf2ead8, { y: 2.58, z: F + 0.12 });
    for (const y of [0.55, 1.95]) kit.box(1.5, 0.07, 0.03, 0x2a2622, { x: -0.1, y, z: F + 0.13 });
    kit.part(new SphereGeometry(0.07, 12, 8), 0xe8b64a, { x: 0.6, y: 1.12, z: F + 0.17 });
    kit.part(drift(2.7, 0.24, 0.55, 9), 0xffffff, { y: 2.78, z: F + 0.24 }, snow);
    wreath(kit, 0, 1.62, F + 0.2, 0.36, cell);
    wreath(kit, 0, 4.45, F + 0.24, 0.72, cell);
    // Lanterns either side of it.
    for (const e of [-1, 1]) {
      kit.box(0.05, 0.05, 0.3, 0x241f1c, { x: e * 1.45, y: 2.25, z: F + 0.3 }).rod(0.1, 0.13, 0.24, 0x241f1c, { x: e * 1.45, y: 2.05, z: F + 0.42 }, 6);
      kit.lamps.push({ at: kit.at(e * 1.45, 2.03, F + 0.46), color: new Color(1, 0.62, 0.25), size: 0.17, brightness: 5, cell });
    }
    kit.shine(0, 1.6, F + 2.2, 6.5, new Color(1, 0.62, 0.3), 1.2);
    kit.shine(0, 3, F + 1, 11, new Color(0.62, 0.74, 1), 0.45);

    // The roof: boards, and far too much snow, hanging over at the edges.
    const run = W / 2 + 0.95;
    const rise = ((RIDGE - EAVE) / (W / 2)) * run;
    const slope = Math.hypot(run, rise);
    const tilt = Math.atan2(rise, run);
    for (const e of [-1, 1]) {
      const mx = (e * run) / 2;
      const my = RIDGE + 0.12 - rise / 2;
      kit.box(slope, 0.14, D + 1.7, 0x4a2c18, { x: mx, y: my, rz: -e * tilt });
      kit.part(drift(slope + 0.25, 0.5, D + 1.95, 5 + e), 0xffffff, { x: mx + e * 0.02, y: my + 0.32, rz: -e * tilt }, snow);
      // Big old-fashioned bulbs up the front edge, and icicles of light under it.
      const z = D / 2 + 0.92;
      const eave: [number, number, number] = [e * run, RIDGE + 0.05 - rise, z];
      kit.string([eave, [0, RIDGE + 0.05, z]], 0.34, [TINT.red, TINT.gold, TINT.green, TINT.blue, TINT.warm], { size: 0.1, brightness: 4.2, cell });
      const n = 34;
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n;
        const x = eave[0] * (1 - f);
        const y = eave[1] + (RIDGE + 0.05 - eave[1]) * f - 0.12;
        const drop = [0.3, 0.62, 0.42, 0.86, 0.36, 0.7][i % 6] as number;
        for (let k = 0; k < drop / 0.1; k++) kit.lamps.push({ at: kit.at(x, y - k * 0.1, z), color: ICE, size: 0.036, brightness: 5.5, cell, own: rand() });
      }
      // …and along the eaves, with some real ones.
      for (let i = 0; i < 30; i++) {
        const zz = -D / 2 - 0.7 + (i / 29) * (D + 1.55);
        const drop = [0.36, 0.72, 0.5, 0.95][i % 4] as number;
        for (let k = 0; k < drop / 0.11; k++) kit.lamps.push({ at: kit.at(eave[0], eave[1] - 0.1 - k * 0.11, zz), color: ICE, size: 0.036, brightness: 5.5, cell, own: rand() });
        if (i % 2) kit.part(new ConeGeometry(0.035 + rand() * 0.03, 0.3 + rand() * 0.45, 6), 0xbcd6ff, { x: eave[0] + e * 0.12, y: eave[1] - 0.05, z: zz + 0.05, rx: Math.PI });
      }
    }
    kit.part(drift(0.9, 0.42, D + 2, 12), 0xffffff, { y: RIDGE + 0.42 }, snow);

    // Its chimney, with its own hat of snow.
    for (let i = 0; i < 30; i++) kit.round(0.42 + rand() * 0.14, 0.26, 0.42 + rand() * 0.16, 0.06, [0x6f6a68, 0x807a76, 0x5e5957][i % 3] as number, { x: 2.5 + (i % 2 ? 0.24 : -0.24), y: 4.5 + Math.floor(i / 4) * 0.25, z: -0.9 + (i % 4 < 2 ? 0.24 : -0.24) });
    kit.part(drift(1.3, 0.3, 1.3, 15), 0xffffff, { x: 2.5, y: 6.55, z: -0.9 }, snow);
    this.puffs = new Puffs(kit.at(2.5, 6.7, -0.9), new Color(1, 0.72, 0.36).multiplyScalar(3.4), 1.25);

    // The key in its side.
    const brass = kit.keep(glowlit(new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.75 }), { key: 'brass', glow: 1.5 }));
    this.key.position.set(-W / 2 - 0.25, 1.95, 0.9);
    kit.part(new CylinderGeometry(0.13, 0.13, 1.1, 16), 0xe0a845, { rz: Math.PI / 2, x: -0.45 }, brass, this.key);
    kit.part(new CylinderGeometry(0.24, 0.24, 0.16, 20), 0xe0a845, { rz: Math.PI / 2, x: -0.08 }, brass, this.key);
    for (const e of [-1, 1]) {
      kit.part(new TorusGeometry(0.42, 0.115, 12, 32), 0xe0a845, { x: -1.02, z: e * 0.5, ry: Math.PI / 2, sy: 1.15 }, brass, this.key);
    }
    kit.part(new SphereGeometry(0.2, 16, 12), 0xe0a845, { x: -1.02 }, brass, this.key);
    kit.shine(-W / 2 - 2, 1.6, 1.4, 4, new Color(1, 0.72, 0.36), 0.9);
    kit.done();
    kit.group.add(this.key);
  }

  /** `clock`: the music's time (s). `near`: whether its key can be heard. Says true on each tick. */
  update(dt: number, clock: number): boolean {
    const beat = Math.floor(clock * 2);
    let tick = false;
    if (beat !== this.notch) {
      this.notch = beat;
      this.turned += Math.PI / 6;
      tick = true;
    }
    // (it jumps a notch and settles, as clockwork does)
    this.key.rotation.x += (this.turned - this.key.rotation.x) * (1 - Math.exp(-dt * 16));
    const bar = Math.floor(clock / 4);
    if (bar !== this.lastBar) {
      if (this.lastBar >= 0) this.puffs.puff();
      this.lastBar = bar;
      this.warm = 1;
    }
    this.warm *= Math.exp(-dt * 1.4);
    for (const p of this.panes) p.emissiveIntensity = 1.35 + 0.35 * this.warm + 0.06 * Math.sin(clock * 5.1);
    return tick;
  }

  dispose() {
    this.kit.dispose();
    this.puffs.dispose();
  }
}

export function heart(r: number): Shape {
  const s = new Shape();
  s.moveTo(0, -r);
  s.bezierCurveTo(-r * 0.5, -r * 0.45, -r * 1.15, -r * 0.05, -r * 0.95, r * 0.5);
  s.bezierCurveTo(-r * 0.75, r * 1.05, -r * 0.15, r * 0.95, 0, r * 0.45);
  s.bezierCurveTo(r * 0.15, r * 0.95, r * 0.75, r * 1.05, r * 0.95, r * 0.5);
  s.bezierCurveTo(r * 1.15, -r * 0.05, r * 0.5, -r * 0.45, 0, -r);
  return s;
}

/** A wreath of fir, with a red bow and small lamps. */
export function wreath(kit: Kit, x: number, y: number, z: number, r: number, cell: number) {
  const n = Math.round(r * 90);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const o = ((i * 0.618) % 1) - 0.5;
    kit.part(new ConeGeometry(r * 0.13, r * 0.42, 5), i % 3 ? 0x1c4a2a : 0x2a6338, { x: x + Math.cos(a) * r * (1 + o * 0.2), y: y + Math.sin(a) * r * (1 + o * 0.2), z: z + o * r * 0.16, rz: a + o * 2.4, rx: o * 0.9 });
  }
  for (const e of [-1, 1]) {
    kit.part(new SphereGeometry(r * 0.2, 10, 8), 0xc21c22, { x: x + e * r * 0.24, y: y - r * 0.95, z: z + r * 0.2, sx: 1.3, sy: 0.75, sz: 0.5, rz: e * 0.35 });
    kit.box(r * 0.14, r * 0.55, r * 0.05, 0xc21c22, { x: x + e * r * 0.15, y: y - r * 1.3, z: z + r * 0.16, rz: e * 0.25 });
  }
  const bulbs = Math.round(r * 34);
  for (let i = 0; i < bulbs; i++) {
    const a = (i / bulbs) * Math.PI * 2;
    kit.lamps.push({ at: kit.at(x + Math.cos(a) * r * (i % 2 ? 0.9 : 1.1), y + Math.sin(a) * r * (i % 2 ? 0.9 : 1.1), z + r * 0.2), color: TINT.warm, size: 0.04, brightness: 4.5, cell, own: (i * 0.618) % 1 });
  }
}
