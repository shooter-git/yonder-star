import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial, Vector2 } from 'three';
import { type GroundMask, WASH } from '../engine/ground.ts';
import { Path } from '../engine/rig.ts';
import { glowlit } from '../engine/shared.ts';

/** From the middle of the road to the foot of its curb (m): two cars could just about pass. */
export const HALF_ROAD = 3.2;
/** How high the curb is, and how wide the strip of concrete at its foot (m). */
const HIGH = 0.15;
const GUTTER = 0.34;
/** How strongly the lights round about colour it (see `ground`'s `wash`). */
export const ROAD_WASH = 1.7;
/** How round the corners are where the road opens onto the grass (m). */
const CORNER = 2.6;

/**
 * The curb in section, from the gutter up its face, over its rounded top and down the back: how far out
 * from its foot (m), how high (of its height), which way it faces (out, up), and how far round it that is
 * (0–1 the gutter, 1–2 the face, 2–3 the top, on to 4 the back).
 */
const SECTION: [number, number, number, number, number][] = [
  [-GUTTER, -0.03, 0, 1, 0],
  [0, 0, 0, 1, 1],
  [0, 0, -0.97, 0.24, 1],
  [0.022, 0.74, -0.95, 0.31, 1.75],
  [0.042, 0.92, -0.62, 0.78, 2],
  [0.078, 1, -0.12, 0.99, 2.2],
  [0.155, 1, 0.1, 0.99, 2.7],
  [0.188, 0.9, 0.62, 0.78, 3],
  [0.2, -0.3, 1, 0.1, 4],
];

const concrete = () =>
  glowlit(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.96 }), {
    key: 'curb-concrete',
    glow: 1,
    vertexPars: 'attribute vec3 aRun;\nvarying vec3 vRun;',
    vertex: [['#include <begin_vertex>', '#include <begin_vertex>\nvRun = aRun;']],
    fragmentPars: `varying vec3 vRun;\n${WASH}`,
    fragment: [
      ['#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        reflectedLight.directDiffuse = ysDry(reflectedLight.directDiffuse);
        reflectedLight.indirectDiffuse = ysDry(reflectedLight.indirectDiffuse) + diffuseColor.rgb * ysWash(vYsWorld) * ${ROAD_WASH.toFixed(2)};`],
      [
        '#include <map_fragment>',
        /* glsl */ `
        {
          float along = vRun.x;
          float round = vRun.y;
          float blotch = ysFbmT(vYsWorld.xz * 0.9);
          float grit = ysFbmT(vYsWorld.xz * 9.0 + vYsWorld.y * 5.0);
          vec3 c = vec3(0.46, 0.4, 0.33) * (0.6 + 0.5 * blotch + 0.3 * grit);
          // Poured a length at a time, each its own shade, with a gap between.
          float cell = floor(along / 3.0);
          c *= 0.88 + 0.24 * ysHash12(vec2(cell, 7.0));
          float gap = min(fract(along / 3.0), 1.0 - fract(along / 3.0)) * 3.0;
          float soft = max(fwidth(along), 0.004);
          c *= mix(1.0, smoothstep(0.004, 0.012 + soft, gap), 0.72 * smoothstep(0.35, 0.05, soft));
          // Its face is scuffed and stained, darkest where it meets the gutter; so's the seam with the road.
          float face = smoothstep(0.96, 1.02, round) * smoothstep(2.05, 1.6, round);
          float stain = ysFbmT(vec2(along * 0.7, round * 1.5));
          c *= mix(1.0, mix(0.26, 0.62, smoothstep(1.0, 1.9, round)) * (0.6 + 0.8 * stain), face);
          c *= mix(0.35, 1.0, smoothstep(0.0, 0.1, round));
          c *= mix(1.0, 0.62, smoothstep(0.62, 0.98, round) * step(round, 1.0));
          // Painted red where nobody's to stop; and scuffed, and painted again.
          float paint = step(0.5, vRun.z) * smoothstep(1.0, 1.06, round);
          float worn = smoothstep(0.62, 0.8, ysFbmT(vec2(along * 2.3, round * 2.0) + 3.0) + 0.12 * smoothstep(2.4, 2.0, abs(round - 2.1) + 1.9));
          vec3 red = vec3(0.4, 0.052, 0.032) * (0.7 + 0.45 * blotch + 0.25 * grit) * mix(0.62, 1.0, smoothstep(1.0, 1.9, round));
          c = mix(c, red, paint * (1.0 - 0.75 * worn));
          diffuseColor.rgb = c;
        }`,
      ],
    ],
  });

/** Somewhere the road widens on one side, for people to stand: how far that reaches (a point in it), and how long it is (m). */
export interface Bay {
  at: [number, number];
  long: number;
}

/**
 * A park road: dry, grey and narrow, with a concrete curb down each side and a strip of gutter at its
 * foot. Where it begins (or ends) on the grass its corners are rounded, its curbs sink into the ground,
 * and a band of concrete lies flush across it, so there's nothing to step over. Between two places
 * (`painted`) its curbs are painted red.
 */
export class Road {
  /** Its middle. */
  readonly way: Path;
  private readonly left: Vector2[] = [];
  private readonly right: Vector2[] = [];
  /** How much of its height the curb has, at each point. */
  private readonly rise: number[] = [];
  /** Whether it's painted, at each point. */
  private readonly paint: number[] = [];
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly run: number[] = [];
  private readonly index: number[] = [];

  constructor(points: [number, number][], options: { half?: number; opens?: 'start' | 'end'; bays?: Bay[]; painted?: [[number, number], [number, number]] } = {}) {
    const half = options.half ?? HALF_ROAD;
    this.way = new Path(points, half * 2);
    const bays = (options.bays ?? []).map((b) => ({ ...b, ...this.way.nearest(new Vector2(...b.at)) }));
    const wide = (s: number, side: number) => {
      let w = half;
      for (const b of bays) {
        if (Math.sign(b.lateral) !== side) continue;
        const f = Math.min(1, Math.max(0, (b.long / 2 - Math.abs(s - b.s)) / 4.5));
        w += (Math.abs(b.lateral) - half) * f * f * (3 - 2 * f);
      }
      return w;
    };
    const p = new Vector2();
    const t = new Vector2();
    const place = (s: number, off: number) => {
      this.way.at(s, p, t);
      return new Vector2(p.x - t.y * off, p.y + t.x * off);
    };
    const [red0, red1] = options.painted ? options.painted.map((q) => this.way.nearest(new Vector2(...q)).s) as [number, number] : [1, 0];
    const add = (s: number, extra: number, rise: number) => {
      this.paint.push(s >= red0 && s <= red1 ? 1 : 0);
      this.left.push(place(s, -wide(s, -1) - extra));
      this.right.push(place(s, wide(s, 1) + extra));
      this.rise.push(rise);
    };
    const long = this.way.length;
    const from = options.opens === 'start' ? CORNER : 0;
    const to = options.opens === 'end' ? long - CORNER : long;
    const corner = (k: number) => {
      const a = (k / 12) * (Math.PI / 2);
      return [CORNER * (1 - Math.sin(a)), CORNER * (1 - Math.cos(a)), Math.min(1, (12 - k) / 9)] as const;
    };
    if (options.opens === 'start') for (let k = 12; k > 0; k--) { const [s, out, rise] = corner(k); add(s, out, rise); }
    const n = Math.ceil((to - from) / 0.5);
    for (let i = 0; i <= n; i++) add(from + ((to - from) * i) / n, 0, 1);
    if (options.opens === 'end') for (let k = 1; k <= 12; k++) { const [s, out, rise] = corner(k); add(long - s, out, rise); }

    this.lay(this.left, -1, this.rise);
    this.lay(this.right, 1, this.rise);
    // The band across its mouth.
    if (options.opens) {
      const i = options.opens === 'start' ? 0 : this.left.length - 1;
      const a = this.left[i] as Vector2;
      const b = this.right[i] as Vector2;
      const across = Array.from({ length: 13 }, (_, k) => a.clone().lerp(b, k / 12));
      this.lay(across, options.opens === 'start' ? 1 : -1, across.map(() => 0));
    }
  }

  /** Lays a length of curb with its foot along `line`, its back toward `side` (−1 left of the way it runs, 1 right). */
  private lay(line: Vector2[], side: number, rise: number[]) {
    const first = this.position.length / 3;
    const S = SECTION.length;
    let along = 0;
    line.forEach((q, i) => {
      const a = line[Math.max(0, i - 1)] as Vector2;
      const b = line[Math.min(line.length - 1, i + 1)] as Vector2;
      const d = b.clone().sub(a).normalize();
      const ox = -d.y * side;
      const oz = d.x * side;
      if (i) along += q.distanceTo(line[i - 1] as Vector2);
      const h = rise[i] as number;
      const red = line === this.left || line === this.right ? (this.paint[i] as number) : 0;
      for (const [out, up, nx, ny, round] of SECTION) {
        this.position.push(q.x + ox * out, round === 4 ? -0.03 : 0.014 + up * HIGH * h, q.y + oz * out);
        const u = 1 - h + ny * h;
        const m = Math.hypot(nx * h, u) || 1;
        this.normal.push((ox * nx * h) / m, u / m, (oz * nx * h) / m);
        // (lying flush it's all one flat band: no face to be in shadow)
        this.run.push(along, h > 0.05 ? round : 0.12 + (out + GUTTER) * 0.9, red);
      }
      if (!i) return;
      for (let k = 0; k + 1 < S; k++) {
        if (k === 1) continue;
        const v = first + (i - 1) * S + k;
        const [w0, w1] = side > 0 ? [v + 1, v + S] : [v + S, v + 1];
        this.index.push(v, w0, w1, v + S + 1, w1, w0);
      }
    });
  }

  /** Lays its asphalt (red, in the ground's mask). */
  pave(mask: GroundMask) {
    mask.fill([...this.left, ...[...this.right].reverse()].map((q) => [q.x, q.y]), 'r', 1);
  }

  /** Its curbs, both sides. */
  curbs(): Mesh {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    geo.setAttribute('normal', new Float32BufferAttribute(this.normal, 3));
    geo.setAttribute('aRun', new Float32BufferAttribute(this.run, 3));
    geo.setIndex(this.index);
    const mesh = new Mesh(geo, concrete());
    mesh.name = 'curbs';
    return mesh;
  }
}
