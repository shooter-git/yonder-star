import { BoxGeometry, CanvasTexture, Color, Group, LinearFilter, type Material, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import { seeded } from '../engine/branches.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import { Lamps } from '../engine/lamps.ts';
import { glowlit } from '../engine/shared.ts';
import { HIGH, LONG, Pen, type Story, WIDE } from './cartoon.ts';

/** A page (m), and the two of them side by side as they're drawn (its own units). */
const W = 0.42;
const H = 0.58;
const PW = 1024;
const PH = 707;
const INK = '#2b1f36';
/** The picture on them, and the line of print under it. */
const X0 = 22;
const Y0 = 22;
const K = (PW - 2 * X0) / WIDE;
const PRINT = 662;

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
const lit = (map: CanvasTexture, shine: number) =>
  glowlit(new MeshStandardMaterial({ map, color: 0x808080, roughness: 1, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: shine }), { key: 'page', glow: 0.05 });

/**
 * What's on a book's two open pages: its story, moving, with a line of squiggles under it, because that's what
 * print is until you can read. Two pictures of it are kept, the one now and the one before, for while a page
 * is turning. Whichever book is open uses them.
 */
export class Pages {
  readonly now: MeshStandardMaterial;
  readonly before: MeshStandardMaterial;
  readonly pen: Pen;
  private readonly live: HTMLCanvasElement;
  private readonly old: HTMLCanvasElement;
  private readonly maps: CanvasTexture[];
  private shown = '';

  /** `wide`: how many pixels across the two pages are drawn. `still`: a line that keeps to its place. */
  constructor(private readonly wide: number, private readonly still = false) {
    const h = Math.round((wide * PH) / PW);
    this.live = canvas(wide, h);
    this.old = canvas(wide, h);
    this.pen = new Pen(this.live.getContext('2d') as CanvasRenderingContext2D);
    this.maps = [texture(this.live), texture(this.old)];
    this.now = lit(this.maps[0] as CanvasTexture, 0.38);
    this.before = lit(this.maps[1] as CanvasTexture, 0.38);
  }

  /** Keeps what's there as the page that's about to turn. */
  keep() {
    (this.old.getContext('2d') as CanvasRenderingContext2D).drawImage(this.live, 0, 0);
    (this.maps[1] as CanvasTexture).needsUpdate = true;
  }

  /** Draws the story as it is at a moment, if it has changed since: a dozen times a second is plenty. */
  draw(story: Story, t: number, word: number) {
    const key = `${story.title} ${Math.floor(t * 12)} ${this.pen.poked < 0.9 ? this.pen.poked.toFixed(2) : ''} ${word.toFixed(2)}`;
    if (key === this.shown) return;
    this.shown = key;
    const { g } = this.pen;
    g.setTransform(this.wide / PW, 0, 0, this.wide / PW, 0, 0);
    g.lineCap = g.lineJoin = 'round';
    g.globalAlpha = 1;
    g.fillStyle = '#efe1c0';
    g.fillRect(0, 0, PW, PH);
    g.save();
    g.translate(X0, Y0);
    g.scale(K, K);
    // The picture's edges are a little rough, as if it had been painted up to them.
    const rand = seeded(5);
    g.beginPath();
    for (let i = 0; i < 40; i++) g.lineTo((i / 40) * WIDE, rand() * 5);
    for (let i = 0; i < 24; i++) g.lineTo(WIDE - rand() * 5, (i / 24) * HIGH);
    for (let i = 0; i < 40; i++) g.lineTo(WIDE - (i / 40) * WIDE, HIGH - rand() * 5);
    for (let i = 0; i < 24; i++) g.lineTo(rand() * 5, HIGH - (i / 24) * HIGH);
    g.closePath();
    g.clip();
    this.pen.begin(t, this.still);
    story.draw(this.pen, t);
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
    (this.maps[0] as CanvasTexture).needsUpdate = true;
  }

  /** Where the Star is in the picture: across the open book and up it (m, from the middle of it). */
  star(out: Vector3): Vector3 {
    const s = PW / this.wide;
    return out.set(((this.pen.starAt.x * s) / PW - 0.5) * 2 * W, (0.5 - (this.pen.starAt.y * s) / PH) * H, 0.02);
  }

  dispose() {
    this.now.dispose();
    this.before.dispose();
    for (const m of this.maps) m.dispose();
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

  /** Somebody has touched the page. */
  poke() {
    this.pages.pen.poked = 0;
  }

  /** Draws what's on its pages, and moves its paper. True when a page has just begun to turn. */
  update(dt: number): boolean {
    this.hinge.rotation.y = Math.PI * (1 - ease(this.open)) + 0.1 * ease(this.open);
    const { pen } = this.pages;
    pen.poked = Math.min(9, pen.poked + dt);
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
      this.pages.draw(this.story, Math.min(this.time, LONG + 2), this.word);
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
