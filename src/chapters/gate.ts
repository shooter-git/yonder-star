import { Color, DirectionalLight, HemisphereLight, Mesh, type Ray, Scene, Vector2, Vector3 } from 'three';
import { growTree, treeGeometry } from '../engine/branches.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import { type Bounds, ground, GroundMask } from '../engine/ground.ts';
import { type Lamp, Lamps } from '../engine/lamps.ts';
import { defaultGrade } from '../engine/post.ts';
import { Path } from '../engine/rig.ts';
import { shared } from '../engine/shared.ts';
import { lerpSky, skyState, treeLine } from '../engine/sky.ts';
import { skyline } from '../scenes/distance.ts';
import { GATE_CELLS, Gateway } from '../scenes/gateway.ts';
import { Nutcracker } from '../scenes/nutcracker.ts';
import { Quilt } from '../scenes/quilt.ts';
import { Road, ROAD_WASH } from '../scenes/road.ts';
import { barkMaterial, drops, fir, TINT, wrap } from '../scenes/wrapped.ts';
import type { Chapter, ChapterContext, TapAction } from './types.ts';

/**
 * II. The Gate and the Tunnel of Colors — oaks wound to their fingertips in warm white, somebody tall
 * on guard, a gate of steel and falling stars. Then the road runs in under a quilt of small lamps, and
 * the quilt listens to you walk.
 *
 * East is +x and south is +z; the road runs east.
 */

/** Where the gate stands, and the tunnel begins and ends (m along the way). */
const GATE = 58;
const MOUTH = 76;
/** Where the grass stops and the road begins. */
const ROAD = 52;
const FAR = 133.2;
const GUARD = new Vector3(42.5, 0, -5.6);

/** Lamp groups: one for everything that just shines, then the gate's, then the quilt's. */
const GATE_FIRST = 1;
const QUILT_FIRST = GATE_FIRST + GATE_CELLS;

const MOON = new Vector3(0.16, 0.95, 0.27).normalize();

export async function build(ctx: ChapterContext): Promise<Chapter> {
  const { tier, star, walker, audio, ui, reducedMotion } = ctx;
  const scene = new Scene();
  const bounds: Bounds = [-24, -66, 204, 140];
  const path = new Path(
    [
      [0, 0],
      [14, 1.6],
      [28, -0.6],
      [42, -0.2],
      [58, 0],
      [72, 0],
      [86, -0.6],
      [100, 0.4],
      [114, 4],
      [128, 9.4],
      [140, 15],
      [152, 20.5],
    ],
    (s) => (s < 40 ? 13 : s < ROAD + 2 ? 13 - ((s - 40) / (ROAD - 38)) * 7.2 : 5.8),
  );
  const line: [number, number][] = path.points.filter((_, i) => i % 6 === 0).map((p) => [p.x, p.y]);

  // Grass worn to dirt under the oaks; past the gate, the park road.
  const mask = new GroundMask(bounds, 7);
  const road = new Road([...line.filter(([x]) => x >= ROAD), [172, 30], [200, 44]], { opens: 'start' });
  road.pave(mask);
  mask.soften(1.5);
  scene.add(ground({ mask, a: ctx.surface('asphalt'), aScale: 3.4, b: ctx.surface('dryGrass'), bScale: 1.8, tone: 0.92, wash: ROAD_WASH, extent: 380 }));
  scene.add(road.curbs());

  const lamps: Lamp[] = [];
  const glow: GlowLight[] = [];
  const solids: { x: number; z: number; r: number }[] = [];
  const fine = tier === 'low' ? 1.7 : tier === 'mid' ? 1.25 : 1;

  // The oaks, wound in warm white; bare twigs above them, brown in the glow.
  const bark = barkMaterial(0x75655a, 1.15);
  const wood: Mesh[] = [];
  const oak = (seed: number, x: number, z: number, height: number, options: { color?: Color; tips?: Color; depth?: number; brightness?: number; coarse?: number; falls?: number; strength?: number; trunk?: number } = {}) => {
    const limbs = growTree({ seed, height, spread: 0.7, depth: tier === 'low' ? 5 : 6, trunk: options.trunk ?? 0.42, bends: 3 });
    const m = new Mesh(treeGeometry(limbs), bark);
    m.position.set(x, 0, z);
    m.rotation.y = seed;
    wood.push(m);
    scene.add(m);
    const coarse = fine * (options.coarse ?? 1);
    const color = options.color ?? TINT.warm;
    lamps.push(...wrap(limbs, { x, z, turn: seed, color, tips: options.tips, depth: options.depth ?? 3, pitch: 0.15 * coarse, gap: 0.135 * coarse, size: 0.05 * Math.sqrt(options.coarse ?? 1), brightness: (options.brightness ?? 5.2) * fine, seed }));
    if (options.falls) lamps.push(...drops(limbs, x, z, options.falls, seed, seed + 9));
    const strong = options.strength ?? 0.55;
    glow.push({ x, z, radius: height * 0.95, y: 3.2, color, intensity: strong }, { x, z, radius: height * 1.5, y: 6, color, intensity: strong * 0.4 });
    solids.push({ x, z, r: (limbs[0]?.ra ?? 0.4) + 0.35 });
  };
  oak(4, 9, -8.6, 10.5, { falls: 3 });
  oak(8, 13, 9.2, 11.5, { falls: 3 });
  oak(15, 25, -11.4, 12, { falls: 4 });
  oak(21, 29, 8.6, 10, { falls: 3 });
  oak(33, 47.5, -9.6, 11.5, { falls: 4 });
  oak(27, 45, 10.4, 11, { falls: 3 });
  oak(12, 63.5, -13, 9.5, { coarse: 1.3 });
  oak(18, 4, 22, 11, { coarse: 1.5 });
  oak(22, 24, 25, 12, { coarse: 1.5 });
  oak(19, 6, -26, 11, { coarse: 1.5 });
  // Round the tunnel each tree has a colour of its own, seen through its open sides.
  oak(41, 78, 17, 9, { color: TINT.blue, brightness: 8, coarse: 1.5, strength: 0.5 });
  oak(42, 92, -16, 10, { color: TINT.violet, brightness: 7, coarse: 1.5, strength: 0.5 });
  oak(43, 104, 20, 9.5, { color: TINT.gold, tips: TINT.red, coarse: 1.5, strength: 0.45 });
  oak(44, 112, -13, 10, { color: TINT.teal, brightness: 6, coarse: 1.5, strength: 0.45 });
  oak(45, 126, -9, 9, { color: TINT.rose, coarse: 1.5, strength: 0.45 });
  oak(46, 121, 26, 10, { color: TINT.blue, brightness: 8, coarse: 1.6, strength: 0.5 });
  // Beyond the far end, two great trees lit red from below.
  for (const [seed, x, z, h] of [[52, 152, 9, 13], [57, 149, 32, 12]] as const) {
    oak(seed, x, z, h, { color: TINT.red, depth: 1, coarse: 1.6, strength: 1.3 });
    glow.push({ x, z, radius: 17, y: 7, color: new Color(1, 0.06, 0.03), intensity: 1.1 });
  }
  // Further off across the grass, more of them, a colour each.
  const beyond = [TINT.blue, TINT.violet, TINT.green, TINT.gold, TINT.rose, TINT.blue, TINT.red, TINT.teal, TINT.violet, TINT.warm, TINT.blue, TINT.green];
  beyond.forEach((color, i) => {
    const x = 26 + i * 12.5 + ((i * 37) % 9);
    const z = (i % 2 ? 1 : -1) * (44 + ((i * 29) % 13));
    const limbs = growTree({ seed: 80 + i, height: 8 + ((i * 7) % 4), spread: 0.72, depth: 4, trunk: 0.5 });
    lamps.push(...wrap(limbs, { x, z, color, depth: 4, pitch: 0.4 * fine, gap: 0.36 * fine, size: 0.07, brightness: color === TINT.blue ? 12 : 8, seed: i }));
    glow.push({ x, z, radius: 13, y: 4, color, intensity: 0.5 });
  });
  const firs: [number, number, number, Color][] = [
    [70, 8.6, 3.4, TINT.green],
    [73.5, 10.8, 2.8, TINT.red],
    [71, -8.4, 3.1, TINT.blue],
    [67.5, -10.2, 2.5, TINT.violet],
    [84, -9.4, 2.7, TINT.green],
    [99, -9, 3, TINT.blue],
    [96, 11.4, 2.8, TINT.rose],
    [111, 15, 3.1, TINT.green],
    [139, 7.5, 3, TINT.gold],
    [135, 21.5, 2.8, TINT.green],
  ];
  firs.forEach(([x, z, h, c], i) => {
    lamps.push(...fir(x, z, h, c, i, c === TINT.blue ? 8 : 5));
    glow.push({ x, z, radius: 4.6, y: 1.2, color: c, intensity: 0.6 });
    solids.push({ x, z, r: 0.9 });
  });

  const guard = new Nutcracker(GUARD.x, GUARD.z, -0.95);
  scene.add(guard.group);
  solids.push({ x: GUARD.x, z: GUARD.z, r: 1.35 });
  glow.push({ x: GUARD.x - 1.6, z: GUARD.z + 1.8, radius: 5.5, y: 2.6, color: new Color(1, 0.86, 0.66), intensity: 0.75 });

  const g = path.at(GATE);
  const gate = new Gateway(new Vector3(g.x, 0, g.y), new Vector3(1, 0, 0), GATE_FIRST, tier);
  scene.add(gate.group);
  lamps.push(...gate.lamps);
  glow.push(...gate.glow);
  for (const e of [-1, 1]) for (const d of [0, 2.6]) solids.push({ x: g.x + d, z: g.y + e * 5.9, r: 0.6 });

  const quilt = new Quilt(path, MOUTH, FAR, QUILT_FIRST, tier);
  scene.add(quilt.group);
  lamps.push(...quilt.lamps);
  const quiltGlow = glow.length;
  glow.push(...quilt.glow);

  const lights = new Lamps(lamps, {
    cells: QUILT_FIRST + quilt.cells,
  });
  scene.add(lights.mesh);

  scene.add(skyline(620));
  scene.add(treeLine({ radius: 250, height: 9.5, color: new Color(0.004, 0.005, 0.011), under: new Color(0.02, 0.011, 0.024), seed: 9 }));
  scene.add(new HemisphereLight(0x3a3a78, 0x0a0806, 0.5));
  const moonlight = new DirectionalLight(0x9a90ff, 0.45);
  moonlight.position.copy(MOON).multiplyScalar(100);
  scene.add(moonlight, moonlight.target);

  const night = skyState({
    zenith: new Color(0.0014, 0.0019, 0.0075),
    horizon: new Color(0.0085, 0.0085, 0.02),
    stars: 0.34,
    lightPollution: new Color(0.026, 0.014, 0.018),
    milkyWay: 0,
    moon: 0.75,
    moonDir: MOON,
    sunDir: new Vector3(-0.88, -0.36, 0.3).normalize(),
  });
  const grade = { ...defaultGrade(), exposure: 1.04, bloom: 0.105, power: 1.14, saturation: 1.28, tint: new Color(1, 0.99, 1.02), lift: new Color(0.004, 0.0035, 0.01) };

  // --- What happens ---
  type Act = 'counting' | 'daring' | 'hiding' | 'leading' | 'laps' | 'waiting';
  let act: Act = 'counting';
  let t = 0;
  let clock = 0;
  let beat = 0;
  let own = 0;
  let clacks = 0;
  let clack = 0;
  let lap = MOUTH;
  let lit = 0;
  let sung = false;
  const said = new Set<string>();
  const falls = [0, 0, 0];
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
  /** From bough to bough of the wrapped oaks, a good way ahead of you. */
  const STOPS = [new Vector3(9.5, 4.2, -6.6), new Vector3(13.5, 5, 6.9), new Vector3(24, 5.4, -8.8), new Vector3(28.6, 4, 6.4), new Vector3(38, 3, -2)];
  let stop = 0;

  const snap = () => {
    clack = 1;
    clacks++;
    void audio.sfx('clack', { at: guard.face, volume: 0.9 });
  };

  const chapter: Chapter = {
    scene,
    path,
    solids,
    music: 'gate',
    ambience: 'field',
    get steps() {
      return walker.s > ROAD ? 'step-gravel' : 'step-grass';
    },

    enter() {
      audio.preload('', ['patch', 'clack']);
      audio.preloadCues(['quilt']);
      Object.assign(ctx.post.grade, grade);
      lerpSky(ctx.sky.state, night, night, 1);
      shared.uFogColor.value.setRGB(0.008, 0.0072, 0.016);
      shared.uFogDensity.value = 0.006;
      shared.uFogHeight.value = 6;
      shared.uFogGlow.value = 0.4;
      shared.uGlowGain.value = 1;
      ctx.glow.setBounds(...bounds);
      ctx.glow.setLights(glow);
      // Floodlights at his feet.
      const flood = new Color(1, 0.9, 0.76);
      ctx.lights.sources = [
        { position: new Vector3(GUARD.x - 2.9, 0.9, GUARD.z + 0.9), color: flood, intensity: 26, distance: 11 },
        { position: new Vector3(GUARD.x - 0.7, 1.4, GUARD.z + 3.3), color: flood, intensity: 22, distance: 11 },
        { position: new Vector3(g.x - 2.6, 3.4, 0), color: TINT.warm, intensity: 9, distance: 10 },
      ];
      star.presence = 1;
      star.led = false;
      star.lean = 0;
      star.agility = 2.6;
      star.place(new Vector3(6, 2, -1.5));
      go('counting');
    },

    update(dt) {
      clock += dt;
      t += dt;
      const p = walker.position;
      here.set(p.x, 1.4, p.z);
      const s = walker.s;

      if (act === 'counting') {
        // From tree to tree, touching each one, and back to a bough where you can see it.
        const at = STOPS[stop] as Vector3;
        star.target.set(at.x + Math.cos(clock * 2.1) * 0.7, at.y + Math.sin(clock * 3.3) * 0.35, at.z + Math.sin(clock * 2.1) * 0.7);
        star.excitement = 0.35 + 0.2 * Math.max(0, Math.sin(clock * 5));
        if (t > 1.3 && stop < STOPS.length - 1 && at.x < s + 9) {
          stop++;
          t = 0;
          star.burst(14, 1.1);
          void audio.sfx('star-hop', { at: star.group.position, volume: 0.4 });
        }
        if (s > 5) once('oaks', 'It goes from tree to tree, counting them.', 5);
        if (s > 29) go('daring');
      } else if (act === 'daring') {
        // Nose to nose with him.
        goTo.copy(guard.face);
        const near = Math.min(1, t / 2.2);
        star.agility = 3;
        star.target.set(goTo.x - 0.95 + Math.sin(clock * 2.6) * 0.5 * (1 - near * 0.5), goTo.y + 0.16 + Math.sin(clock * 3.7) * 0.22, goTo.z + 1.15 + Math.cos(clock * 2.6) * 0.4);
        star.excitement = 0.4;
        once('guard', 'Somebody tall is standing guard.', 5);
        if (!walker.lookedRecently(3) && t < 0.1) walker.glideTo(Math.atan2(p.x - guard.face.x, p.z - guard.face.z), 0.2, 2.6);
        if ((t > 3.4 && here.distanceTo(guard.face) < 9.5) || s > 45) {
          snap();
          star.burst(40, 2.4);
          star.kick(new Vector3(-5, 3, 6));
          go('hiding');
        }
      } else if (act === 'hiding') {
        // Behind you, looking round your shoulder.
        const fx = -Math.sin(walker.yaw);
        const fz = -Math.cos(walker.yaw);
        const peek = Math.min(1, Math.max(0, (t - 1.8) / 2));
        const side = 0.9 + 0.25 * Math.sin(clock * 1.3);
        star.agility = 4.5;
        star.target.set(p.x + fx * (-1 + peek * 2.6) - fz * side, 1.05 + 0.1 * Math.sin(clock * 4), p.z + fz * (-1 + peek * 2.6) + fx * side);
        star.excitement = 0.15;
        if (t > 1.2) once('hid', 'It stays behind you until it’s sure he was joking.', 5);
        if (t > 6 || s > 52) go('leading');
      } else if (act === 'leading') {
        // Up through the falling stars over the gate, then into the mouth of the tunnel.
        star.agility = 2.6;
        const k = Math.min(1, t / 4.5);
        const top = gate.bursts[0] as Vector3;
        if (k < 1) star.target.set(top.x - 0.7, 1.6 + (top.y - 1.4) * Math.sin(k * Math.PI * 0.62), top.z + Math.cos(k * 5) * 4.2);
        else {
          const q = quilt.at(MOUTH - 1.5, Math.sin(clock * 1.2) * 1.4, 1.5 + 0.4 * Math.abs(Math.sin(clock * 5)));
          star.target.copy(q);
        }
        star.excitement = 0.5;
        if (s > GATE - 3) once('gate', 'Past the gate, there’s a road, and the road has a roof.', 5);
        if (s > MOUTH - 9 && k >= 1) {
          lap = MOUTH - 1;
          go('laps');
        }
      } else if (act === 'laps') {
        // Round and round the inside, floor to ceiling, always a few patches ahead.
        const lead = lap - s;
        lap = Math.min(FAR + 1, lap + dt * (lead < 5 ? 4.2 : lead < 10 ? 1.7 : 0.35));
        const a = -clock * (reducedMotion ? 1.3 : 2.5);
        const wrapA = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        quilt.at(lap, Math.cos(wrapA) * 3.7, 2.75 + Math.sin(wrapA) * 2.05, goTo);
        star.target.copy(goTo);
        star.agility = 7;
        star.excitement = 0.55;
        star.lean = a;
        quilt.brush(lap, wrapA);
        if (lap > FAR) {
          star.lean = 0;
          go('waiting');
        }
      } else {
        const ahead = Math.min(path.length - 1.5, Math.max(FAR + 5, s + 6));
        quilt.at(ahead, Math.sin(clock * 0.9) * 1.2, 0.95 + 0.4 * Math.abs(Math.sin(clock * 4.6)), star.target);
        star.agility = 3;
        star.excitement = 0.4;
      }

      // His eyes follow it; his jaw snaps shut.
      guard.update(dt, star.group.position);
      clack = Math.max(0, clack - dt * (clack > 0.86 ? 0.3 : 5));
      guard.jaw = clack > 0.86 ? 1 : clack / 0.86;
      if (act === 'daring') guard.jaw = Math.max(guard.jaw, Math.max(0, (t - 1.6) / 1.8) * 0.28);

      // Each falling star over the gate flares in its turn, and all of them as you walk under.
      const under = Math.exp(-((s - GATE) ** 2) / 14);
      for (let i = 0; i < 3; i++) {
        const k = (clock * 0.21 + i / 3) % 1;
        falls[i] = Math.max(0, 1 - k * 4.2);
        lights.set(GATE_FIRST + 2 + i, 0.55 + 0.45 * (falls[i] as number) + 0.3 * under, Math.max(falls[i] as number, under * 0.6));
      }
      lights.set(GATE_FIRST + 1, 0.86 + 0.14 * Math.sin(clock * 0.9) + under * 0.3, under * 0.4);

      // The tunnel's own piece begins as you come up to it.
      if (s > MOUTH - 11 && audio.currentMusic === 'gate') void audio.setScene('quilt', 'field', 3);
      const b = audio.beat();
      own += dt;
      const now = b ? Math.max(0, b.now - b.began) : own;
      if (Math.abs(now - beat - dt) > 0.6) quilt.shift(now - beat);
      beat = now;
      own = now;
      const row = quilt.rowAt(s);
      if (row >= 0) {
        // (everything behind you too: you can run)
        for (let r = lit; r <= row; r++) quilt.wake(r, now);
        lit = Math.max(lit, row + 1);
      }
      if (s > MOUTH + 1) once('patch', 'Walk. Every patch has a note in it.', 5);
      if (s > MOUTH + 12 && !said.has('hint')) {
        said.add('hint');
        ui.showHint(ctx.portal.viewport.touch ? 'Tap a patch to play it' : 'Click a patch to play it', 8);
      }
      quilt.update(dt, now, b ? (at) => b.began + at : null, lights, ctx.glow, quiltGlow, audio, s);
      if (!sung && quilt.woken >= quilt.rows) {
        sung = true;
        ui.say('That tune is you. That’s how you walk.', 7);
      }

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
      if (ray.distanceToPoint(guard.face) < 0.9 && ray.origin.distanceTo(guard.face) < 22) return snap;
      const hit = quilt.hit(ray);
      if (hit)
        return () => {
          quilt.touch(hit.row, hit.column, beat);
          lit = Math.max(lit, 0);
        };
      return null;
    },

    cue(moment) {
      const to = { guard: 33, gate: 52, mouth: 70, tunnel: 96, end: 138 }[moment];
      if (to === undefined) return;
      walker.setPath(path, to);
      if (moment === 'guard') go('daring');
      if (moment === 'gate') go('leading');
      if (to >= 70) {
        lap = Math.max(MOUTH, to + 6);
        go(moment === 'end' ? 'waiting' : 'laps');
        void audio.setScene('quilt', 'field', 1);
      }
    },

    finished: () => walker.s > path.length - 5,

    dispose() {
      lights.dispose();
      guard.dispose();
      gate.dispose();
      quilt.dispose();
      for (const m of wood) m.geometry.dispose();
      bark.dispose();
    },
  };
  return chapter;
}
