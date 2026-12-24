import { Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, type Ray, Scene, Vector2, Vector3, Vector4 } from 'three';
import { growTree, treeGeometry } from '../engine/branches.ts';
import type { GlowLight } from '../engine/glowfield.ts';
import { type Bounds, ground, GroundMask } from '../engine/ground.ts';
import type { Overlay } from '../engine/audio.ts';
import { defaultGrade } from '../engine/post.ts';
import { Path } from '../engine/rig.ts';
import { glowlit, shared } from '../engine/shared.ts';
import { lerpSky, skyState, treeLine } from '../engine/sky.ts';
import { aroundPath, Terrain } from '../engine/terrain.ts';
import { skyline, TrailLights } from '../scenes/distance.ts';
import { LightTree, onTree, TOP } from '../scenes/lightTree.ts';
import { ONCE_THROUGH, Spin } from '../scenes/spin.ts';
import type { Chapter, ChapterContext, TapAction } from './types.ts';

/**
 * I. The Tree and the Field — early evening. A tree made of nothing but light, and the star at the
 * top of it, who has been waiting for somebody to come. It slides down the strings, holds out its
 * hands, and wants to be spun. Then it's off across the dark field toward the lights beyond.
 *
 * East is +x and south is +z, with the tree at the middle.
 */

/** Where you stand to spin: a few steps from the tower, so the strings rise all round you. */
const SPOT = new Vector3(-5.4, 0, 1.8);
const EAST = -Math.PI / 2;

/** The moon that evening: more than half full, and almost straight up. */
const MOON = new Vector3(0.227, 0.925, 0.306).normalize();

export async function build(ctx: ChapterContext): Promise<Chapter> {
  const { tier, star, walker, camera, audio, ui, reducedMotion } = ctx;
  const scene = new Scene();
  const bounds: Bounds = [-62, -60, 220, 120];

  const path = new Path(
    [
      [-44, -9],
      [-31, -6],
      [-17, 0.5],
      [-5.4, 2.6],
      [6, 4.4],
      [19, 5],
      [36, 0],
      [62, -5],
      [92, 2],
      [118, 3],
      [130, 2],
    ],
    (s) => (s > 158 ? 9 : 17),
  );
  // Level under the tree; the field beyond rolls a little and falls away toward the trail.
  const roll = aroundPath(path, { profile: (s) => (s < 62 ? 0 : -0.5 * (1 - Math.cos(Math.min(1, (s - 62) / 70) * Math.PI)) + 0.18 * Math.sin((s - 62) / 9)), bank: 0.012, rough: 0.5, seed: 18 });
  const flat = (x: number, z: number) => Math.min(1, Math.max(0, (Math.hypot(x, z) - 23) / 14));
  const terrain = new Terrain(bounds, (x, z) => roll(x, z) * flat(x, z));

  // Winter grass, worn bare where everyone walks and under the strings.
  const mask = new GroundMask(bounds, 5);
  const line: [number, number][] = path.points.filter((_, i) => i % 6 === 0).map((p) => [p.x, p.y]);
  mask.stroke(line, 4.5, 'r', 0.42);
  mask.blob(0, 0, 24, 'r', 0.55);
  for (let i = 0; i < 90; i++) {
    const a = i * 2.4;
    mask.blob(-50 + ((i * 47) % 200), -52 + ((i * 31) % 104), 2 + 3 * Math.abs(Math.sin(a)), 'r', 0.35);
  }
  mask.stroke(line, 26, 'g', 0.3);
  mask.soften(4);
  scene.add(ground({ mask, a: ctx.surface('dryGrass'), aScale: 1.7, b: ctx.surface('lawn'), bScale: 2.3, tone: 0.85, extent: 420 }));

  const tree = new LightTree(tier === 'low' ? 10 : tier === 'mid' ? 18 : 28);
  scene.add(tree.group);

  // Bare trees standing about the field, black against the lights.
  const bark = glowlit(new MeshStandardMaterial({ color: 0x4b4350, roughness: 0.95 }), { key: 'bark', glow: 0.9 });
  const wood: Mesh[] = [];
  const stand = (seed: number, x: number, z: number, height: number) => {
    const m = new Mesh(treeGeometry(growTree({ seed, height, depth: tier === 'low' ? 5 : 6 })), bark);
    m.position.set(x, 0, z);
    m.rotation.y = seed;
    wood.push(m);
    scene.add(m);
  };
  stand(7, 44, 17, 12.5);
  stand(3, -33, -21, 9);
  stand(11, -27, 24, 10);
  stand(5, 27, -31, 11);
  stand(9, 78, 29, 11);
  stand(2, 71, -34, 10);
  stand(13, 101, -23, 9);

  const beyond = new TrailLights(tier);
  scene.add(beyond.group);
  scene.add(skyline(620));
  scene.add(treeLine({ radius: 262, height: 8.5, color: new Color(0.004, 0.005, 0.011), under: new Color(0.016, 0.01, 0.022), seed: 5 }));
  scene.add(new HemisphereLight(0x3c3f86, 0x0a0806, 0.7));
  // The moon was high and more than half full: enough to see the grass by, away from the lights.
  const moonlight = new DirectionalLight(0x9a8cff, 0.7);
  moonlight.position.copy(MOON).multiplyScalar(100);
  scene.add(moonlight, moonlight.target);

  // The trail's lights reach the far end of the field.
  const glow: GlowLight[] = [
    ...tree.glow,
    // Three thousand lamps, most of them blue: the whole field round the tree is violet with it.
    { x: 0, z: 0, radius: 40, y: 9, color: new Color(0.4, 0.12, 1), intensity: 0.9 },
  ];
  for (const [n, r, reach, strength] of [[9, 27, 25, 0.95], [13, 46, 28, 0.5]] as [number, number, number, number][])
    for (let i = 0; i < n; i++) {
      const a = ((i + r * 0.1) / n) * Math.PI * 2;
      glow.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, radius: reach, y: 9, color: new Color(0.36, 0.13, 1), intensity: strength });
    }
  const spill: [number, number, number, number, Color, number][] = [
    [130, 2, 16, 3, new Color(1, 0.62, 0.26), 0.55],
    [134, 26, 18, 3, new Color(1, 0.5, 0.2), 0.4],
    [138, 50, 18, 3, new Color(1, 0.5, 0.2), 0.35],
    [144, -20, 17, 3, new Color(0.3, 0.2, 1), 0.35],
    [146, -44, 17, 3, new Color(0.1, 0.8, 0.45), 0.25],
    [112, 34, 13, 4, new Color(0.6, 0.75, 1), 0.45],
  ];
  for (const [x, z, radius, y, color, intensity] of spill) glow.push({ x, z, radius, y, color, intensity });
  ctx.glow.setBounds(...bounds);

  const spin = new Spin(tree, star, walker, camera, reducedMotion, tier !== 'low', MOON);
  scene.add(spin.group);

  const night = skyState({
    zenith: new Color(0.0016, 0.0022, 0.0085),
    horizon: new Color(0.0085, 0.0095, 0.022),
    stars: 0.4,
    lightPollution: new Color(0.024, 0.014, 0.017),
    milkyWay: 0,
    moon: 0.8,
    moonDir: MOON,
    // The sun, an hour and a quarter gone, still lights the moon's western side.
    sunDir: new Vector3(-0.914, -0.276, 0.298).normalize(),
  });
  const grade = { ...defaultGrade(), exposure: 1.06, bloom: 0.1, power: 1.14, saturation: 1.34, tint: new Color(1, 0.99, 1.04), lift: new Color(0.004, 0.004, 0.012) };

  // --- The Star's evening ---
  type Act = 'waiting' | 'stirring' | 'sliding' | 'hopping' | 'asking' | 'spinning' | 'dizzy' | 'running';
  /** The gold the Star leaves on the strings: how much longer it shows, and the newest place. */
  let golden = 0;
  let pastAt = 0;
  let act: Act = 'waiting';
  let t = 0;
  let clock = 0;
  let crown = 1;
  let ahead = 0;
  let hop = 0;
  let auto = 0;
  let offer: (() => void) | null = null;
  /** When it last held out its hands to you (s into the scene): walking by itself, the walk gives you a moment to see it. */
  let asked = 0;
  let arrived = false;
  let told = 0;
  let song: Overlay | null = null;
  let swelled = false;
  const home = new Vector3(0, TOP + 0.4, 0);
  const at = new Vector3();
  const ask = new Vector3();
  const landed = new Vector3();
  const go = (a: Act) => {
    act = a;
    t = 0;
  };

  // Where it lets go of the last string, and its bounces across the grass from there.
  const LET_GO = 0.88;
  const TURNS = 3.5;
  const SLIDE = reducedMotion ? 6 : 10.5;
  const slide = (k: number, out: Vector3) => {
    const u = LET_GO * k * k * (1.55 - 0.55 * k);
    onTree(u, Math.PI + (k - 1) * TURNS * Math.PI * 2 * (0.75 + 0.25 * k), out);
    out.x *= 0.975;
    out.z *= 0.975;
    return out;
  };
  const drop = slide(1, new Vector3());
  const HOPS: { to: Vector3; high: number; long: number }[] = [
    { to: new Vector3(-13.2, 0.16, 0.9), high: 0.5, long: 1.05 },
    { to: new Vector3(-10, 0.16, 1.4), high: 1.9, long: 0.8 },
    { to: new Vector3(-7.6, 1.05, 1.7), high: 0.9, long: 0.6 },
  ];

  const letGo = () => {
    if (spin.phase !== 'turning') return;
    offer?.();
    offer = null;
    spin.release(EAST);
    song?.stop(3.2, 0);
    song = null;
    void audio.cue('let-go', 0.9);
  };
  const take = (seconds: number) => {
    if (act !== 'asking') return;
    offer?.();
    offer = null;
    auto = seconds;
    ui.hideHint();
    ui.hush();
    swelled = false;
    go('spinning');
    spin.begin();
    // (on the next beat of what's playing)
    const wait = audio.toBeat();
    // Its music starts with it, and keeps its time from then on.
    void audio
      .overlay('kaleidoscope', () => (spin.phase === 'turning' ? spin.held - wait : null))
      .then((o) => {
        if (spin.phase === 'turning') song = o;
        else o?.stop(0.5, 0);
      });
  };
  spin.clock = () => song?.time ?? null;
  spin.onEvent = (e, n) => {
    if (e === 'gather') {
      if (auto > 0) offer = ui.offer('Let go', letGo, true);
    } else if (e === 'turn') void audio.sfx('spin-turn', { send: 'music', volume: 0.5, rate: 1 + Math.min(n, 6) * 0.02 });
    else if (e === 'land') {
      landed.copy(star.position);
      go('dizzy');
      star.led = false;
    }
  };

  const chapter: Chapter = {
    scene,
    path,
    terrain,
    solids: [{ x: 0, z: 0, r: 1.7 }, ...wood.map((m) => ({ x: m.position.x, z: m.position.z, r: 0.8 }))],
    startYaw: -1.36,
    titleView: { yaw: -1.36, pitch: 0.4 },
    music: 'tree',
    ambience: 'field',
    steps: 'step-grass',

    enter() {
      audio.preloadCues(['kaleidoscope', 'let-go', 'field']);
      Object.assign(ctx.post.grade, grade);
      // (copied value by value: the sky draws from its own colours, not from these)
      lerpSky(ctx.sky.state, night, night, 1);
      shared.uFogColor.value.setRGB(0.0075, 0.008, 0.018);
      shared.uFogDensity.value = 0.0045;
      shared.uFogHeight.value = 7;
      shared.uFogGlow.value = 0.35;
      shared.uGlowGain.value = 1;
      ctx.glow.setBounds(...bounds);
      ctx.glow.setLights(glow);
      ctx.lights.sources = [];
      star.presence = 0;
      star.led = true;
      star.lean = 0;
      star.place(home);
      crown = 1;
      go('waiting');
    },

    update(dt) {
      clock += dt;
      t += dt;
      const p = walker.position;
      const here = Math.hypot(p.x, p.z);
      const begun = walker.awake;

      if (act === 'waiting') {
        star.target.copy(home);
        if (begun && t > 3 && (here < 34 || t > 11)) {
          go('stirring');
          ui.say('High up, something leans over to look at you.', 5);
          if (!walker.lookedRecently(3)) walker.glideTo(Math.atan2(p.x, p.z), 0.72, 3.4);
        } else if (!begun) t = 0;
      } else if (act === 'stirring') {
        // The light on top gathers itself, leans out, and is off.
        const k = Math.min(1, t / 3.2);
        star.presence = Math.min(1, k * 1.6);
        star.excitement = 0.6 * k;
        crown = 1 - 0.94 * k * k;
        const lean = Math.max(0, k - 0.35) / 0.65;
        slide(0, at);
        star.target.copy(home).lerp(at, lean * lean);
        star.target.y += Math.sin(Math.min(1, lean) * Math.PI) * 0.7;
        star.lean = -lean * 0.8;
        if (k >= 1) go('sliding');
      } else if (act === 'sliding') {
        const k = Math.min(1, t / SLIDE);
        slide(k, star.target);
        star.lean = -t * 2.4;
        star.excitement = 0.45;
        if (!walker.lookedRecently(2.5) && !walker.auto) {
          // Your eyes follow it down.
          const dx = star.position.x - p.x;
          const dz = star.position.z - p.z;
          const flat2 = Math.hypot(dx, dz);
          const want = Math.min(1.1, Math.atan2(star.position.y - 1.5, Math.max(6, flat2)));
          walker.pitch += (want * 0.92 - walker.pitch) * (1 - Math.exp(-dt * 1.6));
        }
        if (k >= 1) {
          hop = 0;
          go('hopping');
        }
      } else if (act === 'hopping') {
        const h = HOPS[hop] as (typeof HOPS)[number];
        const a = hop ? (HOPS[hop - 1] as (typeof HOPS)[number]).to : drop;
        const k = Math.min(1, t / h.long);
        star.target.lerpVectors(a, h.to, k);
        star.target.y += 4 * h.high * k * (1 - k) - (hop ? 0 : (a.y - h.to.y) * (k * k - k));
        star.lean = -SLIDE * 2.4 - (hop + k) * 2.1;
        if (k >= 1) {
          if (hop < 2) star.burst(26, 1.5);
          void audio.sfx('star-bounce', { at: star.group.position, volume: 0.6, rate: 1 + hop * 0.12 });
          hop++;
          t = 0;
          if (hop >= HOPS.length) {
            star.led = false;
            star.agility = 3;
            go('asking');
          }
        }
      } else if (act === 'asking') {
        // In front of you, about where you'd reach down to take somebody's hands, and hopping.
        star.lean *= Math.exp(-dt * 3);
        const near = Math.hypot(p.x - SPOT.x, p.z - SPOT.z);
        const close = near < 5.5;
        if (close) {
          const fx = -Math.sin(walker.yaw);
          const fz = -Math.cos(walker.yaw);
          ask.set(p.x + fx * 2.1, 1.12, p.z + fz * 2.1);
        } else ask.set(SPOT.x - 1.4, 1.1, SPOT.z);
        star.target.copy(ask);
        star.target.y += Math.max(0, Math.sin(clock * 5.2)) * (close ? 0.12 : 0.3);
        star.excitement = 0.35 + 0.25 * Math.max(0, Math.sin(clock * 2.6));
        if (close && t > 0.8) {
          if (!offer && spin.phase === 'off') {
            offer = ui.offer('Take its hands', () => take(ONCE_THROUGH));
            ui.say('It holds out both its hands.', 6);
            ui.showHint(ctx.portal.viewport.touch ? 'Press and hold to spin' : 'Hold the mouse button, or Space, to spin', 14);
            asked = t;
          }
          if (walker.holding(0.22)) take(0);
          else if (walker.auto && t > Math.max(2.6, asked + 2.4)) take(ONCE_THROUGH);
        } else if (offer && !close) {
          offer();
          offer = null;
        }
      } else if (act === 'spinning') {
        star.led = true;
        spin.hold(star.target, spin.phase === 'landing' ? 1 : t / 1.3);
        star.excitement = 0.5 + 0.5 * spin.loose;
        star.lean = Math.sin(clock * 1.4) * 0.2;
        if (spin.phase === 'turning') {
          // The gathering begins a while before the lights let go: it's loudest as they do (8 s in).
          if (!swelled && song && song.time > 4) {
            swelled = true;
            void audio.sfx('spin-gather', { send: 'music', volume: 0.6 });
          }
          if (auto > 0) {
            auto -= dt;
            if (auto <= 0 || (spin.held > 2 && walker.holding(0) && !offer)) letGo();
          } else if (!walker.holding(0) && spin.held > 1.2) letGo();
        }
      } else if (act === 'dizzy') {
        // It staggers round in a wobbly circle, sits down, and then sees the lights.
        const k = Math.min(1, t / 3);
        const a = t * 3.4;
        const r = 0.9 * (1 - k * 0.7);
        star.agility = 4;
        star.target.set(landed.x + 1.1 + Math.cos(a) * r, 0.75 - 0.45 * k + 0.12 * Math.sin(t * 6), landed.z + Math.sin(a) * r);
        star.lean = Math.sin(t * 5) * 0.7 * (1 - k);
        star.excitement = 0.25;
        if (k >= 1) {
          ahead = path.nearest(new Vector2(star.position.x, star.position.z)).s;
          star.burst(30, 1.8);
          ui.say('Then it sees the lights across the field.', 5);
          void audio.setScene('field', 'field', 3);
          go('running');
        }
      } else if (act === 'running') {
        // Off along the way, always a good way ahead; it stops, looks back, hops, and goes again.
        const lead = ahead - walker.s;
        const speed = lead < 9 ? 7 : lead < 17 ? 3.4 * (0.5 + 0.5 * Math.sin(clock * 0.9)) : 0;
        ahead = Math.min(path.length - 2, ahead + speed * dt);
        const q = path.at(ahead);
        const waiting = lead > 14;
        star.agility = 3.2;
        star.target.set(q.x, 0.8 + (waiting ? Math.max(0, Math.sin(clock * 5.5)) * 0.5 : 0.25 * Math.abs(Math.sin(clock * 6))), q.y + Math.sin(clock * 1.1) * 1.3);
        star.excitement = waiting ? 0.3 + 0.3 * Math.max(0, Math.sin(clock * 5.5)) : 0.5;
        star.lean = Math.max(-0.5, Math.min(0.5, -star.velocity.x * 0.06));
        if (told === 0 && walker.s > 95) {
          told = 1;
          ui.say('It keeps stopping to see that you’re coming.', 5);
        }
        if (!arrived && walker.s > path.length - 6) {
          arrived = true;
          ui.say('Through the gate, everything is glowing.', 6);
        }
      }

      spin.update(dt);
      walker.autoTarget = act === 'asking' || act === 'hopping' ? SPOT : null;

      // The strings answer as it goes by.
      const sliding = act === 'sliding' || act === 'stirring';
      const u = tree.bulbs.uniforms;
      u.uStar!.value = [star.group.position.x, star.group.position.y, star.group.position.z, sliding || golden > 0 ? 1 : 0];
      const past = u.uPast!.value as Vector4[];
      for (const q of past) q.w *= Math.exp(-dt * 0.24);
      golden = Math.max(0, golden - dt);
      if (sliding) {
        golden = 9;
        const newest = past[pastAt] as Vector4;
        const s = star.group.position;
        if (act === 'sliding' && Math.hypot(newest.x - s.x, newest.y - s.y, newest.z - s.z) > 2.2) {
          pastAt = (pastAt + 1) % past.length;
          (past[pastAt] as Vector4).set(s.x, s.y, s.z, 1);
        }
      }
      const ring = act === 'hopping' && hop > 0 ? 1 : act === 'asking' ? 1 - Math.min(1, t / 2.2) : 0;
      u.uRing!.value.set(5 + (act === 'asking' ? t * 21 : 0), ring * 0.55);
      tree.crown.uniforms.uLevel!.value = crown * (1 - spin.loose);
      ctx.sky.state.moon = 0.8 * (1 - spin.moonAsLight);
      ctx.post.grade.bloom = 0.1 + 0.03 * spin.loose;

      const px = ctx.renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
      beyond.update(clock, px);
      ctx.glow.moving.length = 0;
      ctx.glow.moving.push(star.glow);
    },

    pick(ray: Ray): TapAction | null {
      if (star.presence < 0.5 || spin.active) return null;
      const c = star.group.position;
      if (ray.distanceToPoint(c) > 0.35 + c.distanceTo(ray.origin) * 0.03) return null;
      return () => {
        if (act === 'asking') take(ONCE_THROUGH);
        else {
          star.kick(new Vector3((Math.random() - 0.5) * 2, 4.5, (Math.random() - 0.5) * 2));
          star.burst(24);
          void audio.sfx('star-hop', { at: c, volume: 0.7 });
        }
      };
    },

    cue(moment) {
      star.presence = 1;
      crown = 0.06;
      if (moment === 'slide') go('sliding');
      if (moment === 'ask' || moment === 'spin') {
        star.led = false;
        walker.setPath(path, path.nearest(new Vector2(SPOT.x, SPOT.z)).s);
        star.place(new Vector3(SPOT.x + 1.6, 1.1, SPOT.z));
        go('asking');
        t = 1;
        if (moment === 'spin') take(1e6);
      }
      if (moment === 'land') letGo();
      if (moment === 'run') {
        offer?.();
        offer = null;
        star.led = false;
        landed.copy(star.position);
        go('dizzy');
      }
    },

    finished: () => act === 'running' && walker.s > path.length - 5,

    dispose() {
      offer?.();
      song?.stop(1);
      spin.dispose();
      tree.dispose();
      beyond.dispose();
      for (const m of wood) m.geometry.dispose();
      bark.dispose();
    },
  };
  return chapter;
}
