import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Points, ShaderMaterial, type Vector3 } from 'three';
import { shared } from '../engine/shared.ts';

const RINGS = 5;
const EACH = 42;

/** Smoke rings made of sparks: out of a chimney, or an engine's stack, a ring at a time, on the beat. */
export class Puffs {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly born = new Array<number>(RINGS).fill(-99);
  private next = 0;

  constructor(at: Vector3, color: Color, size = 1) {
    const which: number[] = [];
    for (let r = 0; r < RINGS; r++) for (let i = 0; i < EACH; i++) which.push(r, (i / EACH) * Math.PI * 2, (i * 0.618) % 1);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(which, 3));
    this.points = new Points(
      geo,
      new ShaderMaterial({
        uniforms: { uBorn: { value: this.born }, uAt: { value: at }, uColor: { value: color }, uSize: { value: size }, uYsTime: shared.uYsTime, uPx: { value: 700 } },
        vertexShader: /* glsl */ `
          uniform float uBorn[${RINGS}];
          uniform vec3 uAt;
          uniform float uSize;
          uniform float uYsTime;
          uniform float uPx;
          varying float vA;
          void main() {
            float age = uYsTime - uBorn[int(position.x + 0.5)];
            float k = age / 5.0;
            float a = position.y + age * 0.25;
            float own = position.z;
            // It leaves quickly, slows, widens and wavers, and the sparks fall out of it one by one.
            float r = uSize * (0.16 + 0.85 * (1.0 - exp(-age * 0.75))) * (1.0 + 0.1 * sin(a * 3.0 + age * 1.3));
            float up = uSize * (2.7 * (1.0 - exp(-age * 0.6)) + 0.18 * age);
            vec3 p = uAt + vec3(cos(a) * r + age * 0.16, up + 0.07 * sin(a * 2.0 + age * 2.0) + 0.05 * sin(own * 40.0), sin(a) * r);
            p.y -= pow(max(0.0, k - own * 0.7), 2.0) * 1.6;
            vA = age < 0.0 || k > 1.0 ? 0.0 : smoothstep(0.0, 0.05, k) * pow(1.0 - k, 1.6) * (0.55 + 0.45 * sin(uYsTime * (6.0 + own * 9.0) + own * 60.0));
            vec4 mv = viewMatrix * vec4(p, 1.0);
            float px = uPx * 0.06 * uSize / max(0.1, -mv.z);
            gl_PointSize = max(2.0, px);
            vA *= min(1.0, px / 2.0);
            gl_Position = vA <= 0.001 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            if (d > 1.0) discard;
            gl_FragColor = vec4(uColor * vA * ((1.0 - d) * (1.0 - d) * 0.7 + smoothstep(0.45, 0.1, d)), 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 9;
    this.points.onBeforeRender = (renderer) => {
      this.points.material.uniforms.uPx!.value = renderer.domElement.height;
    };
  }

  puff() {
    this.born[this.next] = shared.uYsTime.value;
    this.next = (this.next + 1) % RINGS;
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
