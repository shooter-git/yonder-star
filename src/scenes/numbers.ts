import { Color, Group, InstancedMesh, type Mesh, Object3D, Vector3 } from 'three';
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

/** What came on that day: one of them, painted; where each of them stands (cm: across, up, and how far round it's turned); and anything they stand on. */
interface Day {
  gift: Piece;
  places: { x: number; y: number; z?: number; turn?: number; back?: boolean }[];
  scale?: number;
  more?: Piece[];
}
const row = (n: number, apart: number) => Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * apart, y: 0, z: 26 + (i % 2) * 8 }));

const bird = (body: string, wing: string, beak: string, s: number, more?: (g: Paint) => void): Piece => ({
  d: `M ${-34 * s} ${-4 * s} C ${-52 * s} ${-10 * s} ${-62 * s} ${-24 * s} ${-60 * s} ${-30 * s} C ${-44 * s} ${-22 * s} ${-34 * s} ${-28 * s} ${-24 * s} ${-36 * s} C ${-10 * s} ${-48 * s} ${4 * s} ${-40 * s} ${8 * s} ${-52 * s} C ${10 * s} ${-68 * s} ${36 * s} ${-70 * s} ${40 * s} ${-52 * s} L ${54 * s} ${-46 * s} L ${40 * s} ${-42 * s} C ${40 * s} ${-14 * s} ${20 * s} 0 ${-4 * s} 0 C ${-16 * s} 0 ${-26 * s} 0 ${-34 * s} ${-4 * s} Z`,
  color: body,
  thick: 3,
  paint: (g) => {
    dab(g, wing, `M ${-30 * s} ${-14 * s} C ${-14 * s} ${-36 * s} ${8 * s} ${-34 * s} ${14 * s} ${-20 * s} C ${4 * s} ${-6 * s} ${-16 * s} ${-4 * s} ${-30 * s} ${-14 * s} Z`);
    for (let i = 0; i < 3; i++) line(g, 'rgba(40,20,40,0.4)', 1.6 * s, `M ${(-20 + i * 9) * s} ${-12 * s} Q ${(-10 + i * 9) * s} ${-20 * s} ${(2 + i * 6) * s} ${-24 * s}`);
    dab(g, beak, `M ${39 * s} ${-54 * s} L ${56 * s} ${-46 * s} L ${39 * s} ${-41 * s} Z`);
    eye(g, 27 * s, -54 * s, 5 * s, true);
    more?.(g);
  },
});

/**
 * The twelve days of Christmas, as the song has them: as many of each as the number says, to be counted.
 * There's nobody here but animals, so the animals are playing all the parts.
 */
function day(n: number): Day {
  switch (n) {
    case 1:
      return {
        gift: bird('#b8622e', '#8a4222', '#f0b040', 0.62, (g) => dab(g, '#f2dcb0', oval(15, -15, 8, 9))),
        places: [{ x: 92, y: -121, z: 16, back: true }],
        more: [
          {
            d: 'M -6 0 L -7 -40 C -44 -34 -56 -70 -38 -88 C -50 -114 -22 -136 0 -130 C 26 -138 50 -112 40 -90 C 58 -68 42 -34 7 -40 L 6 0 Z',
            color: '#2f8a46', at: [92, 0], z: 4, thick: 5, bulbs: 15, bulb: TINT.green,
            paint: (g) => {
              dab(g, '#6a4326', 'M -9 2 L -9 -41 L 9 -41 L 9 2 Z');
              for (const [x, y] of [[-26, -62], [4, -56], [28, -66], [-14, -92], [18, -98]] as const) {
                dab(g, '#f2d23c', `M ${x} ${y - 11} C ${x + 5} ${y - 6} ${x + 9} ${y} ${x + 7} ${y + 5} C ${x + 4} ${y + 11} ${x - 4} ${y + 11} ${x - 7} ${y + 5} C ${x - 9} ${y} ${x - 5} ${y - 6} ${x} ${y - 11} Z`);
                line(g, '#5a3a1c', 1.8, `M ${x} ${y - 10} l 2 -6`);
              }
            },
          },
        ],
      };
    case 2:
      return { gift: bird('#e6e9f2', '#b4bcd4', '#e58a6a', 0.62), places: [{ x: -34, y: -147, z: 6 }, { x: 34, y: -147, z: 6, back: true }] };
    case 3:
      return {
        gift: {
          d: 'M -6 0 L -6 -8 C -24 -10 -34 -26 -34 -48 C -26 -40 -16 -34 -4 -36 C 4 -38 4 -46 6 -52 C -4 -54 -2 -64 8 -65 C 18 -70 32 -66 31 -58 C 31 -55 27 -53 24 -52 L 24 -48 L 34 -44 L 24 -41 C 26 -24 20 -10 8 -8 L 8 0 Z',
          color: '#f6e6c6', thick: 3,
          paint: (g) => {
            dab(g, '#2f55b8', 'M -6 -72 L 36 -72 L 36 -54 L -2 -53 Z');
            dab(g, '#ef8f2e', 'M 24 -49 L 36 -44 L 24 -40 Z M -8 -8 L 10 -8 L 10 1 L -8 1 Z');
            dab(g, '#d23b30', 'M 19 -41 C 24 -41 25 -31 20 -31 C 16 -32 16 -40 19 -41 Z');
            dab(g, '#d9a868', 'M -24 -30 C -10 -34 6 -30 10 -22 C 0 -10 -16 -12 -24 -30 Z');
            dab(g, '#b8803c', 'M -36 -50 L -24 -38 L -26 -20 L -36 -30 Z');
            eye(g, 16, -47, 3.6, true);
          },
        },
        places: row(3, 74),
      };
    case 4:
      return {
        gift: bird('#4a6fd6', '#a9c0ff', '#ffb52e', 0.52),
        places: [{ x: -92, y: -157, z: 8 }, { x: -32, y: -158, z: 8 }, { x: 32, y: -160, z: 8, back: true }, { x: 92, y: -162, z: 8, back: true }],
        more: [
          { d: 'M -128 2 C -60 -6 40 -4 128 -8 L 128 -1 C 60 5 0 8 -128 10 Z', color: '#7a4e2c', at: [0, -156], z: 2, thick: 6, bulbs: 14, bulb: TINT.gold },
          ...[-66, 58].map((x): Piece => ({ d: 'M 0 0 L 0 -26 L 18 -32 L 18 -7 C 18 -1 8 0 8 -6 C 8 -11 13 -11 14 -10 L 14 -22 L 4 -19 L 4 -1 C 4 5 -6 6 -6 0 C -6 -5 -1 -5 0 -4 Z', color: '#ffd24a', at: [x, -212], z: 4, thick: 2 })),
        ],
      };
    case 5:
      return {
        gift: { d: `${oval(0, 0, 22)} M -13.5 0 A 13.5 13.5 0 1 0 13.5 0 A 13.5 13.5 0 1 0 -13.5 0 Z`, color: '#ffc42e', thick: 5, paint: (g) => { line(g, '#fff3b8', 3.4, 'M -15 -9 A 17.5 17.5 0 0 1 4 -17'); line(g, 'rgba(170,90,0,0.6)', 3, 'M 15 9 A 17.5 17.5 0 0 1 -4 17'); } },
        places: [[-92, -128], [-46, -163], [0, -176], [46, -163], [92, -128]].map(([x, y]) => ({ x: x as number, y: y as number, z: 8 })),
      };
    case 6:
      return {
        gift: {
          d: 'M -30 -14 C -36 -24 -28 -34 -20 -32 C -8 -36 6 -36 12 -30 C 12 -44 8 -58 16 -64 C 24 -70 32 -64 31 -57 L 43 -52 L 30 -49 C 26 -44 28 -30 26 -20 C 24 -10 10 -8 2 -8 C 6 -2 2 1 -6 1 C -14 1 -18 -4 -14 -8 C -22 -8 -28 -10 -30 -14 Z',
          color: '#fbf7ee', thick: 3,
          paint: (g) => {
            dab(g, '#f0c063', 'M -20 -8.5 L 8 -8.5 L 8 3 L -20 3 Z');
            dab(g, '#f08a2c', 'M 30 -58 L 45 -52 L 29 -48 Z');
            dab(g, '#d5d3dd', 'M -24 -22 C -12 -32 6 -28 12 -18 C 2 -10 -16 -10 -24 -22 Z');
            line(g, '#3f74c9', 4, 'M 11 -40 Q 19 -36 28 -40');
            eye(g, 22, -57, 3.6, true);
          },
        },
        places: row(6, 54),
      };
    case 7:
      return {
        gift: {
          d: 'M -26 0 C -34 -10 -26 -20 -12 -18 C 0 -17 10 -16 12 -26 C 14 -38 2 -44 6 -55 C 10 -64 25 -63 26 -53 L 36 -49 L 26 -46 C 21 -46 20 -42 22 -35 C 26 -20 27 -4 12 0 Z',
          color: '#fdfbf6', thick: 3,
          paint: (g) => {
            dab(g, '#dcd8e8', 'M -26 -5 C -20 -22 -2 -22 6 -10 C -4 0 -20 0 -26 -5 Z');
            dab(g, '#ef7f2e', 'M 27 -53 L 38 -49 L 27 -46 Z');
            dab(g, '#1f1a28', 'M 21 -56 L 28 -53 L 27 -49 Z');
            eye(g, 18, -54, 3, true);
          },
        },
        places: row(7, 47).map((p) => ({ ...p, y: -8 })),
        more: [
          {
            d: `M -178 0 L -178 -10 ${Array.from({ length: 12 }, (_, i) => `Q ${-163 + i * 29.67} ${-22} ${-148.3 + i * 29.67} -10`).join(' ')} L 178 0 Z`,
            color: '#2b78d0', z: 38, thick: 3, bulbs: 17, bulb: TINT.blue,
            paint: (g) => { for (let i = 0; i < 12; i++) line(g, 'rgba(210,235,255,0.7)', 2, `M ${-172 + i * 29.67} -8 Q ${-163 + i * 29.67} -15 ${-153 + i * 29.67} -8`); },
          },
        ],
      };
    case 8:
      return {
        gift: {
          d: 'M -21 0 L -21 -15 C -25 -26 -15 -29 -6 -28.5 L 8 -28.5 C 9 -35 13 -37 18 -35.5 L 23 -39 L 23 -33 C 28 -29 28 -23 23 -21.5 C 18 -20 15 -20 14 -18 L 14 0 L 8 0 L 8 -10 L 5 -10 L 3 1 L -9 1 L -11 -10 L -14 -10 L -14 0 Z',
          color: '#fdf8ee', thick: 3,
          paint: (g) => {
            dab(g, '#6a4030', 'M -18 -29 C -8 -31 -4 -24 -8 -19 C -14 -15 -20 -20 -18 -29 Z M 1 -29 C 8 -30 9 -22 4 -19 C -1 -19 -2 -26 1 -29 Z M -22 -12 L -13 -12 L -13 -6 L -22 -6 Z');
            dab(g, '#c3d2e6', 'M -12 -10.5 L 6 -10.5 L 4 2 L -10 2 Z');
            dab(g, '#ffffff', oval(-3, -10, 7.4, 1.8));
            dab(g, '#f2a7a0', oval(24.5, -25.5, 4.4, 4));
            eye(g, 17.5, -30, 2.6, true);
          },
        },
        places: row(8, 45),
        scale: 1.12,
      };
    case 9:
      return {
        gift: {
          d: 'M -2 0 L -2 -26 L -5 -26 L -12 -15 L -3 -10 L -4 -7 L -17 -14 L -9 -26 L -22 -27 C -22 -34 -20 -38 -16 -41 C -12 -48 2 -48 8 -42 C 12 -50 4 -56 4 -64 C 4 -75 21 -75 22 -65 C 22 -60 23 -58 18 -53 L 15 -60 C 14 -64 11 -64 11 -62 C 11 -56 20 -50 17 -39 L 23 -27 L 2 -26 L 2 0 Z',
          color: '#f77fa8', thick: 3,
          paint: (g) => {
            dab(g, '#fff0f6', 'M -24 -37 L 20 -37 L 25 -25 L -24 -25 Z');
            for (let x = -20; x < 24; x += 6) line(g, '#f3a9c6', 1.4, `M ${x * 0.8} -36 L ${x} -27`);
            dab(g, '#3a2234', 'M 20 -62 L 24 -58 L 18 -52 L 16 -57 Z');
            eye(g, 14, -67, 3, true);
          },
        },
        places: row(9, 41),
        scale: 1.05,
      };
    case 10:
      return {
        gift: {
          d: 'M -23 0 C -29 -3 -24 -8 -17 -7 C -22 -17 -12 -23 -1 -22 C 0 -27 2 -28.5 4 -29 L 2 -39 L 7 -34 L 10 -41 L 13 -34 L 18 -39 L 15 -28 C 22 -24 24 -14 16 -10 L 20 -3 L 27 -1 L 17 1 L 10 -6 L -4 -5 L -7 0 Z',
          color: '#5cc04c', thick: 3,
          paint: (g) => {
            dab(g, '#ffcf3a', 'M 0 -43 L 20 -43 L 20 -29 L 2 -29.4 Z');
            dab(g, '#d8f29c', 'M -10 -7 C -2 -4 9 -5 15 -11 C 7 -8 -3 -10 -10 -7 Z');
            dab(g, '#c0392f', 'M -4 -21 C -10 -20 -16 -14 -16 -8 L -9 -9 C -8 -14 -6 -17 -2 -19 Z');
            eye(g, 8, -24.5, 3.2, true);
            line(g, '#2b5a20', 1.4, 'M 8 -16 Q 14 -14 19 -18');
          },
        },
        places: Array.from({ length: 10 }, (_, i) => {
          const a = Math.PI * (1 - (i + 0.35) / 9.7);
          return { x: Math.cos(a) * 158, y: -Math.max(0, Math.sin(a) * 212 - 26), z: 12, turn: Math.cos(a) * -0.85 };
        }),
      };
    case 11:
      return {
        gift: {
          d: 'M -12 0 C -16 -12 -12 -24 -6 -27 C -14 -30 -14 -38 -9 -41 C -15 -50 -2 -55 0 -45 L 3 -45 C 6 -54 18 -49 12 -40 C 14 -37 16 -34 16 -32 L 31 -25 L 28 -19 L 10 -27 C 14 -20 14 -8 11 0 Z',
          color: '#a9b0c6', thick: 3,
          paint: (g) => {
            dab(g, '#e0a64e', 'M 14 -34 L 34 -25 L 29 -17 L 11 -25 Z');
            for (const k of [0, 1, 2]) dab(g, '#5a3216', oval(18 + k * 4.2, -27.6 + k * 2, 1));
            dab(g, '#b8342c', 'M -16 -1 C -16 -12 -13 -22 -7 -26 L 9 -26 C 14 -18 14 -8 12 -1 Z');
            line(g, '#ffd24a', 1.8, 'M 1 -25 L 1 -2');
            dab(g, '#f4b9c4', `${oval(-7, -46, 3.2)} ${oval(8.5, -45.5, 3.2)}`);
            eye(g, 4.5, -36, 2.7, true);
          },
        },
        places: row(11, 34),
        scale: 1.08,
      };
    default:
      return {
        gift: {
          d: 'M -13 0 C -16 -10 -13 -18 -8 -22 C -12 -28 -10 -36 -5 -38 C -10 -52 -7 -59 -3 -58 C 0 -57 0 -46 0 -40 L 2 -40 C 3 -48 5 -59 9 -58 C 13 -56 11 -44 8 -37 C 13 -33 12 -26 8 -22 L 18 -19 L 17 1 L -3 1 L -3 0 Z',
          color: '#f1e4d0', thick: 3,
          paint: (g) => {
            dab(g, '#cf3a33', 'M -5 -18 L 20 -20 L 20 3 L -5 3 Z');
            line(g, '#ffd24a', 1.8, 'M -4 -13 L 1 -1 L 6 -13 L 11 -1 L 17 -13');
            dab(g, '#fff6e2', oval(7, -18, 11.5, 3));
            line(g, '#8a5a2c', 2, 'M -8 -24 L 6 -18.5 M 12 -26 L 8 -18.5');
            dab(g, '#f4b9c4', 'M -5 -42 C -7 -50 -5 -55 -3.4 -55 C -2 -52 -2 -46 -2 -41 Z M 5 -41 C 5 -50 8 -55 9 -54 C 10 -50 8 -44 7 -40 Z');
            eye(g, 3, -31, 2.8, true);
          },
        },
        places: row(12, 31.5),
        scale: 1.05,
      };
  }
}

/** A number as tall as you are, bulbs round its edge, and with it as many as it says of what came that day. */
export class PaintedNumber {
  readonly group = new Group();
  readonly figure: Cutout;
  readonly centre = new Vector3();
  private readonly one: Cutout;
  private readonly more: Cutout | null;
  private readonly gifts: InstancedMesh;
  private readonly places: Day['places'];
  private readonly k: number;
  /** For each: how awake it is, and how lately it was counted (1 now, 0 a while ago). */
  private readonly level: Float32Array;
  private readonly hop: Float32Array;
  private last = -9;
  private woke = -99;

  constructor(readonly n: number, position: Vector3, yaw: number) {
    const text = String(n);
    const face = FACE[(n * 5) % 6] as string;
    const pieces: Piece[] = [...text].map((d, i) => ({
      d: DIGIT[d] as string,
      color: face,
      at: [(i - (text.length - 1) / 2) * 104 - 50, 0],
      z: i * 2 - 16,
      thick: 14,
      bulbs: 13,
      bulb: BULB[(n * 5 + 2) % 6] as Color,
      paint: (g) => {
        for (let k = 0; k < 16; k++) dab(g, 'rgba(255,248,225,0.5)', oval(8 + ((k * 37) % 88), -10 - ((k * 53) % 136), 3.4));
      },
    }));
    this.figure = new Cutout(pieces, 1.25, n);
    const d = day(n);
    this.k = 1.25 / 100;
    this.places = d.places;
    this.more = d.more ? new Cutout(d.more, 1.25, n + 40) : null;
    // One of them, cut out and painted; and then as many as there are.
    this.one = new Cutout([d.gift], 1.25 * (d.scale ?? 1), n + 20);
    const mesh = this.one.parts[0]!.children[0] as Mesh;
    this.gifts = new InstancedMesh(mesh.geometry, mesh.material, d.places.length);
    this.level = new Float32Array(d.places.length);
    this.hop = new Float32Array(d.places.length);
    this.group.add(this.figure.group, this.gifts);
    if (this.more) this.group.add(this.more.group);
    this.group.position.copy(position);
    this.group.rotation.y = yaw;
    this.group.updateMatrixWorld(true);
    this.centre.copy(position).setY(1);
    this.one.wake(1);
    this.lay();
    this.gifts.computeBoundingSphere();
    this.update(0, 0);
  }

  get counting(): boolean {
    return this.woke > -50;
  }

  wake(clock: number) {
    this.woke = clock;
  }

  /** Where the one it's counting is (world). */
  place(i: number, out: Vector3): Vector3 {
    const p = this.places[i % this.places.length] as Day['places'][number];
    return this.group.localToWorld(out.set(p.x * this.k, -p.y * this.k + 0.5, (p.z ?? 0) * this.k + 0.15));
  }

  /** It counts one of them. */
  beat(clock: number, i: number) {
    this.last = clock;
    this.hop[i % this.hop.length] = 1;
    this.level[i % this.level.length] = 1;
  }

  private lay() {
    this.places.forEach((p, i) => {
      const up = Math.sin(Math.min(1, (this.hop[i] as number) * 1.15) * Math.PI);
      SPOT.position.set(p.x * this.k, -p.y * this.k + 0.2 * up, (p.z ?? 0) * this.k);
      SPOT.rotation.set(0, p.back ? Math.PI : 0, (p.turn ?? 0) + (p.back ? -0.12 : 0.12) * up);
      SPOT.updateMatrix();
      this.gifts.setMatrixAt(i, SPOT.matrix);
      this.gifts.setColorAt(i, SHADE.setScalar(0.4 + 0.6 * (this.level[i] as number) + 0.7 * (this.hop[i] as number) ** 2));
    });
    this.gifts.instanceMatrix.needsUpdate = true;
    if (this.gifts.instanceColor) this.gifts.instanceColor.needsUpdate = true;
  }

  update(dt: number, clock: number) {
    const up = this.woke > -50 ? Math.min(1, (clock - this.woke) * 3) : 0;
    const flash = Math.exp(-(clock - this.last) * 7);
    this.figure.wake(0.25 + 0.75 * up, flash * 0.9);
    this.more?.wake(0.35 + 0.65 * up, flash * 0.5);
    let moving = dt === 0;
    for (let i = 0; i < this.hop.length; i++) {
      if (!this.hop[i]) continue;
      this.hop[i] = Math.max(0, (this.hop[i] as number) - dt * 3.4);
      moving = true;
    }
    if (moving) this.lay();
  }

  dispose() {
    this.figure.dispose();
    this.one.dispose();
    this.more?.dispose();
    this.gifts.dispose();
  }
}
const SPOT = new Object3D();
const SHADE = new Color();
