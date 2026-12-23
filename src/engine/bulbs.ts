import {
  AddEquation,
  BufferAttribute,
  type Color,
  CustomBlending,
  DataTexture,
  DoubleSide,
  FloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NearestFilter,
  OneFactor,
  type PerspectiveCamera,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
  ZeroFactor,
} from 'three';
import { shared } from './shared.ts';

/** How many places the Star's gold is kept at. */
export const PAST = 20;

/** One light on a string. */
export interface Bulb {
  position: Vector3;
  color: Color;
  /** Radius of its glow (m). */
  size: number;
  /** Brightness (linear light units at its middle). */
  brightness: number;
}

/** Where every light goes in one figure of the kaleidoscope (see src/scenes/figures.ts). */
export interface Figure {
  /** Per light: x, z (the figure is about 1 across from its middle), mirrored (−1/1, 0 neither), size. */
  place: Float32Array;
  /** Per light: colour, and a number of its own (0–1). */
  color: Float32Array;
}

const VERTEX = /* glsl */ `
#define SEGMENTS ${'SEGS'}
#define PAST ${'PASTS'}
attribute vec3 aRib;      // how far along its trail (0–1), which side, and which end cap (−1, 0, 1)
attribute vec3 aAt;       // where it hangs
attribute vec4 aColor;    // colour × brightness, size
attribute vec2 aSeed;     // a number of its own, its place in the figures
uniform vec2 uRes;
uniform float uMinPx;
uniform vec3 uEye;
uniform float uTrail;     // how long its trail of light is (radians round the upright through you)
uniform float uFigTrail;  // the same once it's in a figure
uniform float uLoose;     // 0 on its string, 1 in the kaleidoscope
uniform sampler2D tFigures;
uniform ivec2 uFigSize;   // lights per row, rows per figure
uniform vec2 uFig;        // the figure you're leaving, the figure you're coming to
uniform float uMorph;
uniform float uFigTurn;
uniform vec3 uFigShape;   // height above the eye, size, time
uniform vec4 uStar;       // where the Star is, how strongly the lights near it answer
uniform vec4 uPast[PAST];  // where the Star was a moment ago, and how much of its gold is left there
uniform vec2 uRing;       // a ring of light travelling down the tree: its height, its strength
uniform float uLevel;
uniform float uEcho;     // 0 the lights themselves, 1 their reflection beyond the figure's edge
uniform float uYsTime;
varying vec3 vColor;
varying vec2 vCap;

vec4 figure(int id, float which, int part) {
  int row = id / uFigSize.x;
  int col = id - row * uFigSize.x;
  return texelFetch(tFigures, ivec2(col * 2 + part, row + int(which + 0.5) * uFigSize.y), 0);
}

// A place in a figure, alive: the two mirrored halves of each part breathe toward and away from
// each other, as the glass in a kaleidoscope does.
vec3 inFigure(vec4 f, float seed) {
  float r = length(f.xy);
  float a = atan(f.y, f.x);
  float t = uFigShape.z;
  a += f.z * (0.055 * sin(t * 0.9 + r * 5.0) + 0.03 * sin(t * 1.7 - r * 9.0));
  r *= 1.0 + 0.05 * sin(t * 0.8 - r * 4.0) + 0.012 * sin(t * 2.3 + seed * 6.28);
  a += uFigTurn;
  // The mirrors go on repeating past the edge, each light answered by its reflection.
  if (uEcho > 0.5) r = 2.46 - r;
  return vec3(cos(a) * r * uFigShape.y, uFigShape.x, sin(a) * r * uFigShape.y);
}

vec3 turned(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
}

void main() {
  float seed = aSeed.x;
  int id = int(aSeed.y + 0.5);
  // On its string, stirring a little in the air.
  vec3 at = aAt;
  float low = 1.0 - clamp(aAt.y / 46.0, 0.0, 1.0);
  at.x += sin(uYsTime * 0.7 + aAt.y * 0.12 + aAt.z * 0.2) * 0.05 * low;
  at.z += cos(uYsTime * 0.6 + aAt.y * 0.1 + aAt.x * 0.2) * 0.05 * low;
  vec3 rel = at - uEye;
  vec3 color = aColor.rgb;
  float size = aColor.a;
  float trail = uTrail;

  // The Star going by sets its neighbours ringing; a ring of light runs down the tree.
  float near = length(at - uStar.xyz);
  float ring = (at.y - uRing.x) / 1.5;
  float wake = uStar.w * exp(-near * near / 5.0) + uRing.y * exp(-ring * ring);
  color *= 1.0 + 3.2 * wake;
  // Every light it has brushed past stays gold for a moment.
  if (uStar.w > 0.0) {
    float gold = 0.0;
    for (int i = 0; i < PAST; i++) {
      vec3 d = at - uPast[i].xyz;
      gold = max(gold, uPast[i].w * exp(-dot(d, d) / 4.2));
    }
    color = mix(color, vec3(13.0, 7.2, 2.3), min(1.0, gold * 1.15) * 0.95);
    size *= 1.0 + 1.0 * gold;
  }
  size *= 1.0 + 0.55 * min(wake, 1.5);

  if (uLoose > 0.0) {
    // It lets go in its own time.
    float k = clamp(uLoose * 1.55 - seed * 0.55, 0.0, 1.0);
    k = k * k * (3.0 - 2.0 * k);
    float m = clamp(uMorph * 1.5 - fract(seed * 7.31) * 0.5, 0.0, 1.0);
    m = m * m * m * (m * (m * 6.0 - 15.0) + 10.0);
    vec4 fa = figure(id, uFig.x, 0);
    vec4 fb = figure(id, uFig.y, 0);
    vec3 pa = inFigure(fa, seed);
    vec3 pb = inFigure(fb, seed);
    vec3 there = mix(pa, pb, m);
    // Between figures the lights swing round a little on the way, mirrored like everything else.
    there = turned(there, sin(m * 3.14159) * 0.22 * mix(fa.z, fb.z, m));
    vec4 ca = figure(id, uFig.x, 1);
    vec4 cb = figure(id, uFig.y, 1);
    vec3 tint = mix(ca.rgb, cb.rgb, m);
    float s = mix(fa.w, fb.w, m);
    float shimmer = 1.0 + 0.35 * sin(uFigShape.z * 2.1 - length(there.xz) * 0.7 + seed * 1.5);
    float d0 = length(rel);
    float d1 = length(there);
    vec3 way = normalize(mix(rel / d0, there / d1, k) + vec3(0.0, 0.0001, 0.0));
    rel = way * mix(d0, d1, k);
    color = mix(color, tint * 3.0 * shimmer * step(0.001, s), k);
    size = mix(size, 0.2 * s, k);
    trail = mix(uTrail, uFigTrail, k);
  }

  // The trail: where this light was a moment ago, as you turned.
  float t = aRib.x;
  vec4 clip = projectionMatrix * viewMatrix * vec4(uEye + turned(rel, trail * t), 1.0);
  float step1 = 0.5 / float(SEGMENTS);
  vec4 before = projectionMatrix * viewMatrix * vec4(uEye + turned(rel, trail * (t - step1)), 1.0);
  vec4 after = projectionMatrix * viewMatrix * vec4(uEye + turned(rel, trail * (t + step1)), 1.0);
  if (min(clip.w, min(before.w, after.w)) < 0.4) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vColor = vec3(0.0);
    vCap = vec2(0.0);
    return;
  }
  vec2 along = (after.xy / after.w - before.xy / before.w) * uRes * 0.5;
  float px = length(along);
  vec2 dir = px > 1e-4 ? along / px : vec2(1.0, 0.0);
  float wide = projectionMatrix[1][1] * uRes.y * 0.5 * size / clip.w;
  float w = max(wide, uMinPx);
  vec2 off = (vec2(-dir.y, dir.x) * aRib.y + dir * aRib.z) * w;
  gl_Position = clip;
  gl_Position.xy += off / (uRes * 0.5) * clip.w;
  vCap = vec2(aRib.z, aRib.y);
  // The same light spread along a trail is dimmer at each spot (though less than it should be: the
  // eye keeps it), and a light too small for a pixel is dimmer too. The trail fades to its end.
  float len = px * float(SEGMENTS);
  float spread = 1.0 / (1.0 + 0.3 * len / w);
  float small = min(1.0, wide * wide / (w * w) * 1.6);
  float fade = trail == 0.0 ? 1.0 : mix(1.0, 0.25, t * smoothstep(0.02, 0.3, abs(trail)));
  vColor = color * spread * small * fade * uLevel;
  if (uEcho > 0.5) vColor *= 0.42 * uLoose * uLoose * uLoose;
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying vec2 vCap;
void main() {
  float d = length(vCap);
  if (d >= 1.0) discard;
  float halo = (1.0 - d) * (1.0 - d);
  float core = smoothstep(0.5, 0.12, d);
  // The filament burns toward white; its glow keeps the colour.
  float peak = max(vColor.r, max(vColor.g, vColor.b));
  vec3 c = vColor * (halo * 0.4 + core) + vec3(peak) * core * core * 0.05;
  gl_FragColor = vec4(c, 1.0);
}
`;

/**
 * Thousands of small lights that stay lights however fast you turn: each is drawn as a dot, or, as
 * you spin, as the arc it traces in your eye (a real arc round the upright through you, not a blur
 * of the picture). They can also let go of their strings and gather into the figures of a
 * kaleidoscope overhead. One draw call.
 */
export class Bulbs {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly count: number;
  /** The same lights reflected past the figure's edge (shown only among the figures). */
  readonly echo: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private figures: DataTexture | null = null;

  constructor(bulbs: Bulb[], options: { segments: number }) {
    this.count = bulbs.length;
    const n = options.segments;
    // A ribbon with round ends: the caps, then the length between them.
    const rib: number[] = [0, -1, -1, 0, 1, -1];
    for (let i = 0; i <= n; i++) rib.push(i / n, -1, 0, i / n, 1, 0);
    rib.push(1, -1, 1, 1, 1, 1);
    const index: number[] = [];
    for (let i = 0; i < n + 2; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    const geo = new InstancedBufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(rib), 3));
    geo.setAttribute('aRib', geo.getAttribute('position'));
    geo.setIndex(index);
    const at = new Float32Array(bulbs.length * 3);
    const color = new Float32Array(bulbs.length * 4);
    const seed = new Float32Array(bulbs.length * 2);
    bulbs.forEach((b, i) => {
      b.position.toArray(at, i * 3);
      color.set([b.color.r * b.brightness, b.color.g * b.brightness, b.color.b * b.brightness, b.size], i * 4);
      seed.set([(i * 0.61803398875) % 1, i], i * 2);
    });
    geo.setAttribute('aAt', new InstancedBufferAttribute(at, 3));
    geo.setAttribute('aColor', new InstancedBufferAttribute(color, 4));
    geo.setAttribute('aSeed', new InstancedBufferAttribute(seed, 2));
    geo.instanceCount = bulbs.length;
    const material = new ShaderMaterial({
      vertexShader: VERTEX.replace('SEGS', String(n)).replace('PASTS', String(PAST)),
      fragmentShader: FRAGMENT,
      uniforms: {
        uRes: { value: new Vector2(1, 1) },
        uMinPx: { value: 1.6 },
        uEye: { value: new Vector3() },
        uTrail: { value: 0 },
        uFigTrail: { value: 0 },
        uLoose: { value: 0 },
        tFigures: { value: null },
        uFigSize: { value: [1, 1] },
        uFig: { value: new Vector2(0, 0) },
        uMorph: { value: 0 },
        uFigTurn: { value: 0 },
        uFigShape: { value: new Vector3(30, 12, 0) },
        uStar: { value: [0, 0, 0, 0] },
        uPast: { value: Array.from({ length: PAST }, () => new Vector4(0, 0, 0, 0)) },
        uRing: { value: new Vector2(100, 0) },
        uLevel: { value: 1 },
        uEcho: { value: 0 },
        uYsTime: shared.uYsTime,
      },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
    });
    this.mesh = new Mesh(geo, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    const size = new Vector2();
    this.mesh.onBeforeRender = (renderer: WebGLRenderer, _s, camera) => {
      renderer.getDrawingBufferSize(size);
      const u = material.uniforms;
      (u.uRes!.value as Vector2).copy(size);
      u.uMinPx!.value = Math.max(1.35, size.y / 640);
      (u.uEye!.value as Vector3).setFromMatrixPosition((camera as PerspectiveCamera).matrixWorld);
    };
    const mirrored = material.clone();
    // (sharing every value but the one that makes it a reflection)
    mirrored.uniforms = { ...material.uniforms, uEcho: { value: 1 } };
    this.echo = new Mesh(geo, mirrored);
    this.echo.frustumCulled = false;
    this.echo.renderOrder = 9;
    this.echo.visible = false;
    this.mesh.add(this.echo);
  }

  get uniforms() {
    return this.mesh.material.uniforms;
  }

  /** The figures the lights can gather into, each with a place for every light. */
  setFigures(figures: Figure[], perRow: number) {
    const rows = Math.ceil(this.count / perRow);
    const data = new Float32Array(perRow * 2 * rows * figures.length * 4);
    figures.forEach((f, k) => {
      for (let i = 0; i < this.count; i++) {
        const row = Math.floor(i / perRow) + k * rows;
        const o = (row * perRow * 2 + (i % perRow) * 2) * 4;
        data.set(f.place.subarray(i * 4, i * 4 + 4), o);
        data.set(f.color.subarray(i * 4, i * 4 + 4), o + 4);
      }
    });
    this.figures?.dispose();
    const t = new DataTexture(data, perRow * 2, rows * figures.length, RGBAFormat, FloatType);
    t.minFilter = NearestFilter;
    t.magFilter = NearestFilter;
    t.needsUpdate = true;
    this.figures = t;
    this.uniforms.tFigures!.value = t;
    this.uniforms.uFigSize!.value = [perRow, rows];
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.echo.material.dispose();
    this.figures?.dispose();
  }
}

