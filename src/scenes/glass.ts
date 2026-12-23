import { AdditiveBlending, CircleGeometry, DoubleSide, Mesh, ShaderMaterial, Vector2 } from 'three';
import { NOISE } from '../engine/glsl.ts';

/**
 * The glass behind the lights: slow panes of colour folded by the same mirrors as the figure in
 * front of them, faint enough to be a glow between the lights and no more.
 */
export class Glass {
  readonly mesh: Mesh<CircleGeometry, ShaderMaterial>;

  constructor() {
    this.mesh = new Mesh(
      new CircleGeometry(1, 64),
      new ShaderMaterial({
        uniforms: {
          uFolds: { value: new Vector2(8, 8) },
          uMix: { value: 0 },
          uTurn: { value: 0 },
          uTime: { value: 0 },
          uLevel: { value: 0 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vP;
          void main() {
            vP = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec2 uFolds;
          uniform float uMix;
          uniform float uTurn;
          uniform float uTime;
          uniform float uLevel;
          varying vec2 vP;
          ${NOISE}
          vec3 hue(float h) {
            // The tree's own colours, round in a circle: blue, violet, rose, amber, teal.
            vec3 a = mix(vec3(0.05, 0.12, 1.0), vec3(0.45, 0.06, 1.0), smoothstep(0.0, 0.25, h));
            a = mix(a, vec3(1.0, 0.07, 0.38), smoothstep(0.25, 0.5, h));
            a = mix(a, vec3(1.0, 0.42, 0.08), smoothstep(0.5, 0.7, h));
            a = mix(a, vec3(0.02, 0.6, 0.62), smoothstep(0.7, 0.87, h));
            return mix(a, vec3(0.05, 0.12, 1.0), smoothstep(0.87, 1.0, h));
          }
          vec3 panes(vec2 p, float folds) {
            float w = 3.14159265 / folds;
            float r = length(p);
            float a = atan(p.y, p.x) - uTurn;
            a = abs(mod(a, 2.0 * w) - w);
            vec2 q = r * vec2(cos(a), sin(a));
            // The mirrors stand still; what they look at drifts and turns under them.
            float c = cos(uTime * 0.11), s = sin(uTime * 0.11);
            q = mat2(c, s, -s, c) * q * 4.6 + vec2(uTime * 0.16, -uTime * 0.09);
            vec2 n = floor(q), f = fract(q);
            float d1 = 9.0, d2 = 9.0;
            vec2 id = vec2(0.0);
            for (int j = -1; j <= 1; j++)
              for (int i = -1; i <= 1; i++) {
                vec2 g = vec2(float(i), float(j));
                vec2 o = ysHash22(n + g);
                o = 0.5 + 0.38 * sin(uTime * 0.5 + 6.2831 * o);
                vec2 v = g + o - f;
                float d = dot(v, v);
                if (d < d1) { d2 = d1; d1 = d; id = n + g; }
                else if (d < d2) d2 = d;
              }
            float lead = 0.25 + 0.75 * smoothstep(0.0, 0.3, sqrt(d2) - sqrt(d1));
            float h = fract(ysHash12(id) + r * 0.35 - uTime * 0.03);
            float lit = 0.35 + 0.65 * ysHash12(id + 9.0);
            // Brighter toward each pane's edge, as cut glass is.
            float bevel = 0.25 + 1.6 * d1;
            return hue(h) * lit * lead * bevel;
          }
          void main() {
            float r = length(vP);
            vec3 col = mix(panes(vP, uFolds.x), panes(vP, uFolds.y), uMix);
            float edge = smoothstep(1.0, 0.45, r) * smoothstep(0.0, 0.1, r);
            gl_FragColor = vec4(col * edge * uLevel, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: DoubleSide,
        blending: AdditiveBlending,
      }),
    );
    // Flat overhead.
    this.mesh.rotation.x = Math.PI / 2;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
  }

  get uniforms() {
    return this.mesh.material.uniforms;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
