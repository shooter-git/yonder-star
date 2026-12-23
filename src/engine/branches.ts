import { BufferGeometry, Float32BufferAttribute, Quaternion, Vector3 } from 'three';

/** One tapering length of wood. */
export interface Limb {
  a: Vector3;
  b: Vector3;
  ra: number;
  rb: number;
  /** 0 is the trunk. */
  depth: number;
}

/** The same numbers every time for the same seed. */
export function seeded(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/**
 * A bare winter tree, grown from a seed: a short trunk that forks low and spreads wide, as the
 * park's oaks, pecans and elms do, each fork thinner and more crooked than the last.
 */
export function growTree(options: {
  seed: number;
  height: number;
  spread?: number;
  depth?: number;
  /** How long the trunk is before it forks (1 as most are; 0.3 for one that divides near the ground). */
  trunk?: number;
  /** How many bends each limb has on its way (2 if left out). */
  bends?: number;
}): Limb[] {
  const rand = seeded(options.seed);
  const limbs: Limb[] = [];
  const spread = options.spread ?? 0.62;
  const most = options.depth ?? 6;
  const up = new Vector3(0, 1, 0);
  const grow = (from: Vector3, dir: Vector3, long: number, thick: number, depth: number) => {
    // Each limb bends a little on its way.
    let at = from.clone();
    const d = dir.clone();
    const parts = depth === 0 ? 3 : (options.bends ?? 2);
    let r = thick;
    for (let i = 0; i < parts; i++) {
      d.add(new Vector3(rand() - 0.5, (rand() - 0.42) * 0.7, rand() - 0.5).multiplyScalar(depth === 0 ? 0.14 : 0.34 * Math.sqrt(2 / parts))).normalize();
      const to = at.clone().addScaledVector(d, long / parts);
      const thinner = r * (depth === 0 ? 0.9 : 0.64 ** (1 / parts));
      limbs.push({ a: at, b: to, ra: r, rb: thinner, depth });
      at = to;
      r = thinner;
    }
    if (depth >= most || r < 0.004) return;
    const forks = depth === 0 ? 3 + Math.floor(rand() * 2) : rand() < 0.35 ? 3 : 2;
    const twist = rand() * Math.PI * 2;
    for (let k = 0; k < forks; k++) {
      const side = new Vector3(1, 0, 0).applyAxisAngle(up, twist + (k / forks) * Math.PI * 2 + (rand() - 0.5) * 0.7);
      const lean = new Quaternion().setFromUnitVectors(up, d);
      side.applyQuaternion(lean);
      const angle = spread * (0.65 + rand() * 0.7) * (depth === 0 ? 1.15 : 1);
      const out = d.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle));
      out.y += 0.07;
      grow(at, out.normalize(), (depth === 0 ? 1.05 : long) * (depth === 0 ? 1 : 0.7 + rand() * 0.18), r * (depth === 0 ? 0.62 : 0.66), depth + 1);
    }
  };
  grow(new Vector3(0, -0.1, 0), new Vector3(0, 1, 0), options.trunk ?? 1, 0.115, 0);
  const tall = limbs.reduce((m, l) => Math.max(m, l.b.y), 0);
  const k = options.height / tall;
  for (const p of new Set(limbs.flatMap((l) => [l.a, l.b]))) p.multiplyScalar(k);
  for (const l of limbs) {
    l.ra *= k;
    l.rb *= k;
  }
  return limbs;
}

/** The wood itself: a thin tapering prism for each limb, fewer sides the finer it is. */
export function treeGeometry(limbs: Limb[]): BufferGeometry {
  const p: number[] = [];
  const n: number[] = [];
  const index: number[] = [];
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const v = new Vector3();
  for (const l of limbs) {
    const sides = l.depth === 0 ? 9 : l.depth < 3 ? 6 : 3;
    q.setFromUnitVectors(up, v.subVectors(l.b, l.a).normalize());
    const first = p.length / 3;
    for (const [c, r] of [
      [l.a, l.ra],
      [l.b, l.rb],
    ] as [Vector3, number][])
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        v.set(Math.cos(a), 0, Math.sin(a)).applyQuaternion(q);
        n.push(v.x, v.y, v.z);
        p.push(c.x + v.x * r, c.y + v.y * r, c.z + v.z * r);
      }
    for (let i = 0; i < sides; i++) {
      const a = first + i;
      const b = a + sides + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(p, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(n, 3));
  geo.setIndex(index);
  return geo;
}
