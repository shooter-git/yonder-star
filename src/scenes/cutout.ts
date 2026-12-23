import {
  Box2,
  type BufferGeometry,
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { seeded } from '../engine/branches.ts';
import { type Lamp, Lamps } from '../engine/lamps.ts';
import { glowlit } from '../engine/shared.ts';
import { TINT } from './wrapped.ts';

/** One piece of a painted wooden figure, drawn in centimetres with y down, as on a page. */
export interface Piece {
  /** Its outline (an SVG path). */
  d: string;
  /** Its colour, and what's painted on it. */
  color: string;
  paint?: (g: CanvasRenderingContext2D) => void;
  /** Where it sits on the figure, and what it turns about (cm). */
  at?: [number, number];
  /** How far in front of the figure's middle (cm). */
  z?: number;
  thick?: number;
  /** Bulbs along its edge: how far apart (cm). None if left out. */
  bulbs?: number;
  bulb?: Color;
}

const PX = 2.6;

/**
 * A figure cut from boards and painted, with a string of bulbs round its edge and a floodlight in the
 * grass in front of it, the way the trail's own makers do it. Pieces can be moved: each hangs on a
 * group of its own.
 */
export class Cutout {
  readonly group = new Group();
  readonly parts: Group[] = [];
  /** 0 asleep, 1 awake: the floodlight and the bulbs come up. */
  readonly lit = { value: 0 };
  private readonly strings: Lamps[] = [];
  private readonly made: { dispose(): void }[] = [];

  constructor(pieces: Piece[], scale = 1, seed = 1) {
    const rand = seeded(seed);
    const loader = new SVGLoader();
    for (const p of pieces) {
      const shapes = loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${p.d}"/></svg>`).paths.flatMap((q) => SVGLoader.createShapes(q));
      const box = new Box2();
      for (const s of shapes) for (const v of s.getPoints(16)) box.expandByPoint(v);
      const w = box.max.x - box.min.x;
      const h = box.max.y - box.min.y;
      const px = Math.min(PX, 1000 / Math.max(w, h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(4, Math.ceil(w * px));
      canvas.height = Math.max(4, Math.ceil(h * px));
      const g = canvas.getContext('2d') as CanvasRenderingContext2D;
      g.scale(px, px);
      g.translate(-box.min.x, -box.min.y);
      g.fillStyle = p.color;
      g.fillRect(box.min.x - 1, box.min.y - 1, w + 2, h + 2);
      // Laid on with a wide brush: streaks, a lighter top, a darker foot.
      const c = new Color(p.color);
      for (let i = 0; i < (w * h) / 42; i++) {
        const l = 0.72 + rand() * 0.6;
        g.strokeStyle = `rgba(${[c.r, c.g, c.b].map((v) => Math.round(255 * Math.min(1, Math.sqrt(v) * l))).join(',')},0.16)`;
        g.lineWidth = 1.5 + rand() * 4;
        const x = box.min.x + rand() * w;
        const y = box.min.y + rand() * h;
        const a = Math.sin(x * 0.02) * 0.5 + (rand() - 0.5) * 0.5;
        const long = 6 + rand() * 18;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + Math.cos(a) * long * 0.5, y + Math.sin(a) * long * 0.5 + (rand() - 0.5) * 4, x + Math.cos(a) * long, y + Math.sin(a) * long);
        g.stroke();
      }
      const shade = g.createLinearGradient(0, box.min.y, 0, box.max.y);
      shade.addColorStop(0, 'rgba(255,255,235,0.16)');
      shade.addColorStop(0.45, 'rgba(255,255,255,0)');
      shade.addColorStop(1, 'rgba(20,0,50,0.3)');
      g.fillStyle = shade;
      g.fillRect(box.min.x, box.min.y, w, h);
      g.lineCap = g.lineJoin = 'round';
      p.paint?.(g);
      // An inked edge, thicker in some places than others.
      const path = new Path2D(p.d);
      g.strokeStyle = 'rgba(28,12,34,0.82)';
      g.lineWidth = Math.min(5, 1.6 + Math.max(w, h) * 0.02);
      g.stroke(path);
      g.strokeStyle = 'rgba(255,248,225,0.2)';
      g.lineWidth = 1.1;
      g.save();
      g.translate(0.9, 2.6);
      g.stroke(path);
      g.restore();

      const map = new CanvasTexture(canvas);
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 8;
      const thick = p.thick ?? 5;
      const geo = new ExtrudeGeometry(shapes, { depth: thick, bevelEnabled: true, bevelSize: 0.6, bevelThickness: 0.6, bevelSegments: 1, curveSegments: 16 });
      const pos = geo.getAttribute('position');
      const uv = geo.getAttribute('uv');
      for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - box.min.x) / w, 1 - (pos.getY(i) - box.min.y) / h);
      // From the page to the world: metres, y up (which turns the faces over: put them back).
      const k = scale / 100;
      geo.scale(k, -k, k);
      flip(geo);
      geo.computeVertexNormals();
      const face = glowlit(new MeshStandardMaterial({ map, roughness: 0.7 }), {
        key: 'cutout',
        glow: 0.8,
        uniforms: { uLit: this.lit },
        fragmentPars: 'uniform float uLit;',
        fragment: [
          [
            '#include <emissivemap_fragment>',
            // Its own floodlight, down in the grass in front of it: brightest at the feet.
            '{ float up = max(0.0, vYsWorld.y - 0.1); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.68) * (0.05 + uLit * (0.3 + 0.75 * exp(-up * 0.55))); }',
          ],
        ],
      });
      const wood = glowlit(new MeshStandardMaterial({ color: new Color(p.color).lerp(new Color(0x5a4230), 0.55).multiplyScalar(0.6), roughness: 0.9 }), { key: 'cutout-edge', glow: 0.8 });
      const mesh = new Mesh(geo, [face, wood]);
      const part = new Group();
      const [ax, ay] = p.at ?? [0, 0];
      part.position.set(ax * k, -ay * k, (p.z ?? 0) * k);
      part.add(mesh);
      this.group.add(part);
      this.parts.push(part);
      this.made.push(geo, face, wood, map);

      if (p.bulbs) {
        const lamps: Lamp[] = [];
        for (const s of shapes) {
          const pts = s.getSpacedPoints(Math.max(6, Math.round(s.getLength() / p.bulbs)));
          for (const v of pts) if (v.y * k < 9) lamps.push({ at: new Vector3(v.x * k, -v.y * k, (thick + 2.5) * k), color: p.bulb ?? TINT.white, size: 0.045, brightness: 5.5, own: rand() });
        }
        const string = new Lamps(lamps);
        part.add(string.mesh);
        this.strings.push(string);
      }
    }
  }

  /** How awake it is: its flood and its bulbs. */
  wake(level: number, flash = 0) {
    this.lit.value = level;
    for (const s of this.strings) s.set(0, 0.1 + 0.9 * level, flash);
  }

  dispose() {
    for (const x of this.made) x.dispose();
    for (const s of this.strings) s.dispose();
  }
}

/** Reverses every triangle (after a mirroring). */
function flip(geo: BufferGeometry) {
  for (const name of ['position', 'uv']) {
    const a = geo.getAttribute(name);
    const n = a.itemSize;
    const v = a.array as Float32Array;
    for (let i = 0; i < a.count; i += 3)
      for (let j = 0; j < n; j++) {
        const t = v[(i + 1) * n + j] as number;
        v[(i + 1) * n + j] = v[(i + 2) * n + j] as number;
        v[(i + 2) * n + j] = t;
      }
  }
}

/** A round outline: an ellipse as an SVG path. */
export const oval = (x: number, y: number, rx: number, ry = rx) => `M ${x - rx} ${y} A ${rx} ${ry} 0 1 1 ${x + rx} ${y} A ${rx} ${ry} 0 1 1 ${x - rx} ${y} Z`;

/** Paints an eye: shut (a sleepy curve) or open. */
export function eye(g: CanvasRenderingContext2D, x: number, y: number, r: number, open: boolean, look = new Vector2(0.25, 0.1)) {
  if (!open) {
    g.strokeStyle = '#24121f';
    g.lineWidth = r * 0.34;
    g.beginPath();
    g.arc(x, y - r * 0.35, r, 0.25, Math.PI - 0.25);
    g.stroke();
    return;
  }
  g.fillStyle = '#fffaf0';
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
  g.strokeStyle = '#24121f';
  g.lineWidth = r * 0.16;
  g.stroke();
  g.fillStyle = '#24121f';
  g.beginPath();
  g.arc(x + look.x * r, y + look.y * r, r * 0.55, 0, 7);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(x + look.x * r - r * 0.18, y + look.y * r - r * 0.2, r * 0.18, 0, 7);
  g.fill();
}
