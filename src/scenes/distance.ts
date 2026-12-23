import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  Points,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  Vector4,
} from 'three';
import type { Tier } from '../chapters/types.ts';
import { growTree, seeded } from '../engine/branches.ts';
import { NOISE } from '../engine/glsl.ts';
import { shared } from '../engine/shared.ts';

/** A tower on the skyline: where it stands across the view, how wide, how tall (m, as drawn). */
interface Tower {
  z: number;
  wide: number;
  tall: number;
  /** The light at its top. */
  crown?: [number, number, number];
  /** Colours of its windows: warm homes, cooler offices, or floors washed in one colour. */
  tone?: 'homes' | 'offices' | 'blue';
  /** Leans back like a sail toward one side. */
  sail?: boolean;
}

/**
 * Downtown, as it stands across the river from the park: due east, two and a half kilometres off.
 * (It's drawn a quarter the size at a quarter of the distance.) North is on the left.
 */
const TOWERS: Tower[] = [
  { z: -103, wide: 21, tall: 43, tone: 'homes' },
  { z: -85.5, wide: 12.5, tall: 65, crown: [1.0, 0.85, 1.2], tone: 'homes' },
  { z: -73, wide: 11, tall: 34, tone: 'homes' },
  { z: -62, wide: 11, tall: 49, tone: 'homes' },
  { z: -45, wide: 13.5, tall: 61, crown: [0.5, 0.18, 1.9], tone: 'offices' },
  { z: -30, wide: 14, tall: 37, tone: 'homes' },
  { z: -14, wide: 13, tall: 52, crown: [1.9, 1.5, 0.75], tone: 'offices' },
  { z: 3, wide: 22, tall: 29, tone: 'offices' },
  { z: 24, wide: 14, tall: 46, tone: 'blue', sail: true },
  { z: 39, wide: 11, tall: 43, tone: 'homes' },
  { z: 51, wide: 13, tall: 24, tone: 'offices' },
  { z: 106, wide: 14, tall: 52, crown: [1.6, 0.1, 0.05], tone: 'homes' },
  { z: 127, wide: 18, tall: 21, tone: 'homes' },
];

/** How wide and how tall the picture of the city in the water is (m, at the distance it's drawn). */
export const CITY = { half: 340, tall: 76 };

/** The city as the river has it: its lights, softly, on black (north on the left, as you look at it). */
export function cityPicture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'lighter';
  const rand = seeded(27);
  const x = (z: number) => ((z + CITY.half) / (2 * CITY.half)) * c.width;
  const y = (m: number) => c.height * (1 - m / CITY.tall);
  const block = (z: number, wide: number, tall: number, tone: string) => {
    for (let k = 0; k < (wide * tall) / 9; k++) {
      g.globalAlpha = 0.25 + rand() * 0.6;
      g.fillStyle = tone;
      g.fillRect(x(z + (rand() - 0.5) * wide), y(rand() * tall), 2, 2);
    }
  };
  for (let z = -330; z < 330; z += 12) block(z, 11, 8 + rand() * 9, rand() < 0.5 ? '#b0662e' : '#a98a66');
  for (const t of TOWERS) {
    block(t.z, t.wide, t.tall, t.tone === 'blue' ? '#1a4cff' : t.tone === 'offices' ? '#d3a877' : '#c67a3a');
    if (!t.crown) continue;
    const most = Math.max(...t.crown);
    g.globalAlpha = 1;
    g.fillStyle = `rgb(${t.crown.map((v) => Math.round((255 * v) / most)).join(',')})`;
    g.fillRect(x(t.z - t.wide / 2), y(t.tall), (t.wide / (2 * CITY.half)) * c.width, 4);
  }
  g.globalAlpha = 1;
  const picture = new CanvasTexture(c);
  picture.colorSpace = SRGBColorSpace;
  return picture;
}

export function skyline(distance: number): Mesh<BufferGeometry, ShaderMaterial> {
  const rand = seeded(26);
  const all: Tower[] = [...TOWERS];
  // The lower city between and behind them, thinning out to the hills either side.
  for (let z = -330; z < 330; z += 9 + rand() * 9) {
    const middle = Math.exp(-((z / 130) ** 2));
    all.push({ z, wide: 9 + rand() * 13, tall: 7 + rand() * 8 + middle * 13 * rand(), tone: rand() < 0.5 ? 'homes' : 'offices' });
  }
  const p: number[] = [];
  const uv: number[] = [];
  const more: number[] = [];
  const crown: number[] = [];
  const index: number[] = [];
  const face = (corners: [number, number, number][], wide: number, tall: number, t: Tower, id: number, shade: number) => {
    const first = p.length / 3;
    corners.forEach(([x, y, z], i) => {
      p.push(x, y, z);
      uv.push(i === 1 || i === 2 ? wide : 0, y);
      more.push(id, tall, t.tone === 'blue' ? 2 : t.tone === 'offices' ? 1 : 0, shade);
      crown.push(...(t.crown ?? [0, 0, 0]));
    });
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  all.forEach((t, id) => {
    const near = id < TOWERS.length;
    const x = distance + (near ? 0 : 6 + rand() * 30);
    const deep = t.wide * 0.8;
    const cuts = t.sail ? 9 : 1;
    for (let c = 0; c < cuts; c++) {
      const y0 = (c / cuts) * t.tall;
      const y1 = ((c + 1) / cuts) * t.tall;
      const inset = (y: number) => (t.sail ? t.wide * 0.8 * (y / t.tall) ** 2.2 : 0);
      const l0 = t.z - t.wide / 2 + inset(y0);
      const l1 = t.z - t.wide / 2 + inset(y1);
      const r = t.z + t.wide / 2;
      face([[x, y0, l0], [x, y0, r], [x, y1, r], [x, y1, l1]], t.wide, t.tall, t, id, 1);
      // The side that shows: the south face of what's to the left of you, and the other way round.
      const s = t.z < 0 ? r : l0;
      const s1 = t.z < 0 ? r : l1;
      face([[x, y0, s], [x + deep, y0, s], [x + deep, y1, s1], [x, y1, s1]], deep, t.tall, t, id + 0.37, 0.6);
    }
  });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setAttribute('aMore', new Float32BufferAttribute(more, 4));
  geo.setAttribute('aCrown', new Float32BufferAttribute(crown, 3));
  geo.setIndex(index);
  const mesh = new Mesh(
    geo,
    new ShaderMaterial({
      uniforms: { uTime: shared.uYsTime, uFogColor: shared.uFogColor, uYsNoise: shared.uYsNoise },
      vertexShader: /* glsl */ `
        attribute vec4 aMore;
        attribute vec3 aCrown;
        varying vec2 vUv;
        varying vec4 vMore;
        varying vec3 vCrown;
        void main() {
          vUv = uv;
          vMore = aMore;
          vCrown = aCrown;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uFogColor;
        varying vec2 vUv;
        varying vec4 vMore;
        varying vec3 vCrown;
        ${NOISE}
        void main() {
          float id = floor(vMore.x + 0.5) + vMore.x;
          float tall = vMore.y;
          float tone = vMore.z;
          vec2 cell = tone > 0.5 ? vec2(1.7, 1.15) : vec2(1.35, 1.25);
          vec2 g = vUv / cell;
          vec2 i = floor(g);
          vec2 f = fract(g);
          // Too far off to tell the windows apart, they melt into their average.
          float blur = clamp(max(fwidth(g.x), fwidth(g.y)) * 1.1 - 0.35, 0.0, 1.0);
          float r = ysHash12(i + id * 17.3);
          float floorLit = ysHash12(vec2(i.y, id * 3.1));
          float on = tone > 0.5 ? step(0.42, r * 0.55 + floorLit * 0.5) : step(0.5, r);
          float pane = smoothstep(0.02, 0.2, f.x) * smoothstep(0.98, 0.8, f.x) * smoothstep(0.1, 0.25, f.y) * smoothstep(0.92, 0.75, f.y);
          float lit = mix(on * pane, 0.3, blur) * (0.4 + 0.9 * ysHash12(i * 1.7 + id));
          vec3 warm = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.76, 0.46), r);
          vec3 cool = mix(vec3(1.0, 0.8, 0.55), vec3(0.75, 0.88, 1.0), step(0.75, floorLit));
          vec3 col = (tone > 0.5 ? cool : warm) * lit * 0.62;
          if (tone > 1.5) {
            // Floors edged in blue.
            float band = smoothstep(0.35, 0.1, abs(f.y - 0.5));
            col = vec3(0.03, 0.12, 1.0) * mix(band, 0.45, blur) * (0.7 + 0.6 * vUv.y / tall) + col * 0.12;
          }
          col *= vMore.w;
          vec3 wall = vec3(0.011, 0.012, 0.024);
          float top = smoothstep(tall - 2.6, tall - 1.4, vUv.y);
          col = wall + mix(col, vCrown * 1.1, top * step(0.01, dot(vCrown, vec3(1.0))));
          // City haze, thickest at the foot.
          float haze = 0.16 + 0.5 * exp(-vUv.y * 0.075);
          col = mix(col, uFogColor * 1.2 + vec3(0.035, 0.022, 0.03), haze);
          gl_FragColor = vec4(col, 1.0);
        }`,
      side: DoubleSide,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -6;
  return mesh;
}

/** Lights by the thousand, far enough off to be points: a colour each, and a twinkle. */
/** Every far-off light answers a wave going out from the tree: how far it's gone (m), how bright, and how much brighter it leaves them. */
export const FAR_WAVE = { value: new Vector4(0, 0, 0, 0) };

class Specks {
  private readonly p: number[] = [];
  private readonly c: number[] = [];
  add(x: number, y: number, z: number, color: Color, brightness = 1) {
    this.p.push(x, y, z);
    this.c.push(color.r * brightness, color.g * brightness, color.b * brightness);
  }
  points(size: number): Points<BufferGeometry, ShaderMaterial> {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(this.p, 3));
    geo.setAttribute('aColor', new BufferAttribute(new Float32Array(this.c), 3));
    const points = new Points(
      geo,
      new ShaderMaterial({
        uniforms: { uScale: { value: 600 }, uSize: { value: size }, uTime: shared.uYsTime, uWave: FAR_WAVE },
        vertexShader: /* glsl */ `
          attribute vec3 aColor;
          uniform float uScale;
          uniform float uSize;
          uniform float uTime;
          uniform vec4 uWave;
          varying vec3 vColor;
          ${NOISE}
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            float px = uScale * uSize * 2.0 / -mv.z;
            gl_PointSize = max(px, 2.2);
            float own = ysHash12(position.xz * 3.7 + position.y);
            float twinkle = 0.85 + 0.15 * sin(uTime * (0.8 + own * 2.0) + own * 40.0);
            // A wave of light going out through them, and what it leaves behind.
            float out_ = length((modelMatrix * vec4(position, 1.0)).xz) - uWave.x;
            vColor = aColor * min(1.0, px * px / 4.0) * twinkle * (1.0 + uWave.y * exp(-out_ * out_ / 260.0) + uWave.z * step(out_, 0.0));
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float a = max(0.0, 1.0 - d);
            gl_FragColor = vec4(vColor * (a * a * 0.6 + smoothstep(0.55, 0.15, d)), 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    points.frustumCulled = false;
    points.renderOrder = 4;
    return points;
  }
}

const COLOR = {
  blue: new Color(0.08, 0.2, 1),
  violet: new Color(0.45, 0.1, 1),
  red: new Color(1, 0.08, 0.05),
  green: new Color(0.05, 0.9, 0.3),
  teal: new Color(0.05, 0.8, 0.6),
  amber: new Color(1, 0.48, 0.1),
  gold: new Color(1, 0.72, 0.32),
  rose: new Color(1, 0.12, 0.5),
  white: new Color(1, 0.9, 0.75),
};

/**
 * The trail, seen across the dark field: a line of trees wrapped in light, the great wheel turning
 * beyond them, warm stalls along the front, and searchlights swinging over it all.
 */
export class TrailLights {
  readonly group = new Group();
  readonly gate = new Vector3(131, 0, 2);
  private readonly wheel: Points<BufferGeometry, ShaderMaterial>;
  private readonly specks: Points<BufferGeometry, ShaderMaterial>;
  private readonly beams: Mesh<ConeGeometry, ShaderMaterial>[] = [];

  constructor(tier: Tier) {
    const rand = seeded(1218);
    const many = tier === 'low' ? 170 : tier === 'mid' ? 330 : 560;
    const s = new Specks();
    // The wrapped trees, each in one colour (one in four in two).
    const tones = ['blue', 'violet', 'red', 'blue', 'green', 'teal', 'violet', 'amber', 'rose', 'blue', 'green', 'gold', 'violet', 'red', 'blue', 'teal', 'amber', 'gold'] as const;
    tones.forEach((tone, i) => {
      const z = -118 + i * 13.5 + (rand() - 0.5) * 7;
      if (Math.abs(z - this.gate.z) < 7) return;
      const x = 150 + rand() * 34 + Math.abs(z) * 0.1;
      const limbs = growTree({ seed: 40 + i, height: 8 + rand() * 5, spread: 0.72, depth: 5 });
      const second = i % 4 === 1 ? COLOR.gold : COLOR[tone];
      const lengths = limbs.map((l) => l.a.distanceTo(l.b) * (l.depth < 2 ? 2.2 : 1));
      const total = lengths.reduce((a, b) => a + b, 0);
      limbs.forEach((l, k) => {
        const n = ((lengths[k] as number) / total) * many;
        for (let j = 0; j < n; j++) {
          if (j + rand() > n) continue;
          const f = rand();
          const r = l.ra + 0.05;
          s.add(
            x + l.a.x + (l.b.x - l.a.x) * f + (rand() - 0.5) * 2 * r,
            l.a.y + (l.b.y - l.a.y) * f,
            z + l.a.z + (l.b.z - l.a.z) * f + (rand() - 0.5) * 2 * r,
            l.depth > 3 ? second : COLOR[tone],
            5,
          );
        }
      });
      // Its colour pooled on the grass below.
      for (let j = 0; j < 14; j++) s.add(x - 3 - rand() * 5, 0.15, z + (rand() - 0.5) * 9, COLOR[tone], 0.8);
    });
    // Stalls: a long low row of warm windows under red and white strings, south of the gate.
    for (let z = 12; z < 74; z += 0.55) {
      s.add(134 + z * 0.06, 3.3 + 0.35 * Math.abs(Math.sin(z * 0.62)), z, Math.floor(z * 1.2) % 3 ? COLOR.white : COLOR.red, 4);
      if (rand() < 0.75) s.add(135 + z * 0.06, 1.2 + rand() * 1.4, z, COLOR.amber, 3.4);
    }
    // The gate itself: two uprights and an arch, white and gold.
    for (let k = 0; k < 90; k++) {
      const a = (k / 89) * Math.PI;
      s.add(this.gate.x, 4.2 + Math.sin(a) * 3.4, this.gate.z - Math.cos(a) * 5.2, k % 2 ? COLOR.gold : COLOR.white, 7);
    }
    for (let k = 0; k < 24; k++) for (const e of [-1, 1]) s.add(this.gate.x, (k / 24) * 4.2, this.gate.z + e * 5.2, k % 4 < 2 ? COLOR.red : COLOR.white, 7);
    // Homes on the hills beyond, and the road's lamps to the south.
    for (let k = 0; k < 150; k++) s.add(300 + rand() * 160, 4 + rand() * 9, -330 + rand() * 640, rand() < 0.8 ? COLOR.amber : COLOR.white, 5);
    for (let k = 0; k < 9; k++) s.add(-60 + k * 27, 7.5, 62 + k * 1.5, COLOR.gold, 26);
    this.specks = s.points(0.075);
    this.group.add(this.specks);

    // The wheel: rims, spokes and cars, its colours running round it.
    const w = new Specks();
    const R = 9;
    for (let k = 0; k < 360; k++) {
      const a = (k / 360) * Math.PI * 2;
      const band = Math.floor((k / 360) * 12) % 4;
      const c = [COLOR.green, COLOR.white, COLOR.teal, COLOR.blue][band] as Color;
      w.add(0, Math.sin(a) * R, Math.cos(a) * R, c, 7);
      if (k % 2) w.add(0, Math.sin(a) * R * 0.86, Math.cos(a) * R * 0.86, c, 5);
    }
    for (let k = 0; k < 24; k++)
      for (let j = 2; j < 26; j++) {
        const a = (k / 24) * Math.PI * 2;
        w.add(0, (Math.sin(a) * R * j) / 26, (Math.cos(a) * R * j) / 26, [COLOR.green, COLOR.red, COLOR.white][k % 3] as Color, 5);
      }
    this.wheel = w.points(0.1);
    this.wheel.position.set(196, 11.2, -66);
    this.group.add(this.wheel);

    // Searchlights from a tower at the field's south side.
    for (let k = 0; k < 3; k++) {
      const geo = new ConeGeometry(3.4, 190, 20, 1, true);
      geo.translate(0, -95, 0);
      geo.rotateX(Math.PI);
      const beam = new Mesh(
        geo,
        new ShaderMaterial({
          uniforms: { uLevel: { value: 1 } },
          vertexShader: /* glsl */ `
            varying float vUp;
            varying float vFace;
            void main() {
              vUp = position.y / 190.0;
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              vec3 n = normalize(normalMatrix * normal);
              vFace = abs(dot(n, normalize(-mv.xyz)));
              gl_Position = projectionMatrix * mv;
            }`,
          fragmentShader: /* glsl */ `
            uniform float uLevel;
            varying float vUp;
            varying float vFace;
            void main() {
              float a = pow(clamp(vFace, 0.0, 1.0), 2.4) * pow(clamp(1.0 - vUp, 0.0, 1.0), 2.2) * smoothstep(0.0, 0.015, vUp);
              gl_FragColor = vec4(vec3(0.42, 0.58, 1.0) * a * 0.05 * uLevel, 1.0);
            }`,
          transparent: true,
          depthWrite: false,
          side: DoubleSide,
          blending: AdditiveBlending,
        }),
      );
      beam.position.set(112, 5.5, 34);
      beam.frustumCulled = false;
      beam.renderOrder = 3;
      this.beams.push(beam);
      this.group.add(beam);
    }
  }

  update(time: number, pixelScale: number) {
    this.wheel.rotation.x = time * 0.09;
    this.wheel.material.uniforms.uScale!.value = pixelScale;
    this.specks.material.uniforms.uScale!.value = pixelScale;
    this.beams.forEach((b, i) => {
      b.rotation.x = 0.1 * Math.sin(time * 0.16 + i * 2.1) + (i - 1) * 0.06;
      b.rotation.z = 0.09 * Math.cos(time * 0.13 + i * 1.7);
    });
  }

  dispose() {
    for (const m of [this.specks, this.wheel, ...this.beams]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
