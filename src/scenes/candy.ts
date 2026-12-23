import {
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Path as ShapePath,
  Quaternion,
  RepeatWrapping,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { seeded } from '../engine/branches.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import type { Lamp } from '../engine/lamps.ts';
import { NOISE } from '../engine/glsl.ts';
import { glowlit, shared } from '../engine/shared.ts';
import { TINT } from './wrapped.ts';

const RED = '#d0121d';
const CREAM = '#fff4e6';

/** Sugar: glossy, and a little lit from inside, as things made of it are when a lamp stands behind them. */
export function sugar(options: { color?: number; map?: CanvasTexture; inner?: number; roughness?: number; sparkle?: boolean } = {}): MeshStandardMaterial {
  const inner = (options.inner ?? 0.3).toFixed(3);
  return glowlit(new MeshStandardMaterial({ color: options.color ?? 0xffffff, map: options.map ?? null, roughness: options.roughness ?? 0.25 }), {
    key: `sugar:${inner}:${options.map ? 1 : 0}:${options.sparkle ? 1 : 0}`,
    glow: 1,
    fragment: [
      [
        '#include <emissivemap_fragment>',
        /* glsl */ `
        {
          float edge = 1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0);
          totalEmissiveRadiance += diffuseColor.rgb * ${inner} * (0.75 + 0.9 * edge * edge);
          ${
            options.sparkle
              ? `vec3 grain = floor(vYsWorld * 95.0);
          float g = ysHash12(grain.xy + grain.z * 17.3);
          totalEmissiveRadiance += (vec3(0.5) + diffuseColor.rgb) * step(0.93, g) * (0.18 + 0.5 * step(0.985, g) * (0.5 + 0.5 * sin(dot(cameraPosition, vec3(9.0, 7.0, 11.0)) + g * 900.0)));`
              : ''
          }
        }`,
      ],
    ],
  });
}

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d') as CanvasRenderingContext2D);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Stripes that wind round a stick, one turn to a tile. */
function stripes(repeat: number, colors: [string, string, string] = [RED, CREAM, '#e64b50']) {
  const t = canvas(256, 256, (g) => {
    g.fillStyle = colors[1];
    g.fillRect(0, 0, 256, 256);
    for (const [at, wide, c] of [[0, 104, colors[0]], [142, 16, colors[2]], [178, 16, colors[2]]] as [number, number, string][])
      for (let k = -1; k < 2; k++) {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(at + k * 256, 0);
        g.lineTo(at + wide + k * 256, 0);
        g.lineTo(at + wide + (k + 1) * 256, 256);
        g.lineTo(at + (k + 1) * 256, 256);
        g.fill();
      }
  });
  t.repeat.set(repeat, 1);
  return t;
}

/** The face of a peppermint: a pinwheel of curved wedges. */
function pinwheel(blades: number, a: string, b: string) {
  return canvas(512, 512, (g) => {
    g.fillStyle = b;
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = a;
    for (let i = 0; i < blades; i++) {
      const at = (i / blades) * Math.PI * 2;
      const edge = (r: number, o: number) => {
        const turn = at + o + (r / 256) ** 1.2 * 1.15;
        return [256 + Math.cos(turn) * r, 256 + Math.sin(turn) * r] as const;
      };
      g.beginPath();
      for (let r = 0; r <= 262; r += 8) g.lineTo(...edge(r, 0));
      for (let r = 262; r >= 0; r -= 8) g.lineTo(...edge(r, Math.PI / blades));
      g.fill();
    }
    const s = g.createRadialGradient(256, 256, 120, 256, 256, 256);
    s.addColorStop(0, 'rgba(255,255,255,0.12)');
    s.addColorStop(0.75, 'rgba(255,255,255,0)');
    s.addColorStop(1, 'rgba(90,0,20,0.28)');
    g.fillStyle = s;
    g.fillRect(0, 0, 512, 512);
  });
}

/** A round sweet, edges softened, painted flat across both faces. */
function disc(r: number, thick: number) {
  const pts: Vector2[] = [new Vector2(0, -thick / 2)];
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * Math.PI;
    pts.push(new Vector2(r - thick / 2 + Math.cos(a) * (thick / 2), Math.sin(a) * (thick / 2)));
  }
  pts.push(new Vector2(0, thick / 2));
  const geo = new LatheGeometry(pts, 48);
  geo.rotateX(Math.PI / 2);
  const p = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / (2 * r), 0.5 + p.getY(i) / (2 * r));
  return geo;
}

/** A cane: a straight stick with a crook at the top. */
function crook(height: number, bend: number, thick: number, segments = 72) {
  const pts: Vector3[] = [];
  const straight = height - bend;
  for (let i = 0; i <= 6; i++) pts.push(new Vector3(0, (straight * i) / 6, 0));
  for (let i = 1; i <= 9; i++) {
    const a = Math.PI - (i / 9) * Math.PI * 1.12;
    pts.push(new Vector3(bend + Math.cos(a) * bend, straight + Math.sin(a) * bend, 0));
  }
  return new TubeGeometry(new CatmullRomCurve3(pts), segments, thick, 14, false);
}

export interface Sweet {
  at: Vector3;
  r: number;
}

/**
 * The lane's sweets: an arch of two great canes, a hedge of smaller ones, lollipops, gumdrops that
 * ring, peppermints that spin (one of them rolls), and the lamps that pick them all out.
 */
export class Sweets {
  readonly group = new Group();
  readonly lamps: Lamp[] = [];
  readonly glow: GlowLight[] = [];
  readonly gumdrops: Sweet[] = [];
  readonly mints: (Sweet & { mesh: Mesh; spin: number; turn: number })[] = [];
  /** The one that rolls down the lane. */
  readonly wheel: Mesh;
  private readonly drops: InstancedMesh;
  private readonly dropColors: Color[] = [];
  private readonly rung: number[] = [];
  private readonly made: { dispose(): void }[] = [];

  /** `at(s, off, y)`: a place beside the way. */
  constructor(at: (s: number, off: number, y: number) => Vector3, arch: number, from: number, to: number) {
    const rand = seeded(24);
    const keep = <T extends { dispose(): void }>(x: T) => {
      this.made.push(x);
      return x;
    };
    const m = new Matrix4();
    const q = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const facing = (s: number) => {
      const a = at(s, 0, 0);
      const b = at(s + 0.5, 0, 0);
      return Math.atan2(-(b.z - a.z), b.x - a.x);
    };

    // The arch: two canes as tall as a house leaning in until their crooks meet, tied with a bow of lamps.
    const great = keep(crook(6.4, 2.32, 0.27, 120));
    const greatSkin = keep(sugar({ map: keep(stripes(9)), inner: 0.34 }));
    for (const e of [-1, 1]) {
      const cane = new Mesh(great, greatSkin);
      cane.position.copy(at(arch, e * 4.72, 0));
      cane.rotation.y = facing(arch) + (e < 0 ? -Math.PI / 2 : Math.PI / 2);
      this.group.add(cane);
      this.glow.push({ x: cane.position.x, z: cane.position.z, radius: 5.5, y: 2.6, color: new Color(1, 0.34, 0.3), intensity: 0.75 });
      // Lamps wound along the stripe.
      for (let i = 0; i < 150; i++) {
        const y = 0.25 + (i / 150) * 3.75;
        const a = (i / 150) * 9 * Math.PI * 2 * 0.62;
        this.lamps.push({ at: at(arch + Math.sin(a) * 0.3, e * 4.72 + Math.cos(a) * 0.3, y), color: TINT.white, size: 0.04, brightness: 5, own: rand() });
      }
    }
    const swirl = keep(pinwheel(8, RED, CREAM));
    const green = keep(pinwheel(8, '#1c9a4a', CREAM));
    const mintSkin = keep(sugar({ map: swirl, inner: 0.42 }));
    const greenSkin = keep(sugar({ map: green, inner: 0.42 }));
    const mint = (s: number, off: number, y: number, r: number, skin: MeshStandardMaterial, square = true) => {
      const mesh = new Mesh(keep(disc(r, r * 0.42)), skin);
      const p = at(s, off, y);
      mesh.position.copy(p);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.y = facing(s) - Math.PI / 2 + (square ? 0 : -Math.sign(off) * 0.75);
      this.group.add(mesh);
      this.mints.push({ at: p, r, mesh, spin: 0, turn: rand() * 6 });
      const n = Math.round(r * 42);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const side = new Vector3(Math.cos(a) * (r + 0.05), Math.sin(a) * (r + 0.05), 0).applyAxisAngle(up, mesh.rotation.y);
        this.lamps.push({ at: p.clone().add(side), color: TINT.white, size: 0.04, brightness: 5.5, own: rand() });
      }
      return mesh;
    };
    mint(arch - 0.05, 0, 6.35, 0.82, mintSkin);
    mint(arch - 0.05, -1.35, 6.05, 0.42, greenSkin);
    mint(arch - 0.05, 1.35, 6.05, 0.42, greenSkin);
    // Swags of lamps from the middle to each side.
    for (const e of [-1, 1])
      for (const [low, c] of [[0.5, TINT.warm], [0.95, TINT.red]] as const)
        for (let i = 0; i <= 26; i++) {
          const f = i / 26;
          this.lamps.push({ at: at(arch - 0.32, e * (0.7 + f * 3.9), 5.75 - low * Math.sin(f * Math.PI) - f * 1.25), color: c, size: 0.05, brightness: 6, own: rand() });
        }

    // A hedge of canes down both sides, back to back.
    const small = keep(crook(1.55, 0.27, 0.062, 40));
    const smallSkin = keep(sugar({ map: keep(stripes(7)), inner: 0.4 }));
    const places: Matrix4[] = [];
    for (let s = from; s < to; s += 2.1)
      for (const e of [-1, 1])
        for (const k of [0, 1]) {
          q.setFromAxisAngle(up, facing(s) + (k ? Math.PI : 0));
          places.push(m.clone().compose(at(s + (k ? -0.09 : 0.09), e * 4.55, 0), q, new Vector3(1, 1, 1)));
        }
    const hedge = new InstancedMesh(small, smallSkin, places.length);
    places.forEach((p, i) => hedge.setMatrixAt(i, p));
    hedge.frustumCulled = false;
    this.group.add(hedge);
    // A string of coloured lamps looped from cane to cane.
    const loop = [TINT.red, TINT.gold, TINT.green, TINT.rose, TINT.white];
    for (let s = from; s < to - 2.1; s += 2.1)
      for (const e of [-1, 1])
        for (let i = 0; i < 9; i++) {
          const f = i / 9;
          this.lamps.push({ at: at(s + f * 2.1, e * 4.55, 1.2 - 0.36 * Math.sin(f * Math.PI)), color: loop[(i + Math.round(s)) % 5] as Color, size: 0.055, brightness: 5, own: rand() });
        }

    // Lollipops standing behind them.
    const stick = keep(new CylinderGeometry(0.045, 0.045, 1, 10));
    const white = keep(sugar({ color: 0xfff6ea, inner: 0.2 }));
    const skins = [mintSkin, greenSkin, keep(sugar({ map: keep(pinwheel(6, '#f07a1c', '#ffe48a')), inner: 0.42 })), keep(sugar({ map: keep(pinwheel(7, '#d63a9a', '#ffd3ea')), inner: 0.42 })), keep(sugar({ map: keep(pinwheel(6, '#2a7fd6', '#d8f0ff')), inner: 0.42 }))];
    let k = 0;
    for (let s = from + 3; s < to - 2; s += 5.2)
      for (const e of [-1, 1]) {
        const y = 2.15 + rand() * 1.2;
        const off = e * (6 + rand() * 1.1);
        const skin = skins[k++ % skins.length] as MeshStandardMaterial;
        mint(s + rand() * 1.5, off, y, 0.55 + rand() * 0.2, skin, false);
        const last = this.mints[this.mints.length - 1] as (typeof this.mints)[number];
        const pole = new Mesh(stick, white);
        pole.scale.y = y;
        pole.position.set(last.at.x, y / 2, last.at.z);
        this.group.add(pole);
        this.glow.push({ x: last.at.x, z: last.at.z, radius: 3.6, y: 1.8, color: [new Color(1, 0.3, 0.28), new Color(0.2, 1, 0.45), new Color(1, 0.6, 0.15), new Color(1, 0.25, 0.65), new Color(0.2, 0.5, 1)][(k - 1) % 5] as Color, intensity: 0.42 });
      }

    // Gumdrops along the kerb, in ten sizes, ten notes.
    const dome = keep(new LatheGeometry([[0, 0], [0.5, 0], [0.53, 0.06], [0.5, 0.3], [0.42, 0.62], [0.27, 0.83], [0.1, 0.92], [0, 0.93]].map(([x, y]) => new Vector2(x, y)), 28));
    const hues = [0xe2202c, 0xf08a1c, 0xf6cc2e, 0x2fae4c, 0x2f7be0, 0x8c3fd1, 0xe23f95, 0x20b4a8, 0xf2ecdf, 0xd0402a];
    const spots: [number, number][] = [];
    for (let i = 0; i < 20; i++) spots.push([from + 4 + ((i % 10) * (to - from - 8)) / 9 + (i > 9 ? 1.4 : 0), i > 9 ? 3.85 : -3.85]);
    this.drops = new InstancedMesh(dome, keep(sugar({ inner: 0.34, roughness: 0.55, sparkle: true })), spots.length);
    spots.forEach(([s, off], i) => {
      const r = 0.62 - (i % 10) * 0.028;
      const p = at(s, off, 0);
      this.gumdrops.push({ at: p.clone().setY(r * 0.45), r });
      this.drops.setMatrixAt(i, m.compose(p, q.identity(), new Vector3(r, r, r)));
      const c = new Color(hues[(i * 3) % 10]);
      this.dropColors.push(c);
      this.rung.push(0);
      this.drops.setColorAt(i, c);
      this.glow.push({ x: p.x, z: p.z, radius: 1.9, y: 0.4, color: c, intensity: 0.35 });
    });
    this.drops.frustumCulled = false;
    this.group.add(this.drops);

    this.wheel = new Mesh(keep(disc(0.62, 0.3)), mintSkin);
    this.wheel.rotation.order = 'YXZ';
    this.wheel.position.copy(at(arch + 3, -2.2, 0.62));
    this.wheel.rotation.y = facing(arch);
    this.group.add(this.wheel);
  }

  /** Rings a gumdrop: it squashes, springs back and shines. */
  ring(i: number) {
    this.rung[i] = 1;
  }

  update(dt: number) {
    const m = new Matrix4();
    const q = new Quaternion();
    let moved = false;
    this.rung.forEach((v, i) => {
      if (v <= 0) return;
      const left = Math.max(0, v - dt * 1.1);
      this.rung[i] = left;
      const g = this.gumdrops[i] as Sweet;
      const s = Math.sin((1 - left) * 26) * left * left * 0.2;
      m.compose(new Vector3(g.at.x, 0, g.at.z), q, new Vector3(g.r * (1 + s * 0.6), g.r * (1 - s), g.r * (1 + s * 0.6)));
      this.drops.setMatrixAt(i, m);
      this.drops.setColorAt(i, new Color().copy(this.dropColors[i] as Color).multiplyScalar(1 + 2.4 * left * left));
      moved = true;
    });
    if (moved) {
      this.drops.instanceMatrix.needsUpdate = true;
      if (this.drops.instanceColor) this.drops.instanceColor.needsUpdate = true;
    }
    for (const w of this.mints) {
      w.turn += (0.12 + w.spin) * dt;
      w.spin *= Math.exp(-dt * 0.55);
      w.mesh.rotation.z = -w.turn;
    }
  }

  dispose() {
    for (const x of this.made) x.dispose();
  }
}

/**
 * The gingerbread gatehouse: a gable right across the road, iced along every edge, tiled in gumdrops,
 * with a round frosted window either side. Something is moving behind the left one.
 */
export class Gingerbread {
  readonly group = new Group();
  readonly lamps: Lamp[] = [];
  readonly glow: GlowLight[] = [];
  /** The window something can be stuck behind (world). */
  readonly window = new Vector3();
  private readonly pane: ShaderMaterial;
  private readonly made: { dispose(): void }[] = [];

  constructor(position: Vector3, heading: number) {
    const rand = seeded(9);
    const keep = <T extends { dispose(): void }>(x: T) => {
      this.made.push(x);
      return x;
    };
    const add = (geo: BufferGeometry, mat: MeshStandardMaterial, x = 0, y = 0, z = 0) => {
      const mesh = new Mesh(keep(geo), mat);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      return mesh;
    };
    const biscuit = keep(
      glowlit(new MeshStandardMaterial({ color: 0xa65a24, roughness: 0.85 }), {
        key: 'biscuit',
        glow: 1.15,
        fragment: [
          [
            '#include <map_fragment>',
            /* glsl */ `
            {
              vec2 g = vec2(vYsWorld.x + vYsWorld.z * 1.3, vYsWorld.y);
              float crumb = ysFbmT(g * 5.2);
              float baked = ysFbmT(g * 0.7 + 3.0);
              diffuseColor.rgb *= mix(0.62, 1.22, crumb * 0.5 + baked * 0.5);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.075, 0.025), smoothstep(0.7, 0.78, ysFbmT(g * 9.0)) * 0.5);
            }`,
          ],
        ],
      }),
    );
    const icing = keep(sugar({ color: 0xfff8f0, inner: 0.24, roughness: 0.38 }));
    // Local axes: x across the road, y up, z back along the way you came from.
    const W = 6.6;
    const E = 4.1;
    const R = 7.7;
    const D = 4.4;
    const front = new Shape();
    front.moveTo(-W, 0);
    front.lineTo(-W, E);
    front.lineTo(0, R);
    front.lineTo(W, E);
    front.lineTo(W, 0);
    front.lineTo(3.95, 0);
    front.lineTo(3.95, 2.3);
    front.absarc(0, 2.3, 3.95, 0, Math.PI, false);
    front.lineTo(-3.95, 0);
    front.closePath();
    for (const e of [-1, 1]) {
      const hole = new ShapePath();
      hole.absarc(e * 5.3, 2.55, 0.62, 0, Math.PI * 2, true);
      front.holes.push(hole);
    }
    for (const z of [0, -D]) add(new ExtrudeGeometry(front, { depth: 0.34, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 40 }), biscuit, 0, 0, z);
    // Its two lodges: outer and inner walls.
    for (const e of [-1, 1]) for (const x of [W - 0.15, 4.05]) add(new RoundedBoxGeometry(0.28, x > 5 ? E : 5.3, D - 0.1, 2, 0.04), biscuit, e * x, (x > 5 ? E : 5.3) / 2, -D / 2 + 0.2);

    // The roof: two slabs, gumdrops for tiles.
    const pitch = Math.atan2(R - E, W);
    const slope = Math.hypot(R - E, W) + 0.75;
    const tiles: [Matrix4, Color][] = [];
    const m = new Matrix4();
    const q = new Quaternion();
    const pastel = [0xf25b6a, 0xf9a03f, 0xf7d64a, 0x62c370, 0x59a7f0, 0xb27be8, 0xf48cc4];
    for (const e of [-1, 1]) {
      const slab = add(new RoundedBoxGeometry(slope, 0.2, D + 1.3, 2, 0.06), icing);
      const mid = new Vector3((e * W) / 2 + e * 0.2, (R + E) / 2 + 0.02, -D / 2 + 0.17);
      slab.position.copy(mid);
      slab.rotation.z = -e * pitch;
      q.setFromAxisAngle(new Vector3(0, 0, 1), -e * pitch);
      for (let i = 0; i < 13; i++)
        for (let j = 0; j < 9; j++) {
          const p = new Vector3((i - 6) * (slope / 13.4), 0.1, (j - 4 + (i % 2) * 0.5 - 0.25) * ((D + 1) / 9)).applyQuaternion(q).add(mid);
          tiles.push([m.clone().compose(p, q, new Vector3(0.21, 0.19, 0.21)), new Color(pastel[(i * 2 + j * 3) % 7]).multiplyScalar(0.85 + rand() * 0.3)]);
        }
    }
    const roof = new InstancedMesh(keep(new SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), keep(sugar({ inner: 0.26, roughness: 0.5, sparkle: true })), tiles.length);
    tiles.forEach(([mat, c], i) => {
      roof.setMatrixAt(i, mat);
      roof.setColorAt(i, c);
    });
    roof.frustumCulled = false;
    this.group.add(roof);

    // Icing: piped in loops along the gable and round the arch, hanging off the eaves in drips.
    const bead = keep(new SphereGeometry(1, 12, 10));
    const blobs: Matrix4[] = [];
    const blob = (x: number, y: number, z: number, sx: number, sy = sx, sz = sx) => blobs.push(m.clone().compose(new Vector3(x, y, z), q.identity(), new Vector3(sx, sy, sz)));
    for (const z of [0.42, -D - 0.12]) {
      for (const e of [-1, 1])
        for (let i = 0; i < 34; i++) {
          const f = i / 33;
          const x = e * f * (W + 0.55);
          const y = R - (f * (W + 0.55) * (R - E)) / W + 0.02;
          blob(x, y, z, 0.17, 0.16, 0.13);
          const drip = 0.2 + 0.3 * Math.abs(Math.sin(i * 2.3)) + 0.12 * rand();
          blob(x, y - drip * 0.8, z, 0.09, drip * 0.75, 0.08);
          if (i % 2 && z > 0) this.lamps.push({ at: new Vector3(x, y - drip * 1.6, z + 0.06), color: TINT.white, size: 0.06, brightness: 7, own: rand() });
        }
      for (let i = 0; i <= 44; i++) {
        const a = (i / 44) * Math.PI;
        blob(Math.cos(a) * 4.1, 2.3 + Math.sin(a) * 4.1, z, 0.13);
        if (z > 0) this.lamps.push({ at: new Vector3(Math.cos(a) * 3.86, 2.3 + Math.sin(a) * 3.86, z + 0.08), color: i % 2 ? TINT.red : TINT.white, size: 0.06, brightness: 6.5, own: rand() });
      }
      for (const e of [-1, 1]) for (let i = 0; i < 14; i++) blob(e * 4.1, 0.15 + i * 0.16, z, 0.12);
    }
    const piped = new InstancedMesh(bead, icing, blobs.length);
    blobs.forEach((b, i) => piped.setMatrixAt(i, b));
    piped.frustumCulled = false;
    this.group.add(piped);

    // Peppermints: a great one in the gable, small ones either side.
    const swirl = keep(sugar({ map: keep(pinwheel(8, RED, CREAM)), inner: 0.45 }));
    const big = add(disc(0.95, 0.34), swirl, 0, 6.35 - 0.36, 0.45);
    big.scale.setScalar(0.62);
    for (const [x, y, r] of [[-3.2, 5.25, 0.34], [3.2, 5.25, 0.34], [-5.3, 1.15, 0.4], [5.3, 1.15, 0.4]] as const) add(disc(r, 0.2), swirl, x, y - (y > 3 ? 0.35 : 0), 0.42);
    // Piped by hand: scallops under the gable, buttons up the middle, hearts over the windows.
    for (const e of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const x = e * (1.35 + i * 0.62);
        const top = R - ((Math.abs(x) + 0.31) * (R - E)) / W - 0.62;
        const loop = Array.from({ length: 9 }, (_, k) => new Vector3(x + (k / 8 - 0.5) * 0.6, top - Math.sin((k / 8) * Math.PI) * 0.2 - e * (k / 8 - 0.5) * 0.6 * ((R - E) / W), 0.4));
        if (Math.hypot(x, top - 2.5) > 4.45) add(new TubeGeometry(new CatmullRomCurve3(loop), 12, 0.035, 8), icing);
      }
      const heart = Array.from({ length: 25 }, (_, k) => {
        const a = (k / 24) * Math.PI * 2;
        return new Vector3(e * 5.3 + 0.0125 * 16 * Math.sin(a) ** 3, 3.72 + 0.0125 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)), 0.4);
      });
      add(new TubeGeometry(new CatmullRomCurve3(heart), 48, 0.03, 8), icing);
      for (let i = 0; i < 4; i++) add(new SphereGeometry(0.11, 16, 10), keep(sugar({ color: pastel[(i + (e > 0 ? 3 : 0)) % 7], inner: 0.4, sparkle: true })), e * 5.3 + (i - 1.5) * 0.36, 0.42, 0.4);
    }
    // Candy pillars at the arch's feet.
    const striped = keep(sugar({ map: keep(stripes(1)), inner: 0.36 }));
    for (const e of [-1, 1])
      for (const x of [4.5, 6.45]) {
        const pts = Array.from({ length: 9 }, (_, i) => new Vector3(e * x, (i / 8) * (x > 5 ? E - 0.15 : 3.1), 0.52));
        const tube = new TubeGeometry(new CatmullRomCurve3(pts), 40, 0.13, 14);
        const uv = tube.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 5);
        add(tube, striped);
      }

    // The windows, frosted, with icing rims.
    this.pane = keep(
      new ShaderMaterial({
        uniforms: { uAt: { value: new Vector3() }, uTime: shared.uYsTime },
        vertexShader: 'varying vec2 vP; void main() { vP = position.xy / 0.64; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform vec3 uAt;   // where something is pressing against the glass, and how brightly it shines
          uniform float uTime;
          varying vec2 vP;
          ${NOISE}
          void main() {
            // Feathers of frost, thick at the rim, thin where the warmth inside has worn them.
            float r = length(vP);
            float a = atan(vP.y, vP.x);
            float fern = ysFbm(vec2(a * 3.0 + ysFbm(vP * 5.0) * 2.2, r * 7.0)) * 0.6 + ysFbm(vP * 13.0) * 0.4;
            float ice = smoothstep(0.25, 1.05, r + (fern - 0.5) * 0.9);
            vec3 room = vec3(1.0, 0.5, 0.2) * (0.28 + 0.2 * (1.0 - r)) * (0.75 + 0.5 * vP.y);
            vec3 col = mix(room, vec3(0.5, 0.56, 0.72) * (0.25 + 0.5 * fern), ice * 0.75);
            // The light pressed up to it: a star smeared by the glass, lighting the frost round it.
            vec2 d = vP - uAt.xy * 0.62 + (vec2(ysFbm(vP * 9.0), ysFbm(vP * 9.0 + 7.0)) - 0.5) * 0.16;
            float l = length(d);
            float k = cos((atan(d.y, d.x) - 1.5708 + 0.3 * sin(uTime * 3.0)) * 5.0) * 0.5 + 0.5;
            float body = smoothstep(mix(0.16, 0.52, k * k), 0.04, l);
            col += uAt.z * (vec3(1.0, 0.74, 0.4) * (body * 3.4 + 0.75 * exp(-l * 3.2)) + vec3(1.0, 0.9, 0.7) * exp(-l * l * 60.0) * 5.0) * (0.75 + 0.6 * fern);
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    );
    for (const e of [-1, 1]) {
      add(new TorusGeometry(0.66, 0.1, 12, 40), icing, e * 5.3, 2.55, 0.38);
      for (const turn of [0, Math.PI / 2]) {
        const bar = add(new CylinderGeometry(0.035, 0.035, 1.24, 8), icing, e * 5.3, 2.55, 0.34);
        bar.rotation.z = turn;
      }
      const glass = new Mesh(keep(new CircleGeometry(0.64, 40)), e < 0 ? this.pane : keep(this.pane.clone()));
      if (e > 0) (glass.material as ShaderMaterial).uniforms = { uAt: { value: new Vector3() }, uTime: shared.uYsTime };
      glass.position.set(e * 5.3, 2.55, 0.2);
      this.group.add(glass);
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        this.lamps.push({ at: new Vector3(e * 5.3 + Math.cos(a) * 0.84, 2.55 + Math.sin(a) * 0.84, 0.46), color: i % 3 ? TINT.white : TINT.green, size: 0.05, brightness: 6, own: rand() });
      }
    }

    this.group.position.copy(position);
    this.group.rotation.y = heading;
    this.group.updateMatrixWorld(true);
    for (const l of this.lamps) l.at.applyMatrix4(this.group.matrixWorld);
    this.group.localToWorld(this.window.set(-5.3, 2.55, 0.5));
    for (const [x, z, r, i] of [[-4.6, 1.4, 6, 0.95], [4.6, 1.4, 6, 0.95], [0, 1.2, 7.5, 0.7], [0, -2.2, 5.5, 0.85], [0, -6, 7, 0.6]] as const) {
      const p = this.group.localToWorld(new Vector3(x, 0, z));
      this.glow.push({ x: p.x, z: p.z, radius: r, y: 3.2, color: new Color(1, 0.6, 0.3), intensity: i });
    }
  }

  /** What's pressed against the left window: how bright, and where (−1…1 across and up). */
  trapped(level: number, x: number, y: number) {
    (this.pane.uniforms.uAt!.value as Vector3).set(x, y, level);
  }

  dispose() {
    for (const x of this.made) x.dispose();
  }
}

/** Coloured globes hung high in the trees, like planets. */
export function globes(places: { at: Vector3; r: number; color: Color; from: number }[]): { group: Group; lamps: Lamp[]; dispose(): void } {
  const group = new Group();
  const geo = new SphereGeometry(1, 24, 16);
  const skin = glowlit(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }), {
    key: 'globe',
    glow: 0.4,
    fragment: [
      [
        '#include <emissivemap_fragment>',
        /* glsl */ `
        {
          float facing = clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0);
          float bands = ysFbmT(vec2(vYsWorld.y * 3.1, vYsWorld.x * 0.7 + vYsWorld.z * 0.7));
          totalEmissiveRadiance += diffuseColor.rgb * (0.55 + 1.5 * facing * facing) * (0.7 + 0.6 * bands) * 1.5;
          diffuseColor.rgb *= 0.2;
        }`,
      ],
    ],
  });
  const mesh = new InstancedMesh(geo, skin, places.length);
  const wire = new CylinderGeometry(0.008, 0.008, 1, 4);
  const line = new MeshStandardMaterial({ color: 0x15131a });
  const wires = new InstancedMesh(wire, line, places.length);
  const m = new Matrix4();
  const q = new Quaternion();
  const lamps: Lamp[] = [];
  places.forEach((p, i) => {
    mesh.setMatrixAt(i, m.compose(p.at, q, new Vector3(p.r, p.r, p.r)));
    mesh.setColorAt(i, p.color);
    const long = Math.max(0.1, p.from - p.at.y);
    wires.setMatrixAt(i, m.compose(new Vector3(p.at.x, p.at.y + long / 2, p.at.z), q, new Vector3(1, long, 1)));
    lamps.push({ at: p.at, color: p.color, size: p.r * 3.1, brightness: 0.55 });
  });
  mesh.frustumCulled = wires.frustumCulled = false;
  group.add(mesh, wires);
  return {
    group,
    lamps,
    dispose() {
      for (const x of [geo, skin, wire, line]) x.dispose();
    },
  };
}
