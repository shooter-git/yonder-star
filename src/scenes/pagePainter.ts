import { Pen, STORIES, type Story } from './cartoon.ts';
import { type Moment, type Painted, paint, PH, PW } from './pagePaint.ts';

/*
 * Paints the books' pages on a thread of its own and hands each one over finished, so the walk never waits
 * for a brush. Asked for a moment of a story, it answers with the picture of it.
 */

const here = self as unknown as {
  onmessage: ((e: MessageEvent<Moment>) => void) | null;
  postMessage(message: Painted, give?: Transferable[]): void;
};
let pen: Pen | null = null;

here.onmessage = ({ data }) => {
  try {
    if (!pen) {
      // (the same brushes, whatever they're painting on)
      const sheet = () => new OffscreenCanvas(data.wide, Math.round((data.wide * PH) / PW)).getContext('2d') as unknown as CanvasRenderingContext2D;
      const g = sheet();
      if (!g) throw new Error('nothing to paint on');
      pen = new Pen(g, sheet());
    }
    pen.poked = data.poked;
    paint(pen, STORIES[data.story] as Story, data.t, data.word, data.wide, data.still);
    const picture = (pen.g.canvas as unknown as OffscreenCanvas).transferToImageBitmap();
    here.postMessage({ picture, x: pen.starAt.x, y: pen.starAt.y }, [picture]);
  } catch {
    here.postMessage({ picture: null });
  }
};
