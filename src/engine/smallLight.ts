import { AdditiveBlending, Color, Mesh, type PerspectiveCamera, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { GlowLight } from './glowfield.ts';
import type { Walker } from './rig.ts';
import { shared } from './shared.ts';

const WHITE = new Color(1, 0.86, 0.66);
const WARM = new Color(1, 0.7, 0.36);

/**
 * The Small Light: somebody very small, asleep, carried along close beside you all night. It brightens and
 * dims as slowly as breathing, and glows a little warmer when you stand still. It wakes once, near the end.
 */
export class SmallLight {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  readonly glow: GlowLight = { x: 0, z: 0, radius: 2.4, y: 0.7, color: WARM.clone(), intensity: 0 };
  readonly position = new Vector3();
  /** 0 = not here, 1 = here. */
  presence = 0;
  /** 0 asleep, 1 wide awake. */
  awake = 0;
  /** Somewhere it wants to be, other than beside you. */
  to: Vector3 | null = null;
  private yaw = 0;
  private placed = false;
  private warm = 0;
  private breath = 0;
  private stir = 0;
  private readonly goal = new Vector3();

  constructor(private readonly camera: PerspectiveCamera, private readonly walker: Walker) {
    this.mesh = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: { uLevel: { value: 0 }, uAwake: { value: 0 }, uColor: { value: WHITE.clone() }, uTime: shared.uYsTime },
        vertexShader: /* glsl */ `
          uniform float uAwake;
          varying vec2 vP;
          void main() {
            vP = position.xy;
            vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            mv.xy += position.xy * (0.135 + 0.11 * uAwake) * pow(max(1.0, -mv.z / 5.0), 0.6);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uLevel;
          uniform float uAwake;
          uniform float uTime;
          uniform vec3 uColor;
          varying vec2 vP;
          void main() {
            float d = length(vP);
            if (d > 1.0) discard;
            float soft = pow(1.0 - d, 3.0);
            float core = exp(-d * d * mix(38.0, 60.0, uAwake));
            // Four small rays, once its eyes are open.
            float a = max(exp(-abs(vP.x) * 26.0) * exp(-abs(vP.y) * 3.6), exp(-abs(vP.y) * 26.0) * exp(-abs(vP.x) * 3.6));
            vec3 c = uColor * soft * 0.55 + mix(uColor, vec3(1.0, 0.95, 0.86), 0.25 + 0.5 * uAwake) * core * (2.2 + 2.0 * uAwake) + vec3(1.0, 0.97, 0.9) * a * uAwake * (1.0 - d) * 1.6;
            gl_FragColor = vec4(c * uLevel, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 18;
  }

  /** It hears something (0–1), and stirs. */
  startle(much = 1) {
    this.stir = Math.max(this.stir, much);
  }

  /** Beside you at once (a new place). */
  settle() {
    this.placed = false;
  }

  update(dt: number) {
    const { walker, camera } = this;
    const turn = Math.atan2(Math.sin(walker.yaw - this.yaw), Math.cos(walker.yaw - this.yaw));
    this.yaw += this.placed ? turn * (1 - Math.exp(-dt * 1.7)) : turn;
    // Low and to one side: near enough to the middle for the narrowest screen.
    const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
    const side = Math.min(0.62, 1.8 * Math.tan(half * 0.62));
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const c = camera.position;
    const hop = this.awake * 0.11 * Math.abs(Math.sin(shared.uYsTime.value * 3.1));
    if (this.to) this.goal.copy(this.to);
    else this.goal.set(c.x + fx * 1.8 - fz * side, c.y - 0.72 + hop, c.z + fz * 1.8 + fx * side);
    if (!this.placed) this.position.copy(this.goal);
    else this.position.lerp(this.goal, 1 - Math.exp(-dt * (this.to ? 1.6 : walker.carried ? 9 : 5)));
    this.placed = true;
    this.mesh.position.copy(this.position);

    this.warm += ((walker.pace < 0.1 ? 1 : 0) - this.warm) * (1 - Math.exp(-dt * 0.6));
    this.stir *= Math.exp(-dt * 0.9);
    // Asleep, a breath every four seconds; it comes in quicker than it goes out.
    this.breath = (this.breath + dt * (0.24 + 0.3 * this.stir)) % 1;
    const b = this.breath < 0.4 ? Math.sin((this.breath / 0.4) * (Math.PI / 2)) : Math.cos(((this.breath - 0.4) / 0.6) * (Math.PI / 2));
    const asleep = 0.34 + 0.4 * b * b + 0.2 * this.warm + 0.35 * this.stir;
    const level = (asleep + (1.25 - asleep) * this.awake) * this.presence;
    const u = this.mesh.material.uniforms;
    u.uLevel!.value = level;
    u.uAwake!.value = this.awake;
    (u.uColor!.value as Color).copy(WHITE).lerp(WARM, 0.75 * this.warm * (1 - this.awake));
    this.mesh.visible = level > 0.004;
    this.glow.x = this.position.x;
    this.glow.z = this.position.z;
    this.glow.y = this.position.y;
    this.glow.intensity = level * 0.4 * (walker.carried ? 0 : 1);
  }
}
