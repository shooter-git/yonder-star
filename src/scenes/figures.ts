import { Color } from 'three';
import type { Figure } from '../engine/bulbs.ts';

/**
 * The kaleidoscope's figures. Each is drawn once, in half of one slice, and mirrored and repeated
 * round the middle, the way two mirrors do it; every light of the tree has its place in every one.
 * Hidden among them are the shapes of what's still to come on the walk.
 */

type Point = [x: number, y: number];

const PALETTE = {
  blue: new Color(0.07, 0.16, 1),
  sky: new Color(0.16, 0.5, 1),
  violet: new Color(0.42, 0.1, 1),
  rose: new Color(1, 0.12, 0.42),
  red: new Color(1, 0.05, 0.035),
  amber: new Color(1, 0.42, 0.05),
  gold: new Color(1, 0.7, 0.26),
  green: new Color(0.04, 0.85, 0.28),
  teal: new Color(0.03, 0.8, 0.72),
  white: new Color(1, 0.93, 0.82),
  ice: new Color(0.62, 0.82, 1),
};
type Tone = keyof typeof PALETTE;

interface Line {
  /** In the slice's own terms: x out from the middle, y to the side (0 is the mirror). */
  points: Point[];
  tone: Tone | ((u: number) => Tone);
  /** How closely its lights sit (1 as usual). */
  dense: number;
  size: number;
  /** Lies along a mirror, so its two halves would land on each other: they take turns instead. */
  onMirror: boolean;
  /** Drawn about the slice's other mirror (halfway to the next slice). */
  between: boolean;
}

class Slice {
  readonly lines: Line[] = [];
  constructor(readonly folds: number) {}

  add(points: Point[], tone: Line['tone'], options: Partial<Pick<Line, 'dense' | 'size' | 'onMirror' | 'between'>> = {}) {
    this.lines.push({ points, tone, dense: 1, size: 1, onMirror: false, between: false, ...options });
    return this;
  }

  /** A ring round the middle (this slice's part of it). */
  ring(r: number, tone: Line['tone'], options: Parameters<Slice['add']>[2] = {}) {
    const a = Math.PI / this.folds;
    return this.add(curve((u) => [r * Math.cos(u * a), r * Math.sin(u * a)]), tone, options);
  }

  /** A petal standing on the mirror, from r0 out to r1, `wide` at its widest. */
  petal(r0: number, r1: number, wide: number, tone: Line['tone'], options: Parameters<Slice['add']>[2] = {}) {
    return this.add(curve((u) => [r0 + (r1 - r0) * u, wide * Math.sin(Math.PI * u ** 1.25) ** 0.85]), tone, options);
  }
}

const curve = (f: (u: number) => Point, n = 64): Point[] => Array.from({ length: n + 1 }, (_, i) => f(i / n));

/** Spreads the lights evenly along the slice's lines, then mirrors and repeats it. */
function build(slice: Slice, count: number): Placed[] {
  const halves = slice.folds * 2;
  const each = Math.floor(count / halves);
  const measured = slice.lines.map((l) => {
    const at = [0];
    for (let i = 1; i < l.points.length; i++) {
      const [x0, y0] = l.points[i - 1] as Point;
      const [x1, y1] = l.points[i] as Point;
      at.push((at[i - 1] as number) + Math.hypot(x1 - x0, y1 - y0));
    }
    return { l, at, length: at[at.length - 1] as number };
  });
  const total = measured.reduce((s, m) => s + m.length * m.l.dense, 0);
  // How many lights each line gets, the leftovers going to those that lost the most in rounding.
  const shares = measured.map((m) => ((m.length * m.l.dense) / total) * each);
  const counts = shares.map(Math.floor);
  let left = each - counts.reduce((a, b) => a + b, 0);
  for (const i of shares.map((s, i) => [s - Math.floor(s), i] as const).sort((a, b) => b[0] - a[0]).map((p) => p[1])) {
    if (left-- <= 0) break;
    counts[i] = (counts[i] as number) + 1;
  }
  const out: Placed[] = [];
  const width = Math.PI / slice.folds;
  for (let h = 0; h < halves; h++) {
    const side = h % 2 ? -1 : 1;
    const middle = Math.floor(h / 2) * 2 * width;
    measured.forEach((m, i) => {
      const n = counts[i] as number;
      for (let k = 0; k < n; k++) {
        const u = (k + (m.l.onMirror ? (side > 0 ? 0.25 : 0.75) : 0.5)) / n;
        const want = u * m.length;
        let j = 1;
        while (j < m.at.length - 1 && (m.at[j] as number) < want) j++;
        const a = m.at[j - 1] as number;
        const f = (want - a) / Math.max(1e-6, (m.at[j] as number) - a);
        const p = m.l.points[j - 1] as Point;
        const q = m.l.points[j] as Point;
        const x = p[0] + (q[0] - p[0]) * f;
        const y = p[1] + (q[1] - p[1]) * f;
        const local = Math.atan2(y, x);
        const angle = middle + side * (m.l.between ? width - local : local);
        const tone = typeof m.l.tone === 'function' ? m.l.tone(u) : m.l.tone;
        out.push({ r: Math.hypot(x, y), angle, side, size: m.l.size, color: PALETTE[tone] });
      }
    });
  }
  while (out.length < count) out.push({ r: 0, angle: 0, side: 0, size: 0, color: PALETTE.white });
  return out;
}

interface Placed {
  r: number;
  angle: number;
  side: number;
  size: number;
  color: Color;
}

/**
 * Gives each light the place nearest its own: the figure is cut into as many slices as there are
 * strings, and each string's lights take a slice's places from the middle outward.
 */
function assign(placed: Placed[], strings: number, perString: number): Figure {
  const turn = Math.PI * 2;
  const sorted = placed
    .map((p) => ({ ...p, angle: ((p.angle % turn) + turn) % turn }))
    .sort((a, b) => a.angle - b.angle);
  const place = new Float32Array(strings * perString * 4);
  const color = new Float32Array(strings * perString * 4);
  for (let s = 0; s < strings; s++) {
    const mine = sorted.slice(s * perString, (s + 1) * perString).sort((a, b) => a.r - b.r);
    mine.forEach((p, i) => {
      const o = (s * perString + i) * 4;
      place.set([Math.cos(p.angle) * p.r, Math.sin(p.angle) * p.r, p.side, p.size], o);
      color.set([p.color.r, p.color.g, p.color.b, 0], o);
    });
  }
  return { place, color };
}

/** The seeds of a sunflower: the first thing the lights fall into as the spin catches them. */
function sunflower(count: number): Placed[] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const arms: Tone[] = ['blue', 'violet', 'rose', 'amber', 'gold', 'teal', 'sky', 'blue', 'violet', 'rose', 'amber', 'gold', 'green'];
  return Array.from({ length: count }, (_, i) => {
    const r = 1.16 * Math.sqrt((i + 0.5) / count);
    return { r, angle: i * golden, side: 0, size: 0.62 + 0.75 * r, color: PALETTE[arms[i % 13] as Tone] };
  });
}

function petals(): Slice {
  const s = new Slice(8);
  s.petal(0.05, 0.34, 0.075, 'gold', { size: 0.85 });
  s.petal(0.1, 0.66, 0.14, 'rose');
  s.petal(0.16, 0.6, 0.085, 'amber', { size: 0.8 });
  s.petal(0.3, 1.02, 0.17, 'violet', { size: 1.1 });
  s.petal(0.4, 0.92, 0.095, 'sky', { size: 0.9 });
  s.petal(0.3, 0.86, 0.105, 'blue', { between: true });
  s.petal(0.46, 1.16, 0.13, 'teal', { between: true, size: 1.1 });
  s.ring(0.045, 'white', { size: 0.8 });
  s.ring(1.2, (u) => (Math.floor(u * 6) % 2 ? 'gold' : 'rose'), { size: 1.2, dense: 0.7 });
  return s;
}

function snowflake(): Slice {
  const s = new Slice(6);
  s.add([[0.04, 0], [1.12, 0]], (u) => (u < 0.4 ? 'white' : 'ice'), { onMirror: true, size: 1.15, dense: 1.1 });
  const c = Math.cos(Math.PI / 3);
  const n = Math.sin(Math.PI / 3);
  // Branches, longest two thirds of the way out, each with twigs of its own.
  for (const [at, long, tone] of [
    [0.24, 0.15, 'sky'],
    [0.4, 0.25, 'ice'],
    [0.58, 0.33, 'white'],
    [0.76, 0.25, 'ice'],
    [0.92, 0.14, 'sky'],
    [1.04, 0.07, 'violet'],
  ] as [number, number, Tone][]) {
    s.add([[at, 0], [at + long * c, long * n]], tone);
    if (long > 0.2)
      for (const f of [0.45, 0.72]) {
        const x = at + long * f * c;
        const y = long * f * n;
        const twig = long * 0.3 * (1.2 - f);
        s.add([[x, y], [x + twig, y]], 'blue', { size: 0.85 });
        s.add([[x, y], [x - twig * c, y + twig * n]], 'violet', { size: 0.85 });
      }
  }
  // Plates of ice at the middle.
  for (const [r, tone] of [
    [0.12, 'white'],
    [0.2, 'sky'],
  ] as [number, Tone][])
    s.add([[r, 0], [r * Math.cos(Math.PI / 6), r * Math.sin(Math.PI / 6)]], tone);
  s.petal(0.5, 1.0, 0.05, 'blue', { between: true, size: 0.9 });
  s.ring(1.2, (u) => (Math.floor(u * 9) % 3 ? 'blue' : 'ice'), { dense: 0.55 });
  return s;
}

/** The great wheel: a rim and a rim within it, spokes, and a car at the end of each. */
function wheel(): Slice {
  const s = new Slice(12);
  const colors: Tone[] = ['red', 'gold', 'green', 'sky'];
  s.add([[0.12, 0], [0.98, 0]], (u) => colors[Math.floor(u * 7.99) % 4] as Tone, { onMirror: true, size: 1.05, dense: 1.2 });
  s.add([[0.16, 0], [0.6, 0.6 * Math.tan(Math.PI / 12)]], 'violet', { size: 0.8 });
  s.add([[0.98, 0], [0.6, 0.6 * Math.tan(Math.PI / 12)]], 'blue', { size: 0.8 });
  s.ring(0.1, 'white', { dense: 1.2 });
  s.ring(0.6, 'green');
  s.ring(0.9, 'red', { size: 1.1 });
  s.ring(0.98, 'gold', { size: 1.1 });
  s.add(curve((u) => [1.1 - 0.065 * Math.cos(Math.PI * u), 0.065 * Math.sin(Math.PI * u)], 24), 'white', { size: 0.95, dense: 1.3 });
  s.petal(0.2, 0.56, 0.05, 'amber', { between: true, size: 0.85 });
  return s;
}

/** Stars within stars, their points outward. */
function stars(): Slice {
  const s = new Slice(5);
  const half = Math.PI / 5;
  const star = (r: number, waist: number, tone: Line['tone'], options: Parameters<Slice['add']>[2] = {}) =>
    s.add([[r, 0], [r * waist * Math.cos(half), r * waist * Math.sin(half)]], tone, options);
  star(0.2, 0.42, 'white', { size: 0.9 });
  star(0.4, 0.42, 'gold');
  star(0.62, 0.42, 'amber');
  star(0.86, 0.42, 'rose', { size: 1.05 });
  star(1.14, 0.42, 'violet', { size: 1.15 });
  for (const [r, tone] of [
    [0.5, 'sky'],
    [0.74, 'blue'],
    [1.0, 'teal'],
  ] as [number, Tone][])
    s.add([[r, 0], [r * 0.42 * Math.cos(half), r * 0.42 * Math.sin(half)]], tone, { between: true, size: 0.95 });
  s.add([[0.05, 0], [1.1, 0]], (u) => (u < 0.5 ? 'white' : 'gold'), { onMirror: true, dense: 0.45, size: 0.8 });
  return s;
}

/** What's to come: striped canes in the middle, a ring of hearts, and bats all round the edge. */
function secrets(): Slice {
  const s = new Slice(8);
  // A cane, its crook curling away from its mirror image.
  const cane = curve((u) => {
    if (u < 0.62) return [0.13 + (u / 0.62) * 0.2, 0.03];
    const a = ((u - 0.62) / 0.38) * Math.PI * 1.05;
    return [0.33 + 0.045 * Math.sin(a), 0.075 - 0.045 * Math.cos(a)];
  });
  s.add(cane, (u) => (Math.floor(u * 9) % 2 ? 'white' : 'red'), { size: 0.85, dense: 1.6 });
  // A heart, the right way up as you look outward.
  const heart = curve((u) => {
    const a = Math.PI * (1 - u);
    const y = 16 * Math.sin(a) ** 3;
    const x = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
    return [0.6 + x * 0.0092, y * 0.0092];
  });
  s.add(heart, 'rose', { size: 1.05, dense: 1.5 });
  s.add(heart.map(([x, y]) => [0.605 + (x - 0.6) * 0.55, y * 0.55] as Point), 'red', { size: 0.85, dense: 1.1 });
  // A bat with its wings spread, between the hearts and further out.
  const bat: Point[] = [
    [0.115, 0],
    [0.105, 0.018],
    [0.14, 0.03],
    [0.09, 0.05],
    [0.075, 0.09],
    [0.12, 0.15],
    [0.125, 0.23],
    [0.06, 0.275],
    [-0.02, 0.3],
    [0.02, 0.235],
    [-0.02, 0.2],
    [0.012, 0.15],
    [-0.035, 0.115],
    [-0.01, 0.07],
    [-0.075, 0],
  ];
  s.add(bat.map(([x, y]) => [0.99 + x * 1.05, y * 1.05] as Point), 'violet', { between: true, size: 1.05, dense: 1.6 });
  s.petal(0.42, 0.74, 0.05, 'amber', { between: true, size: 0.85 });
  s.ring(0.07, 'gold');
  s.ring(0.455, (u) => (Math.floor(u * 8) % 2 ? 'gold' : 'green'), { size: 0.8 });
  s.add(curve((u) => [1.02 + 0.05 * Math.cos(u * Math.PI), 0.05 * Math.sin(u * Math.PI)], 16), 'gold', { dense: 1.2 });
  return s;
}

/** The tunnel of colors: patches on the square, each with another inside it. */
function quilted(): Slice {
  const s = new Slice(4);
  const tones: Tone[] = ['red', 'blue', 'gold', 'violet', 'green', 'rose'];
  const step = 0.21;
  for (let i = 1; i <= 5; i++) s.add([[i * step, 0], [i * step, Math.min(i * step, 1.05)]], tones[i % 6] as Tone, { size: 1.05 });
  for (let j = 1; j <= 4; j++) s.add([[j * step, j * step], [1.05, j * step]], tones[(j + 3) % 6] as Tone, { size: 1.05 });
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < i; j++) {
      const x = (i + 0.5) * step;
      const y = (j + 0.5) * step;
      const h = step * 0.24;
      s.add([[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h], [x - h, y - h]], tones[(i * 2 + j) % 6] as Tone, { size: 0.85 });
    }
  s.ring(0.05, 'white', { size: 0.8 });
  return s;
}

/** The sugar road: a peppermint, red and white by turns. */
function peppermint(): Slice {
  const s = new Slice(7);
  for (let k = 0; k < 4; k++) {
    s.petal(0.08 + k * 0.03, 1.0 - k * 0.05, 0.2 - k * 0.05, 'red', { size: 1.1 - k * 0.08 });
    s.petal(0.2 + k * 0.04, 1.0 - k * 0.05, 0.16 - k * 0.045, 'white', { between: true, size: 0.95 - k * 0.06 });
  }
  s.ring(0.07, 'red');
  s.ring(1.08, 'red', { size: 1.1 });
  s.ring(1.16, 'white', { size: 1.1 });
  return s;
}

/** The green dome you stood under: strings let down from a middle, scalloped all the way out. */
function dome(): Slice {
  const s = new Slice(12);
  const a = Math.PI / 12;
  s.add([[0.06, 0], [1.14, 0]], (u) => (Math.floor(u * 22) % 6 === 5 ? 'gold' : 'green'), { onMirror: true, dense: 1.3 });
  for (const [r, tone] of [[0.24, 'teal'], [0.44, 'green'], [0.64, 'teal'], [0.84, 'green'], [1.04, 'teal']] as [number, Tone][])
    s.add(curve((u) => [(r + 0.055 * Math.sin((u * Math.PI) / 2)) * Math.cos(u * a), (r + 0.055 * Math.sin((u * Math.PI) / 2)) * Math.sin(u * a)], 20), tone);
  s.ring(0.05, 'gold');
  s.ring(1.18, (u) => (u < 0.3 ? 'gold' : 'green'), { size: 1.15, dense: 0.8 });
  return s;
}

/** The bat tunnel, wings open. */
function winged(): Slice {
  const s = new Slice(5);
  const bat: Point[] = [[0.115, 0], [0.105, 0.018], [0.14, 0.03], [0.09, 0.05], [0.075, 0.09], [0.12, 0.15], [0.125, 0.23], [0.06, 0.275], [-0.02, 0.3], [0.02, 0.235], [-0.02, 0.2], [0.012, 0.15], [-0.035, 0.115], [-0.01, 0.07], [-0.075, 0]];
  const put = (r: number, k: number) => bat.map(([x, y]) => [r + x * k, y * k] as Point);
  s.add(put(0.5, 1.15), 'violet', { dense: 1.4 });
  s.add(put(0.98, 1.9), 'violet', { dense: 1.3, size: 1.1 });
  s.add(put(0.98, 1.55), 'rose', { dense: 0.8, size: 0.85 });
  s.add(put(0.76, 1.3), 'amber', { between: true, dense: 1.3 });
  s.add(put(0.26, 0.6), 'gold', { between: true, dense: 1.1, size: 0.8 });
  for (const [r, w] of [[0.98, 0.05], [0.5, 0.03]] as [number, number][]) s.add(curve((u) => [r + 0.11 + 0.012 * Math.cos(u * 6.28), w + 0.012 * Math.sin(u * 6.28)], 10), 'gold', { dense: 2, size: 0.8 });
  s.ring(0.08, 'white', { size: 0.8 });
  s.ring(1.24, 'blue', { dense: 0.7 });
  return s;
}

/** And the heart somebody drew on a whole tree: one, this time, as big as the sky. */
function heart(): Slice {
  const s = new Slice(1);
  const line = (k: number) =>
    curve((u) => {
      const a = Math.PI * u;
      return [(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 1.5) * 0.0655 * k, 16 * Math.sin(a) ** 3 * 0.0655 * k];
    }, 120);
  s.add(line(1), 'rose', { size: 1.25, dense: 1.5 });
  s.add(line(0.9), 'red', { size: 1.1, dense: 1.2 });
  s.add(line(0.76), 'rose', { size: 1 });
  s.add(line(0.6), 'gold', { size: 0.95 });
  s.add(line(0.42), 'amber', { size: 0.85 });
  s.ring(0.13, 'white', { size: 0.8, dense: 0.8 });
  s.ring(1.27, (u) => (Math.floor(u * 40) % 2 ? 'gold' : 'white'), { dense: 0.45, size: 1.2 });
  return s;
}

/** The second time, at the end of the night: every shape in it is somewhere you've been. */
export function homeFigures(strings: number, perString: number): Figure[] {
  return [quilted(), peppermint(), dome(), winged(), wheel(), heart()].map((s) => assign(build(s, strings * perString), strings, perString));
}
export const HOME_FOLDS = [4, 7, 12, 5, 12, 6];

/** Every figure, in the order they come round. */
export function figures(strings: number, perString: number): Figure[] {
  const count = strings * perString;
  return [
    assign(sunflower(count), strings, perString),
    ...[petals(), snowflake(), secrets(), wheel(), stars()].map((s) => assign(build(s, count), strings, perString)),
  ];
}

/** How many times each figure repeats round the middle (for the glass behind it). */
export const FOLDS = [13, 8, 6, 8, 12, 5];
