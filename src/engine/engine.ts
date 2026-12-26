import type { Portal } from '@allthespaces/portal';
import { Letters } from './letters.ts';
import { createStage, type Stage } from '@allthespaces/portal/three';
import { Color, NoToneMapping, type PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import { CHAPTERS } from '../chapters/index.ts';
import type { Chapter, ChapterContext, SurfaceKind, Tier } from '../chapters/types.ts';
import { AudioDirector, SOUND_DEFAULTS, sliderGain } from './audio.ts';
import { Glimmers } from './glimmers.ts';
import { GlowField } from './glowfield.ts';
import { LightPool } from './lights.ts';
import { Post } from './post.ts';
import { heightAt } from './terrain.ts';
import { STROLL, Walker } from './rig.ts';
import { flat, handed, shared } from './shared.ts';
import { Sky } from './sky.ts';
import { SmallLight } from './smallLight.ts';
import { Star } from './star.ts';
import { setCurrentTerrain } from './terrain.ts';
import { ASPHALT, bakeSurface, DRY_GRASS, GRAVEL, LAWN, LEAF_LITTER, SNOW, type SurfaceMaps } from './texgen.ts';
import { type SoundSettings, UI } from './ui.ts';

type Progress = {
  /** Furthest chapter reached (index). */
  reached: number;
};

/** Seconds from a passage's start to its downbeat, where the next chapter (and its music) begins. */
const PASSAGE_DOWNBEAT = 2.6;

/** The passage of music that carries you into a chapter. */
const passageFor = (index: number) => `passage-${CHAPTERS[index]?.id ?? 'tree'}`;

/**
 * Runs the night: the renderer and its finishing, the walk, the Star, sound, the chapters in
 * order and the soft transitions between them.
 */
export class Engine {
  private stage!: Stage;
  private ctx!: ChapterContext;
  private chapter: Chapter | null = null;
  /** When the Star next goes back to look at the small light, and how far through doing so it is (s). */
  private visit = { in: 40, t: -1, agility: 0 };
  private checked = false;
  private index = 0;
  private next: Promise<Chapter> | null = null;
  private transition: { t: number; phase: 'out' | 'in'; target: number } | null = null;
  private time = 0;
  private begun = false;
  private progress: Progress = { reached: 0 };
  private letters!: Letters;
  private readonly raycaster = new Raycaster();
  private readonly sunPoint = new Vector3();
  private readonly white = new Color(1, 1, 1);
  private readonly surfaces = new Map<SurfaceKind, SurfaceMaps>();
  private moved = false;
  /** The current chapter's glimmers (made as it's entered, let go when the next one is). */
  private glimmers: Glimmers | null = null;

  constructor(private readonly portal: Portal) {}

  async boot() {
    const portal = this.portal;
    const forced = import.meta.env.DEV ? new URLSearchParams(location.search).get('tier') : null;
    portal.progress(0.05, 'Finding the park');
    this.stage = createStage(portal, { fov: 62, shadows: false, antialias: false });
    const { renderer, camera } = this.stage;
    // Drawn without a graphics card (a software renderer): use the lightest settings so the
    // page keeps answering.
    let tier = (forced ?? portal.tier) as Tier;
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    if (!forced && /swiftshader|llvmpipe|software|basic render/i.test(name)) tier = 'low';
    renderer.toneMapping = NoToneMapping;
    renderer.setClearColor(0x000000, 1);
    camera.near = 0.05;
    camera.far = 1200;
    camera.updateProjectionMatrix();

    const post = new Post(renderer, { samples: tier === 'low' ? 0 : 4, levels: tier === 'low' ? 5 : 6, sharpen: tier === 'high' ? 0.5 : 0, shafts: tier !== 'low' });
    const glow = new GlowField(tier === 'low' ? 256 : 512);
    const lights = new LightPool(tier === 'low' ? 2 : tier === 'mid' ? 4 : 6);
    const sky = new Sky();
    sky.tier = tier;
    const star = new Star();
    const ui = new UI(portal.viewport.touch);
    const walker = new Walker(portal, camera, renderer.domElement);
    const small = new SmallLight(camera, walker);
    const audio = new AudioDirector(portal);
    portal.input.define({ move: 'stick' });
    // No joystick over the title: it appears when the walk begins.
    if (portal.viewport.touch) portal.input.showTouchControls(false);

    portal.progress(0.15, 'Untangling the lights');
    ui.loading(0.15);
    await audio.load();
    this.letters = new Letters(portal);
    void this.letters.load();
    try {
      const saved = await portal.save.personal.get<Progress>('progress');
      if (saved) this.progress = saved;
    } catch {
      // Nothing saved yet.
    }
    // The listener's sound levels (the chapters menu's settings), kept with their progress.
    let sound: SoundSettings = { ...SOUND_DEFAULTS };
    try {
      const saved = await portal.save.personal.get<SoundSettings>('sound');
      if (saved && Number.isFinite(saved.music) && Number.isFinite(saved.sounds)) sound = saved;
    } catch {
      // Nothing saved yet: where the sliders start.
    }
    const applySound = (v: SoundSettings) => {
      audio.setLevel('music', sliderGain(v.music));
      audio.setLevel('sounds', sliderGain(v.sounds));
    };
    applySound(sound);
    ui.setSound(sound, (v, done) => {
      applySound(v);
      if (done) void portal.save.personal.set('sound', v).catch(() => undefined);
    });

    // How fast "Walk with me" goes, kept the same way.
    try {
      const saved = await portal.save.personal.get<number>('pace');
      if (typeof saved === 'number' && Number.isFinite(saved)) walker.autoSpeed = Math.max(STROLL.slowest, Math.min(STROLL.fastest, saved));
    } catch {
      // Nothing saved yet: a stroll.
    }
    ui.setPace(walker.autoSpeed, (v, done) => {
      walker.autoSpeed = v;
      if (done) void portal.save.personal.set('pace', v).catch(() => undefined);
    });

    this.ctx = {
      portal,
      renderer,
      camera,
      tier,
      glow,
      lights,
      audio,
      star,
      small,
      walker,
      post,
      sky,
      ui,
      letters: this.letters,
      surface: (kind) => {
        let s = this.surfaces.get(kind);
        if (!s) {
          const glsl = { gravel: GRAVEL, dryGrass: DRY_GRASS, lawn: LAWN, leaves: LEAF_LITTER, snow: SNOW, asphalt: ASPHALT }[kind];
          s = bakeSurface(renderer, glsl, tier === 'low' ? 512 : 1024);
          this.surfaces.set(kind, s);
        }
        return s;
      },
      reducedMotion: portal.reducedMotion,
      restart: () => this.goTo(0),
    };

    portal.progress(0.35, 'Raising the tree');
    ui.loading(0.35);
    this.chapter = await this.build(0);
    // Set the scene (light, sky, fog) now, so the title sits over the real place.
    this.enter(this.chapter, true);
    if (this.chapter.titleView) {
      const view = this.chapter.titleView;
      // Half the width of the view, as an angle.
      const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
      walker.yaw = view.leftOf === undefined ? view.yaw : Math.min(view.yaw, view.leftOf - half - 0.03);
      walker.pitch = view.pitch;
    }
    portal.progress(0.75, 'Waiting for dark');
    ui.loading(0.75);
    await renderer.compileAsync(this.chapter.scene, camera);

    // The graphics context can be lost (a phone switching apps, a driver starting over). three brings
    // back everything it was given; what was painted here once has to be painted again.
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      for (const s of this.surfaces.values()) s.bake();
    });

    // Input: taps touch things; E / Enter / gamepad A touch what's in the middle of the view.
    walker.onTap = (x, y) => this.tap(x, y);
    walker.onHover = (x, y) => {
      const action = this.pickAt(x, y);
      renderer.domElement.style.cursor = action ? 'pointer' : '';
    };
    addEventListener('keydown', (e) => {
      if (!this.begun || e.repeat || ui.modal) return;
      if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') {
        // (not while typing, nor pressing a button)
        if ((e.target as HTMLElement)?.closest?.('button, input, textarea, [contenteditable]')) return;
        this.tap(innerWidth / 2, innerHeight / 2);
      }
    });
    // Footsteps: left, right, left… each a touch to its side, and never quite the same.
    let foot = 1;
    walker.onStep = () => {
      if (!this.chapter) return;
      foot = -foot;
      void audio.sfx(this.chapter.steps, { volume: 0.24, rate: 0.96 + Math.random() * 0.08, pan: foot * 0.14, send: 'sfx' });
    };
    ui.walkButton.addEventListener('click', () => {
      walker.auto = !walker.auto;
      ui.setWalking(walker.auto);
      // A soft tick to start walking, a touch lower to stop.
      void audio.sfx('ui-tap', { send: 'ui', volume: 0.4, rate: walker.auto ? 1 : 0.9 });
    });
    portal.onExit(() => {
      void portal.save.personal.set('progress', this.progress).catch(() => undefined);
    });

    // How sharply everything is drawn follows how long frames take, but not the ones that had a new page to
    // take in: drawing the rest more softly wouldn't make those any shorter.
    const { resolution } = this.stage;
    const judge = resolution.frame.bind(resolution);
    resolution.frame = (ms, now) => {
      const skip = handed.over;
      handed.over = false;
      return !skip && judge(ms, now);
    };

    let padA = false;
    this.stage.loop((dt) => {
      const pads = portal.input.gamepads();
      const a = pads.some((p) => (p.buttons[0] ?? 0) > 0.5);
      if (a && !padA && this.begun && !ui.modal) this.tap(innerWidth / 2, innerHeight / 2);
      padA = a;
      this.frame(dt);
    });
    portal.progress(1, 'Ready');
    ui.loading(1);
    portal.ready();
    // Let the world draw itself a few times behind the title's cover (shaders compiled, the
    // evening's light settled) before it's seen: no flashes while it wakes.
    for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r));
    await new Promise((r) => setTimeout(r, 250));

    // While developing: ?at=<metres> starts straight away at that point of the first chapter,
    // ?chapter=<n> at another chapter, and window.ys gives scripts the engine.
    if (import.meta.env.DEV) {
      const q = new URLSearchParams(location.search);
      (window as unknown as { ys: unknown }).ys = this;
      if (q.has('at') || q.has('chapter')) {
        const n = Number(q.get('chapter') ?? 0);
        if (n > 0) {
          this.chapter.dispose();
          this.chapter = await this.build(n);
          this.index = n;
          this.enter(this.chapter, true);
        }
        ui.dropTitle();
        this.begin();
        const at = Number(q.get('at') ?? 0);
        if (at > 0) walker.setPath(this.chapter.path, at);
        return;
      }
    }

    // The title theme plays over the title: straight away if sound may already play, otherwise
    // from the first tap (made inside the tap itself, so every browser lets it start).
    await ui.showTitle({
      soundReady: portal.audio.context.state === 'running',
      onSound: () => {
        void portal.audio.context.resume();
        this.ctx.audio.start();
        void this.ctx.audio.setScene('title', null, 1.5);
        // the passage that carries the title into the walk, ready before "Begin" is tapped
        this.ctx.audio.preload('', [passageFor(this.index)]);
      },
      onBegin: () => void portal.audio.context.resume(),
    });
    this.begin();
  }

  private begin() {
    const { ui, audio, walker, portal } = this.ctx;
    if (portal.viewport.touch) portal.input.showTouchControls(true);
    audio.start();
    this.begun = true;
    walker.awake = true;
    // From the title theme into the walk the way every chapter is entered: the passage into the first chapter
    // swells over the title (which steps back under it) and resolves into the chapter's key, and the chapter's
    // music begins on that downbeat; the night's sounds come in at once.
    const music = this.chapter?.music ?? null;
    const ambience = this.chapter?.ambience ?? null;
    // (Into the first chapter there's no passage: its music is in the title's key and tempo, and grows out of it.)
    if (audio.currentMusic === 'title' && music && audio.manifest?.sfx[passageFor(this.index)]) {
      void audio.setScene('title', ambience, 3);
      void audio.passage(passageFor(this.index), PASSAGE_DOWNBEAT);
      setTimeout(() => void audio.setScene(music, ambience, 2.5), (PASSAGE_DOWNBEAT - 0.4) * 1000);
    } else {
      void audio.setScene(music, ambience, 3);
    }
    ui.showControls();
    // From the view behind the title round to where the walk begins (at once, for reduced motion).
    if (this.chapter?.titleView) walker.glideTo(this.chapter.startYaw ?? walker.yaw, 0.04, this.ctx.reducedMotion ? 0.01 : 4.5);
    const info = CHAPTERS[this.index];
    if (info) setTimeout(() => ui.chapterCard(info.numeral, info.name, info.subtitle), 600);
    setTimeout(
      () =>
        ui.showHint(
          portal.viewport.touch
            ? 'Drag to look around · walk with the stick'
            : 'W A S D to walk · drag to look around',
          10,
        ),
      5200,
    );
    this.refreshMenu();
    walker.auto = false;
  }

  private async build(index: number): Promise<Chapter> {
    const info = CHAPTERS[index];
    if (!info) throw new Error(`No chapter ${index}`);
    const mod = await info.load();
    return mod.build(this.ctx);
  }

  /** Puts the shared things (sky, Star, lights) into a chapter's scene and starts there. */
  private enter(chapter: Chapter, run: boolean) {
    const { sky, star, lights, walker, audio } = this.ctx;
    setCurrentTerrain(chapter.terrain ?? null);
    if (chapter.terrain) {
      shared.uTerrain.value = chapter.terrain.texture;
      shared.uTerrainBounds.value.copy(chapter.terrain.bounds);
    } else {
      // (level, and not the last chapter's hills)
      shared.uTerrain.value = flat;
      shared.uTerrainBounds.value.set(-1e5, -1e5, 2e5, 2e5);
    }
    chapter.scene.add(sky.mesh, star.group, star.trail, this.ctx.small.mesh);
    this.ctx.small.awake = 0;
    star.hush = 0;
    this.visit = { in: 30 + Math.random() * 25, t: -1, agility: 0 };
    this.ctx.small.to = null;
    this.ctx.small.settle();
    this.glimmers?.dispose();
    this.glimmers = null;
    if (chapter.glimmers) {
      const g = chapter.glimmers;
      this.glimmers = new Glimmers(this.ctx.tier === 'low' ? { ...g, count: Math.ceil(g.count / 2) } : g);
      chapter.scene.add(this.glimmers.points);
    }
    lights.attach(chapter.scene);
    walker.solids = chapter.solids ?? [];
    walker.held = false;
    walker.carried = null;
    walker.roll = 0;
    walker.seated = false;
    walker.setPath(chapter.path, 0);
    if (chapter.startYaw !== undefined) walker.yaw = chapter.startYaw;
    walker.autoTarget = null;
    // The passage on to the next chapter, ready before it's needed (it lands on a beat).
    if (CHAPTERS[this.index + 1]) audio.preload('', [passageFor(this.index + 1)]);
    if (run) chapter.enter();
  }

  private pickAt(x: number, y: number) {
    if (!this.chapter || !this.begun || this.transition) return null;
    const ndc = new Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.stage.camera);
    return this.chapter.pick(this.raycaster.ray);
  }

  private tap(x: number, y: number) {
    const action = this.pickAt(x, y);
    action?.();
  }

  private refreshMenu() {
    this.ctx.ui.setChapters(
      CHAPTERS.map((c, i) => ({
        numeral: c.numeral,
        name: c.name,
        reached: i <= this.progress.reached,
        go: () => this.goTo(i),
      })),
    );
  }

  private goTo(index: number) {
    if (this.transition || index === this.index) return;
    this.next = this.build(index);
    this.transition = { t: 0, phase: 'out', target: index };
    // Whatever the chapter you're leaving was offering goes with it.
    this.ctx.ui.clearOffers();
    // The passage: a bar that swells to the moment the next chapter appears, in its key (into the
    // last chapter, a farewell of its own). It's music, so it plays with the music; the music you're leaving steps back to let it through.
    const info = CHAPTERS[index];
    if (info) this.ctx.ui.sketch(info.id);
    if (info) void this.ctx.audio.passage(passageFor(index), PASSAGE_DOWNBEAT);
    // The next chapter's music waits for the passage's downbeat, and begins on it.
    void this.next.then((c) => this.ctx.audio.setScene(c.music, c.ambience, 3.5));
    // A cue playing out (the finale, walking again from the end of the night) leaves as the passage comes in.
    this.ctx.audio.stopCues(2.4);
  }

  private frame(dt: number) {
    const { renderer, camera } = this.stage;
    const { walker, star, glow, lights, sky, audio, post, ui } = this.ctx;
    this.time += dt;
    shared.uYsTime.value = this.time;

    if (this.begun) {
      walker.update(dt);
      if (!this.moved && walker.pace > 0.3) {
        this.moved = true;
        setTimeout(() => ui.hideHint(), 2500);
      }
      ui.setWalking(walker.auto);
    } else {
      // Before the walk: stand at the entrance, breathing.
      walker.update(0);
    }
    this.chapter?.update(dt, this.time);
    this.checkOnTheSmallOne(dt);
    // Asleep beside you, from the first step to the last.
    const { small } = this.ctx;
    small.presence += ((this.begun && !walker.held ? 1 : small.to ? 1 : 0) - small.presence) * (1 - Math.exp(-dt * 0.9));
    small.update(dt);
    glow.moving.push(small.glow);

    // Chapter's end: fade into the fog, swap, fade back.
    if (this.chapter && !this.transition && this.begun && this.chapter.finished() && this.index < CHAPTERS.length - 1) {
      this.goTo(this.index + 1);
    }
    if (this.transition) this.stepTransition(dt);

    const forward = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const pixelScale = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    star.update(dt, pixelScale);
    this.glimmers?.update(pixelScale);
    lights.update(dt, camera.position, forward);
    glow.render(renderer);
    sky.update(camera.position);
    this.aimShafts(camera, forward);
    audio.update(camera);
    if (this.chapter) post.render(this.chapter.scene, camera, this.time);
  }

  /**
   * Now and then, wherever it's got to, the Star runs all the way back: it dims itself, leans in over the
   * small light to see that it's still asleep, and tears off again.
   */
  private checkOnTheSmallOne(dt: number) {
    const { star, small, walker, ui } = this.ctx;
    const v = this.visit;
    if (v.t < 0) {
      v.in -= dt;
      if (v.in > 0 || this.index < 1 || this.index > 6 || this.transition || !this.begun) return;
      const far = star.group.position.distanceTo(small.position);
      if (this.chapter?.engaged || star.led || star.presence < 0.95 || walker.held || walker.carried || walker.pace < 0.3 || small.awake > 0 || far < 3.5 || far > 17 || ui.busy) return;
      v.t = 0;
      v.agility = star.agility;
      if (!this.checked) ui.say('Every so often it comes all the way back, just to look.', 4.5);
      this.checked = true;
    }
    v.t += dt;
    const over = v.t > 3.6 || star.led || walker.held || !!walker.carried || !!this.transition;
    const p = small.position;
    // (a little ahead of it, or it would hang behind as you walk)
    star.agility = 3.8;
    const ahead = (2 * walker.pace) / star.agility;
    star.target.set(p.x - Math.sin(walker.yaw) * ahead, p.y - heightAt(p.x, p.z) + 0.24, p.z - Math.cos(walker.yaw) * ahead);
    star.excitement = 0;
    const near = Math.max(0, Math.min(1, (v.t - 0.5) / 0.6));
    const leave = Math.max(0, Math.min(1, (v.t - 3) / 0.4));
    star.hush = near * (1 - leave);
    if (v.t > 1.7 && v.t - dt <= 1.7) small.startle(0.55);
    if (over) {
      star.hush = 0;
      star.agility = v.agility;
      this.visit = { in: 80 + Math.random() * 50, t: -1, agility: 0 };
    }
  }

  /** Where the low sun is on the screen, and how strongly its shafts show (none once it's set). */
  private aimShafts(camera: PerspectiveCamera, forward: Vector3) {
    const { sky, post } = this.ctx;
    const s = sky.state;
    const facing = forward.dot(s.sunDir);
    camera.updateMatrixWorld();
    const p = this.sunPoint.copy(s.sunDir).multiplyScalar(100).add(camera.position).project(camera);
    post.sun.screen.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
    // Fades as the sun leaves the view (it can be a little way off the edge and still shine in).
    const off = Math.max(Math.abs(p.x), Math.abs(p.y));
    const inView = facing > 0 ? 1 - Math.min(1, Math.max(0, (off - 1.1) / 0.8)) : 0;
    const up = Math.min(1, Math.max(0, s.sunDir.y * 12 + 1));
    post.sun.strength = Math.min(1, s.sunGlow) * inView * up * Math.min(1, facing * 3) * 0.6;
    // Half-way to white: the sky the shafts gather is already the sun's colour.
    post.sun.color.copy(s.sunColor).lerp(this.white, 0.5);
  }

  private stepTransition(dt: number) {
    const tr = this.transition as NonNullable<typeof this.transition>;
    const { post, audio, ui } = this.ctx;
    const OUT = 2.6;
    const IN = 3.2;
    tr.t += dt;
    if (tr.phase === 'out') {
      const k = Math.min(1, tr.t / OUT);
      post.fade = k * k * (3 - 2 * k);
      post.fadeColor.copy(shared.uFogColor.value).multiplyScalar(1.6).add(new Color(0.02, 0.015, 0.02));
      if (k >= 1 && this.next) {
        const next = this.next;
        this.next = null;
        void next.then(async (chapter) => {
          const old = this.chapter;
          this.chapter = chapter;
          this.index = tr.target;
          this.enter(chapter, true);
          await this.stage.renderer.compileAsync(chapter.scene, this.stage.camera);
          old?.dispose();
          ui.clearOffers();
          ui.sketchDone();
          tr.phase = 'in';
          tr.t = 0;
          void audio.setScene(chapter.music, chapter.ambience, 3.5);
          const info = CHAPTERS[this.index];
          if (info) ui.chapterCard(info.numeral, info.name, info.subtitle);
          if (this.index > this.progress.reached) {
            this.progress.reached = this.index;
            void this.portal.save.personal.set('progress', this.progress).catch(() => undefined);
          }
          this.refreshMenu();
        });
      }
    } else {
      const k = Math.min(1, tr.t / IN);
      post.fade = 1 - k * k * (3 - 2 * k);
      if (k >= 1) {
        post.fade = 0;
        this.transition = null;
      }
    }
  }
}
