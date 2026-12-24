import { SOUND_DEFAULTS } from './audio.ts';
import { keepInView, letterCard, sealLetter } from './letterCard.ts';
import { STROLL, wholeWalk } from './rig.ts';
import { version } from '../version.ts';

/** The settings' two sound levels, 0-100 (SLIDER_DEFAULT is the mix as made). */
export type SoundSettings = {
  music: number;
  sounds: number;
};

/** How fast "Walk with me" goes, in words, by its pace (m/s): each up to here. */
const PACES: [number, string][] = [
  [0.65, 'Dawdling'],
  [0.85, 'Ambling'],
  [1.15, 'Strolling'],
  [1.4, 'Walking'],
  [9, 'Striding out'],
];

type ChapterEntry = { numeral: string; name: string; reached: boolean; go: () => void };

/**
 * Everything drawn over the world: the title, chapter cards, story lines, hints and the two
 * controls (walk with me, chapters). The app's own menu button lives in the top-left corner,
 * so nothing goes there. The chapters menu also holds the settings (the walk's pace, the sound levels).
 */
const TITLE_HEADING = `
        <p class="ys-kicker">One December night, a mile of lights</p>
        <h1><span class="ys-name">Yonder Star</span><span class="ys-name-glow" aria-hidden="true">Yonder Star</span></h1>
        <div class="ys-flourish" aria-hidden="true"><i></i></div>`;

/**
 * A few lights drifting down through the title, as if shaken off a string: each a soft dot on its
 * own slow path (transform and opacity only, so the browser moves them without redrawing anything).
 */
function motes(count: number): string {
  let html = '';
  for (let i = 0; i < count; i++) {
    const x = (5 + ((i * 61) % 90) + Math.random() * 6).toFixed(1);
    const drift = ((Math.random() - 0.5) * 18).toFixed(1);
    const size = (2 + Math.random() * 2.6).toFixed(1);
    const dur = (9 + Math.random() * 9).toFixed(1);
    const delay = (-Math.random() * 18).toFixed(1);
    html += `<i style="--x:${x}%;--drift:${drift}vw;--size:${size}px;--dur:${dur}s;--delay:${delay}s"></i>`;
  }
  return `<div class="ys-motes" aria-hidden="true">${html}</div>`;
}

export class UI {
  readonly root = document.createElement('div');
  private readonly title = document.createElement('div');
  private readonly card = document.createElement('div');
  private readonly line = document.createElement('p');
  private readonly hint = document.createElement('p');
  private readonly controls = document.createElement('div');
  readonly walkButton = document.createElement('button');
  private readonly offers = new Set<HTMLButtonElement>();
  private waiting: { text: string; seconds: number } | null = null;
  readonly menuButton = document.createElement('button');
  private idleWatched = false;
  private readonly menu = document.createElement('div');
  private chapters: ChapterEntry[] = [];
  private sound: SoundSettings = { ...SOUND_DEFAULTS };
  private soundChanged: ((v: SoundSettings, done: boolean) => void) | null = null;
  private pace = STROLL.usual;
  private paceChanged: ((metresPerSecond: number, done: boolean) => void) | null = null;
  private settingsOpen = false;
  /** The end of the night's card, while it's up. */
  private endingCard: HTMLElement | null = null;
  private endingDone: (() => void) | null = null;
  private lineTimer = 0;
  /** When the line showing could have been read, and what's waiting to be said after it. */
  private readBy = 0;
  private nextLines: { text: string; seconds: number }[] = [];
  private turnTimer = 0;
  private cardTimer = 0;
  private hintTimer = 0;

  constructor(touch: boolean) {
    this.root.className = 'ys-ui';
    this.title.className = 'ys-title';
    this.card.className = 'ys-card';
    this.line.className = 'ys-line';
    this.hint.className = 'ys-hint';
    this.controls.className = 'ys-controls';
    this.menu.className = 'ys-menu';
    this.menu.hidden = true;

    this.walkButton.type = 'button';
    this.walkButton.className = 'ys-button';
    this.walkButton.setAttribute('aria-pressed', 'false');
    // The label shortens to "Walk" on narrow phones, beside the joystick; its name doesn't.
    this.walkButton.setAttribute('aria-label', 'Walk with me');
    this.walkButton.innerHTML = `<span class="ys-ico" aria-hidden="true">${FOOTSTEPS}</span><span>Walk<span class="ys-walk-more"> with me</span></span>`;
    this.menuButton.type = 'button';
    this.menuButton.className = 'ys-button ys-round';
    this.menuButton.setAttribute('aria-label', 'Chapters');
    this.menuButton.innerHTML = `<span class="ys-ico" aria-hidden="true">${STAR}</span>`;
    this.menuButton.addEventListener('click', () => this.toggleMenu());
    this.controls.append(this.walkButton);
    this.controls.hidden = true;
    this.menuButton.hidden = true;

    this.root.append(this.title, this.card, this.line, this.hint, this.controls, this.menuButton, this.menu);
    document.body.append(this.root);
    this.root.dataset.touch = touch ? '1' : '0';

    // From the very first moment: the title on a solid night, while everything loads behind it.
    // Nothing is seen of the world until it has drawn itself a few times (showTitle lifts it).
    this.title.innerHTML = `
      ${motes(16)}
      <div class="ys-title-inner">${TITLE_HEADING}
        <div class="ys-actions">
          <p class="ys-loading">Untangling the lights…</p>
          <div class="ys-progress" aria-hidden="true"><i></i></div>
        </div>
      </div>`;
    this.title.classList.add('ys-show', 'ys-cover');
  }

  /** How far loading has got (0–1), as a thin line of light filling under the title. */
  loading(fraction: number) {
    const bar = this.title.querySelector<HTMLElement>('.ys-progress i');
    bar?.style.setProperty('transform', `scaleX(${Math.max(0, Math.min(1, fraction)).toFixed(3)})`);
  }

  /** Lifts the title away at once (when a developer starts partway in). */
  dropTitle() {
    // (no longer showing, so the story's lines aren't held back for it)
    this.title.classList.remove('ys-show');
    this.title.remove();
  }

  /**
   * The opening title. If sound can't start yet (most phones need a tap first), it asks for one:
   * that tap calls `onSound` (inside the tap, so the browser lets sound start) and the title theme
   * plays while you look. Then a tap anywhere calls `onBegin` and resolves.
   */
  showTitle(options: { soundReady: boolean; onSound: () => void; onBegin: () => void }): Promise<void> {
    // The heading stays where it is; only what's under it changes.
    const inner = (html: string) => {
      const actions = this.title.querySelector('.ys-actions');
      if (actions) actions.innerHTML = html;
    };
    const ready = () =>
      inner(`
        <button type="button" class="ys-begin">Begin the walk</button>
        <p class="ys-small">Best with headphones</p>`);
    // The night behind the title fades in under it.
    this.title.classList.add('ys-show');
    this.title.classList.remove('ys-cover');
    return new Promise((resolve) => {
      let stage: 'listen' | 'begin' = options.soundReady ? 'begin' : 'listen';
      let since = performance.now();
      if (stage === 'begin') {
        options.onSound();
        ready();
      } else {
        inner(`
        <button type="button" class="ys-begin ys-listen">Tap to hear the night</button>
        <p class="ys-small">Sound on, best with headphones</p>`);
      }
      // A tap anywhere on the title does it (the buttons are there to be found by keyboard too).
      const tap = () => {
        if (performance.now() - since < 450) return;
        if (stage === 'listen') {
          options.onSound();
          stage = 'begin';
          since = performance.now();
          ready();
          (this.title.querySelector('.ys-begin') as HTMLButtonElement | null)?.focus();
          return;
        }
        stage = 'begin';
        this.title.removeEventListener('click', tap);
        options.onBegin();
        this.title.classList.remove('ys-show');
        this.title.classList.add('ys-gone');
        setTimeout(() => this.title.remove(), 1600);
        const waiting = this.waiting;
        this.waiting = null;
        if (waiting) setTimeout(() => this.say(waiting.text, waiting.seconds), 2600);
        resolve();
      };
      since -= 450;
      this.title.addEventListener('click', tap);
    });
  }

  showControls() {
    this.controls.hidden = false;
    this.menuButton.hidden = false;
    if (this.root.dataset.touch === '1') this.fadeWhenIdle();
  }

  /**
   * On touch screens the joystick and the walk button fade almost away after a few seconds with
   * no finger on the screen (html.ys-idle), and come straight back at a touch. A finger resting on
   * the joystick counts as a touch.
   */
  private fadeWhenIdle() {
    if (this.idleWatched) return;
    this.idleWatched = true;
    const html = document.documentElement;
    const down = new Set<number>();
    let timer = 0;
    const rest = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => down.size === 0 && html.classList.add('ys-idle'), IDLE_MS);
    };
    addEventListener('pointerdown', (e) => {
      down.add(e.pointerId);
      html.classList.remove('ys-idle');
      rest();
    }, true);
    const up = (e: PointerEvent) => {
      down.delete(e.pointerId);
      rest();
    };
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', up, true);
    rest();
  }

  /** "I · The Tree and the Field", fading in and out. */
  chapterCard(numeral: string, name: string, subtitle: string) {
    this.card.innerHTML = `<p class="ys-numeral">${numeral}</p><h2>${name}</h2><p class="ys-sub">${subtitle}</p>`;
    this.card.classList.remove('ys-show');
    void this.card.offsetWidth;
    this.card.classList.add('ys-show');
    clearTimeout(this.cardTimer);
    this.cardTimer = window.setTimeout(() => this.card.classList.remove('ys-show'), 5200);
  }

  private drawing: SVGSVGElement | null = null;

  /** The Star draws what it can see from up ahead, in the dark between two chapters, with one wobbly line. */
  sketch(what: string) {
    this.drawing?.remove();
    this.card.classList.remove('ys-show');
    const lines = SKETCHES[what];
    this.drawing = null;
    if (!lines) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 200 200');
    svg.setAttribute('class', 'ys-sketch');
    svg.setAttribute('aria-hidden', 'true');
    // Each line takes its share of the time, one after another, the way a hand would.
    const long = lines.map((d) => d.length);
    const all = long.reduce((a, b) => a + b, 0);
    let at = 0.35;
    svg.innerHTML = lines
      .map((d, i) => {
        const takes = (2 * (long[i] as number)) / all;
        const style = `animation-delay:${at.toFixed(2)}s;animation-duration:${takes.toFixed(2)}s`;
        at += takes;
        return `<path class="ys-glow" pathLength="1" d="${d}" style="${style}"/><path pathLength="1" d="${d}" style="${style}"/>`;
      })
      .join('');
    this.root.append(svg);
    this.drawing = svg;
  }

  /** The drawing falls away as the real thing appears. */
  sketchDone() {
    const svg = this.drawing;
    if (!svg) return;
    this.drawing = null;
    setTimeout(() => svg.classList.add('ys-gone'), 900);
    setTimeout(() => svg.remove(), 3600);
  }

  /** Whether anything is being said or asked just now. */
  get busy() {
    return this.line.classList.contains('ys-show') || this.card.classList.contains('ys-show') || this.offers.size > 0;
  }

  /** A short line of story, for a few seconds. */
  say(text: string, seconds = 5) {
    // Nothing is said over the title: the latest line waits until the walk begins.
    if (this.title.classList.contains('ys-show')) {
      this.waiting = { text, seconds };
      return;
    }
    // However fast you walk, a line stays until it could have been read: the next waits for it (four at most).
    if (this.nextLines.length || (this.line.classList.contains('ys-show') && performance.now() < this.readBy)) {
      this.nextLines.push({ text, seconds });
      if (this.nextLines.length > 4) this.nextLines.shift();
      if (this.nextLines.length === 1) this.turnLine();
      return;
    }
    this.showLine(text, seconds);
  }

  private showLine(text: string, seconds: number) {
    this.line.textContent = text;
    this.line.classList.add('ys-show');
    this.readBy = performance.now() + Math.min(seconds, 0.9 + text.length * 0.045) * 1000;
    clearTimeout(this.lineTimer);
    this.lineTimer = window.setTimeout(() => this.line.classList.remove('ys-show'), seconds * 1000);
  }

  /** Goes on to the line that's waiting, once the one showing could have been read. */
  private turnLine() {
    clearTimeout(this.turnTimer);
    this.turnTimer = window.setTimeout(() => {
      const next = this.nextLines.shift();
      if (next) this.showLine(next.text, next.seconds);
      if (this.nextLines.length) this.turnLine();
    }, Math.max(0, this.readBy - performance.now()));
  }

  /** Takes the line of story away now (something's happening that needs no words). */
  hush() {
    this.waiting = null;
    this.nextLines = [];
    clearTimeout(this.turnTimer);
    clearTimeout(this.lineTimer);
    this.line.classList.remove('ys-show');
  }

  /** How to move, until they've moved. */
  showHint(text: string, seconds = 9) {
    this.hint.textContent = text;
    this.hint.classList.add('ys-show');
    clearTimeout(this.hintTimer);
    this.hintTimer = window.setTimeout(() => this.hideHint(), seconds * 1000);
  }

  hideHint() {
    this.hint.classList.remove('ys-show');
  }

  setWalking(on: boolean) {
    this.walkButton.setAttribute('aria-pressed', on ? 'true' : 'false');
    this.walkButton.classList.toggle('ys-on', on);
  }

  /** The chapters you can return to. */
  setChapters(list: ChapterEntry[]) {
    this.chapters = list;
    this.renderMenu();
  }

  /** The sound levels shown in the settings; `onChange` hears every move (`done` when a slider is let go). */
  setSound(values: SoundSettings, onChange: (v: SoundSettings, done: boolean) => void) {
    this.sound = { ...values };
    this.soundChanged = onChange;
    this.renderMenu();
  }

  /** The pace of "Walk with me" shown in the settings (m/s); `onChange` hears every move (`done` when it's let go). */
  setPace(metresPerSecond: number, onChange: (metresPerSecond: number, done: boolean) => void) {
    this.pace = metresPerSecond;
    this.paceChanged = onChange;
    this.renderMenu();
  }

  private renderMenu() {
    this.menu.innerHTML = '';
    const h = document.createElement('p');
    h.className = 'ys-menu-title';
    h.textContent = 'Chapters';
    this.menu.append(h);
    for (const c of this.chapters) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ys-menu-item';
      b.disabled = !c.reached;
      b.innerHTML = `<span class="ys-menu-num">${c.numeral}</span><span>${c.reached ? c.name : 'Not yet found'}</span>`;
      b.addEventListener('click', () => {
        this.toggleMenu(false);
        c.go();
      });
      this.menu.append(b);
    }
    this.menu.append(this.settings());
  }

  /** The settings: a row that opens the sliders (the walk's pace; the music; the sounds of the world), a reset, and which version this is. */
  private settings(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'ys-settings-wrap';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'ys-menu-item ys-menu-settings';
    open.setAttribute('aria-expanded', this.settingsOpen ? 'true' : 'false');
    open.setAttribute('aria-controls', 'ys-settings');
    open.innerHTML = `<span class="ys-menu-num" aria-hidden="true">${SLIDERS}</span><span>Settings</span>`;
    const panel = document.createElement('div');
    panel.className = 'ys-settings';
    panel.id = 'ys-settings';
    panel.hidden = !this.settingsOpen;
    panel.innerHTML = `
      <p class="ys-settings-title">Walk with me</p>
      <div class="ys-slider">
        <label for="ys-pace">Pace</label>
        <output for="ys-pace"></output>
        <input id="ys-pace" class="ys-range ys-pace" type="range" min="${STROLL.slowest}" max="${STROLL.fastest}" step="0.05"
          aria-describedby="ys-pace-note">
        <small id="ys-pace-note" class="ys-pace-note"><span></span><span class="ys-whole"></span></small>
      </div>
      <p class="ys-settings-title">Sound</p>
      <div class="ys-slider">
        <label for="ys-vol-music">Music</label>
        <output for="ys-vol-music"></output>
        <input id="ys-vol-music" class="ys-range" type="range" min="0" max="100" step="1" data-k="music">
      </div>
      <div class="ys-slider">
        <label for="ys-vol-sounds">Sound effects</label>
        <output for="ys-vol-sounds"></output>
        <input id="ys-vol-sounds" class="ys-range" type="range" min="0" max="100" step="1" data-k="sounds"
          aria-describedby="ys-vol-sounds-note">
        <small id="ys-vol-sounds-note">Wind, footsteps and bells</small>
      </div>
      <button type="button" class="ys-button ys-quiet ys-reset">Back to default</button>
      <p class="ys-version">Yonder Star ${version}</p>`;
    const inputs = [...panel.querySelectorAll<HTMLInputElement>('.ys-range[data-k]')];
    const pace = panel.querySelector('.ys-pace') as HTMLInputElement;
    const show = () => {
      const words = PACES.find(([to]) => this.pace <= to + 1e-6)?.[1] ?? '';
      const mph = `${(this.pace * 2.23694).toFixed(1)} mph`;
      pace.value = String(this.pace);
      pace.style.setProperty('--fill', `${((this.pace - STROLL.slowest) / (STROLL.fastest - STROLL.slowest)) * 100}%`);
      const minutes = Math.round(wholeWalk(this.pace));
      pace.setAttribute('aria-valuetext', `${words}, ${mph}, the whole walk takes about ${minutes} minutes`);
      (pace.parentElement?.querySelector('output') as HTMLOutputElement).textContent = words;
      const [speed, time] = panel.querySelectorAll<HTMLElement>('.ys-pace-note span');
      if (speed) speed.textContent = `About ${mph}`;
      if (time) time.textContent = `Whole walk: about ${minutes} min`;
      for (const r of inputs) {
        const v = this.sound[r.dataset.k as keyof SoundSettings];
        r.value = String(v);
        r.style.setProperty('--fill', `${v}%`);
        r.setAttribute('aria-valuetext', `${v} percent`);
        (r.parentElement?.querySelector('output') as HTMLOutputElement).textContent = String(v);
      }
    };
    show();
    for (const r of inputs) {
      const k = r.dataset.k as keyof SoundSettings;
      r.addEventListener('input', () => {
        this.sound[k] = Number(r.value);
        show();
        this.soundChanged?.({ ...this.sound }, false);
      });
      r.addEventListener('change', () => this.soundChanged?.({ ...this.sound }, true));
    }
    pace.addEventListener('input', () => {
      this.pace = Number(pace.value);
      show();
      this.paceChanged?.(this.pace, false);
    });
    pace.addEventListener('change', () => this.paceChanged?.(this.pace, true));
    (panel.querySelector('.ys-reset') as HTMLButtonElement).addEventListener('click', () => {
      this.sound = { ...SOUND_DEFAULTS };
      this.pace = STROLL.usual;
      show();
      this.paceChanged?.(this.pace, true);
      this.soundChanged?.({ ...this.sound }, true);
    });
    open.addEventListener('click', () => {
      this.settingsOpen = !this.settingsOpen;
      panel.hidden = !this.settingsOpen;
      open.setAttribute('aria-expanded', this.settingsOpen ? 'true' : 'false');
      if (this.settingsOpen) panel.scrollIntoView({ block: 'nearest' });
    });
    wrap.append(open, panel);
    return wrap;
  }

  /** Whether a card is up that the world shouldn't be touched through (the end of the night). */
  get modal(): boolean {
    return this.endingCard !== null || this.sheet !== null;
  }

  private sheet: HTMLElement | null = null;

  /**
   * A sheet of paper to write a letter on, standing in its envelope (letterCard.ts). `onPost` gets what was
   * written, once it's folded, sealed and on its way; Escape, "Not tonight" or an empty sheet put it away.
   * While it's up the walk waits. `still`: no folding, for whoever asked for less motion.
   */
  letter(options: { longest: number; still?: boolean; onPost: (text: string) => void; onLeave?: () => void }) {
    if (this.sheet) return;
    this.toggleMenu(false);
    const card = document.createElement('form');
    card.className = 'ys-sheet';
    card.tabIndex = -1;
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'ys-sheet-name');
    card.innerHTML = letterCard(options.longest);
    const text = card.querySelector('textarea') as HTMLTextAreaElement;
    const room = card.querySelector('.ys-paper-room') as HTMLElement;
    const letGo = keepInView(card);
    let sealed = false;
    const close = () => {
      if (this.sheet !== card) return false;
      this.sheet = null;
      letGo();
      document.removeEventListener('keydown', onKey, true);
      document.documentElement.classList.remove('ys-writing');
      card.classList.remove('ys-show');
      setTimeout(() => card.remove(), 500);
      return true;
    };
    const leave = () => !sealed && close() && options.onLeave?.();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        leave();
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        card.requestSubmit();
      } else if (e.key === 'Tab') {
        // The sheet keeps the focus while it's up.
        const all = [...card.querySelectorAll<HTMLElement>('#ys-sheet-text, button')];
        const i = all.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        all[(i < 0 ? (e.shiftKey ? all.length - 1 : 0) : i + (e.shiftKey ? all.length - 1 : 1)) % all.length]?.focus();
      }
    };
    // The wax warms up once there's something to seal; near the foot of the page, it says how much room is left.
    const wrote = () => {
      card.classList.toggle('ys-wrote', text.value.trim() !== '');
      const left = options.longest - text.value.length;
      room.textContent = left > 40 ? '' : left > 0 ? `room for ${left} more` : 'that’s the whole page';
    };
    text.addEventListener('input', wrote);
    card.addEventListener('submit', (e) => {
      e.preventDefault();
      if (sealed) return;
      const said = text.value.trim();
      if (!said) return void text.focus();
      sealed = true;
      text.readOnly = true;
      (document.activeElement as HTMLElement | null)?.blur();
      const wait = options.still ? 0 : sealLetter(card);
      setTimeout(() => close() && options.onPost(said), wait);
    });
    (card.querySelector('[data-a="leave"]') as HTMLButtonElement).addEventListener('click', leave);
    (card.querySelector('.ys-paper') as HTMLElement).addEventListener('click', () => !sealed && text.focus());
    this.root.append(card);
    this.sheet = card;
    document.documentElement.classList.add('ys-writing');
    document.addEventListener('keydown', onKey, true);
    void card.offsetWidth;
    card.classList.add('ys-show');
    // On a phone, the whole letter first: its keyboard comes up when the paper's touched.
    if (matchMedia('(pointer: coarse)').matches) card.focus({ preventScroll: true });
    else text.focus({ preventScroll: true });
  }

  /**
   * A soft call to action floating low in the frame (e.g. "Take its hands"). `aside`: small, at the very
   * foot of it, for when there's something to look at. Returns a remover.
   */
  offer(label: string, onClick: () => void, aside = false): () => void {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = aside ? 'ys-button ys-offer ys-aside' : 'ys-button ys-offer';
    b.textContent = label;
    b.addEventListener('click', onClick);
    this.root.append(b);
    this.offers.add(b);
    return () => {
      b.remove();
      this.offers.delete(b);
    };
  }

  /** Several things you could do next, side by side: pressing one is choosing it. */
  choose(options: { label: string; onClick: () => void }[]): () => void {
    const row = document.createElement('div');
    row.className = 'ys-choose';
    const buttons = options.map(({ label, onClick }) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ys-button';
      b.textContent = label;
      b.addEventListener('click', onClick);
      this.offers.add(b);
      return b;
    });
    row.append(...buttons);
    this.root.append(row);
    return () => {
      row.remove();
      for (const b of buttons) this.offers.delete(b);
    };
  }

  /** Takes down every offer (a chapter's offers end with it). */
  clearOffers() {
    for (const row of this.root.querySelectorAll('.ys-choose')) row.remove();
    for (const b of this.offers) b.remove();
    this.offers.clear();
  }

  /**
   * The end of the night: the title again, over the world, with two choices. There's only ever one
   * (asking again while it's up changes nothing). It fades in, and its buttons wake only once they've
   * arrived, so a tap already on its way can't choose for you; meanwhile the walking controls, the
   * chapters button and the story lines step aside. Escape is "Stay a while".
   */
  ending(choices: { onStay: () => void; onAgain: () => void }) {
    if (this.endingCard) return;
    this.toggleMenu(false);
    const card = document.createElement('div');
    card.className = 'ys-title ys-ending';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'ys-ending-name');
    card.setAttribute('aria-describedby', 'ys-ending-words');
    card.tabIndex = -1;
    card.innerHTML = `
      ${motes(12)}
      <div class="ys-title-inner">
        <p class="ys-kicker">and every light found its way home</p>
        <h1 id="ys-ending-name"><span class="ys-name">Yonder Star</span><span class="ys-name-glow" aria-hidden="true">Yonder Star</span></h1>
        <div class="ys-flourish" aria-hidden="true"><i></i></div>
        <p class="ys-small" id="ys-ending-words">Thank you for walking with us tonight.</p>
        <div class="ys-ending-choices">
          <button type="button" class="ys-begin ys-begin-quiet" data-a="stay">Stay a while</button>
          <button type="button" class="ys-begin" data-a="again">Walk again</button>
        </div>
      </div>`;
    const row = card.querySelector('.ys-ending-choices') as HTMLElement;
    row.inert = true;
    const html = document.documentElement;
    let wake = 0;
    const close = () => {
      if (this.endingCard !== card) return false;
      this.endingCard = null;
      this.endingDone = null;
      clearTimeout(wake);
      document.removeEventListener('keydown', onKey, true);
      row.inert = true;
      html.classList.remove('ys-ending-open');
      card.classList.remove('ys-show');
      card.classList.add('ys-gone');
      setTimeout(() => card.remove(), 1600);
      return true;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !row.inert && close()) {
        e.preventDefault();
        choices.onStay();
      }
    };
    (card.querySelector('[data-a="stay"]') as HTMLButtonElement).addEventListener('click', () => close() && choices.onStay());
    (card.querySelector('[data-a="again"]') as HTMLButtonElement).addEventListener('click', () => close() && choices.onAgain());
    this.root.append(card);
    this.endingCard = card;
    this.endingDone = () => {
      close();
      card.remove();
    };
    html.classList.add('ys-ending-open');
    document.addEventListener('keydown', onKey, true);
    // Fade in from nothing (the class after a first layout, so the transition runs).
    void card.offsetWidth;
    card.classList.add('ys-show');
    card.focus({ preventScroll: true });
    wake = window.setTimeout(() => {
      row.inert = false;
    }, ENDING_WAKE_MS);
  }

  /** Takes the end of the night's card away at once (the chapter it belongs to is leaving). */
  closeEnding() {
    this.endingDone?.();
  }

  toggleMenu(show = this.menu.hidden) {
    this.menu.hidden = !show;
    document.documentElement.classList.toggle('ys-menu-open', !this.menu.hidden);
    this.menuButton.setAttribute('aria-expanded', show ? 'true' : 'false');
  }
}

/** What the Star draws on the way into each chapter. */
const SKETCHES: Record<string, string[]> = {
  tree: ['M100 28 C88 70 66 120 44 168 C80 176 122 175 157 167 C134 122 113 74 100 28', 'M84 66 C94 74 108 73 116 64 M70 102 C88 114 113 112 131 100 M56 140 C82 153 120 152 145 138', 'M100 12 L104 23 L115 24 L106 31 L109 42 L100 35 L91 42 L94 31 L85 24 L96 23 Z'],
  gate: ['M42 172 C41 140 43 112 42 84 C58 34 141 32 158 85 C157 114 159 142 157 173', 'M58 172 C57 142 60 116 59 92 C73 56 127 55 141 93 C140 118 142 144 140 172', 'M100 20 L104 31 L116 32 L107 39 L110 51 L100 44 L90 51 L93 39 L84 32 L96 31 Z'],
  candy: ['M88 178 C89 142 87 108 88 74 C90 30 150 32 147 78 L130 79 C131 56 105 54 105 78 C104 112 106 144 104 178 C99 180 93 180 88 178', 'M88 160 L105 146 M88 134 L105 120 M88 108 L105 94 M89 80 L105 72 M100 48 L111 60 M128 42 L124 58 M145 62 L131 70'],
  trees: ['M94 178 C98 150 95 128 97 108 C86 92 66 86 50 66 M97 108 C106 88 128 84 148 62 M96 124 C80 112 58 112 40 104 M98 118 C118 106 142 108 162 98 M98 96 C99 74 94 52 101 28', 'M66 80 C62 66 66 52 60 42 M126 82 C132 68 128 56 138 42 M98 66 C88 56 82 46 80 34 M99 60 C110 52 116 42 120 30 M106 178 C103 150 107 130 104 112'],
  pole: ['M100 82 C94 74 92 66 88 58 L92 72 M100 82 C106 74 108 66 112 58 L108 72', 'M100 78 C112 78 118 90 114 102 C130 84 152 74 186 70 C176 84 176 96 180 112 C168 106 158 110 154 122 C144 112 132 114 126 128 C116 122 106 128 100 142 C94 128 84 122 74 128 C68 114 56 112 46 122 C42 110 32 106 20 112 C24 96 24 84 14 70 C48 74 70 84 86 102 C82 90 88 78 100 78'],
  wheel: ['M100 28 C140 27 168 58 167 96 C166 134 136 160 99 160 C62 159 33 132 34 94 C35 58 64 29 100 28', 'M100 94 L100 28 M100 94 L147 48 M100 94 L167 96 M100 94 L146 142 M100 94 L99 160 M100 94 L54 141 M100 94 L34 94 M100 94 L53 47', 'M100 94 L72 184 M100 94 L129 184 M60 184 L142 184'],
  stars: ['M100 22 L119 76 L177 78 L131 113 L147 169 L100 136 L53 169 L69 113 L23 78 L81 76 Z', 'M100 62 L109 88 L137 89 L115 106 L123 133 L100 117 L77 133 L85 106 L63 89 L91 88 Z'],
  lanterns: ['M62 66 C64 102 60 138 64 174 C88 178 114 178 137 173 C140 138 136 102 139 65', 'M62 66 L72 58 L82 67 L92 58 L102 67 L112 58 L122 66 L131 57 L139 65', 'M101 158 C84 146 88 128 100 108 C112 126 118 144 101 158 M101 154 C96 146 97 138 101 130'],
};

/** How long the joystick and the walk button stay clear after the last touch. */
const IDLE_MS = 4000;
/** How long after the end of the night's card appears its buttons can be pressed: they're well on their way in by then, and a tap that was already coming has landed. */
const ENDING_WAKE_MS = 1000;

const FOOTSTEPS = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><ellipse cx="8" cy="7" rx="2.6" ry="4"/><ellipse cx="8.2" cy="14.6" rx="1.9" ry="1.6"/><ellipse cx="16" cy="11" rx="2.6" ry="4"/><ellipse cx="16.2" cy="18.6" rx="1.9" ry="1.6"/></svg>`;
const SLIDERS = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>`;
const STAR = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 3.2l2.5 5.7 6.2.6-4.7 4.1 1.4 6.1L12 16.5l-5.4 3.2L8 13.6 3.3 9.5l6.2-.6z"/></svg>`;
