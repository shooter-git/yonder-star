import { seeded } from '../engine/seeded.ts';
import { HIGH, type Pen, type Story, WIDE } from './cartoon.ts';

/*
 * What's painted on a book's two open pages. Nothing in here needs the page it's shown on, so it can be done
 * out of the way of the walk (see pagePainter.ts).
 */

/** The two pages side by side, as they're drawn (their own units). */
export const PW = 1024;
export const PH = 707;
/** The line of print under the picture. */
export const PRINT = 662;
export const PAPER = '#efe1c0';
const INK = '#2b1f36';
const X0 = 22;
const Y0 = 22;
const K = (PW - 2 * X0) / WIDE;

/** What to paint: which story, the moment in it (s), how far its word has come (0–1), how long since a touch (s). */
export interface Moment {
  story: number;
  t: number;
  word: number;
  poked: number;
  /** How many pixels across, and whether its lines keep to their places. */
  wide: number;
  still: boolean;
}
/** Painted: the picture, and where the Star is in it (its own pixels). None if it can't be done there. */
export type Painted = { picture: ImageBitmap; x: number; y: number } | { picture: null };

/** What a line of print looks like when you can't read yet: loops, humps, and a dot now and then. */
function squiggle(g: CanvasRenderingContext2D, x: number, y: number, long: number, seed: number, high = 13) {
  const rand = seeded(seed);
  g.beginPath();
  g.moveTo(x, y);
  while (long > 0) {
    // a word of it
    const n = 2 + Math.floor(rand() * 4);
    for (let i = 0; i < n && long > 0; i++) {
      const w = 11 + rand() * 9;
      const tall = rand() < 0.22 ? 2 : 1;
      if (rand() < 0.3) g.bezierCurveTo(x + w * 1.5, y - high * 1.6 * tall, x - w * 0.5, y - high * 1.6 * tall, x + w, y);
      else g.quadraticCurveTo(x + w / 2, y - high * 1.9 * tall, x + w, y);
      x += w;
      long -= w;
    }
    x += 17;
    long -= 17;
    g.moveTo(x, y);
  }
  g.stroke();
}

const ease = (k: number) => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};
/** The story as it is at a moment, `wide` pixels across. `still`: a line that keeps to its place. */
export function paint(pen: Pen, story: Story, t: number, word: number, wide: number, still: boolean) {
  const { g } = pen;
  g.setTransform(wide / PW, 0, 0, wide / PW, 0, 0);
  g.lineCap = g.lineJoin = 'round';
  g.globalAlpha = 1;
  g.fillStyle = PAPER;
  g.fillRect(0, 0, PW, PH);
  g.save();
  g.translate(X0, Y0);
  g.scale(K, K);
  pen.begin(t, still);
  story.draw(pen, t);
  g.restore();
  g.save();
  g.translate(X0, Y0);
  g.scale(K, K);
  // The picture's edges are a little rough, as if it had been painted up to them: paper, over all that's outside.
  const rand = seeded(5);
  g.beginPath();
  g.rect(-60, -60, WIDE + 120, HIGH + 220);
  g.moveTo(0, rand() * 5);
  for (let i = 1; i < 40; i++) g.lineTo((i / 40) * WIDE, rand() * 5);
  for (let i = 0; i < 24; i++) g.lineTo(WIDE - rand() * 5, (i / 24) * HIGH);
  for (let i = 0; i < 40; i++) g.lineTo(WIDE - (i / 40) * WIDE, HIGH - rand() * 5);
  for (let i = 0; i < 24; i++) g.lineTo(rand() * 5, HIGH - (i / 24) * HIGH);
  g.closePath();
  g.fillStyle = PAPER;
  g.fill('evenodd');
  g.restore();
  // The print; and, at the end, the one word of it that isn't squiggles any more.
  const part = story.turns.filter((x) => t >= x).length;
  g.strokeStyle = INK;
  g.lineWidth = 4.2;
  squiggle(g, 70, PRINT, 250, 11 + part * 7);
  squiggle(g, 704, PRINT, 240, 31 + part * 7);
  if (word < 1) {
    g.globalAlpha = 1 - ease(word * 1.7);
    squiggle(g, 556, PRINT, 110, 41 + part * 7);
    g.globalAlpha = 1;
  }
  squiggle(g, 374, PRINT, 96, 51 + part * 7);
  if (word > 0.3) {
    g.save();
    g.translate(600, PRINT - 12);
    g.scale(1 + 0.25 * Math.sin(Math.PI * ease(word)), 1 + 0.25 * Math.sin(Math.PI * ease(word)));
    g.globalAlpha = ease(word * 1.6 - 0.5);
    g.fillStyle = '#8f1500';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = "700 66px Georgia, 'Times New Roman', serif";
    // (a longer word is set a little smaller, to sit between the squiggles)
    const fit = Math.min(1, 158 / g.measureText(story.word).width);
    g.scale(fit, fit);
    g.fillText(story.word, 0, 0);
    g.restore();
  }
  // The fold down the middle.
  const fold = g.createLinearGradient(PW / 2 - 46, 0, PW / 2 + 46, 0);
  fold.addColorStop(0, 'rgba(40,22,40,0)');
  fold.addColorStop(0.5, 'rgba(40,22,40,0.34)');
  fold.addColorStop(1, 'rgba(40,22,40,0)');
  g.fillStyle = fold;
  g.fillRect(PW / 2 - 46, 0, 92, PH);
}
