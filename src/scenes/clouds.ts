import { Color, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three';
import { seeded } from '../engine/branches.ts';
import type { Lamp } from '../engine/lamps.ts';
import { glowlit } from '../engine/shared.ts';
import { Kit } from './kit.ts';
import { TINT } from './wrapped.ts';

/** An arch of clouds over the road, lit from inside, letting down a little rain made of light. */
export class CloudArch {
  readonly kit: Kit;
  readonly lamps: Lamp[] = [];

  constructor(position: Vector3, yaw: number, cell: number, thin: number) {
    const k = new Kit(position, yaw);
    this.kit = k;
    const rand = seeded(81);
    // Cotton with lamps inside it: brightest where it's thin, blue in the folds, warm underneath.
    const soft = k.keep(
      glowlit(new MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), {
        key: 'cloud',
        glow: 0.7,
        fragment: [
          [
            '#include <emissivemap_fragment>',
            /* glsl */ `
            {
              vec3 n = normalize(vNormal);
              float rim = 1.0 - abs(n.z);
              float puff = ysFbmT(vYsWorld.xy * 1.7 + vYsWorld.z * 1.3);
              float up = (vec4(n, 0.0) * viewMatrix).y;
              float beat = 0.88 + 0.12 * sin(uYsTime * 0.9 + vYsWorld.x * 0.8 + vYsWorld.y);
              vec3 cool = mix(vec3(0.05, 0.075, 0.2), vec3(0.34, 0.42, 0.75), smoothstep(-0.7, 0.9, up));
              vec3 inner = mix(cool, vec3(0.62, 0.42, 0.34), smoothstep(0.15, -0.95, up) * 0.75);
              totalEmissiveRadiance += inner * (0.35 + 1.1 * puff * puff + 0.3 * rim) * beat;
            }`,
          ],
        ],
      }),
    );
    const R = 5.6;
    for (let i = 0; i <= 46; i++) {
      const u = i / 46;
      const a = u * Math.PI;
      const foot = Math.abs(u - 0.5) * 2;
      for (let j = 0; j < 6; j++) {
        const r = (0.34 + rand() ** 1.6 * 0.72) * (1 + foot ** 3 * 0.7);
        k.part(new SphereGeometry(r, 13, 9), 0xffffff, { x: Math.cos(a) * (R + (rand() - 0.5) * 1.8), y: Math.max(0.2, Math.sin(a) * (R - 0.5) + (rand() - 0.5) * 1.5), z: (rand() - 0.5) * 2, sy: 0.88 }, soft);
      }
    }
    k.done();
    // The rain, and sparks caught in the cloud.
    for (let i = 0; i < 26; i++) {
      const u = 0.16 + (i / 25) * 0.68;
      const a = u * Math.PI;
      const x = Math.cos(a) * R;
      const y = Math.sin(a) * (R - 0.5) - 0.9;
      const own = rand();
      const long = 1.1 + rand() * 1.1;
      const z = (rand() - 0.5) * 1.5;
      for (let n = 0; n < 14; n++) this.lamps.push({ at: k.at(x, y - (n / 13) * long, z), color: i % 3 ? TINT.white : new Color(0.25, 0.45, 1), size: 0.045, brightness: 6, fall: n / 13, own });
    }
    for (let i = 0; i < 420 / thin; i++) {
      const a = rand() * Math.PI;
      const r = R + (rand() - 0.5) * 2.4;
      this.lamps.push({ at: k.at(Math.cos(a) * r, Math.max(0.4, Math.sin(a) * (R - 0.5) + (rand() - 0.5) * 2), (rand() < 0.5 ? -1 : 1) * (0.9 + rand() * 0.7)), color: i % 4 ? TINT.white : new Color(0.25, 0.45, 1), size: 0.045, brightness: 5, own: rand(), cell });
    }
    k.shine(0, 4, 0, 9, new Color(0.55, 0.65, 1), 0.85);
    k.shine(-R, 1, 0, 5, new Color(0.6, 0.7, 1), 0.7);
    k.shine(R, 1, 0, 5, new Color(0.6, 0.7, 1), 0.7);
  }

  dispose() {
    this.kit.dispose();
  }
}

/** A heart drawn in light, facing `yaw`; its lamps go round it in `cells` groups, starting at the dip. */
export function heartOfLight(at: Vector3, yaw: number, size: number, firstCell: number, cells: number, gap: number): Lamp[] {
  const out: Lamp[] = [];
  const n = Math.round((size * 6.3) / gap);
  const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  for (const [grow, bright] of [[1, 1], [0.9, 0.8]] as const)
    for (let i = 0; i < n * grow; i++) {
      const f = i / (n * grow);
      const a = f * Math.PI * 2;
      const x = (16 * Math.sin(a) ** 3) / 16;
      const y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16;
      out.push({ at: at.clone().addScaledVector(right, x * size * grow).add(new Vector3(0, y * size * grow, 0)), color: new Color(1, 0.1, 0.55), size: 0.075, brightness: 8 * bright, cell: firstCell + Math.min(cells - 1, Math.floor(f * cells)), own: (i * 0.618) % 1 });
    }
  return out;
}
