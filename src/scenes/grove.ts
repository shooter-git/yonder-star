import { Color, type Group, Mesh, type Scene } from 'three';
import { growTree, type Limb, treeGeometry } from '../engine/branches.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import type { Lamp } from '../engine/lamps.ts';
import type { Tier } from '../chapters/types.ts';
import { barkMaterial, drops, leaves, TINT, wrap } from './wrapped.ts';

export interface Planted {
  x: number;
  z: number;
  height: number;
  seed: number;
  /** Its lamps' colour; bare if left out. */
  color?: Color;
  tips?: Color;
  spread?: number;
  /** How far out along its branches it's wound, and how finely (m between turns). */
  depth?: number;
  pitch?: number;
  size?: number;
  brightness?: number;
  /** How strongly it lights what's round it. */
  shine?: number;
  /** Leaves still on it (as many as this, on a good machine). */
  leaves?: number;
  /** Tubes of falling light. */
  drops?: number;
  /** Too far off to be drawn whole: only its lamps. */
  far?: boolean;
  cell?: number;
}

/** Trees wound in light, planted wherever they're wanted: their lamps and glow go in with everybody else's. */
export class Grove {
  private readonly bark = barkMaterial(0x6f6058, 1.25);
  private readonly wood: Mesh[] = [];
  private readonly foliage: { limbs: Limb[]; x: number; z: number; turn: number; count: number }[] = [];
  private crown: { mesh: import('three').InstancedMesh; dispose(): void } | null = null;

  constructor(
    private readonly scene: Scene | Group,
    private readonly lamps: Lamp[],
    private readonly glow: GlowLight[],
    private readonly solids: { x: number; z: number; r: number }[],
    private readonly tier: Tier,
  ) {}

  plant(t: Planted) {
    const fine = this.tier === 'low' ? 1.75 : this.tier === 'mid' ? 1.3 : 1;
    const deep = t.far ? 4 : this.tier === 'low' ? 5 : 6;
    const limbs = growTree({ seed: t.seed, height: t.height, spread: t.spread ?? 0.68, depth: deep, trunk: 0.45, bends: 3 });
    if (!t.far) {
      const m = new Mesh(treeGeometry(limbs), this.bark);
      m.position.set(t.x, 0, t.z);
      m.rotation.y = t.seed;
      this.wood.push(m);
      this.scene.add(m);
      this.solids.push({ x: t.x, z: t.z, r: (limbs[0]?.ra ?? 0.4) + 0.35 });
    }
    const turn = t.far ? 0 : t.seed;
    if (t.color) {
      const blue = t.color === TINT.blue;
      const pitch = (t.pitch ?? (t.far ? 0.42 : 0.2)) * fine;
      this.lamps.push(
        ...wrap(limbs, { x: t.x, z: t.z, turn, color: t.color, tips: t.tips, depth: t.depth ?? 4, pitch, gap: pitch * 0.9, size: t.size ?? (t.far ? 0.07 : 0.052), brightness: (t.brightness ?? (blue ? 10 : 6)) * (t.far ? 1 : fine), seed: t.seed, cell: t.cell ?? 0 }),
      );
      const shine = t.shine ?? (blue ? 1.3 : 0.9);
      this.glow.push({ x: t.x, z: t.z, radius: t.height * (t.far ? 1.2 : 0.95), y: 3.4, color: t.color, intensity: shine * (t.far ? 0.45 : 1) });
      if (!t.far) this.glow.push({ x: t.x, z: t.z, radius: t.height * 1.7, y: 6, color: t.color, intensity: shine * 0.45 });
    }
    if (t.drops) this.lamps.push(...drops(limbs, t.x, t.z, t.drops, turn, t.seed + 2).map((l) => ({ ...l, color: new Color(0.65, 0.8, 1), brightness: 7 })));
    if (t.leaves) this.foliage.push({ limbs, x: t.x, z: t.z, turn, count: Math.round(t.leaves * (this.tier === 'low' ? 0.25 : this.tier === 'mid' ? 0.55 : 1)) });
  }

  /** Once they're all in. */
  done() {
    if (!this.foliage.length) return;
    this.crown = leaves(this.foliage, 0x8a5a34);
    this.scene.add(this.crown.mesh);
  }

  dispose() {
    for (const m of this.wood) m.geometry.dispose();
    this.bark.dispose();
    this.crown?.dispose();
  }
}
