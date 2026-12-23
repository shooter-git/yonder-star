import { BufferGeometry, Color, Float32BufferAttribute, Mesh, ShaderMaterial, Vector2 } from 'three';
import { Path } from '../engine/rig.ts';
import { SHADER_PARS, shared } from '../engine/shared.ts';
import { CITY, cityPicture } from './distance.ts';

/**
 * The river, running dark past the park and carrying the whole city upside down in long wavering streaks,
 * with whatever's lit along its banks. (The lamps on the bank find their own way into it: see Lamps' road.)
 */
export class River {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly picture = cityPicture();

  constructor(
    /** Its middle, from one end to the other. */
    points: [number, number][],
    wide: number,
    /** How far off the city is drawn (m). */
    distance: number,
    colors: { zenith: Color; horizon: Color },
    /** Its height: under the ground's, if the ground dips to it. */
    y = 0.05,
  ) {
    const path = new Path(points, () => wide);
    const at = new Vector2();
    const t = new Vector2();
    const p: number[] = [];
    const across: number[] = [];
    const index: number[] = [];
    const n = Math.ceil(path.length / 6);
    for (let i = 0; i <= n; i++) {
      path.at((i / n) * path.length, at, t);
      for (const e of [-1, 1]) {
        const w = (wide / 2) * (1 + 0.12 * Math.sin(i * 0.37 + e) + 0.05 * Math.sin(i * 1.13 + e * 2));
        p.push(at.x - t.y * e * w, y, at.y + t.x * e * w);
        across.push(e);
      }
      if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(p, 3));
    geo.setAttribute('aAcross', new Float32BufferAttribute(across, 1));
    geo.setIndex(index);
    this.mesh = new Mesh(
      geo,
      new ShaderMaterial({
        uniforms: {
          ...shared,
          tCity: { value: this.picture },
          uCity: { value: [distance, CITY.half, CITY.tall] },
          uZenith: { value: colors.zenith },
          uHorizon: { value: colors.horizon },
        },
        vertexShader: /* glsl */ `
          attribute float aAcross;
          varying float vAcross;
          varying vec3 vYsWorld;
          void main() {
            vAcross = aAcross;
            vYsWorld = (modelMatrix * vec4(position, 1.0)).xyz;
            gl_Position = projectionMatrix * viewMatrix * vec4(vYsWorld, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D tCity;
          uniform vec3 uCity;
          uniform vec3 uZenith;
          uniform vec3 uHorizon;
          varying float vAcross;
          varying vec3 vYsWorld;
          ${SHADER_PARS}
          vec3 sky(vec3 r) {
            vec3 c = mix(uHorizon, uZenith, pow(clamp(r.y, 0.0, 1.0), 0.55));
            if (r.x > 0.02) {
              float k = (uCity.x - vYsWorld.x) / r.x;
              vec2 uv = vec2((vYsWorld.z + r.z * k + uCity.y) / (2.0 * uCity.y), (r.y * k) / uCity.z);
              if (uv.x > 0.0 && uv.x < 1.0 && uv.y < 1.0) c += texture2D(tCity, uv).rgb * 0.62;
            }
            return c;
          }
          void main() {
            vec3 v = normalize(vYsWorld - cameraPosition);
            float far = length(vYsWorld - cameraPosition);
            // Small wind on slow water: two sets of ripples crossing, calmer in some reaches than others.
            vec2 g = vYsWorld.xz;
            float calm = 0.5 + 0.9 * ysFbmT(g * 0.012 + uYsTime * 0.004);
            float n1 = ysFbmT(g * 0.21 + vec2(uYsTime * 0.05, uYsTime * 0.022)) - 0.5;
            float n2 = ysFbmT(g.yx * 0.47 + vec2(-uYsTime * 0.045, uYsTime * 0.06)) - 0.5;
            vec3 col = vec3(0.0);
            // What's reflected is drawn out toward you: a few looks, up and down the ripples.
            for (int i = 0; i < 6; i++) {
              float up = (float(i) - 2.5) / 2.5;
              vec3 n = normalize(vec3((n1 + n2 * 0.6) * 0.075 * calm, 1.0, (n2 - n1 * 0.5) * 0.075 * calm) + vec3(v.x, 0.0, v.z) * up * 0.062 * calm);
              vec3 r = reflect(v, n);
              r.y = abs(r.y) + 0.0015;
              col += sky(r);
            }
            col /= 6.0;
            float fresnel = 0.1 + 0.9 * pow(1.0 - clamp(-v.y, 0.0, 1.0), 4.0);
            col *= fresnel;
            // Lights on the bank, spread on the water.
            col += ysGlow(vYsWorld + vec3(n1, 0.0, n2) * 5.0) * 0.05 * (0.6 + 0.8 * calm);
            col = mix(col, ysApplyFog(col, vYsWorld), 0.55);
            float edge = 1.0 - abs(vAcross) + (ysFbmT(g * 0.11) - 0.5) * 0.09;
            gl_FragColor = vec4(col, smoothstep(0.02, 0.05, edge));
          }`,
        transparent: true,
        depthWrite: false,
        side: 2,
      }),
    );
    this.mesh.renderOrder = -2;
    this.mesh.frustumCulled = false;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.picture.dispose();
  }
}
