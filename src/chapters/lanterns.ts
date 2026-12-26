import { Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, type Ray, Scene, Vector2, Vector3, Vector4 } from 'three';
import type { Overlay } from '../engine/audio.ts';
import { growTree, treeGeometry } from '../engine/branches.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import { type Bounds, ground, GroundMask } from '../engine/ground.ts';
import { type Lamp, Lamps } from '../engine/lamps.ts';
import { defaultGrade } from '../engine/post.ts';
import { Path } from '../engine/rig.ts';
import { glowlit, shared } from '../engine/shared.ts';
import { lerpSky, skyState, treeLine } from '../engine/sky.ts';
import { Star } from '../engine/star.ts';
import { CarPark } from '../scenes/carPark.ts';
import { FAR_WAVE, skyline, TrailLights } from '../scenes/distance.ts';
import { HOME_FOLDS, homeFigures } from '../scenes/figures.ts';
import { Grove } from '../scenes/grove.ts';
import { Lanterns, Rising } from '../scenes/lanterns.ts';
import { LightTree, onTree, TOP } from '../scenes/lightTree.ts';
import { LONG as STORY, shelf, STORIES, type Story } from '../scenes/cartoon.ts';
import { Snowman } from '../scenes/snowman.ts';
import { Pages, StarBook } from '../scenes/starBook.ts';
import { ONCE_THROUGH, Spin } from '../scenes/spin.ts';
import { TINT } from '../scenes/wrapped.ts';
import type { Chapter, ChapterContext, TapAction } from './types.ts';

/**
 * VIII. The Lantern Field — the lights end, and there's only the field again, and two rows of paper
 * lanterns going home across it. The Star gets as far as the next lantern, and then it walks beside you.
 * Under the tree you take its hands once more, slowly, and the small light wakes. The Star gives the tree a
 * little star of its own, so that it can come home with you: it runs ahead to find the car, the small light
 * after it, draws the two of them in the sky, and gets in.
 *
 * The same world as chapter I, met from its other side: east is +x, south is +z, the tree at the middle.
 */

const SPOT = new Vector3(5.2, 0, -5.4);
const WEST = Math.PI / 2;
const MOON = new Vector3(0.227, 0.925, 0.306).normalize();
/** The last song (s, in bars of two): the present, its climb, and the top of the tree coming on. */
const CLIMB = 8;
const CROWN = 24;
/** What matters most tonight. */
const OURS = 'That one belongs to the tree. This one’s coming home with you.';
const LET_GO = 40;

type Act = 'snow' | 'ahead' | 'beside' | 'asking' | 'spinning' | 'awake' | 'gift' | 'home' | 'end' | 'stay';

export async function build(ctx: ChapterContext): Promise<Chapter> {
  const { tier, star, small, walker, camera, audio, ui, reducedMotion } = ctx;
  const scene = new Scene();
  const bounds: Bounds = [-104, -112, 252, 170];
  const path = new Path(
    [
      [66, -88],
      [58, -80.5],
      [50.5, -71],
      [43, -60],
      [36, -48.5],
      [29, -37.5],
      [22, -27.5],
      [15.5, -18],
      [10, -10.5],
      [5.2, -5.8],
      [-1, -5.4],
      [-9, -6.6],
      [-19, -6.6],
      [-30, -7.2],
      [-42, -9],
      [-53, -11],
      // (through the empty space beside your car, and round to where you'd get in)
      [-62, -11.7],
      [-72, -12.3],
      [-81, -13.1],
      [-91.5, -14.2],
    ],
    () => 8,
  );
  const v = new Vector2();
  const tangent = new Vector2();
  const at = (s: number, off: number, y: number, out = new Vector3()) => {
    path.at(s, v, tangent);
    return out.set(v.x - tangent.y * off, y, v.y + tangent.x * off);
  };
  const spotS = path.nearest(new Vector2(SPOT.x, SPOT.z)).s;
  const giftS = path.nearest(new Vector2(-34, -7.8)).s;
  /** The last lantern; and where the car can be seen from. */
  const lastS = path.nearest(new Vector2(-60, -11.5)).s;
  const carS = path.nearest(new Vector2(-63, -11.8)).s;
  const mask = new GroundMask(bounds, 5);
  const line: [number, number][] = path.points.filter((_, i) => i % 6 === 0).map((p) => [p.x, p.y]);
  mask.stroke(line, 6.5, 'r', 0.62);
  mask.stroke(line, 2.6, 'r', 0.8);
  mask.blob(0, 0, 24, 'r', 0.55);
  // (where the cars stand, the grass is long gone)
  for (let i = 0; i < 14; i++) mask.blob(-70 - (i % 2) * 5 - (i > 6 ? 11 : 0), -30 + (i % 7) * 5.4, 7, 'r', 0.7);
  for (let i = 0; i < 90; i++) mask.blob(-66 + ((i * 47) % 200), -106 + ((i * 31) % 150), 2 + 3 * Math.abs(Math.sin(i * 2.4)), 'r', 0.35);
  mask.stroke(line, 26, 'g', 0.3);
  mask.soften(4);
  scene.add(ground({ mask, a: ctx.surface('dryGrass'), aScale: 1.7, b: ctx.surface('lawn'), bScale: 2.3, tone: 0.85, aMix: 0.6, extent: 460 }));

  const tree = new LightTree(tier === 'low' ? 10 : tier === 'mid' ? 18 : 28, homeFigures);
  scene.add(tree.group);
  const bark = glowlit(new MeshStandardMaterial({ color: 0x4b4350, roughness: 0.95 }), { key: 'bark', glow: 0.9 });
  const wood: Mesh[] = [];
  for (const [seed, x, z, height] of [[7, 44, 17, 12.5], [3, -33, -27, 9], [11, -27, 24, 10], [5, 25, -56, 11], [2, 73, -62, 12], [21, 80, -80, 13], [22, 47, -88, 11]] as const) {
    const m = new Mesh(treeGeometry(growTree({ seed, height, depth: tier === 'low' ? 5 : 6 })), bark);
    m.position.set(x, 0, z);
    m.rotation.y = seed;
    wood.push(m);
    scene.add(m);
  }
  const beyond = new TrailLights(tier);
  scene.add(beyond.group);
  scene.add(skyline(620));
  scene.add(treeLine({ radius: 262, height: 8.5, color: new Color(0.004, 0.005, 0.011), under: new Color(0.016, 0.01, 0.022), seed: 5 }));
  scene.add(new HemisphereLight(0x3c3f86, 0x0a0806, 0.62));
  const moonlight = new DirectionalLight(0x9a8cff, 0.62);
  moonlight.position.copy(MOON).multiplyScalar(100);
  scene.add(moonlight, moonlight.target);

  // Two rows of lanterns, wide enough apart for a whole family.
  const places: Vector3[] = [];
  const along: number[] = [];
  for (let s = 21, i = 0; s < lastS; s += 7.2, i++)
    for (const e of [-1, 1]) {
      const p = at(s + e * 0.6, e * (4.7 + 0.25 * Math.sin(i * 2.3 + e)), 0);
      if (Math.hypot(p.x, p.z) < 3.4) continue;
      places.push(p);
      along.push(s);
    }
  const lanterns = new Lanterns(places);
  scene.add(lanterns.group);
  const yours = Math.min(6, ctx.letters.list.length);
  const rising = new Rising(places.filter((_, i) => (along[i] as number) > 40), places.filter((_, i) => (along[i] as number) > 84 && (along[i] as number) < 104), tier === 'low' ? 60 : 130, yours);
  scene.add(rising.mesh);

  const manAt = at(13, -6.9, 0);
  const from = at(9, 0, 0);
  const man = new Snowman(manAt, Math.atan2(from.x - manAt.x, from.z - manAt.z));
  scene.add(man.kit.group);

  const lamps: Lamp[] = [];
  const glow: GlowLight[] = [
    ...tree.glow,
    { x: 0, z: 0, radius: 40, y: 9, color: new Color(0.4, 0.12, 1), intensity: 0.9 },
    ...man.glow,
  ];
  for (const [n, r, reach, strength] of [[9, 27, 25, 0.95], [13, 46, 28, 0.42]] as [number, number, number, number][])
    for (let i = 0; i < n; i++) {
      const a = ((i + r * 0.1) / n) * Math.PI * 2;
      glow.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, radius: reach, y: 9, color: new Color(0.36, 0.13, 1), intensity: strength });
    }
  // Behind you: the last of the lit trees.
  const solids: { x: number; z: number; r: number }[] = [{ x: 0, z: 0, r: 1.7 }, { x: manAt.x, z: manAt.z, r: 3.2 }, ...wood.map((m) => ({ x: m.position.x, z: m.position.z, r: 0.8 }))];
  const grove = new Grove(scene, lamps, glow, solids, tier);
  const all = [TINT.blue, TINT.violet, TINT.teal, TINT.rose, TINT.gold, TINT.red, TINT.green];
  for (let i = 0; i < 12; i++) grove.plant({ x: 62 + ((i * 29) % 66), z: -112 - ((i * 17) % 38), height: 9 + ((i * 5) % 5), seed: 800 + i, color: all[(i * 3) % 7], far: true, brightness: 7, size: 0.08, shine: 0.3 });
  grove.done();
  // The car park: a few lamps on posts, and everybody's cars; and yours, which blinks when somebody finds the keys.
  const cars = new CarPark(new Vector3(-74, 0, -15.5), Math.PI / 2 - 0.12);
  scene.add(cars.kit.group);
  const { van } = cars;
  lamps.push(...cars.lamps);
  glow.push(...cars.glow);
  solids.push(...cars.solids);
  van.lights.forEach((at, i) => {
    lamps.push({ at, color: new Color(1, 0.45, 0.08), size: 0.24, brightness: 9, cell: 1 });
    lamps.push({ at: at.clone().setY(at.y + 0.13), color: i < 2 ? new Color(1, 0.05, 0.03) : new Color(1, 0.86, 0.66), size: 0.16, brightness: 7, cell: 1 });
  });
  // The tree's own star: a little new one, for the top. (No lamp of its own: it lights the strings instead.)
  const newest = new Star();
  newest.group.remove(newest.light);
  newest.group.visible = newest.trail.visible = false;
  newest.led = true;
  scene.add(newest.group, newest.trail);
  // What it draws you at the very end, in the sky between your car and the tree: a big one, and a small one, hand in hand.
  const DRAW = 56;
  const drawn: Vector3[] = [];
  {
    const seen = at(path.length - 3, 0, 1.5);
    const look = new Vector3(Math.cos(-0.175), 0, Math.sin(-0.175));
    const c = seen.clone().addScaledVector(look, 45).setY(18.6);
    const BIG = 0.68;
    const right = new Vector3(-look.z, 0, look.x);
    const put = (x: number, y: number) => c.clone().addScaledVector(right, x * BIG).add(new Vector3(0, y * BIG, 0));
    const points: [number, number][] = [];
    const five = (x: number, y: number, r: number, start: number) => {
      for (let k = 0; k <= 10; k++) {
        const a = Math.PI / 2 + ((k + start) / 10) * Math.PI * 2;
        const q = r * ((k + start) % 2 ? 0.44 : 1);
        points.push([x + Math.cos(a) * q, y + Math.sin(a) * q]);
      }
    };
    // Round the big one from its right hand and back to it; along to the small one's left; and round.
    five(-5.5, 1.4, 6.6, 8);
    points.push([1.7, 1.9], [2.7, 0.5]);
    five(6.5, -0.9, 3.2, 2);
    const long = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]));
    const total = long.reduce((a, b) => a + b, 0);
    const n = 230;
    for (let i = 0; i < n; i++) {
      let d = (i / (n - 1)) * total;
      let k = 0;
      while (k < long.length - 1 && d > (long[k] as number)) d -= long[k++] as number;
      const f = d / (long[k] as number);
      const a = points[k]!;
      const b = points[k + 1]!;
      const p = put(a[0] + (b[0] - a[0]) * f + 0.12 * Math.sin(i * 0.7), a[1] + (b[1] - a[1]) * f + 0.12 * Math.cos(i * 0.9));
      drawn.push(p);
      lamps.push({ at: p, color: new Color(1, 0.72, 0.34), size: 0.145, brightness: 9, cell: 2 + Math.floor((i / n) * DRAW) });
    }
  }
  const lights = new Lamps(lamps, { cells: 2 + DRAW });
  for (let i = 0; i < DRAW + 1; i++) lights.set(1 + i, 0);
  scene.add(lights.mesh);
  const firstGlow = glow.length;
  glow.push(...lanterns.glow);

  const spin = new Spin(tree, star, walker, camera, reducedMotion, tier !== 'low', MOON, HOME_FOLDS, 0.42);
  scene.add(spin.group);

  const night = skyState({
    zenith: new Color(0.0013, 0.0018, 0.0075),
    horizon: new Color(0.0078, 0.0082, 0.02),
    stars: 0.7,
    lightPollution: new Color(0.021, 0.0125, 0.016),
    milkyWay: 0,
    moon: 0.8,
    moonDir: MOON,
    sunDir: new Vector3(-0.914, -0.276, 0.298).normalize(),
  });
  const grade = { ...defaultGrade(), exposure: 1.08, bloom: 0.105, power: 1.13, saturation: 1.3, tint: new Color(1.01, 0.99, 1.02), lift: new Color(0.0042, 0.004, 0.0115) };

  // --- What happens ---
  let act: Act = 'snow';
  let t = 0;
  let clock = 0;
  let own = 0;
  let crown = 0;
  let next = 0;
  let auto = 0;
  let q = -1;
  let wasWalking = false;
  let wave = -1;
  let letters = 0;
  let waking = false;
  let golden = 0;
  let pastAt = 0;
  let line2 = 0;
  let aboard = 0;
  let doors = 0;
  let song: Overlay | null = null;
  let last: Overlay | null = null;
  let offer: (() => void) | null = null;
  let ended = false;
  const lit = new Uint8Array(places.length);
  const spot = new Vector3();
  const from2 = new Vector3();
  const gave = new Vector3();
  const pages = new Pages(512, reducedMotion);
  const book = new StarBook(STORIES[shelf.home] as Story, pages);
  book.group.rotation.y = cars.kit.group.rotation.y;
  scene.add(book.group);
  let told = 0;
  /** When the drawing in the sky is done (s into the last scene). */
  const DONE_IN = reducedMotion ? 9 : 15;
  const said = new Set<string>();
  /** When it last held out its hands to you (s into the scene): walking by itself, the walk gives you a moment to see it. */
  let asked = 0;
  const seen = new Set<string>();
  const go = (a: Act) => {
    act = a;
    t = 0;
  };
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
  const fx = (yaw: number) => -Math.sin(yaw);
  const fz = (yaw: number) => -Math.cos(yaw);
  const time = () => {
    const b = audio.beat();
    return b ? b.now - b.began : own;
  };
  /** Turns your head for you, unless you're using it. */
  const show = (to: Vector3, dt: number, rate = 0.7, high = 0.95) => {
    if (walker.lookedRecently(4)) return;
    const c = camera.position;
    const yaw = Math.atan2(-(to.x - c.x), -(to.z - c.z));
    const pitch = Math.atan2(to.y - c.y, Math.hypot(to.x - c.x, to.z - c.z));
    const k = 1 - Math.exp(-dt * rate);
    walker.yaw += Math.atan2(Math.sin(yaw - walker.yaw), Math.cos(yaw - walker.yaw)) * k;
    walker.pitch += (Math.max(-0.35, Math.min(high, pitch)) - walker.pitch) * k;
  };
  /**
   * Leans in, to see something small a little way off; or back out again. The stage sets the lens wide again
   * whenever the screen turns or the resolution steps (often, on a phone), so how far in we are is kept here
   * and put back over whatever it set.
   */
  let wide = camera.fov;
  let lens = wide;
  let near = 0;
  const lean = (closer: boolean, dt: number) => {
    if (camera.fov !== lens) wide = camera.fov;
    near += ((closer ? 1 : 0) - near) * (1 - Math.exp(-dt * 0.9));
    if (near < 0.0005) near = 0;
    lens = wide * (1 - 0.68 * near);
    if (camera.fov === lens) return;
    camera.fov = lens;
    camera.updateProjectionMatrix();
  };
  /** Whether it has leaned in to the car (once, and not while you're looking at something else). */
  let leaned = false;
  /** Up the outside of the tree, the way it came down: 0 the grass, 1 the top. */
  const climb = (k: number, out: Vector3) => {
    const u = 0.9 * (1 - k) ** 1.15;
    onTree(u, Math.PI + 0.25 - k * (reducedMotion ? 0.6 : 3) * Math.PI * 2, out);
    out.x *= 1.02;
    out.z *= 1.02;
    if (k > 0.97) out.lerp(spot.set(0, TOP + 0.4, 0), (k - 0.97) / 0.03);
    return out;
  };

  /** Beside you and a little ahead, wherever you're looking: `side` 1 is the edge, 0 the middle. */
  const inView = (side: number, up: number, out: Vector3) => {
    const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
    const off = Math.min(0.95, 2.4 * Math.tan(half * 0.55)) * side;
    const ahead = camera.getWorldDirection(out).multiplyScalar(2.4);
    ahead.x += -fz(walker.yaw) * off;
    ahead.z += fx(walker.yaw) * off;
    ahead.add(camera.position);
    ahead.y = Math.max(0.5, ahead.y + up);
    return ahead;
  };

  const letGo = () => {
    if (spin.phase !== 'turning') return;
    offer?.();
    offer = null;
    spin.release(WEST);
    song?.stop(3.6, 1);
    song = null;
  };
  const take = (seconds: number) => {
    if (act !== 'asking') return;
    offer?.();
    offer = null;
    auto = seconds;
    ui.hideHint();
    ui.hush();
    go('spinning');
    spin.begin();
    // (on the next beat of what's playing)
    const wait = audio.toBeat();
    void audio.sfx('hands', { send: 'music', volume: 0.8 });
    void audio
      .overlay('lullaby', () => (spin.phase === 'turning' ? spin.held - wait : null))
      .then((o) => {
        if (spin.phase === 'turning') song = o;
        else o?.stop(0.5, 1);
      });
  };
  const wake = () => {
    if (waking) return;
    waking = true;
    void audio.sfx('wake', { send: 'music', volume: 0.9 });
  };
  spin.clock = () => song?.time ?? null;
  spin.onEvent = (e, n) => {
    if (e === 'gather') {
      if (auto > 0) offer = ui.offer('Let go', letGo, true);
    } else if (e === 'figure' && n === HOME_FOLDS.length - 1) {
      // In the middle of the heart, somebody opens their eyes.
      wake();
      ui.say('And in the middle of it, somebody wakes up.', 6);
    } else if (e === 'land') {
      star.led = false;
      wake();
      small.to = null;
      go('awake');
    }
  };

  const chapter: Chapter = {
    scene,
    path,
    solids,
    music: 'lanterns',
    ambience: 'field',
    steps: 'step-grass',

    enter() {
      audio.preload('', ['lantern', 'rise', 'wake', 'snow', 'hands', 'call', 'step-up']);
      audio.preloadCues(['lullaby', 'home']);
      Object.assign(ctx.post.grade, grade);
      lerpSky(ctx.sky.state, night, night, 1);
      shared.uFogColor.value.setRGB(0.0068, 0.0072, 0.0165);
      shared.uFogDensity.value = 0.0044;
      shared.uFogHeight.value = 7;
      shared.uFogGlow.value = 0.35;
      shared.uGlowGain.value = 1;
      ctx.glow.setBounds(...bounds);
      ctx.glow.setLights(glow);
      ctx.lights.sources = [];
      FAR_WAVE.value.set(0, 0, 0, 0);
      star.presence = 1;
      star.blush = 0;
      star.led = false;
      star.lean = 0;
      star.agility = 2.6;
      star.place(at(8, 0.5, 1.5));
      crown = 0;
      go('snow');
    },

    update(dt) {
      clock += dt;
      own += dt;
      t += dt;
      const s = walker.s;
      const now = time();
      const c = camera.position;
      const fx = -Math.sin(walker.yaw);
      const fz = -Math.cos(walker.yaw);

      if (act === 'snow') {
        // Round the snowman's hat.
        const a = clock * 1.9;
        star.agility = 3;
        star.excitement = 0.4;
        if (t < 1.8) at(9, 0, 1.5, star.target);
        else star.target.set(man.hat.x + Math.cos(a) * 1.15, man.hat.y - 0.2 + 0.25 * Math.sin(clock * 2.7), man.hat.z + Math.sin(a) * 1.15);
        if (s > 2) notice('man', man.hat.clone().setY(3.4), 6);
        if (s > 3) once('man', 'At the very end, somebody made of air leans over the fence.', 5.5);
        if (s > 9.5 && !seen.has('nod')) {
          seen.add('nod');
          man.nod = 1;
          man.wave = 1.4;
          void audio.sfxIndex('snow', 0, { at: manAt.clone().setY(3), volume: 0.9 });
          setTimeout(() => void audio.sfxIndex('snow', 1, { at: manAt.clone().setY(3), volume: 0.8 }), 2000);
          once('nod', 'Goodnight. Goodnight. Mind how you go.', 5);
        }
        if (s > 17) go('ahead');
      } else if (act === 'ahead') {
        // As far as the next lantern; and it's getting tired.
        const lead = Math.max(3.5, 10 - (s - 17) * 0.12);
        while (next < places.length - 1 && (along[next] as number) < s + lead) next += 1;
        const l = places[next] as Vector3;
        const left = spot.subVectors(star.position, l).setY(0).length();
        star.agility = Math.max(1.5, 2.8 - (s - 17) * 0.02);
        star.excitement = Math.max(0.05, 0.4 - (s - 17) * 0.008);
        star.target.set(l.x, left > 0.7 ? 1.05 : 0.62 + 0.07 * Math.abs(Math.sin(clock * 2.6)), l.z);
        if (s > 21) once('field', 'After that there’s only the field, and the way home.', 6);
        if (s > 34) once('next', 'It runs ahead. But only as far as the next lantern.', 5.5);
        if (s > 50) once('then', 'And then the next.', 4);
        if (s > 58) go('beside');
      } else if (act === 'beside') {
        star.agility = t < 3 ? 1.7 : 3.2;
        star.excitement = 0.06;
        star.lean *= Math.exp(-dt * 2);
        const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
        const off = Math.min(0.95, 2.3 * Math.tan(half * 0.55));
        star.target.set(c.x + fx * 2.3 + fz * off, c.y - 0.5 + 0.05 * Math.sin(clock * 2.1), c.z + fz * 2.3 - fx * off);
        once('beside', 'Then it does the one thing it hasn’t done all night.', 5);
        if (t > 6) once('walks', 'It walks beside you.', 5);
        if (t > 15) once('letters', 'The letters people wrote tonight are on their way up.', 6);
        if (t > 22 && yours) once('yours', yours > 1 ? 'Some of them are yours.' : 'One of them is yours.', 5);
        if (s > spotS - 7) go('asking');
      } else if (act === 'asking') {
        const near = Math.hypot(walker.position.x - SPOT.x, walker.position.z - SPOT.z);
        const close = near < 4.6;
        star.agility = 2.2;
        star.excitement = 0.25;
        if (close) star.target.set(c.x + fx * 2.1, 1.12, c.z + fz * 2.1);
        else star.target.set(SPOT.x - 0.8, 1.1, SPOT.z + 0.6);
        star.target.y += 0.06 * Math.sin(clock * 2.2);
        if (close && t > 0.8) {
          if (!offer && spin.phase === 'off') {
            offer = ui.offer('Take its hands', () => take(ONCE_THROUGH));
            once('more', 'One more time. Slowly.', 6);
            asked = t;
          }
          if (walker.holding(0.22)) take(0);
          else if (walker.auto && t > Math.max(3, asked + 2.4)) take(ONCE_THROUGH);
        } else if (offer && !close) {
          offer();
          offer = null;
        }
        if (s > spotS + 9) {
          offer?.();
          offer = null;
          wake();
          go('awake');
        }
      } else if (act === 'spinning') {
        star.led = true;
        spin.hold(star.target, spin.phase === 'landing' ? 1 : t / 1.6);
        star.excitement = 0.3 + 0.4 * spin.loose;
        star.lean = Math.sin(clock * 0.8) * 0.15;
        if (waking && spin.phase === 'turning') {
          // Right in the middle of everything.
          small.to = from2.set(c.x, c.y + 3, c.z);
          spin.middle = Math.min(1, spin.middle + dt * 0.4);
        }
        if (spin.phase === 'turning') {
          if (auto > 0) {
            auto -= dt;
            if (auto <= 0 || (spin.held > 2 && walker.holding(0) && !offer)) letGo();
          } else if (!walker.holding(0) && spin.held > 1.2) letGo();
        }
      } else if (act === 'awake') {
        // Round and round each other, all the way to the edge of the tree.
        star.agility = 4;
        star.excitement = 0.45;
        star.lean *= Math.exp(-dt * 3);
        const a = clock * 2.3;
        const ahead2 = 2.6;
        const near = 0.75;
        spot.set(c.x + fx * ahead2, c.y - 0.2, c.z + fz * ahead2);
        star.target.set(spot.x + Math.cos(a) * near * -fz, spot.y + 0.2 * Math.sin(a * 2), spot.z + Math.cos(a) * near * fx);
        small.to = from2.set(spot.x - Math.cos(a) * near * 0.8 * -fz, spot.y - 0.12 - 0.2 * Math.sin(a * 2), spot.z - Math.cos(a) * near * 0.8 * fx);
        if (t > 1.5) once('up', 'Somebody’s up.', 4);
        if (t > 8) once('shows', 'The Star tells it everything. All of it. All at once.', 6);
        if (s > giftS) {
          wasWalking = walker.auto;
          walker.auto = false;
          const wait = audio.beat() ? Math.ceil((now + 0.2) / 2) * 2 - now : 0;
          const began = performance.now();
          q = -wait;
          void audio.overlay('home', () => (performance.now() - began) / 1000 - wait, 0.05).then((o) => {
            last = o;
          });
          go('gift');
        }
      } else if (act === 'gift') {
        q = last ? last.time : q + dt;
        // The two of them stay with you, side by side, and watch.
        const hop = q < 4 ? 0 : 0.09 * Math.abs(Math.sin(clock * (q > CLIMB ? 4.2 : 2.6)));
        star.agility = 3.4;
        star.excitement = q < 4 ? 0.12 : 0.45;
        star.target.copy(inView(1, -0.34 + hop, spot));
        small.to = inView(0.36, -0.44, from2);
        if (q > 0.6) once('dark', 'The tree still has nothing on top.', 4);
        if (q < CLIMB) {
          show(spot.set(-4, 13, -2), dt, 0.6);
          // It thinks about that; and then it gives away a little of its own light.
          if (q > 4 && newest.presence === 0) {
            star.burst(46, 1.2);
            small.startle(1);
            newest.group.visible = newest.trail.visible = true;
            newest.place(star.position);
            newest.presence = 0.01;
            void audio.sfxIndex('rise', 2, { at: star.position, volume: 0.8 });
          }
          if (newest.presence > 0) {
            newest.presence = Math.min(0.72, newest.presence + dt * 0.9);
            newest.target.lerp(inView(0.45, 0.16 + 0.05 * Math.sin(clock * 5), spot), 1 - Math.exp(-dt * 2.4));
            gave.copy(newest.target);
          }
          if (q > 4.6) once('gives', 'So it gives the tree a star of its own.', 5.5);
        } else if (q < CROWN) {
          const k = Math.min(1, (q - CLIMB) / (CROWN - CLIMB));
          newest.group.visible = newest.trail.visible = true;
          newest.presence = Math.max(newest.presence, 0.72);
          climb(k * k * (3 - 2 * k) * 0.55 + k * 0.45, newest.target);
          const leave = Math.min(1, (q - CLIMB) / 2.2);
          if (leave < 1) {
            newest.target.lerpVectors(gave, newest.target, leave * leave * (3 - 2 * leave));
            newest.target.y += Math.sin(leave * Math.PI) * 2.2;
          }
          newest.lean = q * 1.3;
          newest.excitement = 0.3 + 0.5 * k;
          if (q > CLIMB + 3) once('climb', 'A little new one, going up string by string.', 6);
          show(newest.group.position, dt, 1.3);
        } else {
          if (crown === 0) {
            crown = 0.001;
            wave = 0;
            newest.burst(80, 3.2);
            star.burst(30, 1.4);
          }
          newest.target.set(0, TOP + 0.4, 0);
          newest.presence = Math.max(0, 0.72 - (q - CROWN) * 0.9);
          newest.lean = 0;
          if (q > CROWN + 2) once('answer', 'And every light you passed tonight answers.', 6);
          if (q > CROWN + 9) once('ours', OURS, 6.5);
          // (up at it first; then out along the ground, where the rest are answering)
          show(spot.set(0, q < CROWN + 1.8 ? 44 : 9, 0), dt, q < CROWN + 1.8 ? 0.5 : 1.1, 0.72);
          if (q > LET_GO) {
            walker.auto = wasWalking;
            go('home');
          }
        }
        // (free to go whenever you like)
        if (s > giftS + 9 && q > CROWN + 3) go('home');
      } else if (act === 'home') {
        newest.presence = 0;
        star.led = false;
        star.agility = 3;
        star.excitement = 0.5;
        if (s < carS) {
          // It runs ahead, and turns round, and runs ahead; and this time somebody runs after it.
          const chase = (behind: number, out: Vector3) => {
            const a = clock - behind;
            return at(Math.min(carS + 4, s + 5.4 - behind * 1.7 + 1.9 * Math.sin(a * 0.75)), 1.25 * Math.sin(a * 1.15), 0.85 + 0.22 * Math.abs(Math.sin(a * 3.4)), out);
          };
          chase(0, star.target);
          small.to = chase(0.95, from2);
        } else {
          star.target.copy(van.roof[0]);
          star.target.y += 0.16 * Math.abs(Math.sin(clock * 3.6));
          small.to = from2.copy(van.roof[1]);
        }
        // (if you walked on before it could be said: this most of all)
        once('ours', OURS, 6.5);
        once('ahead', 'It runs ahead, to find the car.', 5);
        if (t > 6.5 || s > carS - 2) once('after', 'And this time, somebody small runs after it.', 6);
        if (s > carS + 1) {
          // (and again, when you're nearly there: come on, come on)
          const again = s > carS + 13 ? 'call2' : 'call';
          if (!seen.has(again)) {
            seen.add(again);
            star.burst(14, 0.8);
            const beat = audio.beat();
            const on = Math.ceil((now + 0.6) / 2) * 2;
            if (beat) [0, 0.25, 0.5, 1].forEach((d, i) => audio.note('call', i, beat.began + on + d, { at: van.roof[0], volume: 0.9 }));
          }
          once('found', 'It finds the car before you do, and turns round to tell you where it is.', 7);
        }
        // As you pass it, you turn: the car, the two of them on it, and behind them the tree and its star.
        if (s > carS + 6) walker.glance(spot.set(cars.middle.x, 2.4 + 3.4 * Math.min(1, Math.max(0, (s - carS - 16) / 8)), cars.middle.z), 0.4, true);
        if (s > path.length - 3.2) {
          walker.auto = false;
          go('end');
        }
      } else {
        // Stand here a minute, while somebody looks for the keys. It has one more thing to show you.
        const D0 = 5;
        const LONG = DONE_IN - D0;
        const DONE = D0 + LONG;
        const k = Math.min(1, Math.max(0, (t - D0) / LONG));
        const middle = cars.middle;
        star.led = false;
        star.agility = 3;
        if (act === 'end') {
          // (the car; then what's being drawn; then all of it: the two of them, the drawing, and the tree with its star;
          // then who's reading to whom; and last a little lower, so there's dark ground under it for the last words)
          const inside = t > DONE + 18 && t < DONE + 27;
          // (in once and out once: touching the screen turns your head, but doesn't start it over)
          if (inside && t < DONE + 22 && !reducedMotion && !walker.lookedRecently(4)) leaned = true;
          lean(inside && leaned, dt);
          show(t < D0 - 1.2 ? spot.set(middle.x, 2.6, middle.z) : t < DONE + 0.6 ? spot.set(drawn[0]!.x, 15, drawn[0]!.z + 4) : inside ? spot.copy(van.lap) : spot.set(-44, t < DONE + 18 ? 9.5 : 0.6, -17), dt, t < DONE + 18 ? 0.9 : inside ? 1.1 : 0.7, 0.62);
          if (t > 0.8) once('wait', 'While somebody looks for the keys, it draws you something.', 6.5);
          for (let i = 0; i < line2; i++) lights.set(2 + i, 0.85 + 0.15 * Math.sin(clock * 2 + i), 0.6 * Math.exp(-Math.max(0, k * DRAW - i) * 0.4) * (k < 1 ? 1 : 0));
        }
        const get = act === 'stay' || t > DONE + 6.5;
        if (get) {
          // In. And still talking.
          star.excitement = 0.3;
          star.agility = 5;
          star.presence += (0.85 - star.presence) * (1 - Math.exp(-dt * 2));
          // (in by its own door: the big one behind the passenger's seat, the small one behind the driver's)
          const since = act === 'stay' ? 9 : t - DONE - 6.5;
          star.target.copy(since < 0.7 ? van.step[0] : van.seats[0]);
          star.target.z += 0.05 * Math.sin(clock * 1.7) + 0.03 * Math.sin(clock * 4.3);
          star.target.y += 0.045 * Math.abs(Math.sin(clock * 3.1));
          small.to = from2.copy(since < 1.1 ? van.step[1] : van.seats[1]);
          if (since > 1.4) aboard = Math.min(1, aboard + dt * 0.7);
        } else if (t > D0 - 0.9 && t < DONE + 1.6) {
          // Up over the field to draw; and straight back down again, to where somebody's waiting.
          const up = Math.min(1, (t - D0 + 0.9) / 0.9);
          const down = Math.min(1, Math.max(0, (t - DONE) / 1.6));
          star.led = true;
          star.excitement = 0.6;
          star.target.copy(drawn[Math.floor(k * (drawn.length - 1))] as Vector3);
          if (up < 1) star.target.lerpVectors(van.roof[0], star.target, up * up * (3 - 2 * up));
          if (down > 0) star.target.lerp(van.roof[0], down * down * (3 - 2 * down));
          small.to = from2.copy(van.roof[1]);
        } else {
          star.excitement = 0.4;
          star.target.copy(van.roof[0]);
          star.target.y += (t > DONE ? 0.24 : 0.12) * Math.abs(Math.sin(clock * 3.6));
          small.to = from2.copy(van.roof[1]);
          if (t > DONE && !seen.has('landed')) {
            seen.add('landed');
            star.burst(24, 1);
            small.startle(1);
          }
        }
        while (act === 'end' && line2 < Math.floor(k * DRAW)) lights.set(2 + line2++, 1, 0.6);
        // Somebody's found their keys: it blinks, and its doors slide open; and shut again, once everybody's in.
        const b = t - DONE - 3.4;
        doors = Math.max(0, Math.min(1, doors + (act === 'end' && b > 1.3 && b < 5.6 ? dt : -dt) / 1.3));
        van.open = doors;
        if (act === 'end') lights.set(1, Math.max(Math.exp(-(((b - 0.4) / 0.13) ** 2)), Math.exp(-(((b - 0.95) / 0.13) ** 2))), 0);
        if (act === 'end') {
          if (b > 0.3) once('keys', 'Found them.', 3);
          if (get && !seen.has('in')) {
            seen.add('in');
            void audio.sfx('step-up', { at: cars.middle, volume: 0.9, send: 'music' });
          }
          if (b > 3.9) once('in', 'And everybody gets in.', 4.5);
          if (b > 9.2) once('telling', 'It’s telling the small one all about it. From the beginning.', 6.5);
          if (b > 16.2) {
            const known = shelf.words;
            once('reading', known.length ? 'Then it opens its book, and reads to it.' : 'Then it opens its book. It can’t read yet. That has never stopped it.', known.length ? 4.6 : 6.5);
            // (whose names they are)
            if (known.length && b > 21) {
              const last = known.length - 1;
              const names = STORIES.map((x) => x.word).filter((w) => known.includes(w)).map((w, i) => `“${w}${i === last ? '.' : i < last - 1 ? ',' : ''}”${i === last ? '' : i === last - 1 ? ' and ' : ' '}`);
              once('words', `It knows ${['one', 'two', 'three'][last]} of the words. ${names.join('')}`, 5.4);
            }
          }
          if (!ended && b > 27) {
            ended = true;
            ui.ending({ onStay: () => go('stay'), onAgain: () => ctx.restart() });
          }
        }
      }
      // The book it brought from the train, held so that both of them can see.
      if (act === 'stay') lean(false, dt);
      if ((act === 'end' && t > DONE_IN + 18.6) || act === 'stay') told += dt;
      book.group.visible = told > 0;
      if (told > 0) {
        const up = Math.min(1, told / 1.1);
        book.open = Math.min(1, Math.max(0, (told - 0.8) / 1.1));
        // (over and over)
        const at = Math.max(0, told - 2.6) % (STORY + 3);
        if (at < book.time) book.first();
        book.time = at;
        book.reading = true;
        if (told < 0.8) book.ready(dt);
        book.group.scale.setScalar(0.1 + 0.34 * up * up * (3 - 2 * up));
        book.group.position.copy(star.group.position).lerp(van.lap, up * up * (3 - 2 * up));
        book.group.position.y += 0.006 * Math.sin(clock * 1.7);
        book.update(dt);
      }
      van.aboard = aboard * (0.92 + 0.08 * Math.sin(clock * 2.3));

      if (waking) small.awake = Math.min(1, small.awake + dt * 0.35);
      if (act !== 'spinning' && act !== 'awake' && act !== 'gift' && act !== 'home' && act !== 'end' && act !== 'stay') small.to = null;
      spin.update(dt);
      walker.autoTarget = act === 'asking' ? SPOT : null;

      // The lanterns: low, until it's been by or you have; and each says so.
      const starred = star.group.position;
      places.forEach((p, i) => {
        const near = Math.min(Math.hypot(p.x - c.x, p.z - c.z) / 8.5, star.presence > 0.5 && starred.y < 3 ? Math.hypot(p.x - starred.x, p.z - starred.z) / 1.6 : 9);
        if (near < 1 && !lit[i]) {
          lit[i] = 1;
          lanterns.flash[i] = 0.5;
          const beat = audio.beat();
          if (beat) audio.note('lantern', [0, 3, 1, 4, 2, 5, 3, 7, 4, 6, 5, 8][i % 12] as number, beat.began + Math.ceil((now + 0.05) * 2) / 2 + (i % 2) * 0.25, { at: p, volume: 0.62 });
        }
        const far = Math.hypot(p.x - c.x, p.z - c.z);
        lanterns.want[i] = lit[i] ? (far < 14 ? 1.12 : 0.9) : 0.5;
        if (wave > 0 && Math.abs(Math.hypot(p.x, p.z) - wave) < 3) lanterns.flash[i] = 1;
      });
      lanterns.update(dt, clock, (i, level) => ctx.glow.setLevel(firstGlow + i, level));
      man.update(dt, clock);

      // The letters.
      const up = s > 48 && act !== 'end' && act !== 'stay' ? 1 : act === 'end' || act === 'stay' ? 0.55 : 0;
      letters += (up * (1 - 0.9 * spin.loose) - letters) * (1 - Math.exp(-dt * 0.4));
      rising.update(clock, letters);

      // The tree: its top dark all this time; then not.
      const u = tree.bulbs.uniforms;
      const climbing = act === 'gift' && q > CLIMB && q < CROWN;
      const gold = newest.group.position;
      u.uStar!.value = [gold.x, gold.y, gold.z, climbing || golden > 0 ? 1 : 0];
      const past = u.uPast!.value as Vector4[];
      for (const g of past) g.w *= Math.exp(-dt * 0.1);
      golden = Math.max(0, golden - dt);
      if (climbing) {
        golden = 24;
        const before = past[pastAt] as Vector4;
        if (Math.hypot(before.x - gold.x, before.y - gold.y, before.z - gold.z) > 2.6) {
          pastAt = (pastAt + 1) % past.length;
          (past[pastAt] as Vector4).set(gold.x, gold.y, gold.z, 1);
        }
      }
      if (crown > 0) crown = Math.min(1, crown + dt * 1.1);
      const flare = wave >= 0 ? Math.exp(-wave / 45) : 0;
      tree.crown.uniforms.uLevel!.value = crown * (1 + 1.3 * flare) * (1 - spin.loose);
      // Down the strings and out across the dark: to the gate, the wheel, the river.
      if (wave >= 0 && wave < 420) wave += dt * (wave < 47 ? 16 : 34);
      u.uRing!.value.set(TOP - Math.max(0, wave), wave >= 0 && wave < 50 ? 1.1 : 0);
      if (wave >= 0) FAR_WAVE.value.set(Math.max(0, wave - 30), wave < 420 ? 5 : 0, 0.28, 0);

      ctx.sky.state.moon = 0.8 * (1 - spin.moonAsLight);
      ctx.post.grade.bloom = grade.bloom + 0.03 * spin.loose + 0.03 * flare;
      const px = ctx.renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
      beyond.update(clock, px);
      if (newest.group.visible) {
        newest.update(dt, px);
        if (act !== 'gift' || q > CROWN + 4) newest.group.visible = newest.trail.visible = false;
      }
      ctx.glow.moving.length = 0;
      if (star.presence > 0.05) ctx.glow.moving.push(star.glow);
      if (newest.group.visible) ctx.glow.moving.push(newest.glow);
      if (aboard > 0) ctx.glow.moving.push({ x: cars.middle.x - 2, z: cars.middle.z, radius: 5.5, y: 1.2, color: new Color(1, 0.66, 0.34), intensity: 0.22 * aboard });
      if (crown > 0) ctx.glow.moving.push({ x: 0, z: 0, radius: 60, y: 20, color: new Color(1, 0.72, 0.4), intensity: 0.28 * crown + 0.9 * flare });
    },

    pick(ray: Ray): TapAction | null {
      if (spin.active) return null;
      const p = star.group.position;
      if (star.presence > 0.5 && ray.distanceToPoint(p) < 0.35 + p.distanceTo(ray.origin) * 0.03)
        return () => {
          if (act === 'asking') take(ONCE_THROUGH);
          else {
            star.kick(new Vector3((Math.random() - 0.5) * 1.4, 2.6, (Math.random() - 0.5) * 1.4));
            star.burst(18);
            void audio.sfx('star-hop', { at: p, volume: 0.6 });
          }
        };
      if (ray.distanceToPoint(small.position) < 0.2)
        return () => {
          small.startle(1);
          void audio.sfx('rise', { at: small.position, volume: 0.5, send: 'music' });
        };
      if (manAt.distanceTo(ray.origin) < 18 && ray.distanceToPoint(man.hat) < 2.4)
        return () => {
          man.wave = 1.4;
          man.nod = 0.6;
          void audio.sfx('snow', { at: manAt.clone().setY(3), volume: 0.8 });
        };
      for (let i = 0; i < places.length; i++) {
        const l = places[i] as Vector3;
        if (l.distanceTo(ray.origin) < 12 && ray.distanceToPoint(spot.copy(l).setY(0.25)) < 0.45)
          return () => {
            lanterns.flash[i] = 0.9;
            void audio.sfxIndex('rise', i % 6, { at: l, volume: 0.7 });
          };
      }
      return null;
    },

    cue(moment) {
      offer?.();
      offer = null;
      const to = { man: 4, field: 24, next: 40, beside: 60, letters: 82, ask: spotS, spin: spotS, awake: spotS + 6, gift: giftS - 1.5, crown: giftS, home: giftS + 4, car: carS - 4, end: path.length - 5, in: path.length - 4 }[moment];
      if (moment === 'land') return letGo();
      if (to === undefined) return;
      walker.setPath(path, to);
      star.led = false;
      star.presence = 1;
      star.place(at(Math.min(path.length - 1, to + 3), 0, 1.3));
      go(to < 18 ? 'snow' : to < 58 ? 'ahead' : to < spotS - 7 ? 'beside' : moment === 'ask' || moment === 'spin' ? 'asking' : moment === 'home' || moment === 'car' || moment === 'end' || moment === 'in' ? 'home' : 'awake');
      if (to > spotS) waking = true;
      if (moment === 'spin') {
        t = 1;
        take(1e6);
      }
      if (moment === 'crown') {
        go('gift');
        q = CROWN - 1.5;
      }
      if (moment === 'home' || moment === 'car' || moment === 'end' || moment === 'in') {
        crown = 1;
        wave = 420;
        small.awake = 1;
      }
      if (moment === 'in') {
        go('end');
        t = 13;
      }
    },

    finished: () => false,

    dispose() {
      if (camera.fov === lens) {
        camera.fov = wide;
        camera.updateProjectionMatrix();
      }
      book.dispose();
      pages.dispose();
      offer?.();
      ui.closeEnding();
      song?.stop(1, 0);
      last?.stop(3, 0);
      small.to = null;
      FAR_WAVE.value.set(0, 0, 0, 0);
      spin.dispose();
      tree.dispose();
      beyond.dispose();
      man.dispose();
      cars.dispose();
      newest.dispose();
      lanterns.dispose();
      rising.dispose();
      lights.dispose();
      grove.dispose();
      for (const m of wood) m.geometry.dispose();
      bark.dispose();
    },
  };
  return chapter;
}
