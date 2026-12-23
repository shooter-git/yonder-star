/**
 * The three books on the train, as they are when the Star reads them: pictures that move. Each is
 * thirty-two seconds long, sixteen bars of its own song, drawn afresh a dozen times a second with a line
 * that wobbles a little, the way a hand-drawn one does. A picture is worked out from the time alone, so it
 * can be looked at from any moment.
 */

/** A picture is this big (its own units), whatever it's shown on. */
export const WIDE = 1000;
export const HIGH = 580;
/** How long a story is (s). */
export const LONG = 32;

type Pt = [number, number];
type G = CanvasRenderingContext2D;
const INK = '#2a1c38';
const TAU = Math.PI * 2;

export interface Story {
  title: string;
  /** The song it's read to. */
  music: string;
  /** The word the Star knows by the end of it. */
  word: string;
  /** Its cover: the cloth, what's stamped on it, and the picture there (centred, 100 across). */
  cloth: string;
  stamp: string;
  cover: (g: G) => void;
  /** What the Star says it says. */
  reads: { at: number; text: string }[];
  /** When its pages turn (s), when the Star gets into the picture, and when some of its light gets out again. */
  turns: number[];
  enter: number;
  spills: number[];
  /** What it's about, to somebody who hasn't read it. */
  about: string;
  draw: (p: Pen, t: number) => void;
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => { const c = clamp(x); return c * c * (3 - 2 * c); };
/** How far through a stretch of time, eased. */
const go = (t: number, from: number, long: number) => ease((t - from) / long);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** A hop: 0 at both ends, 1 in the middle. */
const hop = (t: number, from: number, long: number) => { const k = (t - from) / long; return k <= 0 || k >= 1 ? 0 : 4 * k * (1 - k); };
/** Something struck, ringing away. */
const ring = (t: number, at: number, speed = 9, fade = 2.4) => (t < at ? 0 : Math.sin((t - at) * speed) * Math.exp(-(t - at) * fade));

/** A crayon, a brush and a pair of scissors. */
export class Pen {
  /** Which wobble of the line this is. */
  boil = 0;
  /** How long ago somebody touched the page (s): the Star, in there, feels it. */
  poked = 9;
  /** Where the Star is now, in the canvas's own pixels. */
  readonly starAt = { x: 0, y: 0 };
  private n = 0;

  constructor(readonly g: G) {}

  begin(t: number, still: boolean) {
    this.boil = still ? 0 : Math.floor(t * 7) % 997;
    this.n = 0;
  }

  private j(a: number) {
    const x = Math.sin(this.n++ * 127.1 + this.boil * 311.7) * 43758.5453;
    return (x - Math.floor(x) - 0.5) * 2 * a;
  }

  /** Draws in a place of its own. */
  at(x: number, y: number, o: { turn?: number; sx?: number; sy?: number; alpha?: number }, draw: () => void) {
    const { g } = this;
    g.save();
    g.translate(x, y);
    if (o.turn) g.rotate(o.turn);
    if (o.sx !== undefined || o.sy !== undefined) g.scale(o.sx ?? 1, o.sy ?? 1);
    if (o.alpha !== undefined) g.globalAlpha *= o.alpha;
    draw();
    g.restore();
  }

  /** A shape cut out and inked round. `soft`: its corners rounded off. */
  shape(points: Pt[], fill: string | CanvasGradient | null, o: { line?: number; ink?: string; soft?: boolean; open?: boolean; wobble?: number } = {}) {
    const { g } = this;
    const w = o.wobble ?? 1.5;
    const p = points.map(([x, y]) => [x + this.j(w), y + this.j(w)] as Pt);
    g.beginPath();
    if (o.soft ?? true) {
      const n = p.length;
      if (o.open) {
        g.moveTo(...(p[0] as Pt));
        if (n === 2) g.lineTo(...(p[1] as Pt));
        for (let i = 1; i < n - 1; i++) {
          const a = p[i] as Pt;
          const b = p[i + 1] as Pt;
          g.quadraticCurveTo(a[0], a[1], i === n - 2 ? b[0] : (a[0] + b[0]) / 2, i === n - 2 ? b[1] : (a[1] + b[1]) / 2);
        }
      } else {
        const last = p[n - 1] as Pt;
        const first = p[0] as Pt;
        g.moveTo((last[0] + first[0]) / 2, (last[1] + first[1]) / 2);
        for (let i = 0; i < n; i++) {
          const a = p[i] as Pt;
          const b = p[(i + 1) % n] as Pt;
          g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        }
        g.closePath();
      }
    } else {
      for (const [x, y] of p) g.lineTo(x, y);
      if (!o.open) g.closePath();
    }
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (o.line !== 0) {
      g.strokeStyle = o.ink ?? INK;
      g.lineWidth = o.line ?? 5;
      g.stroke();
    }
  }

  oval(x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient | null, o: { line?: number; ink?: string; turn?: number } = {}) {
    const { g } = this;
    const w = Math.min(1.4, rx * 0.06);
    g.beginPath();
    g.ellipse(x + this.j(w), y + this.j(w), Math.max(0.1, rx + this.j(w)), Math.max(0.1, ry + this.j(w)), (o.turn ?? 0) + this.j(0.01), 0, TAU);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (o.line !== 0) {
      g.strokeStyle = o.ink ?? INK;
      g.lineWidth = o.line ?? 5;
      g.stroke();
    }
  }

  line(points: Pt[], ink = INK, width = 5) {
    this.shape(points, null, { open: true, line: width, ink });
  }

  /** Light, round about something. */
  glow(x: number, y: number, r: number, color: string, much = 1) {
    if (much <= 0.01 || r <= 0) return;
    const { g } = this;
    const c = g.createRadialGradient(x, y, 0, x, y, r);
    c.addColorStop(0, `rgba(${color},${0.75 * much})`);
    c.addColorStop(0.35, `rgba(${color},${0.32 * much})`);
    c.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = c;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /** The whole picture, painted down from one colour to another with a wide brush. */
  sky(top: string, foot: string, streak: string) {
    const { g } = this;
    const c = g.createLinearGradient(0, 0, 0, HIGH);
    c.addColorStop(0, top);
    c.addColorStop(1, foot);
    g.fillStyle = c;
    g.fillRect(-20, -20, WIDE + 40, HIGH + 40);
    g.strokeStyle = streak;
    for (let i = 0; i < 26; i++) {
      const y = ((i * 83) % HIGH) + 8;
      const x = (i * 331) % WIDE;
      g.lineWidth = 10 + ((i * 7) % 18);
      g.beginPath();
      g.moveTo(x - 160, y);
      g.quadraticCurveTo(x, y - 12, x + 190, y + 6);
      g.stroke();
    }
  }
}

const wink = (t: number, k = 0) => (((t * 0.37 + k) % 1) < 0.035 ? 0.08 : 1);

/** Eyes, side by side: how open (0–1, each), where they're looking (−1–1), how big. */
function eyes(p: Pen, x: number, y: number, apart: number, r: number, open: [number, number], look: Pt = [0, 0], white = true) {
  for (const [i, e] of [-1, 1].entries()) {
    const o = open[i] as number;
    const cx = x + e * apart;
    if (o < 0.2) {
      p.line([[cx - r * 0.9, y - r * 0.1], [cx, y + r * 0.55], [cx + r * 0.9, y - r * 0.1]], INK, Math.max(2.6, r * 0.32));
      continue;
    }
    if (white) p.oval(cx, y, r, r * o, '#fffaf0', { line: Math.max(2, r * 0.22) });
    const s = white ? 0.55 : 0.92;
    p.oval(cx + look[0] * r * 0.38, y + look[1] * r * 0.38 * o, r * s, r * s * (white ? Math.min(1, o * 1.3) : 1.25 * o), '#1d1428', { line: 0 });
    p.oval(cx + look[0] * r * 0.38 - r * 0.18, y + look[1] * r * 0.38 - r * 0.24 * o, r * 0.2, r * 0.2 * o, '#ffffff', { line: 0 });
  }
}

type Mood = 'smile' | 'oh' | 'grin' | 'flat' | 'sleep';
function mouth(p: Pen, x: number, y: number, r: number, mood: Mood) {
  if (mood === 'oh') p.oval(x, y + r * 0.2, r * 0.42, r * 0.55, '#7a1f3a', { line: 3 });
  else if (mood === 'grin') p.shape([[x - r, y - r * 0.25], [x, y - r * 0.05], [x + r, y - r * 0.25], [x + r * 0.55, y + r * 0.8], [x, y + r], [x - r * 0.55, y + r * 0.8]], '#7a1f3a', { line: 3.4 });
  else if (mood === 'flat') p.line([[x - r * 0.7, y + r * 0.25], [x, y + r * 0.1], [x + r * 0.7, y + r * 0.3]], INK, 3.6);
  else if (mood === 'sleep') p.line([[x - r * 0.4, y], [x, y + r * 0.35], [x + r * 0.4, y]], INK, 3.2);
  else p.line([[x - r, y - r * 0.2], [x, y + r * 0.9], [x + r, y - r * 0.2]], INK, 3.8);
}

interface StarPose {
  turn?: number;
  /** Squashed (below 0) or stretched (above). */
  give?: number;
  look?: Pt;
  open?: number;
  mood?: Mood;
  alpha?: number;
}
/** The Star, once it's in the picture: it has a face there. */
function star(p: Pen, t: number, x: number, y: number, r: number, o: StarPose = {}) {
  // (touched: a somersault, and a jump)
  const up = p.poked < 0.8 ? hop(p.poked, 0, 0.8) : 0;
  const give = (o.give ?? 0) + 0.16 * up;
  const m = p.g.getTransform();
  p.starAt.x = m.a * x + m.c * y + m.e;
  p.starAt.y = m.b * x + m.d * y + m.f;
  y -= 34 * up;
  if (up > 0) for (let i = 0; i < 9; i++) p.oval(x + Math.cos(i * 0.7) * r * (1 + p.poked * 1.9), y + Math.sin(i * 0.7) * r * (1 + p.poked * 1.9), 6 * up, 6 * up, 'rgba(255,240,180,0.9)', { line: 0 });
  p.glow(x, y, r * 3.1, '255,206,96', 0.85 * (o.alpha ?? 1));
  p.at(x, y, { turn: (o.turn ?? 0) + 0.06 * Math.sin(t * 5) + (up > 0 ? TAU * ease(p.poked / 0.8) : 0), sx: 1 - give * 0.5, sy: 1 + give, ...(o.alpha !== undefined ? { alpha: o.alpha } : {}) }, () => {
    const pts = Array.from({ length: 10 }, (_, k) => [Math.sin((k * Math.PI) / 5) * (k % 2 ? r * 0.56 : r * 1.02), -Math.cos((k * Math.PI) / 5) * (k % 2 ? r * 0.56 : r * 1.02)] as Pt);
    const { g } = p;
    g.lineJoin = 'round';
    p.shape(pts, '#ffcf4e', { soft: false, line: r * 0.42, ink: '#c9781a', wobble: 1 });
    p.shape(pts, '#ffcf4e', { soft: false, line: r * 0.24, ink: '#ffcf4e', wobble: 0.6 });
    p.oval(-r * 0.3, -r * 0.36, r * 0.2, r * 0.1, 'rgba(255,250,220,0.75)', { line: 0, turn: -0.6 });
    for (const e of [-1, 1]) p.oval(e * r * 0.46, r * 0.17, r * 0.13, r * 0.085, 'rgba(255,110,80,0.55)', { line: 0 });
    const open = (o.open ?? 1) * wink(t, 0.3);
    eyes(p, 0, -r * 0.02, r * 0.25, r * 0.125, [open, open], o.look ?? [0, 0], false);
    mouth(p, 0, r * 0.22, r * 0.17, up > 0 ? 'grin' : (o.mood ?? 'smile'));
  });
}
/** Bits of light left behind it. */
function sparks(p: Pen, t: number, path: (t: number) => Pt, much = 1) {
  for (let i = 1; i < 11; i++) {
    const [x, y] = path(t - i * 0.055);
    const r = (9 - i * 0.7) * much;
    if (r > 0.6) p.oval(x + Math.sin(i * 9 + t * 7) * 5, y + Math.cos(i * 7) * 5 + i * 1.6, r * 0.55, r * 0.55, `rgba(255,${222 - i * 6},140,${0.85 - i * 0.075})`, { line: 0 });
  }
}
function twinkles(p: Pen, t: number, n: number, low: number, seed = 0) {
  for (let i = 0; i < n; i++) {
    const x = (i * 197 + seed * 61) % WIDE;
    const y = 18 + ((i * 89 + seed * 37) % (low - 18));
    const r = 1.6 + ((i * 5) % 4) * 0.8;
    p.oval(x, y, r, r, `rgba(255,244,205,${0.45 + 0.45 * Math.sin(t * 2.2 + i * 1.9)})`, { line: 0 });
  }
}

// ————— A Bat Named Tuesday

interface BatPose {
  turn?: number;
  /** Its wings: 0 wrapped round it, 1 out; and how far up they are (−1–1). */
  wings?: number;
  flap?: number;
  open?: [number, number];
  look?: Pt;
  mood?: Mood;
  size?: number;
}
function bat(p: Pen, t: number, x: number, y: number, o: BatPose = {}) {
  const s = o.size ?? 1;
  const w = o.wings ?? 0;
  p.at(x, y, { turn: o.turn ?? 0, sx: s, sy: s }, () => {
    const breath = 1 + 0.025 * Math.sin(t * 2.4);
    const arm = (e: number) => {
      const f = (o.flap ?? 0) * 74;
      p.shape([[e * 26, -26], [e * 88, -66 - f * 0.55], [e * 168, -52 - f], [e * 186, -34 - f], [e * 160, 8 - f * 0.7], [e * 138, -6 - f * 0.55], [e * 112, 34 - f * 0.35], [e * 90, 12 - f * 0.2], [e * 62, 50], [e * 34, 34]], '#5b48a8', { line: 5 });
      p.line([[e * 34, -18], [e * 90, -44 - f * 0.5], [e * 164, -44 - f]], '#3d2f7a', 5);
      p.line([[e * 90, -44 - f * 0.5], [e * 104, -4 - f * 0.4], [e * 110, 26 - f * 0.35]], '#3d2f7a', 4);
    };
    if (w > 0.5) for (const e of [-1, 1]) arm(e);
    // (feet: they're what it's hanging by)
    for (const e of [-1, 1]) p.line([[e * 14, 58], [e * 15, 78], [e * 9, 84]], '#2f2360', 7);
    for (const e of [-1, 1]) {
      p.shape([[e * 10, -66], [e * 20, -84], [e * 42, -122], [e * 60, -112], [e * 52, -70], [e * 38, -46]], '#4b3a92');
      p.shape([[e * 24, -72], [e * 38, -104], [e * 48, -96], [e * 42, -66]], '#f29ab4', { line: 0 });
    }
    p.oval(0, 0, 52 * breath, 66, '#4b3a92');
    p.oval(0, 20, 33, 38, '#8a78d0', { line: 0 });
    p.oval(0, -40, 46, 38, '#4b3a92', { line: 0 });
    eyes(p, 0, -34, 20, 16, o.open ?? [1, 1], o.look ?? [0, 0]);
    p.oval(0, -14, 5, 3.6, '#2a1c38', { line: 0 });
    mouth(p, 0, -5, 10, o.mood ?? 'smile');
    if ((o.mood ?? 'smile') !== 'sleep') for (const e of [-1, 1]) p.shape([[e * 9, -5], [e * 4, -4], [e * 6.5, 5]], '#ffffff', { line: 0, soft: false });
    if (w <= 0.5) {
      // Wrapped up in itself.
      for (const e of [-1, 1]) p.shape([[e * 40, -30], [e * 66, -10], [e * 62, 34], [e * 26, 66], [-e * 6, 60], [-e * 2, 30], [e * 20, 0]], e < 0 ? '#5b48a8' : '#6754b8', { line: 5 });
    }
  });
}
function branch(p: Pen, y: number, sway = 0) {
  p.shape([[-40, y - 26], [180, y - 14 + sway], [430, y - 24 + sway], [700, y - 10 + sway], [1040, y - 30], [1040, y + 8], [720, y + 16 + sway], [440, y + 6 + sway], [170, y + 16 + sway], [-40, y + 12]], '#7a4a30', { line: 6 });
  p.line([[60, y - 4], [240, y + 2 + sway], [330, y - 6 + sway]], '#5a3220', 4);
  p.line([[560, y + sway], [700, y + 4 + sway], [900, y - 10]], '#5a3220', 4);
  for (const [x, u, turn] of [[120, -1, -0.5], [250, 1, 0.5], [880, -1, 0.4], [790, 1, -0.4], [965, 1, 0.6]] as const)
    p.at(x, y + u * 12 + sway, { turn: turn + (u > 0 ? Math.PI : 0) }, () => {
      p.shape([[0, 0], [-22, -20], [-14, -54], [0, -72], [16, -52], [22, -18]], '#3f8f5a', { line: 4 });
      p.line([[0, -4], [0, -54]], '#2a6a40', 3);
    });
}
function moon(p: Pen, x: number, y: number, r: number) {
  p.glow(x, y, r * 2.1, '255,240,190', 0.55);
  p.oval(x, y, r, r, '#fbe9b4', { line: 5, ink: '#caa75a' });
  for (const [a, b, c] of [[-0.35, -0.3, 0.17], [0.3, 0.1, 0.23], [-0.15, 0.42, 0.13], [0.42, -0.45, 0.1]] as const) p.oval(x + a * r, y + b * r, c * r, c * r * 0.86, 'rgba(214,178,104,0.55)', { line: 0 });
}
function cloud(p: Pen, x: number, y: number, s: number, color: string) {
  p.at(x, y, { sx: s, sy: s }, () => p.shape([[-120, 26], [-130, -6], [-86, -26], [-62, -58], [-8, -66], [26, -44], [70, -50], [112, -22], [128, 12], [96, 30], [0, 34]], color, { line: 0 }));
}

const HANG = 128;
const tuesday: Story = {
  title: 'A Bat Named Tuesday',
  music: 'book-bat',
  word: 'bat',
  cloth: '#1e3677',
  stamp: '#f0c566',
  turns: [8, 16, 24],
  enter: 1.7,
  spills: [20],
  about: 'the bat',
  cover: (g) => {
    const half: Pt[] = [[0, -12], [7, -30], [13, -13], [22, -10], [46, -32], [98, -24], [84, -3], [64, 10], [52, 1], [38, 17], [25, 9], [10, 27], [0, 36]];
    g.beginPath();
    for (const [x, y] of [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y] as Pt)]) g.lineTo(x / 2, y / 2);
    g.closePath();
    g.fill();
  },
  reads: [
    { at: 0.5, text: '“Once there was a bat, and its name was Tuesday.”' },
    { at: 8.4, text: '“It slept the wrong way up. The star had a go.”' },
    { at: 16.3, text: '“Then they went over the moon. It isn’t far.”' },
    { at: 24.4, text: '“And then they hung about until bedtime.”' },
    { at: 28.6, text: '“The end. It depends which way you hold it.”' },
  ],
  draw(p, t) {
    if (t < 16) {
      p.sky('#16235c', '#3a3f8f', 'rgba(120,130,220,0.07)');
      twinkles(p, t, 26, 480);
      moon(p, 836, 236, 66);
      cloud(p, 170 + t * 5, 470, 1.2, 'rgba(110,116,200,0.5)');
      cloud(p, 760 + t * 3, 520, 1.6, 'rgba(90,96,184,0.5)');
      const sway = 5 * ring(t, 4, 11, 2) + 5 * ring(t, 10, 12, 2.4) + 8 * ring(t, 14.1, 10, 2);
      branch(p, 64, sway);
      const swing = 0.28 * ring(t, 4, 5.4, 0.9) + 0.2 * ring(t, 4.35, 5.4, 0.9);
      const left = Math.max(0, t - 14);
      if (t < 8) {
        const s = Math.max(0, t - 1.8);
        const bx = 392;
        p.at(bx, HANG - 50, { turn: swing }, () =>
          bat(p, t, 0, 86, {
            turn: Math.PI, open: [t > 5.4 ? wink(t) : t > 4.9 ? 0.5 : 0, t > 4.9 ? wink(t) : 0], look: [t > 5.4 ? -0.8 : 0, 0.2], mood: t < 4 ? 'sleep' : t < 5.6 ? 'flat' : 'smile',
          }));
        // Z, and z.
        if (t < 4) for (let i = 0; i < 3; i++) {
          const k = (t * 0.45 + i / 3) % 1;
          p.at(bx + 90 + k * 70, 240 - k * 120, { turn: 0.2 * Math.sin(k * 9), sx: 0.5 + k * 0.7, sy: 0.5 + k * 0.7, alpha: Math.sin(k * Math.PI) }, () => p.shape([[-13, -14], [13, -14], [-13, 14], [13, 14]], null, { open: true, soft: false, line: 6, ink: '#e9ecff' }));
        }
        // In it comes, in three bounces; and pokes; and wishes it hadn't; and doesn't.
        const path = (u: number): Pt => {
          const q = Math.max(0, u - 1.8);
          const x = mix(1070, 640, ease(q / 1.9)) - 118 * (hop(u, 3.86, 0.34) + hop(u, 4.24, 0.34)) + 60 * go(u, 5, 0.25) - 60 * go(u, 6.2, 0.6);
          return [x, 322 - 90 * Math.abs(Math.sin(Math.min(q, 1.9) * 4.96)) - 40 * hop(u, 5, 0.4) - 26 * Math.abs(Math.sin(Math.max(0, u - 6.4) * 6.28)) * (u > 6.4 ? 1 : 0)];
        };
        if (s > 0) {
          sparks(p, t, path);
          const [x, y] = path(t);
          star(p, t, x, y, 58, { look: [-0.9, t > 5 ? -0.3 : -0.1], mood: t > 5 && t < 6.2 ? 'oh' : t > 6.2 ? 'grin' : 'smile', turn: -0.25 * (hop(t, 3.86, 0.34) + hop(t, 4.24, 0.34)), give: 0.12 * Math.sin(t * 9) * (t < 3.7 ? 1 : 0.3) });
        }
        return;
      }
      // Both of them, the wrong way up: for as long as it can.
      const drop = t >= 10 && t < 12;
      const fall = clamp((t - 10) / 0.9);
      const back = clamp((t - 11.5) / 0.5);
      const by = left > 0.1 ? 164 + 380 * ease(clamp(left / 0.8)) - 250 * go(t, 14.9, 1.1) : 164;
      const bx = 392 + (left > 0 ? 210 * go(t, 14.7, 1.3) : 0);
      bat(p, t, bx, by, left > 0.12
        ? { turn: Math.PI * (1 - go(t, 14.15, 0.55)), wings: t > 14.5 ? 1 : 0, flap: Math.sin(t * 15), open: [1, 1], look: [0.3, 0], mood: 'grin', size: 1 + 0.12 * go(t, 14.8, 1) }
        : { turn: Math.PI, open: [wink(t), wink(t)], look: [-0.9, drop ? -0.9 : 0], mood: t > 10.1 && t < 13 ? 'grin' : 'smile' });
      const sx = 640 + 6 * Math.sin(t * 3);
      const wob = 0.22 * Math.sin((t - 8) * 5.2) * (t < 10 ? 0.4 + (t - 8) * 0.5 : 0.6);
      if (!drop) star(p, t, sx, 126 + (t > 14.2 ? 26 * hop(t, 14.2, 0.5) : 0), 56, { turn: Math.PI + wob, look: [0.5, t > 14 ? 0.9 : 0.1], mood: t > 13.9 ? 'oh' : t > 9.4 && t < 10 ? 'flat' : 'smile' });
      else {
        const y = back > 0 ? mix(720, 126, ease(back)) : 126 + 600 * fall * fall;
        const path = (u: number): Pt => [640, 126 + 600 * clamp((u - 10) / 0.9) ** 2];
        if (back <= 0) sparks(p, t, path);
        star(p, t, 640, y, 56, { turn: back > 0 ? Math.PI * ease(back) : Math.PI + fall * 5, mood: 'oh', give: 0.2 * fall });
      }
      return;
    }
    if (t < 24) {
      // Over the moon.
      const u = t - 16;
      p.sky('#101a4e', '#4a3f98', 'rgba(140,130,230,0.07)');
      twinkles(p, t, 34, 420, 3);
      const mx = 1240 - u * 168;
      moon(p, mx, 420, 178);
      for (let i = 0; i < 5; i++) cloud(p, ((i * 330 + 2000 - u * 210) % 1500) - 200, 96 + ((i * 97) % 200), 0.7 + (i % 3) * 0.2, 'rgba(126,126,214,0.42)');
      // Hills a long way down, and a town on them.
      const hill = (x: number) => 548 - 18 * Math.sin((x + u * 120) * 0.008) - 9 * Math.sin((x + u * 120) * 0.019);
      p.shape([[-30, 620], ...Array.from({ length: 13 }, (_, i) => [-30 + i * 90, hill(-30 + i * 90)] as Pt), [1060, 620]], '#1c2558', { line: 0 });
      for (let i = 0; i < 9; i++) {
        const x = ((i * 171 + 2400 - u * 120) % 1200) - 80;
        p.shape([[x, hill(x) + 8], [x, hill(x) - 20], [x + 16, hill(x) - 38], [x + 32, hill(x) - 20], [x + 32, hill(x) + 8]], '#2a336f', { line: 0, soft: false });
        p.shape([[x + 11, hill(x) - 6], [x + 11, hill(x) - 17], [x + 21, hill(x) - 17], [x + 21, hill(x) - 6]], '#ffd277', { line: 0, soft: false });
      }
      const lift = 116 * Math.exp(-(((u - 3.9) / 1.5) ** 2));
      const bx = mix(180, 470, go(t, 16, 1.4)) + 24 * Math.sin(t * 1.6);
      const by = 262 - lift * 0.72 + 20 * Math.sin(t * 3.1);
      const path = (v: number): Pt => {
        const a = (v - 16) * 2.6;
        const wide = 1 - 0.35 * Math.exp(-(((v - 20) / 1.2) ** 2));
        return [bx + 40 + Math.cos(a) * 270 * wide, by + 6 + Math.sin(a) * 148 * wide];
      };
      const [sx, sy] = path(t);
      const front = Math.sin((t - 16) * 2.6) > 0;
      const s = () => { sparks(p, t, path, 1.4); star(p, t, sx, sy, 50, { turn: (t - 16) * 2.6 * 0.5, look: [bx > sx ? 0.8 : -0.8, by > sy ? 0.5 : -0.5], mood: 'grin' }); };
      if (!front) s();
      bat(p, t, bx, by, { wings: 1, flap: Math.sin(t * 12.57), turn: 0.1 * Math.sin(t * 2) - 0.12, look: [clamp((sx - bx) / 200) * 2 - (sx < bx ? 1 : 0), (sy - by) / 160], mood: 'grin', size: 1.12 });
      if (front) s();
      return;
    }
    // Home; and the picture turns over.
    const over = Math.PI * go(t, 28, 1.3);
    p.sky('#141f55', '#363a88', 'rgba(120,130,220,0.07)');
    p.at(WIDE / 2, HIGH / 2, { turn: over }, () => {
      const g = p.g;
      g.translate(-WIDE / 2, -HIGH / 2);
      twinkles(p, t, 28, 560, 5);
      moon(p, 150, 420, 58);
      const sway = 6 * ring(t, 25, 11, 2) + 5 * ring(t, 25.6, 11, 2);
      branch(p, 64, sway);
      const land = go(t, 24, 1);
      const land2 = go(t, 24.6, 1);
      const doze = go(t, 30, 1.2);
      bat(p, t, 402, mix(420, 164, land), { turn: Math.PI * land + 0.03 * Math.sin(t * 2), wings: land < 0.92 ? 1 : 0, flap: Math.sin(t * 14), open: [1 - doze, 1 - doze], look: [t < 28 ? -0.8 : -0.5, 0], mood: doze > 0.6 ? 'sleep' : 'smile' });
      star(p, t, 630, mix(460, 126, land2), 56, { turn: Math.PI * land2 + 0.06 * Math.sin(t * 2.4), look: [0.8, 0], open: 1 - doze, mood: doze > 0.6 ? 'sleep' : t > 28 && t < 29.4 ? 'oh' : 'smile' });
    });
  },
};

// ————— Soup, Mostly

const POT = { x: 520, y: 392 };
/** When each thing goes in, off the end of its shelf. */
const THINGS = [8, 9, 10, 11];
function thing(p: Pen, i: number, x: number, y: number, turn: number, s = 1) {
  p.at(x, y, { turn, sx: s, sy: s }, () => {
    if (i === 0) {
      for (const [a, b] of [[-14, -66], [0, -74], [14, -64]] as const) p.shape([[-5, -34], [a - 7, b + 12], [a, b], [a + 7, b + 14], [5, -34]], '#4fa24a', { line: 3.4 });
      p.shape([[-20, -34], [0, -42], [20, -34], [16, 0], [4, 42], [-4, 42], [-16, 0]], '#f0832c');
      p.line([[-14, -14], [2, -11]], '#c25e14', 3);
      p.line([[14, 6], [0, 9]], '#c25e14', 3);
    } else if (i === 1) {
      p.shape([[-24, -44], [16, -44], [18, 2], [50, 12], [56, 34], [-26, 36], [-28, 10]], '#8a4a2c');
      p.shape([[-28, 32], [56, 30], [56, 42], [-28, 42]], '#3a2418', { line: 3, soft: false });
      for (const k of [-24, -8, 8]) p.line([[2, k], [20, k + 5]], '#f3d9a4', 3.4);
    } else if (i === 2) {
      p.line([[0, -50], [0, 44], [10, 56], [20, 46]], '#6a3f2a', 6);
      p.shape([[-58, 0], [-46, -36], [0, -58], [46, -36], [58, 0], [38, -8], [20, 0], [0, -8], [-20, 0], [-38, -8]], '#d8405a');
      p.line([[-20, -2], [-12, -38], [0, -56]], '#8f1f38', 3);
      p.line([[20, -2], [12, -38], [0, -56]], '#8f1f38', 3);
    } else {
      p.shape([[-62, -30], [-50, -40], [48, -40], [62, -24], [64, 18], [-62, 18]], '#e8b92e');
      for (const k of [-44, -16, 12]) p.shape([[k, -30], [k + 20, -30], [k + 20, -10], [k, -10]], '#bfe4f5', { line: 3, soft: false });
      p.shape([[42, -28], [54, -26], [58, -8], [42, -8]], '#bfe4f5', { line: 3, soft: false });
      for (const k of [-34, 34]) { p.oval(k, 20, 14, 14, '#2a2432'); p.oval(k, 20, 5, 5, '#d8d4dc', { line: 0 }); }
    }
  });
}
function bear(p: Pen, t: number, x: number, y: number, o: { arm: Pt; look?: Pt; mood?: Mood; shake?: number; open?: number }) {
  p.at(x, y, {}, () => {
    for (const e of [-1, 1]) p.oval(e * 46, 170, 34, 22, '#7a4a2a');
    p.oval(0, 74, 98, 108, '#93592f');
    p.shape([[-60, 10], [60, 10], [78, 84], [66, 160], [-66, 160], [-78, 84]], '#f4ead6', { line: 4 });
    for (const k of [-40, -14, 12, 38]) p.line([[k, 18], [k * 1.3, 90], [k * 1.2, 156]], '#d8576a', 7);
    p.at(0, -58, { turn: 0.16 * (o.shake ?? 0) }, () => {
      for (const e of [-1, 1]) { p.oval(e * 58, -48, 25, 25, '#93592f'); p.oval(e * 58, -46, 13, 13, '#d99a72', { line: 0 }); }
      p.oval(0, 0, 80, 68, '#93592f');
      p.oval(0, 24, 40, 30, '#dcb088', { line: 0 });
      const turn = (o.shake ?? 0) * 12;
      eyes(p, turn, -12, 28, 12, [(o.open ?? 1) * wink(t, 0.6), (o.open ?? 1) * wink(t, 0.6)], o.look ?? [0.6, 0.4]);
      p.oval(turn, 12, 13, 9, '#2a1c28', { line: 0 });
      mouth(p, turn, 30, 13, o.mood ?? 'smile');
      p.shape([[-44, -56], [-52, -98], [-34, -122], [-8, -112], [16, -126], [42, -112], [54, -88], [44, -56]], '#fffaf0', { line: 5 });
      p.shape([[-46, -64], [46, -64], [44, -48], [-44, -48]], '#f1e6d2', { line: 4, soft: false });
    });
  });
  // Its arm, and the spoon in it.
  p.line([[x + 66, y + 34], [(x + 66 + o.arm[0]) / 2, Math.max(y + 34, o.arm[1]) + 26], o.arm], INK, 38);
  p.line([[x + 66, y + 34], [(x + 66 + o.arm[0]) / 2, Math.max(y + 34, o.arm[1]) + 26], o.arm], '#93592f', 29);
  p.oval(o.arm[0], o.arm[1], 22, 21, '#7a4a2a');
}
function spoon(p: Pen, x: number, y: number, turn: number, full: string | null) {
  p.at(x, y, { turn }, () => {
    p.line([[0, -8], [0, 92]], INK, 14);
    p.line([[0, -8], [0, 92]], '#c08a50', 8);
    p.oval(0, 106, 27, 19, '#c08a50');
    if (full) p.oval(0, 102, 19, 9, full, { line: 0 });
  });
}
function kitchen(p: Pen, t: number, gold: number) {
  p.sky(gold > 0 ? '#e88a4a' : '#d9744c', '#b9503f', 'rgba(255,220,160,0.08)');
  for (let i = 0; i < 13; i++) p.line([[i * 84 - 8, -10], [i * 84 - 4, 440]], 'rgba(255,214,160,0.2)', 16);
  // A window with the night in it.
  p.shape([[60, 70], [230, 66], [232, 236], [62, 238]], '#1d2a66', { soft: false, line: 13, ink: '#f4e2be' });
  for (const [x, y] of [[96, 110], [180, 96], [204, 160], [116, 196]] as const) p.oval(x, y, 3.4, 3.4, '#fff1c0', { line: 0 });
  p.line([[146, 70], [147, 236]], '#f4e2be', 8);
  p.shape([[-20, 510], [1020, 504], [1020, 620], [-20, 620]], '#7a3f34', { line: 6, soft: false });
  for (let i = 0; i < 9; i++) p.line([[i * 130 - 40 + (i % 2) * 20, 512], [i * 130 - 90, 600]], 'rgba(60,20,24,0.4)', 4);
  // The shelf.
  p.shape([[716, 214], [1010, 210], [1010, 232], [716, 236]], '#8f5a34', { soft: false });
  p.line([[770, 236], [772, 268], [800, 238]], '#5a3220', 6);
  p.line([[950, 234], [952, 266], [980, 236]], '#5a3220', 6);
}
/** The pot on its stove: how squashed it is, and what colour the soup. */
function pot(p: Pen, t: number, give: number, soup: string, gold: number, inside?: () => void) {
  const { x, y } = POT;
  p.shape([[x - 150, y + 108], [x + 150, y + 106], [x + 158, y + 210], [x - 158, y + 210]], '#4a4458', { soft: false });
  for (let i = 0; i < 7; i++) p.shape([[x - 92 + i * 30, y + 110], [x - 100 + i * 30, y + 92 - 8 * Math.sin(t * 13 + i * 2)], [x - 90 + i * 30, y + 74 - 10 * Math.sin(t * 11 + i)], [x - 78 + i * 30, y + 94]], i % 2 ? '#ffb02e' : '#f2662a', { line: 0 });
  p.at(x, y + 88, { sx: 1 + give * 0.6, sy: 1 - give }, () => {
    if (gold > 0) p.glow(0, -110, 330, '255,214,110', gold);
    p.oval(0, -108, 138, 32, '#39324a', { line: 6 });
    p.oval(0, -104, 124, 25, soup, { line: 0 });
    for (let i = 0; i < 6; i++) {
      const k = (t * 1.5 + i * 0.37) % 1;
      p.oval(-92 + ((i * 67) % 186), -106 + ((i * 5) % 9) - k * 4, 13 * Math.sin(k * Math.PI), 9 * Math.sin(k * Math.PI), gold > 0.3 ? '#fff0b0' : '#f2b26a', { line: 2.4, ink: 'rgba(90,30,20,0.5)' });
    }
    inside?.();
    p.shape([[-138, -106], [-124, -84], [0, -74], [124, -84], [138, -106], [144, -30], [104, 0], [-104, 0], [-144, -30]], '#5a7fa8', { line: 6 });
    p.line([[-112, -62], [-118, -30], [-92, -12]], 'rgba(255,255,255,0.4)', 8);
    for (const e of [-1, 1]) p.line([[e * 138, -74], [e * 168, -70], [e * 164, -44], [e * 142, -42]], '#39324a', 10);
  });
}
function steam(p: Pen, t: number, much: number, color: string) {
  for (let i = 0; i < 4; i++) {
    const k = (t * 0.28 + i / 4) % 1;
    const x = POT.x - 70 + i * 46;
    p.at(x, 340 - k * 200, { alpha: Math.sin(k * Math.PI) * much }, () => p.line([[0, 40], [18 * Math.sin(k * 6 + i), 14], [-16 * Math.sin(k * 6 + i), -14], [6, -40]], color, 9));
  }
}
function splash(p: Pen, t: number, at: number, big: number, color: string) {
  const u = t - at;
  if (u < 0 || u > 0.9) return;
  for (let i = 0; i < 11; i++) {
    const a = -Math.PI * (0.12 + 0.076 * i);
    const v = big * (190 + ((i * 53) % 90));
    const r = (9 + ((i * 7) % 8)) * big * (1 - u * 0.9);
    const y = 372 + Math.sin(a) * v * 1.6 * (u + 0.06) + 620 * u * u * big;
    if (r > 2.5 && y < 378) p.oval(POT.x + Math.cos(a) * (v * u + 70 * big), y, r, r * 1.2, color, { line: Math.min(3, r * 0.4) });
  }
}
/** Off the shelf and into the pot, landing at `at`. */
const toss = (t: number, at: number, from: number): { x: number; y: number; turn: number } | null => {
  const k = (t - (at - 0.62)) / 0.62;
  if (k >= 1) return null;
  if (k <= 0) return { x: from, y: 168, turn: 0 };
  return { x: mix(from, POT.x + 20, k), y: mix(168, 366, k * k) - 120 * k * (1 - k) * 2, turn: -k * 5 };
};
const taste = (t: number, at: number): Pt => {
  const up = go(t, at, 0.5) - go(t, at + 0.9, 0.5);
  const a = t * Math.PI;
  return [mix(POT.x - 30 + Math.cos(a) * 44, 352, up), mix(268 + Math.sin(a) * 9, 238, up)];
};
const soup: Story = {
  title: 'Soup, Mostly',
  music: 'book-soup',
  word: 'soup',
  cloth: '#a63a26',
  stamp: '#ffe2a0',
  turns: [16, 24],
  enter: 7,
  spills: [20],
  about: 'the soup',
  cover: (g) => {
    g.beginPath();
    g.moveTo(-44, -4);
    g.bezierCurveTo(-42, 40, 42, 40, 44, -4);
    g.closePath();
    g.fill();
    g.lineWidth = 5;
    for (const x of [-20, 0, 20]) {
      g.beginPath();
      g.moveTo(x, -14);
      g.bezierCurveTo(x - 11, -26, x + 11, -34, x, -48);
      g.stroke();
    }
  },
  reads: [
    { at: 0.5, text: '“A bear made some soup. It needed something.”' },
    { at: 7.6, text: '“It needed a carrot, a boot, an umbrella, and a bus.”' },
    { at: 14, text: '“It still needed something.”' },
    { at: 17.4, text: '“And then a star fell in. By accident.”' },
    { at: 24.4, text: '“It was the best soup there has ever been.”' },
    { at: 28.6, text: '“It was mostly star. The end.”' },
  ],
  draw(p, t) {
    const gold = t < 20 ? 0 : 0.85 + 0.15 * Math.sin(t * 4);
    kitchen(p, t, gold);
    const no = (at: number) => Math.sin(clamp((t - at) / 1.1) * Math.PI * 4) * (t > at && t < at + 1.1 ? 1 : 0);
    if (t < 16) {
      const sip = t < 8 ? 5.7 : 13.6;
      const arm = taste(t, sip);
      const sipping = t > sip + 0.25 && t < sip + 1.1;
      const shake = no(sip + 1.2);
      bear(p, t, 240, 300, { arm, shake, look: sipping ? [0.7, 0.7] : t > 7.6 && t < 12 ? [1, -0.4] : [0.7, 0.6], mood: shake ? 'flat' : sipping ? 'oh' : t > sip + 1 ? 'flat' : 'smile' });
      let give = 0.02 * Math.sin(t * Math.PI * 2);
      for (const a of THINGS) give += 0.16 * ring(t, a, 14, 5);
      steam(p, t, 0.55, 'rgba(255,240,214,0.8)');
      spoon(p, arm[0] + (sipping ? 10 : 0), arm[1] + (sipping ? 10 : 0), sipping ? 1.25 : 0.24 * Math.cos(t * Math.PI), sipping ? '#d98a3e' : null);
      pot(p, t, give, '#d9823a', 0);
      // Four things on a shelf; and somebody to push them off it.
      const from = [738, 800, 868, 946];
      THINGS.forEach((a, i) => {
        const q = toss(t, a, from[i] as number);
        if (q) thing(p, i, q.x, q.y + (t < 7 ? 0 : 0), q.turn, 0.82);
        splash(p, t, a, 0.62, '#e59a4c');
      });
      if (t > 7) {
        const next = THINGS.findIndex((a) => t < a - 0.42);
        const place = (i: number) => (i < 0 ? 900 : Math.min(968, (from[i] as number) + 66));
        const i = next < 0 ? -1 : next;
        const shove = THINGS.reduce((n, a) => n + hop(t, a - 0.86, 0.44), 0);
        const x = t < 7.4 ? mix(1090, place(0), go(t, 7, 0.4)) : i < 0 ? mix(place(3), 850, go(t, 11, 0.8)) : i === 0 ? place(0) : mix(place(i - 1), place(i), go(t, (THINGS[i - 1] as number) - 0.42, 0.3));
        const y = 164 - (t > 11.4 ? 20 * Math.abs(Math.sin(t * 6.28)) * (t < 13.5 ? 1 : 0) : 26 * hop(t, 7, 0.4));
        star(p, t, x - 34 * shove, y, 44, { look: [-0.9, t > 12 ? 0.7 : 0.1], turn: -0.3 * shove, mood: shove > 0.3 ? 'oh' : t > 15 ? 'flat' : 'grin' });
      }
      return;
    }
    if (t < 24) {
      // It leans over to see. It leans a bit further.
      const wide = t > 20 ? 1 : 0;
      const arm = taste(t, 99);
      bear(p, t, 240, 300, { arm: t > 18 && t < 21 ? [430, 214] : arm, look: t < 18 ? [1, -0.3] : t < 20 ? [1, -0.6] : [0.9, 0.3], mood: t < 18 ? 'smile' : t < 22.5 ? 'oh' : 'grin' });
      steam(p, t, wide ? 0.95 : 0.55, wide ? 'rgba(255,238,150,0.95)' : 'rgba(255,240,214,0.8)');
      if (t < 18 || t > 21) spoon(p, arm[0], arm[1], 0.24 * Math.cos(t * Math.PI), null);
      const give = 0.02 * Math.sin(t * Math.PI * 2) + 0.34 * ring(t, 20, 12, 3.4);
      pot(p, t, give, wide ? '#ffd45e' : '#d9823a', gold);
      splash(p, t, 20, 1.15, '#ffd45e');
      splash(p, t, 20.12, 0.8, '#fff0b0');
      if (t < 20) {
        const fall = clamp((t - 18.1) / 1.9);
        const path = (u: number): Pt => {
          const k = clamp((u - 18.1) / 1.9);
          return [mix(748, POT.x + 10, ease(k)) + 60 * Math.sin(k * 9) * (1 - k), mix(158, 372, k ** 1.5) - 150 * k * (1 - k) * 1.6];
        };
        const [x, y] = t < 18.1 ? [mix(850, 742, go(t, 16, 1)) as number, 164] : path(t);
        if (fall > 0) sparks(p, t, path, 1.3);
        star(p, t, x, y, 44, { turn: t < 18.1 ? -0.5 * go(t, 17, 1) + 0.12 * Math.sin(t * 16) * go(t, 17.3, 0.6) : -0.5 - fall * 9, mood: t > 17.3 ? 'oh' : 'smile', look: [-0.5, 0.9] });
      } else {
        // Up they go.
        for (let i = 0; i < 12; i++) {
          const k = ((t - 20.2) * 0.32 + i * 0.13) % 1;
          if (t - 20.2 < i * 0.13) continue;
          const x = POT.x - 130 + ((i * 97) % 270) + 24 * Math.sin(k * 7 + i);
          p.oval(x, 350 - k * 360, 14 + ((i * 5) % 14), 14 + ((i * 5) % 14), `rgba(255,${200 + (i % 3) * 20},${90 + (i % 4) * 30},0.55)`, { line: 3, ink: 'rgba(255,248,210,0.9)' });
        }
        const pop = go(t, 21.4, 0.6);
        if (pop > 0) p.at(POT.x + 20, 366 - 46 * pop - 6 * Math.sin(t * 6), {}, () => star(p, t, 0, 0, 44, { mood: t < 22.4 ? 'oh' : 'grin', look: [-0.8, -0.2] }));
        if (pop > 0) pot2(p);
      }
      return;
    }
    // Everybody floats a little.
    const u = t - 24;
    const lift = 46 * go(t, 25.2, 2) + 10 * Math.sin(t * 2.6) * go(t, 25.2, 1);
    THINGS.forEach((_, i) => {
      const a = u * 0.5 + i * 1.7;
      const k = go(t, 24.6 + i * 0.5, 1.4);
      const x = mix(POT.x, [430, 640, 846, 706][i] as number, k) + 14 * Math.sin(a * 2);
      const y = mix(360, [84, 130, 128, 330][i] as number, k) + 12 * Math.cos(a * 2.4);
      if (k <= 0.02) return;
      p.oval(x, y, 72 * k, 72 * k, 'rgba(255,232,150,0.3)', { line: 4, ink: 'rgba(255,250,220,0.85)' });
      thing(p, i, x, y, 0.4 * Math.sin(a), 0.78 * k);
      p.line([[x - 44 * k, y - 34 * k], [x - 28 * k, y - 50 * k]], 'rgba(255,255,255,0.8)', 5);
    });
    const arm = taste(t, 23.9);
    const joy = t > 25.2;
    p.oval(240, 500, 90 - lift * 0.5, 12, 'rgba(50,16,20,0.35)', { line: 0 });
    bear(p, t, 240, 300 - lift, { arm: joy ? [376, 190 - lift + 20 * Math.sin(t * 6.28)] : [arm[0], arm[1]], look: [0.8, 0.2], mood: joy ? 'grin' : 'oh', shake: joy ? 0.35 * Math.sin(t * 6.28) : 0, open: joy && t % 4 > 2.6 ? 0.1 : 1 });
    if (!joy) spoon(p, arm[0] + 10, arm[1] + 10, 1.25, '#ffd45e');
    steam(p, t, 0.9, 'rgba(255,238,150,0.95)');
    pot(p, t, 0.03 * Math.sin(t * 6.28), '#ffd45e', gold);
    star(p, t, POT.x + 20, 316 - 8 * Math.abs(Math.sin(t * 6.28)), 48, { mood: t > 29.5 ? 'smile' : 'grin', look: [-0.7, -0.2], turn: 0.12 * Math.sin(t * 6.28) });
    // (it's kept the spoon, for a hat)
    p.at(POT.x + 22, 262 - 8 * Math.abs(Math.sin(t * 6.28)), { turn: 0.2 + 0.12 * Math.sin(t * 6.28), sx: 0.8, sy: -0.8 }, () => { p.line([[0, 0], [0, 66]], INK, 13); p.line([[0, 0], [0, 66]], '#c08a50', 7); p.oval(0, -4, 25, 16, '#c08a50'); });
    pot2(p);
  },
};
/** The near side of the pot, over whoever's in it. */
function pot2(p: Pen) {
  const { x, y } = POT;
  p.at(x, y + 88, {}, () => {
    p.shape([[-138, -106], [-124, -84], [0, -74], [124, -84], [138, -106], [144, -30], [104, 0], [-104, 0], [-144, -30]], '#5a7fa8', { line: 6 });
    p.line([[-112, -62], [-118, -30], [-92, -12]], 'rgba(255,255,255,0.4)', 8);
  });
}

// ————— The Moon Went Home

interface MoonPose {
  /** How open its eyes are; how wide it's yawning; whether its legs are out; and which one's forward (−1–1). */
  open?: number;
  yawn?: number;
  legs?: number;
  step?: number;
  look?: Pt;
  mood?: Mood;
  turn?: number;
  light?: number;
}
function sleepyMoon(p: Pen, t: number, x: number, y: number, r: number, o: MoonPose = {}) {
  p.glow(x, y, r * 2.5, '255,240,196', 0.6 * (o.light ?? 1));
  const legs = o.legs ?? 0;
  if (legs > 0) for (const e of [-1, 1]) {
    const s = (o.step ?? 0) * e;
    const fx = x + e * r * 0.3 + s * r * 0.24;
    const fy = y + r * (0.98 + 0.36 * legs) - Math.max(0, s) * r * 0.18;
    p.line([[x + e * r * 0.28, y + r * 0.86], [(x + e * r * 0.28 + fx) / 2, y + r * 1.12 * (0.7 + 0.3 * legs)], [fx, fy]], INK, 13);
    p.line([[x + e * r * 0.28, y + r * 0.86], [(x + e * r * 0.28 + fx) / 2, y + r * 1.12 * (0.7 + 0.3 * legs)], [fx, fy]], '#fbe9b4', 7);
    p.oval(fx + 7, fy, 20, 11, '#c5566a');
  }
  p.at(x, y, { turn: o.turn ?? 0 }, () => {
    p.oval(0, 0, r, r, '#fdeeba', { line: 5, ink: '#b8954e' });
    p.g.save();
    p.g.beginPath();
    p.g.arc(0, 0, r - 2, 0, TAU);
    p.g.clip();
    p.oval(-r * 0.5, r * 0.12, r * 1.16, r * 1.24, 'rgba(255,250,226,0.5)', { line: 0 });
    p.g.restore();
    for (const [a, b, c] of [[-0.56, -0.44, 0.13], [0.6, 0.38, 0.15], [-0.46, 0.6, 0.1], [0.42, -0.62, 0.09]] as const) p.oval(a * r, b * r, c * r, c * r * 0.85, 'rgba(214,178,104,0.5)', { line: 0 });
    for (const e of [-1, 1]) p.oval(e * r * 0.52, r * 0.2, r * 0.15, r * 0.1, 'rgba(244,132,112,0.5)', { line: 0 });
    const open = (o.open ?? 1) * wink(t, 0.1);
    eyes(p, 0, -r * 0.06, r * 0.32, r * 0.17, [open, open], o.look ?? [0, 0]);
    // Heavy lids.
    if (open > 0.2) for (const e of [-1, 1]) p.line([[e * r * 0.32 - r * 0.2, -r * 0.06 - r * 0.17 * open], [e * r * 0.32, -r * 0.1 - r * 0.17 * open], [e * r * 0.32 + r * 0.2, -r * 0.06 - r * 0.17 * open]], '#b8954e', 6);
    const y1 = o.yawn ?? 0;
    if (y1 > 0.05) p.oval(0, r * 0.36, r * 0.13 + r * 0.1 * y1, r * 0.05 + r * 0.22 * y1, '#8a2f46', { line: 4 });
    else mouth(p, 0, r * 0.3, r * 0.15, o.mood ?? 'smile');
    // A nightcap, for later.
    p.shape([[-r * 0.72, -r * 0.66], [-r * 0.2, -r * 1.3], [r * 0.36, -r * 1.42], [r * 1.02, -r * 1.02], [r * 0.7, -r * 1.1], [r * 0.56, -r * 0.78], [0, -r * 0.84]], '#5668c4', { line: 5 });
    p.shape([[-r * 0.8, -r * 0.6], [-r * 0.1, -r * 0.98], [r * 0.64, -r * 0.82], [r * 0.68, -r * 0.66], [0, -r * 0.8], [-r * 0.72, -r * 0.42]], '#f6f0e2', { line: 4 });
    p.oval(r * 1.04, -r * 0.96, r * 0.14, r * 0.14, '#f6f0e2', { line: 4 });
  });
}
function house(p: Pen, x: number, y: number, s: number, lit: number, color: string, roof: string) {
  p.at(x, y, { sx: s, sy: s }, () => {
    p.shape([[-40, 4], [-40, -52], [40, -52], [40, 4]], color, { soft: false, line: 4 });
    p.shape([[-52, -48], [0, -98], [52, -48]], roof, { soft: false, line: 4 });
    p.shape([[22, -80], [22, -108], [36, -108], [36, -66]], roof, { soft: false, line: 4 });
    if (lit > 0.03) p.glow(-14, -28, 66, '255,206,110', 0.5 * lit);
    p.shape([[-28, -14], [-28, -40], [-2, -40], [-2, -14]], lit > 0.5 ? '#ffd277' : '#26305e', { soft: false, line: 3.4 });
    p.line([[-15, -40], [-15, -14]], INK, 2.6);
    p.shape([[10, 4], [10, -30], [28, -30], [28, 4]], '#6a3c34', { soft: false, line: 3.4 });
  });
}
const HOUSES: [string, string][] = [['#6f7fc0', '#3c3f82'], ['#8a6fb0', '#4c3470'], ['#5f93a8', '#2f5270'], ['#a87a94', '#5a3558']];
/** Quilts: what the hills are made of, if you look; and what's on the bed. */
const PATCH = ['#d8576a', '#f0b040', '#4f9f7c', '#5a86d0', '#a56fc0', '#ef8a4c'];

const moonHome: Story = {
  title: 'The Moon Went Home',
  music: 'book-moon',
  word: 'moon',
  cloth: '#1d5560',
  stamp: '#f3ecd0',
  turns: [8, 16],
  enter: 4.6,
  spills: [28.8],
  about: 'the moon',
  cover: (g) => {
    g.beginPath();
    g.arc(0, 0, 42, 0.5, TAU - 0.9);
    g.bezierCurveTo(-4, -24, -2, 18, 36.9, 20.1);
    g.closePath();
    g.fill();
  },
  reads: [
    { at: 0.6, text: '“The moon had been up much too late.”' },
    { at: 5, text: '“So the star took it by the hand.”' },
    { at: 8.5, text: '“They went down the hills, very quietly.”' },
    { at: 12.6, text: '“Nobody woke up.”' },
    { at: 16.5, text: '“Somebody pulled the quilt up.”' },
    { at: 24.4, text: '“The lights went out, one at a time.”' },
    { at: 28.4, text: '“The star got in too. There was room.”' },
  ],
  draw(p, t) {
    if (t < 8) {
      p.sky('#0f2f4c', '#2c6a7c', 'rgba(130,210,220,0.06)');
      twinkles(p, t, 34, 400, 9);
      p.shape([[-30, 620], [-30, 470], [160, 430], [380, 486], [600, 440], [820, 492], [1030, 446], [1030, 620]], '#184656', { line: 0 });
      p.shape([[-30, 620], [-30, 520], [220, 496], [460, 540], [720, 500], [1030, 532], [1030, 620]], '#123746', { line: 0 });
      for (const [i, x] of [120, 236, 566, 690, 884].entries()) house(p, x, 512 + (i % 2) * 14, 0.72, 1, ...(HOUSES[i % 4] as [string, string]));
      const y1 = Math.sin(clamp((t - 1.6) / 1.9) * Math.PI);
      const droop = 0.62 - 0.35 * y1 + 0.12 * Math.sin(t * 1.4) + 0.3 * go(t, 5, 0.5);
      const down = go(t, 6.9, 1.1);
      const mx = 330 + 6 * Math.sin(t * 0.9);
      const my = 208 + 8 * Math.sin(t * 1.1) + 24 * down;
      const path = (u: number): Pt => [mix(1080, 566, ease((u - 4.7) / 1.4)), mix(90, 214, ease((u - 4.7) / 1.4)) + 14 * Math.sin(u * 4)];
      const [sx, sy] = path(t);
      if (t > 6.1) p.line([[mx + 84, my + 34], [(mx + sx) / 2, Math.max(my, sy) + 50], [sx - 44, sy + 22]], '#b8954e', 7);
      sleepyMoon(p, t, mx, my, 104, { open: droop, yawn: y1, look: t > 5 ? [0.9, 0.1] : [0, 0.4], legs: go(t, 6.6, 0.5), mood: t > 6 ? 'smile' : 'flat' });
      if (t > 4.7) { sparks(p, t, path); star(p, t, sx, sy, 46, { look: [-0.9, 0], mood: t > 6 ? 'smile' : 'oh' }); }
      return;
    }
    if (t < 16) {
      // One hill a bar.
      const u = t - 8;
      const n = Math.min(3, Math.floor(u / 2));
      const inBar = u / 2 - n;
      const slide = n + ease((inBar - 0.55) / 0.45);
      p.sky('#0f2b48', '#2a6076', 'rgba(130,210,220,0.06)');
      twinkles(p, t, 30, 300, 4);
      const roll = (k: number, dx: number, base: number, color: string, amp: number) =>
        p.shape([[-40, 640], ...Array.from({ length: 14 }, (_, i) => { const x = -40 + i * 84; return [x, base - amp * Math.cos(((x + dx) / 420) * TAU + k)] as Pt; }), [1080, 640]], color, { line: 0 });
      roll(1.4, slide * 150, 402, '#1c4d60', 34);
      for (let i = 0; i < 8; i++) { const x = ((i * 187.5 + 1500 - slide * 150) % 1500) - 160; house(p, x, 414 + 10 * Math.sin(i * 2), 0.5, 1, ...(HOUSES[(i + 1) % 4] as [string, string])); }
      const dx = slide * 420;
      roll(0, dx, 512, '#14404f', 46);
      for (let i = 0; i < 7; i++) { const x = ((i * 420 + 2520 - dx) % 2520) - 60; house(p, x + 214, 556, 0.98, 1, ...(HOUSES[i % 4] as [string, string])); }
      const h = hop(inBar, 0.5, 0.5);
      const land = 0.06 * ring(u % 2, 0, 9, 4);
      const mx = 404;
      const my = 346 - 108 * h + 10 * land * 40 * 0.1;
      const sx = 650 + 14 * Math.sin(t * 2);
      const sy = 268 - 60 * hop(inBar, 0.42, 0.5) + 10 * Math.sin(t * 4.2);
      p.line([[mx + 74, my + 26], [(mx + sx) / 2, Math.max(my, sy) + 58], [sx - 42, sy + 24]], '#b8954e', 7);
      p.at(mx, my, { sx: 1 + land, sy: 1 - land }, () => sleepyMoon(p, t, 0, 0, 88, { open: 0.5 + 0.35 * h, look: [0.9, 0.5], legs: 1, step: h > 0 ? Math.sin(inBar * 9) : 0.6 * Math.sin(u * Math.PI * 2) * (inBar < 0.5 ? 1 : 0), mood: h > 0.2 ? 'oh' : 'smile' }));
      sparks(p, t, (v) => [650 + 14 * Math.sin(v * 2) + (t - v) * 210, 268 + 10 * Math.sin(v * 4.2)], 0.9);
      // (one point to its lips: shh)
      star(p, t, sx, sy, 46, { look: [-0.8, 0.3], mood: u % 4 < 2 ? 'oh' : 'smile', turn: 0.08 * Math.sin(t * 6.28) });
      return;
    }
    // A bed on top of a hill, somewhat too small.
    const dark = go(t, 24, 4.6);
    p.sky('#0d2743', '#235468', 'rgba(130,210,220,0.06)');
    twinkles(p, t, 40, 330, 12);
    p.shape([[-30, 640], [-30, 452], [130, 420], [330, 474], [560, 430], [800, 470], [1030, 424], [1030, 640]], '#17455a', { line: 0 });
    const out = [24, 25, 26, 27, 28];
    for (const [i, x] of [70, 196, 806, 914, 330].entries()) house(p, x, [462, 474, 482, 466, 488][i] as number, 0.62, 1 - go(t, out[i] as number, 0.25), ...(HOUSES[i % 4] as [string, string]));
    p.shape([[-30, 640], [40, 560], [260, 512], [520, 498], [780, 512], [980, 566], [1030, 640]], '#0f3444', { line: 0 });
    if (dark > 0) { p.g.fillStyle = `rgba(6,12,34,${0.42 * dark})`; p.g.fillRect(-20, -20, WIDE + 40, HIGH + 40); }
    // The bed.
    p.shape([[284, 300], [306, 262], [338, 300], [340, 520], [284, 520]], '#8f5a3a', { line: 5 });
    p.shape([[762, 372], [784, 348], [806, 372], [808, 524], [762, 524]], '#8f5a3a', { line: 5 });
    p.shape([[318, 452], [780, 456], [780, 496], [318, 496]], '#7a4a30', { line: 5, soft: false });
    p.shape([[330, 424], [772, 430], [776, 462], [326, 460]], '#efe6d6', { line: 4 });
    p.shape([[336, 372], [420, 360], [476, 388], [470, 430], [342, 432]], '#fffaf0', { line: 5 });
    const into = go(t, 16.4, 1.1);
    const tuck = go(t, 20, 1.7);
    const shift = go(t, 28.5, 0.5);
    const mx = mix(120, 478, into) - 34 * shift;
    const my = mix(330, 342, into) - 150 * hop(t, 16.4, 1.1) + 5 * Math.sin(t * 1.6) * into;
    const asleep = go(t, 21.4, 1.4) * (1 - 0.55 * hop(t, 28.2, 1.6));
    sleepyMoon(p, t, mx, my, 92, { open: 0.62 * (1 - asleep) + (t < 18 ? 0.2 : 0), legs: 1 - go(t, 17, 0.4), step: Math.sin(t * 6), look: t > 28 ? [0.9, 0] : [0.7, 0.2], mood: asleep > 0.6 ? 'sleep' : 'smile', yawn: Math.sin(clamp((t - 18.3) / 1.4) * Math.PI), turn: -0.1 * into, light: 1 - 0.3 * dark });
    const bed = go(t, 28.3, 0.9);
    const tug: Pt = [mix(806, 626, tuck), mix(404, 330, tuck)];
    const path = (v: number): Pt => {
      if (v < 20) return [mix(440, 772, ease((v - 16.6) / 1.6)), 190 + 160 * ease((v - 18.6) / 1.2) + 12 * Math.sin(v * 4)];
      if (v < 22) return [mix(806, 626, go(v, 20, 1.7)) + 22, mix(376, 300, go(v, 20, 1.7)) - 6 * Math.abs(Math.sin(v * 9))];
      const up = go(v, 22, 1.4);
      const b = go(v, 28.3, 0.9);
      return [mix(mix(648, 700, up), 628, b), mix(mix(294, 176, up), 356, b) - 90 * hop(v, 28.3, 0.9) + 9 * Math.sin(v * 2.6) * (1 - b)];
    };
    const [sx, sy] = path(t);
    const doze = go(t, 29.8, 1.4);
    const starred = () => star(p, t, sx, sy, 44, { look: t > 22 && t < 28 ? [mix(-0.6, 0.6, (Math.sin(t * 1.4) + 1) / 2), 0.4] : [-0.8, 0.2], open: 1 - doze, mood: doze > 0.6 ? 'sleep' : t > 27.4 && t < 28.3 ? 'oh' : 'smile', turn: bed * -0.08 });
    if (bed > 0.5) starred();
    // The quilt: patches, over a round thing and (later) a pointed one.
    {
      const left = Math.min(738, tug[0] - 250 * tuck - 10);
      const cols = 7;
      const top = (x: number) => mix(424, 424 - 40 * Math.exp(-(((x - mx) / 120) ** 2)) - 26 * bed * Math.exp(-(((x - 628) / 60) ** 2)), 1);
      const { g } = p;
      for (let c = 0; c < cols; c++) for (let r = 0; r < 3; r++) {
        const a = mix(left, 792, c / cols);
        const b = mix(left, 792, (c + 1) / cols);
        const ya = mix(top(a), 508, r / 3);
        const yb = mix(top(b), 508, r / 3);
        const yc = mix(top(b), 508, (r + 1) / 3);
        const yd = mix(top(a), 508, (r + 1) / 3);
        p.shape([[a, ya], [b, yb], [b, yc], [a, yd]], PATCH[(c * 2 + r * 3) % 6] as string, { soft: false, line: 3, ink: 'rgba(40,24,56,0.75)', wobble: 0.8 });
      }
      g.lineWidth = 5;
      p.line(Array.from({ length: 9 }, (_, i) => { const x = mix(left, 792, i / 8); return [x, top(x)] as Pt; }), '#fff4dc', 9);
    }
    if (bed <= 0.5) { sparks(p, t, path, 0.8); starred(); }
    if (doze > 0.8) p.glow(560, 350, 260, '255,226,150', 0.28);
  },
};

export const STORIES: Story[] = [tuesday, soup, moonHome];

/** What went home: the last story read, and the words the Star has learned (it starts with none). */
export const shelf = { home: 0, words: [] as string[] };
