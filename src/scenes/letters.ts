import { BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, Vector3 } from 'three';
import { glowlit } from '../engine/shared.ts';
import { Kit, snowy } from './kit.ts';
import { TINT } from './wrapped.ts';
import { drift } from './workshop.ts';

const W = 5.6;
const D = 4.6;
const POST = 2.65;
const PEAK = 4.9;
const RED = 0xc0161c;
const CREAM = 0xf6ead6;

/** Striped canvas, lit from under it. */
function stripes(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 16;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#c9252a' : '#fff2dd';
    g.fillRect(i * 64, 0, 64, 16);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/**
 * The letter tent: a striped canvas roof, a desk with paper on it, and out in front a red mailbox bigger
 * than you'd expect, with its flag down. A letter goes in; the box swallows, the flag goes up, and a small
 * light climbs out and hangs itself along the front of the tent with the others you've sent.
 */
export class LetterTent {
  readonly kit: Kit;
  /** The slot (world). */
  readonly slot: Vector3;
  private readonly box = new Group();
  private readonly flag = new Group();
  private readonly envelope = new Group();
  private readonly from = new Vector3();
  private posted = -1;
  private up = 0;
  /** Where each letter hangs. */
  private readonly hooks: Vector3[] = [];

  constructor(position: Vector3, yaw: number, cell: number) {
    const kit = (this.kit = new Kit(position, yaw, 0.7));
    const snow = kit.keep(snowy());
    // The roof: four curved sides to a peak, over a scalloped edge.
    const canvas = kit.keep(glowlit(new MeshStandardMaterial({ map: kit.keep(stripes()), roughness: 0.85, side: 2 }), {
      key: 'canvas',
      glow: 1.3,
      fragment: [['#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.5, 0.33, 0.17) * (0.35 + 0.65 * smoothstep(4.9, 2.6, vYsWorld.y));']],
    }));
    const p: number[] = [];
    const uv: number[] = [];
    const curve = (f: number) => POST + (PEAK - POST) * (0.36 * f + 0.64 * f ** 2.6);
    for (let side = 0; side < 4; side++) {
      const a = (side * Math.PI) / 2;
      const [hw, hd] = side % 2 ? [D / 2, W / 2] : [W / 2, D / 2];
      const put = (f: number, u: number) => {
        const x = (u * 2 - 1) * hw * (1 - f);
        const z = hd * (1 - f);
        p.push(x * Math.cos(a) + z * Math.sin(a), curve(f), -x * Math.sin(a) + z * Math.cos(a));
        uv.push(u, f);
      };
      for (let i = 0; i < 10; i++)
        for (let j = 0; j < 8; j++) {
          const [f0, f1, u0, u1] = [i / 10, (i + 1) / 10, j / 8, (j + 1) / 8];
          put(f0, u0), put(f0, u1), put(f1, u1);
          put(f0, u0), put(f1, u1), put(f1, u0);
        }
    }
    const roof = new BufferGeometry();
    roof.setAttribute('position', new Float32BufferAttribute(p, 3));
    roof.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    roof.computeVertexNormals();
    kit.part(roof, 0xffffff, {}, canvas);
    for (const [along, half, axis] of [[W, D / 2, 0], [D, W / 2, 1]] as const)
      for (const e of [-1, 1]) {
        const n = Math.round(along / 0.4);
        for (let i = 0; i < n; i++) {
          const q = -along / 2 + ((i + 0.5) / n) * along;
          const place = axis ? { x: e * half, z: q, ry: Math.PI / 2 } : { x: q, z: e * half };
          kit.box(along / n, 0.24, 0.03, i % 2 ? RED : CREAM, { ...place, y: POST - 0.08 });
          kit.part(new CylinderGeometry(along / n / 2, along / n / 2, 0.03, 14, 1, false, 0, Math.PI), i % 2 ? RED : CREAM, { ...place, y: POST - 0.2, rx: Math.PI / 2, rz: axis ? 0 : 0, ry: axis ? Math.PI / 2 : 0 });
        }
      }
    for (const x of [-1, 1]) for (const z of [-1, 1]) kit.rod(0.055, 0.055, POST + 0.1, CREAM, { x: (x * W) / 2, y: POST / 2, z: (z * D) / 2 });
    kit.rod(0.03, 0.02, 0.5, 0xd8a53c, { y: PEAK + 0.2 }).part(new SphereGeometry(0.1, 12, 8), 0xe8b64a, { y: PEAK + 0.48 });
    const rim: [number, number, number][] = [[-W / 2, POST + 0.06, D / 2], [W / 2, POST + 0.06, D / 2], [W / 2, POST + 0.06, -D / 2], [-W / 2, POST + 0.06, -D / 2], [-W / 2, POST + 0.06, D / 2]];
    kit.string(rim, 0.2, [TINT.warm], { size: 0.06, brightness: 5, cell });
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (let i = 0; i < 9; i++) {
      const [f0, f1] = [i / 9, (i + 1) / 9];
      kit.string([[(x * W * (1 - f0)) / 2, curve(f0) + 0.04, (z * D * (1 - f0)) / 2], [(x * W * (1 - f1)) / 2, curve(f1) + 0.04, (z * D * (1 - f1)) / 2]], 0.17, [TINT.warm], { size: 0.045, brightness: 4.5, cell });
    }

    // Inside: a red carpet that runs out to meet you, a back curtain, a desk, a small tree.
    kit.box(W - 0.5, 0.05, D - 0.4, 0x9c1218, { y: 0.03 }).box(2, 0.05, 2.6, 0x9c1218, { y: 0.03, z: D / 2 + 0.9 });
    for (let i = 0; i < 26; i++) kit.rod(0.13, 0.13, POST, i % 2 ? 0x1d4a34 : 0x235a3f, { x: -W / 2 + 0.2 + i * 0.208, y: POST / 2, z: -D / 2 + 0.08 }, 8);
    kit.round(2.1, 0.09, 0.95, 0.03, 0x7d4a24, { x: -0.7, y: 0.86, z: -0.5 });
    for (const x of [-1.62, 0.22]) for (const z of [-0.85, -0.15]) kit.rod(0.045, 0.06, 0.84, 0x693c1b, { x, y: 0.42, z }, 8);
    for (const [x, z, ry] of [[-1.2, -0.35, 0.2], [-0.95, -0.42, -0.14], [-0.55, -0.3, 0.07], [-0.2, -0.45, 0.35]] as const) kit.box(0.26, 0.012, 0.36, 0xfff7e8, { x, y: 0.915 + ry * 0.01, z, ry });
    for (let i = 0; i < 5; i++) kit.rod(0.012, 0.012, 0.24, [0xd23b3b, 0x3b6fd2, 0x3ba45a, 0xe0b13c, 0x8a4bc9][i] as number, { x: 0.05 + i * 0.022, y: 1.06, z: -0.6, rz: (i - 2) * 0.12, rx: 0.1 }, 6);
    kit.rod(0.06, 0.07, 0.14, 0x2c5a8a, { x: 0.09, y: 0.97, z: -0.6 });
    kit.rod(0.22, 0.2, 0.09, 0xb32026, { x: -0.7, y: 0.48, z: 0.35 }).rod(0.03, 0.03, 0.44, 0x2a2622, { x: -0.7, y: 0.22, z: 0.35 });
    kit.rod(0.05, 0.05, 0.13, 0xfff2d5, { x: -1.5, y: 0.97, z: -0.62 });
    kit.lamps.push({ at: kit.at(-1.5, 1.09, -0.62), color: new Color(1, 0.6, 0.22), size: 0.13, brightness: 6, cell });
    kit.shine(-0.8, 1, -0.2, 3.2, new Color(1, 0.62, 0.3), 1.4).shine(0, 2, 1.5, 7.5, new Color(1, 0.66, 0.38), 1.1);
    for (let i = 0; i < 7; i++) kit.rod(0.62 - i * 0.078, 0.42 - i * 0.06, 0.34, i % 2 ? 0x1c4a2a : 0x245a35, { x: 1.9, y: 0.45 + i * 0.25, z: -1.4 }, 12);
    for (let i = 0; i < 70; i++) {
      const f = i / 70;
      const a = i * 2.4;
      kit.lamps.push({ at: kit.at(1.9 + Math.cos(a) * 0.66 * (1 - f * 0.86), 0.36 + f * 1.86, -1.4 + Math.sin(a) * 0.66 * (1 - f * 0.86)), color: [TINT.gold, TINT.red, TINT.blue, TINT.green, TINT.rose][i % 5] as Color, size: 0.038, brightness: 5.5, cell, own: (i * 0.618) % 1 });
    }

    // The mailbox.
    this.box.position.set(1.75, 0, D / 2 + 0.75);
    this.box.rotation.y = -0.2;
    const b = this.box;
    const gloss = kit.keep(glowlit(new MeshStandardMaterial({ vertexColors: true, roughness: 0.28 }), { key: 'gloss', glow: 1.7 }));
    kit.round(0.92, 1.05, 0.76, 0.06, RED, { y: 0.92 }, gloss, b);
    kit.part(new CylinderGeometry(0.46, 0.46, 0.76, 28, 1, false, -Math.PI / 2, Math.PI), RED, { y: 1.43, rx: -Math.PI / 2 }, gloss, b);
    kit.round(1, 0.09, 0.84, 0.03, 0x8a0f14, { y: 0.4 }, gloss, b);
    for (const x of [-0.34, 0.34]) for (const z of [-0.26, 0.26]) kit.rod(0.05, 0.05, 0.4, 0x2a2224, { x, y: 0.2, z }, 8, gloss, b);
    kit.round(0.64, 0.11, 0.05, 0.02, 0x1a0606, { y: 1.42, z: 0.38 }, gloss, b);
    kit.round(0.72, 0.05, 0.13, 0.02, 0xe8b64a, { y: 1.5, z: 0.42, rx: 0.35 }, gloss, b);
    // An envelope painted on its front, sealed with a star.
    kit.round(0.5, 0.34, 0.02, 0.01, 0xfff2dc, { y: 0.98, z: 0.385 }, gloss, b);
    for (const e of [-1, 1]) kit.box(0.3, 0.014, 0.01, 0xb99a72, { x: e * 0.125, y: 1.06, z: 0.4, rz: e * 0.62 }, gloss, b);
    kit.part(new CircleGeometry(0.05, 5), 0xc0161c, { y: 0.98, z: 0.402, rz: Math.PI / 10 }, gloss, b);
    kit.part(drift(0.9, 0.17, 0.84, 21), 0xffffff, { y: 1.93 }, snow, b);
    this.flag.position.set(0.5, 1.28, 0.05);
    kit.box(0.03, 0.46, 0.05, 0xe8b64a, { y: 0.21 }, gloss, this.flag).round(0.03, 0.2, 0.28, 0.01, 0xffd166, { y: 0.36, z: 0.13 }, gloss, this.flag);
    this.flag.rotation.x = 1.35;
    b.add(this.flag);
    kit.shine(1.75, 1.4, D / 2 + 1.6, 3, new Color(1, 0.55, 0.35), 0.9);

    // The letter itself.
    const paper = kit.keep(glowlit(new MeshStandardMaterial({ color: 0xfff3df, roughness: 0.8, emissive: 0xffe2b0, emissiveIntensity: 0.35, side: 2 }), { key: 'paper', glow: 1.2 }));
    kit.part(new PlaneGeometry(0.3, 0.2), 0xffffff, {}, paper, this.envelope);
    for (const e of [-1, 1]) {
      kit.box(0.172, 0.0035, 0.002, 0xa9835a, { x: e * 0.075, y: 0.05, z: 0.002, rz: e * 0.588 }, gloss, this.envelope);
      kit.box(0.166, 0.0025, 0.002, 0xc4a377, { x: e * 0.079, y: -0.055, z: 0.001, rz: e * -0.52 }, gloss, this.envelope);
    }
    kit.part(new CircleGeometry(0.031, 11), 0xc0161c, { z: 0.004 }, gloss, this.envelope);
    kit.part(new CircleGeometry(0.017, 5), 0xf08a6c, { z: 0.006, rz: Math.PI / 10 }, gloss, this.envelope);
    this.envelope.visible = false;

    kit.done();
    kit.group.add(b, this.envelope);
    kit.group.updateMatrixWorld(true);
    this.slot = b.localToWorld(new Vector3(0, 1.42, 0.42));
    for (let i = 0; i < 40; i++) {
      const f = ((i * 13) % 40) / 40 + 0.0125;
      this.hooks.push(kit.at(-W / 2 + f * W, POST - 0.42 - 0.3 * Math.sin(f * Math.PI * 4) ** 2 - 0.05 * (i % 3), D / 2 + 0.05));
    }
  }

  /** Where the n-th letter hangs. */
  hook(n: number): Vector3 {
    return this.hooks[n % this.hooks.length] as Vector3;
  }

  /** Sends a letter from where you are. */
  post(eye: Vector3, yaw: number) {
    this.from.set(eye.x - Math.sin(yaw) * 0.6, eye.y - 0.28, eye.z - Math.cos(yaw) * 0.6);
    this.posted = 0;
  }

  /** Says 'in' as the letter goes in, and 'up' as its light comes out. */
  update(dt: number): 'in' | 'up' | null {
    let said: 'in' | 'up' | null = null;
    if (this.posted >= 0) {
      const was = this.posted;
      this.posted += dt;
      const k = Math.min(1, this.posted / 1.15);
      const e = k * k * (3 - 2 * k);
      this.envelope.visible = k < 1;
      const p = this.from.clone().lerp(this.slot, e);
      p.y += Math.sin(e * Math.PI) * 0.5;
      this.kit.group.worldToLocal(p);
      this.envelope.position.copy(p);
      this.envelope.rotation.set(-0.5 + e * 0.5, 0.4 * Math.sin(k * 9) * (1 - e), 0.5 * Math.sin(k * 7) * (1 - e));
      this.envelope.scale.setScalar(1 - 0.35 * Math.max(0, e - 0.8) * 5);
      if (was < 1.15 && this.posted >= 1.15) said = 'in';
      if (was < 1.95 && this.posted >= 1.95) said = 'up';
      if (this.posted > 1.4) this.up = 1;
      if (this.posted > 8) this.posted = -1;
    } else this.up = Math.max(0, this.up - dt * 0.12);
    // It swallows.
    const g = this.posted < 1.15 ? 0 : Math.exp(-(this.posted - 1.15) * 3.2) * Math.sin((this.posted - 1.15) * 15);
    this.box.scale.set(1 + g * 0.09, 1 - g * 0.13, 1 + g * 0.09);
    const to = this.up > 0.5 ? 0 : 1.35;
    this.flag.rotation.x += (to - this.flag.rotation.x) * (1 - Math.exp(-dt * 9));
    return said;
  }

  dispose() {
    this.kit.dispose();
  }
}
