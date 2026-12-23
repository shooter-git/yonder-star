import { Vector2, type Group } from 'three';
import { Cutout, eye, oval, type Piece } from './cutout.ts';
import { TINT } from './wrapped.ts';

const INK = '#24121f';
const dab = (g: CanvasRenderingContext2D, color: string, path: string) => {
  g.fillStyle = color;
  g.fill(new Path2D(path));
};
const line = (g: CanvasRenderingContext2D, color: string, width: number, path: string) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke(new Path2D(path));
};
/** A pair of lids that lift: the same patch painted twice, shut and open. */
const lids = (d: string, color: string, eyes: [number, number, number][], at: [number, number], z: number, look?: Vector2): Piece[] => [
  { d, color, at, z, thick: 0.8, paint: (g) => { for (const [x, y, r] of eyes) eye(g, x, y, r, false); } },
  { d, color, at, z, thick: 0.8, paint: (g) => { for (const [x, y, r] of eyes) eye(g, x, y, r, true, look); } },
];

/** One of the Sleepers: big storybook creatures in the grass, still until the Star touches them. */
export interface Sleeper {
  readonly figure: Cutout;
  readonly group: Group;
  /** Roughly how tall (m), and where the Star touches it (m, across and up). */
  readonly touch: Vector2;
  /** `awake` 0–1; `t` seconds since it woke; `clock` seconds. */
  pose(awake: number, t: number, clock: number): void;
}

/** Shows the open eyes or the shut ones. */
function look(f: Cutout, shut: number, awake: number, clock: number) {
  const open = awake > 0.5 && (clock * 0.29) % 1 > 0.035;
  (f.parts[shut] as Group).visible = !open;
  (f.parts[shut + 1] as Group).visible = open;
}

/** The lake serpent, a wreath about its neck, asleep half under the water. */
export function serpent(): Sleeper {
  const teal = '#1f9a94';
  const scales = (g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0, r = 0; y < y1; y += 9, r++)
      for (let x = x0 + (r % 2) * 7; x < x1; x += 14) line(g, 'rgba(8,60,80,0.38)', 1.6, `M ${x - 5} ${y} Q ${x} ${y + 6} ${x + 5} ${y}`);
  };
  const hump = (r: number): Omit<Piece, 'at'> => ({
    d: `M ${-r} 12 C ${-r * 0.95} ${-r * 1.45} ${r * 0.95} ${-r * 1.45} ${r} 12 L ${r * 0.42} 12 C ${r * 0.4} ${-r * 0.42} ${-r * 0.4} ${-r * 0.42} ${-r * 0.42} 12 Z`,
    color: teal,
    bulbs: 13,
    bulb: TINT.teal,
    z: -6,
    paint: (g) => {
      scales(g, -r, -r * 1.2, r, 12);
      line(g, '#f4c25a', r * 0.13, `M ${-r * 0.52} 12 C ${-r * 0.5} ${-r * 0.6} ${r * 0.5} ${-r * 0.6} ${r * 0.52} 12`);
      for (const k of [-0.55, 0, 0.55]) dab(g, '#ffd98a', oval(k * r, -r * (0.86 - Math.abs(k) * 0.42), r * 0.07));
    },
  });
  const f = new Cutout(
    [
      { d: 'M -22 14 C -18 -40 0 -86 40 -100 C 30 -84 44 -70 66 -64 C 40 -58 22 -30 20 14 Z', color: teal, at: [-268, 0], z: -8, bulbs: 13, bulb: TINT.teal, paint: (g) => { scales(g, -22, -90, 60, 14); dab(g, '#f08a5a', 'M 40 -100 C 30 -84 44 -70 66 -64 C 52 -60 40 -54 34 -46 C 22 -60 20 -84 40 -100 Z'); } },
      { ...hump(46), at: [-182, 0] },
      { ...hump(62), at: [-74, 0] },
      // Fins down the back of the neck.
      { d: 'M 6 0 L -34 -18 L 2 -34 L -36 -56 L 4 -70 L -30 -96 L 12 -104 L -16 -132 L 26 -136 L 30 0 Z', color: '#f0774e', at: [16, -92], z: -4, thick: 3 },
      {
        d: 'M -38 14 C -50 -60 -22 -112 -12 -152 C -2 -192 -24 -214 -16 -250 C -6 -290 40 -306 78 -290 C 110 -280 134 -264 130 -243 C 127 -226 98 -219 72 -222 C 48 -224 42 -204 48 -174 C 56 -128 62 -60 50 14 Z',
        color: teal,
        at: [58, 0],
        bulbs: 13,
        bulb: TINT.white,
        paint: (g) => {
          scales(g, -46, -290, 60, 14);
          dab(g, '#f6d58a', 'M 50 14 C 62 -60 56 -128 48 -174 C 45 -190 46 -204 52 -212 C 40 -214 28 -206 26 -180 C 26 -130 36 -60 18 14 Z');
          for (let y = -190; y < 10; y += 13) line(g, 'rgba(160,90,30,0.42)', 2, `M ${24 + (y + 190) * 0.02} ${y} Q 38 ${y + 6} 58 ${y}`);
          dab(g, '#f6d58a', 'M 130 -243 C 127 -226 98 -219 72 -222 C 62 -223 56 -219 52 -212 C 60 -238 96 -242 130 -243 Z');
          line(g, INK, 3.2, 'M 128 -246 C 104 -236 82 -238 66 -246');
          dab(g, INK, oval(112, -267, 3.2, 2.4));
          dab(g, 'rgba(255,120,110,0.5)', oval(66, -248, 9, 6));
          for (const [x, y, r] of [[-10, -120, 6], [4, -88, 8], [-14, -56, 7], [10, -30, 6], [2, -165, 5]] as const) dab(g, '#ffd98a', oval(x, y, r));
        },
      },
      // Two small horns and an ear.
      { d: 'M 0 0 C -4 -16 -16 -24 -14 -36 C -2 -32 10 -20 12 -2 Z', color: '#f4c25a', at: [72, -290], z: -3, thick: 3 },
      { d: 'M 0 0 C 2 -14 -4 -24 2 -34 C 12 -26 18 -14 14 2 Z', color: '#f4c25a', at: [92, -290], z: 2, thick: 3 },
      ...lids(oval(0, 0, 15, 14), teal, [[0, 0, 10]], [118, -264], 5.4, new Vector2(0.35, 0.2)),
      // The wreath.
      {
        d: `${oval(0, 0, 52, 46)} ${oval(0, 0, 28, 23)}`,
        color: '#1d7a3c',
        at: [58, -118],
        z: 6,
        thick: 6,
        bulbs: 15,
        bulb: TINT.red,
        paint: (g) => {
          for (let i = 0; i < 260; i++) {
            const a = i * 2.399;
            const r = 27 + ((i * 7) % 24);
            line(g, i % 3 ? 'rgba(90,200,100,0.55)' : 'rgba(5,50,25,0.6)', 1.8, `M ${Math.cos(a) * r} ${Math.sin(a) * r * 0.9} l ${Math.cos(a + 0.7) * 8} ${Math.sin(a + 0.7) * 8}`);
          }
          for (let i = 0; i < 12; i++) dab(g, '#e02a34', oval(Math.cos(i * 0.5236 + 0.2) * 39, Math.sin(i * 0.5236 + 0.2) * 34, 3.6));
        },
      },
      { d: 'M 0 0 C -14 -20 -38 -20 -36 -2 C -38 16 -14 16 0 4 C -6 20 -14 34 -22 44 L -6 40 L 2 14 L 12 40 L 26 42 C 18 30 8 18 4 4 C 18 16 40 14 38 -4 C 38 -20 14 -20 0 0 Z', color: '#d8232f', at: [58, -78], z: 13, thick: 4, paint: (g) => { line(g, 'rgba(90,0,20,0.5)', 2.4, 'M -4 0 L -28 -4 M 6 0 L 30 -6'); dab(g, '#ff6a6a', oval(1, 2, 6)); } },
    ],
    1.15,
    3,
  );
  return {
    figure: f,
    group: f.group,
    touch: new Vector2(1.3, 3.1),
    pose(awake, t, clock) {
      look(f, 7, awake, clock);
      const breath = Math.sin(clock * 1.1) * 0.012;
      // Its humps roll by, one after another, and its head comes up to look.
      for (const [i, p] of [[0, 2.1], [1, 1.2], [2, 0.3]] as const) (f.parts[i] as Group).position.y = (breath * 2 + Math.sin(t * 2.4 - p * 1.7) * 0.24 * awake * Math.exp(-t * 0.1)) - 0.1 * (1 - awake);
      const lift = awake * 0.05 * Math.sin(Math.min(t, 6) * 1.2);
      for (const i of [3, 4, 5, 6, 7, 8, 9, 10]) (f.parts[i] as Group).rotation.z = lift + breath * 0.6;
    },
  };
}

/** A fox in spectacles, reading to three owls on a log. They've all nodded off at the same page. */
export function readers(): Sleeper {
  const rust = '#d9631e';
  const owl = (color: string, belly: string): Omit<Piece, 'at'> => ({
    d: 'M -30 -66 L -22 -84 L -10 -72 C -4 -74 4 -74 10 -72 L 22 -84 L 30 -66 C 38 -44 36 -6 0 0 C -36 -6 -38 -44 -30 -66 Z',
    color,
    z: 3,
    bulbs: 14,
    paint: (g) => {
      dab(g, belly, 'M 0 -40 C 22 -40 24 -6 0 -4 C -24 -6 -22 -40 0 -40 Z');
      for (let y = -32; y < -8; y += 8) for (let x = -12 + (y % 16 ? 5 : 0); x < 14; x += 10) line(g, 'rgba(70,30,50,0.55)', 1.7, `M ${x - 3} ${y} l 3 4 l 3 -4`);
      line(g, 'rgba(20,10,50,0.4)', 2.4, 'M -31 -46 C -26 -24 -22 -14 -14 -6 M 31 -46 C 26 -24 22 -14 14 -6');
      dab(g, 'rgba(255,245,225,0.55)', `${oval(-12, -56, 13)} ${oval(12, -56, 13)}`);
    },
  });
  const beak: Omit<Piece, 'at'> = { d: 'M -5 -6 L 5 -6 L 0 6 Z', color: '#f3a62a', z: 9.6, thick: 2 };
  const f = new Cutout(
    [
      // Tail, body, head, ears of the fox.
      { d: 'M 0 0 C -60 10 -112 -18 -118 -78 C -122 -116 -104 -142 -86 -152 C -90 -122 -70 -96 -44 -82 C -20 -66 0 -40 0 0 Z', color: rust, at: [-96, -4], z: -5, bulbs: 14, paint: (g) => dab(g, '#fff1da', 'M -118 -78 C -122 -116 -104 -142 -86 -152 C -88 -132 -80 -114 -68 -100 L -82 -94 L -88 -80 L -104 -84 Z') },
      {
        d: 'M -52 0 C -68 -58 -52 -112 -24 -138 C 0 -152 30 -146 42 -120 C 58 -88 62 -40 58 0 Z',
        color: rust,
        at: [-88, 0],
        bulbs: 14,
        paint: (g) => {
          dab(g, '#fff1da', 'M 6 -128 C 34 -124 44 -90 40 -50 C 36 -24 14 -20 6 -44 C -4 -70 -8 -112 6 -128 Z');
          // A knitted waistcoat's worth of scarf.
          dab(g, '#2c5aa8', 'M -40 -124 C -14 -108 24 -108 46 -122 L 50 -102 C 26 -90 -18 -90 -46 -104 Z');
          for (let x = -40; x < 48; x += 14) line(g, '#ffe9b0', 3, `M ${x} -118 l 3 18`);
        },
      },
      {
        d: 'M -54 -18 C -62 -50 -60 -78 -50 -96 C -36 -86 -24 -72 -16 -60 C -6 -63 6 -63 16 -60 C 24 -72 36 -86 50 -96 C 60 -78 62 -50 54 -18 C 44 14 18 36 0 42 C -18 36 -44 14 -54 -18 Z',
        color: rust,
        at: [-86, -160],
        z: 6,
        bulbs: 14,
        paint: (g) => {
          dab(g, '#fff1da', 'M -54 -18 C -34 -14 -18 -2 -10 18 C -6 8 6 8 10 18 C 18 -2 34 -14 54 -18 C 44 14 18 36 0 42 C -18 36 -44 14 -54 -18 Z');
          dab(g, '#5a2230', 'M -48 -84 C -40 -76 -32 -66 -26 -58 C -34 -54 -42 -50 -48 -42 C -52 -58 -52 -72 -48 -84 Z M 48 -84 C 40 -76 32 -66 26 -58 C 34 -54 42 -50 48 -42 C 52 -58 52 -72 48 -84 Z');
          dab(g, INK, oval(0, 34, 8, 6));
          line(g, INK, 2, 'M 0 40 C -6 46 -12 44 -16 38 M 0 40 C 6 46 12 44 16 38');
        },
      },
      ...lids('M -46 -14 C -34 -28 34 -28 46 -14 C 40 8 14 10 0 0 C -14 10 -40 8 -46 -14 Z', rust, [[-22, -8, 9], [22, -8, 9]], [-86, -163], 11.6, new Vector2(0.35, 0.35)),
      // Spectacles.
      { d: `${oval(-23, 0, 18)} ${oval(-23, 0, 14.5)} ${oval(23, 0, 18)} ${oval(23, 0, 14.5)} M -6 -3 L 6 -3 L 6 0 L -6 0 Z`, color: '#f4c25a', at: [-86, -169], z: 14, thick: 1.6 },
      // The book: cover, pages, and the page that turns.
      { d: 'M -56 -18 L 0 -8 L 56 -18 L 56 30 L 0 40 L -56 30 Z', color: '#b51f36', at: [-52, -76], z: 13, thick: 3, paint: (g) => line(g, '#f4c25a', 2.4, 'M -50 -11 L -6 -3 L -6 33 L -50 25 Z M 50 -11 L 6 -3 L 6 33 L 50 25 Z') },
      { d: 'M -50 -26 C -34 -34 -14 -30 0 -20 L 0 26 C -14 18 -34 14 -50 22 Z', color: '#fff3d6', at: [-52, -74], z: 17, thick: 1.5, paint: (g) => { for (let y = -18; y < 14; y += 6) line(g, 'rgba(60,40,70,0.6)', 1.5, `M -43 ${y} C -32 ${y - 5} -18 ${y - 3} -7 ${y + 4}`); } },
      { d: 'M 50 -26 C 34 -34 14 -30 0 -20 L 0 26 C 14 18 34 14 50 22 Z', color: '#fff3d6', at: [-52, -74], z: 17, thick: 1.5, paint: (g) => { dab(g, '#2a3f8a', 'M 9 -16 C 20 -24 34 -26 43 -20 L 43 10 C 34 6 20 6 9 14 Z'); dab(g, '#ffd76a', 'M 27 -18 L 30 -10 L 38 -9 L 32 -4 L 34 4 L 27 0 L 20 4 L 22 -4 L 16 -9 L 24 -10 Z'); } },
      { d: 'M 48 -24 C 34 -32 14 -29 0 -20 L 0 25 C 14 17 34 13 48 20 Z', color: '#fff8e4', at: [-52, -74], z: 19.5, thick: 0.6 },
      // Paws.
      { d: oval(0, 0, 13, 10), color: '#4a1f1c', at: [-104, -64], z: 18, thick: 3 },
      { d: oval(0, 0, 13, 10), color: '#4a1f1c', at: [2, -64], z: 18, thick: 3 },
      // The log, and the three on it.
      { d: 'M 28 -44 C 90 -50 190 -48 236 -44 C 252 -40 252 -4 236 0 L 28 0 C 14 -6 14 -38 28 -44 Z', color: '#7a4c2c', z: -2, bulbs: 15, bulb: TINT.gold, paint: (g) => { for (const y of [-34, -22, -10]) line(g, 'rgba(40,18,10,0.6)', 2, `M 30 ${y} C 90 ${y + 5} 160 ${y - 5} 224 ${y + 2}`); dab(g, '#d9a566', oval(236, -22, 11, 20)); line(g, '#7a4c2c', 2, `${oval(236, -22, 7, 13)} ${oval(236, -22, 3, 6)}`); } },
      { ...owl('#4c63c4', '#c9d6ff'), at: [66, -44] },
      { ...owl('#8d4aa8', '#f1d2ff'), at: [132, -46] },
      { ...owl('#c98a2c', '#ffeabf'), at: [198, -44] },
      ...[66, 132, 198].flatMap((x, i) => lids(`${oval(-12, 0, 12)} ${oval(12, 0, 12)}`, '#f7ead2', [[-12, 0, 8.5], [12, 0, 8.5]], [x, -100 - (i === 1 ? 2 : 0)], 8.6, new Vector2(-0.4, 0.1))),
      ...[66, 132, 198].map((x, i) => ({ ...beak, at: [x, -90 - (i === 1 ? 2 : 0)] as [number, number] })),
    ],
    1.12,
    5,
  );
  const owls = [13, 14, 15];
  return {
    figure: f,
    group: f.group,
    touch: new Vector2(-0.6, 1.0),
    pose(awake, t, clock) {
      look(f, 3, awake, clock);
      // The page turns, and one after another the owls sit up to hear what happens next.
      const turn = awake > 0 ? Math.min(1, Math.max(0, (t - 0.8) / 1.8)) : 0;
      (f.parts[9] as Group).rotation.y = -Math.PI * 0.97 * (turn * turn * (3 - 2 * turn));
      const nod = 0.09 * (1 - awake) + Math.sin(clock * 0.9) * 0.012;
      for (const i of [2, 3, 4, 5]) (f.parts[i] as Group).rotation.z = i === 2 ? nod : 0;
      owls.forEach((o, k) => {
        const up = awake * Math.min(1, Math.max(0, (t - 1.4 - k * 0.5) * 2.5));
        const hop = Math.max(0, Math.sin(Math.min(1, Math.max(0, (t - 1.4 - k * 0.5) * 1.8)) * Math.PI)) * 0.1 * awake;
        const lean = (1 - up) * (k - 1) * -0.07 + Math.sin(clock * 1.1 + k) * 0.01;
        const own = f.parts[o] as Group;
        own.rotation.z = lean;
        own.position.y = (k === 1 ? 0.515 : 0.493) + hop;
        const open = up > 0.5 && ((clock + k * 0.7) * 0.31) % 1 > 0.04;
        for (const [n, on] of [[16 + k * 2, !open], [17 + k * 2, open]] as const) {
          const lid = f.parts[n] as Group;
          lid.visible = on;
          lid.position.y = (k === 1 ? 1.142 : 1.12) + hop;
        }
        (f.parts[22 + k] as Group).position.y = (k === 1 ? 1.03 : 1.008) + hop;
      });
    },
  };
}

/** A bear who fell asleep on a rocking duck. */
export function rocker(): Sleeper {
  const brown = '#8a5230';
  const f = new Cutout(
    [
      { d: 'M -138 -22 C -84 26 84 26 138 -22 L 130 -34 C 80 6 -80 6 -130 -34 Z', color: '#cf2733', at: [0, 0], z: 2, bulbs: 14, bulb: TINT.red, paint: (g) => line(g, '#ffe3a3', 3, 'M -122 -22 C -78 14 78 14 122 -22') },
      { d: 'M -64 -8 L -50 -56 L -38 -56 L -48 0 Z M 48 0 L 38 -56 L 50 -56 L 64 -8 Z', color: '#e8b23c', z: -1, thick: 4 },
      // The bear, behind the duck's neck.
      {
        d: 'M -52 0 C -66 -44 -46 -88 -4 -90 C 36 -88 54 -44 44 0 Z',
        color: brown,
        at: [-26, -106],
        z: 1,
        bulbs: 14,
        paint: (g) => { dab(g, '#c98f5e', oval(6, -34, 26, 30)); dab(g, '#2f8a57', 'M -42 -84 C -18 -70 14 -70 34 -82 L 40 -66 C 14 -54 -22 -54 -48 -68 Z'); for (let x = -40; x < 34; x += 12) line(g, '#fff1cf', 3, `M ${x} -78 l 2 14`); },
      },
      {
        d: 'M -40 -6 C -44 -34 -40 -44 -46 -58 C -40 -74 -20 -72 -18 -56 C -8 -60 8 -60 18 -56 C 20 -72 40 -74 46 -58 C 40 -44 44 -34 40 -6 C 36 22 16 34 0 34 C -16 34 -36 22 -40 -6 Z',
        color: brown,
        at: [-20, -214],
        z: 7,
        bulbs: 14,
        paint: (g) => { dab(g, '#c98f5e', oval(0, 12, 20, 16)); dab(g, '#e6a78a', `${oval(-33, -57, 6)} ${oval(33, -57, 6)}`); dab(g, INK, oval(0, 4, 8, 6)); line(g, INK, 2.4, 'M 0 10 L 0 16 C -4 22 -10 21 -12 17 M 0 16 C 4 22 10 21 12 17'); dab(g, 'rgba(255,110,90,0.35)', `${oval(-28, 6, 8, 6)} ${oval(28, 6, 8, 6)}`); },
      },
      ...lids('M -30 -18 C -20 -28 20 -28 30 -18 C 26 -4 12 -4 0 -8 C -12 -4 -26 -4 -30 -18 Z', brown, [[-16, -14, 7], [16, -14, 7]], [-20, -214], 12.6),
      // The duck.
      {
        d: 'M -118 -62 C -132 -96 -112 -118 -96 -128 C -92 -108 -70 -104 -34 -106 C 8 -104 34 -112 42 -142 C 48 -184 96 -190 110 -160 C 118 -140 112 -122 98 -112 C 122 -94 120 -52 90 -34 C 50 -8 -88 -10 -118 -62 Z',
        color: '#f6c431',
        z: 9,
        bulbs: 13,
        bulb: TINT.gold,
        paint: (g) => { dab(g, '#ffdf72', 'M -78 -78 C -40 -96 14 -90 34 -70 C 22 -40 -40 -34 -78 -78 Z'); line(g, '#c4861a', 3, 'M -78 -78 C -40 -96 14 -90 34 -70 C 22 -40 -40 -34 -78 -78 M -46 -72 C -30 -60 -12 -56 6 -60 M -56 -66 C -40 -50 -16 -44 4 -48'); dab(g, 'rgba(255,120,60,0.4)', oval(92, -138, 9, 7)); },
      },
      { d: 'M 0 -10 C 18 -14 34 -8 44 2 C 32 12 14 14 0 8 Z', color: '#ef7a24', at: [106, -150], z: 11, thick: 4, paint: (g) => line(g, '#8f3a10', 2.4, 'M 2 1 C 16 4 30 4 42 2') },
      ...lids(oval(0, 0, 10), '#f6c431', [[0, 0, 6.5]], [88, -156], 14.6),
      // Paws about the duck's neck.
      { d: 'M -46 -10 C -20 -20 10 -14 26 -4 C 34 6 24 18 10 14 C -10 8 -30 12 -46 14 Z', color: brown, at: [16, -126], z: 15, thick: 4, paint: (g) => line(g, 'rgba(40,18,10,0.7)', 2, 'M 18 0 l 8 3 M 14 7 l 9 3') },
      { d: 'M -16 -26 C 6 -30 22 -12 20 12 C 16 26 -10 26 -18 12 Z', color: brown, at: [-30, -70], z: 16, thick: 4, paint: (g) => dab(g, '#c98f5e', oval(4, 6, 9, 11)) },
    ],
    1.15,
    7,
  );
  return {
    figure: f,
    group: f.group,
    touch: new Vector2(1.1, 1.8),
    pose(awake, t, clock) {
      look(f, 4, awake, clock);
      look(f, 8, awake, clock + 1.3);
      const rock = awake * Math.exp(-Math.max(0, t - 5) * 0.25) * 0.13 * Math.sin(t * Math.PI) + Math.sin(clock * 0.8) * 0.004;
      f.group.rotation.z = rock;
      f.group.position.x = f.group.userData.x + 0;
      for (const i of [3, 4, 5]) (f.parts[i] as Group).rotation.z = -rock * 0.7 + 0.1 * (1 - awake);
    },
  };
}

/** An armadillo in a long scarf, curled about a lantern of its own. */
export function armadillo(): Sleeper {
  const shell = '#9a86b8';
  const f = new Cutout(
    [
      { d: 'M 0 0 C -30 -4 -62 -18 -84 -44 C -60 -34 -30 -34 4 -30 Z', color: '#c7a9b8', at: [-92, -12], z: -3, bulbs: 13, paint: (g) => { for (let x = -66; x < 0; x += 12) line(g, 'rgba(70,30,70,0.5)', 2, `M ${x} -34 l 4 22`); } },
      ...([[-52, 0], [34, 0]] as [number, number][]).map((at): Piece => ({ d: 'M -14 -30 L 14 -30 L 16 0 L -18 0 Z', color: '#c7a9b8', at, z: 2, paint: (g) => line(g, 'rgba(70,30,70,0.6)', 2, 'M -8 -6 l 0 6 M 0 -6 l 0 6 M 8 -6 l 0 6') })),
      {
        d: 'M -104 -12 C -112 -84 -58 -128 6 -124 C 62 -120 92 -78 92 -26 C 92 -14 80 -12 60 -14 C 10 -18 -50 -18 -104 -12 Z',
        color: shell,
        at: [0, -6],
        z: 3,
        bulbs: 13,
        bulb: TINT.violet,
        paint: (g) => {
          for (let i = 0; i < 9; i++) line(g, i % 2 ? 'rgba(60,30,90,0.6)' : 'rgba(255,240,255,0.45)', 3.4, `M ${-66 + i * 15} ${-13} C ${-78 + i * 17} -60 ${-56 + i * 13} -100 ${-34 + i * 9} -124`);
          for (let i = 0; i < 26; i++) dab(g, 'rgba(255,214,140,0.75)', oval(i < 13 ? -96 + (i % 5) * 8 : 72 + (i % 3) * 7, -26 - ((i * 17) % 70), 2.4));
        },
      },
      {
        d: 'M -22 -26 C -26 -40 -30 -62 -18 -74 C -6 -66 -2 -52 0 -44 C 6 -62 18 -70 26 -62 C 28 -48 22 -38 16 -30 C 44 -18 72 0 84 14 C 74 26 34 26 4 22 C -20 18 -30 -4 -22 -26 Z',
        color: '#d9b9c4',
        at: [94, -40],
        z: 8,
        bulbs: 13,
        paint: (g) => { dab(g, '#f2a5a8', 'M -18 -64 C -10 -58 -8 -48 -8 -40 L -16 -38 C -20 -48 -22 -58 -18 -64 Z M 22 -56 C 14 -52 8 -44 6 -38 L 14 -34 C 20 -42 24 -50 22 -56 Z'); dab(g, INK, oval(80, 13, 6, 5)); line(g, INK, 2.2, 'M 72 20 C 60 22 48 20 42 14'); dab(g, 'rgba(255,110,120,0.4)', oval(32, 8, 8, 6)); },
      },
      ...lids(oval(0, 0, 11, 10), '#d9b9c4', [[0, 0, 7]], [116, -46], 13.6),
      // Its scarf, and the end that blows.
      { d: 'M -14 -40 C 4 -46 14 -40 18 -30 C 14 -6 16 14 20 30 C 6 38 -12 34 -20 26 C -10 4 -12 -20 -14 -40 Z', color: '#d8232f', at: [70, -46], z: 14, thick: 4, paint: (g) => { for (let y = -30; y < 30; y += 13) line(g, '#ffe9b0', 4.4, `M -18 ${y + 4} L 20 ${y - 2}`); } },
      { d: 'M 0 -12 C -34 -24 -58 -6 -96 -20 L -104 6 C -64 18 -36 2 -2 14 Z', color: '#d8232f', at: [62, -62], z: 18, thick: 2.4, paint: (g) => { for (let x = -90; x < -4; x += 15) line(g, '#ffe9b0', 4.4, `M ${x} -26 l -4 40`); } },
    ],
    1.35,
    11,
  );
  return {
    figure: f,
    group: f.group,
    touch: new Vector2(1.6, 0.9),
    pose(awake, t, clock) {
      look(f, 5, awake, clock);
      const stamp = awake * Math.exp(-t * 0.16);
      (f.parts[1] as Group).rotation.z = Math.sin(t * Math.PI * 2) * 0.35 * stamp;
      (f.parts[2] as Group).rotation.z = -Math.sin(t * Math.PI * 2) * 0.35 * stamp;
      f.group.position.y = Math.abs(Math.sin(t * Math.PI * 2)) * 0.05 * stamp;
      (f.parts[0] as Group).rotation.z = Math.sin(clock * 1.4) * 0.03 + Math.sin(t * 9) * 0.12 * stamp;
      for (const i of [4, 5, 6]) (f.parts[i] as Group).rotation.z = 0.05 * Math.sin(clock * 0.9) - 0.1 * (1 - awake);
      (f.parts[8] as Group).rotation.z = 0.06 * Math.sin(clock * 2.1) + 0.16 * Math.sin(clock * 3.3) * (0.3 + 0.7 * awake);
      (f.parts[8] as Group).scale.y = 1 + 0.08 * Math.sin(clock * 4.7);
    },
  };
}
