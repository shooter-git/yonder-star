import type { Portal } from '@allthespaces/portal';
import type { PerspectiveCamera, Ray, Scene, WebGLRenderer } from 'three';
import type { AudioDirector } from '../engine/audio.ts';
import type { GlimmerOptions } from '../engine/glimmers.ts';
import type { GlowField } from '../engine/glowfield.ts';
import type { LightPool } from '../engine/lights.ts';
import type { Post } from '../engine/post.ts';
import type { Path, Walker } from '../engine/rig.ts';
import type { Sky } from '../engine/sky.ts';
import type { SmallLight } from '../engine/smallLight.ts';
import type { Star } from '../engine/star.ts';
import type { SurfaceMaps } from '../engine/texgen.ts';
import type { Terrain } from '../engine/terrain.ts';
import type { Letters } from '../engine/letters.ts';
import type { UI } from '../engine/ui.ts';

export type Tier = 'low' | 'mid' | 'high';
export type SurfaceKind = 'gravel' | 'dryGrass' | 'lawn' | 'leaves' | 'snow' | 'asphalt';

/** What a chapter can use from the engine. */
export interface ChapterContext {
  portal: Portal;
  renderer: WebGLRenderer;
  camera: PerspectiveCamera;
  tier: Tier;
  glow: GlowField;
  lights: LightPool;
  audio: AudioDirector;
  star: Star;
  walker: Walker;
  /** Somebody very small, asleep beside you. */
  small: SmallLight;
  post: Post;
  sky: Sky;
  ui: UI;
  /** The letters you've posted. */
  letters: Letters;
  /** Baked ground textures (made once, shared between chapters). */
  surface(kind: SurfaceKind): SurfaceMaps;
  reducedMotion: boolean;
  /** Back to the beginning of the night. */
  restart: () => void;
}

/** What happens when someone taps something. */
export type TapAction = () => void;

export interface Chapter {
  readonly scene: Scene;
  readonly path: Path;
  /** Which way you face when you arrive (radians); along the path if left out. */
  readonly startYaw?: number;
  /**
   * The view behind the opening title (the first chapter only): which way you look and how far
   * up, before the view turns to `startYaw` as the walk begins. `leftOf`, if given, is a heading
   * kept just out of sight past the left edge, however wide the screen (the view turns right
   * from `yaw` as far as it needs to).
   */
  readonly titleView?: { yaw: number; pitch: number; leftOf?: number };
  /** Round things you walk around rather than through (trunks, posts). */
  readonly solids?: { x: number; z: number; r: number }[];
  /** The lie of the land (gentle rises and dips); flat if left out. */
  readonly terrain?: Terrain;
  /** Little lights in the air all around (sparks, glitter), if any. */
  readonly glimmers?: GlimmerOptions;
  /** Music and ambience keys in the audio manifest. */
  readonly music: string;
  readonly ambience: string;
  /** Footstep sounds (sfx key). */
  readonly steps: string;
  /** Called when you arrive (the picture is still faded; it clears over the next seconds). */
  enter(): void;
  update(dt: number, time: number): void;
  /** True while the Star has something to do here, and shouldn't come back just to look at you. */
  readonly engaged?: boolean;
  /** What tapping along this ray would do, if anything. */
  pick(ray: Ray): TapAction | null;
  /** Jumps to a named moment (while developing only). */
  cue?(moment: string): void;
  /** True once the chapter is over and the next can begin. */
  finished(): boolean;
  dispose(): void;
}

export interface ChapterInfo {
  id: string;
  numeral: string;
  name: string;
  subtitle: string;
  load: () => Promise<{ build: (ctx: ChapterContext) => Promise<Chapter> }>;
}
