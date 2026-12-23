import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { glowlit } from '../engine/shared.ts';

/**
 * Somebody tall: a nutcracker twice your height, turned on a very large lathe and painted, standing
 * guard on a green box. He looks at whatever you tell him to, and his jaw works.
 */
export class Nutcracker {
  readonly group = new Group();
  /** Where his face is (world), for things to hover in front of. */
  readonly face = new Vector3();
  /** How far open his jaw is (0–1). */
  jaw = 0;
  private readonly head = new Group();
  private readonly lever = new Group();
  private readonly eyes: Group[] = [];
  private readonly lids: Mesh[] = [];
  private readonly made: { dispose(): void }[] = [];
  private readonly look = new Vector3();
  private turn = 0;
  private blink = 3;

  constructor(x: number, z: number, facing: number) {
    const paint = (hex: number, roughness = 0.42, more: Partial<{ metalness: number; map: CanvasTexture }> = {}) => {
      const m = glowlit(new MeshStandardMaterial({ color: hex, roughness, ...more }), { key: more.map ? 'paint-map' : 'paint', glow: 1 });
      this.made.push(m);
      return m;
    };
    const red = paint(0xc3161c);
    const navy = paint(0x18286e);
    const gold = paint(0xe7a72c, 0.28, { metalness: 0.35 });
    const cream = paint(0xf2e6cf);
    const skin = paint(0xe9b48c);
    const black = paint(0x15131a, 0.25);
    const white = paint(0xf5f1ea, 0.7);
    const pink = paint(0xe0705f, 0.6);
    const green = paint(0x14583a);
    const dark = paint(0x2a0b0c, 0.8);

    const add = (geo: BufferGeometry, mat: MeshStandardMaterial, at: [number, number, number], to: Group = this.group, scale: [number, number, number] = [1, 1, 1], turn: [number, number, number] = [0, 0, 0]) => {
      this.made.push(geo);
      const m = new Mesh(geo, mat);
      m.position.set(...at);
      m.scale.set(...scale);
      m.rotation.set(...turn);
      to.add(m);
      return m;
    };
    const turned = (points: [number, number][], sides = 40) => new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), sides);
    const ball = (r: number) => new SphereGeometry(r, 24, 18);

    // The box he stands on, with a gold edge and a star on its front.
    add(new RoundedBoxGeometry(1.7, 0.95, 1.35, 3, 0.05), green, [0, 0.475, 0]);
    for (const y of [0.1, 0.86]) add(new RoundedBoxGeometry(1.78, 0.1, 1.43, 2, 0.04), gold, [0, y, 0]);
    add(new BoxGeometry(1.1, 0.5, 0.02), paint(0xffffff, 0.6, { map: this.panel() }), [0, 0.48, 0.685]);

    // Boots and breeches.
    for (const e of [-1, 1]) {
      add(turned([[0, 0], [0.24, 0], [0.24, 0.06], [0.19, 0.1], [0.19, 0.62], [0.235, 0.7], [0.235, 0.76], [0, 0.76]]), black, [e * 0.27, 0.95, 0]);
      add(ball(0.215), black, [e * 0.27, 1.06, 0.17], this.group, [0.98, 0.62, 1.45]);
      add(turned([[0.225, 0], [0.24, 0.03], [0.225, 0.06]]), gold, [e * 0.27, 1.66, 0]);
      add(turned([[0.19, 0], [0.225, 0.2], [0.25, 0.5]]), cream, [e * 0.26, 1.7, 0]);
    }
    // The coat: skirts, a belt, a chest like a barrel.
    add(turned([[0, 0], [0.66, 0], [0.68, 0.05], [0.58, 0.3], [0.5, 0.48], [0.5, 0.56], [0.58, 0.78], [0.63, 1.05], [0.6, 1.3], [0.46, 1.44], [0.24, 1.5], [0, 1.5]], 56), red, [0, 2.0, 0], this.group, [1, 1, 0.82]);
    add(turned([[0.675, 0], [0.7, 0.025], [0.675, 0.06]], 56), gold, [0, 2.0, 0], this.group, [1, 1, 0.82]);
    add(turned([[0.5, 0], [0.53, 0.02], [0.53, 0.11], [0.5, 0.13]], 56), black, [0, 2.45, 0], this.group, [1, 1, 0.82]);
    add(new RoundedBoxGeometry(0.2, 0.17, 0.05, 2, 0.02), gold, [0, 2.515, 0.44]);
    // The white front, frogged with gold.
    add(new RoundedBoxGeometry(0.34, 0.72, 0.1, 3, 0.04), cream, [0, 3.0, 0.455]);
    for (let i = 0; i < 4; i++) {
      const y = 2.76 + i * 0.165;
      const z = 0.5 + Math.sin((i / 3) * Math.PI) * 0.012;
      add(new CylinderGeometry(0.018, 0.018, 0.46 + i * 0.03, 8), gold, [0, y, z], this.group, [1, 1, 1], [0, 0, Math.PI / 2]);
      for (const e of [-1, 1]) add(ball(0.045), gold, [e * (0.24 + i * 0.012), y, z - 0.035]);
    }
    add(turned([[0.3, 0], [0.33, 0.04], [0.31, 0.12], [0.26, 0.14]]), gold, [0, 3.44, 0], this.group, [1, 1, 0.9]);

    // Arms at his sides, with gold on the shoulders and white gloves.
    for (const e of [-1, 1]) {
      const arm = new Group();
      arm.position.set(e * 0.68, 3.28, 0);
      arm.rotation.z = e * 0.1;
      this.group.add(arm);
      add(turned([[0, 0], [0.13, 0], [0.155, 0.35], [0.165, 0.75], [0.17, 1], [0.1, 1.1], [0, 1.12]]), red, [0, -1.05, 0], arm);
      add(turned([[0.15, 0], [0.19, 0.03], [0.19, 0.2], [0.16, 0.23]]), gold, [0, -1.06, 0], arm);
      add(ball(0.135), white, [0, -1.14, 0.03], arm, [0.9, 1.1, 1]);
      add(turned([[0, 0.12], [0.16, 0.09], [0.25, 0], [0.26, -0.05], [0.2, -0.05]]), gold, [0, 0.02, 0], arm);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        add(new CylinderGeometry(0.018, 0.014, 0.12, 6), gold, [Math.cos(a) * 0.235, -0.09, Math.sin(a) * 0.235], arm);
      }
    }

    // The head.
    this.head.position.set(0, 3.52, 0);
    this.group.add(this.head);
    add(turned([[0, 0], [0.3, 0], [0.385, 0.08], [0.41, 0.3], [0.41, 0.72], [0.38, 0.86], [0, 0.88]], 48), skin, [0, 0, 0], this.head, [1, 1, 0.94]);
    // Mouth: a dark slot, two rows of teeth, and the lever that is his jaw.
    add(new BoxGeometry(0.4, 0.2, 0.06), dark, [0, 0.2, 0.36], this.head);
    const tooth = (row: number, to: Group, y: number, z: number) => {
      for (let i = 0; i < 6; i++) add(new RoundedBoxGeometry(0.056, 0.08, 0.035, 2, 0.01), white, [(i - 2.5) * 0.062, y, z + row * 0.001], to);
    };
    tooth(0, this.head, 0.285, 0.4);
    this.head.add(this.lever);
    add(new RoundedBoxGeometry(0.42, 0.17, 0.16, 3, 0.03), skin, [0, 0.105, 0.36], this.lever);
    tooth(1, this.lever, 0.215, 0.41);
    // A beard in locks, on the jaw so it wags; a moustache that doesn't.
    for (let i = 0; i < 9; i++) {
      const k = (i - 4) / 4;
      add(ball(0.095), white, [k * 0.25, -0.05 - (1 - k * k) * 0.13, 0.385 - Math.abs(k) * 0.07], this.lever, [0.72, 1.9 - Math.abs(k) * 0.5, 0.72], [0.12, 0, k * 0.35]);
    }
    for (const e of [-1, 1]) {
      add(ball(0.1), white, [e * 0.1, 0.375, 0.43], this.head, [1.35, 0.5, 0.6], [0, 0, e * -0.22]);
      add(ball(0.07), white, [e * 0.24, 0.385, 0.4], this.head, [1.3, 0.45, 0.55], [0, 0, e * 0.55]);
      // Hair rolled over his ears.
      for (let i = 0; i < 4; i++) add(ball(0.13), white, [e * (0.4 - i * 0.012), 0.72 - i * 0.16, -0.03 - i * 0.02], this.head, [0.85, 0.8, 1.35]);
      // Cheeks, brows and eyes.
      add(ball(0.085), pink, [e * 0.25, 0.5, 0.325], this.head, [1, 0.85, 0.35], [0, e * 0.55, 0]);
      add(ball(0.09), black, [e * 0.155, 0.775, 0.385], this.head, [1.25, 0.28, 0.4], [0, e * 0.3, e * 0.28]);
      const eye = new Group();
      eye.position.set(e * 0.15, 0.645, 0.34);
      this.head.add(eye);
      this.eyes.push(eye);
      add(ball(0.088), white, [0, 0, 0], eye);
      add(ball(0.052), navy, [0, 0, 0.049], eye);
      add(ball(0.03), black, [0, 0, 0.077], eye);
      add(ball(0.011), white, [0.017, 0.02, 0.1], eye);
      this.lids.push(add(new SphereGeometry(0.094, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), skin, [e * 0.15, 0.645, 0.34], this.head, [1, 1, 1], [-0.75, 0, 0]));
    }
    add(turned([[0, 0.17], [0.035, 0.16], [0.065, 0.06], [0.075, 0.01], [0.05, -0.03], [0, -0.04]], 20), skin, [0, 0.47, 0.42], this.head, [1, 1, 1.25], [-0.18, 0, 0]);
    // A tall hat: navy, gold round the bottom and top, a peak, and a star burst on the front.
    add(turned([[0.425, 0], [0.45, 0.03], [0.45, 0.12], [0.425, 0.15]], 48), gold, [0, 0.82, 0], this.head);
    add(turned([[0.42, 0], [0.43, 0.3], [0.48, 0.72], [0.48, 0.76], [0, 0.84]], 48), navy, [0, 0.95, 0], this.head);
    add(turned([[0.48, 0], [0.505, 0.025], [0.48, 0.05]], 48), gold, [0, 1.67, 0], this.head);
    add(new CylinderGeometry(0.5, 0.52, 0.035, 40, 1, false, -Math.PI / 2, Math.PI), black, [0, 0.83, 0.05], this.head, [0.86, 1, 1.15], [0.16, 0, 0]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const long = i % 2 ? 0.1 : 0.16;
      add(new CylinderGeometry(0.004, 0.026, long, 6), gold, [Math.sin(a) * long * 0.62, 1.28 + Math.cos(a) * long * 0.62, 0.465], this.head, [1, 1, 0.6], [0.05, 0, -a]);
    }
    add(ball(0.055), red, [0, 1.28, 0.47], this.head, [1, 1, 0.6]);
    add(new TorusGeometry(0.06, 0.012, 8, 24), gold, [0, 1.28, 0.475], this.head);
    add(turned([[0, 0], [0.05, 0.02], [0.085, 0.16], [0.07, 0.32], [0, 0.44]], 16), red, [0, 1.76, 0.18], this.head, [1, 1, 0.8], [0.14, 0, 0]);

    this.group.position.set(x, 0, z);
    this.group.rotation.y = facing;
    this.group.updateMatrixWorld(true);
    this.head.localToWorld(this.face.set(0, 0.5, 0.42));
  }

  /** The panel on his box: a star over hills, in gold on green. */
  private panel() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 232;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = '#0d3d29';
    g.fillRect(0, 0, 512, 232);
    g.strokeStyle = g.fillStyle = '#e9b242';
    g.lineWidth = 7;
    g.strokeRect(12, 12, 488, 208);
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8 - Math.PI / 2;
      const r = i % 2 ? 13 : i % 4 ? 34 : 62;
      g.lineTo(256 + Math.cos(a) * r, 96 + Math.sin(a) * r);
    }
    g.fill();
    g.lineWidth = 4;
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      for (let x = 20; x <= 492; x += 8) g.lineTo(x, 182 + k * 13 - 20 * Math.exp(-(((x - 130 - k * 110) / 90) ** 2)));
      g.stroke();
    }
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    this.made.push(t);
    return t;
  }

  /** Looks at a place (world), with his eyes first and then a little of his head. */
  update(dt: number, at: Vector3) {
    this.head.updateMatrixWorld(true);
    this.look.copy(at);
    this.group.worldToLocal(this.look).sub(this.head.position);
    const yaw = Math.atan2(this.look.x, Math.max(0.2, this.look.z));
    this.turn += (Math.max(-0.45, Math.min(0.45, yaw * 0.55)) - this.turn) * (1 - Math.exp(-dt * 1.8));
    this.head.rotation.y = this.turn;
    for (const eye of this.eyes) {
      const y = Math.max(-0.75, Math.min(0.75, yaw - this.turn));
      const x = Math.max(-0.5, Math.min(0.5, -Math.atan2(this.look.y - 0.645, Math.hypot(this.look.x, this.look.z))));
      const k = 1 - Math.exp(-dt * 11);
      eye.rotation.y += (y - eye.rotation.y) * k;
      eye.rotation.x += (x - eye.rotation.x) * k;
    }
    this.blink -= dt;
    if (this.blink < -0.16) this.blink = 2.4 + Math.random() * 4;
    const shut = this.blink < 0 ? Math.sin((-this.blink / 0.16) * Math.PI) : 0;
    for (const lid of this.lids) lid.rotation.x = -0.75 + shut * 1.5;
    this.lever.position.y = -0.17 * this.jaw;
    this.lever.rotation.x = 0.16 * this.jaw;
    this.head.position.y = 3.52 + 0.02 * this.jaw;
  }

  dispose() {
    for (const m of this.made) m.dispose();
  }
}
