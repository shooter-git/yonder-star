import { Color, Group, Vector3 } from 'three';
import { Cutout, eye, oval, type Piece } from './cutout.ts';
import { TINT } from './wrapped.ts';

type Paint = CanvasRenderingContext2D;
const dab = (g: Paint, color: string, path: string) => {
  g.fillStyle = color;
  g.fill(new Path2D(path));
};
const line = (g: Paint, color: string, width: number, path: string) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke(new Path2D(path));
};

/** Fat painted figures, 100 wide and 150 tall, standing on y = 0. */
const DIGIT: Record<string, string> = {
  0: 'M 50 -150 C 12 -150 0 -118 0 -75 C 0 -32 12 0 50 0 C 88 0 100 -32 100 -75 C 100 -118 88 -150 50 -150 Z M 50 -114 C 62 -114 64 -96 64 -75 C 64 -54 62 -36 50 -36 C 38 -36 36 -54 36 -75 C 36 -96 38 -114 50 -114 Z',
  1: 'M 12 -106 L 52 -150 L 78 -150 L 78 -32 L 98 -32 L 98 0 L 16 0 L 16 -32 L 40 -32 L 40 -98 L 26 -84 Z',
  2: 'M 4 -98 C 4 -132 24 -150 52 -150 C 82 -150 98 -132 98 -105 C 98 -84 84 -70 68 -56 L 46 -36 L 98 -36 L 98 0 L 2 0 L 2 -30 L 46 -72 C 58 -84 62 -92 62 -103 C 62 -112 58 -117 51 -117 C 43 -117 39 -111 39 -98 Z',
  3: 'M 6 -150 L 94 -150 L 94 -120 L 66 -92 C 86 -90 98 -72 98 -48 C 98 -16 76 0 46 0 C 26 0 12 -6 2 -16 L 18 -46 C 28 -38 36 -34 45 -34 C 56 -34 62 -40 62 -50 C 62 -60 54 -65 42 -65 L 30 -65 L 26 -84 L 52 -116 L 6 -116 Z',
  4: 'M 48 -150 L 82 -150 L 82 -62 L 98 -62 L 98 -30 L 82 -30 L 82 0 L 46 0 L 46 -30 L 2 -30 L 2 -60 Z M 47 -102 L 32 -62 L 47 -62 Z',
  5: 'M 12 -150 L 92 -150 L 92 -116 L 44 -116 L 42 -98 C 48 -101 54 -102 60 -102 C 84 -102 98 -82 98 -54 C 98 -18 78 0 46 0 C 26 0 12 -6 2 -16 L 18 -46 C 27 -38 35 -34 43 -34 C 55 -34 62 -41 62 -52 C 62 -63 55 -69 45 -69 C 38 -69 31 -67 24 -62 L 6 -72 Z',
  6: 'M 88 -146 L 80 -114 C 70 -119 40 -122 38 -92 C 46 -99 54 -101 62 -101 C 86 -101 100 -80 100 -53 C 100 -20 80 0 51 0 C 18 0 2 -24 2 -68 C 2 -126 32 -158 88 -146 Z M 51 -70 C 42 -70 38 -61 38 -51 C 38 -41 42 -32 51 -32 C 60 -32 64 -41 64 -51 C 64 -61 60 -70 51 -70 Z',
  7: 'M 4 -150 L 98 -150 L 98 -120 L 52 0 L 14 0 L 56 -114 L 4 -114 Z',
  8: 'M 50 -150 C 20 -150 6 -132 6 -110 C 6 -96 12 -86 22 -79 C 8 -71 0 -58 0 -42 C 0 -16 20 0 50 0 C 80 0 100 -16 100 -42 C 100 -58 92 -71 78 -79 C 88 -86 94 -96 94 -110 C 94 -132 80 -150 50 -150 Z M 50 -120 C 58 -120 62 -114 62 -106 C 62 -98 58 -92 50 -92 C 42 -92 38 -98 38 -106 C 38 -114 42 -120 50 -120 Z M 50 -64 C 60 -64 64 -56 64 -47 C 64 -38 60 -30 50 -30 C 40 -30 36 -38 36 -47 C 36 -56 40 -64 50 -64 Z',
  9: 'M 12 -4 L 20 -36 C 30 -31 60 -28 62 -58 C 54 -51 46 -49 38 -49 C 14 -49 0 -70 0 -97 C 0 -130 20 -150 49 -150 C 82 -150 98 -126 98 -82 C 98 -24 68 8 12 -4 Z M 49 -118 C 40 -118 36 -109 36 -99 C 36 -89 40 -80 49 -80 C 58 -80 62 -89 62 -99 C 62 -109 58 -118 49 -118 Z',
};
const FACE = ['#d8453c', '#2f77c9', '#f0b83c', '#2f9a62', '#8a4fc0', '#e9783a'];
const BULB = [TINT.red, TINT.blue, TINT.gold, TINT.green, TINT.violet, new Color(1, 0.3, 0.07)];

/** What sits with each number: a creature or a thing, painted, on a board of its own that can hop. */
function company(n: number): Piece[] {
  const bird = (body: string, wing: string, beak: string, x: number, y: number, s: number, more?: (g: Paint) => void): Piece => ({
    d: `M ${-34 * s} ${-4 * s} C ${-52 * s} ${-10 * s} ${-62 * s} ${-24 * s} ${-60 * s} ${-30 * s} C ${-44 * s} ${-22 * s} ${-34 * s} ${-28 * s} ${-24 * s} ${-36 * s} C ${-10 * s} ${-48 * s} ${4 * s} ${-40 * s} ${8 * s} ${-52 * s} C ${10 * s} ${-68 * s} ${36 * s} ${-70 * s} ${40 * s} ${-52 * s} L ${54 * s} ${-46 * s} L ${40 * s} ${-42 * s} C ${40 * s} ${-14 * s} ${20 * s} 0 ${-4 * s} 0 C ${-16 * s} 0 ${-26 * s} 0 ${-34 * s} ${-4 * s} Z`,
    color: body, at: [x, y], z: 7, thick: 3,
    paint: (g) => {
      dab(g, wing, `M ${-30 * s} ${-14 * s} C ${-14 * s} ${-36 * s} ${8 * s} ${-34 * s} ${14 * s} ${-20 * s} C ${4 * s} ${-6 * s} ${-16 * s} ${-4 * s} ${-30 * s} ${-14 * s} Z`);
      for (let i = 0; i < 3; i++) line(g, 'rgba(40,20,40,0.4)', 1.6 * s, `M ${(-20 + i * 9) * s} ${-12 * s} Q ${(-10 + i * 9) * s} ${-20 * s} ${(2 + i * 6) * s} ${-24 * s}`);
      dab(g, beak, `M ${39 * s} ${-54 * s} L ${56 * s} ${-46 * s} L ${39 * s} ${-41 * s} Z`);
      eye(g, 27 * s, -54 * s, 4.6 * s, true);
      more?.(g);
    },
  });
  const leaf = 'M 0 0 C 6 -14 22 -18 34 -10 C 26 4 10 8 0 0 Z';
  switch (n) {
    case 1:
      return [{ d: `${leaf}`, color: '#3f9a4a', at: [62, -158], z: 4, thick: 2 }, { d: 'M 0 0 C -10 -16 -8 -30 0 -38 C 8 -30 10 -16 0 0 Z M 0 0 C 14 0 20 12 14 24 C 8 34 -8 34 -14 24 C -20 12 -14 0 0 0 Z', color: '#d7c43f', at: [4, -40], z: 8, thick: 3 }, bird('#a9683a', '#7a4426', '#e9a23c', 52, -152, 0.8, (g) => dab(g, '#f3e2c4', oval(20, -20, 9, 12)))];
    case 2:
      return [bird('#d8dbe6', '#b0b6cc', '#e58a6a', 20, -150, 0.72), { ...bird('#eceef5', '#c4c9da', '#e58a6a', 96, -34, 0.72) }];
    case 3:
      return [0, 1, 2].map((i) => ({ d: 'M 0 0 C -16 0 -20 -14 -16 -26 C -12 -38 12 -38 16 -26 C 20 -14 16 0 0 0 Z', color: ['#f4e7cf', '#eec9a0', '#f4e7cf'][i] as string, at: [20 + i * 31, 0] as [number, number], z: 8 + (i % 2) * 3, thick: 4, paint: (g: Paint) => { for (let k = 0; k < 7; k++) dab(g, 'rgba(150,90,50,0.4)', oval(-9 + ((k * 7) % 19), -7 - ((k * 11) % 24), 1.4)); } })).concat([bird('#f1efe9', '#d8cfc0', '#eaa63a', 44, -150, 0.9, (g) => dab(g, '#d63a32', 'M 12 -60 C 10 -74 20 -74 22 -66 C 24 -78 34 -76 33 -65 Z')) as never]);
    case 4:
      return [bird('#2c2f46', '#454b70', '#f0a83a', 72, -150, 0.95, (g) => { for (const k of [0, 1, 2]) line(g, 'rgba(255,220,140,0.9)', 2, `M ${56 + k * 5} ${-58 - k * 3} q 6 8 0 16`); }), { d: 'M 0 0 L 0 -26 L 18 -32 L 18 -7 C 18 1 6 2 7 -5 C 8 -9 13 -10 15 -9 L 15 -24 L 3 -20 L 3 4 C 3 11 -9 12 -8 5 C -7 1 -3 -1 0 0 Z', color: '#ffd46a', at: [134, -172], z: 4, thick: 2 }];
    case 5:
      return Array.from({ length: 5 }, (_, i) => ({ d: `${oval(0, 0, 17)} ${oval(0, 0, 10.5)}`, color: '#ffcf4a', at: [[-6, -118], [18, -40], [52, -90], [88, -30], [104, -128]][i] as [number, number], z: 7 + i, thick: 3, bulbs: 9, bulb: TINT.gold }));
    case 6:
      return [bird('#f7f4ec', '#dcd8ce', '#f08a2c', 30, 0, 1.05, (g) => line(g, 'rgba(90,120,180,0.8)', 5, 'M 12 -42 Q 24 -36 38 -42')), { d: 'M 0 0 C -12 0 -15 -11 -12 -20 C -9 -29 9 -29 12 -20 C 15 -11 12 0 0 0 Z', color: '#f6d98a', at: [92, 0], z: 9, thick: 4 }];
    case 7:
      return [{ d: 'M -56 0 C -66 -18 -48 -34 -20 -32 C 6 -30 20 -28 24 -44 C 28 -64 8 -78 14 -98 C 20 -116 48 -114 50 -96 L 66 -88 L 50 -84 C 40 -84 38 -76 42 -62 C 48 -36 50 -8 20 0 Z', color: '#fbf8f2', at: [46, 0], z: 8, thick: 4, bulbs: 15, bulb: TINT.white, paint: (g) => { dab(g, '#e0dce8', 'M -50 -8 C -40 -40 -6 -40 12 -18 C -6 -2 -34 0 -50 -8 Z'); dab(g, '#ef7f2e', 'M 50 -96 L 68 -88 L 50 -84 Z'); dab(g, '#1f1a28', 'M 40 -100 L 52 -96 L 50 -88 Z'); eye(g, 36, -99, 4, true); } }];
    case 8:
      return [{ d: 'M -24 0 L -30 -44 L 30 -44 L 24 0 Z', color: '#b9c6da', at: [8, 0], z: 9, thick: 5, paint: (g) => { line(g, '#e9f0fb', 3, 'M -28 -34 L 28 -34 M -26 -12 L 26 -12'); dab(g, '#ffffff', oval(0, -43, 27, 5)); } }, { d: 'M -24 0 L -30 -44 L 30 -44 L 24 0 Z', color: '#c8d3e4', at: [92, 0], z: 9, thick: 5, paint: (g) => { line(g, '#eef4ff', 3, 'M -28 -34 L 28 -34 M -26 -12 L 26 -12'); dab(g, '#ffffff', oval(0, -43, 27, 5)); } }];
    case 9:
      return [0, 1].map((i) => ({ d: 'M -36 0 C -44 -8 -38 -22 -26 -24 C -12 -26 0 -14 16 -14 C 34 -14 44 -8 40 0 Z', color: '#f2a7bd', at: [16 + i * 70, i ? -4 : 0] as [number, number], z: 8, thick: 4, paint: (g: Paint) => { dab(g, '#c9587e', oval(-22, -20, 13, 5)); line(g, '#ffd9e4', 3, 'M -30 -24 C -10 -52 14 -44 4 -70 M -16 -24 C -30 -48 -34 -52 -24 -72'); } }));
    case 10:
      return [{ d: 'M -46 0 C -58 -6 -48 -16 -34 -14 C -44 -34 -24 -46 -2 -44 C 2 -58 24 -60 28 -46 C 44 -44 46 -26 32 -20 L 40 -6 L 54 -2 L 34 2 L 20 -12 L -8 -10 L -14 0 Z', color: '#58b648', at: [98, -156], z: 8, thick: 4, paint: (g) => { dab(g, '#c9ec8e', 'M -20 -14 C -4 -8 18 -10 30 -22 C 14 -16 -6 -20 -20 -14 Z'); eye(g, 14, -50, 6, true); line(g, '#2b5a20', 2.4, 'M 14 -32 Q 28 -28 38 -36'); } }];
    case 11:
      return [{ d: 'M 0 0 L 0 -58 L 11 -58 L 11 -2 L 12 -2 L 12 -66 L 23 -66 L 23 -4 L 24 -4 L 24 -74 L 35 -74 L 35 -6 L 36 -6 L 36 -82 L 47 -82 L 47 -8 L 48 -8 L 48 -90 L 59 -90 L 59 -10 Z', color: '#d39a4e', at: [72, -2], z: 10, thick: 5, paint: (g) => { dab(g, '#a8332c', 'M -2 -34 L 62 -48 L 62 -38 L -2 -24 Z'); for (let i = 0; i < 5; i++) dab(g, '#4a2a16', oval(5.5 + i * 12, -56 - i * 8, 4, 2)); } }];
    default:
      return [{ d: 'M -44 0 L -44 -44 C -44 -56 44 -56 44 -44 L 44 0 C 44 12 -44 12 -44 0 Z', color: '#c93a34', at: [102, 0], z: 11, thick: 7, bulbs: 14, bulb: TINT.gold, paint: (g) => { dab(g, '#f7ecd4', oval(0, -45, 44, 9)); line(g, '#f3c451', 4, 'M -44 -36 L -26 -4 L -8 -34 L 10 -2 L 28 -34 L 44 -6'); line(g, '#8a5a2c', 5, 'M -30 -66 L 14 -48 M 34 -68 L -4 -47'); } }];
  }
}

/** A number as tall as you are, with its company and bulbs round its edge. It knows how to count to itself. */
export class PaintedNumber {
  readonly group = new Group();
  readonly figure: Cutout;
  readonly friends: Cutout;
  readonly centre = new Vector3();
  /** When it last counted one (clock, s), and how many it has. */
  private last = -9;
  private woke = -99;
  private hop = 0;

  constructor(readonly n: number, position: Vector3, yaw: number) {
    const text = String(n);
    const face = FACE[(n * 5) % 6] as string;
    const pieces: Piece[] = [...text].map((d, i) => ({
      d: DIGIT[d] as string,
      color: face,
      at: [(i - (text.length - 1) / 2) * 104 - 50, 0],
      z: i * 2,
      thick: 14,
      bulbs: 13,
      bulb: BULB[(n * 5 + 2) % 6] as Color,
      paint: (g) => {
        for (let k = 0; k < 16; k++) dab(g, 'rgba(255,248,225,0.5)', oval(8 + ((k * 37) % 88), -10 - ((k * 53) % 136), 3.4));
      },
    }));
    this.figure = new Cutout(pieces, 1.25, n);
    const off = -((text.length - 1) / 2) * 104 - 50;
    this.friends = new Cutout(company(n).map((p) => ({ ...p, at: [(p.at?.[0] ?? 0) + off, p.at?.[1] ?? 0], z: (p.z ?? 0) + 14 })), 1.25, n + 20);
    this.group.add(this.figure.group, this.friends.group);
    this.group.position.copy(position);
    this.group.rotation.y = yaw;
    this.centre.copy(position).setY(1);
    this.figure.wake(0.25);
    this.friends.wake(0.4);
  }

  get counting(): boolean {
    return this.woke > -50;
  }

  wake(clock: number) {
    this.woke = clock;
  }

  /** One of its beats. */
  beat(clock: number) {
    this.last = clock;
    this.hop = 1;
  }

  update(dt: number, clock: number) {
    const up = this.woke > -50 ? Math.min(1, (clock - this.woke) * 3) : 0;
    const flash = Math.exp(-(clock - this.last) * 7);
    this.figure.wake(0.25 + 0.75 * up, flash * 0.9);
    this.friends.wake(0.4 + 0.6 * up, flash);
    this.hop = Math.max(0, this.hop - dt * 5.5);
    this.friends.group.position.y = 0.16 * Math.sin(this.hop * Math.PI);
  }

  dispose() {
    this.figure.dispose();
    this.friends.dispose();
  }
}
