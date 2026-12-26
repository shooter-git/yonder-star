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

  /** `sheet`: another canvas as big as this one, for cutting things out on (see cut). */
  constructor(public g: G, private readonly sheet: G | null = null) {}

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

  /**
   * Draws only inside a shape. A canvas on a thread of its own clips with a hard, jagged edge in Chrome, so there
   * it's drawn on another sheet, cut out with a soft one, and laid down.
   */
  cut(shape: (g: G) => void, draw: () => void) {
    const { g, sheet } = this;
    // (something cut out of what's being cut out: the ordinary way)
    if (!sheet || g === sheet) {
      g.save();
      g.beginPath();
      shape(g);
      g.clip();
      draw();
      g.restore();
      return;
    }
    const { width, height } = sheet.canvas;
    sheet.save();
    sheet.setTransform(1, 0, 0, 1, 0, 0);
    sheet.clearRect(0, 0, width, height);
    sheet.setTransform(g.getTransform());
    sheet.lineCap = g.lineCap;
    sheet.lineJoin = g.lineJoin;
    this.g = sheet;
    draw();
    this.g = g;
    sheet.globalAlpha = 1;
    sheet.globalCompositeOperation = 'destination-in';
    sheet.fillStyle = '#000';
    sheet.beginPath();
    shape(sheet);
    sheet.fill();
    sheet.restore();
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(sheet.canvas, 0, 0);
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
  /** Flour on it (0–1). */
  dust?: number;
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
    if (o.dust) {
      p.shape(pts, `rgba(255,252,242,${0.8 * o.dust})`, { soft: false, line: r * 0.22, ink: `rgba(255,252,242,${0.8 * o.dust})`, wobble: 0.6 });
      for (let i = 0; i < 9; i++) p.oval(Math.cos(i * 2.4) * r * (0.3 + 0.07 * i), Math.sin(i * 2.4) * r * (0.3 + 0.07 * i), r * 0.09, r * 0.07, `rgba(255,255,255,${0.9 * o.dust})`, { line: 0 });
    }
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

// ————— Things there are in more than one of them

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
    p.cut(
      (g) => g.arc(0, 0, r - 2, 0, TAU),
      () => p.oval(-r * 0.5, r * 0.12, r * 1.16, r * 1.24, 'rgba(255,250,226,0.5)', { line: 0 }),
    );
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
/** Patches: what a quilt is made of. */
const PATCH = ['#d8576a', '#f0b040', '#4f9f7c', '#5a86d0', '#a56fc0', '#ef8a4c'];


// ————— The family

interface Pose {
  /** How big; how far it's turned over. */
  size?: number;
  turn?: number;
  give?: number;
  look?: Pt;
  mood?: Mood;
  open?: number;
  /** Each eye, when they aren't the same. */
  each?: [number, number];
  /** Where its hands are on the page: the left one, and the right one. */
  hands?: [Pt | null, Pt | null];
}
/** A place on somebody, on the page. */
const on = (x: number, y: number, s: number, turn: number, [a, b]: Pt): Pt => [x + (a * Math.cos(turn) - b * Math.sin(turn)) * s, y + (a * Math.sin(turn) + b * Math.cos(turn)) * s];
const lids = (t: number, o: Pose, k: number): [number, number] => {
  if (o.each) return o.each;
  const e = (o.open ?? 1) * wink(t, k);
  return [e, e];
};

/** Oma's arm: from her shoulder to whatever it is she's doing. */
function paw(p: Pen, from: Pt, to: Pt, s = 1) {
  const bend: Pt = [(from[0] + to[0]) / 2, Math.max(from[1], to[1]) + 24 * s];
  p.line([from, bend, to], INK, 37 * s);
  p.line([from, bend, to], '#a56c43', 28 * s);
  p.oval(to[0], to[1], 21 * s, 20 * s, '#8a5732', { line: 4.5 });
}
/** Oma: a bear, with her hair up, round glasses, and an apron that has seen some cookies. */
function oma(p: Pen, t: number, x: number, y: number, o: Pose & { fog?: number; shake?: number } = {}) {
  const s = o.size ?? 1;
  const give = o.give ?? 0;
  p.at(x, y, { turn: o.turn ?? 0, sx: s * (1 - give * 0.5), sy: s * (1 + give) }, () => {
    for (const e of [-1, 1]) p.oval(e * 46, 174, 36, 22, '#8a5732');
    p.oval(0, 78, 100, 108, '#a56c43');
    p.shape([[-52, 14], [52, 14], [84, 88], [74, 168], [-74, 168], [-84, 88]], '#f7ecd8', { line: 4 });
    p.shape([[-84, 92], [-40, 100], [0, 94], [40, 100], [84, 92], [80, 108], [0, 112], [-80, 108]], '#d8576a', { line: 3.4 });
    for (const [a, b] of [[-26, 46], [22, 40], [0, 68], [-44, 134], [4, 140], [46, 130]] as const) {
      for (let i = 0; i < 5; i++) p.oval(a + Math.cos(i * 1.257) * 6, b + Math.sin(i * 1.257) * 6, 4.6, 4.6, '#e88aa0', { line: 0 });
      p.oval(a, b, 3.6, 3.6, '#f6c95a', { line: 0 });
    }
    p.at(0, -58, { turn: 0.16 * (o.shake ?? 0) }, () => {
      // (her hair's up, behind)
      p.oval(4, -92, 30, 25, '#ece8f1', { line: 4.5, ink: '#8f86a2' });
      p.line([[-12, -98], [4, -84], [20, -96]], '#b5abc6', 3.4);
      for (const e of [-1, 1]) { p.oval(e * 60, -46, 24, 24, '#a56c43'); p.oval(e * 60, -44, 12, 12, '#e2a988', { line: 0 }); p.oval(e * 70, -22, 6, 6, '#fff7ea', { line: 2.6 }); }
      p.oval(0, 0, 80, 68, '#a56c43');
      p.shape([[-66, -34], [-52, -64], [-20, -78], [0, -80], [24, -78], [54, -62], [66, -34], [46, -44], [20, -54], [0, -48], [-22, -56], [-46, -44]], '#ece8f1', { line: 4.5, ink: '#8f86a2' });
      p.line([[-40, -56], [-18, -68], [0, -62]], '#b5abc6', 3.4);
      p.line([[42, -54], [22, -66], [8, -64]], '#b5abc6', 3.4);
      p.oval(0, 26, 40, 29, '#e6c39f', { line: 0 });
      for (const e of [-1, 1]) p.oval(e * 52, 18, 13, 8, 'rgba(255,110,90,0.4)', { line: 0 });
      eyes(p, 0, -10, 29, 13, lids(t, o, 0.6), o.look ?? [0, 0]);
      for (const e of [-1, 1]) p.oval(e * 29, -10, 25, 24, o.fog ? `rgba(255,253,246,${0.94 * o.fog})` : 'rgba(255,255,255,0.12)', { line: 4.5, ink: '#7a3f62' });
      p.line([[-5, -14], [0, -17], [5, -14]], '#7a3f62', 4.5);
      p.oval(0, 14, 12, 8.5, '#2a1c28', { line: 0 });
      mouth(p, 0, 32, 13, o.mood ?? 'smile');
    });
  });
  for (const [i, h] of (o.hands ?? []).entries()) if (h) paw(p, on(x, y, s, o.turn ?? 0, [i ? 70 : -70, 38]), h, s);
}

/** Papa: a bat, in a flat cap and a bow tie, who has played a great deal of cards. Any way up. */
function papa(p: Pen, t: number, x: number, y: number, o: Pose & { wings?: number; flap?: number; hat?: number; brow?: number } = {}) {
  const s = o.size ?? 1;
  const w = o.wings ?? 0;
  const turn = o.turn ?? 0;
  const skin = '#5f4fa6';
  const wing = (e: number) => {
    const f = (o.flap ?? 0) * 74;
    p.shape([[e * 26, -26], [e * 88, -66 - f * 0.55], [e * 168, -52 - f], [e * 186, -34 - f], [e * 160, 8 - f * 0.7], [e * 138, -6 - f * 0.55], [e * 112, 34 - f * 0.35], [e * 90, 12 - f * 0.2], [e * 62, 50], [e * 34, 34]], '#6b5ab4', { line: 5 });
    p.line([[e * 34, -18], [e * 90, -44 - f * 0.5], [e * 164, -44 - f]], '#43357f', 5);
    p.line([[e * 90, -44 - f * 0.5], [e * 104, -4 - f * 0.4], [e * 110, 26 - f * 0.35]], '#43357f', 4);
  };
  p.at(x, y, { turn, sx: s * (1 - (o.give ?? 0) * 0.5), sy: s * (1 + (o.give ?? 0)) }, () => {
    const breath = 1 + 0.02 * Math.sin(t * 2.2);
    if (w > 0.5) for (const e of [-1, 1]) wing(e);
    for (const e of [-1, 1]) p.line([[e * 14, 58], [e * 15, 78], [e * 9, 84]], '#2f2360', 7);
    for (const e of [-1, 1]) {
      p.shape([[e * 14, -62], [e * 28, -84], [e * 52, -116], [e * 68, -104], [e * 58, -68], [e * 40, -44]], skin);
      p.shape([[e * 30, -72], [e * 48, -100], [e * 56, -92], [e * 48, -66]], '#f29ab4', { line: 0 });
    }
    p.oval(0, 0, 54 * breath, 66, skin);
    p.oval(0, 24, 34, 36, '#a99bd8', { line: 0 });
    p.oval(0, -38, 47, 38, skin, { line: 0 });
    p.shape([[0, 12], [-24, 0], [-27, 24]], '#d8405a', { line: 3.6, soft: false });
    p.shape([[0, 12], [24, 0], [27, 24]], '#d8405a', { line: 3.6, soft: false });
    p.oval(0, 12, 6, 6, '#ff7a86', { line: 3 });
    eyes(p, 0, -34, 20, 15, lids(t, o, 0.8), o.look ?? [0, 0]);
    const b = 6 * (o.brow ?? 0);
    for (const e of [-1, 1]) p.line([[e * 9, -53 - b], [e * 21, -60 - b], [e * 35, -52 - b]], '#f7f2ea', 6.5);
    mouth(p, 0, -1, 9, o.mood ?? 'smile');
    p.shape([[0, -14], [13, -19], [33, -5], [17, -2], [0, -7], [-17, -2], [-33, -5], [-13, -19]], '#f7f2ea', { line: 3.2, ink: '#8d83a0' });
    p.oval(0, -20, 5.4, 4, '#2a1c38', { line: 0 });
    // The cap. It has never been known to fall off.
    const h = o.hat ?? 0;
    p.at(0, -34 * h, { turn: -0.3 * h }, () => {
      p.shape([[-45, -58], [-46, -80], [-16, -97], [22, -94], [44, -76], [46, -60], [20, -66], [-16, -67]], '#4f7d74', { line: 4.5 });
      p.shape([[-4, -68], [36, -74], [70, -58], [50, -50], [2, -56]], '#3a5f58', { line: 4.5 });
      for (const k of [-24, 0, 22]) p.line([[k, -90], [k + 2, -68]], 'rgba(255,255,255,0.2)', 3.4);
      p.oval(4, -95, 5, 3.4, '#3a5f58', { line: 2.6 });
    });
    if (w <= 0.5 && !o.hands) for (const e of [-1, 1]) p.shape([[e * 40, -20], [e * 66, -4], [e * 62, 38], [e * 30, 66], [e * 4, 60], [e * 12, 34], [e * 26, 6]], e < 0 ? '#6b5ab4' : '#7665c0', { line: 5 });
  });
  for (const [i, h] of (o.hands ?? []).entries()) if (h) {
    const e = i === (Math.cos(turn) < 0 ? 0 : 1) ? 1 : -1;
    const a = on(x, y, s, turn, [e * 34, -14]);
    const hip = on(x, y, s, turn, [e * 40, 46]);
    const out = Math.sign(h[0] - x) || 1;
    const el: Pt = [mix(a[0], h[0], 0.5) + out * 14 * s, Math.min(a[1], h[1]) - 20 * s];
    p.shape([a, el, h, [mix(h[0], hip[0], 0.34), mix(h[1], hip[1], 0.34) + 24 * s], [mix(h[0], hip[0], 0.6), mix(h[1], hip[1], 0.6) + 6 * s], hip], e < 0 ? '#6b5ab4' : '#7665c0', { line: 5 });
    p.line([a, el, h], '#43357f', 5);
    p.oval(h[0], h[1], 10 * s, 10 * s, '#7f6fc8', { line: 4 });
  }
}

/** Momma's wing, round whatever needs one round it. */
function feathers(p: Pen, from: Pt, to: Pt, s = 1) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const long = Math.hypot(dx, dy) || 1;
  p.at(from[0], from[1], { turn: Math.atan2(dy, dx) }, () => {
    const w = 40 * s;
    p.shape([[-16, -w * 0.5], [long * 0.4, -w * 0.95], [long * 0.86, -w * 0.62], [long + 20, -w * 0.05], [long * 0.98, w * 0.42], [long * 0.84, w * 0.3], [long * 0.76, w * 0.84], [long * 0.6, w * 0.58], [long * 0.5, w * 1.1], [long * 0.32, w * 0.76], [long * 0.16, w * 1.04], [-14, w * 0.5]], '#a86d4c', { line: 5 });
    for (const k of [0.24, 0.44, 0.64]) p.line([[long * k, -w * 0.3], [long * (k + 0.05), w * 0.1], [long * (k + 0.02), w * 0.5]], '#7f4c34', 3.6);
  });
}
/** Momma: an owl. She's up all night anyway. */
function momma(p: Pen, t: number, x: number, y: number, o: Pose & { wings?: number; flap?: number } = {}) {
  const s = o.size ?? 1;
  const fly = o.wings ?? 0;
  p.at(x, y, { turn: o.turn ?? 0, sx: s * (1 - (o.give ?? 0) * 0.5), sy: s * (1 + (o.give ?? 0)) }, () => {
    if (fly) for (const e of [-1, 1]) {
      const f = (o.flap ?? 0) * 78;
      p.shape([[e * 44, -26], [e * 112, -72 - f * 0.6], [e * 196, -74 - f], [e * 246, -40 - f * 1.1], [e * 232, -14 - f], [e * 206, -20 - f * 0.9], [e * 204, 14 - f * 0.8], [e * 172, 2 - f * 0.7], [e * 160, 38 - f * 0.6], [e * 130, 20 - f * 0.5], [e * 112, 58 - f * 0.3], [e * 56, 62]], '#a86d4c', { line: 5 });
      for (const k of [0, 1, 2]) p.line([[e * (92 + k * 42), -46 - f * (0.45 + k * 0.2)], [e * (104 + k * 42), -8 - f * (0.4 + k * 0.18)]], '#7f4c34', 4);
    }
    for (const e of [-1, 1]) for (const k of [-10, 0, 10]) p.line([[e * 30, 124], [e * 30 + k, 140]], '#d98a2e', 7);
    p.oval(0, 34, 84 * (1 + 0.012 * Math.sin(t * 2)), 98, '#c0835f');
    p.oval(0, 56, 58, 72, '#f8e6cd', { line: 0 });
    for (let r = 0; r < 4; r++) for (let i = 0; i < 4 - (r % 2); i++) { const a = (i - 1.5 + (r % 2) * 0.5) * 26; p.line([[a - 9, 22 + r * 23], [a, 31 + r * 23], [a + 9, 22 + r * 23]], '#d9a87e', 3.6); }
    if (!fly) for (const [i, e] of [-1, 1].entries()) if (!o.hands?.[i]) {
      p.shape([[e * 62, -22], [e * 96, 14], [e * 102, 70], [e * 84, 116], [e * 70, 92], [e * 62, 40]], '#a86d4c', { line: 5 });
      p.line([[e * 84, 24], [e * 88, 58], [e * 82, 88]], '#7f4c34', 3.6);
    }
    for (const e of [-1, 1]) p.shape([[e * 28, -108], [e * 58, -142], [e * 74, -146], [e * 78, -110], [e * 68, -78]], '#a86d4c');
    p.oval(0, -56, 84, 66, '#c0835f');
    for (const e of [-1, 1]) p.oval(e * 35, -52, 41, 43, '#fbeedd', { line: 0 });
    p.shape([[-14, -112], [0, -86], [14, -112], [6, -120], [-6, -120]], '#a86d4c', { line: 0 });
    const lid = lids(t, o, 0.15);
    eyes(p, 0, -54, 34, 22, lid, o.look ?? [0, 0]);
    for (const [i, e] of [-1, 1].entries()) for (const k of [0, 1, 2]) {
      const up = (lid[i] as number) > 0.2 ? 1 : -0.35;
      p.line([[e * (40 + k * 7), -54 - (18 - k * 5) * up], [e * (46 + k * 9), -54 - (29 - k * 8) * up]], INK, 3.4);
    }
    p.shape([[-10, -34], [0, -40], [10, -34], [0, -16]], '#f0a63a', { line: 3.6 });
    for (const e of [-1, 1]) p.oval(e * 54, -22, 13, 8, 'rgba(255,110,90,0.36)', { line: 0 });
    const m = o.mood ?? 'smile';
    if (m === 'oh') p.oval(0, -8, 6, 7, '#7a1f3a', { line: 3 });
    else p.line([[-13, -13], [0, m === 'grin' ? 1 : -5], [13, -13]], INK, 3.6);
    p.at(56, -106, {}, () => {
      for (let i = 0; i < 5; i++) p.oval(Math.cos(i * 1.257) * 11, Math.sin(i * 1.257) * 11, 9, 9, '#ff8fa8', { line: 3 });
      p.oval(0, 0, 7, 7, '#ffe08a', { line: 0 });
    });
  });
  for (const [i, h] of (o.hands ?? []).entries()) if (h) feathers(p, on(x, y, s, o.turn ?? 0, [i ? 58 : -58, 0]), h, s);
}

/** Somebody small. */
function small(p: Pen, t: number, x: number, y: number, r: number, o: StarPose = {}) {
  p.glow(x, y, r * 3.2, '255,240,200', 0.7);
  p.at(x, y, { turn: (o.turn ?? 0) + 0.05 * Math.sin(t * 3), sx: 1 - (o.give ?? 0) * 0.5, sy: 1 + (o.give ?? 0) }, () => {
    p.shape(points(r), '#fff3cc', { soft: false, line: r * 0.3 + 8, ink: '#cf9a48', wobble: 0.8 });
    p.shape(points(r), '#fff3cc', { soft: false, line: r * 0.3, ink: '#fff3cc', wobble: 0.5 });
    for (const e of [-1, 1]) p.oval(e * r * 0.46, r * 0.2, r * 0.14, r * 0.09, 'rgba(255,110,90,0.5)', { line: 0 });
    const open = (o.open ?? 1) * wink(t, 0.42);
    eyes(p, 0, 0, r * 0.26, r * 0.14, [open, open], o.look ?? [0, 0], false);
    mouth(p, 0, r * 0.28, r * 0.18, o.mood ?? 'smile');
  });
}
const points = (r: number, inner = 0.56) => Array.from({ length: 10 }, (_, k) => [Math.sin((k * Math.PI) / 5) * (k % 2 ? r * inner : r * 1.02), -Math.cos((k * Math.PI) / 5) * (k % 2 ? r * inner : r * 1.02)] as Pt);


/** Flour, in the air. */
function poof(p: Pen, t: number, at: number, x: number, y: number, big: number, long = 1.5) {
  const u = (t - at) / long;
  if (u < 0 || u > 1) return;
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4;
    const far = big * (0.25 + 0.75 * ((i * 7) % 5) / 5) * (1 - (1 - u) ** 3);
    const r = big * (0.16 + 0.05 * (i % 4)) * (0.6 + 0.7 * u);
    p.oval(x + Math.cos(a) * far, y + Math.sin(a) * far * 0.72 - 26 * u, r, r * 0.92, `rgba(255,251,240,${0.78 * (1 - u) ** 1.3})`, { line: 0 });
  }
}

// ————— Cookies with Oma

type Cut = 'heart' | 'moon' | 'tree' | 'star';
const CUTS: Record<Cut, Pt[]> = {
  heart: [[0, 1], [-0.62, 0.42], [-1.06, -0.12], [-0.92, -0.78], [-0.36, -0.94], [0, -0.42], [0.36, -0.94], [0.92, -0.78], [1.06, -0.12], [0.62, 0.42]],
  moon: [[0.42, -1.02], [-0.34, -1.02], [-0.98, -0.42], [-1.02, 0.34], [-0.44, 1], [0.34, 1.06], [0.86, 0.66], [0.12, 0.56], [-0.24, 0.06], [-0.08, -0.5]],
  tree: [[0, -1.05], [0.44, -0.4], [0.24, -0.4], [0.66, 0.14], [0.38, 0.14], [0.88, 0.68], [0.17, 0.68], [0.17, 1], [-0.17, 1], [-0.17, 0.68], [-0.88, 0.68], [-0.38, 0.14], [-0.66, 0.14], [-0.24, -0.4], [-0.44, -0.4]],
  star: points(1.05),
};
const cut = (kind: Cut, s: number): Pt[] => CUTS[kind].map(([x, y]) => [x * s, y * s]);
const hard = (kind: Cut) => kind === 'heart' || kind === 'moon';
const ICING: Record<Cut, string> = { heart: '#f58aa2', moon: '#a9c8f5', tree: '#8fcf8a', star: '#fff6dc' };
const SPRINKLE = ['#e8455f', '#4fb58a', '#5a86d0', '#f0b040', '#a56fc0'];
function cookie(p: Pen, kind: Cut, x: number, y: number, s: number, o: { turn?: number; baked?: number; iced?: number; flat?: number } = {}) {
  const b = o.baked ?? 1;
  p.at(x, y, { turn: o.turn ?? 0, sx: 1, sy: o.flat ?? 1 }, () => {
    p.shape(cut(kind, s), b > 0.5 ? '#e3a659' : '#f6e4b8', { soft: hard(kind), line: s * 0.2 + 7, ink: b > 0.5 ? '#a8652a' : '#c9a066', wobble: 0.8 });
    p.shape(cut(kind, s), b > 0.5 ? '#e3a659' : '#f6e4b8', { soft: hard(kind), line: s * 0.2, ink: b > 0.5 ? '#e3a659' : '#f6e4b8', wobble: 0.5 });
    const i = o.iced ?? 0;
    if (i <= 0.02) return;
    p.shape(cut(kind, s * 0.8 * i), ICING[kind], { soft: hard(kind), line: s * 0.14, ink: ICING[kind], wobble: 0.6 });
    if (i > 0.7) for (let k = 0; k < 8; k++) {
      const a = k * 2.4;
      const d = s * 0.42 * Math.sqrt((k + 0.4) / 8);
      p.at(Math.cos(a) * d, Math.sin(a) * d + (kind === 'tree' ? s * 0.16 : 0), { turn: k * 1.3 }, () => p.line([[-s * 0.07, 0], [s * 0.07, 0]], SPRINKLE[k % 5] as string, Math.max(3, s * 0.075)));
    }
  });
}
/** Oma's kitchen, just before Christmas. */
function kitchen(p: Pen, t: number, gold = 0) {
  p.sky(gold > 0 ? '#e8945a' : '#cf7350', '#b4553f', 'rgba(255,225,170,0.07)');
  for (let i = 0; i < 13; i++) p.line([[i * 84 - 8, -10], [i * 84 - 4, 440]], 'rgba(255,222,170,0.16)', 16);
  // A window with snow going past it.
  p.shape([[566, 64], [748, 60], [750, 236], [568, 238]], '#1d2a66', { soft: false, line: 13, ink: '#f4e2be' });
  p.cut(
    (g) => g.rect(574, 70, 168, 160),
    () => {
      p.shape([[560, 240], [560, 206], [620, 190], [690, 208], [760, 194], [760, 240]], '#dfe6ff', { line: 0 });
      for (let i = 0; i < 16; i++) p.oval(576 + ((i * 53 + 9 * Math.sin(t + i)) % 168), 66 + ((i * 41 + t * 26) % 170), 3.4, 3.4, '#f4f6ff', { line: 0 });
    },
  );
  p.line([[657, 62], [658, 236]], '#f4e2be', 8);
  p.line([[568, 150], [748, 149]], '#f4e2be', 8);
  // Bulbs along the top; a shelf with what you need on it.
  p.line([[-20, 14], [160, 44], [340, 16], [520, 42], [700, 14], [880, 42], [1020, 14]], '#4f3440', 4);
  for (let i = 0; i < 13; i++) {
    const x = 30 + i * 78;
    const y = 30 + 12 * Math.cos(((x - 160) / 180) * Math.PI) + 14;
    const on = Math.floor(t * 2 + i) % 3 ? 0.6 : 1;
    p.glow(x, y, 34, ['255,120,110', '255,214,120', '130,220,160', '140,180,255'][i % 4] as string, 0.7 * on);
    p.oval(x, y, 7, 10, ['#ff7a6e', '#ffd678', '#82dca0', '#8cb4ff'][i % 4] as string, { line: 2.6 });
  }
  p.shape([[800, 214], [1020, 210], [1020, 232], [800, 236]], '#8f5a34', { soft: false });
  p.shape([[822, 212], [820, 156], [872, 154], [872, 212]], '#6f9bd0', { line: 4.5 });
  p.shape([[816, 160], [820, 144], [872, 142], [878, 160]], '#f4e2be', { line: 4 });
  p.shape([[896, 212], [894, 172], [938, 170], [940, 212]], '#f0b040', { line: 4.5 });
  p.shape([[890, 176], [894, 160], [938, 158], [944, 176]], '#f4e2be', { line: 4 });
  p.oval(976, 186, 21, 25, '#d8576a', { line: 4.5 });
}
function table(p: Pen, y: number) {
  p.shape([[-20, y], [1020, y - 4], [1020, 640], [-20, 640]], '#9a5f3a', { soft: false, line: 6 });
  p.line([[-20, y + 22], [1020, y + 18]], 'rgba(255,220,170,0.28)', 7);
  for (const k of [64, 112]) p.line([[-20, y + k], [340, y + k + 5], [1020, y + k - 4]], 'rgba(70,32,20,0.32)', 4);
}
function cutter(p: Pen, kind: Cut, x: number, y: number, s: number) {
  p.at(x, y, {}, () => {
    p.shape(cut(kind, s), null, { soft: hard(kind), line: 15, ink: '#56607a' });
    p.shape(cut(kind, s), null, { soft: hard(kind), line: 8, ink: '#c6d2e6' });
  });
}
/** Where each one's cut out, and when. */
const STAMPS: [Cut, number, number, number][] = [['heart', 392, 178, 9], ['moon', 596, 206, 10], ['tree', 414, 402, 11]];
const LIES: Pt = [648, 398];
const PATS = [4, 4.5, 5, 5.5];

const cookies: Story = {
  title: 'Cookies with Oma',
  music: 'book-oma',
  word: 'Oma',
  cloth: '#9c3428',
  stamp: '#ffe2a0',
  turns: [8, 16, 24],
  enter: 1.7,
  spills: [20],
  about: 'the cookies',
  cover: (g) => {
    g.lineWidth = 6;
    g.beginPath();
    g.arc(0, 0, 44, 0.12, TAU - 0.95);
    for (const [x, y, r] of [[34, -24, 12], [30, -8, 11], [42, 2, 9]] as const) g.arc(x, y, r, -1.6, 1.9, true);
    g.closePath();
    g.stroke();
    for (const [x, y] of [[-20, -16], [4, -26], [-8, 8], [14, 22], [-26, 18]] as const) {
      g.beginPath();
      for (const [a, b] of points(8)) g.lineTo(x + a, y + b);
      g.fill();
    }
  },
  reads: [
    { at: 0.5, text: '“Oma had the rolling pin. The star had the flour.”' },
    { at: 6.1, text: '“All of it.”' },
    { at: 8.4, text: '“They cut out a heart, and a moon, and a tree.”' },
    { at: 12.8, text: '“And one more, the easy way.”' },
    { at: 16.4, text: '“Then they had to wait. That was the hard part.”' },
    { at: 24.4, text: '“The snow goes on last.”' },
    { at: 27.8, text: '“They shared the star one.”' },
    { at: 30, text: '“And the smallest was for somebody small.”' },
  ],
  draw(p, t) {
    if (t < 8) {
      kitchen(p, t);
      const push = Math.sin(t * Math.PI);
      const cloudy = t > 6.05;
      const py = 452 + 26 * push;
      const laugh = t > 6.9 ? 0.03 * Math.sin(t * 22) * (1 - go(t, 7.6, 0.4)) : 0;
      oma(p, t, 300, 236 + 6 * push, { look: t > 3 && t < 6 ? [0.9, 0.1] : t > 6 ? [0.8, 0.2] : [0.1, 0.8], mood: cloudy ? (t < 6.9 ? 'oh' : 'grin') : 'smile', fog: go(t, 6.1, 0.3) * (1 - go(t, 7.5, 0.3)), give: laugh });
      // On a stool, to be tall enough: in it hops, and helps.
      const land = clamp((t - 1.7) / 1);
      const pat = PATS.reduce((n, a) => n + hop(t, a - 0.36, 0.36), 0);
      const jump = hop(t, 5.55, 0.45);
      const sneeze = ring(t, 7, 16, 4);
      const path = (u: number): Pt => [mix(1080, 742, ease((u - 1.7) / 1)), 300 - 150 * hop(u, 1.7, 1)];
      const [sx, sy] = path(t);
      if (t > 1.7) {
        if (land < 1) sparks(p, t, path);
        if (!cloudy || t > 6.25) star(p, t, sx, sy - 34 * pat - 74 * jump + 20 * go(t, 5.9, 0.12) * (1 - go(t, 6.4, 0.4)), 58, { look: t > 6.4 ? [-0.9, 0] : t > 3 && t < 4 ? [-0.8, 0.2] : [-0.2, 0.9], mood: t > 6.8 && t < 7.05 ? 'oh' : jump > 0 ? 'grin' : t > 6.3 && t < 6.8 ? 'flat' : 'smile', give: 0.14 * sneeze - 0.1 * pat * 0.4, dust: go(t, 6, 0.1), open: t > 6.75 && t < 7.1 ? 0.1 : 1 });
      }
      table(p, 396);
      const wide = go(t, 0, 7.6);
      p.oval(308, 490, 158 + 74 * wide, 34 + 18 * wide, '#f6e4b8', { line: 5, ink: '#c9a066' });
      p.oval(270, 480, 60 + 40 * wide, 9 + 5 * wide, 'rgba(255,252,236,0.6)', { line: 0 });
      // The pin, there and back, once a bar.
      p.shape([[176, py - 24], [440, py - 25], [444, py + 22], [174, py + 24]], '#d9a05e', { line: 5.5 });
      p.line([[196, py - 11 + 5 * push], [424, py - 12 + 5 * push]], 'rgba(255,240,200,0.55)', 7);
      for (const e of [-1, 1]) p.shape([[308 + e * 134, py - 10], [308 + e * 176, py - 12], [308 + e * 180, py + 10], [308 + e * 134, py + 10]], '#b9763a', { line: 4.5 });
      paw(p, [226, 300 + 6 * push], [140, py - 2]);
      paw(p, [374, 300 + 6 * push], [474, py - 2]);
      // The bag of flour. There used to be more in it.
      const heap = 0.3 + 0.7 * go(t, 3.9, 1.8);
      p.shape([[742 - 96 * heap, 474], [712, 474 - 30 * heap], [748, 474 - 52 * heap], [790, 474 - 28 * heap], [742 + 104 * heap, 474], [742, 488]], '#fffaf0', { line: 4, ink: '#d9cbb0' });
      p.at(900, 470, { turn: 0.1 * ring(t, 3.7, 10, 3) + 1.35 * go(t, 5.7, 0.3), sy: 1 - 0.3 * go(t, 5.9, 0.4) }, () => {
        p.shape([[-52, 0], [-58, -112], [-40, -136], [0, -128], [44, -138], [58, -108], [52, 0]], '#efe2c6', { line: 5.5 });
        p.at(0, -66, {}, () => p.shape(cut('heart', 24), '#d8576a', { line: 3.4 }));
      });
      for (const a of PATS) poof(p, t, a, 742, 432, 74, 0.8);
      poof(p, t, 6, 760, 340, 330, 2);
      poof(p, t, 6.1, 620, 330, 260, 1.7);
      poof(p, t, 7, 650, 320, 150, 0.9);
      return;
    }
    if (t < 16) {
      // Down on the table.
      p.sky('#a76a42', '#8f5636', 'rgba(255,225,180,0.05)');
      for (const y of [96, 214, 336, 458]) p.line([[-20, y], [420, y + 6], [1020, y - 5]], 'rgba(70,32,20,0.35)', 5);
      for (let i = 0; i < 40; i++) p.oval((i * 137) % 1000, (i * 211) % 580, 3 + (i % 4), 2 + (i % 3), 'rgba(255,250,235,0.3)', { line: 0 });
      const jolt = STAMPS.reduce((n, a) => n + ring(t, a[3], 24, 9), 0) + 1.6 * ring(t, 13, 22, 6);
      p.at(0, 3 * jolt, {}, () => {
        p.shape([[250, 96], [420, 52], [640, 66], [840, 60], [930, 150], [918, 330], [936, 470], [760, 536], [560, 520], [380, 540], [262, 470], [236, 280]], '#f6e4b8', { line: 6, ink: '#c9a066' });
        for (const [x, y, r] of [[330, 300, 40], [760, 140, 50], [820, 470, 36], [520, 300, 30]] as const) p.oval(x, y, r, r * 0.5, 'rgba(255,253,240,0.65)', { line: 0 });
        for (const [kind, x, y, at] of STAMPS) if (t >= at) {
          p.at(x, y, {}, () => p.shape(cut(kind, 72), '#fbedc8', { soft: hard(kind), line: 6, ink: '#b98a4e', wobble: 1 }));
        }
        if (t > 13) p.at(LIES[0], LIES[1], { turn: 0.2 }, () => p.shape(points(82), '#fbedc8', { soft: false, line: 6, ink: '#b98a4e', wobble: 1 }));
      });
      // It has been watching how it's done.
      const path = (u: number): Pt => {
        if (u < 12) return [838 + 8 * Math.sin(u * 3), 260 - 16 * Math.abs(Math.sin(u * Math.PI))];
        if (u < 13) return [mix(838, LIES[0], go(u, 12, 0.8)), mix(260, LIES[1] - 60, go(u, 12, 0.8)) - 130 * hop(u, 12, 1) + 60 * ease((u - 12.7) / 0.3)];
        if (u < 14.4) return LIES;
        return [mix(LIES[0], 846, go(u, 14.4, 0.7)), mix(LIES[1], 282, go(u, 14.4, 0.7)) - 90 * hop(u, 14.4, 0.7)];
      };
      const [sx, sy] = path(t);
      const flat = t >= 13 && t < 14.4;
      if (t > 12 && t < 13) sparks(p, t, path);
      poof(p, t, 13, LIES[0], LIES[1], 230, 1.1);
      star(p, t, sx, sy, flat ? 74 + 8 * Math.exp(-(t - 13) * 9) : mix(56, 70, go(t, 12, 0.8) * (1 - go(t, 14.4, 0.6))), { turn: flat ? 0.2 - 0.06 * Math.sin(t * 5) : t > 12 && t < 13 ? 0.2 * go(t, 12.4, 0.6) : 0, look: t < 12 ? [-0.8, t > 10.6 ? 0.5 : -0.1] : flat ? [0, 0] : t < 13 ? [-0.1, 0.9] : [-0.5, 0.8], mood: flat ? (t < 13.4 ? 'oh' : 'grin') : t > 14.4 ? 'grin' : t > 12 ? 'smile' : 'oh', dust: t > 13 ? 0.35 : 0 });
      // Oma, leaning in from the side with a cutter; and then with nothing to do but laugh.
      const near = STAMPS.findIndex((a) => t < a[3] + 0.5);
      const at = near < 0 ? null : (STAMPS[near] as [Cut, number, number, number]);
      const laugh = t > 14.2 ? Math.sin(t * 19) * 0.03 : 0;
      let hand: Pt = [214, 440];
      if (at) {
        const lift = 1 - go(t, at[3] - 0.34, 0.34) + go(t, at[3] + 0.12, 0.36);
        const from = near ? (STAMPS[near - 1] as [Cut, number, number, number]) : ([at[0], 240, 330, 0] as [Cut, number, number, number]);
        const k = go(t, at[3] - 0.62, 0.5);
        const x = mix(from[1], at[1], k);
        const y = mix(from[2], at[2], k) - 58 * lift;
        cutter(p, at[0], x, y, 72);
        hand = [x - 34, y - 26];
      } else {
        const k = go(t, 11.5, 0.6);
        hand = [mix(380, 222, k), mix(340, 430, k)];
      }
      oma(p, t, 84, 268, { size: 1.12, look: t > 12 ? [1, 0.4] : [0.9, 0.2], mood: t > 13 && t < 14.2 ? 'oh' : t > 14.2 ? 'grin' : 'smile', give: laugh, hands: [null, hand] });
      return;
    }
    if (t < 24) {
      const out = go(t, 20, 0.5);
      const gold = out * (0.85 + 0.15 * Math.sin(t * 4));
      kitchen(p, t, gold);
      p.shape([[-20, 516], [1020, 510], [1020, 640], [-20, 640]], '#7a3f34', { line: 6, soft: false });
      // The clock, which has never gone slower.
      p.oval(420, 150, 50, 50, '#fff4dc', { line: 7, ink: '#7a4a30' });
      for (let i = 0; i < 12; i++) p.oval(420 + 38 * Math.sin((i / 12) * TAU), 150 - 38 * Math.cos((i / 12) * TAU), 3, 3, INK, { line: 0 });
      const tick = Math.floor(t * 2) + ease(((t * 2) % 1) * 4);
      p.line([[420, 150], [420 + 30 * Math.sin((tick / 12) * TAU), 150 - 30 * Math.cos((tick / 12) * TAU)]], INK, 5);
      p.line([[420, 150], [402, 138]], INK, 6);
      // The oven.
      p.shape([[600, 246], [962, 242], [968, 540], [596, 542]], '#e8dcc4', { soft: false, line: 7 });
      p.shape([[588, 232], [974, 228], [974, 254], [588, 258]], '#56607a', { soft: false, line: 5 });
      for (const x of [650, 710, 850, 910]) p.oval(x, 276, 11, 11, '#d8576a', { line: 4 });
      const warm = 0.7 + 0.3 * Math.sin(t * 3);
      p.glow(782, 410, 330, '255,170,70', 0.5 * warm + 0.6 * out);
      p.shape([[640, 312], [922, 310], [924, 482], [638, 484]], out > 0 ? '#ffe9a6' : '#8f3a1c', { line: 7 });
      if (out < 1) p.oval(782, 402, 126, 76, `rgba(255,170,70,${0.75 * warm * (1 - out)})`, { line: 0 });
      const puff = 0.72 + 0.28 * go(t, 16, 4);
      const slide = go(t, 20.3, 0.9);
      const ty = mix(452, 380, slide) - 6 * Math.abs(Math.sin(t * 6.28)) * slide;
      const ts = 1 + 0.55 * slide;
      const tray = () => {
        p.shape([[782 - 126 * ts, ty], [782 + 126 * ts, ty - 1], [782 + 118 * ts, ty + 16 * ts], [782 - 118 * ts, ty + 17 * ts]], '#6d7890', { line: 5, soft: false });
        (['heart', 'star', 'moon', 'tree'] as Cut[]).forEach((k, i) => cookie(p, k, 782 + (-90 + i * 60) * ts, ty - 25 * ts * puff, 23 * ts * puff, { baked: go(t, 17, 2.4) }));
      };
      tray();
      if (out < 0.5) {
        p.line([[668, 330], [700, 330], [660, 392]], 'rgba(255,255,255,0.35)', 9);
        p.line([[666, 502], [896, 500]], '#56607a', 11);
      } else {
        // (what it smells like)
        for (let i = 0; i < 5; i++) {
          const k = (t * 0.4 + i / 5) % 1;
          p.at(660 + i * 62, ty - 60 - k * 190, { alpha: Math.sin(k * Math.PI) }, () => p.line([[0, 36], [18 * Math.sin(k * 6 + i), 12], [-16 * Math.sin(k * 6 + i), -12], [6, -36]], 'rgba(255,240,190,0.85)', 9));
        }
      }
      // One of them can wait.
      const cup = 0.5 + 0.5 * Math.sin(t * 1.1);
      p.shape([[92, 360], [104, 300], [330, 298], [344, 360], [352, 520], [84, 522]], '#5f8f7c', { line: 6 });
      oma(p, t, 216, 306, { size: 0.98, look: out > 0 ? [0.9, 0] : [0.8, 0.1], mood: out > 0 ? 'grin' : 'smile', open: out > 0 || t % 4 < 2.6 ? 1 : 0.1, hands: [null, out > 0 ? [350, 250 - 14 * Math.sin(t * 6)] : [mix(322, 280, cup), mix(384, 344, cup)]] });
      if (out <= 0) p.at(mix(334, 292, cup), mix(374, 334, cup), { turn: -0.3 * cup }, () => {
        p.shape([[-20, -14], [22, -14], [18, 20], [-16, 20]], '#fff4dc', { line: 4.5 });
        p.line([[22, -8], [34, 0], [20, 10]], INK, 4.5);
      });
      // The other can't.
      const press = go(t, 17.5, 0.5) * (1 - go(t, 18.6, 0.3)) + go(t, 19, 0.3) * (1 - go(t, 20, 0.15));
      const pace = t < 17.5 ? Math.abs(Math.sin(t * 6.28)) : press > 0.5 ? 0 : Math.abs(Math.sin(t * 6.28));
      const back = go(t, 20, 0.35);
      star(p, t, mix(mix(520, 604, press), 506, back), 424 - 34 * pace - 60 * hop(t, 20, 0.5), 54, { look: press > 0.5 ? [1, 0] : t < 17.5 && t % 2 < 1 ? [-0.5, -0.9] : [0.9, -0.1], mood: back > 0 ? (t < 21 ? 'oh' : 'grin') : press > 0.5 ? 'oh' : t > 18.4 ? 'flat' : 'smile', give: -0.12 * press, turn: 0.1 * press });
      if (gold > 0) p.glow(782, 360, 520, '255,226,140', 0.55 * gold);
      return;
    }
    // On goes the snow.
    kitchen(p, t, 0.4);
    const snap = go(t, 28, 0.35);
    const joy = t > 28.4;
    const bob = 5 * Math.abs(Math.sin(t * Math.PI));
    const munch = t > 29 && t < 31.4 ? 0.04 * Math.sin(t * 25) : 0;
    const path = (u: number): Pt => {
      const go1 = ease((u - 24) / 3.2);
      return [mix(96, 860, go1), mix(338, 176, ease((go1 - 0.34) / 0.3)) - 14 * Math.sin(u * 9)];
    };
    const [fx, fy] = path(t);
    const down = go(t, 27, 0.8);
    const sx = mix(fx, 640, down);
    const sy = mix(fy, 306, down) - bob * down;
    oma(p, t, 296, 258 - bob, { look: t < 27 ? [clamp((fx - 100) / 700) * 2 - 1, -0.6] : t > 30 ? [0.9, 0] : [0.7, 0.3], mood: joy ? 'smile' : 'grin', give: munch, open: t > 29 && t < 30 ? 0.1 : 1, hands: [null, t > 27 ? [mix(452, 414, snap), 338 - bob - 30 * hop(t, 28.6, 0.8)] : null] });
    // Somebody small, on a pile of cookbooks.
    const has = go(t, 30, 0.6);
    for (const [i, c] of ['#5a86d0', '#4f9f7c', '#d8576a'].entries()) p.shape([[800, 396 - i * 26], [804, 372 - i * 26], [932, 370 - i * 26], [934, 394 - i * 26]], c, { line: 4.5, soft: false });
    small(p, t, 866, 282 - 0.6 * bob - 16 * hop(t, 30.5, 0.5), 32, { look: has > 0.5 ? [-0.5, 0.9] : [-0.9, t < 27 ? -0.5 : 0.1], mood: has > 0.5 ? 'grin' : 'oh' });
    if (down < 1) sparks(p, t, path, 0.8);
    star(p, t, sx, sy, 56, { look: t < 27.4 ? [0.2, 0.9] : t > 29.8 ? [0.9, 0.1] : [-0.7, 0.2], mood: t > 28 && t < 28.5 ? 'oh' : 'grin', give: munch, turn: t < 27 ? 0.3 * Math.sin(t * 9) : 0, open: t > 29 && t < 29.8 ? 0.1 : 1 });
    table(p, 400);
    (['heart', 'moon', 'tree', 'heart', 'moon', 'tree'] as Cut[]).forEach((k, i) => {
      const x = 118 + i * 154;
      const iced = go(t, 24.35 + i * 0.5, 0.45);
      cookie(p, k, x, 494 + (i % 2) * 14, 48, { iced, turn: 0.14 * Math.sin(i * 5), flat: 0.86 });
    });
    if (t < 27.6) for (let i = 0; i < 110; i++) {
      const born = 24.1 + i * 0.029;
      const u = t - born;
      if (u < 0 || u > 0.85) continue;
      const [x, y] = path(born);
      p.oval(x + 44 * Math.sin(i * 5), y + 40 + 360 * u * u + 60 * u, 4 + (i % 3), 4 + (i % 3), i % 3 ? '#fffdf4' : (SPRINKLE[i % 5] as string), { line: 0 });
    }
    // The star one: a half each.
    if (t > 27) {
      const up = go(t, 27, 0.6);
      const apart = 40 * snap;
      const y = mix(440, 316, up) - bob;
      for (const e of [-1, 1]) {
        const eaten = clamp((t - 29) / 2.2);
        const x = 500 + e * (apart + 30 * go(t, 28.6, 0.6));
        p.g.save();
        p.g.translate(x, y);
        p.g.rotate(e * 0.24 * snap);
        const half = (g: G) => {
          if (e < 0) for (const [a, b] of [[4, -90], [-6, -40], [6, -8], [-7, 26], [3, 90], [-100, 90], [-100, -90]] as Pt[]) g.lineTo(a, b);
          else for (const [a, b] of [[4, -90], [-6, -40], [6, -8], [-7, 26], [3, 90], [100, 90], [100, -90]] as Pt[]) g.lineTo(a, b);
          g.closePath();
        };
        p.cut(half, () => cookie(p, 'star', 0, 0, 58, { iced: 1 }));
        p.g.restore();
        // (bites, from the outside in)
        if (eaten > 0) for (let i = 0; i < 3; i++) {
          const k = clamp(eaten * 3 - i);
          if (k <= 0) continue;
          for (let j = 0; j < 4; j++) { const d = k * 60; if (k < 1) p.oval(x + e * 40 + Math.cos(j * 1.9 + i) * d, y + 10 + Math.sin(j * 1.9 + i) * d * 0.5 + 60 * k * k, 4.5, 4.5, '#c98a44', { line: 0 }); }
        }
      }
      if (snap > 0 && t < 28.7) for (let i = 0; i < 9; i++) { const u = t - 28; p.oval(500 + Math.cos(i * 0.7) * 150 * u, 316 + Math.sin(i * 0.7) * 90 * u + 260 * u * u, 5, 5, '#e3a659', { line: 0 }); }
    }
    if (t > 29.6) {
      const y = mix(480, 336, has) - 70 * hop(t, 30, 0.6);
      cookie(p, 'heart', mix(720, 818, has), y - 0.6 * bob, 21, { iced: 1 });
    }
  },
};

// ————— Papa's Turn

/** Their cards: four kinds of thing worth having. */
const PIP: Record<Cut, string> = { heart: '#d8405a', moon: '#5a78d0', tree: '#3f8f5a', star: '#e09a1c' };
/** A card: its face, or its back; `through`: how much of its face shows through its back, with a star behind it. */
function card(p: Pen, x: number, y: number, s: number, turn: number, kind: Cut, o: { face?: boolean; through?: number; flip?: number; best?: boolean } = {}) {
  p.at(x, y, { turn, sx: s * (o.flip ?? 1), sy: s }, () => {
    const line = 4 / Math.max(0.7, s);
    const edge: Pt[] = [[-27, -34], [-22, -40], [22, -40], [27, -34], [27, 34], [22, 40], [-22, 40], [-27, 34]];
    p.shape(edge, o.face ? (o.best ? '#ffe9a8' : '#fff8e8') : '#33569f', { soft: false, line, wobble: 0.7 });
    if (o.face) {
      p.shape(cut(kind, o.best ? 16 : 14).map(([a, b]) => [a, b + (o.best ? 6 : 0)] as Pt), PIP[kind], { soft: hard(kind), line: 2.4, wobble: 0.5 });
      for (const e of [-1, 1]) p.shape(cut(kind, 4.4).map(([a, b]) => [a + e * 18, b + e * 30] as Pt), PIP[kind], { soft: hard(kind), line: 0, wobble: 0.3 });
      if (o.best) p.shape([[-15, -12], [-18, -28], [-8, -20], [0, -31], [8, -20], [18, -28], [15, -12]], '#e8455f', { soft: false, line: 2.4, wobble: 0.5 });
      return;
    }
    p.shape([[-20, -32], [20, -32], [20, 32], [-20, 32]], null, { soft: false, line: 2.4, ink: '#c9d6f5', wobble: 0.5 });
    p.shape(points(10), '#c9d6f5', { soft: false, line: 0, wobble: 0.5 });
    const g = o.through ?? 0;
    if (g > 0.02) {
      p.shape(edge, `rgba(255,214,112,${0.9 * g})`, { soft: false, line, wobble: 0.7 });
      p.shape(cut(kind, 15), `rgba(176,72,34,${0.85 * g})`, { soft: hard(kind), line: 0, wobble: 0.4 });
    }
  });
}
/** A hand of them, held at the bottom. */
function hand(p: Pen, x: number, y: number, s: number, turn: number, kinds: Cut[], o: { face?: boolean; through?: number[] } = {}) {
  kinds.forEach((k, i) => {
    const a = turn + (i - (kinds.length - 1) / 2) * 0.3;
    card(p, x + Math.sin(a) * 40 * s, y - Math.cos(a) * 40 * s, s, a, k, { ...(o.face ? { face: true } : {}), through: o.through?.[i] ?? 0 });
  });
}
const DEALT: Cut[] = ['heart', 'moon', 'tree', 'star'];
const DEALS = [3, 3.5, 4, 4.5];
/** Up a tree, at night, with a table in it. */
function treetop(p: Pen, t: number) {
  p.sky('#1c2a6a', '#4a4a9c', 'rgba(130,140,230,0.07)');
  twinkles(p, t, 28, 400, 2);
  cloud(p, 120 + t * 4, 430, 1.4, 'rgba(110,116,200,0.45)');
  cloud(p, 880 - t * 3, 500, 1.7, 'rgba(96,102,190,0.45)');
  p.shape([[-20, 20], [60, 60], [150, 30], [250, 74], [330, 24], [400, -30], [-20, -30]], '#2f6e52', { line: 5 });
  p.shape([[1020, 40], [940, 86], [860, 40], [770, 70], [700, 10], [680, -30], [1020, -30]], '#2f6e52', { line: 5 });
  p.shape([[-20, 0], [40, 26], [130, 6], [210, 34], [280, -30], [-20, -30]], '#3f8f5a', { line: 0 });
  p.shape([[1020, 10], [930, 48], [850, 14], [780, 30], [740, -30], [1020, -30]], '#3f8f5a', { line: 0 });
  // A lantern, to see the cards by.
  const sway = 6 * Math.sin(t * 1.3);
  p.line([[300, 20], [300 + sway * 0.5, 60], [300 + sway, 92]], INK, 4);
  p.glow(300 + sway, 118, 130, '255,200,110', 0.75);
  p.shape([[282 + sway, 96], [318 + sway, 96], [324 + sway, 138], [276 + sway, 138]], '#ffd98a', { line: 5, soft: false });
}
function cardTable(p: Pen) {
  p.shape([[470, 480], [530, 480], [546, 640], [454, 640]], '#6a4028', { line: 5, soft: false });
  p.oval(500, 482, 350, 72, '#8f5a34', { line: 6 });
  p.oval(500, 474, 318, 58, '#3f7a62', { line: 4 });
}
/** The house of cards: which card leans where, from the bottom up, and when it goes on. */
const HOUSE: { x: number; y: number; turn: number; at: number; flat: boolean }[] = [];
for (let level = 0; level < 5; level++) {
  const n = 5 - level;
  for (let i = 0; i < n; i++) {
    const x = 470 + (i - (n - 1) / 2) * 92;
    const y = 520 - level * 79;
    const at = 16.35 + level * 0.72 + i * 0.09;
    HOUSE.push({ x: x - 20, y: y - 36, turn: 0.42, at, flat: false }, { x: x + 20, y: y - 36, turn: -0.42, at: at + 0.05, flat: false });
    if (i < n - 1) HOUSE.push({ x: x + 46, y: y - 76, turn: Math.PI / 2, at: at + 0.3, flat: true });
  }
}
const TOP: Pt = [470, 88];

const cards: Story = {
  title: 'Papa’s Turn',
  music: 'book-papa',
  word: 'Papa',
  cloth: '#1e3677',
  stamp: '#f0c566',
  turns: [8, 16, 24],
  enter: 1.7,
  spills: [22],
  about: 'the cards',
  cover: (g) => {
    for (const [i, a] of [-0.42, 0, 0.42].entries()) {
      g.save();
      g.translate(Math.sin(a) * 34, 12 - Math.cos(a) * 14);
      g.rotate(a);
      g.fillStyle = '#1e3677';
      g.lineWidth = 4.5;
      g.beginPath();
      g.roundRect(-20, -34, 40, 58, 6);
      g.fill();
      g.stroke();
      g.fillStyle = '#f0c566';
      g.beginPath();
      const kind = (['heart', 'star', 'moon'] as Cut[])[i] as Cut;
      for (const [x, y] of cut(kind, 11)) g.lineTo(x, y - 6);
      g.closePath();
      g.fill();
      g.restore();
    }
  },
  reads: [
    { at: 0.5, text: '“Papa dealt the cards. The star got four.”' },
    { at: 4.9, text: '“Papa says this is the right way up.”' },
    { at: 6.6, text: '“The cards didn’t think so.”' },
    { at: 8.4, text: '“The star hid its cards. It was very careful.”' },
    { at: 11.8, text: '“Papa could see every one of them.”' },
    { at: 13.6, text: '“So he looked at the moon instead.”' },
    { at: 16.4, text: '“Then they built a house. It went all the way up.”' },
    { at: 20.2, text: '“The star put on the very last card.”' },
    { at: 22.6, text: '“It was even better falling down.”' },
    { at: 24.5, text: '“The star won. It nearly always does.”' },
    { at: 27, text: '“Papa had a very good card. He never said.”' },
    { at: 30, text: '“‘Again?’ said Papa. It was his turn.”' },
  ],
  draw(p, t) {
    if (t < 8) {
      p.sky('#16235c', '#3a3f8f', 'rgba(120,130,220,0.07)');
      twinkles(p, t, 26, 480);
      moon(p, 880, 380, 62);
      cloud(p, 150 + t * 5, 500, 1.2, 'rgba(110,116,200,0.5)');
      cloud(p, 640 + t * 3, 530, 1.6, 'rgba(90,96,184,0.5)');
      const sway = 6 * ring(t, 5.75, 11, 2);
      branch(p, 60, sway);
      const deal = DEALS.reduce((n, a) => n + hop(t, a - 0.18, 0.36), 0);
      const mine: Cut[] = ['tree', 'moon', 'heart'];
      hand(p, 208, 218, 0.95, Math.PI + 0.1, mine);
      const deck: Pt = [mix(424, 470, deal), 232 - 10 * deal];
      papa(p, t, 326, 166 + sway * 0.6, { size: 1.14, turn: Math.PI + 0.03 * Math.sin(t * 1.7), look: t > 5 ? [-0.9, -0.2] : [-0.8, 0.1], mood: t > 6.1 ? 'grin' : 'smile', hands: [[222, 216], deck], brow: t > 5.8 ? 1 : 0 });
      if (t < 4.8) for (let i = 0; i < 3; i++) card(p, deck[0] + 6 - i * 2, deck[1] - 6 - i * 3, 0.86, Math.PI + 0.2, 'heart');
      // Down it sits, the usual way up; and then Papa's way.
      const over = go(t, 5, 0.8);
      const path = (u: number): Pt => [mix(1080, 690, ease((u - 1.7) / 1)), mix(300 - 120 * hop(u, 1.7, 1) + 7 * Math.sin(u * 3), 128, go(u, 5, 0.8)) - 30 * hop(u, 5, 0.8)];
      const [sx, sy] = path(t);
      if (t > 1.7) {
        if (t < 2.8) sparks(p, t, path);
        const got = DEALS.filter((a) => t >= a + 0.2).length;
        const drop = t > 6.05;
        star(p, t, sx, sy + sway * 0.6, 58, { turn: Math.PI * over + 0.1 * ring(t, 5.8, 8, 1.4), look: drop ? [0.2, -0.95] : t > 5.8 ? [0.6, 0] : t < 4.9 && t > 2.7 ? [-0.6, 0.6] : [-0.8, 0], mood: drop ? (t < 7.2 ? 'oh' : 'grin') : 'smile' });
        const hx = mix(624, 744, over);
        const hy = mix(374, 214, over);
        if (!drop && got) hand(p, hx, hy + 6 * Math.sin(t * 3) * (1 - over), 0.95, mix(-0.12, Math.PI - 0.1, over), DEALT.slice(0, got), { face: false });
        else if (drop) DEALT.forEach((k, i) => {
          const u = Math.max(0, t - 6.05 - i * 0.1);
          const y = 250 + 90 * u + 150 * u * u;
          card(p, 744 + (i - 1.5) * 34 + 46 * Math.sin(u * 4.2 + i * 2), y, 0.95, Math.PI + (i - 1.5) * 0.3 + 1.4 * Math.sin(u * 3.6 + i), k, { face: Math.cos(u * 5 + i) < 0.2, flip: Math.max(0.16, Math.abs(Math.cos(u * 5 + i))) });
        });
      }
      DEALS.forEach((a, i) => {
        const k = (t - a) / 0.24;
        if (k > 0 && k < 1) card(p, mix(460, 616, k), mix(226, 344, k) - 40 * Math.sin(k * Math.PI), 0.9, k * 7 + 0.4, DEALT[i] as Cut);
      });
      return;
    }
    if (t < 16 || t >= 24) {
      const end = t >= 24;
      treetop(p, t);
      moon(p, 640, 104, 54);
      if (!end) {
        // It's holding them up close, so that nobody can see.
        const hide = go(t, 8.5, 0.7);
        const through = [10, 10.5, 11, 11.5].map((a) => go(t, a, 0.35) * (1 - go(t, 14.7, 0.4)));
        const lit = Math.max(...through);
        const saw = t > 11.7 && t < 12.9;
        const away = t >= 12.9;
        const gone = go(t, 15, 0.4);
        star(p, t, 742, 304 - 20 * gone - 24 * hop(t, 15, 0.5), 64, { look: t < 9.4 ? [-0.7, 0.6] : gone > 0.5 ? [-0.6, 0.5] : [-0.9, 0], mood: gone > 0.5 ? 'grin' : 'smile' });
        p.glow(700, 330, 210, '255,210,110', 0.5 * lit);
        const played = go(t, 14, 0.35);
        hand(p, 296, 414, 1.02, 0.02, played > 0 ? ['tree', 'heart'] : ['tree', 'moon', 'heart']);
        papa(p, t, 232, 300, { size: 1.22, look: saw ? [0.95, 0.15] : away ? [0.8, -0.95] : t < 9.6 ? [0.3, 0.8] : [0.8, 0.1], mood: saw ? 'oh' : away ? 'oh' : 'smile', brow: saw ? 1.6 : away ? 0.8 : 0, open: saw ? 1.25 : 1, hands: [null, [mix(330, 402, hop(t, 13.8, 0.8)), mix(400, 440, hop(t, 13.8, 0.8))]] });
        // (whistling, too)
        if (away) for (let i = 0; i < 3; i++) {
          const k = ((t - 12.9) * 0.55 + i / 3) % 1;
          if (t - 12.9 < i * 0.6) continue;
          p.at(304 + k * 90, 236 - k * 110, { turn: 0.3 * Math.sin(k * 8), alpha: Math.sin(k * Math.PI) }, () => { p.oval(-6, 12, 8, 6, '#fff2cc', { line: 0, turn: -0.4 }); p.line([[1, 11], [1, -18], [13, -10]], '#fff2cc', 4.5); });
        }
        cardTable(p);
        if (played > 0) card(p, mix(400, 452, played), mix(430, 470, played), 0.92, -0.2, 'moon', { face: true });
        if (gone > 0) card(p, mix(690, 546, gone), mix(380, 468, gone) - 90 * hop(t, 15, 0.4), 0.92, 0.18 + (1 - gone) * 3, 'star', { face: true });
        hand(p, mix(690, 724, hide), mix(470, 432, hide) + 5 * Math.sin(t * 2.6), 1.34, 0.02, gone > 0 ? DEALT.slice(0, 3) : DEALT, { through });
        return;
      }
      // The last card.
      const up = go(t, 24.2, 0.5) * (1 - go(t, 26.2, 0.5));
      const joy = t < 26.4;
      const again = go(t, 29.4, 0.3);
      const bob = Math.abs(Math.sin(t * Math.PI));
      star(p, t, 748, 300 - 22 * bob * (joy || again > 0 ? 1 : 0.3), 62, { look: joy ? [0, -0.2] : again > 0 ? [-0.8, 0.4] : t > 27 ? [-0.4, 0.9] : [-0.7, 0.2], mood: 'grin', turn: joy ? 0.16 * Math.sin(t * 6.28) : 0 });
      // (what he had, all along)
      const show = go(t, 26.7, 0.5);
      const tuck = go(t, 28, 0.6);
      const lid = go(t, 27.8, 0.25) * (1 - go(t, 28.7, 0.25));
      const clap = joy ? 20 * Math.abs(Math.sin(t * 9.4)) : 0;
      const at: Pt = tuck > 0 ? [mix(118, 226, tuck), mix(268, 176, tuck) - 40 * Math.sin(tuck * Math.PI)] : [mix(196, 118, show), mix(330, 268, show)];
      const secret = () => card(p, at[0], at[1], 1.12 * (1 - 0.35 * tuck), mix(-0.2, -1.2, tuck), 'star', { face: true, best: true });
      if (tuck > 0.02 && tuck < 0.98) secret();
      papa(p, t, 232, 300, { size: 1.22, look: joy ? [0.9, 0] : t < 28.6 ? [-0.8, -0.1] : t < 29.6 ? [0, 0.1] : [0.9, 0.2], mood: joy || t > 28.6 ? 'grin' : 'smile', hat: lid, brow: lid, ...(t > 28.9 && t < 29.6 ? { each: [1, 0.1] as [number, number] } : {}),
        hands: joy ? [[214 - clap * 0.6, 392], [256 + clap, 392]] : [show > 0 && tuck < 1 ? [at[0] + 10, at[1] + 42] : null, t > 29.3 ? [380 + 34 * [30, 30.5, 31, 31.5].reduce((n, a) => n + hop(t, a - 0.12, 0.3), 0), 420] : null] });
      if (show > 0 && tuck <= 0.02) secret();
      cardTable(p);
      const swept = go(t, 29.2, 0.5);
      if (swept < 1) for (const [i, k] of (['moon', 'star', 'heart', 'tree', 'heart'] as Cut[]).entries()) card(p, mix(420 + i * 40, 400, swept), 470 + (i % 2) * 8, 0.9, (i - 2) * 0.22, k, { face: true });
      if (t > 29.6) for (let i = 0; i < 3; i++) card(p, 398, 446 - i * 3, 0.86, 0.1, 'heart');
      if (up > 0.01) {
        const y = mix(420, 148, up) - 10 * bob;
        p.glow(748, y, 150, '255,224,130', 0.8 * up);
        for (let i = 0; i < 8; i++) { const a = i * 0.785 + t * 1.4; p.line([[748 + Math.cos(a) * 78, y + Math.sin(a) * 78], [748 + Math.cos(a) * 100 * up, y + Math.sin(a) * 100 * up]], '#fff0b8', 6); }
        card(p, 748, y, 1.45 * (0.6 + 0.4 * up), 0.12 * Math.sin(t * 5), 'star', { face: true });
      }
      [30, 30.5, 31, 31.5].forEach((a, i) => {
        const k = clamp((t - a) / 0.3);
        if (k > 0) card(p, mix(400, 640 + i * 26, k), mix(440, 456, k) - 60 * Math.sin(k * Math.PI), 0.86, k * 6.4 + i * 0.1, 'heart');
      });
      return;
    }
    // A house, on top of a hill, made of all of them.
    p.sky('#101a4e', '#4a3f98', 'rgba(140,130,230,0.07)');
    twinkles(p, t, 34, 460, 3);
    moon(p, 690, 92, 58);
    for (let i = 0; i < 4; i++) cloud(p, ((i * 330 + t * 9) % 1400) - 180, 150 + ((i * 131) % 260), 0.8 + (i % 3) * 0.2, 'rgba(126,126,214,0.32)');
    p.shape([[-30, 640], [-30, 566], [180, 540], [470, 520], [780, 540], [1030, 572], [1030, 640]], '#26406a', { line: 5 });
    const fall = t - 22;
    const wob = t < 20.6 ? 0 : t < 22 ? Math.sin((t - 20.6) * 9) * 0.075 * (t - 20.6) : 0;
    const drawn = (c: { x: number; y: number; turn: number; at: number; flat: boolean }, i: number) => {
      if (t < c.at) return;
      const kind = DEALT[(i * 7) % 4] as Cut;
      if (fall <= 0) {
        const k = 1 - go(t, c.at, 0.22);
        const high = (520 - c.y) / 430;
        const x = c.x + wob * 520 * high * high;
        if (c.flat) p.shape([[x - 48, c.y + 2 - 60 * k], [x + 48, c.y + 2 - 60 * k], [x + 48, c.y + 9 - 60 * k], [x - 48, c.y + 9 - 60 * k]], '#f3e6c8', { soft: false, line: 3.4, wobble: 0.6 });
        else p.at(x, c.y - 60 * k, { turn: c.turn + wob * high }, () => { p.shape([[-9, -41], [9, -41], [9, 41], [-9, 41]], i % 3 ? '#33569f' : '#d8405a', { soft: false, line: 4, wobble: 0.6 }); p.line([[-3, -32], [-3, 32]], 'rgba(230,236,255,0.6)', 2.6); });
        return;
      }
      const out = ((i * 53) % 100) / 100 - 0.5;
      const lift = 220 + ((i * 37) % 160);
      const x = c.x + (c.x - 470) * 1.1 * fall + out * 420 * fall + 30 * Math.sin(fall * 5 + i);
      const y = c.y - lift * fall + 190 * fall * fall;
      const spin = fall * (3 + (i % 4)) + i;
      if (y < 640) card(p, x, y, 0.8, spin, kind, { face: Math.cos(spin * 1.3) > 0, flip: Math.max(0.15, Math.abs(Math.cos(spin * 1.3))) });
    };
    const round = (v: number, lag: number): Pt => { const a = (v - 22) * 2.9 + lag; return [500 + Math.cos(a) * 330, 280 + Math.sin(a) * 160]; };
    const path = (u: number): Pt => {
      if (u < 20) { const k = (u - 16) / 4; return [716 + 60 * Math.sin(u * 3.1), mix(430, 190, ease(k)) + 18 * Math.sin(u * 5)]; }
      if (u < 22) return [mix(716 + 60 * Math.sin(20 * 3.1), mix(TOP[0] + 86, 700, go(u, 20.5, 0.7)), go(u, 19.8, 0.4)), mix(190, mix(74, 220, go(u, 20.5, 0.7)), go(u, 19.8, 0.4))];
      const k = go(u, 22, 0.6);
      const [a, b] = round(u, 0.2);
      return [mix(700, a, k), mix(220, b, k)];
    };
    const [sx, sy] = path(t);
    const bk = go(t, 22, 0.6);
    const [ra, rb] = round(t, Math.PI + 0.2);
    const bx = mix(196 + 26 * Math.sin(t * 1.9), ra, bk);
    const by = mix(mix(410, 210, go(t, 16, 4)) + 10 * Math.sin(t * 3), rb, bk);
    const breathless = t > 20.4 && t < 22;
    HOUSE.forEach((c, i) => { if (i % 2 || fall <= 0) drawn(c, i); });
    papa(p, t, bx, by, { size: 0.92, wings: 1, flap: Math.sin(t * 12.57), look: [clamp((sx - bx) / 200) * 2 - (sx < bx ? 1 : 0), (sy - by) / 200], mood: breathless ? 'oh' : t > 22 ? 'grin' : 'smile', brow: breathless ? 1.4 : 0, turn: 0.1 * Math.sin(t * 2) });
    if (t > 22 || t < 20) sparks(p, t, path, 1.2);
    star(p, t, sx, sy, 50, { look: t < 22 ? [-0.8, t > 20.9 ? 0.5 : 0] : [Math.sin(t * 2), 0], mood: breathless ? (t > 21.2 ? 'oh' : 'flat') : 'grin', turn: t > 22 ? fall * 2.2 : 0 });
    if (fall > 0) HOUSE.forEach((c, i) => { if (!(i % 2)) drawn(c, i); });
    // The very last one.
    if (t > 19 && fall <= 0) {
      const k = go(t, 19.9, 0.35);
      const x = mix(sx - 56, TOP[0] + wob * 520, k);
      card(p, x, mix(sy + 20, TOP[1], k), 0.95, wob * 2, 'star', { face: true });
      if (t > 20.25 && t < 20.7) p.glow(TOP[0], TOP[1], 120, '255,226,140', hop(t, 20.2, 0.5));
    }
  },
};

// ————— To the Moon and Back

/** Its room, at bedtime: a window, a lamp, a bed, and somebody small in the corner, asleep already. `dark`: with the lamp out. */
function bedroom(p: Pen, t: number, dark: number, sky: () => void) {
  p.sky('#4a5aa8', '#6a5a9e', 'rgba(220,210,255,0.05)');
  for (let i = 0; i < 40; i++) {
    const x = 40 + ((i * 131) % 960);
    const y = 24 + ((i * 97) % 440);
    p.shape(points(7).map(([a, b]) => [a + x, b + y] as Pt), 'rgba(255,240,190,0.22)', { soft: false, line: 0, wobble: 0.4 });
  }
  p.shape([[-20, 506], [1020, 500], [1020, 640], [-20, 640]], '#8a5f58', { line: 6, soft: false });
  p.oval(520, 566, 430, 34, '#b06a86', { line: 5 });
  p.oval(520, 564, 380, 25, '#e0a0ac', { line: 0 });
  // The window.
  p.cut(
    (g) => g.rect(52, 62, 196, 196),
    () => {
      const { g } = p;
      const c = g.createLinearGradient(0, 60, 0, 260);
      c.addColorStop(0, '#101c50');
      c.addColorStop(1, '#2f3f86');
      g.fillStyle = c;
      g.fillRect(50, 60, 200, 200);
      for (let i = 0; i < 12; i++) p.oval(60 + ((i * 67) % 180), 72 + ((i * 41) % 130), 2.4, 2.4, `rgba(255,244,205,${0.5 + 0.4 * Math.sin(t * 2 + i)})`, { line: 0 });
      sky();
      p.shape([[40, 270], [40, 232], [110, 216], [180, 234], [260, 214], [260, 270]], '#dfe6ff', { line: 0 });
    },
  );
  p.shape([[50, 60], [250, 58], [252, 260], [48, 262]], null, { soft: false, line: 13, ink: '#f4e2be' });
  p.line([[150, 60], [150, 260]], '#f4e2be', 7);
  p.shape([[26, 44], [54, 40], [66, 150], [40, 276], [18, 274]], '#d8748a', { line: 5 });
  p.shape([[274, 44], [246, 40], [234, 150], [260, 276], [282, 274]], '#d8748a', { line: 5 });
  // The lamp.
  p.glow(926, 210, 300, '255,205,120', 0.75 * (1 - dark));
  p.line([[926, 236], [926, 330]], '#7a4a30', 9);
  p.shape([[892, 176], [960, 176], [980, 240], [872, 240]], dark > 0.5 ? '#a08a8c' : '#ffe0a0', { line: 5, soft: false });
  p.shape([[878, 330], [978, 328], [980, 512], [876, 514]], '#8f5a3a', { line: 5, soft: false });
  p.line([[892, 390], [964, 389]], INK, 4);
  p.oval(928, 410, 6, 6, '#f0c566', { line: 3 });
}
/** The bed, as far as the pillow; and then what goes over whoever's in it. */
function bed(p: Pen, squash = 0) {
  p.shape([[392, 250], [404, 190], [500, 158], [620, 142], [740, 158], [836, 190], [848, 250], [850, 560], [390, 560]], '#a56a42', { line: 6 });
  p.shape([[424, 262], [434, 212], [620, 176], [806, 212], [816, 262], [816, 330], [424, 330]], '#bd8052', { line: 0 });
  p.shape([[470, 262], [540, 236], [620, 232 + squash], [700, 236], [772, 262], [786, 340], [620, 362], [456, 340]], '#fffaf0', { line: 5 });
  p.shape([[402, 346], [620, 340 + squash], [838, 346], [850, 530], [390, 530]], '#f3ebdc', { line: 4.5 });
}
/** The quilt: how high it comes, on the left, in the middle and on the right. */
function quilt(p: Pen, t: number, left: number, mid: number, right: number, bumps: Pt[] = [], puff = 0) {
  const top = (x: number) => {
    const k = clamp((x - 392) / 456);
    const e = k < 0.5 ? ease((k - 0.31) / 0.12) : 1 - ease((k - 0.57) / 0.12);
    let y = mix(k < 0.5 ? left : right, mid, e);
    for (const [bx, high] of bumps) y -= high * Math.exp(-(((x - bx) / 44) ** 2));
    return y - puff * Math.sin(k * Math.PI);
  };
  const cols = 11;
  const rows = 4;
  const foot = 548;
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const a = mix(386, 854, c / cols);
    const b = mix(386, 854, (c + 1) / cols);
    const sag = (x: number) => foot + 7 * Math.sin(x * 0.05 + t * 0.6);
    p.shape([[a, mix(top(a), sag(a), r / rows)], [b, mix(top(b), sag(b), r / rows)], [b, mix(top(b), sag(b), (r + 1) / rows)], [a, mix(top(a), sag(a), (r + 1) / rows)]], PATCH[(c * 2 + r * 3) % 6] as string, { soft: false, line: 3, ink: 'rgba(40,24,56,0.7)', wobble: 0.7 });
  }
  p.line(Array.from({ length: 15 }, (_, i) => { const x = mix(386, 854, i / 14); return [x, top(x)] as Pt; }), '#fff4dc', 11);
}
function footboard(p: Pen) {
  p.shape([[374, 540], [866, 538], [872, 640], [368, 640]], '#a56a42', { line: 6, soft: false });
  for (const x of [380, 860]) p.oval(x, 536, 17, 17, '#bd8052', { line: 5 });
}
function nightcap(p: Pen, x: number, y: number, s: number, turn = 0) {
  p.at(x, y, { turn, sx: s, sy: s }, () => {
    p.shape([[-36, 6], [-20, -40], [12, -62], [58, -40], [66, -6], [46, -26], [34, 4]], '#5668c4', { line: 5 });
    p.shape([[-44, 12], [-30, -4], [0, -10], [30, -4], [44, 12], [30, 20], [0, 12], [-30, 22]], '#f6f0e2', { line: 4 });
    p.oval(66, 2, 11, 11, '#f6f0e2', { line: 4 });
  });
}
/** A cradle, and who's in it. */
function cradle(p: Pen, t: number, x: number, y: number) {
  p.at(x, y, { turn: 0.05 * Math.sin(t * 1.57) }, () => {
    small(p, t, 0, -26, 27, { open: 0, mood: 'sleep' });
    p.shape([[-74, -18], [74, -18], [58, 46], [-58, 46]], '#e8b27a', { line: 5.5 });
    p.shape([[-70, -18], [-34, -30], [0, -14], [34, -30], [70, -18], [62, 6], [-62, 6]], '#8fc0e8', { line: 4.5 });
    p.line([[-78, 54], [0, 70], [78, 54]], '#a56a42', 9);
  });
}
function beats(p: Pen, x: number, y: number, s: number, alpha: number) {
  if (alpha <= 0.02) return;
  p.at(x, y, { alpha }, () => p.shape(cut('heart', s), '#ff7f97', { line: Math.max(3, s * 0.16), ink: '#b83a58' }));
}
const TUCKS = [9, 10, 11, 12, 13];
const LANDS = [2, 3, 4, 5, 6];
const BED: Pt = [620, 292];

const moonBack: Story = {
  title: 'To the Moon and Back',
  music: 'book-momma',
  word: 'Momma',
  cloth: '#1d5560',
  stamp: '#f3ecd0',
  turns: [8, 16, 24],
  enter: 1.7,
  spills: [20],
  about: 'the moon',
  cover: (g) => {
    g.beginPath();
    g.arc(0, 0, 40, 0.5, TAU - 0.9);
    g.bezierCurveTo(-4, -24, -2, 18, 35, 19);
    g.closePath();
    g.fill();
    g.lineWidth = 4;
    g.setLineDash([9, 8]);
    g.beginPath();
    g.ellipse(4, 4, 62, 30, -0.35, -0.5, 4.4);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    for (const [x, y] of points(12)) g.lineTo(x + 56, y - 34);
    g.fill();
  },
  reads: [
    { at: 0.5, text: '“It was bedtime. The star wasn’t tired.”' },
    { at: 4.3, text: '“It was extremely not tired.”' },
    { at: 8.4, text: '“Momma tucked in one point. And another. And another.”' },
    { at: 13.2, text: '“A star has five. It takes a while.”' },
    { at: 16.2, text: '“‘I love you to the moon and back,’ said Momma.”' },
    { at: 18.6, text: '“The star wanted to know how far that was.”' },
    { at: 21.4, text: '“It’s quite far. They went once around, to be sure.”' },
    { at: 24.4, text: '“‘I love you to the moon and back,’ said Momma.”' },
    { at: 27, text: '“‘I know,’ said the star. ‘I’ve been.’”' },
    { at: 29.8, text: '“She stayed until it was asleep. And a bit longer.”' },
  ],
  draw(p, t) {
    if (t < 8) {
      bedroom(p, t, 0, () => moon(p, 196, 116, 26));
      cradle(p, t, 926, 470);
      const thump = LANDS.reduce((n, a) => n + 18 * Math.exp(-Math.max(0, t - a) * 7) * (t >= a ? 1 : 0), 0);
      bed(p, thump);
      quilt(p, t, 404 + thump * 0.5, 392 + thump, 408 + thump * 0.5, [[470, 12 + 8 * Math.sin(Math.floor(t) * 2)], [770, 14]]);
      const path = (u: number): Pt => {
        if (u < 2) { const k = (u - 1.3) / 0.7; return [mix(1090, 640, k), 300 - 210 * (1 - k * k) * 0.9]; }
        if (u < 6) { const k = u % 1; const n = Math.floor(u); return [mix(640 - (n - 2) * 14, 626 - (n - 2) * 14, k), 306 - (170 + (n - 2) * 22) * 4 * k * (1 - k)]; }
        const k = clamp(u - 6);
        return [mix(570, 392, k), 306 - 260 * Math.sin(Math.min(1, k * 1.24) * Math.PI * 0.62) + 40 * k * k];
      };
      const [sx, sy] = path(t);
      const held = go(t, 6.95, 0.35);
      const come = go(t, 3.3, 1.5);
      const mx = mix(-140, 262, come);
      const my = 312 - 10 * Math.abs(Math.sin(t * 6.28)) * (come < 1 ? 1 : 0);
      const follow: Pt = [0.9, clamp((sy - 60) / 260) * 2 - 1];
      momma(p, t, mx, my, { size: 1.04, look: held > 0 ? [0.6, -0.1] : follow, mood: held > 0 ? 'grin' : t > 4.6 && t < 6 ? 'oh' : 'smile', });
      footboard(p);
      if (t > 1.7) {
        if (held <= 0) sparks(p, t, path);
        const wobble = held * 6 * Math.sin(t * 4);
        const spin = t < 6 ? 0.25 * Math.sin(t * 6.28) : (1 - held) * -TAU * ease(t - 6);
        star(p, t, mix(sx, 392, held), mix(sy, 262, held) + wobble * 0.4, 54, { turn: spin, look: t > 6.9 ? [-0.8, -0.3] : [0, -0.4], mood: t > 6.2 && t < 7 ? 'oh' : 'grin', give: thump * 0.012 * -1 + (t < 6 ? 0.1 * Math.sin((t % 1) * Math.PI) : 0) });
      }
      // Got you.
      if (t > 6.2) { const r = go(t, 6.2, 0.7); feathers(p, [mx + 58, my + 30], [mix(400, 446, held), mix(372 - 110 * r, 352, held)], 1.05); }
      return;
    }
    if (t < 16) {
      bedroom(p, t, 0, () => moon(p, 196, 116, 26));
      cradle(p, t, 926, 470);
      bed(p);
      const [a, b, c, d, e] = TUCKS.map((at) => go(t, at - 0.2, 0.3)) as [number, number, number, number, number];
      const pop = go(t, 14, 0.18) * (1 - go(t, 15, 0.3));
      const squirm = 0.05 * Math.sin(t * 7) * (1 - c);
      star(p, t, BED[0], BED[1], 82, { turn: squirm + 0.08 * ring(t, 14, 14, 3), look: t > 13.9 && t < 15 ? [0.6, 0.4] : t < 9.6 ? [-0.7, 0.2] : t < 13 ? [Math.sin(t * Math.PI) * 0.7, 0.8] : [-0.6, -0.4], mood: pop > 0.2 ? 'grin' : e > 0 ? 'smile' : 'smile' });
      const cap = go(t, 12.5, 0.5);
      if (cap > 0) nightcap(p, mix(470, BED[0] + 2, e), mix(170, BED[1] - 70, e) - 30 * Math.sin(e * Math.PI), 0.98, -0.05 + 0.14 * ring(t, 13, 12, 3));
      const pat = TUCKS.reduce((n, at) => n + 10 * Math.exp(-Math.max(0, t - at) * 6) * (t >= at ? 1 : 0), 0);
      const l = mix(mix(476, 372, a), 262, c);
      const r = mix(mix(476, 372, b), mix(262, 336, pop), d);
      quilt(p, t, l, mix(478, 366, Math.max(a, b)), r, [[570, 12 * a], [670, 12 * b]], pat);
      if (pop > 0.02) {
        // (that one doesn't like it in there)
        p.at(700, 268, { turn: 0.3 * Math.sin(t * 11) }, () => { for (const [x1, y1, x2, y2] of [[18, -14, 34, -28], [24, 2, 46, -2], [18, 18, 34, 30]] as const) p.line([[x1, y1], [x2, y2]], '#fff0b8', 5); });
      }
      footboard(p);
      // One, and another, and another.
      const goals: Pt[] = [[548, 398], [672, 396], [520, 300], [700, 296], [606, 226]];
      let w: Pt = [420, 372];
      goals.forEach((q, i) => { const k = go(t, (TUCKS[i] as number) - 0.55, 0.45); w = [mix(w[0], q[0], k), mix(w[1], q[1], k)]; });
      const rest = go(t, 13.4, 0.5);
      const back = go(t, 14.55, 0.4) * (1 - go(t, 15.4, 0.4));
      w = [mix(mix(w[0], 440, rest), 704, back), mix(mix(w[1], 372, rest), 298, back)];
      const lean = 24 * back + 14 * Math.max(b, d) * (1 - rest);
      momma(p, t, 262 + lean, 312, { size: 1.04, look: [0.9, pop > 0.1 && t < 14.6 ? -0.3 : 0.2], mood: pop > 0.1 && t < 14.6 ? 'oh' : 'smile', turn: 0.0008 * lean });
      feathers(p, [262 + lean + 58, 318], w, 0.98);
      return;
    }
    if (t < 24) {
      // How far is it? Up over the roofs, quilt and all.
      const u = t - 16;
      const climb = 2.6 * ease((u - 0.6) / 4) + 0.12 * u;
      p.sky('#0d1a4c', '#33408c', 'rgba(130,140,230,0.07)');
      for (let i = 0; i < 46; i++) { const y = (((i * 89) % 640) + climb * 250) % 640; p.oval((i * 197) % WIDE, y, 1.8 + ((i * 5) % 4) * 0.8, 1.8 + ((i * 5) % 4) * 0.8, `rgba(255,244,205,${0.45 + 0.45 * Math.sin(t * 2.2 + i * 1.9)})`, { line: 0 }); }
      for (let i = 0; i < 5; i++) { const y = ((i * 170 + climb * 420) % 1100) - 140; cloud(p, ((i * 330) % 1000) + 20 * Math.sin(t * 0.5 + i), y, 0.8 + (i % 3) * 0.3, 'rgba(120,130,214,0.34)'); }
      const drop = climb * 330;
      if (drop < 420) {
        p.shape([[-30, 1000], [-30, 470 + drop], [160, 430 + drop], [380, 486 + drop], [600, 440 + drop], [820, 492 + drop], [1030, 446 + drop], [1030, 1000]], '#1f3a72', { line: 0 });
        for (const [i, x] of [90, 250, 420, 610, 760, 920].entries()) house(p, x, 540 + (i % 2) * 16 + drop, 1.05, 1, ...(HOUSES[i % 4] as [string, string]));
      }
      const near = go(t, 18, 2.2);
      const mr = mix(40, 138, near);
      const mx = mix(720, 646, near);
      const my = mix(96, 286, near) + 6 * Math.sin(t * 1.1);
      const far = ease((t - 20.1) / 3.1);
      const a = Math.PI - far * TAU;
      const rise = go(t, 16.3, 3.6);
      const off = go(t, 23.2, 0.8);
      const ox = mix(mix(300, 646 + 304 * Math.cos(a), rise), 250, off);
      const oy = mix(mix(430, 290 + 104 * Math.sin(a), rise) + 12 * Math.sin(t * 3.1), 640, off);
      const deep = far > 0 && far < 1 ? Math.sin(a) : 0;
      const size = mix(1, 0.62, rise) * (1 + 0.2 * deep);
      const flap = Math.sin(t * 6.28);
      const riders = () => {
        const s = size;
        const hx = ox + 4 * s;
        const hy = oy - 172 * s - 7 * flap * s;
        // (the quilt's come too)
        const tail = (k: number) => 26 * Math.sin(t * 6 - k * 1.1) * s;
        for (let k = 0; k < 6; k++) {
          const x1 = hx - (24 + k * 30) * s;
          const x2 = hx - (24 + (k + 1) * 30) * s;
          for (const j of [0, 1]) p.shape([[x1, hy + (10 + j * 34) * s + tail(k) * k * 0.2], [x2, hy + (10 + j * 34) * s + tail(k + 1) * (k + 1) * 0.2], [x2, hy + (44 + j * 34) * s + tail(k + 1) * (k + 1) * 0.2], [x1, hy + (44 + j * 34) * s + tail(k) * k * 0.2]], PATCH[(k * 2 + j * 3) % 6] as string, { soft: false, line: 3, ink: 'rgba(40,24,56,0.7)', wobble: 0.6 });
        }
        star(p, t, hx, hy, 56 * s, { look: far > 0 ? [clamp((mx - ox) / 200) * 2 - 1, 0.1] : [0.6, -0.5], mood: t > 19.6 && t < 20.8 ? 'oh' : 'grin' });
        nightcap(p, hx + 1, hy - 48 * s, 0.68 * s, 0.1 * flap);
        momma(p, t, ox, oy, { size: s, wings: 1, flap, look: far > 0.02 && far < 0.98 ? [clamp((mx - ox) / 200) * 2 - 1, 0] : [0.6, -0.6], mood: 'grin', turn: 0.06 * Math.sin(t * 2) });
      };
      const met = go(t, 20.6, 0.4) * (1 - go(t, 22.6, 0.5));
      const body = () => sleepyMoon(p, t, mx, my, mr, { open: 0.12 + 0.6 * met, look: [Math.cos(a) * 0.9, 0.1], mood: met > 0.4 ? 'smile' : 'sleep', light: 1.1 });
      if (deep < 0) { riders(); body(); } else { body(); riders(); }
      return;
    }
    // Home again.
    const dark = go(t, 29, 0.25);
    const doze = go(t, 29.4, 1.6);
    bedroom(p, t, dark, () => p.at(0, 0, {}, () => sleepyMoon(p, t, 150, 150, 46, { open: 0, mood: 'sleep', light: 0.9 })));
    cradle(p, t, 926, 470);
    bed(p);
    const settle = 5 * ring(t, 24.3, 9, 2);
    const sigh = 2.4 * Math.sin(t * 1.57);
    const kiss = go(t, 25.7, 0.5) * (1 - go(t, 26.5, 0.5));
    const chat = t > 27 && t < 29;
    star(p, t, BED[0], BED[1] + settle, 82, { turn: 0.03 * Math.sin(t * 1.3), look: kiss > 0.4 ? [0, 0] : [-0.8, -0.35], open: (1 - doze) * (kiss > 0.5 ? 0.1 : 1), mood: doze > 0.6 ? 'sleep' : chat && Math.sin(t * 12) > 0.2 && t < 28.4 ? 'grin' : 'smile' });
    nightcap(p, BED[0] + 2, BED[1] - 70 + settle, 0.98, -0.05);
    quilt(p, t, 262 + settle, 366 + settle, 262 + settle, [[570, 12], [670, 12]], sigh);
    footboard(p);
    const mx = 276 + 170 * kiss;
    const round = go(t, 28.4, 0.9);
    momma(p, t, mx, 312 - 30 * kiss, { size: 1.04, turn: 0.16 * kiss, look: [0.9, kiss > 0.3 ? 0.4 : 0.15], open: kiss > 0.6 ? 0.1 : mix(1, 0.78, doze), mood: 'smile' });
    feathers(p, [mx + 58, 322 - 26 * kiss], [mix(452, 716, round) + 130 * kiss, 396 - 26 * Math.sin(round * Math.PI) - sigh], 1.02);
    if (t > 26) { const k = clamp((t - 26) / 1.7); beats(p, 560 + 26 * Math.sin(k * 6), 176 - 90 * k, 13 + 14 * go(t, 26, 0.3), (1 - k) * go(t, 26, 0.2)); }
    // The lamp goes out; and it isn't dark, because of who's there.
    if (dark > 0) {
      const { g } = p;
      const c = g.createRadialGradient(540, 300, 90, 540, 300, 620);
      c.addColorStop(0, `rgba(14,16,58,${0.05 * dark})`);
      c.addColorStop(0.45, `rgba(14,16,58,${0.42 * dark})`);
      c.addColorStop(1, `rgba(10,12,48,${0.74 * dark})`);
      g.fillStyle = c;
      g.fillRect(-20, -20, WIDE + 40, HIGH + 40);
      p.glow(150, 150, 190, '255,240,196', 0.5 * dark);
      p.glow(600, 290, 260, '255,214,130', 0.3 * dark);
      p.glow(926, 444, 90, '255,236,190', 0.45 * dark);
    }
  },
};

export const STORIES: Story[] = [cookies, cards, moonBack];

/** What went home: the last story read, and the words the Star has learned (it starts with none). */
export const shelf = { home: 0, words: [] as string[] };
