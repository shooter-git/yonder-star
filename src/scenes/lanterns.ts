import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import { seeded } from '../engine/branches.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import { type Lamp, Lamps } from '../engine/lamps.ts';
import { shared, SHADER_PARS } from '../engine/shared.ts';

const FLAME = new Color(1, 0.52, 0.17);

/** A paper bag, open at the top, its rim cut in points: 1 high. */
function bag(): BufferGeometry {
  const at: number[] = [];
  const n = 6;
  const w = 0.31;
  const d = 0.2;
  const corners = [[-w, d], [w, d], [w, -d], [-w, -d]] as const;
  for (let s = 0; s < 4; s++) {
    const [x0, z0] = corners[s] as readonly [number, number];
    const [x1, z1] = corners[(s + 1) % 4] as readonly [number, number];
    for (let i = 0; i < n; i++) {
      const p = (f: number, y: number) => {
        // The narrow sides are folded in a little, and the whole bag leans out toward its top.
        const fold = s % 2 ? Math.sin(f * Math.PI) * 0.09 * (x0 > 0 ? -1 : 1) : 0;
        const k = 0.94 + 0.12 * y;
        return [(x0 + (x1 - x0) * f + fold) * k, y, (z0 + (z1 - z0) * f) * k];
      };
      const f0 = i / n;
      const f1 = (i + 1) / n;
      const m = (f0 + f1) / 2;
      at.push(...p(f0, 0), ...p(f1, 0), ...p(f1, 0.93), ...p(f0, 0), ...p(f1, 0.93), ...p(f0, 0.93));
      at.push(...p(f0, 0.93), ...p(f1, 0.93), ...p(m, 1));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(at, 3));
  return g;
}

/** Paper lanterns set out in the grass, a flame in each. They burn low until somebody comes near. */
export class Lanterns {
  readonly group = new Group();
  readonly glow: GlowLight[] = [];
  /** How brightly each is burning (0–1.6), and what it's making for. */
  readonly level: Float32Array;
  readonly want: Float32Array;
  readonly flash: Float32Array;
  private readonly lamps: Lamps;
  private readonly bags: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly heat: InstancedBufferAttribute;

  constructor(readonly at: Vector3[], tall = 0.5) {
    const rand = seeded(1218);
    const n = at.length;
    this.level = new Float32Array(n).fill(0.3);
    this.want = new Float32Array(n).fill(0.3);
    this.flash = new Float32Array(n);
    const lamps: Lamp[] = [];
    at.forEach((p, i) => {
      lamps.push({ at: p.clone().setY(p.y + tall * 0.42), color: FLAME, size: 0.72, brightness: 0.62, cell: i, own: rand() });
      lamps.push({ at: p.clone().setY(p.y + tall * 0.34), color: new Color(1, 0.72, 0.36), size: 0.1, brightness: 4.4, cell: i, own: rand() });
      // (redder than the flame: the grass is green, and lit by fire it's brown)
      this.glow.push({ x: p.x, z: p.z, radius: 4.8, y: 0.35, color: new Color(1, 0.33, 0.12), intensity: 1.25 });
    });
    this.lamps = new Lamps(lamps, { cells: n });
    const base = bag();
    const geo = new InstancedBufferGeometry();
    geo.setAttribute('position', base.getAttribute('position'));
    const where = new Float32Array(n * 4);
    const own = new Float32Array(n * 2);
    at.forEach((p, i) => {
      where.set([p.x, p.y, p.z, rand() * Math.PI * 2], i * 4);
      own.set([rand(), tall * (0.92 + rand() * 0.16)], i * 2);
    });
    geo.setAttribute('aWhere', new InstancedBufferAttribute(where, 4));
    geo.setAttribute('aOwn', new InstancedBufferAttribute(own, 2));
    this.heat = new InstancedBufferAttribute(new Float32Array(n), 1);
    this.heat.setUsage(DynamicDrawUsage);
    geo.setAttribute('aHeat', this.heat);
    geo.instanceCount = n;
    this.bags = new Mesh(
      geo,
      new ShaderMaterial({
        uniforms: { ...shared },
        vertexShader: /* glsl */ `
          attribute vec4 aWhere;
          attribute vec2 aOwn;
          attribute float aHeat;
          varying vec3 vIn;
          varying vec3 vWorld;
          varying float vHeat;
          varying float vOwn;
          void main() {
            vIn = position;
            vHeat = aHeat;
            vOwn = aOwn.x;
            float c = cos(aWhere.w), s = sin(aWhere.w);
            vec3 p = position * vec3(aOwn.y * 0.92, aOwn.y, aOwn.y * 0.92);
            p.xz = mat2(c, -s, s, c) * p.xz;
            vWorld = p + aWhere.xyz;
            gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vIn;
          varying vec3 vWorld;
          varying float vHeat;
          varying float vOwn;
          ${SHADER_PARS}
          void main() {
            // Paper: the flame shows through it low in the middle, and the folds and creases hold it back.
            float t = uYsTime * 7.0 + vOwn * 90.0;
            float lean = 0.05 * sin(t * 0.6) + 0.03 * sin(t * 1.7);
            vec2 q = vec2(vIn.x * 1.9 + vIn.z * 1.2 + lean, vIn.y - 0.3);
            float fire = exp(-dot(q, q) * vec2(5.2, 5.2).x);
            float crease = 0.86 + 0.14 * ysFbmT(vIn.xy * 5.0 + vIn.z * 3.0 + vOwn * 20.0);
            float fold = 1.0 - 0.22 * exp(-pow(abs(vIn.y - 0.62) * 34.0, 2.0)) - 0.2 * smoothstep(0.09, 0.0, vIn.y);
            float paper = (0.2 + 0.95 * fire + 0.22 * (1.0 - vIn.y)) * crease * fold;
            vec3 c = mix(vec3(0.95, 0.34, 0.08), vec3(1.0, 0.72, 0.36), clamp(fire * 1.1, 0.0, 1.0)) * paper * vHeat * 1.5;
            c += vec3(0.028, 0.026, 0.036) + ysGlow(vWorld) * 0.18;
            gl_FragColor = vec4(ysApplyFog(c, vWorld), 1.0);
          }`,
        side: DoubleSide,
      }),
    );
    this.bags.frustumCulled = false;
    this.group.add(this.bags, this.lamps.mesh);
    base.dispose();
  }

  /** `set`: tells the glow field how bright each one's light on the grass is. */
  update(dt: number, clock: number, set: (i: number, level: number) => void) {
    for (let i = 0; i < this.at.length; i++) {
      const w = this.want[i] as number;
      this.level[i]! += (w - (this.level[i] as number)) * (1 - Math.exp(-dt * (w > (this.level[i] as number) ? 2.6 : 0.7)));
      this.flash[i]! *= Math.exp(-dt * 1.6);
      const t = clock * 7 + i * 17.3;
      const flicker = 1 + 0.06 * Math.sin(t) + 0.05 * Math.sin(t * 2.3 + 1) + 0.04 * Math.sin(t * 0.43);
      const v = ((this.level[i] as number) + 1.4 * (this.flash[i] as number)) * flicker;
      this.heat.setX(i, v);
      this.lamps.set(i, v, 0.4 * (this.flash[i] as number));
      set(i, v);
    }
    this.heat.needsUpdate = true;
  }

  dispose() {
    this.lamps.dispose();
    this.bags.geometry.dispose();
    this.bags.material.dispose();
  }
}

/** The letters people wrote tonight, going up from the lanterns as small lights. The first few are yours. */
export class Rising {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  /** `near`: the lanterns yours go up from, where you'll be close enough to know them. */
  constructor(from: Vector3[], near: Vector3[], many: number, yours: number) {
    const rand = seeded(24);
    const plane = new PlaneGeometry(2, 2);
    const geo = new InstancedBufferGeometry();
    geo.index = plane.index;
    geo.setAttribute('position', plane.getAttribute('position'));
    const at = new Float32Array(many * 4);
    const own = new Float32Array(many * 2);
    for (let i = 0; i < many; i++) {
      const mine = i < yours && near.length > 0;
      const p = (mine ? near[(i * 5 + 1) % near.length] : from[Math.floor(rand() * from.length)]) as Vector3;
      at.set([p.x, p.y + 0.4, p.z, rand()], i * 4);
      own.set([i < yours ? 1 : 0, rand()], i * 2);
    }
    geo.setAttribute('aFrom', new InstancedBufferAttribute(at, 4));
    geo.setAttribute('aOwn', new InstancedBufferAttribute(own, 2));
    geo.instanceCount = many;
    this.mesh = new Mesh(
      geo,
      new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uLevel: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute vec4 aFrom;
          attribute vec2 aOwn;
          uniform float uTime;
          varying vec2 vP;
          varying float vLight;
          varying float vYours;
          void main() {
            vP = position.xy;
            vYours = aOwn.x;
            float f = fract(uTime * (0.026 + 0.012 * aOwn.y) + aFrom.w);
            float up = f * f * 8.0 + f * 16.0;
            vec3 p = aFrom.xyz + vec3(sin(up * 0.5 + aFrom.w * 40.0) * (0.25 + up * 0.05), up, cos(up * 0.42 + aFrom.w * 70.0) * (0.25 + up * 0.05));
            vLight = smoothstep(0.0, 0.05, f) * smoothstep(1.0, 0.55, f) * (0.8 + 0.2 * sin(uTime * 2.0 + aFrom.w * 50.0));
            vec4 mv = viewMatrix * vec4(p, 1.0);
            float size = (0.15 + 0.11 * aOwn.x) * pow(max(1.0, -mv.z / 14.0), 0.5);
            // Folded paper, turning over as it goes.
            float turn = 0.5 * sin(uTime * (0.5 + aOwn.y * 0.6) + aFrom.w * 30.0);
            mv.xy += mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * position.xy * vec2(1.35, 1.0) * size;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uLevel;
          varying vec2 vP;
          varying float vLight;
          varying float vYours;
          void main() {
            float d = length(vP);
            float halo = max(0.0, 1.0 - d);
            // The envelope inside its light, and the fold of its flap.
            float page = smoothstep(0.42, 0.34, abs(vP.x)) * smoothstep(0.3, 0.22, abs(vP.y));
            float flap = 1.0 - 0.45 * smoothstep(0.07, 0.0, abs(vP.y - 0.24 + abs(vP.x) * 0.62)) * step(-0.1, vP.y);
            vec3 c = mix(vec3(1.0, 0.7, 0.36), vec3(1.0, 0.86, 0.5), vYours) * (halo * halo * 0.55 + page * flap * (1.3 + 1.2 * vYours));
            gl_FragColor = vec4(c * vLight * uLevel, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
  }

  update(clock: number, level: number) {
    this.mesh.material.uniforms.uTime!.value = clock;
    this.mesh.material.uniforms.uLevel!.value = level;
    this.mesh.visible = level > 0.01;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
