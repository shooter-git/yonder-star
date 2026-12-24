import { Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, type Ray, Scene, Vector2, Vector3 } from 'three';
import { growTree, type Limb, seeded, treeGeometry } from '../engine/branches.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import { type Bounds, ground, GroundMask } from '../engine/ground.ts';
import { type Lamp, Lamps } from '../engine/lamps.ts';
import { defaultGrade } from '../engine/post.ts';
import { Path } from '../engine/rig.ts';
import { glowlit, shared } from '../engine/shared.ts';
import { lerpSky, skyState, treeLine } from '../engine/sky.ts';
import { globes } from '../scenes/candy.ts';
import { skyline } from '../scenes/distance.ts';
import { struts } from '../scenes/lightTree.ts';
import { Road, ROAD_WASH } from '../scenes/road.ts';
import { armadillo, readers, rocker, serpent, type Sleeper } from '../scenes/sleepers.ts';
import { barkMaterial, climb, drops, leaves, TINT, wrap } from '../scenes/wrapped.ts';
import type { Chapter, ChapterContext, TapAction } from './types.ts';

/**
 * IV. The Wrapped Trees — the quiet middle of the first half. Six great trees stand dark until the Star
 * touches them; then each lights limb by limb, on the beat, and joins the same slow figure in a voice of
 * its own. Between them the Sleepers wake, do one small thing, and settle.
 *
 * East is +x and south is +z; the way bends down toward the river and runs beside it.
 */

const MOON = new Vector3(-0.1, 0.93, 0.36).normalize();
/** How many steps a tree lights in, and the seconds between them (half a bar). */
const STEPS = 8;
const STEP = 1;
/** Which of its five notes a tree climbs on. */
const RISE = [0, 1, 2, 1, 3, 2, 4, 3];

interface Voice {
  /** Along the way, and off to the side (m). */
  s: number;
  off: number;
  height: number;
  color: Color;
  tips?: Color;
  seed: number;
  /** What it goes on playing once it's lit: [eighth of four bars, note]. */
  figure: [number, number][];
  /** One great dome of strings, let down to the ground all round. */
  dome?: boolean;
  globes?: Color[];
}
const TREES: Voice[] = [
  { s: 17, off: -8, height: 13, color: TINT.rose, tips: TINT.red, seed: 201, figure: [[0, 2], [3, 3], [6, 1], [16, 2], [19, 4], [22, 3]], globes: [new Color(1, 0.2, 0.5), new Color(1, 0.5, 0.3), new Color(0.8, 0.2, 1)] },
  { s: 46, off: 4.7, height: 11.5, color: TINT.green, seed: 207, figure: [[0, 0], [16, 2]], dome: true },
  { s: 69, off: 9, height: 13.5, color: TINT.blue, tips: new Color(0.16, 0.42, 1), seed: 214, figure: [[4, 1], [7, 3], [12, 2], [20, 1], [23, 4], [28, 3]] },
  { s: 86, off: -8.4, height: 12.5, color: new Color(1, 0.36, 0.07), tips: TINT.gold, seed: 219, figure: [[8, 2], [11, 1], [24, 3], [27, 2], [30, 0]] },
  { s: 105, off: 8.4, height: 12, color: TINT.warm, tips: TINT.white, seed: 226, figure: [[2, 3], [10, 4], [18, 3], [26, 2]] },
  { s: 122, off: -8, height: 13, color: TINT.violet, tips: TINT.rose, seed: 233, figure: [[0, 0], [6, 2], [14, 1], [16, 3], [22, 2], [30, 1]] },
];

export async function build(ctx: ChapterContext): Promise<Chapter> {
  const { tier, star, walker, audio, ui } = ctx;
  const scene = new Scene();
  const bounds: Bounds = [-34, -44, 186, 168];
  const path = new Path(
    [
      [0, 0],
      [11, 9],
      [23, 16.5],
      [38, 20.5],
      [53, 21],
      [68, 24],
      [81, 31],
      [92, 41],
      [103, 50],
      [117, 56],
    ],
    () => 5.8,
  );
  const v = new Vector2();
  const tangent = new Vector2();
  const at = (s: number, off: number, y: number, out = new Vector3()) => {
    path.at(s, v, tangent);
    return out.set(v.x - tangent.y * off, y, v.y + tangent.x * off);
  };
  const line: [number, number][] = path.points.filter((_, i) => i % 6 === 0).map((p) => [p.x, p.y]);
  const mask = new GroundMask(bounds, 7);
  const road = new Road([[-22, -22], ...line, [130, 59], [146, 60]]);
  road.pave(mask);
  mask.soften(1.6);
  scene.add(ground({ mask, a: ctx.surface('asphalt'), aScale: 3.4, b: ctx.surface('dryGrass'), bScale: 1.8, tone: 0.92, wash: ROAD_WASH, extent: 380 }));
  scene.add(road.curbs());

  const lamps: Lamp[] = [];
  const glow: GlowLight[] = [];
  const solids: { x: number; z: number; r: number }[] = [];
  const fine = tier === 'low' ? 1.75 : tier === 'mid' ? 1.3 : 1;
  const bark = barkMaterial(0x6f6058, 1.25);
  const wood: Mesh[] = [];
  const foliage: { limbs: Limb[]; x: number; z: number; turn: number; count: number }[] = [];
  const hung: { at: Vector3; r: number; color: Color; from: number }[] = [];
  const planted = (limbs: Limb[], x: number, z: number, turn: number) => {
    const m = new Mesh(treeGeometry(limbs), bark);
    m.position.set(x, 0, z);
    m.rotation.y = turn;
    wood.push(m);
    scene.add(m);
    solids.push({ x, z, r: (limbs[0]?.ra ?? 0.4) + 0.35 });
  };

  // The six. Lamp group 0 always shines; then eight groups for each tree, from its foot to its fingertips.
  const glows: number[] = [];
  const feet: Vector3[] = [];
  TREES.forEach((t, n) => {
    const p = at(t.s, t.off, 0);
    feet.push(p);
    const rand = seeded(t.seed + 1);
    const depth = 4;
    const limbs = growTree({ seed: t.seed, height: t.height, spread: t.dome ? 0.8 : 0.68, depth: tier === 'low' ? 5 : 6, trunk: t.dome ? 0.8 : 0.42, bends: 3 });
    planted(limbs, p.x, p.z, t.seed);
    const up = climb(limbs, depth);
    const first = 1 + n * STEPS;
    const cell = (l: Limb) => first + Math.min(STEPS - 1, Math.floor(up(l) * STEPS));
    const blue = t.color === TINT.blue;
    lamps.push(...wrap(limbs, { x: p.x, z: p.z, turn: t.seed, color: t.color, tips: t.tips, depth, pitch: 0.17 * fine, gap: 0.15 * fine, size: 0.052, brightness: (blue ? 10 : 6) * fine, cell, seed: t.seed }));
    if (t.dome) {
      // Strings let down from the crown all round, out over the way and nearly to the grass.
      const strings = tier === 'low' ? 26 : 40;
      for (let i = 0; i < strings; i++) {
        const a = (i / strings) * Math.PI * 2;
        const wide = 10.2 + Math.sin(i * 2.4) * 0.8;
        const low = 2.5 + 0.35 * Math.sin(i * 1.7);
        const n2 = Math.round(58 / fine);
        for (let k = 0; k <= n2; k++) {
          const u = k / n2;
          const bend = (u * Math.PI) / 2;
          const r = 0.7 + Math.sin(bend) * wide;
          const y = low + (t.height + 0.4 - low) * Math.cos(bend) ** 0.82;
          lamps.push({ at: new Vector3(p.x + Math.cos(a) * r, y, p.z + Math.sin(a) * r), color: i % 5 === 2 ? new Color(0.35, 1, 0.25) : t.color, size: 0.055, brightness: 6.5 * (0.8 + rand() * 0.4), cell: first + Math.min(STEPS - 1, 2 + Math.floor(u * (STEPS - 2))), own: rand() });
        }
      }
    } else {
      foliage.push({ limbs, x: p.x, z: p.z, turn: t.seed, count: tier === 'low' ? 250 : tier === 'mid' ? 600 : 1100 });
      lamps.push(...drops(limbs, p.x, p.z, 5, t.seed, t.seed + 9).map((l) => ({ ...l, color: t.tips ?? t.color, cell: first + STEPS - 1 })));
    }
    if (t.globes) {
      const c = Math.cos(t.seed);
      const s = Math.sin(t.seed);
      const boughs = limbs.filter((l) => l.depth >= 2 && l.depth <= 4 && l.b.y > t.height * 0.4);
      for (let i = 0; i < 13; i++) {
        const l = boughs[Math.floor(rand() * boughs.length)] as Limb;
        hung.push({ at: new Vector3(p.x + l.b.x * c + l.b.z * s, l.b.y - 0.4 - rand() * 1.3, p.z + l.b.z * c - l.b.x * s), r: 0.17 + rand() * 0.17, color: t.globes[i % t.globes.length] as Color, from: l.b.y });
      }
    }
    glows.push(glow.length);
    glow.push({ x: p.x, z: p.z, radius: t.dome ? 13 : t.height * 0.95, y: 3.4, color: t.color, intensity: t.dome ? 1.5 : blue ? 1.7 : 1.1 }, { x: p.x, z: p.z, radius: t.height * 1.7, y: 6, color: t.color, intensity: blue ? 0.8 : 0.5 });
  });

  // Rain of light: tubes in the trees behind, falling slowly, and those trees lit from below.
  const behind: [number, number, number, number, Color][] = [
    [301, 6, 13, 11, new Color(0.12, 0.1, 1)], [302, 30, -15, 12, new Color(0.12, 0.1, 1)], [303, 34, 15, 11.5, new Color(0.5, 0.08, 0.9)], [304, 57, -14, 12.5, new Color(0.12, 0.1, 1)],
    [305, 60, 17, 11, new Color(0.05, 0.75, 0.4)], [306, 76, -17, 12, new Color(0.5, 0.08, 0.9)], [307, 84, 16, 12, new Color(0.12, 0.1, 1)], [308, 100, -16, 12, new Color(0.12, 0.1, 1)], [309, 114, 15, 12, new Color(0.05, 0.75, 0.4)],
  ];
  behind.forEach(([seed, s, off, h, color], i) => {
    const p = at(s, off, 0);
    const limbs = growTree({ seed, height: h, spread: 0.66, depth: 5, trunk: 0.5, bends: 3 });
    planted(limbs, p.x, p.z, seed);
    lamps.push(...drops(limbs, p.x, p.z, tier === 'low' ? 4 : 8, seed, seed + 2).map((l) => ({ ...l, color: i % 3 === 0 ? TINT.white : new Color(0.55, 0.75, 1), brightness: 7 })));
    foliage.push({ limbs, x: p.x, z: p.z, turn: seed, count: tier === 'low' ? 200 : tier === 'mid' ? 500 : 900 });
    glow.push({ x: p.x, z: p.z, radius: h * 0.75, y: 3, color, intensity: 0.75 }, { x: p.x, z: p.z, radius: h * 1.2, y: 6, color, intensity: 0.4 });
  });
  const far = [TINT.blue, TINT.violet, TINT.gold, TINT.rose, TINT.teal, TINT.blue, TINT.red, TINT.green, TINT.violet, TINT.warm, TINT.blue, TINT.gold, TINT.rose, TINT.green];
  far.forEach((color, i) => {
    const p = at(4 + i * 9.4, (i % 2 ? 1 : -1) * (36 + ((i * 29) % 15)), 0);
    const limbs = growTree({ seed: 320 + i, height: 8 + ((i * 7) % 4), spread: 0.72, depth: 4, trunk: 0.5 });
    lamps.push(...wrap(limbs, { x: p.x, z: p.z, color, depth: 4, pitch: 0.44 * fine, gap: 0.4 * fine, size: 0.07, brightness: color === TINT.blue ? 11 : 7, seed: i }));
    glow.push({ x: p.x, z: p.z, radius: 12, y: 4, color, intensity: 0.4 });
  });

  // Past the last of them the way runs on toward a warm light low in the trees: somebody's workshop.
  {
    const rand = seeded(91);
    const end = at(path.length, 0, 0);
    for (let i = 0; i < 9; i++) {
      const x = end.x + 16 + i * 5.4;
      const z = end.z + (i % 2 ? 9 : -10) + Math.sin(i * 2.2) * 5;
      const color = [TINT.warm, TINT.green, TINT.red, TINT.gold, TINT.warm, TINT.blue, TINT.warm, TINT.rose, TINT.green][i] as Color;
      const limbs = growTree({ seed: 350 + i, height: 9 + ((i * 5) % 4), spread: 0.7, depth: 4, trunk: 0.45 });
      lamps.push(...wrap(limbs, { x, z, color, depth: 4, pitch: 0.3 * fine, gap: 0.27 * fine, size: 0.065, brightness: color === TINT.blue ? 12 : 7, seed: i }));
      glow.push({ x, z, radius: 12, y: 4, color, intensity: 0.7 });
    }
    // Roof lines and small windows, a good way off.
    for (const [x, z, w, h] of [[48, -5, 9, 4.6], [58, 5, 7, 3.8], [66, -4, 11, 5.6]] as const) {
      for (let k = 0; k <= 60; k++) {
        const f = k / 60;
        const along = f < 0.5 ? f * 2 : 2 - f * 2;
        const p = new Vector3(end.x + x, h + along * w * 0.42, end.z + z + (f - 0.5) * w);
        lamps.push({ at: p, color: TINT.warm, size: 0.07, brightness: 7, own: rand() });
      }
      for (const o of [-0.25, 0.25]) for (const y of [0.35, 0.5]) lamps.push({ at: new Vector3(end.x + x, h * y, end.z + z + o * w), color: new Color(1, 0.6, 0.25), size: 0.42, brightness: 1.6, own: rand() });
      glow.push({ x: end.x + x - 3, z: end.z + z, radius: 13, y: 2.5, color: new Color(1, 0.62, 0.3), intensity: 1 });
    }
  }

  // A low white fence down both sides, as there is on the night.
  const white = glowlit(new MeshStandardMaterial({ color: 0xcfcfd6, roughness: 0.6 }), { key: 'fence', glow: 1.1 });
  const rails: [Vector3, Vector3, number][] = [];
  for (const e of [-1, 1])
    for (let s = 2; s < path.length - 3; s += 2.4) {
      // (open where the dome's trunk stands, so you can go in under it)
      if (e > 0 && s > 38 && s < 54) continue;
      const a = at(s, e * 3.75, 0);
      const b = at(s + 2.4, e * 3.75, 0);
      rails.push([a.clone().setY(0), a.clone().setY(0.98), 0.035]);
      for (const y of [0.5, 0.92]) rails.push([a.clone().setY(y), b.clone().setY(y), 0.026]);
    }
  const fence = struts(rails, white);
  scene.add(fence);

  // The Sleepers.
  const SLEEPERS: { make: () => Sleeper; s: number; off: number; said: string }[] = [
    { make: serpent, s: 32, off: 8.6, said: 'Somebody’s asleep in the lake. The lake’s asleep too.' },
    { make: readers, s: 60, off: -8.2, said: 'They nodded off before the end of the story.' },
    { make: rocker, s: 78, off: 8, said: 'The bear is asleep. Nobody has told the duck.' },
    { make: armadillo, s: 96, off: -7.4, said: 'This one was only resting its eyes.' },
  ];
  const sleepers = SLEEPERS.map((z) => {
    const one = z.make();
    const p = at(z.s, z.off, 0);
    const from = at(z.s - 5.5, 0, 0);
    one.group.position.copy(p);
    one.group.rotation.y = Math.atan2(from.x - p.x, from.z - p.z);
    one.group.userData.x = p.x;
    one.group.updateMatrixWorld(true);
    scene.add(one.group);
    glows.push(glow.length);
    const front = p.clone().lerp(from, 0.16);
    glow.push({ x: front.x, z: front.z, radius: 5.5, y: 1, color: new Color(1, 0.72, 0.44), intensity: 0.75 });
    solids.push({ x: p.x, z: p.z, r: 1.8 });
    return { ...z, one, p, front, touch: one.group.localToWorld(new Vector3(one.touch.x, one.touch.y, 0.4)), awake: 0, t: 0, on: false, calls: 0 };
  });
  // The serpent's lake: small blue lamps laid in the grass in ripples.
  {
    const c = (sleepers[0] as (typeof sleepers)[number]).p;
    const rand = seeded(77);
    for (let r = 0; r < 9; r++) {
      const n = Math.round((26 + r * 17) / Math.sqrt(fine));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r;
        const wide = 1.1 + r * 0.55;
        const wob = 1 + 0.1 * Math.sin(a * 5 + r * 1.3);
        const x = Math.cos(a) * wide * 1.45 * wob;
        const z = Math.sin(a) * wide * 0.72 * wob;
        const turn = (sleepers[0] as (typeof sleepers)[number]).one.group.rotation.y;
        const p = new Vector3(c.x + x * Math.cos(turn) + z * Math.sin(turn), 0.07 + rand() * 0.05, c.z - x * Math.sin(turn) + z * Math.cos(turn));
        path.at(path.nearest(new Vector2(p.x, p.z)).s, v);
        if (Math.hypot(v.x - p.x, v.y - p.z) < 3.9) continue;
        lamps.push({ at: p, color: r % 3 === 1 ? new Color(0.1, 0.5, 1) : TINT.blue, size: 0.05, brightness: 7, own: rand(), cell: 0 });
      }
    }
    glow.push({ x: c.x, z: c.z, radius: 8, y: 0.3, color: new Color(0.08, 0.2, 1), intensity: 0.9 });
  }

  const crown = leaves(foliage, 0x8a5a34);
  scene.add(crown.mesh);
  const planets = globes(hung);
  scene.add(planets.group);
  lamps.push(...planets.lamps.map((l) => ({ ...l, cell: STEPS })));

  const lights = new Lamps(lamps, { cells: 1 + TREES.length * STEPS });
  scene.add(lights.mesh);

  scene.add(skyline(500));
  scene.add(treeLine({ radius: 220, height: 10, color: new Color(0.004, 0.005, 0.012), under: new Color(0.014, 0.009, 0.026), seed: 15 }));
  scene.add(new HemisphereLight(0x34367c, 0x0a0808, 0.5));
  const moonlight = new DirectionalLight(0x8f8cff, 0.5);
  moonlight.position.copy(MOON).multiplyScalar(100);
  scene.add(moonlight, moonlight.target);
  const night = skyState({
    zenith: new Color(0.0013, 0.0018, 0.0078),
    horizon: new Color(0.0075, 0.0072, 0.0195),
    stars: 0.42,
    lightPollution: new Color(0.021, 0.012, 0.019),
    milkyWay: 0,
    moon: 0.75,
    moonDir: MOON,
    sunDir: new Vector3(-0.88, -0.36, 0.3).normalize(),
  });
  const grade = { ...defaultGrade(), exposure: 1.06, bloom: 0.115, power: 1.13, saturation: 1.24, tint: new Color(0.985, 0.99, 1.03), lift: new Color(0.0035, 0.0035, 0.0115) };

  // --- What happens ---
  /** Each tree: when it began to light (music time, −1 not yet), and how far it's got. */
  const grown = TREES.map(() => ({ since: -1, step: -1, level: new Float32Array(STEPS), pulse: 0, next: 0 }));
  /** When the last of the trees joined in (never, so far), and how long we've stood near the end waiting for it. */
  let sang = Infinity;
  let waited = 0;
  const stations = [...TREES.map((t, i) => ({ s: t.s, tree: i, sleeper: -1 })), ...SLEEPERS.map((z, i) => ({ s: z.s, tree: -1, sleeper: i }))].sort((a, b) => a.s - b.s);
  let stop = 0;
  let t = 0;
  let clock = 0;
  let own = 0;
  const said = new Set<string>();
  const here = new Vector3();
  const goTo = new Vector3();
  const once = (what: string, text: string, seconds = 5) => {
    if (said.has(what)) return;
    said.add(what);
    ui.say(text, seconds);
  };
  /** The music's own time (s), or ours if there's none. */
  const time = () => {
    const b = audio.beat();
    return b ? b.now - b.began : own;
  };
  const play = (key: string, index: number, when: number, place: Vector3, volume: number) => {
    const b = audio.beat();
    if (b) audio.note(key, index, b.began + when, { at: place, volume });
  };
  const light = (i: number) => {
    const g = grown[i]!;
    if (g.since >= 0) return;
    g.since = Math.ceil((time() + 0.12) / STEP) * STEP;
    walker.glance(goTo.copy(feet[i]!).setY(i === 1 ? 7 : 4.5), i === 1 ? 7 : 5);
    if (i === 0) once('climb', 'It touches one tree, and the light climbs.', 5);
  };
  const wake = (i: number) => {
    const z = sleepers[i]!;
    if (z.on && z.t < 5) return;
    z.on = true;
    z.t = 0;
    const now = time();
    // (in on the next bar)
    play('sleeper', i, Math.ceil((now + 0.08) / 0.5) * 0.5, z.touch, 0.95);
    once(`sleeper${i}`, z.said, 5);
  };

  const chapter: Chapter = {
    scene,
    path,
    solids,
    music: 'trees',
    ambience: 'field',
    steps: 'step-gravel',

    enter() {
      audio.preload('', ['sleeper', ...TREES.map((_, i) => `tree-${i}`)]);
      Object.assign(ctx.post.grade, grade);
      lerpSky(ctx.sky.state, night, night, 1);
      shared.uFogColor.value.setRGB(0.0068, 0.0066, 0.0155);
      shared.uFogDensity.value = 0.0072;
      shared.uFogHeight.value = 6.5;
      shared.uFogGlow.value = 0.5;
      shared.uGlowGain.value = 1;
      ctx.glow.setBounds(...bounds);
      ctx.glow.setLights(glow);
      ctx.lights.sources = [];
      star.presence = 1;
      star.blush = 0.3;
      star.led = false;
      star.lean = 0;
      star.agility = 2.4;
      star.place(at(8, 0.5, 1.5));
      stop = 0;
      t = 0;
    },

    update(dt) {
      clock += dt;
      own += dt;
      t += dt;
      const p = walker.position;
      here.set(p.x, 1.4, p.z);
      const s = walker.s;
      star.blush = Math.max(0, star.blush - dt * 0.01);
      if (s > 2) once('quiet', 'It goes quiet here, the way a house does when somebody’s sleeping.', 5.5);

      // From one to the next, waiting at each until you're close enough to see.
      const st = stations[stop];
      if (st) {
        const near = s > st.s - (st.tree === 1 ? 7 : 13.5);
        const late = s > st.s + 5;
        if (st.tree >= 0) {
          const foot = feet[st.tree]!;
          const g = grown[st.tree]!;
          const tall = TREES[st.tree]!.height;
          if (g.since < 0) {
            star.target.set(foot.x + Math.cos(clock * 1.3) * 1.5, 1.1 + 0.25 * Math.sin(clock * 2.2), foot.z + Math.sin(clock * 1.3) * 1.5);
            star.agility = 2.4;
            star.excitement = 0.15;
            if ((near && t > 1.4 && star.position.distanceTo(foot) < 3.4) || late) light(st.tree);
          } else {
            // Up it goes, round and round, just ahead of the light.
            const k = Math.min(1, Math.max(0, (time() - g.since) / (STEPS * STEP)));
            const r = TREES[st.tree]!.dome ? 1.4 + k * 1.2 : 1.1 + k * 2.6;
            star.target.set(foot.x + Math.cos(clock * 2.6) * r, 1 + k * (tall - 0.6), foot.z + Math.sin(clock * 2.6) * r);
            star.agility = 5;
            star.excitement = 0.45;
            if (st.tree === 1 && k > 0.12) once('up', 'Stand still a moment. Look up.', 5);
            if (k >= 1 || (late && k > 0.3)) {
              star.burst(30, 1.6);
              stop++;
              t = 0;
            }
          }
        } else {
          const z = sleepers[st.sleeper]!;
          if (!z.on) {
            // On tiptoe.
            const close = Math.min(1, t / 3);
            star.target.copy(z.touch).lerp(goTo.copy(here).setY(1.6), 0.24 * (1 - close * 0.72));
            star.target.y += 0.08 * Math.sin(clock * 3);
            star.agility = 2.2;
            star.excitement = 0.05;
            if ((s > st.s - 10.5 && t > 3) || late) {
              star.burst(16, 1);
              wake(st.sleeper);
              walker.glance(z.touch, 5.5);
              t = 0;
            }
          } else {
            star.target.copy(z.touch).add(goTo.set(Math.cos(clock * 1.9) * 1.7, 0.5 + 0.4 * Math.sin(clock * 2.9), Math.sin(clock * 1.9) * 1.1));
            star.agility = 3;
            star.excitement = 0.4;
            if (t > 5.5 || s > st.s + 7) {
              stop++;
              t = 0;
            }
          }
        }
      } else {
        const ahead = Math.min(path.length - 1.5, s + 6.5);
        at(ahead, Math.sin(clock * 0.8) * 1.4, 1.2 + 0.35 * Math.abs(Math.sin(clock * 3.4)), star.target);
        star.agility = 2.6;
        star.excitement = 0.3;
        if (s > 126) once('goodnight', 'It tells every one of them good night again. That takes a while.', 6);
      }

      // The trees: lighting, a step to each half bar, and then each playing its own part of the figure.
      const now = time();
      const looking = walker.pitch > 0.32;
      grown.forEach((g, i) => {
        const tree = TREES[i]!;
        const place = goTo.copy(feet[i]!).setY(tree.height * 0.5);
        const key = `tree-${i}`;
        const away = Math.hypot(p.x - feet[i]!.x, p.z - feet[i]!.z);
        if (g.since >= 0) {
          // (looking up at it hurries it along: two steps to the beat it was taking one)
          while (g.step < STEPS - 1 && now >= g.since + (g.step + 1) * STEP - (looking && away < 13 ? 0.5 * ((g.step + 1) % 2) : 0) - 0.12) {
            g.step++;
            play(key, RISE[g.step] as number, Math.max(now, g.since + g.step * STEP), place.clone(), 0.9);
            if (g.step === STEPS - 1) g.next = Math.ceil((now + 0.5) / 8) * 8;
          }
        }
        for (let k = 0; k < STEPS; k++) {
          const on = k <= g.step ? 1 : 0;
          const to = on ? 1 : 0.012;
          const was = g.level[k] as number;
          const l = was + (to - was) * Math.min(1, dt * (on ? 2.6 : 5));
          g.level[k] = l;
          lights.set(1 + i * STEPS + k, l * (1 + 0.12 * Math.sin(clock * 0.8 + k * 0.7 + i)), Math.max(0, on ? (1 - was) * 0.5 : 0) + g.pulse * (0.12 + 0.1 * (k / STEPS)));
        }
        g.pulse = Math.max(0, g.pulse - dt * 1.3);
        const all = g.level.reduce((a, b) => a + b, 0) / STEPS;
        const first = glows[i] as number;
        ctx.glow.setLevel(first, 0.03 + all * (1 + g.pulse * 0.25));
        ctx.glow.setLevel(first + 1, 0.03 + all * (1 + g.pulse * 0.2));
        if (g.step === STEPS - 1 && g.next > 0) {
          if (g.next < now - 8.5) g.next = Math.ceil(now / 8) * 8;
          for (const [e, n] of tree.figure) {
            const when = g.next + e * 0.25;
            // (each is sent a moment early and sounds exactly on time)
            if (when >= now + 0.1 - dt && when < now + 0.1) {
              if (away < 46) play(key, n, when, place.clone(), 0.62);
              g.pulse = 1;
            }
          }
          if (now > g.next + 8 - 0.1) g.next += 8;
        }
      });

      sleepers.forEach((z, i) => {
        z.t += dt;
        const to = z.on ? (z.t < 9 ? 1 : 0.45) : 0.09;
        z.awake += (to - z.awake) * Math.min(1, dt * 2.4);
        z.one.pose(z.on ? Math.max(0, z.awake) : 0, z.on ? z.t : 0, clock + i * 2);
        z.one.figure.wake(z.awake, z.on ? Math.exp(-z.t * 1.6) : 0);
        ctx.glow.setLevel(glows[TREES.length + i] as number, 0.12 + z.awake);
      });
      if (!said.has('all') && grown.every((g) => g.step === STEPS - 1)) {
        once('all', 'Six trees, one slow song.', 6);
        sang = own;
      }
      // Walking with us, whatever the pace, we don't leave until all six are singing, and we've stood and listened a moment.
      if (s > path.length - 12) waited += dt;
      const listen = s > path.length - 12 && waited < 45 && own - sang < 6;
      walker.linger += ((listen ? 0 : 1) - walker.linger) * (1 - Math.exp(-dt * 1.4));

      ctx.glow.moving.length = 0;
      ctx.glow.moving.push(star.glow);
    },

    pick(ray: Ray): TapAction | null {
      if (ray.distanceToPoint(star.group.position) < 0.4 + star.group.position.distanceTo(ray.origin) * 0.03)
        return () => {
          star.burst(24);
          star.kick(new Vector3((Math.random() - 0.5) * 3, 3.5, (Math.random() - 0.5) * 3));
          void audio.sfx('star-hop', { at: star.group.position, volume: 0.7 });
        };
      for (const [i, z] of sleepers.entries()) if (z.touch.distanceTo(ray.origin) < 20 && ray.distanceToPoint(goTo.copy(z.p).setY(1.4)) < 1.8) return () => wake(i);
      for (const [i, f] of feet.entries()) {
        if (f.distanceTo(ray.origin) > 26) continue;
        // Anywhere up the middle of the tree.
        const hit = [1.5, 4, 7, 9.5].some((y) => ray.distanceToPoint(goTo.copy(f).setY(y)) < 0.8 + y * 0.26);
        if (!hit) continue;
        return () => {
          if (grown[i]!.since < 0) light(i);
          else {
            grown[i]!.pulse = 1.6;
            const now = time();
            play(`tree-${i}`, Math.floor(Math.random() * 5), Math.ceil((now + 0.02) / 0.125) * 0.125, goTo.copy(f).setY(5).clone(), 0.8);
          }
        };
      }
      return null;
    },

    cue(moment) {
      const to = { rose: 8, serpent: 23, dome: 43, readers: 53, blue: 60, bear: 71, ember: 78, armadillo: 89, end: 124 }[moment];
      if (to === undefined) return;
      walker.setPath(path, to);
      stop = Math.max(0, stations.findIndex((x) => x.s > to));
      if (moment === 'end') stop = stations.length;
      t = 0;
      for (const [i, x] of TREES.entries()) if (x.s < to - 6) {
        light(i);
        grown[i]!.since -= STEPS;
      }
      const st = stations[stop];
      star.place(st ? (st.tree >= 0 ? feet[st.tree]!.clone().setY(1.4).add(new Vector3(1.4, 0, 0)) : sleepers[st.sleeper]!.touch.clone()) : at(to + 6, 0, 1.4));
    },

    finished: () => walker.s > path.length - 5,

    dispose() {
      star.blush = 0;
      lights.dispose();
      planets.dispose();
      crown.dispose();
      for (const z of sleepers) z.one.figure.dispose();
      for (const m of wood) m.geometry.dispose();
      fence.dispose();
      white.dispose();
      bark.dispose();
    },
  };
  return chapter;
}
