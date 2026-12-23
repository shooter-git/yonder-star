import { Color, Vector3 } from 'three';
import type { Lamp } from '../engine/lamps.ts';

/** One line of lights in the sign: where it runs (metres from the letter's middle, right and up), and whether it comes back round. */
interface Line {
  points: [number, number][];
  round?: boolean;
}

const HEART: [number, number][] = [[0, 0.36], [0.3, 0.84], [0.44, 0.95], [0.8, 0.93], [0.97, 0.78], [0.99, 0.5], [0.9, 0.2], [0, -1.05]];
const heart = (size: number, down: number): [number, number][] => [...HEART, ...HEART.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number])].map(([x, y]) => [x * size, y * size + down]);
const cup = (wide: number, high: number): [number, number][] => [
  [-wide, high],
  ...Array.from({ length: 13 }, (_, i) => [-Math.cos((i / 12) * Math.PI) * wide, -high + wide - Math.sin((i / 12) * Math.PI) * wide] as [number, number]),
  [wide, high],
];

/** The three of them: a tall thin one with wide feet, a heart gone over twice, and one drawn in three lines side by side. */
const LETTERS: { middle: [number, number]; color: Color; cells: number; lines: Line[] }[] = [
  { middle: [-7.4, 6.7], color: new Color(0.72, 0.34, 1), cells: 5, lines: [{ points: [[-1.75, 3.2], [1.75, 3.2]] }, { points: [[0, 3.2], [0, -3.2]] }, { points: [[-1.75, -3.2], [1.75, -3.2]] }] },
  { middle: [0, 7], color: new Color(1, 0.1, 0.62), cells: 8, lines: [{ points: heart(3.5, 0), round: true }, { points: heart(2.72, 0.02), round: true }] },
  { middle: [7.5, 5.3], color: new Color(1, 0.13, 0.72), cells: 6, lines: [{ points: cup(1.85, 2.5) }, { points: cup(1.52, 2.5) }, { points: cup(1.19, 2.5) }] },
];

/** I ♥ U, written in lights across three trees: which lamp groups each letter has, and its lamps. */
export class ThreeTrees {
  readonly lamps: Lamp[] = [];
  /** Lamp groups it needs. */
  readonly cells = LETTERS.reduce((n, l) => n + l.cells, 0);
  /** The middle of each letter (world). */
  readonly letters: Vector3[] = [];

  /** `at`: the foot of the middle one, facing `yaw`. */
  constructor(at: Vector3, yaw: number, private readonly firstCell: number, gap: number) {
    const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    let cell = firstCell;
    for (const { middle, color, cells, lines } of LETTERS) {
      const o = at.clone().addScaledVector(right, middle[0]).setY(middle[1]);
      this.letters.push(o);
      // Each is lit the way you'd write it: one line after another (the heart both at once, from the dip).
      const long = lines.map((l) => l.points.reduce((n, p, i) => (i || l.round ? n + Math.hypot(p[0] - (l.points.at(i - 1) as number[])[0]!, p[1] - (l.points.at(i - 1) as number[])[1]!) : n), 0));
      const together = lines.length !== 3 || middle[0] > 0;
      const all = together ? 1 : long.reduce((a, b) => a + b, 0);
      let before = 0;
      lines.forEach((l, k) => {
        let gone = 0;
        for (let i = 0; i < l.points.length - (l.round ? 0 : 1); i++) {
          const a = l.points[i] as [number, number];
          const b = l.points[(i + 1) % l.points.length] as [number, number];
          const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const n = Math.max(1, Math.round(d / gap));
          for (let j = 0; j < n; j++) {
            const f = together ? (gone + (d * j) / n) / (long[k] as number) : (before + gone + (d * j) / n) / all;
            this.lamps.push({
              at: o.clone().addScaledVector(right, a[0] + ((b[0] - a[0]) * j) / n).add(new Vector3(0, a[1] + ((b[1] - a[1]) * j) / n, 0)),
              color,
              size: 0.095,
              brightness: 11,
              cell: cell + Math.min(cells - 1, Math.floor(f * cells)),
              own: (this.lamps.length * 0.618) % 1,
            });
          }
          gone += d;
        }
        before += long[k] as number;
      });
      cell += cells;
    }
  }

  /**
   * How bright each part is, `since` its first letter began (s): two seconds to a letter, and then all of
   * it beating together (`thump`, 0–1). `out` hears about each group, `letter` about each letter.
   */
  update(since: number, thump: number, out: (cell: number, level: number, flash: number) => void, letter: (i: number, level: number) => void) {
    let cell = this.firstCell;
    LETTERS.forEach(({ cells }, i) => {
      const own = since - i * 2;
      let sum = 0;
      for (let k = 0; k < cells; k++) {
        const t = own - (k / cells) * 0.9;
        const lit = Math.min(1, Math.max(0, t / 0.25));
        const beat = i === 1 ? 1 : 0.6;
        out(cell++, 0.1 + lit * (0.5 + 0.9 * thump * beat), Math.max(t > 0 ? 0.6 * Math.exp(-t * 3) : 0, lit * thump * 0.25 * beat));
        sum += lit / cells;
      }
      letter(i, sum * (0.6 + 0.8 * thump));
    });
  }
}
