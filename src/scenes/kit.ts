import { BoxGeometry, type BufferGeometry, Color, CylinderGeometry, Euler, Float32BufferAttribute, Group, type Material, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GlowLight } from '../engine/glowfield.ts';
import type { Lamp } from '../engine/lamps.ts';
import { glowlit } from '../engine/shared.ts';

/** Where a part sits, and how it's turned and stretched. */
export interface Place {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

/** Painted things: each part brings its own colour. */
export const paint = (roughness = 0.6, glow = 1.1, metalness = 0) =>
  glowlit(new MeshStandardMaterial({ vertexColors: true, roughness, metalness }), { key: 'kit', glow });

/** Snow lying on things: soft, a little blue in its shadows, with small glints that come and go. */
export const snowy = () =>
  glowlit(new MeshStandardMaterial({ color: 0xe6ecfb, roughness: 0.92 }), {
    key: 'kit-snow',
    glow: 1.15,
    fragment: [
      [
        '#include <emissivemap_fragment>',
        /* glsl */ `
        {
          totalEmissiveRadiance += diffuseColor.rgb * vec3(0.018, 0.024, 0.052);
          vec3 grain = floor(vYsWorld * 60.0);
          float g = ysHash12(grain.xy + grain.z * 17.3);
          totalEmissiveRadiance += vec3(0.7, 0.85, 1.1) * step(0.985, g) * (0.12 + 0.5 * pow(0.5 + 0.5 * sin(dot(cameraPosition, vec3(9.0, 7.0, 11.0)) + g * 900.0), 6.0));
        }`,
      ],
    ],
  });

/**
 * For building something out of many painted parts: they're gathered by material and drawn together.
 * Its own axes: x across, y up, z toward whoever's looking.
 */
export class Kit {
  readonly group = new Group();
  readonly lamps: Lamp[] = [];
  readonly glow: GlowLight[] = [];
  private readonly bins = new Map<Material, BufferGeometry[]>();
  private readonly made: { dispose(): void }[] = [];
  readonly paint: MeshStandardMaterial;

  constructor(position: Vector3, yaw: number, roughness = 0.6) {
    this.group.position.copy(position);
    this.group.rotation.y = yaw;
    this.group.updateMatrixWorld(true);
    this.paint = this.keep(paint(roughness));
  }

  keep<T extends { dispose(): void }>(x: T): T {
    this.made.push(x);
    return x;
  }

  /** A place on it, in the world. */
  at(x: number, y: number, z: number): Vector3 {
    return this.group.localToWorld(new Vector3(x, y, z));
  }

  /** Adds a part. `into`: a moving group of its own, rather than the whole. */
  part(geo: BufferGeometry, color: number, place: Place = {}, material: Material = this.paint, into?: Group): this {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    g.applyMatrix4(
      new Matrix4().compose(
        new Vector3(place.x ?? 0, place.y ?? 0, place.z ?? 0),
        new Quaternion().setFromEuler(new Euler(place.rx ?? 0, place.ry ?? 0, place.rz ?? 0, 'YXZ')),
        new Vector3(place.sx ?? 1, place.sy ?? 1, place.sz ?? 1),
      ),
    );
    const c = new Color(color);
    const n = g.attributes.position!.count;
    const cs = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) cs.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new Float32BufferAttribute(cs, 3));
    if (into) {
      const mesh = new Mesh(this.keep(g), material);
      into.add(mesh);
      return this;
    }
    const bin = this.bins.get(material);
    if (bin) bin.push(g);
    else this.bins.set(material, [g]);
    return this;
  }

  box(w: number, h: number, d: number, color: number, place: Place = {}, material?: Material, into?: Group): this {
    return this.part(new BoxGeometry(w, h, d), color, place, material, into);
  }

  round(w: number, h: number, d: number, r: number, color: number, place: Place = {}, material?: Material, into?: Group): this {
    return this.part(new RoundedBoxGeometry(w, h, d, 3, r), color, place, material, into);
  }

  rod(r0: number, r1: number, h: number, color: number, place: Place = {}, sides = 14, material?: Material, into?: Group): this {
    return this.part(new CylinderGeometry(r1, r0, h, sides), color, place, material, into);
  }

  /** A string of bulbs from point to point (its own axes). */
  string(points: [number, number, number][], gap: number, colors: Color[], options: { size?: number; brightness?: number; cell?: number; sag?: number } = {}): this {
    let k = 0;
    for (let i = 0; i + 1 < points.length; i++) {
      const a = new Vector3(...(points[i] as [number, number, number]));
      const b = new Vector3(...(points[i + 1] as [number, number, number]));
      const n = Math.max(1, Math.round(a.distanceTo(b) / gap));
      for (let j = 0; j < n; j++) {
        const f = j / n;
        const p = a.clone().lerp(b, f);
        p.y -= (options.sag ?? 0) * 4 * f * (1 - f);
        const color = colors[k % colors.length] as Color;
        this.lamps.push({ at: this.at(p.x, p.y, p.z), color, size: options.size ?? 0.05, brightness: options.brightness ?? 5, cell: options.cell ?? 0, own: (k * 0.618) % 1 });
        k++;
      }
    }
    return this;
  }

  /** Light it throws on the ground and on whatever's near. */
  shine(x: number, y: number, z: number, radius: number, color: Color, intensity: number): this {
    const p = this.at(x, y, z);
    this.glow.push({ x: p.x, z: p.z, radius, y, color, intensity });
    return this;
  }

  /** Draws everything gathered so far. */
  done(): this {
    for (const [material, list] of this.bins) {
      const geo = this.keep(mergeGeometries(list));
      for (const g of list) g.dispose();
      const mesh = new Mesh(geo, material);
      this.group.add(mesh);
    }
    this.bins.clear();
    return this;
  }

  dispose() {
    for (const m of this.made) m.dispose();
  }
}
