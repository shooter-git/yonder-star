import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  Mesh,
  PlaneGeometry,
  PointLight,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { GlowLight } from './glowfield.ts';
import { shared } from './shared.ts';
import { heightAt } from './terrain.ts';

const TAIL = 56;
const SPARKS = 90;
const PINK = new Color(1, 0.42, 0.58);

/**
 * The Star: a small, pale gold light that runs ahead of you and turns back to see that you're
 * coming. No face and no voice: everything it feels is in how it moves, how bright it burns and
 * the ribbon of light it leaves behind it.
 */
export class Star {
  readonly group = new Group();
  /** Where it is, its height above the ground. */
  readonly position = new Vector3();
  /** Where it wants to be. */
  readonly target = new Vector3();
  readonly light: PointLight;
  readonly glow: GlowLight;
  /** What it leaves behind (world space: added to the scene beside `group`). */
  readonly trail = new Group();
  /** 0–1: dimming itself, so as not to wake somebody. */
  hush = 0;
  /** 0 = not here, 1 = here. */
  presence = 0;
  /** How quickly it goes after its target. */
  agility = 2.4;
  /** 0–1: bigger, brighter, livelier. */
  excitement = 0;
  /** How far it leans (radians): over when it tumbles, forward when it runs. */
  lean = 0;
  /** 0–1: how pink it is (it has been in the sweets). */
  blush = 0;
  /** Moved by hand (a slide down a string, a spin): it goes exactly to its target. */
  led = false;
  readonly velocity = new Vector3();

  private readonly body: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly tail: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly tailAt: Vector3[] = [];
  private readonly sparks: Points<BufferGeometry, ShaderMaterial>;
  private readonly sparkData = Array.from({ length: SPARKS }, () => ({ p: new Vector3(), v: new Vector3(), life: 0, max: 1 }));
  private readonly last = new Vector3();
  private t = 0;
  private readonly warm: Color;
  private tailTime = 0;

  constructor(color = new Color(1, 0.74, 0.36)) {
    this.body = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: { uTime: shared.uYsTime, uPresence: { value: 0 }, uJoy: { value: 0 }, uLean: { value: 0 }, uBlush: { value: 0 } },
        vertexShader: /* glsl */ `
          uniform float uPresence;
          uniform float uJoy;
          varying vec2 vP;
          void main() {
            vP = position.xy;
            vec3 centre = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            float s = 0.5 * (0.35 + 0.65 * uPresence) * (1.0 + 0.3 * uJoy);
            // Far off it shrinks less than it should, as a bright light does: you never lose sight of it.
            s *= pow(max(1.0, -centre.z / 9.0), 0.66) * clamp(-centre.z / 2.1, 0.45, 1.0);
            gl_Position = projectionMatrix * vec4(centre + vec3(position.xy * s, 0.0), 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uPresence;
          uniform float uJoy;
          uniform float uLean;
          uniform float uBlush;
          varying vec2 vP;
          void main() {
            float r = length(vP);
            if (r > 1.0) discard;
            float a = atan(vP.y, vP.x) - 1.5708 + uLean;
            // Five points, soft as breath on glass, each a little restless.
            float k = cos(a * 5.0) * 0.5 + 0.5;
            float reach = 0.27 + 0.03 * sin(uTime * 3.1 + a) + 0.05 * uJoy;
            float point = pow(k, 2.2);
            float edge = mix(0.105, reach, point);
            float body = smoothstep(edge, edge * 0.2, r);
            // Fine rays past the points, one long, one short, breathing.
            float fine = pow(k, 90.0) * exp(-r * 7.0) * (1.0 - r) * (1.0 - r) * (0.8 + 0.25 * sin(uTime * 5.0 + floor((a + 0.6283) / 1.2566) * 2.4));
            float core = exp(-r * r * 260.0);
            float halo = exp(-r * 6.5) * (1.0 - r);
            vec3 pink = mix(vec3(1.0), vec3(1.05, 0.52, 1.5), uBlush);
            float beat = 0.93 + 0.05 * sin(uTime * 7.3) + 0.03 * sin(uTime * 11.9);
            vec3 col = pink * vec3(1.0, 0.72, 0.34) * body * 3.4 + vec3(1.0, 0.95, 0.84) * core * 16.0
              + pink * vec3(1.0, 0.8, 0.5) * fine * 4.0 + pink * vec3(1.0, 0.62, 0.26) * halo * (1.0 - r) * (0.34 + 0.25 * uJoy);
            gl_FragColor = vec4(col * beat * uPresence * (1.0 + 0.4 * uJoy), 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.body.frustumCulled = false;
    this.body.renderOrder = 22;
    this.group.add(this.body);

    // The ribbon: a strip through where it has been, turned toward the eye in the shader.
    const tail = new BufferGeometry();
    const at = new BufferAttribute(new Float32Array(TAIL * 2 * 3), 3).setUsage(DynamicDrawUsage);
    const next = new BufferAttribute(new Float32Array(TAIL * 2 * 3), 3).setUsage(DynamicDrawUsage);
    const along = new Float32Array(TAIL * 2 * 2);
    const index: number[] = [];
    for (let i = 0; i < TAIL; i++) {
      along.set([i / (TAIL - 1), -1, i / (TAIL - 1), 1], i * 4);
      if (i < TAIL - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
      this.tailAt.push(new Vector3());
    }
    tail.setAttribute('position', at);
    tail.setAttribute('aNext', next);
    tail.setAttribute('aAlong', new BufferAttribute(along, 2));
    tail.setIndex(index);
    this.tail = new Mesh(
      tail,
      new ShaderMaterial({
        uniforms: { uPresence: { value: 0 }, uBlush: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute vec3 aNext;
          attribute vec2 aAlong;
          uniform float uPresence;
          varying vec2 vA;
          void main() {
            vA = aAlong;
            vec4 mv = viewMatrix * vec4(position, 1.0);
            vec4 mn = viewMatrix * vec4(aNext, 1.0);
            vec3 d = mn.xyz - mv.xyz;
            vec3 side = cross(d, mv.xyz);
            float l = length(side);
            side = l > 1e-6 ? side / l : vec3(0.0);
            mv.xyz += side * aAlong.y * 0.05 * pow(max(1.0, -mv.z / 9.0), 0.66) * pow(1.0 - aAlong.x, 0.7) * uPresence;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uPresence;
          uniform float uBlush;
          varying vec2 vA;
          void main() {
            float across = 1.0 - vA.y * vA.y;
            float fade = pow(max(0.0, 1.0 - vA.x), 2.0) * smoothstep(0.0, 0.05, vA.x);
            vec3 col = mix(mix(vec3(1.0, 0.75, 0.38), vec3(1.0, 0.42, 0.62), uBlush), vec3(0.75, 0.3, 0.9), smoothstep(0.1, 0.9, vA.x));
            gl_FragColor = vec4(col * across * across * fade * 2.6 * uPresence, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
      }),
    );
    this.tail.frustumCulled = false;
    this.tail.renderOrder = 20;

    const dots = new BufferGeometry();
    dots.setAttribute('position', new BufferAttribute(new Float32Array(SPARKS * 3), 3).setUsage(DynamicDrawUsage));
    dots.setAttribute('aLife', new BufferAttribute(new Float32Array(SPARKS), 1).setUsage(DynamicDrawUsage));
    this.sparks = new Points(
      dots,
      new ShaderMaterial({
        uniforms: { uScale: { value: 600 } },
        vertexShader: /* glsl */ `
          attribute float aLife;
          varying float vLife;
          uniform float uScale;
          void main() {
            vLife = aLife;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(uScale * 0.024 * pow(max(1.0, -mv.z / 9.0), 0.66) * aLife / -mv.z, 0.0, 24.0);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          varying float vLife;
          void main() {
            float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
            gl_FragColor = vec4(mix(vec3(1.0, 0.4, 0.22), vec3(1.0, 0.85, 0.55), vLife) * a * vLife * 7.0, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.sparks.frustumCulled = false;
    this.sparks.renderOrder = 21;
    this.trail.add(this.tail, this.sparks);

    this.light = new PointLight(color, 0, 11, 1.6);
    this.group.add(this.light);
    this.warm = color.clone();
    this.glow = { x: 0, z: 0, radius: 4.4, color: color.clone(), intensity: 0, flicker: 0 };
  }

  kick(v: Vector3) {
    this.velocity.copy(v);
  }

  /** Puts it somewhere at once. */
  place(p: Vector3) {
    this.position.copy(p);
    this.target.copy(p);
    this.velocity.set(0, 0, 0);
    this.group.position.set(p.x, p.y + heightAt(p.x, p.z), p.z);
    this.last.copy(this.group.position);
    for (const q of this.tailAt) q.copy(this.group.position);
  }

  /** A shower of sparks (a landing, a burst of delight). */
  burst(count: number, speed = 1.6) {
    let left = count;
    for (const s of this.sparkData) {
      if (left <= 0) return;
      if (s.life > 0) continue;
      left--;
      const a = Math.random() * Math.PI * 2;
      s.p.copy(this.group.position);
      s.v.set(Math.cos(a), 0.35 + Math.random() * 1.1, Math.sin(a)).multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      s.max = s.life = 0.5 + Math.random() * 0.9;
    }
  }

  update(dt: number, pixelScale: number) {
    this.t += dt;
    if (this.led) {
      const step = Math.max(dt, 1e-4);
      this.velocity.subVectors(this.target, this.position).divideScalar(step);
      this.position.copy(this.target);
    } else {
      const k = this.agility;
      const to = new Vector3().subVectors(this.target, this.position);
      // (in steps no longer than a sixtieth, so a slow frame can't throw it past its mark)
      const steps = Math.max(1, Math.ceil(dt * 60));
      for (let i = 0; i < steps; i++) {
        const h = dt / steps;
        to.subVectors(this.target, this.position);
        this.velocity.addScaledVector(to, k * k * h).multiplyScalar(Math.exp(-2 * k * h));
        this.position.addScaledVector(this.velocity, h);
      }
    }
    const idle = this.led ? 0 : 1;
    const bob = (Math.sin(this.t * 2.3) * 0.05 + Math.sin(this.t * 4.1) * 0.02) * idle;
    this.group.position.set(this.position.x, this.position.y + bob + heightAt(this.position.x, this.position.z), this.position.z);

    const here = this.presence * (1 - 0.62 * this.hush);
    const u = this.body.material.uniforms;
    u.uPresence!.value = here;
    u.uJoy!.value = this.excitement;
    u.uLean!.value = this.lean + Math.sin(this.t * 1.7) * 0.12 * idle;
    u.uBlush!.value = this.tail.material.uniforms.uBlush!.value = this.blush;
    this.glow.color.copy(this.warm).lerp(PINK, this.blush);
    this.light.color.copy(this.glow.color);
    this.light.intensity = here * (3 + 2.5 * this.excitement);
    this.glow.x = this.position.x;
    this.glow.z = this.position.z;
    this.glow.y = this.position.y;
    this.glow.intensity = here * (0.9 + 0.7 * this.excitement);

    // The ribbon takes a new point sixty times a second, however fast the frames come.
    this.tailTime += dt;
    const head = this.tailAt[0] as Vector3;
    while (this.tailTime > 1 / 60) {
      this.tailTime -= 1 / 60;
      const p = this.tailAt.pop() as Vector3;
      p.copy(head);
      this.tailAt.splice(1, 0, p);
    }
    head.copy(this.group.position);
    const at = this.tail.geometry.getAttribute('position') as BufferAttribute;
    const nx = this.tail.geometry.getAttribute('aNext') as BufferAttribute;
    for (let i = 0; i < TAIL; i++) {
      const p = this.tailAt[i] as Vector3;
      const q = (i < TAIL - 1 ? this.tailAt[i + 1] : p) as Vector3;
      for (const k of [0, 1]) {
        at.setXYZ(i * 2 + k, p.x, p.y, p.z);
        nx.setXYZ(i * 2 + k, q.x, q.y, q.z);
      }
    }
    at.needsUpdate = nx.needsUpdate = true;
    this.tail.material.uniforms.uPresence!.value = this.presence * (1 - 0.8 * this.hush);

    // Sparks, shed as it moves, falling as a sparkler's do.
    const moved = this.last.distanceTo(this.group.position);
    const chance = Math.min(1, (moved * 9 + dt * (3 + 14 * this.excitement)) * this.presence);
    const pos = this.sparks.geometry.getAttribute('position') as BufferAttribute;
    const life = this.sparks.geometry.getAttribute('aLife') as BufferAttribute;
    let born = chance > Math.random() ? 1 + Math.floor(moved * 5) : 0;
    this.sparkData.forEach((s, i) => {
      if (s.life <= 0 && born > 0) {
        born--;
        s.p.lerpVectors(this.last, this.group.position, Math.random());
        s.v.set((Math.random() - 0.5) * 0.7, (Math.random() - 0.3) * 0.6, (Math.random() - 0.5) * 0.7);
        s.max = s.life = 0.45 + Math.random() * 1.1;
      }
      if (s.life > 0) {
        s.life -= dt;
        s.v.y -= dt * 1.1;
        s.v.multiplyScalar(Math.exp(-dt * 1.2));
        s.p.addScaledVector(s.v, dt);
      }
      pos.setXYZ(i, s.p.x, s.p.y, s.p.z);
      life.setX(i, Math.max(0, s.life / s.max));
    });
    pos.needsUpdate = life.needsUpdate = true;
    this.sparks.material.uniforms.uScale!.value = pixelScale;
    this.last.copy(this.group.position);
  }

  dispose() {
    for (const m of [this.body, this.tail, this.sparks]) {
      m.geometry.dispose();
      m.material.dispose();
    }
    this.light.dispose();
  }
}
