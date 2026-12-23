import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  type PerspectiveCamera,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';
import { Bulbs, type Figure } from '../engine/bulbs.ts';
import type { Walker } from '../engine/rig.ts';
import { shared } from '../engine/shared.ts';
import type { Star } from '../engine/star.ts';
import { FOLDS } from './figures.ts';
import { Glass } from './glass.ts';
import type { LightTree } from './lightTree.ts';

/** How high overhead the figures hang (m). */
const OVERHEAD = 30;
/**
 * The spin is cut to its music ("Kaleidoscope", bars of two seconds): four bars winding up, then the
 * lights leave their strings, and a figure to every four bars, each arriving on the bar line.
 */
const GATHER = 8;
const PHRASE = 8;
const CHANGE = 2.6;
/** All of it, once through: the winding up and the six figures (s). */
export const ONCE_THROUGH = GATHER + PHRASE * FOLDS.length;

const ease = (k: number) => {
  const t = Math.max(0, Math.min(1, k));
  return t * t * (3 - 2 * t);
};
const between = (a: number, b: number, v: number) => ease((v - a) / (b - a));

export type SpinEvent = 'lift' | 'turn' | 'gather' | 'figure' | 'release' | 'land';

/**
 * Taking the Star by the hands and turning round and round under the tree, looking straight up.
 * The lamps stretch into threads of light, the threads into rings; then, when the spin catches up
 * with them, they let go of their strings and become a kaleidoscope. Let go and they fly home, the
 * turning runs down, and you're left looking out across the field.
 *
 * With reduced motion you stand still and nothing whirls: the lights simply gather overhead and
 * change slowly from one figure to the next.
 */
export class Spin {
  readonly group = new Group();
  phase: 'off' | 'turning' | 'landing' = 'off';
  /** How long it's been held (s). */
  held = 0;
  /** How fast you're turning (radians a second). */
  speed = 0;
  /** How far the lights have left their strings (0–1). */
  loose = 0;
  onEvent: ((e: SpinEvent, n: number) => void) | null = null;
  /** How far into its music the spin is (s), if the music's playing. */
  clock: (() => number | null) | null = null;

  private readonly glass: Glass;
  private readonly moon: Bulbs;
  private readonly hands: Mesh<BufferGeometry, ShaderMaterial>;
  private lift = 0;
  private fromPitch = 0;
  private startYaw = 0;
  private turned = 0;
  private gatherYaw = 0;
  private morph = 0;
  private figClock = 0;
  private figure = 0;
  private gathered = false;
  private trail = 0;
  private grip = 0;
  private readonly from = new Vector3();
  private land = { t: 0, long: 1, yaw: 0, by: 0, speed: 0, pitch: 0 };

  constructor(
    private readonly tree: LightTree,
    private readonly star: Star,
    private readonly walker: Walker,
    private readonly camera: PerspectiveCamera,
    private readonly still: boolean,
    private readonly echoes: boolean,
    private readonly moonDir: Vector3,
    /** How many times each figure repeats, and how fast you turn (1 as the first time). */
    private readonly folds: number[] = FOLDS,
    private readonly pace = 1,
  ) {
    this.glass = new Glass();
    // The moon was all but overhead that night, so it turns with everything else, and becomes the
    // middle of every figure.
    this.moon = new Bulbs([{ position: new Vector3(), color: new Color(1, 0.94, 0.82), size: 3.3, brightness: 2 }], { segments: 40 });
    const middle: Figure = { place: new Float32Array([0, 0, 0, 6.5]), color: new Float32Array([0.62, 0.55, 0.45, 0]) };
    this.moon.setFigures(this.folds.map(() => middle), 1);
    this.moon.mesh.visible = false;
    this.hands = threads();
    this.group.add(this.glass.mesh, this.moon.mesh, this.hands);
  }

  /** Whether the view is out of your hands just now. */
  get active() {
    return this.phase !== 'off';
  }

  begin() {
    if (this.active) return;
    const { walker, star } = this;
    this.phase = 'turning';
    this.held = this.speed = this.loose = this.lift = this.turned = this.trail = this.morph = this.figClock = this.grip = 0;
    this.figure = 0;
    this.gathered = false;
    walker.held = true;
    this.fromPitch = walker.pitch;
    this.startYaw = walker.yaw;
    this.from.copy(star.position);
    star.led = true;
    this.onEvent?.('lift', 0);
  }

  /** Lets go: the lights go home, the turning runs down, and you end up facing `toward`. */
  release(toward: number) {
    if (this.phase !== 'turning') return;
    this.phase = 'landing';
    const tau = Math.PI * 2;
    let by = (((toward - this.walker.yaw) % tau) + tau) % tau;
    if (this.still) {
      if (by > Math.PI) by -= tau;
    } else if (by < 1.1) by += tau;
    this.land = { t: 0, long: Math.max(3.4, Math.abs(by) * 1.12), yaw: this.walker.yaw, by, speed: this.speed, pitch: this.walker.pitch };
    this.onEvent?.('release', 0);
  }

  update(dt: number) {
    if (!this.active) {
      this.grip = Math.max(0, this.grip - dt * 2);
      this.draw(dt);
      return;
    }
    const { walker, still } = this;
    const before = walker.yaw;
    if (this.phase === 'turning') {
      // The music keeps the time (while there is any).
      const heard = this.clock?.() ?? null;
      this.held += dt;
      if (heard !== null && heard >= 0) this.held += (heard - this.held) * (Math.abs(heard - this.held) > 0.4 ? 1 : 1 - Math.exp(-dt * 4));
      const h = this.held;
      this.grip = Math.min(1, this.grip + dt * 1.4);
      this.lift = Math.min(1, this.lift + dt / 3.2);
      // Faster and faster; then, as the lights gather, slower: they've caught up with you.
      const want = still ? 0 : (0.28 + 1.05 * between(0.6, 6.5, h) - 0.82 * between(GATHER, GATHER + 3.5, h)) * this.pace;
      this.speed += (want * between(0, 1.2, h) - this.speed) * (1 - Math.exp(-dt * 2.2));
      walker.yaw += this.speed * dt;
      walker.pitch = this.fromPitch + (1.535 - this.fromPitch) * ease(this.lift);
      // How long the eye keeps a light: the longer you turn, the longer it lingers.
      const keep = 0.05 + 0.4 * between(0.8, 4, h) + 1.5 * between(3.5, GATHER, h);
      this.trail += (Math.min(2.3, (this.speed / Math.max(0.4, this.pace)) * keep) - this.trail) * (1 - Math.exp(-dt * 5));
      const gatherAt = still ? 3.5 : GATHER;
      if (h > gatherAt) {
        if (!this.gathered) {
          this.gathered = true;
          this.gatherYaw = walker.yaw;
          this.onEvent?.('gather', 0);
        }
        this.loose = Math.min(1, this.loose + dt / (still ? 5 : 3));
      }
    } else {
      const l = this.land;
      l.t += dt;
      const u = Math.min(1, l.t / l.long);
      // From the speed you were turning to a stop, exactly at the heading wanted.
      const u2 = u * u;
      const u3 = u2 * u;
      walker.yaw = l.yaw + l.speed * l.long * (u3 - 2 * u2 + u) + l.by * (3 * u2 - 2 * u3);
      this.speed = dt > 0 ? (walker.yaw - before) / dt : this.speed;
      this.loose = Math.max(0, this.loose - dt / 1.9);
      this.trail += (Math.min(1.6, Math.abs(this.speed) * (0.12 + 0.9 * (1 - u))) - this.trail) * (1 - Math.exp(-dt * 3));
      walker.pitch = l.pitch + (0.03 - l.pitch) * between(0.3, 1, u);
      // Everything's still going round, a little, when you stop.
      walker.roll = still ? 0 : Math.sin(l.t * 2.1) * 0.035 * between(0.55, 0.9, u) * (1 - between(0.85, 1, u));
      this.grip = Math.max(0, this.grip - dt * 2.4);
      if (u >= 1) {
        this.phase = 'off';
        this.trail = this.loose = this.speed = 0;
        walker.held = false;
        walker.roll = 0;
        walker.yaw = Math.atan2(Math.sin(walker.yaw), Math.cos(walker.yaw));
        this.onEvent?.('land', 0);
      }
    }
    if (this.phase === 'turning') {
      const n = Math.floor(Math.abs(walker.yaw - this.startYaw) / (Math.PI * 2));
      if (n > this.turned) {
        this.turned = n;
        this.onEvent?.('turn', n);
      }
    }
    this.draw(dt);
  }

  /** Where the Star is while you hold it: out in front of you at arm's length, leaning back. */
  hold(out: Vector3, blend: number) {
    const { camera, walker } = this;
    const half = (camera.fov * Math.PI) / 360;
    const down = half * (camera.aspect < 1 ? 0.6 : 0.68);
    const reach = 2.3;
    const fx = -Math.sin(walker.yaw);
    const fz = -Math.cos(walker.yaw);
    // Before you look up it's in front of you; it swings up into view as you do.
    const from = 1.42;
    const a = from + (down - from) * ease(this.lift);
    out.set(
      walker.position.x + fx * Math.sin(a) * reach,
      walker.eyeHeight - 0.1 * (1 - ease(this.lift)) + Math.cos(a) * reach,
      walker.position.z + fz * Math.sin(a) * reach,
    );
    if (blend < 1) out.lerpVectors(this.from, out, ease(blend));
    return out;
  }

  private draw(dt: number) {
    const { tree, camera, walker } = this;
    this.figClock += dt;
    // Each figure has its four bars, and has become the next by the time they're up.
    const into = Math.max(0, this.held - GATHER);
    const figure = Math.floor(into / PHRASE);
    if (this.phase === 'turning' && figure > this.figure) {
      this.figure = figure;
      this.onEvent?.('figure', figure);
    }
    const a = this.figure % this.folds.length;
    const b = (this.figure + 1) % this.folds.length;
    const m = this.phase === 'turning' ? Math.max(0, Math.min(1, (into - this.figure * PHRASE - (PHRASE - CHANGE)) / CHANGE)) : this.morph;
    this.morph = m;
    const turn = -(walker.yaw - this.gatherYaw) + this.figClock * (this.still ? 0.02 : 0.055);
    const tanV = Math.tan((camera.fov * Math.PI) / 360);
    const reach = OVERHEAD * Math.min(tanV * 1.04, Math.sqrt(tanV * tanV * camera.aspect));

    for (const bulbs of [tree.bulbs, this.moon]) {
      const u = bulbs.uniforms;
      u.uTrail!.value = this.trail;
      u.uFigTrail!.value = this.still ? 0.02 : 0.02 + 0.012 * Math.sin(this.figClock * 0.7) + 0.12 * (1 - this.loose);
      u.uLoose!.value = this.loose;
      u.uFig!.value.set(a, b);
      u.uMorph!.value = m;
      u.uFigTurn!.value = turn;
      u.uFigShape!.value.set(OVERHEAD, reach, this.figClock);
    }
    // The last figure swells a little with each bar.
    const stars = a === this.folds.length - 1 ? 1 - m : b === this.folds.length - 1 ? m : 0;
    const beat = (into % 2) / 2;
    tree.bulbs.uniforms.uLevel!.value = 1 + 0.22 * stars * this.loose * between(0, 0.06, beat) * (1 - between(0.06, 0.9, beat));
    tree.bulbs.echo.visible = this.echoes && this.loose > 0.4;
    // The moon as a light among the lights, only while things turn.
    const asLight = between(0.02, 0.12, this.trail + this.loose);
    this.moon.mesh.visible = asLight > 0;
    this.moon.uniforms.uLevel!.value = asLight * (1 - this.middle);
    const at = this.moon.mesh.geometry.getAttribute('aAt') as BufferAttribute;
    const eye = camera.position;
    at.setXYZ(0, eye.x + this.moonDir.x * 300, eye.y + this.moonDir.y * 300, eye.z + this.moonDir.z * 300);
    at.needsUpdate = true;
    this.moonAsLight = asLight;

    const g = this.glass;
    g.mesh.visible = this.loose > 0.02;
    g.mesh.position.set(eye.x, eye.y + OVERHEAD, eye.z);
    g.mesh.scale.setScalar(reach * 2.6);
    g.uniforms.uFolds!.value.set(this.folds[a] as number, this.folds[b] as number);
    g.uniforms.uMix!.value = ease(m);
    g.uniforms.uTurn!.value = turn;
    g.uniforms.uTime!.value = this.figClock;
    g.uniforms.uLevel!.value = 0.085 * between(0.3, 1, this.loose);

    // Going round fast the steel blurs away; among the figures there's no steel at all.
    tree.faded = Math.max(0.8 * between(0.1, 0.9, this.trail), between(0.15, 0.6, this.loose));

    const hands = this.hands;
    hands.visible = this.grip > 0.01;
    if (hands.visible) {
      hands.material.uniforms.uGrip!.value = ease(this.grip);
      hands.material.uniforms.uTo!.value.copy(this.star.group.position);
      hands.material.uniforms.uWide!.value = Math.min(0.34, 0.5 * camera.aspect);
    }
  }

  /** How much of the moon is drawn here rather than in the sky (0–1). */
  moonAsLight = 0;
  /** 0–1: something else has taken the moon's place in the middle. */
  middle = 0;

  dispose() {
    this.glass.dispose();
    this.moon.dispose();
    this.hands.geometry.dispose();
    this.hands.material.dispose();
  }
}

/** Two threads of light from your hands to the Star's. */
function threads(): Mesh<BufferGeometry, ShaderMaterial> {
  const n = 40;
  const at: number[] = [];
  const index: number[] = [];
  for (const side of [-1, 1])
    for (let i = 0; i <= n; i++) {
      const first = at.length / 3;
      at.push(i / n, side, -1, i / n, side, 1);
      if (i < n) index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
    }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geo.setIndex(index);
  const mesh = new Mesh(
    geo,
    new ShaderMaterial({
      uniforms: { uGrip: { value: 0 }, uTo: { value: new Vector3() }, uWide: { value: 0.34 }, uTime: shared.uYsTime },
      vertexShader: /* glsl */ `
        uniform float uGrip;
        uniform vec3 uTo;
        uniform float uWide;
        uniform float uTime;
        varying vec2 vA;
        vec3 thread(float u, float side) {
          vec3 a = vec3(side * uWide, -0.62, -0.8);
          vec3 b = (viewMatrix * vec4(uTo, 1.0)).xyz + vec3(side * 0.09, 0.0, 0.0);
          vec3 p = mix(a, b, u);
          float loose = sin(u * 3.14159);
          p.x += side * loose * 0.05 + loose * 0.012 * sin(uTime * 3.0 + u * 9.0 + side);
          p.y += loose * 0.014 * sin(uTime * 2.3 + u * 7.0 + side * 2.0);
          return p;
        }
        void main() {
          // They reach out from the Star to you.
          float u = 1.0 - position.x * uGrip;
          vec3 p = thread(u, position.y);
          vec3 d = thread(u - 0.01, position.y) - p;
          vec3 s = normalize(cross(d, p) + vec3(1e-6));
          p += s * position.z * mix(0.011, 0.016, u);
          vA = vec2(u, position.z);
          gl_Position = projectionMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uGrip;
        uniform float uTime;
        varying vec2 vA;
        void main() {
          float across = max(0.0, 1.0 - abs(vA.y));
          float run = 0.75 + 0.45 * sin(vA.x * 26.0 - uTime * 6.0);
          vec3 c = vec3(1.0, 0.74, 0.38) * across * 0.9 + vec3(1.0, 0.94, 0.8) * pow(across, 6.0) * 2.2;
          gl_FragColor = vec4(c * run * uGrip * smoothstep(0.0, 0.25, vA.x), 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 19;
  mesh.visible = false;
  return mesh;
}
