import { BufferGeometry, Color, DoubleSide, Euler, Float32BufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { type Limb, seeded } from '../engine/branches.ts';
import type { Lamp } from '../engine/lamps.ts';
import { glowlit } from '../engine/shared.ts';

/** The colours the trail's strings come in, as they look at night. */
export const TINT = {
  warm: new Color(1, 0.74, 0.4),
  white: new Color(1, 0.88, 0.68),
  gold: new Color(1, 0.6, 0.16),
  red: new Color(1, 0.05, 0.035),
  green: new Color(0.03, 0.95, 0.3),
  blue: new Color(0.05, 0.16, 1),
  violet: new Color(0.5, 0.07, 1),
  rose: new Color(1, 0.08, 0.46),
  teal: new Color(0.03, 0.75, 0.62),
};

/** Bark, furrowed up and down, for trees you stand beside in the light of their own strings. */
export function barkMaterial(color: number, glow: number): MeshStandardMaterial {
  return glowlit(new MeshStandardMaterial({ color, roughness: 0.95 }), {
    key: 'oak-bark',
    glow,
    fragment: [
      [
        '#include <map_fragment>',
        /* glsl */ `
        {
          vec3 w = vYsWorld;
          float across = w.x * 5.3 + w.z * 6.1;
          float furrow = ysFbmT(vec2(across, w.y * 0.75));
          float fine = ysFbmT(vec2(across * 3.1 + 2.0, w.y * 3.4));
          float moss = ysFbmT(w.xy * 0.6 + w.z * 0.4);
          diffuseColor.rgb *= 0.28 + 1.25 * smoothstep(0.25, 0.75, furrow * 0.65 + fine * 0.35);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.9, 0.75), moss * 0.6);
        }`,
      ],
    ],
  });
}

/**
 * Winds strings of light round a tree, trunk and boughs, out to where the branches get too thin:
 * row over row, as people on ladders do it.
 */
export function wrap(
  limbs: Limb[],
  options: {
    x: number;
    z: number;
    turn?: number;
    color: Color;
    /** Colour toward the ends of the boughs, if another. */
    tips?: Color;
    /** Furthest fork that's wound (0 is the trunk). */
    depth?: number;
    /** Between one turn of the string and the next, and between its lamps (m). */
    pitch?: number;
    gap?: number;
    brightness?: number;
    size?: number;
    /** The group its lamps belong to: one for all, or one for each limb (see `climb`). */
    cell?: number | ((l: Limb) => number);
    seed?: number;
  },
): Lamp[] {
  const rand = seeded(options.seed ?? 5);
  const out: Lamp[] = [];
  const pitch = options.pitch ?? 0.17;
  const gap = options.gap ?? 0.15;
  const up = new Vector3(0, 1, 0);
  const q = new Quaternion();
  const d = new Vector3();
  const v = new Vector3();
  const c = Math.cos(options.turn ?? 0);
  const s = Math.sin(options.turn ?? 0);
  let around = 0;
  for (const l of limbs) {
    if (l.depth > (options.depth ?? 3)) continue;
    const cell = typeof options.cell === 'function' ? options.cell(l) : options.cell;
    d.subVectors(l.b, l.a);
    const long = d.length();
    q.setFromUnitVectors(up, d.normalize());
    // Thin boughs get their turns further apart; past a point the string just runs along them.
    const wide = pitch * (1 + l.depth * 0.45);
    let y = 0;
    while (y < long) {
      const k = y / long;
      const r = l.ra + (l.rb - l.ra) * k + 0.02;
      const turn = Math.hypot(2 * Math.PI * r, wide);
      v.set(Math.cos(around) * r, y, Math.sin(around) * r).applyQuaternion(q).add(l.a);
      const step = gap * (0.85 + rand() * 0.3);
      if (v.y > 0.15)
        out.push({
          at: new Vector3(options.x + v.x * c + v.z * s, v.y, options.z + v.z * c - v.x * s),
          color: l.depth >= 3 && options.tips ? options.tips : options.color,
          size: options.size ?? 0.05,
          brightness: (options.brightness ?? 5) * (0.8 + rand() * 0.4),
          cell,
          own: rand(),
        });
      around += (step / turn) * Math.PI * 2;
      y += (step / turn) * wide;
    }
  }
  return out;
}

/** How far up a tree each limb is, along the wood, from the ground (0) to the furthest twig that's wound (1). */
export function climb(limbs: Limb[], depth: number): (l: Limb) => number {
  const far = new Map<Vector3, number>();
  let most = 0.01;
  for (const l of limbs) {
    const d = (far.get(l.a) ?? 0) + l.a.distanceTo(l.b);
    far.set(l.b, d);
    if (l.depth <= depth) most = Math.max(most, d);
  }
  return (l) => ((far.get(l.a) ?? 0) + (far.get(l.b) ?? 0)) / 2 / most;
}

/** Tubes of falling light, hung from the boughs of a tree. */
export function drops(limbs: Limb[], x: number, z: number, count: number, turn = 0, seed = 3): Lamp[] {
  const rand = seeded(seed);
  const high = limbs.filter((l) => l.depth >= 2 && l.depth <= 4 && l.b.y > 3.6);
  const out: Lamp[] = [];
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  for (let i = 0; i < count && high.length; i++) {
    const l = high[Math.floor(rand() * high.length)] as Limb;
    const own = rand();
    const long = 0.8 + rand() * 0.35;
    for (let k = 0; k < 16; k++)
      out.push({
        at: new Vector3(x + l.b.x * c + l.b.z * s, l.b.y - 0.15 - (k / 15) * long, z + l.b.z * c - l.b.x * s),
        color: TINT.white,
        size: 0.045,
        brightness: 6,
        fall: k / 15,
        own,
      });
  }
  return out;
}

/** A small cone of a fir in one colour, as they stand along the trail. */
export function fir(x: number, z: number, height: number, color: Color, seed = 1, brightness = 5): Lamp[] {
  const rand = seeded(seed + 70);
  const out: Lamp[] = [];
  const n = Math.round(height * 110);
  for (let i = 0; i < n; i++) {
    const k = 1 - Math.sqrt(1 - ((i + 0.5) / n) * 0.985);
    const a = i * 2.39996 + rand() * 0.3;
    const r = (1 - k) * height * 0.27 * (0.86 + rand() * 0.2);
    out.push({ at: new Vector3(x + Math.cos(a) * r, 0.35 + k * (height - 0.35), z + Math.sin(a) * r), color, size: 0.045, brightness: brightness * (0.7 + rand() * 0.6), own: rand() });
  }
  return out;
}

/**
 * The last leaves of the year, holding on in the crowns: brown oak and pecan, taking whatever colour the
 * trees are lit in. One draw call for all the trees of a chapter.
 */
export function leaves(trees: { limbs: Limb[]; x: number; z: number; turn: number; count: number }[], color: number): { mesh: InstancedMesh; dispose(): void } {
  // A leaf, folded a little along its middle.
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0.3, 0.14, 0.42, 0, 0, 0.5, 0, 0, 1, -0.3, 0.14, 0.42], 3));
  geo.setIndex([0, 1, 2, 2, 1, 3, 0, 2, 4, 2, 3, 4]);
  geo.computeVertexNormals();
  const skin = glowlit(new MeshStandardMaterial({ color, roughness: 0.8, side: DoubleSide }), {
    key: 'leaves',
    glow: 1.5,
    vertex: [
      // Each trembles on its stalk.
      ['#include <begin_vertex>', 'vec3 transformed = position;\nfloat ysOwn = fract(instanceMatrix[3].x * 7.13 + instanceMatrix[3].z * 3.71);\ntransformed.y += position.z * 0.22 * sin(uYsTime * (1.4 + ysOwn * 2.2) + ysOwn * 40.0);'],
    ],
  });
  const total = trees.reduce((n, t) => n + t.count, 0);
  const mesh = new InstancedMesh(geo, skin, total);
  const m = new Matrix4();
  const q = new Quaternion();
  const e = new Euler();
  const c = new Color();
  let n = 0;
  for (const t of trees) {
    const rand = seeded(Math.round(t.turn * 7) + 3);
    const deepest = t.limbs.reduce((d, l) => Math.max(d, l.depth), 0);
    const twigs = t.limbs.filter((l) => l.depth >= deepest - 2);
    const cos = Math.cos(t.turn);
    const sin = Math.sin(t.turn);
    // They hang on in clumps: some boughs are full and some are bare.
    const full = twigs.map((l) => Math.sin(l.a.x * 1.7 + t.turn) + Math.sin(l.a.z * 2.1) + Math.sin(l.a.y * 1.3) + rand() * 0.9 > 0.15);
    const kept = twigs.filter((_, i) => full[i]);
    for (let i = 0; i < t.count && kept.length; i++) {
      const l = kept[Math.floor(rand() * kept.length)] as Limb;
      const p = l.a.clone().lerp(l.b, rand()).add(new Vector3(rand() - 0.5, rand() - 0.6, rand() - 0.5).multiplyScalar(0.42));
      const s = 0.1 + rand() * 0.11;
      q.setFromEuler(e.set(rand() * 2.4 + 0.2, rand() * 6.28, rand() * 1.4 - 0.7));
      mesh.setMatrixAt(n, m.compose(new Vector3(t.x + p.x * cos + p.z * sin, p.y, t.z + p.z * cos - p.x * sin), q, new Vector3(s, s, s)));
      mesh.setColorAt(n, c.setScalar(0.6 + rand() * 0.7));
      n++;
    }
  }
  mesh.count = n;
  mesh.frustumCulled = false;
  return {
    mesh,
    dispose() {
      geo.dispose();
      skin.dispose();
      mesh.dispose();
    },
  };
}
