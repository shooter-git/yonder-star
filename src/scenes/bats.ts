import {
  AdditiveBlending,
  BufferGeometry,
  CatmullRomCurve3,
  type Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  FloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NearestFilter,
  PlaneGeometry,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  type Vector3,
} from 'three';
import { seeded } from '../engine/branches.ts';
import { shared } from '../engine/shared.ts';

/** Half a bat, drawn in bulbs: along the top of its wing from the head, and back under it (1 = half its span). */
const HALF_BAT: [number, number][] = [
  [0.06, 0.24], [0.13, 0.4], [0.2, 0.22], [0.36, 0.3], [0.53, 0.39], [0.7, 0.38], [0.86, 0.24], [1, 0.02],
  [0.85, -0.03], [0.73, -0.17], [0.62, -0.02], [0.49, -0.24], [0.37, -0.07], [0.24, -0.3], [0.1, -0.2],
];
/** The ones far off are drawn with fewer. */
const SPARE = [1, 3, 5, 7, 9, 11, 13];

/** A bat hung among the lamps of the tunnel: where, which way its back is, and its colour. */
export interface Perch {
  at: Vector3;
  out: Vector3;
  /** Which way its head is. */
  along: Vector3;
  color: Color;
  size: number;
}

const STEPS = 160;

const PLACE = /* glsl */ `
attribute vec3 aHome;
attribute vec3 aOut;
attribute vec3 aAlong;
attribute vec4 aColor;   // colour × brightness, half its span
attribute vec4 aBulb;    // where on the bat; an eye (1) or not, or how near its edge; perched to begin with (1) or not
attribute vec4 aOwn;     // when it goes, how fast, and two numbers of its own
uniform sampler2D tWay;
uniform float uLong;
uniform float uGone;     // since they let go (s), below zero before
uniform float uAwake;    // how far the first has opened its eyes
uniform float uYsTime;
vec3 way(float d) {
  float f = clamp(d / uLong, 0.0, 0.9999) * float(${STEPS - 1});
  int i = int(f);
  return mix(texelFetch(tWay, ivec2(i, 0), 0).xyz, texelFetch(tWay, ivec2(min(i + 1, ${STEPS - 1}), 0), 0).xyz, fract(f));
}
/** Where a point of this bat is, how much of it shows (x), and how far it's gone from its perch (y). */
vec3 place(vec2 b, out vec2 state) {
  float since = uGone - aOwn.x;
  float size = aColor.a;
  float own = aOwn.z * 6.2831853;
  float show = 1.0;
  // Hung up among the lamps, wings a little folded, breathing.
  vec3 side = normalize(cross(aAlong, aOut));
  float fold = 0.13 * sin(uYsTime * 1.1 + own);
  vec3 at = aHome + (side * b.x * (0.96 + 0.04 * cos(fold * 4.0)) + aAlong * b.y - aOut * abs(b.x) * (0.1 + fold * 0.5)) * size;
  float go = 0.0;
  if (since > 0.0) {
    // Let go: it drops, catches itself, and is off along the way with the rest.
    float d = since * aOwn.y + 0.6 * sin(since * 0.9 + own) + aOwn.w * uLong;
    vec3 p = way(d);
    vec3 f = normalize(way(d + 3.0) - p + vec3(1e-4));
    vec3 s = normalize(vec3(-f.z, 0.0, f.x));
    vec3 u = cross(s, f);
    // Together in the tunnel, spreading as they climb, drawn out into a ribbon far off.
    float wide = mix(1.35, 7.0, smoothstep(0.07, 0.24, d / uLong)) * mix(1.0, 0.6, smoothstep(0.4, 1.0, d / uLong));
    float turn = own + since * (0.4 + aOwn.z * 0.5) + d * 0.03;
    float reach = wide * (0.2 + 0.8 * sqrt(fract(aOwn.z * 17.13)));
    p += s * cos(turn) * reach * 1.3 + u * sin(turn) * reach * 0.7 + u * 0.5 * sin(since * 2.3 + own * 2.0);
    float beat = sin(uYsTime * (9.0 + 4.0 * aOwn.z) + own);
    float up = beat * 0.72 + 0.16;
    // Nose up a little and banked into the turn, so from below and behind you see the whole of it.
    vec3 lift = normalize(f * 0.72 + u * 0.7);
    vec3 over = normalize(cross(s, lift));
    vec3 flying = p + (s * b.x * cos(up) + over * (abs(b.x) * sin(up) + 0.06 * beat) + lift * b.y) * size;
    go = smoothstep(0.0, 0.7, since);
    at = aBulb.w > 0.5 ? mix(at - vec3(0.0, 1.4, 0.0) * since, flying, go) : flying;
    show = aBulb.w > 0.5 ? 1.0 : smoothstep(0.0, 0.35, since);
    show *= 1.0 - smoothstep(0.93, 1.0, d / uLong);
  } else if (aBulb.w < 0.5) show = 0.0;
  state = vec2(show, go);
  return at;
}`;

const VERTEX = /* glsl */ `
${PLACE}
uniform vec2 uRes;
varying vec3 vColor;
varying vec2 vP;
void main() {
  vec2 state;
  vec3 at = place(aBulb.xy, state);
  float size = aColor.a;
  vec3 c = aColor.rgb * state.x;
  if (aBulb.z > 0.5) {
    // Eyes: shut, until the first of them blinks, and then all of them just before they go.
    float first = 1.0 - step(0.0001, aOwn.z);
    float open = max(uAwake * first, smoothstep(-0.9, -0.5, uGone) * step(-5.0, uGone));
    c = vec3(1.0, 0.86, 0.5) * 11.0 * open * aBulb.w * (1.0 - state.y);
  } else c *= 0.9 + 0.1 * sin(uYsTime * 3.0 + aOwn.z * 6.28 + aBulb.x * 5.0);
  float r = aBulb.z > 0.5 ? 0.07 : 0.026 + size * 0.024;
  vec4 mv = viewMatrix * vec4(at, 1.0);
  float px = projectionMatrix[1][1] * uRes.y * 0.5 * r / max(0.05, -mv.z);
  float grow = max(1.0, max(1.2, uRes.y / 760.0) / px);
  // (a long way off a bat is one spark, not twenty)
  c *= pow(1.0 / grow, 1.55);
  vP = position.xy;
  vColor = c;
  gl_Position = max(c.r, max(c.g, c.b)) < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(mv.xy + position.xy * r * grow, mv.zw);
}`;

/** Its wings: a tube of light round the edge, and a little of it on the skin between. */
const WING_VERTEX = /* glsl */ `
${PLACE}
varying vec3 vColor;
varying float vEdge;
void main() {
  vec2 state;
  vec3 at = place(aBulb.xy, state);
  vEdge = aBulb.z;
  vec4 mv = viewMatrix * vec4(at, 1.0);
  vColor = aColor.rgb * state.x * exp(mv.z * 0.0028);
  gl_Position = state.x < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
}`;
const WING_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vEdge;
void main() {
  float d = 1.0 - vEdge;
  float w = max(0.035, fwidth(vEdge) * 1.2);
  float line = 1.0 - smoothstep(w * 0.4, w * 1.5, d);
  gl_FragColor = vec4(vColor * (line * 0.62 * min(1.0, 0.075 / w + 0.35) + 0.035 + 0.05 * vEdge * vEdge), 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying vec2 vP;
void main() {
  float d = length(vP);
  if (d >= 1.0) discard;
  float halo = (1.0 - d) * (1.0 - d);
  float core = smoothstep(0.5, 0.12, d);
  float peak = max(vColor.r, max(vColor.g, vColor.b));
  gl_FragColor = vec4(vColor * (halo * 0.4 + core) + vec3(peak) * core * core * 0.07, 1.0);
}`;

/**
 * Bats drawn in small bulbs. A handful hang among the tunnel's lamps, pretending to be part of it; when
 * they let go, all the others that were behind them come too, and they stream out over the river in a long
 * ribbon toward the city, as they do here on summer evenings.
 */
export class Bats {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly wings: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly texture: DataTexture;
  private readonly uniforms: { uGone: { value: number }; uAwake: { value: number } };
  /** The way they fly. */
  readonly way: CatmullRomCurve3;
  readonly long: number;

  constructor(perches: Perch[], way: Vector3[], count: number, colors: Color[]) {
    this.way = new CatmullRomCurve3(way, false, 'centripetal');
    this.long = this.way.getLength();
    const points = this.way.getSpacedPoints(STEPS - 1);
    const data = new Float32Array(STEPS * 4);
    points.forEach((p, i) => data.set([p.x, p.y, p.z, 1], i * 4));
    this.texture = new DataTexture(data, STEPS, 1, RGBAFormat, FloatType);
    this.texture.minFilter = this.texture.magFilter = NearestFilter;
    this.texture.needsUpdate = true;

    const rand = seeded(1100);
    const home: number[] = [];
    const out: number[] = [];
    const along: number[] = [];
    const color: number[] = [];
    const bulb: number[] = [];
    const own: number[] = [];
    const wing = { home: [] as number[], out: [] as number[], along: [] as number[], color: [] as number[], bulb: [] as number[], own: [] as number[] };
    const put = (to: typeof wing, p: Perch | null, c: Color, bright: number, size: number, x: number, y: number, more: number, o: number[]) => {
      to.home.push(...(p ? p.at.toArray() : [0, -50, 0]));
      to.out.push(...(p ? p.out.toArray() : [0, 1, 0]));
      to.along.push(...(p ? p.along.toArray() : [1, 0, 0]));
      to.color.push(c.r * bright, c.g * bright, c.b * bright, size);
      to.bulb.push(x, y, more, p ? 1 : 0);
      to.own.push(...o);
    };
    const bulbsOf = { home, out, along, color, bulb, own };
    const edge: [number, number][] = [[0, 0.2], ...HALF_BAT, [0, -0.36]];
    const add = (p: Perch | null, c: Color, bright: number, size: number, bulbs: [number, number, number][], o: [number, number, number, number]) => {
      for (const [x, y, eye] of bulbs) put(bulbsOf, p, c, bright, size, x, y, eye, o);
      // Its skin: each wing a fan from a spine down the wing's middle.
      for (const e of [-1, 1])
        for (let i = 0; i + 1 < edge.length; i++) {
          const [ax, ay] = edge[i] as [number, number];
          const [bx, by] = edge[i + 1] as [number, number];
          const mid = (x: number): [number, number] => [Math.min(0.8, x * 0.8), 0.08 + 0.1 * Math.sin(Math.min(1, x) * 2.6)];
          const [mx, my] = mid(ax);
          const [nx, ny] = mid(bx);
          for (const [x, y, k] of [[ax, ay, 1], [bx, by, 1], [mx, my, 0], [bx, by, 1], [nx, ny, 0], [mx, my, 0]] as const) put(wing, p, c, bright, size, e * x, y, k, o);
        }
    };
    const full: [number, number, number][] = HALF_BAT.flatMap(([x, y]) => [[x, y, 0], [-x, y, 0]] as [number, number, number][]);
    full.push([0.055, 0.12, 1], [-0.055, 0.12, 1]);
    const few: [number, number, number][] = SPARE.flatMap((i) => {
      const [x, y] = HALF_BAT[i] as [number, number];
      return [[x, y, 0], [-x, y, 0]] as [number, number, number][];
    });
    perches.forEach((p, i) => {
      // (the nearest point of the way to where it hangs, so it joins the stream there; the first is the one that wakes)
      let best = 0;
      let near = Infinity;
      points.forEach((q, k) => {
        const d = q.distanceTo(p.at);
        if (d < near) {
          near = d;
          best = k;
        }
      });
      add(p, p.color, 7.5, p.size, full, [i === 0 ? 0 : 0.5 + rand() * 1.4, 12.5 + rand() * 2, i === 0 ? 0 : rand() * 0.98 + 0.01, i === 0 ? 0 : best / STEPS]);
    });
    for (let i = 0; i < count; i++) {
      const c = colors[Math.floor(rand() * colors.length)] as Color;
      // Thick at first, then thinning, then stragglers.
      const when = 0.6 + (i / count) ** 1.5 * 17;
      add(null, c, 6.4, 0.55 + rand() * 0.45, i % 3 === 0 ? few : few.filter((_, k) => k % 7 < 2), [when, 11.5 + rand() * 3, 0.01 + rand() * 0.98, 0.0002]);
    }
    const plane = new PlaneGeometry(2, 2);
    const geo = new InstancedBufferGeometry();
    geo.index = plane.index;
    geo.setAttribute('position', plane.getAttribute('position'));
    for (const [name, a, n] of [['aHome', home, 3], ['aOut', out, 3], ['aAlong', along, 3], ['aColor', color, 4], ['aBulb', bulb, 4], ['aOwn', own, 4]] as const)
      geo.setAttribute(name, new InstancedBufferAttribute(new Float32Array(a), n));
    geo.instanceCount = home.length / 3;
    this.uniforms = { uGone: { value: -10 }, uAwake: { value: 0 } };
    const all = { ...this.uniforms, tWay: { value: this.texture }, uLong: { value: this.long }, uYsTime: shared.uYsTime };
    const skin = new BufferGeometry();
    for (const [name, a, n] of [['aHome', wing.home, 3], ['aOut', wing.out, 3], ['aAlong', wing.along, 3], ['aColor', wing.color, 4], ['aBulb', wing.bulb, 4], ['aOwn', wing.own, 4]] as const) skin.setAttribute(name, new Float32BufferAttribute(a, n));
    skin.setAttribute('position', skin.getAttribute('aHome'));
    this.wings = new Mesh(skin, new ShaderMaterial({ vertexShader: WING_VERTEX, fragmentShader: WING_FRAGMENT, uniforms: all, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide }));
    this.wings.frustumCulled = false;
    this.wings.renderOrder = 10;
    this.mesh = new Mesh(
      geo,
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: { ...all, uRes: { value: new Vector2(1, 1) } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.mesh.add(this.wings);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
    const size = new Vector2();
    this.mesh.onBeforeRender = (renderer) => {
      renderer.getDrawingBufferSize(size);
      (this.mesh.material.uniforms.uRes!.value as Vector2).copy(size);
    };
  }

  /** `gone`: how long since they let go (s; below zero before). `awake`: how far the first has opened its eyes. */
  update(gone: number, awake: number) {
    this.uniforms.uGone.value = gone;
    this.uniforms.uAwake.value = awake;
  }

  dispose() {
    for (const m of [this.mesh, this.wings]) {
      m.geometry.dispose();
      m.material.dispose();
    }
    this.texture.dispose();
  }
}
