import { BoxGeometry, CanvasTexture, Color, Group, LinearFilter, type Material, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, type Texture, Vector3 } from 'three';
import type { GlowLight } from '../engine/glowfield.ts';
import { Lamps } from '../engine/lamps.ts';
import { glowlit, handed } from '../engine/shared.ts';
import { LONG, Pen, STORIES, type Story } from './cartoon.ts';
import { type Moment, paint, type Painted, PAPER, PH, PRINT, PW } from './pagePaint.ts';

/** A page (m). */
const W = 0.42;
const H = 0.58;

const ease = (k: number) => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};
const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
const texture = (c: HTMLCanvasElement) => {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = LinearFilter;
  return t;
};
const lit = (map: Texture, shine: number) =>
  glowlit(new MeshStandardMaterial({ map, color: 0x808080, roughness: 1, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: shine }), { key: 'page', glow: 0.05 });

/** A painter's thread that never answers is given up on after this long (s, of the walk's own time). */
const PATIENCE = 3;

/**
 * What's on a book's two open pages: its story, moving, with a line of squiggles under it, because that's what
 * print is until you can read. Two pictures of it are kept, the one now and the one before, for while a page
 * is turning. Whichever book is open uses them.
 *
 * The pictures are painted on a thread of their own (pagePainter.ts) and only shown here: a phone can't paint one
 * and draw the walk in the same sixtieth of a second. Where a browser can't do that, they're painted here.
 */
export class Pages {
  readonly now: MeshStandardMaterial;
  readonly before: MeshStandardMaterial;
  /** How long ago somebody touched the page (s). */
  poked = 9;
  private readonly maps: [Texture, Texture];
  private readonly high: number;
  private painter: Worker | null = null;
  /** How long the painter has had what it was last asked for (s), or -1: it has nothing to do. */
  private waiting = -1;
  /** Painting here instead: the pen, and the page before. */
  private own: { pen: Pen; old: CanvasRenderingContext2D } | null = null;
  private readonly starAt = { x: 0, y: 0 };
  private shown = '';

  /** `wide`: how many pixels across the two pages are drawn. `still`: a line that keeps to its place. */
  constructor(private readonly wide: number, private readonly still = false) {
    this.high = Math.round((wide * PH) / PW);
    // (blank paper, until there's something on it)
    const blank = canvas(wide, this.high);
    const g = blank.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = PAPER;
    g.fillRect(0, 0, wide, this.high);
    const map = () => {
      const m = texture(blank);
      // A finished picture can't be turned over on its way in, as three does with others: read it the other way up.
      m.flipY = false;
      m.repeat.set(1, -1);
      m.offset.set(0, 1);
      return m;
    };
    this.maps = [map(), map()];
    this.now = lit(this.maps[0], 0.38);
    this.before = lit(this.maps[1], 0.38);
    try {
      if (typeof OffscreenCanvas === 'undefined') return;
      this.painter = new Worker(new URL('./pagePainter.ts', import.meta.url), { type: 'module' });
      this.painter.onmessage = (e: MessageEvent<Painted>) => {
        const { data } = e;
        if (!data.picture) return this.paintHere();
        if (!this.painter) return data.picture.close();
        this.waiting = -1;
        this.starAt.x = data.x;
        this.starAt.y = data.y;
        this.show(0, data.picture);
      };
      this.painter.onerror = (e) => {
        e.preventDefault();
        this.paintHere();
      };
      this.painter.onmessageerror = () => this.paintHere();
    } catch {
      this.painter = null;
    }
  }

  /** The painter can't: from now on they're painted here. */
  private paintHere() {
    this.painter?.terminate();
    this.painter = null;
    this.waiting = -1;
    this.shown = '';
  }

  /** Puts a picture on a page, and lets go of the one that was there unless the other page has it. */
  private show(i: 0 | 1, picture: ImageBitmap | HTMLCanvasElement) {
    const m = this.maps[i];
    const was = m.image as ImageBitmap | HTMLCanvasElement;
    m.image = picture;
    m.needsUpdate = true;
    handed.over = true;
    if (was !== picture && was !== this.maps[1 - i]?.image && 'close' in was) was.close();
  }

  /** Keeps what's there as the page that's about to turn. */
  keep() {
    if (this.own) {
      this.own.old.drawImage(this.own.pen.g.canvas, 0, 0);
      this.show(1, this.own.old.canvas);
    } else this.show(1, this.maps[0].image as ImageBitmap | HTMLCanvasElement);
  }

  /** Has the story drawn as it is at a moment, if it has changed since: a dozen times a second is plenty. */
  draw(story: Story, t: number, word: number, dt: number) {
    if (this.waiting >= 0) {
      this.waiting += dt;
      if (this.waiting < PATIENCE) return;
      this.paintHere();
    }
    const key = `${story.title} ${Math.floor(t * 12)} ${this.poked < 0.9 ? this.poked.toFixed(2) : ''} ${word.toFixed(2)}`;
    if (key === this.shown) return;
    this.shown = key;
    if (this.painter) {
      this.waiting = 0;
      this.painter.postMessage({ story: STORIES.indexOf(story), t, word, poked: this.poked, wide: this.wide, still: this.still } satisfies Moment);
      return;
    }
    if (!this.own) {
      const page = () => canvas(this.wide, this.high).getContext('2d') as CanvasRenderingContext2D;
      this.own = { pen: new Pen(page()), old: page() };
    }
    const { pen } = this.own;
    pen.poked = this.poked;
    paint(pen, story, t, word, this.wide, this.still);
    this.starAt.x = pen.starAt.x;
    this.starAt.y = pen.starAt.y;
    this.show(0, pen.g.canvas);
  }

  /** Where the Star is in the picture: across the open book and up it (m, from the middle of it). */
  star(out: Vector3): Vector3 {
    const s = PW / this.wide;
    return out.set(((this.starAt.x * s) / PW - 0.5) * 2 * W, (0.5 - (this.starAt.y * s) / PH) * H, 0.02);
  }

  dispose() {
    this.painter?.terminate();
    this.painter = null;
    this.now.dispose();
    this.before.dispose();
    for (const m of this.maps) {
      m.dispose();
      const image = m.image as ImageBitmap | HTMLCanvasElement;
      if ('close' in image) image.close();
    }
  }
}

/** One of the free books: cloth covers with a picture stamped on the front, and pages that move when the Star reads them. */
export class StarBook {
  readonly group = new Group();
  /** 0 shut, 1 open. */
  open = 0;
  /** Which way up: 0 the right way, 1 upside down. */
  over = 0;
  /** 0–1: the one word it knows has stopped being a squiggle. */
  word = 0;
  /** How far through the story it is (s). */
  time = 0;
  /** Whether it's following the print with a small light. */
  reading = false;
  readonly glow: GlowLight = { x: 0, z: 0, radius: 3.4, y: 1.2, color: new Color(1, 0.74, 0.42), intensity: 0 };
  /** The page being turned: 0–1, or −1. */
  private turning = -1;
  private part = 0;
  private readonly hinge = new Group();
  private readonly sheet = new Group();
  private readonly left: Mesh<PlaneGeometry, Material>;
  private readonly right: Mesh<PlaneGeometry, Material>;
  private readonly front: Mesh<PlaneGeometry, Material>;
  private readonly back: Mesh<PlaneGeometry, Material>;
  private readonly finger = new Lamps([{ at: new Vector3(), color: new Color(1, 0.72, 0.3), size: 0.02, brightness: 5 }]);
  private readonly made: { dispose(): void }[] = [];

  constructor(readonly story: Story, private readonly pages: Pages) {
    const keep = <T extends { dispose(): void }>(x: T) => {
      this.made.push(x);
      return x;
    };
    const dark = new Color(story.cloth);
    const cloth = keep(glowlit(new MeshStandardMaterial({ color: dark, roughness: 0.75, emissive: dark, emissiveIntensity: 0.35 }), { key: 'cloth', glow: 1 }));
    const edge = keep(glowlit(new MeshStandardMaterial({ color: 0xf1e4c6, roughness: 0.9, emissive: 0xf1e4c6, emissiveIntensity: 0.16 }), { key: 'cloth', glow: 1 }));
    const c = canvas(512, 707);
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.lineCap = g.lineJoin = 'round';
    g.fillStyle = story.cloth;
    g.fillRect(0, 0, 512, 707);
    g.strokeStyle = g.fillStyle = story.stamp;
    g.lineWidth = 9;
    g.strokeRect(32, 32, 448, 643);
    g.lineWidth = 3;
    g.strokeRect(48, 48, 416, 611);
    g.save();
    g.translate(256, 262);
    g.scale(3.4, 3.4);
    story.cover(g);
    g.restore();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const words = story.title.split(' ');
    const rows = words.length > 3 ? [words.slice(0, 3).join(' '), words.slice(3).join(' ')] : words.length > 2 ? [words.slice(0, 2).join(' '), words.slice(2).join(' ')] : words;
    // (as big as the longest of them allows)
    g.font = "700 60px Georgia, 'Times New Roman', serif";
    const size = Math.min(72, (60 * 376) / Math.max(...rows.map((r) => g.measureText(r).width)));
    g.font = `700 ${size}px Georgia, 'Times New Roman', serif`;
    rows.forEach((r, i) => g.fillText(r, 256, 500 + i * size * 1.16));
    const cover = keep(lit(keep(texture(c)), 0.55));
    const board = keep(new BoxGeometry(W + 0.024, H + 0.036, 0.012));
    const block = keep(new BoxGeometry(W, H, 0.022));
    /** Half of the picture that goes across both pages. */
    const page = (e: number, bends = 1) => {
      const p = keep(new PlaneGeometry(W, H, bends, 1));
      const uv = p.attributes.uv!;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / 2 + (e > 0 ? 0.5 : 0));
      return p;
    };
    const half = (e: number, into: Group) => {
      const b = new Mesh(board, cloth);
      b.position.set(e * (W / 2 + 0.008), 0, -0.029);
      const p = new Mesh(block, edge);
      p.position.set((e * W) / 2, 0, -0.012);
      const f = new Mesh<PlaneGeometry, Material>(page(e), pages.now);
      f.position.set((e * W) / 2, 0, 0.0005);
      into.add(b, p, f);
      return f;
    };
    this.right = half(1, this.group);
    this.left = half(-1, this.hinge);
    const outside = new Mesh(keep(new PlaneGeometry(W + 0.024, H + 0.036).rotateY(Math.PI)), cover);
    outside.position.set(-(W / 2 + 0.008), 0, -0.0356);
    this.hinge.add(outside);
    this.front = new Mesh<PlaneGeometry, Material>(page(1, 12), pages.before);
    this.back = new Mesh<PlaneGeometry, Material>(page(-1, 12).rotateY(Math.PI), pages.now);
    this.sheet.add(this.front, this.back);
    this.sheet.visible = false;
    this.group.add(this.hinge, this.sheet, this.finger.mesh);
    this.group.visible = false;
  }

  /** Back to the beginning. */
  first() {
    this.time = 0;
    this.word = 0;
    this.part = 0;
    this.turning = -1;
    this.reading = false;
  }

  /** Has its first page painted, before it's opened. */
  ready(dt: number) {
    this.pages.draw(this.story, 0, 0, dt);
  }

  /** Somebody has touched the page. */
  poke() {
    this.pages.poked = 0;
  }

  /** Draws what's on its pages, and moves its paper. True when a page has just begun to turn. */
  update(dt: number): boolean {
    this.hinge.rotation.y = Math.PI * (1 - ease(this.open)) + 0.1 * ease(this.open);
    this.pages.poked = Math.min(9, this.pages.poked + dt);
    let turned = false;
    if (this.open > 0.02) {
      const part = this.story.turns.filter((x) => this.time >= x).length;
      if (part !== this.part) {
        turned = part > this.part;
        this.part = part;
        if (turned) {
          this.pages.keep();
          this.turning = 0;
        }
      }
      this.pages.draw(this.story, Math.min(this.time, LONG + 2), this.word, dt);
    }
    if (this.turning >= 0) {
      this.turning = Math.min(1, this.turning + dt / 0.95);
      const a = Math.PI * ease(this.turning);
      for (const m of [this.front, this.back]) {
        const p = m.geometry.attributes.position!;
        for (let i = 0; i < p.count; i++) {
          // (paper bends: its edge comes along behind)
          const k = (i % 13) / 12;
          const d = m === this.front ? k : 1 - k;
          const b = Math.max(0, a - 0.75 * Math.sin(a) * d * d);
          p.setX(i, Math.cos(b) * d * W);
          p.setZ(i, Math.sin(b) * d * W + 0.002);
        }
        p.needsUpdate = true;
        m.geometry.computeVertexNormals();
        m.geometry.computeBoundingSphere();
      }
      if (this.turning >= 1) this.turning = -1;
    }
    this.sheet.visible = this.turning >= 0;
    this.left.material = this.turning >= 0 ? this.pages.before : this.pages.now;
    // Along the print with a small light, from one side to the other, as long as the page lasts.
    this.finger.mesh.visible = this.reading && this.turning < 0 && this.open > 0.9 && this.time < LONG;
    if (this.finger.mesh.visible) {
      const from = this.part ? (this.story.turns[this.part - 1] as number) + 0.95 : 0;
      const to = this.story.turns[this.part] ?? LONG;
      const f = Math.min(1, Math.max(0, (this.time - from) / (to - from)));
      this.finger.mesh.position.set((0.07 - 0.5 + 0.86 * f) * 2 * W, (0.5 - (PRINT + 22 - 16 * Math.abs(Math.sin(f * 40))) / PH) * H, 0.014);
    }
    this.glow.x = this.group.position.x;
    this.glow.z = this.group.position.z;
    this.glow.y = this.group.position.y;
    this.glow.intensity = this.group.visible ? 0.5 + 0.35 * this.open : 0;
    return turned;
  }

  dispose() {
    this.finger.dispose();
    for (const m of this.made) m.dispose();
  }
}
