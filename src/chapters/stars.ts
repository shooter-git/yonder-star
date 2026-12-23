import { Color, DirectionalLight, HemisphereLight, type Ray, Scene, Vector2, Vector3 } from 'three';
import type { Overlay } from '../engine/audio.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import { type Bounds, ground, GroundMask } from '../engine/ground.ts';
import { type Lamp, Lamps } from '../engine/lamps.ts';
import { defaultGrade } from '../engine/post.ts';
import { Path } from '../engine/rig.ts';
import { shared } from '../engine/shared.ts';
import { lerpSky, skyState, treeLine } from '../engine/sky.ts';
import { skyline } from '../scenes/distance.ts';
import { Grove } from '../scenes/grove.ts';
import { Road, ROAD_WASH } from '../scenes/road.ts';
import { CALL, CALL_EVERY, StarTunnel } from '../scenes/starTunnel.ts';
import { fir, TINT } from '../scenes/wrapped.ts';
import type { Chapter, ChapterContext, TapAction } from './types.ts';

/**
 * VII. The Star Tunnel — the last tunnel is made of stars, and the Star runs in and hides, three times,
 * the way you hide when you're five: the first time where you can see it. You find it by ear: every star
 * twinkles in time but one.
 *
 * East is +x and south is +z. The road runs west-south-west now, away from the city, toward the dark field.
 */

const MOON = new Vector3(0.3, 0.9, 0.31).normalize();
const FROM = 36;
const TO = 104;
/** The road stops this far short of the end: the rest is grass (m). */
const OFF = 11;
/** Where it hides: how far in, which side, how high. */
const HIDES: [number, number, number][] = [
  [52, 1, 2.7],
  [71, -1, 3.5],
  [89, 1, 5.2],
];

type Act = 'toward' | 'in' | 'seek' | 'found' | 'open' | 'after';

export async function build(ctx: ChapterContext): Promise<Chapter> {
  const { tier, star, walker, audio, ui, reducedMotion } = ctx;
  const scene = new Scene();
  const path = new Path(
    [
      [0, 0],
      [-10, 0.5],
      [-20, 3.6],
      [-30, 8],
      [-40, 12.8],
      [-52, 18.6],
      [-64, 24.4],
      [-76, 30.2],
      [-88, 36],
      [-98, 40.9],
      [-108, 45.6],
      [-118, 49.4],
      [-130, 51.6],
    ],
    () => 5.8,
  );
  const v = new Vector2();
  const tangent = new Vector2();
  const at = (s: number, off: number, y: number, out = new Vector3()) => {
    path.at(s, v, tangent);
    return out.set(v.x - tangent.y * off, y, v.y + tangent.x * off);
  };
  const bounds: Bounds = [-172, -40, 212, 132];
  const mask = new GroundMask(bounds, 5);
  const line: [number, number][] = path.points.filter((_, i) => i % 6 === 0).map((p) => [p.x, p.y]);
  // (the road ends here, short of the dark field)
  const road = new Road([[26, -6], [12, -1.5], ...line.filter((_, i) => i * 1.5 < path.length - OFF)], { opens: 'end' });
  road.pave(mask);
  mask.soften(1.6);
  scene.add(ground({ mask, a: ctx.surface('asphalt'), aScale: 3.4, b: ctx.surface('dryGrass'), bScale: 1.8, tone: 0.92, wash: ROAD_WASH, extent: 700 }));
  scene.add(road.curbs());

  const lamps: Lamp[] = [];
  const glow: GlowLight[] = [];
  const solids: { x: number; z: number; r: number }[] = [];
  const tunnel = new StarTunnel(path, FROM, TO, 1, tier);
  scene.add(tunnel.group);
  lamps.push(...tunnel.lamps);
  const base = glow.length;
  glow.push(...tunnel.glow);
  const grove = new Grove(scene, lamps, glow, solids, tier);
  const plant = (s: number, off: number, o: Omit<Parameters<Grove['plant']>[0], 'x' | 'z'>) => {
    const p = at(s, off, 0);
    grove.plant({ x: p.x, z: p.z, ...o });
  };
  plant(12, -9, { height: 11.5, seed: 701, color: TINT.blue, tips: TINT.teal, leaves: 500 });
  plant(17, 9.5, { height: 12.5, seed: 702, color: TINT.violet, tips: TINT.rose, leaves: 600 });
  plant(29, -12.5, { height: 12, seed: 703, color: TINT.rose, tips: TINT.violet, leaves: 500 });
  plant(31, 13, { height: 11.5, seed: 704, color: TINT.blue, leaves: 500 });
  const tint = [TINT.blue, TINT.violet, TINT.teal, TINT.rose];
  for (let i = 0; i < 9; i++) plant(44 + i * 7.2, i % 2 ? 13.5 + ((i * 5) % 6) : -13.5 - ((i * 7) % 6), { height: 10 + ((i * 3) % 4), seed: 710 + i, color: tint[(i * 3) % 4], far: tier === 'low' || i > 5, size: 0.06, leaves: 300 });
  // Bare ones past the far end: the lights are nearly over.
  plant(110, 13, { height: 12, seed: 730, spread: 0.8 });
  plant(118, -14, { height: 13, seed: 731, spread: 0.8 });
  // Behind you: the park, and the wheel still turning.
  const all = [TINT.gold, TINT.red, TINT.green, TINT.blue, TINT.rose, TINT.warm, TINT.violet, TINT.teal];
  for (let i = 0; i < 16; i++) grove.plant({ x: 36 + ((i * 23) % 80), z: -90 + i * 11, height: 9 + ((i * 5) % 4), seed: 740 + i, color: all[(i * 3) % 8], far: true, brightness: 8, size: 0.1, shine: 0 });
  grove.done();
  const far = new Lamps(
    Array.from({ length: 150 }, (_, i) => {
      const rim = i < 96;
      const a = rim ? (i / 96) * Math.PI * 2 : (Math.floor((i - 96) / 9) / 6) * Math.PI;
      const r = rim ? 14.5 : (((i - 96) % 9) - 4) * 3.4;
      return { at: new Vector3(Math.cos(a) * r, Math.sin(a) * r, 0), color: rim ? (i % 2 ? TINT.white : TINT.rose) : TINT.violet, size: 0.2, brightness: 7 };
    }),
  );
  far.mesh.position.set(70, 17.8, -92);
  far.mesh.rotation.y = -0.7;
  scene.add(far.mesh);
  for (const [s, off, h, c] of [[7, 5.4, 2.2, TINT.white], [22, -5.3, 2.4, TINT.blue], [27, 5.4, 2.7, TINT.white], [33, -6.8, 2.5, TINT.violet]] as const) {
    const p = at(s, off, 0);
    lamps.push(...fir(p.x, p.z, h, c, Math.round(s)));
    glow.push({ x: p.x, z: p.z, radius: 4, y: 1, color: c, intensity: 0.6 });
    solids.push({ x: p.x, z: p.z, r: 0.9 });
  }
  // What's next: the first of the lanterns, out in the dark.
  for (let i = 0; i < 9; i++)
    for (const e of [-1, 1]) {
      const p = at(path.length, 0, 0).add(new Vector3(-14 - i * 7.6, 0.22, 8 + i * 6 + e * 5));
      lamps.push({ at: p, color: new Color(1, 0.5, 0.16), size: 0.16, brightness: 5, own: (i * 0.37 + e * 0.2 + 1) % 1 });
      if (i < 4) glow.push({ x: p.x, z: p.z, radius: 3.4, y: 0.4, color: new Color(1, 0.5, 0.16), intensity: 0.45 });
    }

  const lights = new Lamps(lamps, { cells: 1 + tunnel.cells });
  scene.add(lights.mesh);
  scene.add(skyline(420));
  scene.add(treeLine({ radius: 330, height: 13, color: new Color(0.004, 0.005, 0.012), under: new Color(0.014, 0.009, 0.026), seed: 21 }));
  scene.add(new HemisphereLight(0x34367c, 0x0a0808, 0.5));
  const moonlight = new DirectionalLight(0x8f8cff, 0.55);
  moonlight.position.copy(MOON).multiplyScalar(100);
  scene.add(moonlight, moonlight.target);
  const night = skyState({ zenith: new Color(0.0012, 0.0018, 0.0082), horizon: new Color(0.009, 0.0078, 0.021), stars: 0.65, lightPollution: new Color(0.02, 0.012, 0.02), milkyWay: 0, moon: 0.75, moonDir: MOON, sunDir: new Vector3(-0.88, -0.36, 0.3).normalize() });
  const grade = { ...defaultGrade(), exposure: 1.06, bloom: 0.12, power: 1.12, saturation: 1.2, tint: new Color(0.99, 0.99, 1.03), lift: new Color(0.0035, 0.0035, 0.012) };

  // --- What happens ---
  let act: Act = 'toward';
  let t = 0;
  let clock = 0;
  let own = 0;
  let turn = 0;
  let called = -1;
  let song: Overlay | null = null;
  let opened = 0;
  const spot = new Vector3();
  const said = new Set<string>();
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
  const time = () => {
    const b = audio.beat();
    return b ? b.now - b.began : own;
  };
  /** Its next hiding place: always somewhere ahead of you. */
  const place = () => {
    const [s, side, height] = HIDES[turn] as [number, number, number];
    return tunnel.near(Math.min(TO - 3, Math.max(s, walker.s + 10)), side, height);
  };
  let hide = -1;
  const sing = (i: number, when: number, volume: number) => {
    const p = tunnel.stars[i];
    const b = audio.beat();
    if (p && b) audio.note('starnote', p.note, b.began + when, { at: p.at, volume });
  };
  const found = () => {
    if (act !== 'seek') return;
    const now = time();
    const p = tunnel.stars[hide] as (typeof tunnel.stars)[number];
    tunnel.hiding = -1;
    tunnel.hint = tunnel.dazzle = 0;
    star.place(p.at);
    star.presence = 1;
    star.burst(60, 2.4);
    star.kick(spot.set(0, 1.5, 0));
    const beat = audio.beat();
    if (beat) audio.note('found', turn, beat.now + audio.toBeat(0.25), { at: p.at, volume: 0.95 });
    turn++;
    walker.glance(p.at, 2.5);
    if (turn < HIDES.length) {
      // The ones round it answer: more of them, the second time.
      const who = tunnel.answer(p.at, p.s, now, 14, turn === 1 ? 11 : 22);
      who.slice(0, 9).forEach((a, i) => sing(a.star, a.at, 0.6 - i * 0.04));
      go('found');
      ui.say(turn === 1 ? 'There you are.' : 'There you are again.', 4);
    } else {
      // All of them.
      const wait = Math.ceil((now + 0.25) / 2) * 2 - now;
      opened = -wait;
      tunnel.answer(p.at, p.s, now + wait, 9, 200, true);
      const began = performance.now();
      void audio.overlay('every-star', () => (act === 'open' || act === 'after' ? (performance.now() - began) / 1000 - wait : null), 0.05).then((o) => {
        song = o;
      });
      go('open');
      ui.say('There you are!', 4);
    }
  };

  const chapter: Chapter = {
    scene,
    path,
    solids,
    music: 'stars',
    ambience: 'field',
    get steps() {
      return walker.s < path.length - OFF ? 'step-gravel' : 'step-grass';
    },

    enter() {
      audio.preload('', ['call', 'starnote', 'found', 'dazzle']);
      audio.preloadCues(['every-star']);
      Object.assign(ctx.post.grade, grade);
      lerpSky(ctx.sky.state, night, night, 1);
      shared.uFogColor.value.setRGB(0.0068, 0.0066, 0.0165);
      shared.uFogDensity.value = 0.0062;
      shared.uFogHeight.value = 6.5;
      shared.uFogGlow.value = 0.55;
      shared.uGlowGain.value = 1;
      ctx.glow.setBounds(...bounds);
      ctx.glow.setLights(glow);
      ctx.lights.sources = [];
      star.presence = 1;
      star.blush = 0;
      star.led = false;
      star.lean = 0;
      star.agility = 2.6;
      star.place(at(8, 0.5, 1.5));
      go('toward');
    },

    update(dt) {
      clock += dt;
      own += dt;
      t += dt;
      const s = walker.s;
      const now = time();
      const inside = s > FROM - 2 && s < TO + 2;

      if (act === 'toward') {
        star.agility = 2.6;
        star.excitement = 0.4;
        at(Math.min(FROM - 3, s + 8), Math.sin(clock * 0.9) * 1.6, 1.2 + 0.5 * Math.abs(Math.sin(clock * 3)), star.target);
        if (s > 5) notice('mouth', at(FROM, 0, 3.4, spot).clone(), 4);
        if (s > 9) once('burst', 'The last tunnel is made of stars.', 5);
        if (s > FROM - 13) {
          hide = place();
          go('in');
        }
      } else if (act === 'in') {
        // Straight in, and up, and it's one of them.
        const p = tunnel.stars[hide] as (typeof tunnel.stars)[number];
        star.agility = turn ? 6 : 3.2;
        star.excitement = 0.6;
        const run = tunnel.stars[hide]!.s - 4;
        if (!turn && t < 2.6) at(Math.min(run, s + 9 + t * 5), 0.4, 1.3 + 0.4 * Math.abs(Math.sin(clock * 5)), star.target);
        else star.target.copy(p.at);
        if (!turn) once('in', 'It runs straight in.', 4);
        tunnel.dazzle = turn ? Math.exp(-(((t - 0.75) / 0.42) ** 2)) * (reducedMotion ? 0.3 : 1) : 0;
        const there = star.group.position.distanceTo(p.at) < 0.5;
        if (turn ? t > 0.8 : there || t > 7) {
          star.presence = Math.max(0, star.presence - dt * 5);
          if (star.presence <= 0 && (turn === 0 || t > 1.7)) {
            tunnel.hiding = hide;
            tunnel.dazzle = 0;
            called = Math.floor(now / CALL_EVERY);
            go('seek');
          }
        }
      } else if (act === 'seek') {
        star.presence = 0;
        const p = tunnel.stars[hide] as (typeof tunnel.stars)[number];
        star.place(p.at);
        // Its tune, from where it is; everybody else just keeps time.
        const beat = audio.beat();
        const cycle = Math.floor((now + 0.3) / CALL_EVERY);
        if (cycle > called) {
          called = cycle;
          if (beat) CALL.forEach((on, i) => audio.note('call', i, beat.began + cycle * CALL_EVERY + on, { at: p.at, volume: 1 }));
        }
        if (turn === 0) {
          if (t > 0.8) once('all', 'And in here, everything is a star.', 5);
          if (t > 6.5) once('listen', 'Listen. They all keep time, except one.', 6);
        } else if (turn === 1 && t > 3) once('higher', 'It’s hiding. Listen.', 4.5);
        else if (turn === 2 && t > 3) once('third', 'Once more. It’s trying so hard not to laugh.', 5);
        // The longer you look, the more it gives itself away; and it can't bear being walked past.
        tunnel.hint = Math.min(1, Math.max(0, (t - 14) / 12));
        const beside = Math.abs(s - p.s);
        if (beside < 7 && t > 3) notice(`hide-${turn}`, p.at.clone(), 5);
        if (s > p.s + 0.6 || (walker.auto && beside < 1.4) || t > 55) found();
      } else if (act === 'found') {
        // Down it comes, very pleased with itself; and off to hide again.
        star.agility = 3.4;
        star.excitement = 1;
        const a = clock * 3.2;
        at(Math.min(TO - 2, s + 3.6), Math.cos(a) * 1.2, 1.5 + 0.45 * Math.abs(Math.sin(clock * 5.2)), star.target);
        if (t > 4.2) {
          hide = place();
          const beat = audio.beat();
          if (beat) audio.note('dazzle', 0, beat.now + audio.toBeat(0.5), { volume: 0.7 });
          go('in');
        }
      } else if (act === 'open') {
        // Every star in the tunnel, and it goes round and round the hoops ahead of you.
        opened = song ? song.time : opened + dt;
        const q = Math.max(0, opened);
        star.agility = 7;
        star.excitement = 1;
        const a = reducedMotion ? Math.PI / 2 : q * Math.PI;
        const far2 = Math.min(TO + 2, s + 7 + 3.5 * Math.sin(q * 0.35));
        if (opened > 0) tunnel.on(far2, Math.abs(((a / Math.PI) % 2) - 1) * Math.PI, 4.1, star.target);
        else at(s + 3.4, 0, 1.7, star.target);
        if (q > 0.1 && Math.floor(q / 4) !== Math.floor((q - dt) / 4) && q < 30) tunnel.wave(s, now, 1);
        if (q > 3) once('answer', 'Every star in the tunnel answers.', 6);
        if (q > 27 || s > TO + 1) go('after');
      } else {
        star.agility = 2.6;
        star.excitement = 0.3;
        opened = song ? song.time : opened + dt;
        at(Math.min(path.length - 2, Math.max(s + 5, TO - 4)), Math.sin(clock * 0.8), 1.3 + 0.35 * Math.abs(Math.sin(clock * 2.6)), star.target);
        if (s > TO + 5) once('dark', 'And then there are no more lights.', 6);
      }

      const open = act === 'open' || act === 'after' ? Math.min(1, Math.max(0, opened / 5)) : 0;
      tunnel.glow.forEach((_, i) => ctx.glow.setLevel(base + i, (0.85 + tunnel.dazzle * 1.4) * (1 + 0.5 * open)));
      // Their clock is the chapter's music, whatever's playing over it: it's all one tempo.
      tunnel.update(dt, now, lights);
      far.mesh.rotation.z = clock * 0.08;
      audio.ambienceLevel(inside ? 0.45 : 1, 2);
      ctx.glow.moving.length = 0;
      if (star.presence > 0.05) ctx.glow.moving.push(star.glow);
      if (open > 0 && act === 'open') ctx.glow.moving.push({ x: ctx.camera.position.x, z: ctx.camera.position.z, radius: 11, y: 3, color: new Color(1, 0.7, 0.3), intensity: 0.7 * open });
    },

    pick(ray: Ray): TapAction | null {
      if (star.presence > 0.5 && ray.distanceToPoint(star.group.position) < 0.4 + star.group.position.distanceTo(ray.origin) * 0.03)
        return () => {
          star.burst(24);
          star.kick(new Vector3((Math.random() - 0.5) * 3, 3.5, (Math.random() - 0.5) * 3));
          void audio.sfx('star-hop', { at: star.group.position, volume: 0.7 });
        };
      const i = tunnel.pick(ray);
      if (i < 0) return null;
      if (act === 'seek' && i === hide) return found;
      return () => {
        // Not that one; but it's glad you asked.
        tunnel.ring(i, 0.85);
        sing(i, time() + 0.02, 0.9);
        if (act === 'seek' && turn === 0) once('not', 'Not that one. That one’s only a star.', 4);
      };
    },

    cue(moment) {
      const to = { mouth: FROM - 16, in: FROM + 2, two: 60, three: 78, open: 84, out: TO + 2, end: path.length - 10 }[moment];
      if (to === undefined) return;
      walker.setPath(path, to);
      tunnel.hiding = -1;
      tunnel.dazzle = 0;
      star.presence = 1;
      star.place(at(to + 6, 0, 1.5));
      if (moment === 'mouth') return go('toward');
      turn = { in: 0, two: 1, three: 2, open: 2 }[moment] ?? 3;
      if (turn < 3) {
        hide = place();
        tunnel.hiding = hide;
        go('seek');
        if (moment === 'open') found();
      } else go('after');
    },

    finished: () => walker.s > path.length - 5,

    dispose() {
      song?.stop(3, 0);
      audio.ambienceLevel(1, 1);
      lights.dispose();
      far.dispose();
      tunnel.dispose();
      grove.dispose();
    },
  };
  return chapter;
}
