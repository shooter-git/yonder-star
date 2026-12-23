import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { type Bulb, Bulbs } from '../engine/bulbs.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import type { Lamp } from '../engine/lamps.ts';
import { glowlit } from '../engine/shared.ts';
import { figures } from './figures.ts';

/**
 * The tree made of nothing but light: a steel tower 47 metres tall, and 39 strings of lamps let
 * down from its top to a ring of poles, 81 to a string, their colours winding round it in a spiral.
 * It stands at the middle of the world (0, 0); the light on top is where the Star lives.
 */
export const STRINGS = 39;
export const PER_STRING = 81;
export const TOP = 47.2;
const FOOT_RADIUS = 18.5;
const FOOT_HEIGHT = 5;
const HEAD_RADIUS = 0.95;
const HEAD_HEIGHT = 45.6;
const SAG = 1.7;
const POLE_RADIUS = 21;
const POLES = 19;
const POLE_HEIGHT = 4.3;

const LAMPS = [
  { color: new Color(0.025, 0.07, 1), brightness: 7.4 },
  { color: new Color(1, 0.3, 0.02), brightness: 3.6 },
  { color: new Color(0.01, 0.72, 0.17), brightness: 2.9 },
  { color: new Color(0.06, 0.05, 1), brightness: 7.4 },
  { color: new Color(1, 0.025, 0.02), brightness: 4 },
  { color: new Color(1, 0.56, 0.14), brightness: 4 },
];

/** A place on the tree's skin: `u` from its top (0) to its foot (1), at an angle round it. */
export function onTree(u: number, angle: number, out = new Vector3()): Vector3 {
  const r = HEAD_RADIUS + (FOOT_RADIUS - HEAD_RADIUS) * u;
  const y = HEAD_HEIGHT + (FOOT_HEIGHT - HEAD_HEIGHT) * u - SAG * 4 * u * (1 - u);
  return out.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
}

function strings(): Bulb[] {
  const bulbs: Bulb[] = [];
  for (let s = 0; s < STRINGS; s++) {
    const angle = (s / STRINGS) * Math.PI * 2;
    for (let i = 0; i < PER_STRING; i++) {
      const u = (i + 0.5) / PER_STRING;
      const lamp = LAMPS[(i + s * 2) % LAMPS.length] as (typeof LAMPS)[number];
      bulbs.push({ position: onTree(u, angle), color: lamp.color, size: 0.115, brightness: lamp.brightness * Math.min(1, 0.35 + u * 1.7) });
    }
  }
  return bulbs;
}

/** The same tree from a long way off, standing at (x, z): one lamp in `every`, big enough to be seen. Nothing on top. */
export function treeFarOff(x: number, z: number, every: number, cell = 0): Lamp[] {
  return strings()
    .filter((_, i) => i % every === 0)
    .map((b, i) => ({ at: b.position.clone().add(new Vector3(x, 0, z)), color: b.color, size: 0.5, brightness: b.brightness * 2.6, cell, own: (i * 0.618) % 1 }));
}

/** The star on top: two five-pointed stars of frosted lamps, one inside the other. */
function crown(): Bulb[] {
  const bulbs: Bulb[] = [];
  const white = new Color(1, 0.83, 0.56);
  for (const [radius, count, turn] of [
    [1.5, 90, 0],
    [0.95, 60, 0.6],
  ] as [number, number, number][]) {
    const corners = Array.from({ length: 10 }, (_, k) => {
      const a = Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 ? radius * 0.42 : radius;
      return [Math.cos(a) * r, Math.sin(a) * r] as const;
    });
    for (let i = 0; i < count; i++) {
      const f = (i / count) * 10;
      const k = Math.floor(f);
      const [x0, y0] = corners[k] as readonly [number, number];
      const [x1, y1] = corners[(k + 1) % 10] as readonly [number, number];
      const x = x0 + (x1 - x0) * (f - k);
      const y = y0 + (y1 - y0) * (f - k);
      // Facing the field to the west, where people come from.
      bulbs.push({ position: new Vector3(x * Math.sin(turn), TOP + 0.4 + y, x * Math.cos(turn)), color: white, size: 0.12, brightness: 9 });
    }
  }
  return bulbs;
}

/** Struts between pairs of points, as one instanced mesh. */
export function struts(pairs: [Vector3, Vector3, number][], material: MeshStandardMaterial): InstancedMesh {
  const geo = new CylinderGeometry(1, 1, 1, 5, 1, true);
  const mesh = new InstancedMesh(geo, material, pairs.length);
  const up = new Vector3(0, 1, 0);
  const m = new Matrix4();
  const q = new Quaternion();
  const d = new Vector3();
  pairs.forEach(([a, b, r], i) => {
    d.subVectors(b, a);
    const long = d.length();
    q.setFromUnitVectors(up, d.normalize());
    m.compose(new Vector3().addVectors(a, b).multiplyScalar(0.5), q, new Vector3(r, long, r));
    mesh.setMatrixAt(i, m);
  });
  mesh.frustumCulled = false;
  return mesh;
}

/** Fades the steel out in a fine scatter of pixels: turning fast, or lost in the kaleidoscope. */
const GHOST: [string, string] = [
  '#include <dithering_fragment>',
  /* glsl */ `#include <dithering_fragment>
  if (uGhost > 0.001 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < uGhost) discard;`,
];

export class LightTree {
  readonly group = new Group();
  readonly bulbs: Bulbs;
  readonly crown: Bulbs;
  /** The light it throws on the ground. */
  readonly glow: GlowLight[] = [];
  private readonly ghost = { value: 0 };

  constructor(segments: number, make = figures) {
    this.bulbs = new Bulbs(strings(), { segments });
    this.bulbs.setFigures(make(STRINGS, PER_STRING), PER_STRING);
    this.crown = new Bulbs(crown(), { segments: 2 });
    this.group.add(this.bulbs.mesh, this.crown.mesh, this.tower(), this.poles(), this.wires());

    // Under the canopy everything is violet, bluer toward the edge, with the other colours showing
    // where the strings come down.
    const violet = new Color(0.42, 0.13, 1);
    const blue = new Color(0.2, 0.13, 1);
    for (const [r, n, reach, strength] of [
      [0, 1, 14, 0.75],
      [8, 7, 10, 0.6],
      [16.5, 14, 10, 0.6],
    ] as [number, number, number, number][])
      for (let i = 0; i < n; i++) {
        const a = ((i + r) / n) * Math.PI * 2;
        this.glow.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: 3.2, radius: reach, color: r > 10 ? blue : violet, intensity: strength });
      }
    for (let i = 0; i < STRINGS; i += 2) {
      const a = (i / STRINGS) * Math.PI * 2;
      const lamp = LAMPS[(i * 5) % LAMPS.length] as (typeof LAMPS)[number];
      this.glow.push({ x: Math.cos(a) * 19, z: Math.sin(a) * 19, y: 3, radius: 4.2, color: lamp.color, intensity: 0.5 });
    }
  }

  /** How far the steel has faded (0 solid, 1 gone). */
  set faded(v: number) {
    this.ghost.value = v;
    const show = v < 0.99;
    for (const o of this.group.children) if (o !== this.bulbs.mesh && o !== this.crown.mesh) o.visible = show;
  }

  private steel(color: number, key: string, lit: number) {
    return glowlit(new MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.35 }), {
      key,
      glow: 0.5,
      uniforms: { uGhost: this.ghost },
      fragmentPars: 'uniform float uGhost;',
      fragment: [
        [
          '#include <emissivemap_fragment>',
          // Lit all the way up by the lamps round it, brightest where they crowd together.
          /* glsl */ `#include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(0.16, 0.09, 0.42), vec3(0.42, 0.24, 0.6), smoothstep(10.0, 46.0, vYsWorld.y)) * ${lit.toFixed(2)}
            * (0.55 + 0.45 * abs(normal.x));`,
        ],
        GHOST,
      ],
    });
  }

  private tower() {
    const side = 1.75;
    const r = side / Math.sqrt(3);
    const legs = [0, 1, 2].map((k) => {
      const a = (k / 3) * Math.PI * 2 + 0.5;
      return new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
    });
    const pairs: [Vector3, Vector3, number][] = [];
    const bay = 1.55;
    const bays = Math.floor(TOP / bay);
    const at = (k: number, y: number) => (legs[k % 3] as Vector3).clone().setY(y);
    for (let k = 0; k < 3; k++) {
      pairs.push([at(k, 0), at(k, bays * bay), 0.055]);
      for (let i = 0; i < bays; i++) {
        const flip = (i + k) % 2;
        pairs.push([at(k + flip, i * bay), at(k + 1 - flip, (i + 1) * bay), 0.02]);
        pairs.push([at(k, (i + 1) * bay), at(k + 1, (i + 1) * bay), 0.02]);
      }
    }
    return struts(pairs, this.steel(0x8f8c9e, 'tower', 0.55));
  }

  private poles() {
    const pairs: [Vector3, Vector3, number][] = [];
    for (let i = 0; i < POLES; i++) {
      const a = ((i + 0.5) / POLES) * Math.PI * 2;
      const x = Math.cos(a);
      const z = Math.sin(a);
      // Each leans out a little against the pull of the strings.
      pairs.push([new Vector3(x * POLE_RADIUS, -0.2, z * POLE_RADIUS), new Vector3(x * (POLE_RADIUS + 0.35), POLE_HEIGHT, z * (POLE_RADIUS + 0.35)), 0.15]);
    }
    return struts(pairs, this.steel(0x4a4766, 'pole', 0.12));
  }

  /** The cables: string ends out to the poles, and a ring joining the poles' tops. */
  private wires() {
    const p: number[] = [];
    const pole = (i: number) => {
      const a = ((i + 0.5) / POLES) * Math.PI * 2;
      return new Vector3(Math.cos(a) * (POLE_RADIUS + 0.35), POLE_HEIGHT, Math.sin(a) * (POLE_RADIUS + 0.35));
    };
    for (let i = 0; i < POLES; i++) p.push(...pole(i).toArray(), ...pole(i + 1).toArray());
    for (let s = 0; s < STRINGS; s++) {
      const a = (s / STRINGS) * Math.PI * 2;
      p.push(...onTree(1, a).toArray(), ...pole(Math.round((s / STRINGS) * POLES - 0.5)).toArray());
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(p, 3));
    const lines = new LineSegments(geo, new LineBasicMaterial({ color: new Color(0.02, 0.018, 0.05) }));
    lines.frustumCulled = false;
    return lines;
  }

  dispose() {
    this.bulbs.dispose();
    this.crown.dispose();
    this.group.traverse((o) => {
      const m = o as InstancedMesh;
      m.geometry?.dispose();
      if (m.material && !Array.isArray(m.material)) m.material.dispose();
      m.dispose?.();
    });
  }
}
