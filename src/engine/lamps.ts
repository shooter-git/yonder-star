import {
  AdditiveBlending,
  type Color,
  DataTexture,
  FloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NearestFilter,
  type PerspectiveCamera,
  PlaneGeometry,
  RGBAFormat,
  ShaderMaterial,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';
import { shared } from './shared.ts';

/** One small light: on a branch, in a net, along a tube. */
export interface Lamp {
  at: Vector3;
  color: Color;
  /** Radius of its glow (m). */
  size: number;
  brightness: number;
  /** Which group it belongs to: groups brighten and flash together (0 if left out: always on). */
  cell?: number;
  /** Part of a falling light: how far down its tube it is (0 at the top, 1 at the bottom). */
  fall?: number;
  /** A number of its own (0–1): when it twinkles, when its tube falls. */
  own?: number;
  /** Which way it faces across the ground (radians, from +x toward +z), if it's in a net: seen from the side it's dim. */
  face?: number;
}

const VERTEX = /* glsl */ `
attribute vec3 aAt;
attribute vec4 aColor;    // colour × brightness, size
attribute vec4 aOwn;      // group, how far down its tube (−1: not in one), a number of its own, which way it faces (9: every way)
uniform sampler2D tCells; // per group: level, flash
uniform vec2 uRes;
uniform float uMinPx;
uniform float uYsTime;
uniform float uShine;     // 0 the lamps themselves, 1 their light lying in the water
uniform sampler2D tRoad;
uniform vec4 uRoad;
uniform float uShineGain;
varying vec3 vColor;
varying vec2 vP;
void main() {
  vec4 cell = texelFetch(tCells, ivec2(int(aOwn.x + 0.5), 0), 0);
  vec3 c = aColor.rgb * cell.r * (1.0 + 2.2 * cell.g);
  c *= 0.93 + 0.07 * sin(uYsTime * (1.0 + aOwn.z * 2.6) + aOwn.z * 61.0);
  if (aOwn.w < 8.0) c *= mix(0.1, 1.0, smoothstep(0.02, 0.34, abs(dot(vec2(cos(aOwn.w), sin(aOwn.w)), normalize(cameraPosition.xz - aAt.xz)))));
  float size = aColor.a * (1.0 + 0.45 * cell.g);
  if (aOwn.y >= 0.0) {
    // A light falling down its tube, bright at its head, fading behind it.
    float d = fract(uYsTime * 0.36 + aOwn.z) * 2.6 - aOwn.y;
    c *= 0.05 + (d > 0.0 ? 2.4 * exp(-d * 5.5) * smoothstep(0.0, 0.05, d) : 0.0);
  }
  vP = position.xy;
  float focal = projectionMatrix[1][1] * uRes.y * 0.5;
  if (uShine < 0.5) {
    vec4 mv = modelViewMatrix * vec4(aAt, 1.0);
    float px = focal * size / max(0.05, -mv.z);
    float grow = max(1.0, uMinPx / px);
    c *= pow(1.0 / grow, 1.7);
    gl_Position = projectionMatrix * vec4(mv.xy + position.xy * size * grow, mv.zw);
  } else {
    // Where the road shows it: on the way from the eye to its mirror image under the ground.
    vec3 eye = cameraPosition;
    vec3 lit = (modelMatrix * vec4(aAt, 1.0)).xyz;
    float t = eye.y / (eye.y + lit.y);
    vec3 hit = vec3(mix(eye.xz, lit.xz, t), 0.0).xzy;
    float road = texture2D(tRoad, (hit.xz - uRoad.xy) / uRoad.zw).r;
    float far = length(vec3(lit.x - eye.x, lit.y + eye.y, lit.z - eye.z));
    float steep = (lit.y + eye.y) / far;
    // More of it the lower you look across the surface, as on any water.
    c *= uShineGain * smoothstep(0.35, 0.75, road) * (0.06 + 0.94 * pow(max(0.0, 1.0 - steep), 3.0));
    vec4 mv = viewMatrix * vec4(hit, 1.0);
    float r = size * t;
    float wide = r * 3.2 + 0.0035 * -mv.z;
    float px = focal * wide / max(0.05, -mv.z);
    float grow = max(1.0, 1.6 / px);
    c /= grow;
    // Far off, the lights that would pile up on each other in the road thin out.
    c *= 1.0 / (1.0 + 0.0016 * mv.z * mv.z);
    gl_Position = projectionMatrix * vec4(mv.x + position.x * wide * grow, mv.y + position.y * wide * grow * 5.5, mv.zw);
    // Lying on the road, not standing in it: a little nearer than it is, so the ground doesn't cut it (and its near
    // end as near as the road under that is).
    vec3 end = vec3(mv.xy + position.xy * wide * grow * vec2(1.0, 5.5), mv.z);
    float under = -dot((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, end);
    float reach = position.y < 0.0 ? clamp(eye.y / max(0.001, under), 0.0, 1.0) : 1.0;
    vec4 nearer = projectionMatrix * vec4(0.0, 0.0, min(-0.15, mv.z * 0.9 * reach), 1.0);
    gl_Position.z = nearer.z / nearer.w * gl_Position.w;
    if (road < 0.3 || mv.z > -0.3) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
  vColor = c;
}`;

const FRAGMENT = /* glsl */ `
uniform float uShine;
varying vec3 vColor;
varying vec2 vP;
void main() {
  float d = length(vP);
  if (d >= 1.0) discard;
  vec3 c;
  if (uShine < 0.5) {
    float halo = (1.0 - d) * (1.0 - d);
    float core = smoothstep(0.5, 0.12, d);
    float peak = max(vColor.r, max(vColor.g, vColor.b));
    c = vColor * (halo * 0.4 + core) + vec3(peak) * core * core * 0.05;
  } else {
    float soft = 1.0 - d * d;
    c = vColor * soft * soft * soft;
  }
  gl_FragColor = vec4(c, 1.0);
}`;

/**
 * Tens of thousands of small lights in one draw call, in groups that can brighten and flash (the
 * patches of a quilt), and the same lights lying in a river. For lights you walk among; the
 * ones that have to streak and fly are Bulbs.
 */
export class Lamps {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /** Their light in the water, if there's water. */
  readonly shine: Mesh<InstancedBufferGeometry, ShaderMaterial> | null = null;
  readonly count: number;
  private readonly cells: Float32Array;
  private readonly texture: DataTexture;

  constructor(
    lamps: Lamp[],
    options: {
      cells?: number;
      /** Water (red where it is) and where it lies; one in `every` lamps shows in it. (Never a road: dry ground mirrors nothing.) */
      road?: { mask: Texture; bounds: Vector4; every: number; gain?: number };
    } = {},
  ) {
    this.count = lamps.length;
    const cells = options.cells ?? 1;
    this.cells = new Float32Array(cells * 4);
    for (let i = 0; i < cells; i++) this.cells[i * 4] = 1;
    this.texture = new DataTexture(this.cells, cells, 1, RGBAFormat, FloatType);
    this.texture.minFilter = this.texture.magFilter = NearestFilter;
    this.texture.needsUpdate = true;
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        tCells: { value: this.texture },
        uRes: { value: new Vector2(1, 1) },
        uMinPx: { value: 1.4 },
        uYsTime: shared.uYsTime,
        uShine: { value: 0 },
        tRoad: { value: options.road?.mask ?? null },
        uRoad: { value: options.road?.bounds ?? new Vector4(0, 0, 1, 1) },
        uShineGain: { value: (options.road?.gain ?? 1) * (options.road?.every ?? 1) * 0.02 },
      },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.mesh = this.layer(lamps, material, 10);
    if (options.road) {
      const every = options.road.every;
      const wet = material.clone();
      wet.uniforms = { ...material.uniforms, uShine: { value: 1 } };
      this.shine = this.layer(lamps.filter((l, i) => i % every === 0 && l.fall === undefined), wet, 6);
      this.mesh.add(this.shine);
    }
  }

  private layer(lamps: Lamp[], material: ShaderMaterial, order: number) {
    const plane = new PlaneGeometry(2, 2);
    const geo = new InstancedBufferGeometry();
    geo.index = plane.index;
    geo.setAttribute('position', plane.getAttribute('position'));
    const at = new Float32Array(lamps.length * 3);
    const color = new Float32Array(lamps.length * 4);
    const own = new Float32Array(lamps.length * 4);
    lamps.forEach((l, i) => {
      at.set([l.at.x, l.at.y, l.at.z], i * 3);
      color.set([l.color.r * l.brightness, l.color.g * l.brightness, l.color.b * l.brightness, l.size], i * 4);
      own.set([l.cell ?? 0, l.fall ?? -1, l.own ?? (i * 0.6180339887) % 1, l.face ?? 9], i * 4);
    });
    geo.setAttribute('aAt', new InstancedBufferAttribute(at, 3));
    geo.setAttribute('aColor', new InstancedBufferAttribute(color, 4));
    geo.setAttribute('aOwn', new InstancedBufferAttribute(own, 4));
    geo.instanceCount = lamps.length;
    const mesh = new Mesh(geo, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    const size = new Vector2();
    mesh.onBeforeRender = (renderer: WebGLRenderer, _s, _c) => {
      void (_c as PerspectiveCamera);
      renderer.getDrawingBufferSize(size);
      (material.uniforms.uRes!.value as Vector2).copy(size);
      material.uniforms.uMinPx!.value = Math.max(1.3, size.y / 680);
    };
    return mesh;
  }

  /** How bright a group is (1 as made), and how strongly it's flashing (0–1). */
  set(cell: number, level: number, flash = 0) {
    this.cells[cell * 4] = level;
    this.cells[cell * 4 + 1] = flash;
    this.texture.needsUpdate = true;
  }

  dispose() {
    for (const m of [this.mesh, this.shine]) {
      m?.geometry.dispose();
      m?.material.dispose();
    }
    this.texture.dispose();
  }
}
