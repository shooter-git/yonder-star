import { Color, ConeGeometry, CylinderGeometry, Euler, Group, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import type { GlowLight } from '../engine/glowfield.ts';
import { glowlit } from '../engine/shared.ts';
import { Kit } from './kit.ts';

/**
 * A snowman made of air: five metres of white cloth with the lamps inside it, leaning over the fence
 * as far as it can to see you off, a party light turning in its middle.
 */
export class Snowman {
  readonly kit: Kit;
  readonly glow: GlowLight[] = [];
  /** 0–1: how far it's nodding goodnight. */
  nod = 0;
  /** 0–1: waving. */
  wave = 0;
  private readonly waist = new Group();
  private readonly head = new Group();
  private readonly arm = new Group();
  /** Where its hat is (for the Star). */
  readonly hat = new Vector3();

  constructor(position: Vector3, yaw: number) {
    const k = new Kit(position, yaw, 0.55);
    this.kit = k;
    const cloth = k.keep(
      glowlit(new MeshStandardMaterial({ color: 0xf4f2f6, roughness: 0.55 }), {
        key: 'air-cloth',
        glow: 0.3,
        uniforms: { uAt: { value: position.clone() } },
        fragmentPars: 'uniform vec3 uAt;',
        fragment: [
          [
            '#include <emissivemap_fragment>',
            /* glsl */ `
            {
              // Lit from inside: brightest where the lamp is, dimmer at the seams, where the cloth is double.
              vec3 p = vYsWorld - uAt;
              float round_ = atan(p.z, p.x);
              float seam = abs(sin(round_ * 6.0));
              float sew = smoothstep(0.0, 0.16, seam);
              float facing = clamp(abs(normalize(vNormal).z), 0.0, 1.0);
              float lamp = 0.62 + 0.38 * exp(-pow(abs(p.y - 1.5) / 1.7, 2.0));
              float ripple = 0.94 + 0.06 * ysFbmT(p.xy * 1.5 + p.z);
              // (it billows between them)
              vec3 c = vec3(0.6, 0.66, 0.92) * (0.1 + 0.34 * facing * facing) * lamp * ripple * mix(0.5, 1.0, sew) * (0.8 + 0.2 * seam);
              // The party light: soft spots of colour going round inside.
              vec2 cell = vec2(round_ * 3.2 + uYsTime * 0.22, p.y * 2.7 + sin(uYsTime * 0.3) * 0.4);
              vec2 id = floor(cell);
              vec2 q = fract(cell) - 0.5;
              q += (vec2(ysHash12(id), ysHash12(id + 7.7)) - 0.5) * 0.5;
              float spot = smoothstep(0.34, 0.08, length(q)) * step(0.3, ysHash12(id + 3.1)) * smoothstep(3.6, 2.4, p.y);
              vec3 hue = 0.5 + 0.5 * cos(6.28318 * (ysHash12(id + 1.3) + vec3(0.0, 0.33, 0.67)));
              c = mix(c, c * 0.35 + hue * hue * 0.62, spot * 0.85);
              totalEmissiveRadiance += c;
            }`,
          ],
        ],
      }),
    );
    const black = 0x121016;
    k.part(new SphereGeometry(1.62, 40, 28), 0xffffff, { y: 1.32, sy: 0.92 }, cloth);
    this.waist.position.set(0, 2.45, 0);
    k.group.add(this.waist);
    k.part(new SphereGeometry(1.14, 36, 26), 0xffffff, { y: 0.62, sy: 0.92 }, cloth, this.waist);
    k.part(new SphereGeometry(0.13, 16, 12), black, { y: 0.95, z: 1.02 }, undefined, this.waist);
    k.part(new SphereGeometry(0.13, 16, 12), black, { y: 0.45, z: 1.1 }, undefined, this.waist);
    // A scarf, plum and teal, with its end blowing.
    const colors = [0x6a2f7a, 0x1f8f8a];
    for (let i = 0; i < 18; i++) k.part(new TorusGeometry(0.74, 0.17, 10, 4, Math.PI / 9 + 0.02), colors[i % 2] as number, { y: 1.55, rx: Math.PI / 2, rz: (i / 18) * Math.PI * 2 }, undefined, this.waist);
    for (let i = 0; i < 7; i++) k.box(0.36, 0.24, 0.09, colors[i % 2] as number, { x: 0.42 + i * 0.035, y: 1.4 - i * 0.235, z: 0.82 + Math.sin(i * 0.8) * 0.06, rz: 0.12 }, undefined, this.waist);
    // Arms: one up to wave, one held out over the fence. Each is drawn from its shoulder (inside the
    // cloth) to its mitten, so the two always meet.
    const arm = (shoulder: Vector3, hand: Vector3, thumb: Vector3, into: Group) => {
      const along = hand.clone().sub(shoulder);
      const turn = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along.clone().normalize()), 'YXZ');
      const mid = shoulder.clone().addScaledVector(along, 0.5);
      k.rod(0.13, 0.1, along.length(), 0x7a4a2a, { x: mid.x, y: mid.y, z: mid.z, rx: turn.x, ry: turn.y, rz: turn.z }, 12, undefined, into);
      const cuff = shoulder.clone().addScaledVector(along, 0.8);
      k.rod(0.16, 0.18, 0.16, 0x6a2f7a, { x: cuff.x, y: cuff.y, z: cuff.z, rx: turn.x, ry: turn.y, rz: turn.z }, 16, undefined, into);
      k.part(new SphereGeometry(0.24, 18, 14), 0x1f8f8a, { x: hand.x, y: hand.y, z: hand.z }, undefined, into);
      k.part(new SphereGeometry(0.1, 12, 10), 0x1f8f8a, { x: hand.x + thumb.x, y: hand.y + thumb.y, z: hand.z + thumb.z }, undefined, into);
    };
    this.arm.position.set(1.0, 1.15, 0.1);
    this.waist.add(this.arm);
    arm(new Vector3(-0.38, -0.26, -0.04), new Vector3(0.92, 0.7, 0), new Vector3(-0.16, 0.18, 0), this.arm);
    arm(new Vector3(-0.72, 0.86, 0.3), new Vector3(-1.72, 0.62, 0.86), new Vector3(0.1, 0.2, 0.05), this.waist);

    this.head.position.set(0, 1.62, 0);
    this.waist.add(this.head);
    k.part(new SphereGeometry(0.88, 34, 26), 0xffffff, { y: 0.66 }, cloth, this.head);
    for (const e of [-1, 1]) {
      k.part(new SphereGeometry(0.1, 16, 12), black, { x: e * 0.28, y: 0.86, z: 0.79, sy: 1.25 }, undefined, this.head);
      k.part(new SphereGeometry(0.035, 10, 8), 0xffffff, { x: e * 0.28 + 0.035, y: 0.92, z: 0.885 }, undefined, this.head);
      k.part(new SphereGeometry(0.15, 16, 12), 0xf0708c, { x: e * 0.5, y: 0.56, z: 0.68, sz: 0.4, ry: e * 0.6 }, undefined, this.head);
    }
    k.part(new ConeGeometry(0.12, 0.62, 16), 0xf08a2c, { y: 0.67, z: 1.12, rx: Math.PI / 2 + 0.06 }, undefined, this.head);
    k.part(new TorusGeometry(0.4, 0.03, 8, 26, Math.PI * 0.78), black, { y: 0.68, z: 0.72, rz: Math.PI * 1.11, rx: 0.16 }, undefined, this.head);
    // A tall hat, a size too big: midnight blue, with a lamp of its own inside.
    const felt = k.keep(glowlit(new MeshStandardMaterial({ color: 0x2c3a8c, roughness: 0.7, emissive: 0x1b2670, emissiveIntensity: 0.55 }), { key: 'air-hat', glow: 0.5 }));
    const gold = k.keep(new MeshStandardMaterial({ color: 0xe8b04a, roughness: 0.6, emissive: 0xc07a1c, emissiveIntensity: 0.55 }));
    k.part(new CylinderGeometry(1.02, 1.02, 0.09, 34), 0xffffff, { y: 1.32, rz: -0.1 }, felt, this.head);
    k.part(new CylinderGeometry(0.72, 0.62, 1.05, 30), 0xffffff, { x: 0.05, y: 1.86, rz: -0.1 }, felt, this.head);
    k.part(new CylinderGeometry(0.655, 0.64, 0.2, 30), 0xffffff, { x: 0.01, y: 1.47, rz: -0.1 }, gold, this.head);

    // The fence it's leaning over.
    for (let i = 0; i < 3; i++) {
      const x = -2.9 + i * 2.1;
      for (const e of [0, 2]) k.rod(0.02, 0.02, 1.1, 0xb9bcc6, { x: x + e, y: 0.55, z: 2.15 }, 8);
      for (const y of [0.2, 1.08]) k.rod(0.018, 0.018, 2, 0xb9bcc6, { x: x + 1, y, z: 2.15, rz: Math.PI / 2 }, 8);
      for (let j = 1; j < 14; j++) k.rod(0.009, 0.009, 0.88, 0xb9bcc6, { x: x + (j / 14) * 2, y: 0.64, z: 2.15 }, 6);
    }
    k.done();
    const p = k.at(0, 0, 0.6);
    this.glow.push({ x: p.x, z: p.z, radius: 8.5, y: 2.4, color: new Color(0.62, 0.62, 1), intensity: 0.85 });
  }

  update(dt: number, clock: number) {
    this.nod *= Math.exp(-dt * 0.9);
    this.wave *= Math.exp(-dt * 0.35);
    // Leaning, and never quite still: it's only air.
    const sway = Math.sin(clock * 0.8) * 0.03 + Math.sin(clock * 1.9) * 0.012;
    this.waist.rotation.set(0.2 + sway * 0.7 + 0.16 * this.nod, 0, -0.17 + sway);
    this.head.rotation.set(0.12 + 0.3 * this.nod, 0.06 * Math.sin(clock * 0.5), -0.2 + sway * 1.2);
    this.arm.rotation.z = 0.1 + 0.42 * Math.sin(clock * 4.4) * Math.min(1, this.wave * 1.6) + sway;
    this.head.updateWorldMatrix(true, false);
    this.hat.set(0.1, 2.5, 0).applyMatrix4(this.head.matrixWorld);
  }

  dispose() {
    this.kit.dispose();
  }
}
