import { Color, DirectionalLight, HemisphereLight, Mesh, type Ray, Scene, Vector2, Vector3 } from 'three';
import { growTree, type Limb, seeded, treeGeometry } from '../engine/branches.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import { type Bounds, ground, GroundMask } from '../engine/ground.ts';
import { type Lamp, Lamps } from '../engine/lamps.ts';
import { defaultGrade } from '../engine/post.ts';
import { Path } from '../engine/rig.ts';
import { shared } from '../engine/shared.ts';
import { lerpSky, skyState, treeLine } from '../engine/sky.ts';
import { Gingerbread, globes, Sweets } from '../scenes/candy.ts';
import { skyline } from '../scenes/distance.ts';
import { Road, ROAD_WASH } from '../scenes/road.ts';
import { barkMaterial, drops, fir, leaves, TINT, wrap } from '../scenes/wrapped.ts';
import type { Chapter, ChapterContext, TapAction } from './types.ts';

/**
 * III. The Sugar Road — under two candy canes as tall as a house and down a lane of sweets to a
 * gatehouse made of gingerbread. The Star tries everything: it rolls a peppermint all the way down the
 * lane, gets itself stuck behind a frosted window, and comes out faintly pink.
 *
 * East is +x and south is +z; the road runs east and bends down toward the river.
 */

/** Along the way (m): the arch, the lane of sweets, the gatehouse. */
const ARCH = 17;
const LANE = [20.5, 62] as const;
const HOUSE = 78;

const MOON = new Vector3(0.05, 0.95, 0.3).normalize();
const SUGAR = [new Color(1, 0.16, 0.1), new Color(0.1, 0.95, 0.4), new Color(1, 0.62, 0.12), new Color(0.16, 0.42, 1), new Color(1, 0.2, 0.62), new Color(0.1, 0.8, 0.8)];

export async function build(ctx: ChapterContext): Promise<Chapter> {
  const { tier, star, walker, audio, ui } = ctx;
  const scene = new Scene();
  const bounds: Bounds = [-30, -62, 176, 132];
  const path = new Path(
    [
      [0, 0],
      [16, 0.4],
      [30, -1],
      [46, 0.8],
      [62, 0.4],
      [78, 0],
      [92, 1.6],
      [106, 7],
      [118, 15.5],
      [128, 25],
    ],
    () => 5.8,
  );
  const v = new Vector2();
  const tangent = new Vector2();
  /** A place beside the way: `off` to the right of it, `y` up. */
  const at = (s: number, off: number, y: number, out = new Vector3()) => {
    // (straight on past either end)
    const past = s < 0 ? s : s > path.length ? s - path.length : 0;
    path.at(s, v, tangent);
    return out.set(v.x + tangent.x * past - tangent.y * off, y, v.y + tangent.y * past + tangent.x * off);
  };
  const line: [number, number][] = path.points.filter((_, i) => i % 6 === 0).map((p) => [p.x, p.y]);
  const mask = new GroundMask(bounds, 7);
  const road = new Road([[-40, -4], [-18, -1.4], ...line, [140, 38], [152, 54]]);
  road.pave(mask);
  mask.soften(1.5);
  scene.add(ground({ mask, a: ctx.surface('asphalt'), aScale: 3.4, b: ctx.surface('dryGrass'), bScale: 1.8, tone: 0.92, wash: ROAD_WASH, extent: 380 }));
  scene.add(road.curbs());

  const lamps: Lamp[] = [];
  const glow: GlowLight[] = [];
  const solids: { x: number; z: number; r: number }[] = [];
  const fine = tier === 'low' ? 1.8 : tier === 'mid' ? 1.3 : 1;

  // Trees either side: lit from below in one colour, with globes hung in their crowns.
  const wood: Mesh[] = [];
  const barks = [barkMaterial(0x7a6a5e, 1.3)];
  const foliage: { limbs: Limb[]; x: number; z: number; turn: number; count: number }[] = [];
  const hung: { at: Vector3; r: number; color: Color; from: number }[] = [];
  const tree = (seed: number, x: number, z: number, height: number, color: Color, o: { globes?: number; falls?: number; wrapped?: Color; strength?: number; leaves?: number } = {}) => {
    const rand = seeded(seed + 5);
    const limbs = growTree({ seed, height, spread: 0.66, depth: tier === 'low' ? 5 : 6, trunk: 0.55, bends: 3 });
    const m = new Mesh(treeGeometry(limbs), barks[0]);
    m.position.set(x, 0, z);
    m.rotation.y = seed;
    wood.push(m);
    scene.add(m);
    const c = Math.cos(seed);
    const s = Math.sin(seed);
    const high = limbs.filter((l: Limb) => l.depth >= 2 && l.depth <= 4 && l.b.y > height * 0.45);
    for (let i = 0; i < (o.globes ?? 0) && high.length; i++) {
      const l = high[Math.floor(rand() * high.length)] as Limb;
      const r = 0.17 + rand() * 0.2;
      const from = l.b.y;
      hung.push({ at: new Vector3(x + l.b.x * c + l.b.z * s, from - 0.35 - rand() * 1.5, z + l.b.z * c - l.b.x * s), r, color: SUGAR[Math.floor(rand() * SUGAR.length)] as Color, from });
    }
    if (o.falls) lamps.push(...drops(limbs, x, z, o.falls, seed, seed + 9));
    if (o.leaves !== 0) foliage.push({ limbs, x, z, turn: seed, count: Math.round((o.leaves ?? 1) * (tier === 'low' ? 500 : tier === 'mid' ? 1100 : 2000)) });
    if (o.wrapped) lamps.push(...wrap(limbs, { x, z, turn: seed, color: o.wrapped, depth: 3, pitch: 0.24 * fine, gap: 0.2 * fine, size: 0.055, brightness: 6, seed }));
    const strong = o.strength ?? 1;
    glow.push({ x, z, radius: height * 0.8, y: 3, color, intensity: strong }, { x, z, radius: height * 1.25, y: 6, color, intensity: strong * 0.55 });
    solids.push({ x, z, r: (limbs[0]?.ra ?? 0.4) + 0.35 });
  };
  const deep = new Color(0.12, 0.1, 1);
  const plum = new Color(0.55, 0.08, 0.9);
  const leaf = new Color(0.05, 0.9, 0.3);
  tree(103, 8, -10.5, 12, deep, { globes: 5, falls: 3 });
  tree(108, 7, 10.8, 11.5, new Color(1, 0.5, 0.18), { globes: 5, strength: 0.6, wrapped: TINT.warm, leaves: 0.4 });
  tree(115, 27, -13.5, 13, plum, { globes: 7 });
  tree(121, 31, 13, 12.5, deep, { globes: 7, falls: 3 });
  tree(127, 46, -13, 12, deep, { globes: 6, falls: 3 });
  tree(133, 52, 14, 13, plum, { globes: 7 });
  tree(139, 65, -13, 12.5, new Color(1, 0.42, 0.14), { globes: 7, strength: 0.7 });
  tree(144, 67.5, 13.5, 12.5, leaf, { globes: 6, strength: 0.8 });
  tree(151, 93, -9.5, 13, deep, { globes: 8, falls: 3 });
  tree(156, 97, 15, 12, plum, { globes: 8 });
  tree(162, 109, -4, 13, new Color(1, 0.4, 0.14), { globes: 8, strength: 0.6 });
  tree(168, 108, 24, 12, deep, { globes: 7, falls: 4 });
  const crown = leaves(foliage, 0x8a5a34);
  scene.add(crown.mesh);
  // What's next, seen from here: whole trees of one colour.
  for (const [seed, x, z, h, c] of [[171, 134, 9, 13, TINT.rose], [172, 146, 22, 12, TINT.green], [173, 128, 44, 13, TINT.blue], [174, 150, 40, 11, TINT.gold]] as const) {
    const limbs = growTree({ seed, height: h, spread: 0.7, depth: 5, trunk: 0.5, bends: 3 });
    lamps.push(...wrap(limbs, { x, z, color: c, depth: 4, pitch: 0.32 * fine, gap: 0.27 * fine, size: 0.065, brightness: c === TINT.blue ? 13 : 8, seed }));
    glow.push({ x, z, radius: 15, y: 5, color: c, intensity: 0.8 });
  }
  const far = [TINT.blue, TINT.violet, TINT.green, TINT.gold, TINT.rose, TINT.blue, TINT.red, TINT.teal, TINT.violet, TINT.warm];
  far.forEach((color, i) => {
    const x = 2 + i * 14 + ((i * 37) % 9);
    const z = (i % 2 ? 1 : -1) * (40 + ((i * 29) % 13));
    const limbs = growTree({ seed: 190 + i, height: 8 + ((i * 7) % 4), spread: 0.72, depth: 4, trunk: 0.5 });
    lamps.push(...wrap(limbs, { x, z, color, depth: 4, pitch: 0.42 * fine, gap: 0.38 * fine, size: 0.07, brightness: color === TINT.blue ? 12 : 8, seed: i }));
    glow.push({ x, z, radius: 13, y: 4, color, intensity: 0.5 });
  });
  const firs: [number, number, number, Color][] = [[ARCH - 1, -6.9, 3.2, TINT.green], [ARCH - 1, 6.9, 3.2, TINT.green], [ARCH + 1.2, -8.6, 2.5, TINT.red], [ARCH + 1.2, 8.6, 2.5, TINT.red], [HOUSE - 2.4, -9, 3.4, TINT.green], [HOUSE - 2.4, 9, 3.4, TINT.green], [HOUSE + 13, 6.6, 2.7, TINT.rose], [HOUSE + 17, -6.8, 2.9, TINT.gold]];
  firs.forEach(([s, off, h, c], i) => {
    const p = at(s, off, 0);
    lamps.push(...fir(p.x, p.z, h, c, i + 30, 5));
    glow.push({ x: p.x, z: p.z, radius: 4.4, y: 1.2, color: c, intensity: 0.55 });
    solids.push({ x: p.x, z: p.z, r: 0.9 });
  });

  const sweets = new Sweets(at, ARCH, LANE[0], LANE[1]);
  scene.add(sweets.group);
  lamps.push(...sweets.lamps);
  glow.push(...sweets.glow);
  for (const e of [-1, 1]) {
    const p = at(ARCH, e * 4.72, 0);
    solids.push({ x: p.x, z: p.z, r: 0.5 });
  }
  for (const g of sweets.gumdrops) solids.push({ x: g.at.x, z: g.at.z, r: g.r * 0.6 + 0.15 });

  path.at(HOUSE, v, tangent);
  const house = new Gingerbread(new Vector3(v.x, 0, v.y), Math.atan2(-tangent.x, -tangent.y));
  scene.add(house.group);
  lamps.push(...house.lamps);
  glow.push(...house.glow);
  for (const e of [-1, 1]) for (const d of [0.2, 2.2, 4.2]) {
    const p = at(HOUSE + d, e * 5.3, 0);
    solids.push({ x: p.x, z: p.z, r: 1.35 });
  }

  const planets = globes(hung);
  scene.add(planets.group);
  lamps.push(...planets.lamps);
  for (const [i, h] of hung.entries()) if (i % 3 === 0) glow.push({ x: h.at.x, z: h.at.z, radius: 5, y: 3, color: h.color, intensity: 0.28 });

  const lights = new Lamps(lamps);
  scene.add(lights.mesh);

  scene.add(skyline(560));
  scene.add(treeLine({ radius: 230, height: 9.5, color: new Color(0.004, 0.005, 0.011), under: new Color(0.022, 0.01, 0.02), seed: 12 }));
  scene.add(new HemisphereLight(0x403a78, 0x140a08, 0.55));
  const moonlight = new DirectionalLight(0x9a90ff, 0.4);
  moonlight.position.copy(MOON).multiplyScalar(100);
  scene.add(moonlight, moonlight.target);

  const night = skyState({
    zenith: new Color(0.0016, 0.0017, 0.0072),
    horizon: new Color(0.0105, 0.0078, 0.0185),
    stars: 0.32,
    lightPollution: new Color(0.03, 0.013, 0.016),
    milkyWay: 0,
    moon: 0.75,
    moonDir: MOON,
    sunDir: new Vector3(-0.88, -0.36, 0.3).normalize(),
  });
  const grade = { ...defaultGrade(), exposure: 1.02, bloom: 0.11, power: 1.13, saturation: 1.22, tint: new Color(1.02, 0.99, 1), lift: new Color(0.0055, 0.0035, 0.0085) };

  // --- What happens ---
  type Act = 'staring' | 'tasting' | 'rolling' | 'stuck' | 'freed' | 'planets';
  let act: Act = 'staring';
  let t = 0;
  let clock = 0;
  let treat = 0;
  let sat = 0;
  let wheelAt = ARCH + 3;
  let wheelSpeed = 0;
  let wheelTurn = 0;
  let wheelOff = -2.2;
  let fallen = 0;
  let knock = 0;
  let offer: (() => void) | null = null;
  const said = new Set<string>();
  const goTo = new Vector3();
  const here = new Vector3();
  const go = (next: Act) => {
    act = next;
    t = 0;
  };
  const once = (what: string, text: string, seconds = 5) => {
    if (said.has(what)) return;
    said.add(what);
    ui.say(text, seconds);
  };
  /** Each gumdrop has its own note: the bigger, the lower. */
  const ring = (i: number, volume = 0.8) => {
    const g = sweets.gumdrops[i];
    if (!g) return;
    sweets.ring(i);
    // (on the music's next third of a beat: this song skips, long-short, and whatever you play fits)
    const b = audio.beat();
    if (b) audio.note('gumdrop', i % 10, b.began + Math.ceil((b.now - b.began) * 6) / 6, { volume, at: g.at });
    else void audio.sfxIndex('gumdrop', i % 10, { volume, at: g.at });
  };
  const free = () => {
    if (act !== 'stuck') return;
    offer?.();
    offer = null;
    house.trapped(0, 0, 0);
    star.place(house.window);
    star.presence = 1;
    star.kick(new Vector3(-4, 3.2, 5));
    star.burst(70, 2.6);
    void audio.sfx('pop', { at: house.window, volume: 0.9 });
    go('freed');
  };

  const chapter: Chapter = {
    scene,
    path,
    solids,
    music: 'candy',
    ambience: 'field',
    steps: 'step-gravel',

    enter() {
      audio.preload('', ['gumdrop', 'pop', 'crackle']);
      Object.assign(ctx.post.grade, grade);
      lerpSky(ctx.sky.state, night, night, 1);
      shared.uFogColor.value.setRGB(0.0098, 0.0068, 0.0142);
      shared.uFogDensity.value = 0.0062;
      shared.uFogHeight.value = 6;
      shared.uFogGlow.value = 0.44;
      shared.uGlowGain.value = 1;
      ctx.glow.setBounds(...bounds);
      ctx.glow.setLights(glow);
      const warm = new Color(1, 0.7, 0.42);
      const lit = (s: number, off: number, y: number, color: Color, intensity: number, distance: number) => ({ position: at(s, off, y), color, intensity, distance });
      ctx.lights.sources = [
        lit(ARCH - 3.4, -2.6, 2, warm, 26, 11),
        lit(ARCH - 3.4, 2.6, 2, warm, 26, 11),
        lit(HOUSE - 4.2, -4.4, 2.2, warm, 34, 13),
        lit(HOUSE - 4.2, 4.4, 2.2, warm, 34, 13),
        lit(HOUSE + 2.2, 0, 3.4, warm, 16, 10),
        ...[28, 38, 48, 58].flatMap((s, i) => [lit(s, i % 2 ? 2.6 : -2.6, 2.6, new Color(1, 0.8, 0.62), 11, 9)]),
      ];
      star.presence = 1;
      star.blush = 0;
      star.led = false;
      star.lean = 0;
      star.agility = 2.6;
      star.place(at(7, 1, 1.6));
      go('staring');
    },

    update(dt) {
      clock += dt;
      t += dt;
      const p = walker.position;
      here.set(p.x, 1.4, p.z);
      const s = walker.s;
      const swing = Math.sin(clock * 1.9);

      if (act === 'staring') {
        // It stops dead. Then up one cane, along the crook, and down.
        const k = Math.min(1, Math.max(0, (t - 2.2) / 5));
        if (k <= 0) at(ARCH - 6.5, 0.4, 1.7 + 0.05 * swing, star.target);
        else {
          const a = k * Math.PI;
          at(ARCH - 0.75 - Math.sin(clock * 3) * 0.35, -Math.cos(a) * 4.7, 1.2 + Math.sin(a) * 5.4, star.target);
        }
        star.agility = k > 0 ? 4 : 2.6;
        star.excitement = k > 0 ? 0.5 : 0.08;
        if (s > 2) once('stripes', 'Everything here is striped. It has to go up and check.', 5);
        if ((k >= 1 && t > 7.6) || s > ARCH - 1) go('tasting');
      } else if (act === 'tasting') {
        // From gumdrop to gumdrop, across and across, ringing each as it lands.
        const order = [0, 10, 1, 11, 2, 12, 3];
        const i = order[Math.min(treat, order.length - 1)] as number;
        const g = sweets.gumdrops[i]!;
        const hop = Math.min(1, t / 0.75);
        goTo.copy(g.at);
        star.agility = 7;
        star.target.set(goTo.x, g.r + 0.28 + Math.sin(hop * Math.PI) * 1.15, goTo.z);
        star.excitement = 0.5;
        if (hop >= 1 && sat !== treat + 1) {
          sat = treat + 1;
          ring(i);
          star.burst(10, 1.1);
        }
        const ahead = g.at.distanceTo(here);
        if (hop >= 1 && t > 1 && treat < order.length - 1 && ahead < 13) {
          treat++;
          t = 0;
        }
        if (s > ARCH + 3) once('taste', 'It has never seen candy. It tries one of everything.', 5);
        if (s > LANE[0] + 12) go('rolling');
      } else if (act === 'rolling') {
        // Behind the great peppermint, then on top of it, all the way down the lane.
        if (wheelAt < s + 5 && wheelAt < HOUSE - 9) {
          // (it catches the wheel up to just ahead of you, if you've passed it; at the house it stops, however close you are)
          wheelAt = Math.max(wheelAt, s + 5);
          wheelSpeed = 1;
        }
        const lead = wheelAt - s;
        const want = wheelAt > HOUSE - 9 ? 0 : lead < 7 ? 4.6 : lead < 13 ? 2.2 : 0.5;
        wheelSpeed += (want - wheelSpeed) * Math.min(1, dt * 1.4);
        at(wheelAt - 0.1, wheelOff, 1.36 + 0.09 * Math.abs(Math.sin(clock * 8)), star.target);
        star.agility = 9;
        star.excitement = 0.6;
        star.lean = -wheelTurn * 0.5;
        once('roll', 'One of them rolls.', 4);
        if (wheelAt > HOUSE - 9.4 && wheelSpeed < 0.5) {
          star.lean = 0;
          go('stuck');
        }
      } else if (act === 'stuck') {
        // In at the window, and then it can't find the way out.
        if (t < 1.5) {
          star.agility = 4;
          star.target.copy(house.window);
          star.excitement = 0.4;
          star.presence = t < 1 ? 1 : Math.max(0, 1 - (t - 1) * 3);
        } else {
          star.presence = 0;
          const jab = Math.floor(clock * 1.7);
          const rx = Math.sin(jab * 12.9) * 0.9;
          const ry = Math.sin(jab * 7.7) * 0.8;
          const push = Math.min(1, ((clock * 1.7) % 1) * 5);
          house.trapped(Math.min(1, (t - 1.4) * 2), rx * push, ry * push);
          if (s > HOUSE - 24) once('window', 'It went in to look. Now it’s stuck in the window.', 6);
          if (!offer && s > HOUSE - 15) {
            offer = ui.offer('Knock on the glass', () => knocked());
            // Turned toward it, if you aren't looking at something else: on a phone it's off to the side.
            if (!walker.lookedRecently(2.5)) walker.glideTo(Math.atan2(p.x - house.window.x, p.z - house.window.z) * 0.75 + walker.yaw * 0.25, 0.09, 2.2);
          }
          // (out it comes as you go by, but not before you could have seen it was in there)
          if (s > HOUSE + 1.5 && t > 4.5) free();
        }
      } else if (act === 'freed') {
        star.blush = Math.min(1, star.blush + dt * 1.4);
        // Dizzy, shaking the sugar off.
        const k = Math.min(1, t / 3.4);
        star.agility = 4;
        at(Math.max(HOUSE - 4, s + 3.2), Math.sin(clock * 5) * 0.8 * (1 - k * 0.6), 1.5 + 0.2 * Math.sin(clock * 9), star.target);
        star.lean = Math.sin(t * 17) * 0.5 * (1 - k);
        star.excitement = 0.5;
        if (t > 0.9 && t < 3 && Math.random() < dt * 9) star.burst(4, 1.3);
        if (t > 1.6) once('pink', 'It comes out a little pink. It says that’s the light.', 6);
        if (t > 5) {
          star.lean = 0;
          go('planets');
        }
      } else {
        // On under the globes, up to look at each and back to the road.
        const next = Math.min(path.length - 1.5, Math.max(HOUSE + 6, s + 7));
        const near = hung.reduce<{ d: number; at: Vector3 | null }>((b, h) => {
          at(next, 0, 0, goTo);
          const d = Math.hypot(h.at.x - goTo.x, h.at.z - goTo.z);
          return d < b.d ? { d, at: h.at } : b;
        }, { d: 11, at: null });
        const up = Math.max(0, Math.sin(clock * 0.55)) ** 2;
        at(next, Math.sin(clock * 0.9) * 1.8, 1.1 + 0.45 * Math.abs(Math.sin(clock * 4.6)), star.target);
        if (near.at && s < path.length - 14) star.target.lerp(goTo.copy(near.at).add(new Vector3(0, -0.55, 0)), up * 0.92);
        star.agility = 2.8;
        star.excitement = 0.35;
        // The pink wears off, nearly.
        star.blush = Math.max(0.35, star.blush - dt * 0.03);
        if (s > HOUSE + 9) once('planets', 'Somebody has hung planets in the trees.', 5);
      }

      // The rolling one.
      if (act === 'rolling' || wheelSpeed > 0.01) {
        wheelAt += wheelSpeed * dt;
        wheelTurn += (wheelSpeed * dt) / 0.62;
        wheelOff += (Math.sin(wheelAt * 0.16) * 1.5 - wheelOff) * Math.min(1, dt * 0.8);
        if (act !== 'rolling') wheelSpeed = Math.max(0, wheelSpeed - dt * 2);
      }
      if (act !== 'rolling' && act !== 'staring' && act !== 'tasting') fallen = Math.min(1, fallen + dt * 0.55);
      // It wobbles like a dropped coin and settles on its side.
      const tip = fallen <= 0 ? 0 : 1 - Math.abs(Math.cos(fallen * fallen * 11)) * (1 - fallen) ** 1.4;
      const wheel = sweets.wheel;
      at(wheelAt, wheelOff, 0.62 - tip * 0.47, wheel.position);
      path.at(wheelAt, v, tangent);
      wheel.rotation.set(-tip * Math.PI * 0.5, Math.atan2(-tangent.y, tangent.x) + 0.04 * Math.sin(clock * 3) * Math.min(1, wheelSpeed), -wheelTurn);
      sweets.update(dt);

      knock = Math.max(0, knock - dt * 3);
      ctx.glow.moving.length = 0;
      ctx.glow.moving.push(star.glow);
    },

    pick(ray: Ray): TapAction | null {
      if (act === 'stuck' && t > 1.5 && ray.distanceToPoint(house.window) < 1.1) return knocked;
      if (star.presence > 0.5 && ray.distanceToPoint(star.group.position) < 0.4 + star.group.position.distanceTo(ray.origin) * 0.03)
        return () => {
          star.burst(24);
          star.kick(new Vector3((Math.random() - 0.5) * 3, 3.5, (Math.random() - 0.5) * 3));
          void audio.sfx('star-hop', { at: star.group.position, volume: 0.7 });
        };
      let best = 30;
      let act2: TapAction | null = null;
      sweets.gumdrops.forEach((g, i) => {
        const d = g.at.distanceTo(ray.origin);
        if (d < best && ray.distanceToPoint(g.at) < g.r * 0.85) {
          best = d;
          act2 = () => ring(i, 1);
        }
      });
      for (const m of sweets.mints) {
        const d = m.at.distanceTo(ray.origin);
        if (d < best && ray.distanceToPoint(m.at) < m.r) {
          best = d;
          act2 = () => {
            m.spin = Math.min(16, m.spin + 7);
            void audio.sfx('crackle', { at: m.at, volume: 0.7 });
          };
        }
      }
      return act2;
    },

    cue(moment) {
      const to = { arch: 8, lane: 24, roll: 34, window: 66, freed: 68, planets: 92, end: 122 }[moment];
      if (to === undefined) return;
      walker.setPath(path, to);
      if (moment === 'lane') go('tasting');
      if (moment === 'roll') go('rolling');
      if (moment === 'window' || moment === 'freed') {
        wheelAt = HOUSE - 9;
        go('stuck');
        t = 2;
        if (moment === 'freed') free();
      }
      if (to > HOUSE) {
        wheelAt = HOUSE - 9;
        star.blush = 1;
        go('planets');
        star.place(at(to + 6, 0, 1.5));
      }
    },

    finished: () => walker.s > path.length - 5,

    dispose() {
      offer?.();
      star.blush = 0;
      lights.dispose();
      sweets.dispose();
      house.dispose();
      planets.dispose();
      crown.dispose();
      for (const m of wood) m.geometry.dispose();
      for (const b of barks) b.dispose();
    },
  };
  /** Three knocks and it's out. */
  let knocks = 0;
  function knocked() {
    if (act !== 'stuck') return;
    knocks++;
    knock = 1;
    void audio.sfx('crackle', { at: house.window, volume: 0.8 });
    if (knocks >= 3) free();
    else if (knocks === 1) ui.say('It knocks back.', 3);
  }
  return chapter;
}
