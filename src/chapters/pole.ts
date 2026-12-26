import { Color, DirectionalLight, HemisphereLight, type Ray, Scene, Vector2, Vector3 } from 'three';
import { seeded } from '../engine/branches.ts';
import type { Overlay } from '../engine/audio.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import { type Bounds, ground, GroundMask } from '../engine/ground.ts';
import { type Lamp, Lamps } from '../engine/lamps.ts';
import { LONGEST } from '../engine/letters.ts';
import { defaultGrade } from '../engine/post.ts';
import { Path } from '../engine/rig.ts';
import { shared } from '../engine/shared.ts';
import { lerpSky, skyState, treeLine } from '../engine/sky.ts';
import { Bats, type Perch } from '../scenes/bats.ts';
import { BAT_COLORS, BatTunnel } from '../scenes/batTunnel.ts';
import { BookTrain } from '../scenes/bookTrain.ts';
import { LONG, shelf, STORIES, type Story } from '../scenes/cartoon.ts';
import { Pages, StarBook } from '../scenes/starBook.ts';
import { skyline } from '../scenes/distance.ts';
import { Grove } from '../scenes/grove.ts';
import { LetterTent } from '../scenes/letters.ts';
import { River } from '../scenes/river.ts';
import { Road, ROAD_WASH } from '../scenes/road.ts';
import { Workshop } from '../scenes/workshop.ts';
import { fir, TINT } from '../scenes/wrapped.ts';
import type { Chapter, ChapterContext, TapAction } from './types.ts';

/**
 * V. The North Pole and the Bat Tunnel — a workshop under too much snow, a tent for writing letters, a
 * train full of books; and then the road bends into a tunnel with bats among its lamps, and one of them
 * blinks.
 *
 * East is +x and south is +z. The way runs east along the park and turns north beside the river; the city is
 * across the water, so the bats have somewhere to go.
 */

const MOON = new Vector3(-0.12, 0.93, 0.34).normalize();
const SHOP = 24;
const TENT = 41;
const TRAIN = 60;
const MOUTH = 82;
const END = 116;
/** Where the first bat hangs. */
const FIRST = 95;

/** A free book: choosing one, taking it, opening it, reading it (after a fashion), a word it knows, and away. */
type Tale = 'none' | 'choosing' | 'taking' | 'opening' | 'reading' | 'knowing' | 'closing' | 'kept';

type Act = 'village' | 'inside' | 'bumped' | 'gone' | 'after';

export async function build(ctx: ChapterContext): Promise<Chapter> {
  const { tier, star, walker, audio, ui, letters } = ctx;
  const scene = new Scene();
  const bounds: Bounds = [-36, -132, 176, 184];
  const path = new Path(
    [
      [0, 0],
      [14, 1.5],
      [29, 1.5],
      [43, -2],
      [56, -9.5],
      [66, -20.5],
      [72, -34],
      [74, -48],
      [71.5, -62],
      [65, -75],
      [56, -86],
      [46, -96],
    ],
    () => 5.8,
  );
  const v = new Vector2();
  const tangent = new Vector2();
  const at = (s: number, off: number, y: number, out = new Vector3()) => {
    path.at(s, v, tangent);
    return out.set(v.x - tangent.y * off, y, v.y + tangent.x * off);
  };
  /** Which way something beside the way must turn to face it. */
  const facing = (p: Vector3, s: number) => {
    const q = at(s, 0, 0);
    return Math.atan2(q.x - p.x, q.z - p.z);
  };
  const line: [number, number][] = path.points.filter((_, i) => i % 6 === 0).map((p) => [p.x, p.y]);
  const water: [number, number][] = [[196, 150], [172, 60], [150, 0], [134, -48], [116, -92], [78, -132], [20, -156], [-60, -166], [-160, -160]];
  const mask = new GroundMask(bounds, 7);
  // (its curbs are painted red through the bats' tunnel, and a little way either end)
  const red = [MOUTH - 7, END + 7].map((s) => at(s, 0, 0)).map((p) => [p.x, p.z] as [number, number]) as [[number, number], [number, number]];
  const road = new Road([[-24, -1], ...line, [36, -106], [24, -117]], { painted: red });
  road.pave(mask);
  mask.soften(1.6);
  scene.add(ground({ mask, a: ctx.surface('asphalt'), aScale: 3.4, b: ctx.surface('dryGrass'), bScale: 1.8, tone: 0.92, wash: ROAD_WASH, extent: 380 }));
  scene.add(road.curbs());
  // Where lamps show in the ground: the road, and the river.
  const wet = new GroundMask([-170, -210, 390, 390], 3);
  wet.stroke(water, 66, 'r', 1);
  const zenith = new Color(0.0013, 0.0018, 0.0078);
  const horizon = new Color(0.0085, 0.0075, 0.02);
  const river = new River(water, 74, 500, { zenith, horizon });
  scene.add(river.mesh);

  const lamps: Lamp[] = [];
  const glow: GlowLight[] = [];
  const solids: { x: number; z: number; r: number }[] = [];

  // Lamp groups: 0 always; 1–6 the train's; 7 every letter so far; then the tunnel's.
  const TRAIN_CELL = 1;
  const TUNNEL_CELL = 8;

  // The village.
  const shopAt = at(SHOP, -12.2, 0);
  const shop = new Workshop(shopAt, facing(shopAt, SHOP - 3), 0);
  const tentAt = at(TENT, 8.4, 0);
  const tent = new LetterTent(tentAt, facing(tentAt, TENT - 2.5), 0);
  // (on the inside of the bend, across it: you come round and there it is, side on, its lamp toward you)
  const train = new BookTrain(new Vector3(53.2, 0, -23), -0.42, TRAIN_CELL, 0);
  scene.add(shop.kit.group, shop.puffs.points, tent.kit.group, train.kit.group, train.puffs.points);
  solids.push({ x: shopAt.x, z: shopAt.z, r: 6 }, { x: tentAt.x, z: tentAt.z, r: 3.2 }, { x: tent.slot.x, z: tent.slot.z, r: 0.75 });
  for (let i = -4; i <= 3; i++) {
    const p = train.kit.at(i * 1.8, 0, 0.4);
    solids.push({ x: p.x, z: p.z, r: 1.9 });
  }
  for (const k of [shop.kit, tent.kit]) {
    lamps.push(...k.lamps);
    glow.push(...k.glow);
  }
  lamps.push(...train.kit.lamps);
  const trainGlow = glow.length;
  glow.push(...train.kit.glow);

  // Trees: a great gold oak behind the train, an ember one behind the workshop, a green one with blue tips by the tunnel.
  const grove = new Grove(scene, lamps, glow, solids, tier);
  const plant = (s: number, off: number, o: Omit<Parameters<Grove['plant']>[0], 'x' | 'z'>) => {
    const p = at(s, off, 0);
    grove.plant({ x: p.x, z: p.z, ...o });
  };
  const ember = new Color(1, 0.3, 0.07);
  plant(9, -9.5, { height: 11, seed: 401, color: TINT.violet, tips: TINT.rose, leaves: 600 });
  plant(33, -20, { height: 13, seed: 402, color: ember, tips: TINT.red, pitch: 0.24, leaves: 800 });
  grove.plant({ x: 53.5, z: -32.5, height: 16.5, seed: 403, color: TINT.warm, tips: TINT.gold, pitch: 0.2, shine: 1.15 });
  plant(52, 9.5, { height: 12, seed: 404, color: TINT.green, tips: TINT.blue, leaves: 700, drops: 3 });
  plant(17, 11, { height: 12, seed: 405, color: TINT.blue, leaves: 700 });
  plant(76, 10.5, { height: 12.5, seed: 406, color: TINT.teal, tips: TINT.green, shine: 0.7 });
  grove.plant({ x: 63.5, z: -45, height: 12, seed: 407, color: TINT.violet, tips: TINT.blue, shine: 0.7, leaves: 500 });
  plant(END + 11, -10, { height: 12, seed: 408, color: TINT.gold, tips: TINT.warm, shine: 0.8 });
  const tint = [TINT.blue, TINT.violet, TINT.gold, TINT.rose, TINT.teal, TINT.red, TINT.green, TINT.warm];
  for (let i = 0; i < 9; i++) plant(6 + i * 9, (i % 2 ? 1 : -1) * (34 + ((i * 17) % 12)), { height: 8 + ((i * 7) % 4), seed: 420 + i, color: tint[i % 8], far: true });
  // Along the far bank, small and doubled in the water.
  for (let i = 0; i < 12; i++) {
    const f = i / 11;
    grove.plant({ x: 196 - f * 60 - f * f * 80, z: 70 - f * 225, height: 9 + ((i * 5) % 4), seed: 440 + i, color: tint[(i * 3) % 8], far: true, brightness: 9, shine: 0.3 });
  }
  grove.done();
  for (const [s, off, h, c] of [[13, 5.4, 2.6, TINT.gold], [31, 5.2, 2.2, TINT.warm], [33, -5, 2.4, TINT.blue], [15.5, -5.2, 2.8, TINT.red], [48, 4.9, 2.1, TINT.rose], [79, 5.9, 2.8, TINT.blue], [79, -5.9, 2.8, TINT.gold], [77, 7.4, 2.3, TINT.blue], [77, -7.6, 2.3, TINT.gold]] as const) {
    const p = at(s, off, 0);
    lamps.push(...fir(p.x, p.z, h, c, Math.round(s)));
    glow.push({ x: p.x, z: p.z, radius: 4, y: 1, color: c, intensity: c === TINT.blue ? 0.9 : 0.6 });
    solids.push({ x: p.x, z: p.z, r: 0.9 });
  }

  // The tunnel, and who's in it.
  const tunnel = new BatTunnel(path, MOUTH, END, TUNNEL_CELL, tier);
  scene.add(tunnel.group);
  lamps.push(...tunnel.lamps);
  const tunnelGlow = glow.length;
  glow.push(...tunnel.glow);
  const rand = seeded(17);
  const perches: Perch[] = [tunnel.perch(FIRST, 0.52, TINT.red, 0.7)];
  for (let i = 0; i < 18; i++) {
    const s = MOUTH + 3 + ((i * 11.3) % (END - MOUTH - 6));
    const u = 0.14 + ((i * 0.618) % 1) * 0.72;
    if (Math.abs(s - FIRST) < 1.6 && Math.abs(u - 0.52) < 0.14) continue;
    perches.push(tunnel.perch(s, u, BAT_COLORS[(i * 5 + 1) % 4] as Color, 0.56 + rand() * 0.2));
  }
  const way = [MOUTH - 8, 90, 98, 106, END - 1, END + 6].map((s, i) => tunnel.at(s, i > 3 ? 0.6 : 0, i === 0 ? 3.2 : i === 5 ? 5.4 : 3.9));
  way.push(new Vector3(47, 11, -114), new Vector3(47, 19, -138), new Vector3(70, 28, -160), new Vector3(112, 34, -160), new Vector3(170, 38, -132), new Vector3(262, 41, -86), new Vector3(380, 43, -46), new Vector3(490, 44, -20));
  const bats = new Bats(perches, way, tier === 'low' ? 260 : tier === 'mid' ? 480 : 760, BAT_COLORS);
  scene.add(bats.mesh);

  // Letters already posted hang along the tent; there's a place for each.
  const HOOKS = 40;
  const lettersCell = 7;
  const hung = letters.list.length;
  for (let i = 0; i < Math.min(HOOKS, hung); i++) lamps.push({ at: tent.hook(i), color: new Color(1, 0.86, 0.6), size: 0.06, brightness: 7, cell: lettersCell, own: rand() });

  const lights = new Lamps(lamps, { cells: TUNNEL_CELL + tunnel.cells, road: { mask: wet.texture(), bounds: wet.bounds, every: tier === 'high' ? 6 : tier === 'mid' ? 9 : 15 } });
  scene.add(lights.mesh);

  scene.add(skyline(500));
  scene.add(treeLine({ radius: 236, height: 9, color: new Color(0.004, 0.005, 0.012), under: new Color(0.014, 0.009, 0.026), seed: 16 }));
  scene.add(new HemisphereLight(0x34367c, 0x0a0808, 0.55));
  const moonlight = new DirectionalLight(0x8f8cff, 0.6);
  moonlight.position.copy(MOON).multiplyScalar(100);
  scene.add(moonlight, moonlight.target);
  const night = skyState({ zenith, horizon, stars: 0.4, lightPollution: new Color(0.022, 0.0125, 0.02), milkyWay: 0, moon: 0.75, moonDir: MOON, sunDir: new Vector3(-0.88, -0.36, 0.3).normalize() });
  const grade = { ...defaultGrade(), exposure: 1.06, bloom: 0.115, power: 1.12, saturation: 1.22, tint: new Color(1, 0.99, 1.015), lift: new Color(0.0035, 0.0035, 0.011) };

  // --- What happens ---
  let act: Act = 'village';
  let t = 0;
  let clock = 0;
  let own = 0;
  let gone = -99;
  let awake = 0;
  let wings: Overlay | null = null;
  let offer: (() => void) | null = null;
  let posting = false;
  let posted = 0;
  let climbing: { from: Vector3; to: Vector3; t: number; light: ReturnType<typeof letterLight> } | null = null;
  const notes: ReturnType<typeof letterLight>[] = [];
  let look = 0;
  const said = new Set<string>();
  const here = new Vector3();
  const spot = new Vector3();
  const go = (a: Act) => {
    act = a;
    // (the tunnel has its own piece, the same tune upside down)
    if (a === 'inside') void audio.setScene('upside', 'field', 2);
    t = 0;
  };
  const seen = new Set<string>();
  /** Turns towards something the first time you come by it, when you're being walked. */
  const notice = (what: string, at: Vector3, seconds = 4.5) => {
    if (seen.has(what)) return;
    seen.add(what);
    walker.glance(at, seconds);
  };
  const once = (what: string, text: string, seconds = 5) => {
    if (said.has(what)) return;
    said.add(what);
    ui.say(text, seconds);
  };
  const withdraw = () => {
    offer?.();
    offer = null;
  };
  const time = () => {
    const b = audio.beat();
    return b ? b.now - b.began : own;
  };
  const write = () => {
    withdraw();
    posting = true;
    walker.auto = false;
    ui.setWalking(false);
    ui.letter({
      longest: LONGEST,
      still: ctx.reducedMotion,
      onPost: (text) => {
        letters.add(text);
        posting = false;
        posted++;
        tent.post(here.clone(), walker.yaw);
        void audio.sfx('letter', { volume: 0.7 });
      },
      onLeave: () => {
        posting = false;
        said.add('no letter');
      },
    });
  };
  const pull = () => {
    if (train.since >= 0) {
      train.ring();
      void audio.sfx('bell', { at: train.bell, volume: 0.7, send: 'music' });
      return;
    }
    withdraw();
    train.ring();
    void audio.sfx('bell', { at: train.bell, volume: 1, send: 'music' });
    // Its lamps come on with the beat, from the bar after next.
    train.since = Math.ceil((time() + 0.9) / 2) * 2;
    walker.glance(train.kit.at(0, 1.6, 0), 6);
    ui.say('It has been waiting for somebody to say all aboard.', 5);
  };
  // The books are free, so it has one. Then, if there's time, another.
  const pages = new Pages(tier === 'low' ? 768 : 1024, ctx.reducedMotion);
  const books = STORIES.map((story) => new StarBook(story, pages));
  for (const b of books) {
    scene.add(b.group);
    b.group.rotation.order = 'YXZ';
  }
  const read = new Set<number>();
  /** For each: how far it has come from the counter, and how far from the row of them to being held up. */
  const out = books.map(() => 0);
  const held = books.map(() => 0);
  /** Which one it has. */
  let which = -1;
  const mine = () => books[Math.max(0, which)] as StarBook;
  const hold = new Vector3();
  const slot = new Vector3();
  const right = new Vector3();
  let tale: Tale = 'none';
  let told = 0;
  let toward = 0;
  /** The story's own clock (s): its song's, when there's a song to hear. */
  let telling = 0;
  let song: Overlay | null = null;
  let asked = 0;
  const next = (to: Tale) => {
    tale = to;
    told = 0;
    withdraw();
  };
  const quiet = (fade: number) => {
    asked++;
    song?.stop(fade, 1);
    song = null;
  };
  const choose = (i: number, you = true) => {
    if (tale !== 'choosing' || read.has(i)) return;
    which = i;
    const about = (STORIES[i] as Story).about;
    next('taking');
    mine().first();
    ui.say(you ? (['It was hoping you’d say that one.', 'That was its other favorite.', 'It was saving that one.'][read.size] as string) : `It takes a long time to choose. Then it takes the one with ${about}.`, 4);
    void audio.sfx('star-hop', { at: star.group.position, volume: 0.7 });
  };
  /** Its song begins, and the story with it, on the next bar of what's playing now. */
  const begin = () => {
    const now = time();
    telling = -(Math.ceil((now + 1.2) / 2) * 2 - now);
    const mineNow = ++asked;
    void audio.overlay(mine().story.music, () => (asked === mineNow ? telling : null)).then((o) => {
      if (asked === mineNow) song = o;
      else o?.stop(0.5, 1);
    });
  };
  const smooth = (k: number) => {
    const c = Math.min(1, Math.max(0, k));
    return c * c * (3 - 2 * c);
  };
  /** Books in a row to choose from; then one of them held up in front of you, wherever you go, to be looked at. */
  const reads = (dt: number, s: number) => {
    const was = told;
    told += dt;
    const past = (at: number) => was < at && told >= at;
    const near = s > TRAIN - 7 && s < TRAIN + 12;
    const { camera } = ctx;
    const tall = 2 * Math.tan((camera.fov * Math.PI) / 360);
    const across = tall * camera.aspect;
    toward += Math.atan2(Math.sin(walker.yaw - toward), Math.cos(walker.yaw - toward)) * (1 - Math.exp(-dt * 3));
    const ahead = spot.set(-Math.sin(toward), 0, -Math.cos(toward));
    right.set(Math.cos(toward), 0, -Math.sin(toward));
    const away = Math.max(0.6 / (0.6 * tall), 0.86 / (0.95 * across));
    hold.copy(walker.position).addScaledVector(ahead, away);
    hold.y = walker.position.y + 1.62 + away * 0.05 * tall + 0.006 * Math.sin(clock * 1.3);
    const row = books.map((_, i) => i).filter((i) => !read.has(i));
    const far = Math.max(1.35, 0.95 / across);
    const size = Math.min(0.84, (0.94 * across * far) / (Math.max(2, row.length) * 0.5));
    const book = mine();
    star.agility = 5;
    star.excitement = 0.25;
    let inside = false;
    let over = -1;
    if (tale === 'choosing') {
      over = row[Math.floor(told / 1.15) % Math.max(1, row.length)] ?? 0;
      if (near) {
        star.agility = 7;
        star.target.copy((books[over] as StarBook).group.position).y += 0.42 * size + 0.05 * Math.abs(Math.sin(clock * 5));
      }
      if (past(0.3) && near) ui.say(read.size ? 'There’s time for another.' : 'The books are free. Which one?', 5.5);
      if (told > 1.2 && near && !offer) offer = ui.choose(row.map((i) => ({ label: (STORIES[i] as Story).title, onClick: () => choose(i) })));
      if (!near && offer) withdraw();
      // Walking with us, it chooses for itself: the once.
      if (walker.auto && told > 9 && !read.size) choose(row[0] as number, false);
      else if (walker.auto && told > 6.5 && read.size) next('closing');
    } else if (tale === 'taking') {
      star.target.copy(book.group.position).y += 0.42;
      // (once the last one's shut)
      if (told > 0.9) book.ready(dt);
      if (told > 1.5) next('opening');
    } else if (tale === 'opening') {
      // (the first of them the wrong way up, to begin with)
      const first = !read.size;
      book.open = Math.min(1, Math.max(0, (told - 0.1) / 1.2));
      book.over = first ? (told < 3.2 ? smooth(told / 1.2) : 1 - smooth((told - 3.2) / 1.1)) : 0;
      if (past(0.1)) void audio.sfx('letter', { at: book.group.position, volume: 0.5 });
      if (past(0.5) && first) ui.say('It can’t read yet. That has never stopped it.', 4.4);
      if (told > (first ? 4.3 : 0.9)) {
        begin();
        next('reading');
      }
    } else if (tale === 'reading') {
      const { story } = book;
      book.over = 0;
      const before = telling;
      telling = song ? song.time : telling + dt;
      const now = (at: number) => before < at && telling >= at;
      for (const line of story.reads) if (now(line.at)) ui.say(line.text, 5.6);
      for (const at of story.spills) if (now(at)) star.burst(34, 1.5);
      book.time = Math.max(0, telling);
      book.reading = telling > 0;
      inside = telling >= story.enter;
      if (now(story.enter)) {
        star.burst(20, 0.9);
        void audio.sfx('star-hop', { at: star.group.position, volume: 0.5 });
      }
      // Along the top of the page to the edge of the picture, and in.
      const k = smooth((telling - story.enter + 1.3) / 1.3);
      star.target.copy(hold).addScaledVector(right, 0.04 + 0.2 * Math.sin(told * 1.7) * (1 - k) + 0.36 * k);
      star.target.y += 0.4 - 0.24 * k + 0.02 * Math.sin(clock * 3);
      if (inside) pages.star(star.target).applyMatrix4(book.group.matrixWorld);
      if (telling >= LONG) {
        read.add(which);
        shelf.home = which;
        if (!shelf.words.includes(story.word)) shelf.words.push(story.word);
        next('knowing');
      }
    } else if (tale === 'knowing') {
      // Out it comes again, with a word.
      const word = book.story.word;
      book.reading = false;
      book.time += dt;
      book.word = Math.min(1, Math.max(0, (told - 1.4) / 1.6));
      star.excitement = 0.7;
      if (past(0.05)) {
        star.burst(30, 1.1);
        void audio.sfx('star-hop', { at: star.group.position, volume: 0.7 });
      }
      if (past(1.2)) quiet(4.5);
      if (past(1.5)) ui.say((['Most of it is still squiggles. But that one says “' + word + '.”', `And that one says “${word}.” It knows two.`, `And “${word}.” That’s three. It can practically read.`][read.size - 1] ?? '') as string, 5.4);
      if (past(2)) star.burst(16, 0.7);
      star.target.copy(hold).addScaledVector(right, 0.1 + 0.05 * Math.sin(told * 2)).y += 0.4;
      if (told > 7) next(read.size < books.length && near ? 'choosing' : 'closing');
    } else if (tale === 'closing') {
      if (past(0.05)) {
        quiet(2.5);
        const unread = which < 0;
        if (unread) which = 0;
        shelf.home = which;
        ui.say(unread ? `It takes the one with ${mine().story.about}. For the way home.` : `It’s taking the one with ${mine().story.about} home.`, 5);
      }
      star.target.copy(hold).addScaledVector(right, 0.12).y += 0.3;
      if (past(1.9)) void audio.sfx('letter-in', { at: star.group.position, volume: 0.5 });
      if (told > 2.9) {
        next('kept');
        star.hush = 0;
        star.burst(12, 0.6);
      }
    }
    // (it's walked away from: under its arm, then, and on)
    if (s > 76 && tale !== 'closing' && tale !== 'kept') next('closing');
    const shown = tale === 'taking' || tale === 'opening' || tale === 'reading' || tale === 'knowing';
    // (it turns itself down, so as to see the pictures)
    const low = shown ? 0.75 : 0;
    star.hush += (low - star.hush) * (1 - Math.exp(-dt * 3));
    star.presence += ((inside ? 0 : 1) - star.presence) * (1 - Math.exp(-dt * 9));
    star.led = inside;

    books.forEach((b, i) => {
      const g = b.group;
      const up = tale === 'choosing' && near && !read.has(i) && told > row.indexOf(i) * 0.16;
      const chosen = i === which && (shown || (tale === 'closing' && told < 1.7));
      const to = up || chosen ? 1 : 0;
      out[i] = Math.max(0, Math.min(1, (out[i] as number) + (to ? dt : -dt) / 1.15));
      held[i] = Math.max(0, Math.min(1, (held[i] as number) + (chosen ? dt : tale === 'closing' ? 0 : -dt) / 1.1));
      if (!chosen || tale === 'closing') {
        b.open = Math.max(0, b.open - dt / 0.8);
        b.over = Math.max(0, b.over - dt);
        b.reading = false;
      }
      g.visible = (out[i] as number) > 0.01 && tale !== 'kept';
      if (!g.visible) return;
      const place = row.indexOf(i);
      const x = place < 0 ? 0 : (place - (row.length - 1) / 2) * 0.5 * size;
      const h = smooth(held[i] as number);
      const o = smooth(out[i] as number);
      slot.copy(walker.position).addScaledVector(ahead.set(-Math.sin(toward), 0, -Math.cos(toward)), far).addScaledVector(right, x);
      slot.y = walker.position.y + 1.6 + 0.012 * Math.sin(clock * 1.6 + i * 1.3) + (i === over ? 0.02 : 0);
      slot.lerp(hold, h);
      // (shut, it's all to the right of its spine)
      const scale = (0.12 + 0.88 * o) * (size * (i === over ? 1.05 : 1) * (1 - h) + h);
      slot.addScaledVector(right, -0.21 * (1 - Math.min(1, b.open)) * Math.cos(b.over * Math.PI) * scale);
      const from = tale === 'closing' && i === which ? star.group.position : train.counter;
      g.position.copy(from).lerp(slot, o);
      g.scale.setScalar(scale);
      g.rotation.set(-0.06 * h, toward - 0.5 * Math.atan(x / far) * (1 - h), b.over * Math.PI);
      if (b.update(dt)) void audio.sfx('letter', { at: g.position, volume: 0.5 });
    });
  };
  /** The book somebody means by looking along this ray: one of the row, or the one that's open. */
  const meant = (ray: Ray): number => {
    let best = -1;
    let closest = 0.32;
    books.forEach((b, i) => {
      if (!b.group.visible) return;
      const c = spot.copy(b.group.position).addScaledVector(right, b.open > 0.5 ? 0 : 0.21 * b.group.scale.x);
      const d = ray.distanceToPoint(c) / Math.max(0.5, b.group.scale.x);
      if (d < closest * (b.open > 0.5 ? 1.5 : 1)) {
        closest = d;
        best = i;
      }
    });
    return best;
  };
  const letGo = () => {
    // On a bar line, with the music that's theirs.
    const now = time();
    const wait = Math.ceil((now + 1.6) / 2) * 2 - now;
    gone = -wait;
    // (the rush up to it is made to land 1.4 s in)
    const beat = audio.beat();
    if (beat) audio.note('wings-rush', 0, beat.now + wait - 1.4, { volume: 0.9 });
    const began = performance.now();
    void audio
      .overlay('wings', () => (act === 'gone' || act === 'bumped' || act === 'after' ? (performance.now() - began) / 1000 - wait : null))
      .then((o) => {
        wings = o;
      });
  };

  const chapter: Chapter = {
    scene,
    path,
    solids,
    get engaged() {
      return train.since >= 0 && tale !== 'kept';
    },
    get music() {
      return act === 'village' ? 'pole' : 'upside';
    },
    ambience: 'field',
    steps: 'step-gravel',

    enter() {
      audio.preload('', ['letter', 'letter-in', 'letter-up', 'bell', 'chuff', 'car', 'tick', 'blink', 'wings-rush']);
      audio.preloadCues(['upside', 'wings', ...STORIES.map((x) => x.music)]);
      Object.assign(ctx.post.grade, grade);
      lerpSky(ctx.sky.state, night, night, 1);
      shared.uFogColor.value.setRGB(0.0072, 0.0068, 0.0155);
      shared.uFogDensity.value = 0.0062;
      shared.uFogHeight.value = 6.5;
      shared.uFogGlow.value = 0.5;
      shared.uGlowGain.value = 1;
      ctx.glow.setBounds(...bounds);
      ctx.glow.setLights(glow);
      ctx.lights.sources = [];
      star.presence = 1;
      star.blush = 0;
      star.led = false;
      star.lean = 0;
      star.agility = 2.6;
      star.place(at(9, 0.5, 1.5));
      go('village');
    },

    update(dt) {
      clock += dt;
      own += dt;
      t += dt;
      const p = walker.position;
      here.set(p.x, 1.6, p.z);
      const s = walker.s;
      const now = time();

      if (shop.update(dt, now) && here.distanceTo(shopAt) < 24) void audio.sfx('tick', { at: spot.copy(shop.kit.at(-6, 2, 1)).clone(), volume: 0.32, send: 'music' });
      if (act === 'village') {
        star.agility = 3;
        star.excitement = 0.25;
        if (s > 8) notice('shop', shop.kit.at(-2, 2.4, 3), 5.5);
        if (s > 31) notice('tent', tent.slot, 5);
        if (s > 50) notice('train', train.kit.at(-1, 1.5, 0), 6);
        if (s > 6) once('shop', 'The workshop has a key in its side. Somebody keeps it wound.', 5.5);
        if (s < 23) {
          // Round the key, one notch at a time, wanting a go.
          const k = shop.kit.at(-6.9, 1.95 + Math.cos(clock * 2.1) * 0.9, 0.9 + Math.sin(clock * 2.1) * 0.9);
          star.target.copy(s < 3 && t < 3 ? at(12, 0, 1.6, spot) : k);
        } else if (s < 47 && !climbing) {
          // On top of the mailbox, tapping its foot.
          star.target.copy(tent.slot).add(spot.set(0, 0.82 + 0.16 * Math.abs(Math.sin(clock * 3.6)), -0.2));
          star.excitement = 0.35;
          if (s > 28) once('mail', posted + hung > 0 ? 'The mailbox remembers you.' : 'The Star would like you to write to somebody. Anybody.', 5.5);
        } else if (climbing) {
          star.target.copy(climbing.to).add(spot.set(Math.cos(clock * 3) * 0.6, 0.5, 0.5));
        } else if (s < 76) {
          star.target.copy(train.bell).add(spot.set(Math.cos(clock * 2.6) * 0.8, 0.5 + 0.35 * Math.sin(clock * 3.3), Math.sin(clock * 2.6) * 0.8));
          star.excitement = 0.4;
          if (s > 50) once('train', 'A whole train, and nothing on it but books.', 5);
          // It can't leave a cord alone for ever.
          if (s > (walker.auto ? TRAIN - 3 : TRAIN + 5) && train.since < 0) pull();
          // It goes along with the letters, to see each one come on; and then up to the counter.
          if (train.since >= 0 && !train.spelled) {
            star.agility = 6;
            star.target.copy(train.letters[Math.min(4, Math.max(0, train.shown - 1))] as Vector3).y += 0.7 + 0.2 * Math.abs(Math.sin(clock * Math.PI));
          }
          if (tale === 'none' && train.spelled) next('choosing');
        }
        // (wherever you've got to: it has to be put away again)
        if (tale !== 'none' && tale !== 'kept') reads(dt, s);
        if (!posting) {
          const writing = s > 30 && s < 47 && !climbing && !said.has('no letter') && posted < 3;
          const pulling = s > 51 && s < TRAIN + 9 && train.since < 0;
          const reading = tale === 'reading' && told > 5;
          if (writing && !offer) offer = ui.offer(posted ? 'Write another' : 'Write a letter', write);
          else if (pulling && !offer) offer = ui.offer('Pull the cord', pull);
          else if (reading && !offer) offer = ui.offer('Close the book', () => next('closing'), true);
          else if (!writing && !pulling && !reading && tale !== 'choosing') withdraw();
        }
        // Walking with us, you stop a while to be read to.
        const busy = train.since >= 0 && tale !== 'kept';
        const stay = busy && s > TRAIN - 3 && s < TRAIN + 8;
        walker.linger += ((stay ? 0 : 1) - walker.linger) * (1 - Math.exp(-dt * 1.4));
        if (stay && walker.auto) walker.glance(train.kit.at(0.4, 1.75, 0.6), 0.5);
        if (!(busy && (tale !== 'none' || s < 77)) && s > (train.since >= 0 ? 71 : 74)) {
          walker.linger = 1;
          withdraw();
          go('inside');
        }
      } else if (act === 'inside') {
        // Laps of the ceiling, much too fast.
        star.agility = 7;
        star.excitement = 0.8;
        const near = Math.max(MOUTH + 4, Math.min(END - 4, s + 11));
        const a = clock * 4.4;
        tunnel.roof(near + Math.sin(clock * 1.7) * 5, 0.5 + 0.42 * Math.sin(a), -0.8, star.target);
        once('tunnel', 'Gold on one side, blue on the other.', 4.5);
        if (s > FIRST - 9.5) {
          go('bumped');
        }
      } else if (act === 'bumped') {
        const bat = (perches[0] as Perch).at;
        if (t < 0.5) {
          star.agility = 12;
          star.target.copy(bat);
          look = 0;
        } else {
          if (look === 0) {
            look = 1;
            star.burst(26, 1.4);
            star.kick(new Vector3(0, -2.2, 0));
            void audio.sfx('star-bounce', { at: star.group.position, volume: 0.9 });
            walker.glance(bat, 6);
          }
          // It backs off very slowly.
          star.agility = 2;
          star.excitement = 0;
          star.target.copy(bat).lerp(spot.copy(here).setY(1.5), Math.min(0.62, 0.22 + t * 0.12));
        }
        const open = t > 1.7 ? 1 : 0;
        // One eye-blink, then wide open.
        awake = open * (t > 2.35 && t < 2.5 ? 0.05 : 1);
        if (t > 1.7 && look === 1) {
          look = 2;
          void audio.sfx('blink', { at: bat, volume: 0.9, send: 'music' });
          once('blink', 'One of them blinked.', 4);
        }
        if (t > 3.5 && gone < -50) letGo();
        if (gone >= 0) {
          tunnel.startle(FIRST, clock);
          star.burst(60, 3);
          go('gone');
        }
      } else if (act === 'gone') {
        awake = 0;
        // It goes too, of course: out with them, up over the river, and back again out of breath.
        const d = 22 + (gone - 0.3) * 14.5;
        const back = gone > 11;
        if (!back) {
          const k = Math.min(0.62, Math.max(0, d / bats.long));
          bats.way.getPointAt(k, star.target);
          star.target.y += 1.4 * Math.sin(clock * 3.1);
          star.agility = 9;
          star.excitement = 1;
        } else {
          star.agility = 2.4;
          star.excitement = 0.35;
          at(Math.min(path.length - 2, Math.max(s + 6, END + 3)), Math.sin(clock * 0.9) * 1.2, 1.2 + 0.3 * Math.abs(Math.sin(clock * 3)), star.target);
        }
        if (gone > 2.6) once('all', 'Then all of them.', 3.6);
        if (gone > 8.5) once('summer', 'They do this on summer evenings, too, down at the bridge.', 6);
        if (gone > 14 && s > END) once('breath', 'It comes back a little out of breath.', 5);
        // Follow them out, and up, and over the water.
        const g = Math.floor(gone / 1.2);
        if (g !== look && gone < 16) {
          look = g;
          const ahead = Math.max(0, s - MOUTH + 8) + 12 + gone * (s < END - 3 ? 2 : 9);
          walker.glance(bats.way.getPointAt(Math.min(0.72, ahead / bats.long), spot), 2.6);
        }
      }
      if (gone > -50) gone += dt;
      bats.update(gone > -50 ? gone : -10, awake);

      // The letter on its way, and the small light it turns into.
      const event = tent.update(dt);
      if (event === 'in') void audio.sfx('letter-in', { at: tent.slot, volume: 0.9 });
      if (event === 'up') {
        climbing = { from: tent.slot.clone().add(new Vector3(0, 0.6, 0)), to: tent.hook(hung + posted - 1).clone(), t: 0, light: letterLight() };
        notes.push(climbing.light);
        scene.add(climbing.light);
        void audio.sfx('letter-up', { at: tent.slot, volume: 0.8, send: 'music' });
        once('kept', 'It’s kept. They all are.', 5);
      }
      if (climbing) {
        climbing.t += dt;
        const k = Math.min(1, climbing.t / 2.6);
        const e = k * k * (3 - 2 * k);
        spot.copy(climbing.from).lerp(climbing.to, e).y += Math.sin(e * Math.PI) * 0.9;
        climbing.light.position.copy(spot);
        if (climbing.t > 4) climbing = null;
      }

      const came = train.update(dt, now);
      if (came === 0) void audio.sfx('chuff', { at: train.kit.at(3.7, 4.6, 0), volume: 0.9, send: 'music' });
      // (B, O, O, K, S: the same letter, the same sound)
      if (came > 0) void audio.sfxIndex('car', [0, 1, 1, 0, 2][came - 1] as number, { at: train.letters[came - 1] as Vector3, volume: 0.9 });
      for (let i = 0; i < train.cells; i++) {
        lights.set(TRAIN_CELL + i, 0.1 + 0.9 * (train.level[i] as number), 0);
        ctx.glow.setLevel(trainGlow + i, train.level[i] as number);
      }
      lights.set(lettersCell, 0.9 + 0.1 * Math.sin(clock * 1.3), 0);
      tunnel.update(dt, clock, lights, ctx.glow, tunnelGlow);

      ctx.glow.moving.length = 0;
      ctx.glow.moving.push(star.glow);
      for (const b of books) if (b.group.visible) ctx.glow.moving.push(b.glow);
      if (gone > 0 && gone < 9) {
        const q = bats.way.getPointAt(Math.min(0.99, (12 + gone * 13) / bats.long), spot);
        ctx.glow.moving.push({ x: q.x, z: q.z, radius: 9, y: Math.max(0.5, q.y - 3), color: new Color(0.6, 0.6, 0.35), intensity: 0.8 });
      }
    },

    pick(ray: Ray): TapAction | null {
      const at = meant(ray);
      if (at >= 0 && tale === 'choosing') return () => choose(at);
      if (at >= 0 && tale === 'reading' && star.presence < 0.5)
        return () => {
          mine().poke();
          star.burst(14, 0.8);
          void audio.sfx('star-hop', { at: star.group.position, volume: 0.6 });
        };
      if (ray.distanceToPoint(star.group.position) < 0.4 + star.group.position.distanceTo(ray.origin) * 0.03)
        return () => {
          star.burst(24);
          star.kick(new Vector3((Math.random() - 0.5) * 3, 3.5, (Math.random() - 0.5) * 3));
          void audio.sfx('star-hop', { at: star.group.position, volume: 0.7 });
        };
      if (!posting && act === 'village' && tent.slot.distanceTo(ray.origin) < 11 && ray.distanceToPoint(tent.slot) < 0.8) return write;
      if (train.bell.distanceTo(ray.origin) < 14 && ray.distanceToPoint(train.bell) < 0.8) return pull;
      if (shopAt.distanceTo(ray.origin) < 22 && ray.distanceToPoint(shop.kit.at(2.5, 7, -0.9)) < 1.6) return () => shop.puffs.puff();
      return null;
    },

    cue(moment) {
      const to = { shop: 14, mail: 33, train: 53, books: TRAIN, mouth: 74, bats: FIRST - 9.6, out: END - 3, end: path.length - 12 }[moment];
      if (to === undefined) return;
      walker.setPath(path, to);
      withdraw();
      quiet(0.4);
      next('none');
      star.led = false;
      star.presence = 1;
      star.hush = 0;
      which = -1;
      read.clear();
      out.fill(0);
      held.fill(0);
      for (const b of books) b.group.visible = false;
      go('village');
      if (moment === 'books') train.since = Math.max(0, time() - 30);
      if (moment === 'mouth' || moment === 'bats') go('inside');
      if (moment === 'out' || moment === 'end') {
        gone = moment === 'out' ? 3 : 14;
        go('gone');
        for (const w of ['blink', 'all']) said.add(w);
      }
      star.place(at(to + 6, 0, 1.5));
    },

    finished: () => act === 'gone' && gone > 13 && walker.s > path.length - 5,

    dispose() {
      withdraw();
      wings?.stop(3, 0);
      asked++;
      song?.stop(3, 0);
      lights.dispose();
      shop.dispose();
      tent.dispose();
      train.dispose();
      for (const b of books) b.dispose();
      pages.dispose();
      grove.dispose();
      tunnel.dispose();
      bats.dispose();
      river.dispose();
      for (const n of notes) n.dispose();
    },
  };
  return chapter;
}

/** The small light a letter turns into. */
function letterLight() {
  const l = new Lamps([{ at: new Vector3(), color: new Color(1, 0.86, 0.6), size: 0.11, brightness: 8 }]);
  const mesh = l.mesh as typeof l.mesh & { dispose(): void };
  mesh.dispose = () => l.dispose();
  return mesh;
}
