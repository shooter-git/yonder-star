import { Color, DirectionalLight, HemisphereLight, type Ray, Scene, Vector2, Vector3 } from 'three';
import type { Overlay } from '../engine/audio.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import { type Bounds, ground, GroundMask } from '../engine/ground.ts';
import { type Lamp, Lamps } from '../engine/lamps.ts';
import { defaultGrade } from '../engine/post.ts';
import { Path } from '../engine/rig.ts';
import { shared } from '../engine/shared.ts';
import { lerpSky, skyState, treeLine } from '../engine/sky.ts';
import { CloudArch } from '../scenes/clouds.ts';
import { ThreeTrees } from '../scenes/threeTrees.ts';
import { skyline } from '../scenes/distance.ts';
import { Grove } from '../scenes/grove.ts';
import { treeFarOff } from '../scenes/lightTree.ts';
import { PaintedNumber } from '../scenes/numbers.ts';
import { River } from '../scenes/river.ts';
import { Road, ROAD_WASH } from '../scenes/road.ts';
import { sparks, STRETCHES, TrailBelow } from '../scenes/trail.ts';
import { Wheel } from '../scenes/wheel.ts';
import { fir, TINT } from '../scenes/wrapped.ts';
import type { Chapter, ChapterContext, TapAction } from './types.ts';

/**
 * VI. The Wheel — a great wheel, and a ride on it. At the top it stops, and there's the whole night at once:
 * the way you came laid out in lights, the river, the city, the dark field, and a tall tree with nothing on
 * top. Then the ground again, an arch of clouds, the twelve days of Christmas, and three trees
 * with something written across them.
 *
 * East is +x and south is +z. The way runs west beside the river, past the wheel, and turns south; the road
 * already walked lies south and east, and the field and its tree beyond it, south-west.
 */

const MOON = new Vector3(0.3, 0.9, 0.31).normalize();
const HUB = new Vector3(-62, 17.8, -20);
const RADIUS = 14.5;
const BOARD = 53;
const CLOUDS = 82;
const FIRST = 92;
const APART = 4.9;
const TREE = new Vector3(-330, 0, 176);

/** The ride (s): up, however long you like at the top, down. The song's bars are two seconds each. */
const UP = 24;
const HUSH = 4;
const RUN = 16;
const DOWN = 15;

/** What came, by the day. */
const DAYS = [
  'One partridge, in a pear tree.',
  'Two turtle doves.',
  'Three French hens.',
  'Four calling birds.',
  'Five. Gold. Rings.',
  'Six geese, laying.',
  'Seven swans, swimming.',
  'Eight maids, milking. The cows came by themselves.',
  'Nine ladies, dancing.',
  'Ten lords, leaping.',
  'Eleven pipers, piping.',
  'Twelve drummers, drumming.',
];

type Act = 'toward' | 'waiting' | 'boarding' | 'rising' | 'top' | 'down' | 'off' | 'ground';

export async function build(ctx: ChapterContext): Promise<Chapter> {
  const { tier, star, walker, audio, ui, reducedMotion } = ctx;
  const scene = new Scene();
  const path = new Path(
    [
      [0, 0],
      [-14, 1.5],
      [-28, 0],
      [-39, -4.5],
      [-49, -6.5],
      [-58, -2.5],
      [-67, 5],
      [-76, 14.5],
      [-84, 26],
      [-90, 39],
      [-93.5, 53],
      [-94, 67],
      [-92, 82],
      [-90, 96],
    ],
    () => 5.8,
  );
  const came: [number, number][] = [[-70, 216], [-30, 206], [15, 197], [60, 182], [98, 158], [122, 124], [130, 86], [124, 48], [104, 18], [72, -2], [36, -4], [0, 0]];
  const v = new Vector2();
  const tangent = new Vector2();
  const at = (s: number, off: number, y: number, out = new Vector3()) => {
    path.at(s, v, tangent);
    return out.set(v.x - tangent.y * off, y, v.y + tangent.x * off);
  };
  const line: [number, number][] = path.points.filter((_, i) => i % 6 === 0).map((p) => [p.x, p.y]);
  const water: [number, number][] = [[380, 90], [250, -34], [150, -86], [60, -106], [-40, -114], [-150, -122], [-330, -170]];
  const land: Bounds = [-134, -44, 290, 282];
  const mask = new GroundMask(land, 5);
  // All the way you came, on past the wheel (where it widens, up to the foot of its steps), and down to the dark.
  const road = new Road([...came.slice(0, -1), ...line, [-88, 112], [-88, 126]], { bays: [{ at: [-61.5, -12.4], long: 19 }] });
  road.pave(mask);
  mask.soften(1.6);
  scene.add(ground({ mask, a: ctx.surface('asphalt'), aScale: 3.4, b: ctx.surface('dryGrass'), bScale: 1.8, tone: 0.92, wash: ROAD_WASH, extent: 900 }));
  scene.add(road.curbs());
  const wet = new GroundMask([-350, -250, 760, 500], 2);
  wet.stroke(water, 66, 'r', 1);
  const shine = { mask: wet.texture(), bounds: wet.bounds };
  const zenith = new Color(0.0012, 0.0018, 0.0082);
  const horizon = new Color(0.009, 0.0078, 0.021);
  const river = new River(water, 76, 500, { zenith, horizon });
  scene.add(river.mesh);

  const lamps: Lamp[] = [];
  const glow: GlowLight[] = [];
  const solids: { x: number; z: number; r: number }[] = [];
  const thin = tier === 'low' ? 1.8 : tier === 'mid' ? 1.35 : 1;

  // Lamp groups: 0 always; 1 the tree across the field; 2 the clouds; then what's written on the trees; then the way you came.
  const TREE_CELL = 1;
  const CLOUD_CELL = 2;
  const SIGN_CELL = 3;

  const wheel = new Wheel(HUB, RADIUS, tier, shine);
  scene.add(wheel.group);
  lamps.push(...wheel.frame.lamps);
  glow.push(...wheel.glow);
  for (const e of [-1, 1]) for (const f of [-1, 1]) solids.push({ x: HUB.x + e * 2.25, z: HUB.z + f * RADIUS * 0.52, r: 1.1 });
  solids.push({ x: HUB.x, z: HUB.z + 1, r: 3.4 });

  const grove = new Grove(scene, lamps, glow, solids, tier);
  const plant = (s: number, off: number, o: Omit<Parameters<Grove['plant']>[0], 'x' | 'z'>) => {
    const p = at(s, off, 0);
    grove.plant({ x: p.x, z: p.z, ...o });
  };
  const ember = new Color(1, 0.3, 0.07);
  // (nothing on the wheel's side of the road: you see all of it, all the way)
  plant(10, -9.5, { height: 11.5, seed: 501, color: TINT.red, tips: ember, leaves: 600 });
  plant(24, -12, { height: 12, seed: 502, color: TINT.gold, tips: TINT.warm, leaves: 700 });
  plant(40, -13, { height: 11, seed: 503, color: TINT.violet, tips: TINT.blue, leaves: 500, drops: 3 });
  // Along the river, behind it.
  for (let i = 0; i < 7; i++) grove.plant({ x: 4 - i * 21, z: -61 - ((i * 7) % 5), height: 8.5 + ((i * 3) % 3), seed: 520 + i, color: [TINT.blue, TINT.teal, TINT.rose, TINT.gold, TINT.violet, TINT.blue, TINT.green][i] as Color, far: true, brightness: 7, shine: 0.6 });
  for (let i = 0; i < 170 / thin; i++) { const f = i / (170 / thin); lamps.push({ at: new Vector3(30 - f * 180, 1.6 + 0.5 * Math.abs(Math.sin(f * 60)), -66 - f * 5), color: i % 9 ? TINT.warm : TINT.red, size: 0.09, brightness: 5 }); }
  plant(66, 10, { height: 11.5, seed: 505, color: TINT.blue, tips: TINT.teal, leaves: 500 });
  plant(88, 11, { height: 13, seed: 506, color: TINT.gold, tips: TINT.gold, pitch: 0.2, leaves: 600 });
  plant(98, -14, { height: 13, seed: 507, color: TINT.red, tips: TINT.rose, leaves: 700 });
  plant(114, -15, { height: 12.5, seed: 508, color: TINT.teal, tips: TINT.white, leaves: 500 });
  plant(131, -14, { height: 12, seed: 509, color: TINT.violet, tips: TINT.violet, leaves: 500 });
  plant(110, 12, { height: 11, seed: 510, color: TINT.blue, leaves: 400 });
  plant(150, -11, { height: 12, seed: 513, color: TINT.gold, tips: TINT.warm, leaves: 500 });
  plant(134, 12.5, { height: 12, seed: 511, color: TINT.green, tips: TINT.blue, leaves: 400 });
  // Three trees with a line of lights strung in front of each: I, a heart, U.
  const signFoot = new Vector3(-108.5, 0, 113);
  const signYaw = Math.atan2(-94 - signFoot.x, 74 - signFoot.z);
  const signAt = (right: number, front: number) => signFoot.clone().add(new Vector3(Math.cos(signYaw) * right + Math.sin(signYaw) * front, 0, -Math.sin(signYaw) * right + Math.cos(signYaw) * front));
  const sign = new ThreeTrees(signAt(0, 4.4), signYaw, SIGN_CELL, 0.13 * thin);
  const WAY_CELL = SIGN_CELL + sign.cells;
  lamps.push(...sign.lamps);
  for (const [right, height, seed, color, pitch] of [[-8.4, 13, 514, TINT.blue, 0.24], [0, 14, 512, TINT.red, 0.2], [8.6, 10.5, 515, TINT.violet, 0.3]] as const) {
    const p = signAt(right, 0);
    grove.plant({ x: p.x, z: p.z, height, seed, color, tips: color, pitch, shine: 1.2, brightness: color === TINT.red ? undefined : 5 });
  }
  const signGlow = glow.length;
  for (const [i, color] of [new Color(0.5, 0.3, 1), new Color(1, 0.14, 0.5), new Color(1, 0.18, 0.7)].entries()) {
    const p = signAt([-7.4, 0, 7.5][i] as number, 7);
    glow.push({ x: p.x, z: p.z, radius: i === 1 ? 12 : 9, y: 3, color, intensity: i === 1 ? 1 : 0.7 });
  }

  // The way you came, the tree at the start of it, and the bats.
  const way = new TrailBelow(came, WAY_CELL, tier, grove, glow);
  lamps.push(...way.lamps);
  // Other people's lights: the park round about, and the far bank.
  const tint = [TINT.blue, TINT.violet, TINT.gold, TINT.rose, TINT.teal, TINT.red, TINT.green, TINT.warm];
  for (let i = 0; i < 14; i++) grove.plant({ x: 170 - i * 29, z: -165 - ((i * 13) % 14), height: 9 + ((i * 5) % 4), seed: 540 + i, color: tint[(i * 3) % 8], far: true, brightness: 9, shine: 0 });
  for (let i = 0; i < 8; i++) grove.plant({ x: -20 + ((i * 37) % 90), z: 40 + i * 15, height: 8 + ((i * 7) % 4), seed: 560 + i, color: tint[(i * 5 + 1) % 8], far: true, brightness: 9, size: 0.12, shine: 0.4 });
  grove.done();
  lamps.push(...treeFarOff(TREE.x, TREE.z, tier === 'low' ? 5 : 3, TREE_CELL));
  glow.push({ x: TREE.x, z: TREE.z, radius: 28, y: 2, color: new Color(0.4, 0.22, 0.9), intensity: 0.9 });
  const flock = new Lamps(sparks(new Vector3(), tier === 'low' ? 90 : 190));
  flock.mesh.position.set(92, 26, -96);
  scene.add(flock.mesh);

  for (const [s, off, h, c] of [[6, 5.4, 1.9, TINT.blue], [22, -5.4, 2.6, TINT.warm], [40, 5.4, 2.8, TINT.red], [73, -5.6, 2.6, TINT.blue], [76, 5.4, 2.3, TINT.white]] as const) {
    const p = at(s, off, 0);
    lamps.push(...fir(p.x, p.z, h, c, Math.round(s)));
    glow.push({ x: p.x, z: p.z, radius: 4, y: 1, color: c, intensity: 0.6 });
    solids.push({ x: p.x, z: p.z, r: 0.9 });
  }

  const cloudAt = at(CLOUDS, 0, 0);
  const clouds = new CloudArch(cloudAt, Math.atan2(-tangent.x, -tangent.y), CLOUD_CELL, thin);
  scene.add(clouds.kit.group);
  lamps.push(...clouds.lamps);
  glow.push(...clouds.kit.glow);
  for (const e of [-1, 1]) {
    const p = at(CLOUDS, e * 5.4, 0);
    solids.push({ x: p.x, z: p.z, r: 2 });
  }

  // The twelve days of Christmas, down the left of the road, with little firs behind.
  const numbers: PaintedNumber[] = [];
  for (let n = 1; n <= 12; n++) {
    const s = FIRST + (n - 1) * APART + (n > 9 ? (n - 9) * 0.5 : 0);
    const p = at(s, -5.5, 0);
    const q = at(s - 1.6, 0, 0);
    const num = new PaintedNumber(n, p, Math.atan2(q.x - p.x, q.z - p.z));
    numbers.push(num);
    scene.add(num.group);
    solids.push({ x: p.x, z: p.z, r: n > 9 ? 1.6 : 1.1 });
    glow.push({ x: p.x + (q.x - p.x) * 0.2, z: p.z + (q.z - p.z) * 0.2, radius: 3.6, y: 0.8, color: TINT.warm, intensity: 0.55 });
    if (n < 12) {
      const f = at(s + APART / 2 + (n > 9 ? 0.25 : 0), -8.4, 0);
      lamps.push(...fir(f.x, f.z, 1.7 + ((n * 7) % 5) * 0.14, TINT.white, n + 40, 3.4));
    }
  }
  // What's next, a long way down the road.
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI;
    for (let k = 0; k < 13; k++) lamps.push({ at: new Vector3(-88 + Math.cos(a) * (1.2 + k * 0.5), 0.2 + Math.sin(a) * (1.2 + k * 0.5), 140), color: k === 12 ? TINT.blue : TINT.white, size: 0.07, brightness: 4 });
  }

  const lights = new Lamps(lamps, { cells: WAY_CELL + STRETCHES, road: { ...shine, every: tier === 'high' ? 6 : tier === 'mid' ? 10 : 16 } });
  scene.add(lights.mesh);
  scene.add(skyline(500));
  scene.add(treeLine({ radius: 470, height: 13, color: new Color(0.004, 0.005, 0.012), under: new Color(0.014, 0.009, 0.026), seed: 18 }));
  const air = new HemisphereLight(0x34367c, 0x0a0808, 0.55);
  scene.add(air);
  const moonlight = new DirectionalLight(0x8f8cff, 0.6);
  moonlight.position.copy(MOON).multiplyScalar(100);
  scene.add(moonlight, moonlight.target);
  const night = skyState({ zenith, horizon, stars: 0.5, lightPollution: new Color(0.022, 0.0125, 0.02), milkyWay: 0, moon: 0.75, moonDir: MOON, sunDir: new Vector3(-0.88, -0.36, 0.3).normalize() });
  const grade = { ...defaultGrade(), exposure: 1.06, bloom: 0.115, power: 1.12, saturation: 1.22, tint: new Color(1, 0.99, 1.015), lift: new Color(0.0035, 0.0035, 0.011) };

  // --- What happens ---
  let act: Act = 'toward';
  let t = 0;
  let clock = 0;
  let own = 0;
  let car = 0;
  let base = 0;
  let ride = 0;
  let climb = 0;
  let wasWalking = false;
  let song: Overlay | null = null;
  let offer: (() => void) | null = null;
  const from = new Vector3();
  const eye = new Vector3();
  const deck = new Vector3(HUB.x, 2.2, HUB.z + 3.4);
  const back = new Vector3();
  const spot = new Vector3();
  const floor = new Vector3();
  const lean = new Vector2();
  const said = new Set<string>();
  const seen = new Set<string>();
  const counts: { n: PaintedNumber; at: number; index: number; again?: boolean }[] = [];
  /** When the last of them has been counted (the music's clock), and when they were all gone back over. */
  let countedOut = 1e9;
  let back2 = -1;
  const count = (num: PaintedNumber, now: number, volume: number) => {
    if (!num.counting) {
      num.wake(clock);
      ui.say(DAYS[num.n - 1] as string, num.n === 5 ? 4.4 : 4);
    }
    const start = Math.ceil((now + 0.12) * 2) / 2;
    const each = num.n < 5 ? 0.5 : num.n === 5 ? 0.75 : 0.25;
    const beat = audio.beat();
    for (let k = 0; k < num.n; k++) {
      counts.push({ n: num, at: start + k * each, index: k });
      if (beat) audio.note('patch', k < 10 ? k : k - 2, beat.began + start + k * each, { at: num.place(k, spot).clone(), volume: k === 0 ? volume : volume * 0.8 });
    }
    if (num.n === 12) countedOut = start + num.n * each + 0.4;
  };
  const go = (a: Act) => {
    act = a;
    t = 0;
  };
  /** When the first letter of what's on the trees comes on (the music's clock), and how many have. */
  let signed = 1e9;
  let written = 0;
  const once = (what: string, text: string, seconds = 5) => {
    if (said.has(what)) return;
    said.add(what);
    ui.say(text, seconds);
  };
  const notice = (what: string, to: Vector3, seconds = 4.5) => {
    if (seen.has(what)) return;
    seen.add(what);
    walker.glance(to, seconds);
  };
  const withdraw = () => {
    offer?.();
    offer = null;
  };
  const time = () => {
    const b = audio.beat();
    return b ? b.now - b.began : own;
  };
  const ease = (k: number) => {
    const x = Math.min(1, Math.max(0, k));
    return x * x * x * (x * (x * 6 - 15) + 10);
  };
  /** Your eyes, in the car: over whichever side you're looking. */
  const aboard = (dt: number) => {
    const fx = -Math.sin(walker.yaw);
    const fz = -Math.cos(walker.yaw);
    const k = 1 - Math.exp(-dt * 1.6);
    lean.x += (fx * 0.62 - lean.x) * k;
    lean.y += (fz * 0.62 - lean.y) * k;
    wheel.floor(car, floor);
    return eye.set(floor.x + lean.x, floor.y + 1.46, floor.z + lean.y);
  };
  /** Turns your head for you, unless you're using it. */
  const show = (to: Vector3, dt: number, rate = 0.55) => {
    if (walker.lookedRecently(5)) return;
    const c = ctx.camera.position;
    const dx = to.x - c.x;
    const dz = to.z - c.z;
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(to.y - c.y, Math.hypot(dx, dz));
    const k = 1 - Math.exp(-dt * rate);
    walker.yaw += Math.atan2(Math.sin(yaw - walker.yaw), Math.cos(yaw - walker.yaw)) * k;
    walker.pitch += (Math.max(-0.42, Math.min(0.5, pitch)) - walker.pitch) * k;
  };
  const board = () => {
    withdraw();
    wasWalking = walker.auto;
    from.copy(ctx.camera.position);
    back.copy(from);
    eye.copy(from);
    walker.carried = eye;
    car = wheel.stopForYou().car;
    go('boarding');
  };
  const leave = () => {
    withdraw();
    if (act !== 'top') return;
    base = wheel.angle;
    go('down');
  };

  const chapter: Chapter = {
    scene,
    path,
    solids,
    get engaged() {
      return act === 'ground' && walker.s > FIRST - 14.5;
    },
    music: 'wheel',
    ambience: 'field',
    steps: 'step-gravel',

    enter() {
      audio.preload('', ['patch', 'wheel-stop', 'step-up']);
      audio.preloadCues(['whole-night']);
      Object.assign(ctx.post.grade, grade);
      lerpSky(ctx.sky.state, night, night, 1);
      shared.uFogColor.value.setRGB(0.0072, 0.0068, 0.0155);
      shared.uFogDensity.value = 0.0055;
      shared.uFogHeight.value = 6.5;
      shared.uFogGlow.value = 0.5;
      shared.uGlowGain.value = 1;
      ctx.glow.setBounds(-364, -176, 560, 450);
      ctx.glow.setLights(glow);
      ctx.lights.sources = [];
      star.presence = 1;
      star.blush = 0;
      star.led = false;
      star.lean = 0;
      star.agility = 2.6;
      star.place(at(9, 0.5, 1.5));
      go('toward');
    },

    update(dt) {
      clock += dt;
      own += dt;
      t += dt;
      const s = walker.s;
      const now = time();
      const high = Math.min(1, Math.max(0, (ctx.camera.position.y - 2) / 26));

      if (act === 'toward') {
        // Round and round on the rim, waving at you from the top.
        const a = clock * 0.9;
        star.agility = 5;
        star.excitement = 0.5;
        star.target.set(HUB.x + 2.2, HUB.y + Math.sin(a) * (RADIUS + 0.6), HUB.z - Math.cos(a) * (RADIUS + 0.6));
        if (s < 5 && t < 2.5) at(12, 0, 1.5, star.target);
        if (s > 4) once('wheel', 'It’s on the wheel before you’ve even seen the wheel.', 5.5);
        if (s > 5) notice('wheel', spot.set(HUB.x, HUB.y - 3, HUB.z), 6);
        if (s > BOARD - 15) go('waiting');
      } else if (act === 'waiting') {
        star.agility = 3.4;
        star.excitement = 0.35 + 0.3 * Math.max(0, Math.sin(clock * 5));
        star.target.set(HUB.x + 0.6, 2 + 0.35 * Math.abs(Math.sin(clock * 4.2)), HUB.z + 4.2);
        once('seat', 'It has saved you a seat.', 5);
        const near = s > BOARD - 11 && s < BOARD + 13;
        if (near && !offer) offer = ui.offer('Ride the wheel', board);
        else if (!near) withdraw();
        if (walker.auto && s > BOARD - 1 && s < BOARD + 5) board();
        if (s > BOARD + 22) {
          withdraw();
          once('walked', 'It comes along. It looks back at the wheel, though.', 5);
          go('ground');
        }
      } else if (act === 'boarding') {
        star.agility = 5;
        const waiting = wheel.speed > 0;
        const a = Math.min(1, t / 2.6);
        const k = a * a * (3 - 2 * a);
        wheel.floor(car, floor);
        star.target.set(HUB.x, waiting ? 2.6 : floor.y + 1.2, HUB.z + (waiting ? 2.4 : 0.8));
        if (waiting || ride === 0) eye.copy(from).lerp(deck, k).y += Math.sin(k * Math.PI) * 0.1;
        show(spot.set(HUB.x, 1.8, HUB.z), dt, 1.6);
        if (!waiting && k >= 1) {
          ride += dt;
          const b = Math.min(1, ride / 1.7);
          const e = b * b * (3 - 2 * b);
          eye.copy(deck).lerp(aboard(dt).clone(), e);
          eye.y += Math.sin(e * Math.PI) * 0.14;
          if (b >= 1) {
            base = wheel.angle;
            // The climb begins with its music, on a bar line of what's playing.
            const wait = audio.beat() ? Math.ceil((time() + 0.15) / 2) * 2 - time() : 0;
            const began = performance.now();
            climb = -wait;
            void audio.overlay('whole-night', () => (act === 'rising' || act === 'top' ? (performance.now() - began) / 1000 - wait : null), 0.05).then((o) => {
              song = o;
            });
            go('rising');
          }
        }
      } else if (act === 'rising') {
        climb += dt;
        const q = song ? song.time : climb;
        wheel.angle = base + Math.PI * ease(q / UP);
        aboard(dt);
        star.agility = 6;
        star.excitement = 0.5 * (1 - q / UP);
        star.target.set(eye.x - Math.sin(walker.yaw + 0.42) * 1.5, floor.y + 0.98 + 0.14 * Math.abs(Math.sin(clock * 4)) * (1 - q / UP), eye.z - Math.cos(walker.yaw + 0.42) * 1.5);
        // The river first, and then the city.
        show(q < 9 ? spot.set(60, 2, -100) : spot.set(420, 24, q < 17 ? -40 : 40), dt, 0.5);
        if (q > 7) once('quiet', 'The noise of the trail stays down there.', 5);
        if (q >= UP) {
          void audio.sfx('wheel-stop', { at: spot.copy(HUB), volume: 0.7 });
          go('top');
        }
      } else if (act === 'top') {
        climb += dt;
        const q = (song ? song.time : climb) - UP;
        wheel.angle = base + Math.PI;
        aboard(dt);
        star.agility = 3;
        star.excitement = 0;
        if (q > 0.4) once('all', 'The whole night, all at once.', 5);
        if (q < HUSH) show(spot.set(200, 0, 60), dt, 0.45);
        else if (q < HUSH + RUN) {
          // A light runs the way you came, all of it, and everything it passes answers.
          way.pulse = (q - HUSH) / RUN;
          show(way.at(way.pulse * 0.94 + 0.03, 0, spot), dt, 0.9);
          once('way', 'There’s the way you came.', 5);
        } else if (q < HUSH + RUN + 26) show(spot.copy(TREE).setY(16), dt, 0.5);
        if (q >= HUSH + RUN && way.pulse >= 0) {
          way.pulse = -1;
          wheel.flash = 1;
        }
        const looking = q > HUSH + RUN + 2;
        // On the edge of the car, on the side nearest that tree; and still.
        const w = looking ? Math.atan2(-(TREE.x - eye.x), -(TREE.z - eye.z)) + 0.16 : walker.yaw + 0.42;
        star.target.set(eye.x - Math.sin(w) * 1.35 - lean.x * 0.4, floor.y + 0.96, eye.z - Math.cos(w) * 1.35 - lean.y * 0.4);
        if (looking) star.agility = 1.6;
        if (q > HUSH + RUN + 4) once('tree', 'And far off, past a dark field, a tall tree with nothing on top.', 6.5);
        if (q > HUSH + RUN + 13) once('still', 'It hasn’t been this still all night.', 6);
        if (q > HUSH + 11 && !offer) offer = ui.offer('Down again', leave);
        if (q > HUSH + RUN + (wasWalking ? 22 : 90)) leave();
      } else if (act === 'down') {
        wheel.angle = base + Math.PI * ease(t / DOWN);
        aboard(dt);
        star.agility = 3;
        star.excitement = 0.1;
        star.target.set(eye.x - Math.sin(walker.yaw + 0.42) * 1.4, floor.y + 1, eye.z - Math.cos(walker.yaw + 0.42) * 1.4);
        show(t < 7 ? spot.set(20, 0, 150) : spot.set(-88, 1, 60), dt, 0.5);
        if (t > DOWN - 5 && song) {
          song.stop(5, 1);
          song = null;
        }
        if (t >= DOWN) {
          from.copy(eye);
          at(BOARD + 5, 0, 1.5, back);
          go('off');
        }
      } else if (act === 'off') {
        const a = Math.min(1, t / 1.6);
        const b = Math.min(1, Math.max(0, (t - 1.4) / 2.6));
        eye.copy(from).lerp(deck, a * a * (3 - 2 * a)).lerp(back, b * b * (3 - 2 * b));
        show(at(BOARD + 22, 0, 2, spot), dt, 1.2);
        star.agility = 3;
        star.excitement = 0.3;
        star.target.copy(at(BOARD + 11, 0, 1.3, spot));
        if (b >= 1) {
          walker.carried = null;
          walker.position.set(back.x, 0, back.z);
          walker.auto = wasWalking;
          go('ground');
          once('ground', 'Everything on the ground looks bigger than it did.', 5);
        }
      } else {
        // Off again: through the clouds, and along the numbers, one after another.
        const lead = Math.min(path.length - 3, Math.max(s + 7, BOARD + 14));
        star.agility = 3.4;
        star.excitement = 0.4;
        if (lead > FIRST - 2 && lead < FIRST + 12.6 * APART) {
          const n = Math.min(11, Math.max(0, Math.round((lead - FIRST) / APART)));
          const num = numbers[n] as PaintedNumber;
          star.target.copy(num.centre).setY(2.35 + 0.4 * Math.abs(Math.sin(clock * 3.4)));
        } else at(lead, Math.sin(clock * 0.9) * 1.4, 1.2 + 0.5 * Math.abs(Math.sin(clock * 3)), star.target);
        if (s > FIRST - 14.5) once('numbers', 'The twelve days of Christmas. The animals are playing all the parts.', 5.6);
        if (s > FIRST - 5) notice('numbers', numbers[1]!.centre.clone().setY(1.2), 5);
        // It counts them with you: along the row, one to a note.
        const counting = counts[0];
        if (counting && !counting.again && now < counting.at + 0.2) {
          star.agility = 9;
          star.target.copy(counting.n.place(counting.index, spot)).y += 0.35;
        }
        // And from the last of them all the way back to the first, as the song goes.
        if (back2 < 0 && numbers[11]!.counting && now > countedOut) {
          back2 = Math.ceil((now + 0.3) * 2) / 2;
          ui.say('And then all of it again, the other way.', 4.6);
          const beat = audio.beat();
          for (let i = 11; i >= 0; i--) {
            const when = back2 + (11 - i) * 0.25;
            for (let k = 0; k <= i; k++) counts.push({ n: numbers[i] as PaintedNumber, at: when + k * 0.012, index: k, again: true });
            if (beat) audio.note('patch', i % 10, beat.began + when, { at: (numbers[i] as PaintedNumber).centre, volume: 1 });
          }
          walker.glance((numbers[9] as PaintedNumber).centre, 3.6);
        }
        // Across three trees, a letter at a time; and this one it can read.
        if (s > path.length - 26 && signed > 1e8 && back2 >= 0 && now > back2 + 3.6) signed = Math.ceil((now + 1.6) / 2) * 2;
        const read = now - signed;
        if (read > -9) {
          notice('sign', sign.letters[1] as Vector3, 14);
          once('sign', 'Somebody has written something across three trees.', 6);
          if (read < 8) {
            const n = read < 1.2 ? 0 : read < 3.2 ? 1 : 2;
            star.agility = 4.5;
            star.target.copy(sign.letters[n] as Vector3).y += [4.1, 4.4, 3.4][n]! + 0.3 * Math.abs(Math.sin(clock * Math.PI));
          } else if (read < 13) {
            // To somebody asleep, first.
            star.agility = 4;
            star.target.copy(ctx.small.position).add(spot.set(0.1, 0.42 + 0.05 * Math.sin(clock * 5), 0));
            if (!said.has('told')) ctx.small.startle(0.5);
          } else if (read < 18) star.target.set(walker.position.x - Math.sin(walker.yaw - 0.1) * 2.1, 1.75 + 0.12 * Math.abs(Math.sin(clock * 4)), walker.position.z - Math.cos(walker.yaw - 0.1) * 2.1);
          if (read > 5.4) once('reads', 'The Star can read this one. It gets every word right.', 5.4);
          if (read > 11.6) once('told', 'It reads it to the Small Light. Then it reads it to you.', 6);
        }
      }
      if (act !== 'boarding' && act !== 'rising') ride = 0;
      const turning = act === 'toward' || act === 'waiting' || act === 'ground';
      if (turning) wheel.speed += (0.14 - wheel.speed) * (1 - Math.exp(-dt * 0.5));
      wheel.update(dt, clock, song ? song.time : now, act === 'rising' || act === 'top' || act === 'down' || act === 'off');

      // Each number counts what came that day as you come by: one to a beat at first, and faster when there are more.
      numbers.forEach((num, i) => {
        // (from far enough back that they're in front of you; and walking with us, you turn to look)
        const to = FIRST + i * APART + (i > 8 ? (i - 8) * 0.5 : 0) - s;
        if (to < 8.2 && to > -3 && !num.counting && act === 'ground') {
          count(num, now, 0.95);
          walker.glance(num.centre, 4.6);
        }
        num.update(dt, clock);
      });
      for (let i = counts.length - 1; i >= 0; i--) {
        const c = counts[i] as (typeof counts)[number];
        if (now >= c.at) {
          c.n.beat(clock, c.index);
          counts.splice(i, 1);
        }
      }

      // The heart beats: twice, and a rest, in time; and what's either side of it, with it.
      const b = ((now % 2) + 2) % 2;
      const thump = Math.exp(-b * 7) + 0.7 * (b > 0.42 ? Math.exp(-(b - 0.42) * 7) : 0);
      const read = now - signed;
      sign.update(read, read > 6 ? thump : 0, (cell, level, flash) => lights.set(cell, level, flash), (i, level) => ctx.glow.setLevel(signGlow + i, level));
      for (let i = 0; i < 3; i++) {
        if (read < i * 2 || written !== i) continue;
        written++;
        const beat = audio.beat();
        if (beat) for (const k of [0, 1, 2]) audio.note('patch', [0, 2, 4, 2, 5, 7, 4, 7, 9][i * 3 + k] as number, beat.began + signed + i * 2 + k * 0.25, { at: sign.letters[i], volume: 0.95 });
      }
      lights.set(CLOUD_CELL, 0.75 + 0.25 * Math.sin(clock * 0.8), 0);
      lights.set(TREE_CELL, 0.12 + 0.95 * high, 0);
      way.update(dt, (cell, level, flash) => lights.set(cell, level, flash));
      flock.mesh.rotation.y = -clock * 0.12;
      // Up there the air is clear, and the night has more stars in it.
      shared.uFogDensity.value = 0.0055 - 0.0035 * high;
      ctx.sky.state.stars = 0.5 + 0.45 * high;
      air.intensity = 0.55 - 0.33 * high;
      moonlight.intensity = 0.6 - 0.38 * high;
      audio.ambienceLevel(1 - 0.85 * high, 1);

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
      if (act === 'waiting' && offer && ray.distanceToPoint(spot.set(HUB.x, 2.6, HUB.z)) < 3) return board;
      for (const n of numbers)
        if (n.centre.distanceTo(ray.origin) < 12 && ray.distanceToPoint(n.centre) < 0.9) return () => count(n, time(), 0.85);
      return null;
    },

    cue(moment) {
      withdraw();
      signed = 1e9;
      written = 0;
      counts.length = 0;
      countedOut = moment === 'sign' ? 0 : 1e9;
      back2 = moment === 'sign' ? 0 : -1;
      const to = { wheel: 6, seat: BOARD - 6, ride: BOARD, clouds: CLOUDS - 14, numbers: FIRST - 4, seven: FIRST + 5.4 * APART, sign: path.length - 31, end: path.length - 12 }[moment];
      if (to !== undefined) {
        walker.carried = null;
        walker.setPath(path, to);
        go(to < BOARD - 14 ? 'toward' : to < BOARD + 6 ? 'waiting' : 'ground');
        star.place(at(Math.min(path.length - 2, to + 5), 0, 1.5));
      }
      if (moment === 'ride') board();
      if (moment === 'top' || moment === 'tree') {
        wasWalking = false;
        car = 0;
        wheel.speed = 0;
        base = -Math.PI / 2;
        wheel.angle = base + Math.PI;
        wheel.update(0, clock, 0, true);
        walker.carried = eye;
        eye.copy(aboard(1));
        go('top');
        climb = UP + (moment === 'tree' ? HUSH + RUN + 1 : 0);
        star.place(eye.clone().add(new Vector3(0, -0.3, -1)));
      }
      if (moment === 'down') {
        offer = null;
        leave();
      }
    },

    // (not before it's finished reading to you)
    finished: () => act === 'ground' && walker.s > path.length - 5 && time() > signed + 14,

    dispose() {
      withdraw();
      walker.carried = null;
      song?.stop(3, 0);
      audio.ambienceLevel(1, 1);
      lights.dispose();
      flock.dispose();
      wheel.dispose();
      clouds.dispose();
      grove.dispose();
      river.dispose();
      for (const n of numbers) n.dispose();
    },
  };
  void reducedMotion;
  return chapter;
}
