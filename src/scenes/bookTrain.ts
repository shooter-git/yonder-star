import { CanvasTexture, CircleGeometry, Color, ConeGeometry, CubicBezierCurve, CylinderGeometry, Euler, ExtrudeGeometry, Group, MeshStandardMaterial, Path as Outline, PlaneGeometry, Quaternion, RingGeometry, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3 } from 'three';
import { seeded } from '../engine/branches.ts';
import { glowlit } from '../engine/shared.ts';
import { Kit, snowy } from './kit.ts';
import { Puffs } from './puffs.ts';
import { TINT } from './wrapped.ts';
import { drift } from './workshop.ts';

/** Painted blocks on the side of it, one letter each. */
const WORD = 'BOOKS';
const TITLES = [
  'The Moon Went Home', 'Eleven Mittens', 'Soup, Mostly', 'A Bat Named Tuesday', 'One More Page', 'Snow for Beginners', 'Who Wound the Clock',
  'Left Shoe, Right Shoe', 'The Long Way Round', 'Small Boats', 'A Field at Night', 'Pie', 'Where the River Sleeps', 'The Owl Said No',
  'Nearly Morning', 'Up', 'The Bear on the Duck', 'Forty Lanterns', 'It Was a Very Big Hat', 'Not Tired',
];
/** How bright it is before anybody pulls the cord. */
const DIM = 0.12;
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

/** One of the blocks' letters: fat, slab-footed, a metre high at most, the sort that's cut out with a fretsaw. */
function letter(c: string): Shape[] {
  if (c === 'O') {
    const o = new Shape();
    o.absellipse(0, 0, 0.4, 0.5, 0, Math.PI * 2, false);
    o.holes.push(new Outline().absellipse(0, 0, 0.17, 0.33, 0, Math.PI * 2, true));
    return [o];
  }
  if (c === 'B') {
    const b = new Shape([new Vector2(-0.42, -0.5), new Vector2(0.04, -0.5)]);
    b.bezierCurveTo(0.54, -0.5, 0.52, 0.03, 0.16, 0.05).bezierCurveTo(0.46, 0.09, 0.44, 0.5, 0.02, 0.5);
    for (const [x, y] of [[-0.42, 0.5], [-0.42, 0.37], [-0.33, 0.37], [-0.33, -0.37], [-0.42, -0.37]] as const) b.lineTo(x, y);
    b.closePath();
    const high = new Outline([new Vector2(-0.1, 0.12), new Vector2(-0.1, 0.36), new Vector2(0, 0.36)]);
    high.bezierCurveTo(0.17, 0.36, 0.17, 0.12, 0, 0.12).closePath();
    const low = new Outline([new Vector2(-0.1, -0.36), new Vector2(-0.1, -0.05), new Vector2(0.02, -0.05)]);
    low.bezierCurveTo(0.23, -0.05, 0.23, -0.36, 0.02, -0.36).closePath();
    b.holes.push(high, low);
    return [b];
  }
  if (c === 'K') {
    const cut = (p: [number, number][]) => new Shape(p.map(([x, y]) => new Vector2(x, y)));
    return [
      cut([[-0.45, -0.5], [-0.04, -0.5], [-0.04, -0.37], [-0.12, -0.37], [-0.12, -0.09], [-0.02, 0.03], [0.17, -0.37], [0.09, -0.37], [0.09, -0.5], [0.46, -0.5], [0.46, -0.37], [0.4, -0.37], [0.14, 0.17], [0.31, 0.37], [0.41, 0.37], [0.41, 0.5], [0.06, 0.5], [0.06, 0.37], [0.09, 0.37], [-0.12, 0.12], [-0.12, 0.37], [-0.04, 0.37], [-0.04, 0.5], [-0.45, 0.5], [-0.45, 0.37], [-0.36, 0.37], [-0.36, -0.37], [-0.45, -0.37]]),
    ];
  }
  // S: a brush drawn along a curve, wider in the middle, with a foot at either end.
  const line = [
    ...new CubicBezierCurve(new Vector2(0.27, 0.27), new Vector2(0.2, 0.5), new Vector2(-0.3, 0.5), new Vector2(-0.27, 0.2)).getPoints(14),
    ...new CubicBezierCurve(new Vector2(-0.27, 0.2), new Vector2(-0.24, -0.02), new Vector2(0.28, 0.02), new Vector2(0.27, -0.2)).getPoints(14).slice(1),
    ...new CubicBezierCurve(new Vector2(0.27, -0.2), new Vector2(0.28, -0.5), new Vector2(-0.24, -0.5), new Vector2(-0.29, -0.25)).getPoints(14).slice(1),
  ];
  const a: Vector2[] = [];
  const b: Vector2[] = [];
  line.forEach((p, i) => {
    const d = (line[Math.min(line.length - 1, i + 1)] as Vector2).clone().sub(line[Math.max(0, i - 1)] as Vector2).normalize();
    const w = 0.082 + 0.035 * Math.sin((i / (line.length - 1)) * Math.PI);
    a.push(new Vector2(p.x - d.y * w, p.y + d.x * w));
    b.push(new Vector2(p.x + d.y * w, p.y - d.x * w));
  });
  const foot = (x: number, y: number) => new Shape([new Vector2(x - 0.05, y - 0.15), new Vector2(x + 0.05, y - 0.15), new Vector2(x + 0.05, y + 0.15), new Vector2(x - 0.05, y + 0.15)]);
  return [new Shape([...a, ...b.reverse()]), foot(0.34, 0.33), foot(-0.35, -0.33)];
}

/** Painted flat on a board: something drawn on a canvas so many pixels across. */
function painted(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d') as CanvasRenderingContext2D);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A star's outline, point up. */
function starShape(r: number): Shape {
  return new Shape(Array.from({ length: 10 }, (_, k) => new Vector2(Math.sin((k * Math.PI) / 5) * (k % 2 ? r * 0.45 : r), Math.cos((k * Math.PI) / 5) * (k % 2 ? r * 0.45 : r))));
}

/** Each block's letter, and the board behind it. */
const PAINT: [number, number][] = [
  [0x23804c, 0xcfe6d2],
  [0xe09a22, 0xf6e7bd],
  [0xd9511f, 0xf6d6bf],
  [0x2456b4, 0xc6d6f4],
  [0xa81f38, 0xf1c9d0],
];
const BULBS = [TINT.red, TINT.blue, TINT.gold, TINT.green, TINT.rose];

/**
 * The book train: a storybook engine in red and gold with a striped funnel, a round teal lamp and a green
 * cowcatcher; five painted blocks along the side of it that say what it's carrying; a counter under them,
 * where the books are handed out; an open car behind with some enormous ones; and a station clock that
 * tells the right time. Pull the bell's cord and it lights, a letter at a time.
 *
 * Its own axes: x the way it's going, y up, z toward whoever's come for a book.
 */
export class BookTrain {
  readonly kit: Kit;
  readonly puffs: Puffs;
  /** The bell (world). */
  readonly bell: Vector3;
  /** The letters, left to right (world). */
  readonly letters: Vector3[] = [];
  /** Where the books come over the counter (world). */
  readonly counter: Vector3;
  /** Its lamp groups: the engine's and then a letter at a time. */
  readonly cells = 1 + WORD.length;
  readonly level = new Float32Array(1 + WORD.length);
  private readonly ringer = new Group();
  private readonly wheels: Group[] = [];
  private readonly hands: Group[] = [];
  /** What glows with a group, from how dim to how bright. */
  private readonly lit: { of: MeshStandardMaterial; cell: number; low: number; high: number }[] = [];
  private rung = 99;
  /** When it was pulled (the music's clock), or −1. */
  since = -1;
  private said = 0;

  constructor(position: Vector3, yaw: number, cell: number, always: number) {
    const kit = (this.kit = new Kit(position, yaw, 0.5));
    const snow = kit.keep(snowy());
    const rand = seeded(88);
    const gold = 0xd9a441;
    const wood = 0xb98440;
    const dark = 0x20242a;
    const red = 0xc0281c;
    const gloss = kit.keep(glowlit(new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.08 }), { key: 'enamel', glow: 0.8 }));
    const glows = (color: number, c: number, low: number, high: number, roughness = 0.5, map?: CanvasTexture) => {
      const m = kit.keep(glowlit(new MeshStandardMaterial({ color, roughness, emissive: map ? 0xffffff : color, emissiveMap: map ?? null, map: map ?? null, emissiveIntensity: low }), { key: map ? 'train-sign' : 'train-lit', glow: 0.62 }));
      this.lit.push({ of: m, cell: c, low, high });
      return m;
    };
    const up = new Vector3(0, 1, 0);
    /** A bar from one place to another. */
    const bar = (a: [number, number, number], b: [number, number, number], r: number, color: number, material: MeshStandardMaterial = gloss, sides = 8) => {
      const from = new Vector3(...a);
      const d = new Vector3(...b).sub(from);
      const e = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(up, d.clone().normalize()), 'YXZ');
      const m = from.addScaledVector(d, 0.5);
      kit.rod(r, r, d.length(), color, { x: m.x, y: m.y, z: m.z, rx: e.x, ry: e.y, rz: e.z }, sides, material);
    };
    const wheel = (x: number, r: number, spokes: number) => {
      for (const z of [0.98, -1.12]) {
        const w = new Group();
        w.position.set(x, r + 0.14, z);
        kit.part(new TorusGeometry(r - 0.05, 0.06, 8, 32), gold, {}, gloss, w).part(new CylinderGeometry(0.12, 0.12, 0.16, 14), gold, { rx: Math.PI / 2 }, gloss, w);
        for (let i = 0; i < spokes; i++) kit.box(0.06, r * 1.86, 0.05, 0x8e1d18, { rz: (i * Math.PI) / spokes }, gloss, w);
        this.wheels.push(w);
        kit.group.add(w);
      }
    };

    // What it stands on: rails, ties, and boards to stand on yourself.
    for (const z of [-0.62, 0.62]) kit.box(14, 0.08, 0.07, 0x8d8a90, { x: -1.4, y: 0.12, z });
    for (let i = 0; i < 18; i++) kit.box(0.24, 0.08, 1.9, 0x3c2716, { x: -8.1 + i * 0.79, y: 0.05 });
    for (let i = 0; i < 24; i++) kit.box(0.27, 0.07, 1.35, [0x6b4a2e, 0x75522f, 0x614225][i % 3] as number, { x: -3.3 + i * 0.29, y: 0.1, z: 1.98 });

    // The car that says BOOKS. Its floor, its back, its far end, and what's painted under the counter.
    const L = 5.9;
    kit.round(L, 0.18, 2.1, 0.05, 0x33241c, { y: 0.7, z: -0.08 }, gloss);
    kit.box(L - 0.1, 2.75, 0.1, 0x27424e, { y: 2.12, z: -1.06 }, gloss).box(0.12, 2.75, 1.9, 0x27424e, { x: -L / 2 + 0.1, y: 2.12, z: -0.1 }, gloss);
    for (let i = 0; i < 19; i++) kit.box(0.302, 0.66, 0.08, i % 2 ? red : 0xf0e2c4, { x: -L / 2 + 0.2 + i * 0.306, y: 1.1, z: 0.86 }, gloss);
    for (const y of [0.8, 1.42]) kit.box(L, 0.09, 0.16, wood, { y, z: 0.88 }, gloss);
    // The counter, and a shelf behind it full of spines, lit.
    kit.round(L + 0.1, 0.09, 0.72, 0.03, wood, { y: 1.5, z: 1.12 }, gloss);
    kit.box(L - 0.2, 0.82, 0.04, 0xffffff, { y: 1.92, z: 0.05 }, glows(0xe6a9d8, 0, 0.1, 0.42, 0.9));
    const map = kit.keep(spines());
    const spine = glows(0xffffff, 0, 0.09, 0.4, 0.6, map);
    let title = 0;
    for (let x = -L / 2 + 0.24; x < L / 2 - 0.2; ) {
      const w = 0.1 + rand() * 0.06;
      const h = 0.44 + rand() * 0.2;
      const face = new PlaneGeometry(w, h);
      const uv = face.attributes.uv!;
      for (let k = 0; k < uv.count; k++) uv.setX(k, (title + uv.getX(k)) / TITLES.length);
      const gap = rand() < 0.09 ? 0.12 : 0.006;
      kit.part(face, 0xffffff, { x: x + w / 2, y: 1.55 + h / 2, z: 0.42, rz: gap > 0.1 ? 0.12 : 0 }, spine);
      kit.box(w, 0.012, 0.24, 0xf3e6c8, { x: x + w / 2, y: 1.55 + h - 0.01, z: 0.29 }, gloss);
      title = (title + 7) % TITLES.length;
      x += w + gap;
    }
    // Some of them out on the counter, for the taking.
    for (const [x, n] of [[-2.35, 3], [-1.5, 1], [-0.62, 4], [0.95, 2], [1.7, 1], [2.4, 3]] as const)
      for (let i = 0; i < n; i++) {
        const turn = (rand() - 0.5) * 0.7;
        const c = new Color(CLOTH[(title++ * 4) % CLOTH.length] as string).getHex();
        const y = 1.57 + i * 0.062;
        kit.box(0.4, 0.056, 0.3, c, { x, y, z: 1.2, ry: turn }, gloss).box(0.385, 0.036, 0.3, 0xf3e6c8, { x: x + 0.012, y, z: 1.208, ry: turn }, gloss);
      }
    // Its blocks: a frame of carved wood, a lit board, a letter you could pick up.
    kit.box(L - 0.02, 1.3, 0.1, 0x5e8791, { y: 2.88, z: 0.8 }, gloss);
    for (const [y, h] of [[2.24, 0.12], [3.52, 0.17]] as const) kit.box(L + 0.1, h, 0.3, wood, { y, z: 0.86 }, gloss);
    [...WORD].forEach((c, i) => {
      const x = (i - 2) * 1.13;
      const y = 2.87;
      const [ink, board] = PAINT[i] as [number, number];
      const g = cell + 1 + i;
      for (const e of [-1, 1]) {
        kit.round(1.1, 0.1, 0.2, 0.03, wood, { x, y: y + e * 0.5, z: 0.95 }, gloss).round(0.1, 0.92, 0.2, 0.03, wood, { x: x + e * 0.5, y, z: 0.95 }, gloss);
      }
      kit.box(0.92, 0.92, 0.05, 0xffffff, { x, y, z: 0.88 }, glows(board, 1 + i, 0.05, 0.42, 0.85));
      const cut = new ExtrudeGeometry(letter(c), { depth: 0.1, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.018, bevelSegments: 2, curveSegments: 20 });
      kit.part(cut, 0xffffff, { x, y, z: 0.93, sx: 0.78, sy: 0.78 }, glows(ink, 1 + i, 0.03, 0.2, 0.35));
      this.letters.push(kit.at(x, y, 1.15));
      // Fat bulbs of every colour under each, along the counter and round the shelf.
      const b = BULBS.map((_, k) => BULBS[(k + i * 2) % 5] as Color);
      kit.string([[x - 0.565, 2.1, 1.04], [x + 0.565, 2.1, 1.04]], 0.19, b, { size: 0.095, brightness: 4.6, cell: g, sag: 0.03 });
      kit.string([[x - 0.565, 1.4, 1.5], [x + 0.565, 1.4, 1.5]], 0.19, [...b].reverse(), { size: 0.095, brightness: 4.6, cell: g, sag: 0.03 });
      kit.string([[x - 0.565, 3.64, 1.0], [x + 0.565, 3.64, 1.0]], 0.14, [TINT.warm], { size: 0.05, brightness: 5, cell: g });
    });
    // Its roof: shingles laid course on course, with snow left on some of them.
    for (let i = 0; i < 6; i++) {
      const w = 4 - i * 0.46;
      kit.round(w, 0.17, 2.36 - i * 0.3, 0.04, i % 2 ? 0x6a3c26 : 0x57301f, { x: -0.92, y: 3.69 + i * 0.145, z: -0.1 }, gloss);
      if (i < 5) for (let k = 0; k < 9 - i; k++) kit.box(0.02, 0.11, 0.02, 0x2f1a10, { x: -0.92 - w / 2 + (k + 0.6 + (i % 2) * 0.4) * (w / (9 - i)), y: 3.7 + i * 0.145, z: 1.075 - i * 0.15 }, gloss);
    }
    kit.part(drift(2, 0.16, 0.75, 33), 0xffffff, { x: -0.92, y: 4.55, z: -0.1 }, snow);
    kit.part(drift(1.5, 0.12, 0.3, 21), 0xffffff, { x: -1.9, y: 3.83, z: 0.93 }, snow).part(drift(0.9, 0.1, 0.24, 25), 0xffffff, { x: 0.1, y: 4.11, z: 0.66 }, snow);
    // An oval board beside it: an open book, for anybody who can't read the rest.
    const oval = kit.keep(
      painted(512, 320, (g) => {
        g.fillStyle = '#fbeed2';
        g.fillRect(0, 0, 512, 320);
        g.strokeStyle = '#a3261d';
        g.lineWidth = 12;
        g.beginPath();
        g.ellipse(256, 160, 236, 142, 0, 0, 7);
        g.stroke();
        g.fillStyle = '#2456b4';
        g.beginPath();
        g.moveTo(256, 226);
        g.bezierCurveTo(200, 190, 140, 190, 92, 212);
        g.lineTo(92, 98);
        g.bezierCurveTo(140, 76, 200, 78, 256, 112);
        g.bezierCurveTo(312, 78, 372, 76, 420, 98);
        g.lineTo(420, 212);
        g.bezierCurveTo(372, 190, 312, 190, 256, 226);
        g.fill();
        g.strokeStyle = '#fbeed2';
        g.lineWidth = 7;
        g.beginPath();
        g.moveTo(256, 112);
        g.lineTo(256, 222);
        for (const e of [-1, 1]) for (const y of [118, 142, 166]) {
          g.moveTo(256 + e * 40, y + 6);
          g.bezierCurveTo(256 + e * 70, y - 12, 256 + e * 100, y - 14, 256 + e * 136, y - 6);
        }
        g.stroke();
      }),
    );
    kit.rod(0.5, 0.5, 0.1, 0x8e1d18, { x: 2.02, y: 4.08, z: 0.78, rx: Math.PI / 2, sx: 1.6 }, 40, gloss);
    kit.part(new CircleGeometry(0.46, 40), 0xffffff, { x: 2.02, y: 4.08, z: 0.835, sx: 1.6 }, glows(0xffffff, 0, 0.1, 0.45, 0.7, oval));
    for (const x of [1.6, 2.44]) bar([x, 3.6, 0.78], [x, 3.85, 0.78], 0.03, dark);

    // The engine: a tall red box edged in carved wood.
    const E = 3.72;
    kit.round(1.5, 3, 2.1, 0.05, red, { x: E, y: 2.12, z: -0.08 }, gloss);
    for (const y of [0.68, 3.56]) {
      kit.box(1.62, 0.15, 0.12, wood, { x: E, y, z: 1.01 }, gloss).box(0.12, 0.15, 2.24, wood, { x: E + 0.79, y, z: -0.08 }, gloss);
    }
    for (const [x, z] of [[-0.76, 1.01], [0.79, 1.01], [0.79, -1.15]] as const) kit.box(0.13, 3, 0.13, wood, { x: E + x, y: 2.12, z }, gloss);
    kit.part(new ExtrudeGeometry(starShape(0.44), { depth: 0.05, bevelEnabled: false }), 0xffffff, { x: E, y: 1.5, z: 0.98 }, glows(0xf2b93b, 0, 0.1, 0.55));
    kit.part(drift(1.5, 0.16, 1.9, 40), 0xffffff, { x: E, y: 3.72, z: -0.08 }, snow);
    // A black flash across its nose, and its lamp: big, round, and teal.
    const flash = new Shape([new Vector2(-0.98, 0.72), new Vector2(0.98, 0.72), new Vector2(0.98, 1.05), new Vector2(0.1, 2.3), new Vector2(-0.98, 1.05)]);
    kit.part(new ExtrudeGeometry(flash, { depth: 0.03, bevelEnabled: false }), dark, { x: E + 0.752, z: -0.08, ry: Math.PI / 2 }, gloss);
    kit.rod(0.36, 0.33, 0.2, dark, { x: E + 0.83, y: 2.88, z: -0.08, rz: -Math.PI / 2 }, 32, gloss).part(new TorusGeometry(0.34, 0.035, 8, 36), gold, { x: E + 0.94, y: 2.88, z: -0.08, ry: Math.PI / 2 }, gloss);
    kit.part(new SphereGeometry(0.3, 24, 12, 0, 6.3, 0, 1.6), 0xffffff, { x: E + 0.9, y: 2.88, z: -0.08, rz: -Math.PI / 2, sy: 0.35 }, glows(0x37e6d2, 0, 0.3, 2.6, 0.2));
    kit.lamps.push({ at: kit.at(E + 1.06, 2.88, -0.08), color: new Color(0.12, 1, 0.86), size: 0.5, brightness: 3.6, cell });
    // The cowcatcher, green as a lime.
    const lime = glows(0x9be01f, 0, 0.12, 0.5, 0.4);
    const tip: [number, number, number] = [E + 1.75, 0.26, -0.08];
    for (const e of [-1, 1]) {
      const back: [number, number, number] = [E + 0.82, 0.26, -0.08 + e * 0.98];
      bar(back, tip, 0.06, 0xffffff, lime);
      for (let i = 0; i <= 5; i++) {
        const f = i / 5;
        bar([back[0] + (tip[0] - back[0]) * f, 0.26, back[2] + (tip[2] - back[2]) * f], [E + 0.86, 1.42, -0.08 + e * 0.5 * (1 - f)], 0.042, 0xffffff, lime);
      }
    }
    bar([E + 0.86, 1.42, -0.6], [E + 0.86, 1.42, 0.44], 0.06, 0xffffff, lime);
    // Its funnel, striped, wide at the top.
    for (let i = 0; i < 16; i++) kit.part(new CylinderGeometry(0.52, 0.3, 1.15, 3, 1, true, (i / 16) * Math.PI * 2, Math.PI / 8), i % 2 ? red : 0x33191a, { x: E, y: 4.3, z: -0.08 }, gloss);
    kit.rod(0.57, 0.57, 0.16, 0x33191a, { x: E, y: 4.92, z: -0.08 }, 32, gloss).part(new TorusGeometry(0.57, 0.04, 8, 36), gold, { x: E, y: 5, z: -0.08, rx: Math.PI / 2 }, gloss);
    kit.string([[E - 0.7, 3.68, 1.1], [E + 0.86, 3.68, 1.1], [E + 0.86, 3.68, -1.1]], 0.15, [TINT.warm, TINT.gold], { size: 0.05, brightness: 5.5, cell });
    kit.string([[E + 0.88, 0.8, 1.05], [E + 0.88, 3.5, 1.05]], 0.15, [TINT.warm], { size: 0.045, brightness: 5, cell });
    for (let i = 0; i < 22; i++) kit.lamps.push({ at: kit.at(E + Math.cos((i / 22) * 6.283) * 0.61, 5, -0.08 + Math.sin((i / 22) * 6.283) * 0.61), color: i % 2 ? TINT.red : TINT.warm, size: 0.05, brightness: 5, cell });
    wheel(E, 0.46, 5);
    for (const x of [-2, 0, 2]) wheel(x, 0.36, 4);

    // An open car behind, with the biggest books of all.
    const X = -5.35;
    kit.round(3.45, 0.16, 1.6, 0.04, 0x33241c, { x: X, y: 0.72 }, gloss);
    for (const z of [-0.78, 0.78]) kit.round(3.45, 0.42, 0.08, 0.03, 0x24508a, { x: X, y: 0.98, z }, gloss).box(3.3, 0.04, 0.1, gold, { x: X, y: 1.17, z }, gloss);
    for (const x of [-1.7, 1.7]) kit.round(0.08, 0.42, 1.6, 0.03, 0x24508a, { x: X + x, y: 0.98 }, gloss);
    kit.rod(0.05, 0.05, 0.7, dark, { x: X + 2, y: 0.66, rz: Math.PI / 2 }, 8, gloss);
    wheel(X - 1.05, 0.32, 4);
    wheel(X + 1.05, 0.32, 4);
    const big = glows(0xffffff, 5, 0.05, 0.5, 0.6, map);
    const pages = glows(0xf3e6c8, 5, 0.03, 0.55, 0.9);
    let bx = X - 1.5;
    for (let i = 0; i < 6; i++) {
      const w = 0.36 + rand() * 0.18;
      const h = 1.45 + rand() * 0.75;
      const deep = 1.02;
      const lean = i === 5 ? 0.2 : 0;
      const at = { x: bx + w / 2 + (lean ? 0.2 : 0), y: 0.82 + h / 2, rz: lean };
      const n = (i * 3 + 1) % TITLES.length;
      const cloth = new Color(CLOTH[(n * 4) % CLOTH.length] as string).getHex();
      for (const e of [-1, 1]) kit.box(0.035, h, deep, cloth, { ...at, x: at.x + (e * w) / 2 }, gloss);
      kit.box(w - 0.02, h - 0.1, deep - 0.08, 0xffffff, { ...at, z: -0.03 }, pages);
      const face = new PlaneGeometry(w + 0.035, h);
      const uv = face.attributes.uv!;
      for (let k = 0; k < uv.count; k++) uv.setX(k, (n + uv.getX(k)) / TITLES.length);
      kit.part(face, 0xffffff, { ...at, z: deep / 2 + 0.012 }, big);
      bx += w + 0.07;
    }
    kit.string([[X - 1.72, 1.24, 0.85], [X + 1.72, 1.24, 0.85]], 0.19, BULBS, { size: 0.09, brightness: 4.4, cell: cell + 5 });
    const arch: [number, number, number][] = [];
    for (let k = 0; k <= 12; k++) arch.push([X - 1.72 + (k / 12) * 3.44, 1.2 + Math.sin((k / 12) * Math.PI) ** 0.6 * 2.05, 0.82]);
    kit.string(arch, 0.13, [TINT.warm, TINT.warm, TINT.gold], { size: 0.05, brightness: 5.5, cell: cell + 5 });
    // Between the two, a stocking nobody could fill; and at the back, a tree cut out of shingles.
    const sock = new Shape([new Vector2(-0.3, 0.7), new Vector2(-0.3, -0.2)]);
    sock.bezierCurveTo(-0.34, -0.5, -0.2, -0.72, 0.1, -0.72).bezierCurveTo(0.42, -0.76, 0.78, -0.72, 0.78, -0.44).bezierCurveTo(0.76, -0.2, 0.4, -0.24, 0.3, -0.02);
    sock.lineTo(0.3, 0.7).closePath();
    kit.part(new ExtrudeGeometry(sock, { depth: 0.16, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3, curveSegments: 12 }), 0x5a3020, { x: -3.35, y: 3.3, z: 0.5 }, gloss);
    kit.round(0.84, 0.4, 0.34, 0.09, 0xf0e4cc, { x: -3.35, y: 4.05, z: 0.58 }, snow).part(new ExtrudeGeometry(starShape(0.22), { depth: 0.04, bevelEnabled: false }), 0xffffff, { x: -3.33, y: 3.36, z: 0.71 }, glows(0xf2b93b, 1, 0.14, 0.7));
    bar([-3.35, 0.7, 0.4], [-3.35, 3.4, 0.4], 0.05, dark);
    kit.rod(0.14, 0.12, 0.7, 0x4a3020, { x: -8, y: 0.35, z: -0.4 }, 12, gloss);
    for (let i = 0; i < 7; i++) kit.part(new ConeGeometry(0.86 - i * 0.105, 0.62, 12), i % 2 ? 0x2c5a5c : 0x386f6e, { x: -8, y: 0.95 + i * 0.42, z: -0.4, ry: i * 0.26 }, gloss);
    kit.part(new ExtrudeGeometry(starShape(0.26), { depth: 0.05, bevelEnabled: false }), 0xffffff, { x: -8, y: 4.1, z: -0.42 }, glows(0xf2b93b, 1, 0.2, 0.9));

    // The station: a clock on a post, and a board bent over the top of it.
    const cx = 6.75;
    const cz = 0.95;
    kit.rod(0.085, 0.07, 3, 0xaebda6, { x: cx, y: 1.5, z: cz }, 14, gloss).rod(0.2, 0.13, 0.34, 0xaebda6, { x: cx, y: 0.17, z: cz }, 14, gloss);
    kit.rod(0.56, 0.56, 0.2, dark, { x: cx, y: 3.45, z: cz, rx: Math.PI / 2 }, 40, gloss).part(new TorusGeometry(0.53, 0.05, 10, 44), 0x3a3f46, { x: cx, y: 3.45, z: cz + 0.11 }, gloss);
    const face = kit.keep(dial());
    const clockFace = kit.keep(glowlit(new MeshStandardMaterial({ map: face, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: 0.62 }), { key: 'dial', glow: 0.5 }));
    kit.part(new CircleGeometry(0.49, 40), 0xffffff, { x: cx, y: 3.45, z: cz + 0.12 }, clockFace);
    for (const [long, wide] of [[0.26, 0.05], [0.39, 0.032]] as const) {
      const h = new Group();
      h.position.set(cx, 3.45, cz + 0.135);
      kit.box(wide, long, 0.012, 0x2a1a10, { y: long / 2 - 0.04 }, gloss, h);
      this.hands.push(h);
      kit.group.add(h);
    }
    const FROM = 0.3;
    const ACROSS = Math.PI - FROM * 2;
    const board = kit.keep(
      painted(1024, 200, (g) => {
        g.fillStyle = '#f7e7c2';
        g.fillRect(0, 0, 1024, 200);
        g.fillStyle = '#7fa58c';
        g.fillRect(0, 0, 1024, 16);
        g.fillRect(0, 184, 1024, 16);
        g.fillStyle = '#b3231b';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = "900 138px Georgia, 'Times New Roman', serif";
        [...'STATION'].forEach((c, i) => {
          g.save();
          g.translate(512 + (i - 3) * 128, 106);
          g.scale(c === 'I' ? 0.95 : 0.98, 1);
          g.fillText(c, 0, 0);
          g.restore();
        });
      }),
    );
    const bent = new RingGeometry(0.62, 1.06, 48, 1, FROM, ACROSS);
    {
      const p = bent.attributes.position!;
      const uv = bent.attributes.uv!;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - (Math.atan2(p.getY(i), p.getX(i)) - FROM) / ACROSS, (Math.hypot(p.getX(i), p.getY(i)) - 0.62) / 0.44);
    }
    const sign = kit.keep(glowlit(new MeshStandardMaterial({ map: board, emissive: 0xffffff, emissiveMap: board, emissiveIntensity: 0.42 }), { key: 'dial', glow: 0.8 }));
    kit.part(bent, 0xffffff, { x: cx, y: 3.52, z: cz + 0.06 }, sign).part(new RingGeometry(0.6, 1.08, 48, 1, FROM, ACROSS), 0x7fa58c, { x: cx, y: 3.52, z: cz + 0.02, ry: Math.PI, sx: -1, sz: -1 }, gloss);
    kit.part(new TorusGeometry(1.07, 0.03, 6, 48, ACROSS), 0x7fa58c, { x: cx, y: 3.52, z: cz + 0.05, rz: FROM }, gloss);
    for (let i = 0; i <= 20; i++) {
      const a = FROM + (ACROSS * i) / 20;
      kit.lamps.push({ at: kit.at(cx + Math.cos(a) * 1.13, 3.52 + Math.sin(a) * 1.13, cz + 0.07), color: TINT.warm, size: 0.045, brightness: 4.2, cell: always });
    }

    // A low white fence, to show where to wait.
    const fence = (from: number, to: number, z: number) => {
      for (const y of [0.2, 0.8]) bar([from, y, z], [to, y, z], 0.032, 0xd9d8de);
      const n = Math.round((to - from) / 0.42);
      for (let i = 0; i <= n; i++) bar([from + ((to - from) * i) / n, 0.02, z], [from + ((to - from) * i) / n, 0.8, z], 0.022, 0xd9d8de);
    };
    fence(-8.4, -3.7, 2.55);
    fence(3.9, 6, 2.2);

    // The bell, on an arm from the engine, with a cord to pull.
    bar([E, 3.3, 1], [E, 3.3, 1.56], 0.04, dark);
    this.ringer.position.set(E, 3.28, 1.5);
    kit.part(new CylinderGeometry(0.09, 0.24, 0.3, 20), gold, { y: -0.24 }, gloss, this.ringer).part(new TorusGeometry(0.235, 0.022, 8, 24), gold, { y: -0.39, rx: Math.PI / 2 }, gloss, this.ringer).part(new SphereGeometry(0.06, 10, 8), 0x2a2622, { y: -0.42 }, gloss, this.ringer);
    kit.rod(0.012, 0.012, 1.1, 0xf0e2c4, { y: -0.98 }, 6, gloss, this.ringer).part(new ConeGeometry(0.05, 0.13, 8), 0xf0e2c4, { y: -1.56, rx: Math.PI }, gloss, this.ringer);

    // What it throws on the ground: the engine first, then the letters, then what's always lit.
    kit.shine(E + 0.8, 1.4, 1.8, 4.6, new Color(0.8, 0.75, 0.5), 0.6);
    for (let i = 0; i < WORD.length; i++) kit.shine((i - 2) * 1.13, 1.7, 2.3, 3.4, (BULBS[(i * 2) % 5] as Color).clone().lerp(new Color(1, 0.7, 0.5), 0.45), 0.5);
    kit.shine(X, 1.6, 2.2, 4.4, new Color(1, 0.68, 0.4), 0.55).shine(cx, 3, cz + 1.2, 3.4, new Color(1, 0.86, 0.6), 0.75).shine(0, 2.4, 3.6, 7.5, new Color(1, 0.72, 0.5), 0.4);

    this.puffs = new Puffs(kit.at(E, 5.05, -0.08), new Color(1, 0.8, 0.5).multiplyScalar(3), 1);
    kit.done();
    kit.group.add(this.ringer);
    kit.group.updateMatrixWorld(true);
    this.bell = kit.at(E, 2.4, 1.5);
    this.counter = kit.at(0.25, 1.75, 1.25);
  }

  ring() {
    this.rung = 0;
  }

  /** How much of it has come on: the engine, then each letter. */
  get shown() {
    return this.said;
  }

  /** Everything lit? */
  get spelled() {
    return this.said >= this.cells;
  }

  /** `clock`: the music's. Says what's just come on (0 the engine, then the letters from 1), or −1. */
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
      const to = i < this.said ? 1 : DIM;
      this.level[i]! += (to - (this.level[i] as number)) * (1 - Math.exp(-dt * 4));
    }
    for (const l of this.lit) l.of.emissiveIntensity = l.low + (l.high - l.low) * Math.max(0, ((this.level[l.cell] as number) - DIM) / (1 - DIM));
    // Steam up: it rocks on its springs, and its wheels think about it.
    const k = this.level[0] as number;
    for (const w of this.wheels) w.rotation.z = -0.09 * Math.sin(clock * Math.PI * 2) * Math.max(0, k - DIM);
    return came;
  }
  private bar = -1;

  dispose() {
    this.kit.dispose();
    this.puffs.dispose();
  }
}
