import { CanvasTexture, CircleGeometry, Color, ConeGeometry, CylinderGeometry, Group, MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3 } from 'three';
import { seeded } from '../engine/branches.ts';
import { glowlit } from '../engine/shared.ts';
import { Kit, snowy } from './kit.ts';
import { Puffs } from './puffs.ts';
import { TINT } from './wrapped.ts';
import { drift } from './workshop.ts';

const CARS = 3;
const TITLES = [
  'The Moon Went Home', 'Eleven Mittens', 'Soup, Mostly', 'A Bat Named Tuesday', 'One More Page', 'Snow for Beginners', 'Who Wound the Clock',
  'Left Shoe, Right Shoe', 'The Long Way Round', 'Small Boats', 'A Field at Night', 'Pie', 'Where the River Sleeps', 'The Owl Said No',
  'Nearly Morning', 'Up', 'The Bear on the Duck', 'Forty Lanterns', 'It Was a Very Big Hat', 'Not Tired',
];
const CLOTH = ['#8c1f28', '#1f4e79', '#256b45', '#6a2c70', '#b5651d', '#22405c', '#a83f5b', '#3b6e71', '#7a5c1e'];

/** The spines of all those books, painted on one page: cloth, gold rules, a title, a small gold thing. */
function spines(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1600;
  c.height = 512;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  TITLES.forEach((title, i) => {
    const x = i * 80;
    g.fillStyle = CLOTH[(i * 4) % CLOTH.length] as string;
    g.fillRect(x, 0, 80, 512);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    for (let k = 0; k < 90; k++) g.fillRect(x + ((k * 37) % 80), (k * 91) % 512, 1, 26);
    g.fillStyle = '#f0c566';
    for (const y of [22, 30, 100, 108, 474, 482]) g.fillRect(x + 7, y, 66, 3);
    g.save();
    g.translate(x + 40, 66);
    g.beginPath();
    if (i % 4 === 0) for (let k = 0; k < 10; k++) g.lineTo(Math.sin((k * Math.PI) / 5) * (k % 2 ? 9 : 21), -Math.cos((k * Math.PI) / 5) * (k % 2 ? 9 : 21));
    else if (i % 4 === 1) {
      g.arc(0, 0, 19, 0.6, 5.4);
      g.arc(9, 0, 13, 5.1, 0.95, true);
    } else if (i % 4 === 2) g.ellipse(0, 0, 11, 19, 0.6, 0, 7);
    else for (let k = 0; k < 4; k++) g.rect(-15 + (k % 2) * 17, -15 + (k >> 1) * 17, 13, 13);
    g.fill();
    g.restore();
    g.save();
    g.translate(x + 41, 128);
    g.rotate(Math.PI / 2);
    let size = 44;
    g.textBaseline = 'middle';
    do g.font = `600 ${--size}px Georgia, 'Times New Roman', serif`;
    while (g.measureText(title).width > 330);
    g.fillStyle = '#ffeec4';
    g.fillText(title, 4, 0);
    g.restore();
  });
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A clock's face; its hands are parts of their own. */
function dial(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#fff4d6';
  g.fillRect(0, 0, 256, 256);
  g.translate(128, 128);
  g.fillStyle = '#2a1a10';
  for (let i = 0; i < 60; i++) {
    g.save();
    g.rotate((i * Math.PI) / 30);
    g.fillRect(i % 5 ? -1 : -3, -118, i % 5 ? 2 : 6, i % 5 ? 9 : 20);
    g.restore();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/**
 * The book train: a small green engine and three open cars loaded with enormous books, standing at a
 * platform with a clock that tells the right time. Pull the bell's cord and its lamps come on, car by
 * car, and the books light up from inside.
 */
export class BookTrain {
  readonly kit: Kit;
  readonly puffs: Puffs;
  /** The bell (world). */
  readonly bell: Vector3;
  /** Its lamp groups: the engine's and then a car at a time. */
  readonly cells = 1 + CARS;
  readonly level = new Float32Array(1 + CARS);
  private readonly ringer = new Group();
  private readonly wheels: Group[] = [];
  private readonly hands: Group[] = [];
  private readonly lit: MeshStandardMaterial[] = [];
  private readonly head: MeshStandardMaterial;
  private rung = 99;
  /** When it was pulled (the music's clock), or −1. */
  since = -1;
  private said = 0;

  constructor(position: Vector3, yaw: number, cell: number, always: number) {
    const kit = (this.kit = new Kit(position, yaw, 0.5));
    const snow = kit.keep(snowy());
    const rand = seeded(88);
    const gold = 0xe2ab42;
    // Rails and ties.
    for (const z of [-0.5, 0.5]) kit.box(20, 0.08, 0.07, 0x8d8a90, { x: -0.6, y: 0.16, z });
    for (let i = 0; i < 26; i++) kit.box(0.24, 0.1, 1.7, 0x3c2716, { x: -10.2 + i * 0.78, y: 0.08 });
    // The engine: everything on it round.
    const E = 5.7;
    const gloss = kit.keep(glowlit(new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.15 }), { key: 'enamel', glow: 1.5 }));
    kit.round(4.3, 0.2, 1.3, 0.05, 0x9f1d20, { x: E, y: 0.78 }, gloss);
    kit.rod(0.64, 0.64, 2.5, 0x1c5a3e, { x: E + 0.8, y: 1.5, rz: Math.PI / 2 }, 32, gloss);
    for (const x of [-0.35, 0.35, 1.05, 1.75]) kit.part(new TorusGeometry(0.645, 0.03, 8, 36), gold, { x: E + 0.35 + x, y: 1.5, ry: Math.PI / 2 }, gloss);
    kit.rod(0.66, 0.6, 0.12, 0x20242a, { x: E + 2.1, y: 1.5, rz: -Math.PI / 2 }, 32, gloss);
    kit.part(new CircleGeometry(0.2, 5), gold, { x: E + 2.17, y: 1.38, ry: Math.PI / 2, rx: 0 }, gloss);
    kit.rod(0.17, 0.2, 0.6, 0x20242a, { x: E + 1.55, y: 2.35 }, 20, gloss).rod(0.2, 0.42, 0.42, 0x20242a, { x: E + 1.55, y: 2.84 }, 24, gloss).rod(0.44, 0.44, 0.07, gold, { x: E + 1.55, y: 3.07 }, 24, gloss);
    kit.part(new SphereGeometry(0.27, 20, 12, 0, 6.3, 0, 1.6), gold, { x: E + 0.75, y: 2.1 }, gloss).rod(0.27, 0.27, 0.12, gold, { x: E + 0.75, y: 2.05 }, 20, gloss);
    kit.part(new SphereGeometry(0.13, 14, 10, 0, 6.3, 0, 1.6), gold, { x: E + 0.12, y: 2.18 }, gloss);
    // Its cab, with a lamp in it and snow on it.
    kit.round(1.35, 1.0, 1.5, 0.05, 0x1c5a3e, { x: E - 1.25, y: 1.35 }, gloss);
    for (const x of [-1.86, -0.64]) for (const z of [-0.7, 0.7]) kit.box(0.12, 0.95, 0.1, 0x1c5a3e, { x: E + x, y: 2.3, z }, gloss);
    kit.round(1.75, 0.12, 1.9, 0.05, 0x9f1d20, { x: E - 1.25, y: 2.82 }, gloss).part(drift(1.7, 0.24, 1.85, 33), 0xffffff, { x: E - 1.25, y: 2.98 }, snow);
    for (const e of [-1, 1]) kit.round(0.9, 0.5, 0.03, 0.02, gold, { x: E - 1.25, y: 1.4, z: e * 0.76 }, gloss).round(0.82, 0.42, 0.03, 0.02, 0x154430, { x: E - 1.25, y: 1.4, z: e * 0.768 }, gloss);
    kit.lamps.push({ at: kit.at(E - 1.25, 2.5, 0), color: new Color(1, 0.62, 0.26), size: 0.3, brightness: 3.5, cell });
    // Cowcatcher, buffers, steps.
    for (let i = 0; i < 9; i++) kit.rod(0.028, 0.028, 0.75, 0x9f1d20, { x: E + 2.45 - Math.abs(i - 4) * 0.07, y: 0.48, z: (i - 4) * 0.15, rz: 0.75 }, 6, gloss);
    kit.box(0.08, 0.1, 1.3, gold, { x: E + 2.2, y: 0.78 }, gloss);
    // The headlight.
    kit.rod(0.2, 0.23, 0.3, 0x20242a, { x: E + 2.12, y: 2.28, rz: -Math.PI / 2 }, 20, gloss);
    this.head = kit.keep(glowlit(new MeshStandardMaterial({ color: 0x223338, emissive: 0xffd9a0, emissiveIntensity: 0.05 }), { key: 'lens', glow: 0.5 }));
    kit.part(new CircleGeometry(0.2, 24), 0xffffff, { x: E + 2.28, y: 2.28, ry: Math.PI / 2 }, this.head);
    kit.lamps.push({ at: kit.at(E + 2.34, 2.28, 0), color: new Color(1, 0.82, 0.5), size: 0.55, brightness: 5, cell });
    const wheel = (x: number, r: number, spokes: number) => {
      for (const e of [-1, 1]) {
        const w = new Group();
        w.position.set(x, r + 0.2, e * 0.72);
        kit.part(new TorusGeometry(r - 0.05, 0.055, 8, 32), 0xb3262a, {}, gloss, w).part(new CylinderGeometry(0.1, 0.1, 0.14, 12), gold, { rx: Math.PI / 2 }, gloss, w);
        for (let i = 0; i < spokes; i++) kit.box(0.045, r * 1.86, 0.04, 0xb3262a, { rz: (i * Math.PI) / spokes }, gloss, w);
        this.wheels.push(w);
        kit.group.add(w);
      }
    };
    wheel(E - 1.2, 0.52, 6);
    wheel(E + 0.05, 0.52, 6);
    wheel(E + 1.1, 0.3, 4);
    wheel(E + 1.8, 0.3, 4);
    for (const e of [-1, 1]) kit.box(1.5, 0.07, 0.05, 0xb9b4ae, { x: E - 0.58, y: 0.62, z: e * 0.82 }, gloss);
    // Bulbs along its boiler, its roof and its running board.
    kit.string([[E - 0.55, 2.14, 0.36], [E + 2, 2.14, 0.36]], 0.13, [TINT.gold], { size: 0.045, brightness: 5.5, cell });
    kit.string([[E - 2.1, 2.76, 0.97], [E - 0.38, 2.76, 0.97]], 0.13, [TINT.red, TINT.warm], { size: 0.05, brightness: 5.5, cell });
    kit.string([[E - 2.1, 0.72, 0.72], [E + 2.1, 0.72, 0.72]], 0.15, [TINT.warm, TINT.green], { size: 0.045, brightness: 5, cell });
    for (let i = 0; i < 18; i++) kit.lamps.push({ at: kit.at(E + 2.2, 1.5 + Math.sin((i / 18) * 6.283) * 0.66, Math.cos((i / 18) * 6.283) * 0.66), color: TINT.warm, size: 0.045, brightness: 5.5, cell });
    kit.shine(E + 0.5, 1.4, 2.2, 5.5, new Color(1, 0.66, 0.36), 1.1);

    // The cars, and what they carry.
    const map = kit.keep(spines());
    let title = 0;
    for (let c = 0; c < CARS; c++) {
      const X = 1.7 - c * 3.95;
      const color = [0xa62a24, 0x24508a, 0xb98a22][c] as number;
      kit.round(3.45, 0.16, 1.45, 0.04, 0x33241c, { x: X, y: 0.72 }, gloss);
      for (const z of [-0.72, 0.72]) kit.round(3.45, 0.42, 0.08, 0.03, color, { x: X, y: 0.98, z }, gloss).box(3.3, 0.04, 0.1, gold, { x: X, y: 1.17, z }, gloss);
      for (const x of [-1.7, 1.7]) kit.round(0.08, 0.42, 1.45, 0.03, color, { x: X + x, y: 0.98 }, gloss);
      kit.rod(0.05, 0.05, 0.55, 0x20242a, { x: X + 1.97, y: 0.66, rz: Math.PI / 2 }, 8, gloss);
      wheel(X - 1.05, 0.3, 4);
      wheel(X + 1.05, 0.3, 4);
      const spine = kit.keep(glowlit(new MeshStandardMaterial({ map, roughness: 0.6, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.02 }), { key: 'spine', glow: 1.1 }));
      this.lit.push(spine);
      const pages = kit.keep(glowlit(new MeshStandardMaterial({ color: 0xf3e6c8, roughness: 0.9, emissive: 0xffbe66, emissiveIntensity: 0.01 }), { key: 'pages', glow: 1 }));
      this.lit.push(pages);
      let x = X - 1.5;
      for (let i = 0; i < 6; i++) {
        const w = 0.36 + rand() * 0.18;
        const h = 1.45 + rand() * 0.75;
        const deep = 1.02;
        const lean = i === 5 ? 0.2 : 0;
        const at = { x: x + w / 2 + (lean ? 0.2 : 0), y: 0.82 + h / 2, rz: lean };
        const cloth = new Color(CLOTH[(title * 4) % CLOTH.length] as string).getHex();
        for (const e of [-1, 1]) kit.box(0.035, h, deep, cloth, { ...at, x: at.x + (e * w) / 2 }, gloss);
        kit.box(w - 0.02, h - 0.1, deep - 0.08, 0xffffff, { ...at, z: -0.03 }, pages);
        const face = new PlaneGeometry(w + 0.035, h);
        const uv = face.attributes.uv!;
        for (let k = 0; k < uv.count; k++) uv.setX(k, (title + uv.getX(k)) / TITLES.length);
        kit.part(face, 0xffffff, { ...at, z: deep / 2 + 0.012 }, spine);
        title = (title + 1) % TITLES.length;
        x += w + 0.07;
      }
      const g = cell + 1 + c;
      const tint = [TINT.red, TINT.blue, TINT.gold][c] as Color;
      kit.string([[X - 1.72, 1.24, 0.79], [X + 1.72, 1.24, 0.79]], 0.13, [tint, TINT.warm], { size: 0.05, brightness: c === 1 ? 8 : 5.5, cell: g });
      kit.string([[X - 1.72, 0.76, 0.79], [X + 1.72, 0.76, 0.79]], 0.17, [TINT.warm], { size: 0.04, brightness: 5, cell: g });
      // An arch of bulbs over each, end to end.
      const arch: [number, number, number][] = [];
      for (let k = 0; k <= 12; k++) arch.push([X - 1.72 + (k / 12) * 3.44, 1.2 + Math.sin((k / 12) * Math.PI) ** 0.6 * 2.05, 0.79]);
      kit.string(arch, 0.13, [tint, TINT.warm, TINT.warm], { size: 0.05, brightness: c === 1 ? 7 : 5.5, cell: g });
      kit.shine(X, 1.6, 2.2, 4.6, tint.clone().lerp(new Color(1, 0.65, 0.35), 0.65), 1.1);
    }

    // The platform: planks, a clock, and the bell.
    for (let i = 0; i < 44; i++) kit.box(0.27, 0.07, 1.5, [0x6b4a2e, 0x75522f, 0x614225][i % 3] as number, { x: -9.4 + i * 0.29, y: 0.5, z: 2 });
    kit.box(12.8, 0.42, 0.1, 0x4a3320, { x: -3.1, y: 0.26, z: 2.72 });
    kit.part(drift(12.6, 0.1, 0.5, 40), 0xffffff, { x: -3.1, y: 0.56, z: 1.35 }, snow);
    const cx = -7.6;
    kit.rod(0.09, 0.06, 3.1, 0x23402f, { x: cx, y: 2.05, z: 2.3 }, 12, gloss).rod(0.2, 0.14, 0.3, 0x23402f, { x: cx, y: 0.66, z: 2.3 }, 12, gloss);
    kit.rod(0.5, 0.5, 0.26, 0x23402f, { x: cx, y: 3.95, z: 2.3, rx: Math.PI / 2 }, 36, gloss).part(new TorusGeometry(0.49, 0.045, 10, 40), gold, { x: cx, y: 3.95, z: 2.43 }, gloss);
    kit.part(drift(0.8, 0.2, 0.36, 50), 0xffffff, { x: cx, y: 4.5, z: 2.3 }, snow);
    const face = kit.keep(dial());
    const clockFace = kit.keep(glowlit(new MeshStandardMaterial({ map: face, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: 0.75 }), { key: 'dial', glow: 0.5 }));
    kit.part(new CircleGeometry(0.45, 36), 0xffffff, { x: cx, y: 3.95, z: 2.44 }, clockFace);
    for (const [long, wide] of [[0.24, 0.05], [0.36, 0.032]] as const) {
      const h = new Group();
      h.position.set(cx, 3.95, 2.455);
      kit.box(wide, long, 0.012, 0x2a1a10, { y: long / 2 - 0.04 }, gloss, h);
      this.hands.push(h);
      kit.group.add(h);
    }
    kit.shine(cx, 3.6, 3, 3.6, new Color(1, 0.86, 0.6), 0.7);
    kit.string([[cx, 3.35, 2.42], [-3.6, 3.3, 2.42], [0.4, 3.3, 2.42], [3.4, 2.9, 2.42]], 0.24, [TINT.warm], { size: 0.055, brightness: 4.5, cell: always, sag: 0.35 });
    for (const x of [-3.6, 0.4]) kit.rod(0.05, 0.04, 2.8, 0x23402f, { x, y: 1.95, z: 2.4 }, 10, gloss);
    kit.rod(0.07, 0.055, 2.5, 0x23402f, { x: 3.4, y: 1.75, z: 2.4 }, 12, gloss).box(0.62, 0.07, 0.07, 0x23402f, { x: 3.65, y: 2.9, z: 2.4 }, gloss);
    this.ringer.position.set(3.86, 2.86, 2.4);
    kit.part(new CylinderGeometry(0.09, 0.24, 0.3, 20), gold, { y: -0.24 }, gloss, this.ringer).part(new TorusGeometry(0.235, 0.022, 8, 24), gold, { y: -0.39, rx: Math.PI / 2 }, gloss, this.ringer).part(new SphereGeometry(0.06, 10, 8), 0x2a2622, { y: -0.42 }, gloss, this.ringer);
    kit.rod(0.012, 0.012, 0.8, 0xc0161c, { y: -0.84 }, 6, gloss, this.ringer).part(new ConeGeometry(0.05, 0.13, 8), 0xc0161c, { y: -1.28, rx: Math.PI }, gloss, this.ringer);
    this.puffs = new Puffs(kit.at(E + 1.55, 3.1, 0), new Color(1, 0.8, 0.5).multiplyScalar(3), 1);
    kit.done();
    kit.group.add(this.ringer);
    kit.group.updateMatrixWorld(true);
    this.bell = kit.at(3.86, 2.1, 2.4);
  }

  ring() {
    this.rung = 0;
  }

  /** `clock`: the music's. Says which car's lamps have just come on (0 the engine), or −1. */
  update(dt: number, clock: number): number {
    this.rung += dt;
    this.ringer.rotation.z = Math.exp(-this.rung * 1.1) * Math.sin(this.rung * 8.5) * 0.65;
    const now = new Date();
    const m = now.getMinutes() + now.getSeconds() / 60;
    (this.hands[0] as Group).rotation.z = -((now.getHours() % 12) + m / 60) * (Math.PI / 6);
    (this.hands[1] as Group).rotation.z = -m * (Math.PI / 30);
    let came = -1;
    if (this.since >= 0) {
      const n = Math.min(this.cells, Math.floor((clock - this.since) / 1) + 1);
      if (n > this.said) {
        came = this.said;
        this.said = n;
        if (came === 0) this.puffs.puff();
      }
      const bar = Math.floor(clock / 2);
      if (this.said >= this.cells && bar !== this.bar) this.puffs.puff();
      this.bar = bar;
    }
    for (let i = 0; i < this.cells; i++) {
      const to = i < this.said ? 1 : 0.07;
      this.level[i]! += (to - (this.level[i] as number)) * (1 - Math.exp(-dt * 4));
    }
    this.head.emissiveIntensity = 0.05 + 5 * Math.max(0, (this.level[0] as number) - 0.07);
    for (let c = 0; c < CARS; c++) {
      const l = Math.max(0, (this.level[1 + c] as number) - 0.07);
      (this.lit[c * 2] as MeshStandardMaterial).emissiveIntensity = 0.03 + 0.5 * l;
      (this.lit[c * 2 + 1] as MeshStandardMaterial).emissiveIntensity = 0.01 + 0.8 * l;
    }
    // Steam up: it rocks on its springs, and its wheels think about it.
    const k = this.level[0] as number;
    for (const w of this.wheels) w.rotation.z = -0.09 * Math.sin(clock * Math.PI * 2) * Math.max(0, k - 0.1);
    return came;
  }
  private bar = -1;

  dispose() {
    this.kit.dispose();
    this.puffs.dispose();
  }
}
