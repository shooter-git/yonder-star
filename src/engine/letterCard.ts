/**
 * The letter you can write at the North Pole: a sheet of paper standing in its envelope, with a wax seal
 * for a button. Posting it folds the sheet, tucks it in, turns the flap down and presses the seal; then the
 * world takes over and flies it to the mailbox.
 */

const RED = '#b3231f';

/** A postage stamp's edge, bitten all the way round: `across` and `down` bites. */
function perforated(across: number, down: number): string {
  const side = (n: number, h: string, arc: string) => Array.from({ length: n }, () => h + arc).join('') + h;
  return (
    'M0 0' +
    side(across, 'h1.5', 'a1.75 1.75 0 0 0 3.5 0') +
    side(down, 'v1.5', 'a1.75 1.75 0 0 0 0 3.5') +
    side(across, 'h-1.5', 'a1.75 1.75 0 0 0 -3.5 0') +
    side(down, 'v-1.5', 'a1.75 1.75 0 0 0 0 -3.5') +
    'z'
  );
}

/** A five-pointed star. */
function star(x: number, y: number, r: number, inner = 0.44): string {
  return (
    Array.from({ length: 10 }, (_, i) => {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const q = i % 2 ? r * inner : r;
      return `${i ? 'L' : 'M'}${(x + Math.cos(a) * q).toFixed(2)} ${(y + Math.sin(a) * q).toFixed(2)}`;
    }).join('') + 'z'
  );
}

/** The stamp: the tree of lights under its star, good for one wish; and the postmark across it. */
function stamp(): string {
  const [w, h] = [51.5, 61.5];
  const strings = Array.from({ length: 13 }, (_, i) => {
    const u = i / 12;
    const x = 9 + u * 33.5;
    const y = 45.5 + 2.6 * Math.sin(u * Math.PI);
    return `<path d="M25.75 16.5L${x.toFixed(1)} ${y.toFixed(1)}" stroke="hsl(${Math.round(330 - u * 300)} 88% 66%)"/>`;
  }).join('');
  const specks = Array.from({ length: 16 }, (_, i) => `<circle cx="${(6 + ((i * 23.7) % 40)).toFixed(1)}" cy="${(6.5 + ((i * 11.3) % 27)).toFixed(1)}" r="${i % 3 ? 0.35 : 0.6}"/>`).join('');
  return `
    <svg class="ys-stamp" viewBox="-34 -8 92 82" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="ys-stamp-night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101a4a"/><stop offset=".7" stop-color="#3a2a6e"/><stop offset="1" stop-color="#7a3f6e"/></linearGradient>
        <path id="ys-mark-top" d="M-26 34a21 21 0 0 1 42 0"/>
        <path id="ys-mark-foot" d="M-29.4 34a24.4 24.4 0 0 0 48.8 0"/>
      </defs>
      <g transform="rotate(3 ${w / 2} ${h / 2})">
        <path d="${perforated(10, 12)}" fill="#fffdf6"/>
        <rect x="4.5" y="4.5" width="${w - 9}" height="${h - 9}" rx=".8" fill="url(#ys-stamp-night)"/>
        <g fill="#fff" opacity=".8">${specks}</g>
        <path d="M4.5 47q11-4 21-1.4T47 45.2V57H4.5z" fill="#16204a"/>
        <g fill="none" stroke-width=".9" stroke-linecap="round" stroke-dasharray=".1 1.75">${strings}</g>
        <path d="M25.75 14v35" stroke="#ffe9b8" stroke-width=".5" opacity=".6"/>
        <path d="M44 7.5L28.4 13" stroke="#ffe2a0" stroke-width=".8" stroke-linecap="round" opacity=".55"/>
        <path d="${star(25.75, 13.6, 4.6)}" fill="#ffd873"/>
        <text x="25.75" y="54.4" text-anchor="middle" class="ys-stamp-worth">ONE WISH</text>
      </g>
      <g class="ys-mark" transform="rotate(-9 -5 34)" fill="none" stroke="currentColor">
        <circle cx="-5" cy="34" r="27" stroke-width="1.1"/><circle cx="-5" cy="34" r="17.4" stroke-width=".7"/>
        ${[0, 1, 2, 3].map((i) => `<path d="M22 ${25 + i * 6}q4-3.4 8 0t8 0 8 0 8 0" stroke-width="1"/>`).join('')}
        <path d="${star(-5, 34, 8)}" fill="currentColor" stroke="none"/>
        <g fill="currentColor" stroke="none" text-anchor="middle"><text><textPath href="#ys-mark-top" startOffset="50%">NIGHT POST</textPath></text><text><textPath href="#ys-mark-foot" startOffset="50%">NORTH POLE</textPath></text></g>
      </g>
    </svg>`;
}

/** A blob of sealing wax, pressed with a star. */
function seal(): string {
  const n = 22;
  const at = (i: number) => {
    const a = (i / n) * Math.PI * 2;
    const r = 45 + 2.3 * Math.sin(i * 2.4) + 1.7 * Math.sin(i * 5.1 + 1);
    return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r] as const;
  };
  let edge = '';
  for (let i = 0; i < n; i++) {
    const [x, y] = at(i);
    const [u, v] = at((i + 1) % n);
    edge += `${i ? 'Q' : `M${((at(n - 1)[0] + x) / 2).toFixed(1)} ${((at(n - 1)[1] + y) / 2).toFixed(1)}Q`}${x.toFixed(1)} ${y.toFixed(1)} ${((x + u) / 2).toFixed(1)} ${((y + v) / 2).toFixed(1)}`;
  }
  return `
    <svg class="ys-wax" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="ys-wax-body" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#e2564a"/><stop offset=".42" stop-color="${RED}"/><stop offset="1" stop-color="#6f0f10"/></radialGradient>
        <linearGradient id="ys-wax-well" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#7d1213"/><stop offset="1" stop-color="#c8362f"/></linearGradient>
        <linearGradient id="ys-wax-star" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#ffd9a8"/><stop offset=".45" stop-color="#e46a55"/><stop offset="1" stop-color="#a51f1c"/></linearGradient>
      </defs>
      <path d="${edge}z" fill="url(#ys-wax-body)"/>
      <circle cx="50" cy="50" r="32" fill="url(#ys-wax-well)"/>
      <circle cx="50" cy="50" r="32" fill="none" stroke="#f0887a" stroke-opacity=".5" stroke-width="1.2"/>
      <path d="${star(50.8, 52.6, 23)}" fill="#5e0b0c" opacity=".55"/>
      <path d="${star(50, 51, 23)}" fill="url(#ys-wax-star)"/>
      <path d="M21 34q9-15 26-18" fill="none" stroke="#fff" stroke-opacity=".42" stroke-width="4" stroke-linecap="round"/>
    </svg>`;
}

/** The outline of a sheet torn by hand rather than cut. */
function deckle(): string {
  const out: string[] = [];
  const rough = () => `${(Math.random() ** 2 * 3).toFixed(1)}px`;
  const n = 34;
  const along = (i: number) => `${((i + (i % n ? (Math.random() - 0.5) * 0.7 : 0)) * (100 / n)).toFixed(2)}%`;
  for (let i = 0; i < n; i++) out.push(`${along(i)} ${rough()}`);
  for (let i = 0; i < n; i++) out.push(`calc(100% - ${rough()}) ${along(i)}`);
  for (let i = n; i > 0; i--) out.push(`${along(i)} calc(100% - ${rough()})`);
  for (let i = n; i > 0; i--) out.push(`${rough()} ${along(i)}`);
  return `polygon(${out.join(',')})`;
}

/** The card's insides. `longest`: how many letters there's room for. */
export function letterCard(longest: number): string {
  return `
    <div class="ys-mail">
      <div class="ys-env-back" aria-hidden="true"></div>
      <div class="ys-env-flap" aria-hidden="true">
        <svg viewBox="0 0 400 100" preserveAspectRatio="none"><path d="M0 100L186 6q14-9 28 0L400 100z"/><path class="ys-env-lining" d="M9 100L187 11q13-8 26 0L391 100z"/></svg>
        <svg viewBox="0 0 400 100" preserveAspectRatio="none"><path d="M0 100L186 6q14-9 28 0L400 100z"/></svg>
      </div>
      <div class="ys-sheaf">
        <div class="ys-paper" style="clip-path:${deckle()}">
          ${stamp()}
          <p class="ys-paper-head" aria-hidden="true">From under the lights</p>
          <label id="ys-sheet-name" for="ys-sheet-text">Dear somebody,</label>
          <textarea id="ys-sheet-text" maxlength="${longest}" placeholder="a wish, a thank you, a joke, a name…" spellcheck="true" aria-describedby="ys-sheet-note"></textarea>
          <p class="ys-paper-room" aria-live="polite"></p>
        </div>
      </div>
      <div class="ys-env-front" aria-hidden="true">
        <svg viewBox="0 0 400 100" preserveAspectRatio="none"><path d="M0 0L184 15q16 5 32 0L400 0V100H0z"/><path class="ys-env-crease" d="M0 100L172 40q28-15 56 0L400 100"/></svg>
      </div>
      <button type="button" class="ys-letter-leave" data-a="leave">Not tonight</button>
      <button type="submit" class="ys-post">${seal()}<span>Post it</span></button>
    </div>
    <p class="ys-paper-note" id="ys-sheet-note">Your letters stay on this device. You’ll see them again before the night is over.</p>`;
}

/** Keeps the card in what's left of the window when a phone's keyboard comes up. Returns a way to stop. */
export function keepInView(card: HTMLElement): () => void {
  const v = window.visualViewport;
  const fit = () => {
    const room = v ? v.height : window.innerHeight;
    card.style.top = `${v ? v.offsetTop : 0}px`;
    card.style.height = `${room}px`;
    card.style.setProperty('--room', `${room}px`);
    card.style.setProperty('--lines', String(Math.max(2, Math.min(6, Math.floor((room - 320) / 34)))));
    card.classList.toggle('ys-low', room < 560);
  };
  fit();
  v?.addEventListener('resize', fit);
  v?.addEventListener('scroll', fit);
  window.addEventListener('resize', fit);
  return () => {
    v?.removeEventListener('resize', fit);
    v?.removeEventListener('scroll', fit);
    window.removeEventListener('resize', fit);
  };
}

/** Folds the sheet, tucks it in, closes the flap and presses the seal. Returns how long until it's on its way (ms). */
export function sealLetter(card: HTMLElement): number {
  const one = <T extends HTMLElement>(q: string) => card.querySelector(q) as T;
  const sheaf = one('.ys-sheaf');
  const paper = one('.ys-paper');
  const front = one('.ys-env-front');
  const flap = one('.ys-env-flap');
  const post = one('.ys-post');
  const go = (el: Element, frames: Keyframe[], delay: number, duration: number, easing = 'cubic-bezier(.45,.05,.3,1)') =>
    el.animate(frames, { delay, duration, easing, fill: 'both' });

  for (const q of ['.ys-letter-leave', '.ys-post span', '.ys-paper-note']) go(one(q), [{ opacity: getComputedStyle(one(q)).opacity }, { opacity: 0 }], 0, 200, 'ease');

  // The top half comes down over the bottom half: the written side turning away, the blank back turning up.
  const half = paper.offsetHeight / 2;
  const turn = document.createElement('div');
  turn.className = 'ys-turn';
  turn.style.height = `${half}px`;
  const written = document.createElement('div');
  const copy = paper.cloneNode(true) as HTMLElement;
  copy.style.width = `${paper.offsetWidth}px`;
  const said = one<HTMLTextAreaElement>('textarea');
  const again = copy.querySelector('textarea') as HTMLTextAreaElement;
  again.value = said.value;
  for (const el of copy.querySelectorAll('[id]:not(svg [id])')) el.removeAttribute('id');
  written.append(copy);
  const blank = document.createElement('div');
  blank.className = 'ys-blank';
  turn.append(written, blank);
  turn.setAttribute('aria-hidden', 'true');
  turn.inert = true;
  sheaf.append(turn);
  again.scrollTop = said.scrollTop;
  paper.style.clipPath = 'inset(calc(50% - 1px) 0 0 0)';
  go(turn, [{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(-180deg)' }], 60, 520);

  // Down into the envelope, as small as it needs to be to fit.
  const tuck = front.getBoundingClientRect().top - paper.getBoundingClientRect().bottom;
  const deep = front.offsetHeight;
  const fits = Math.min(1, (deep * 0.78 - 6) / half);
  go(sheaf, [{ transform: 'none' }, { transform: `translateY(${deep - 5 + tuck}px) scale(.985, ${fits})` }], 540, 460);

  // The flap turns over (in front of everything but the seal), and the seal is pressed.
  setTimeout(() => card.classList.add('ys-closing'), 960);
  go(flap, [{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(-180deg)' }], 960, 380);
  go(post, [{ transform: 'scale(1)' }, { transform: 'scale(1.24)', offset: 0.45 }, { transform: 'scale(.93)', offset: 0.72 }, { transform: 'scale(1)' }], 1140, 480, 'ease-in-out');

  // Off it goes.
  go(one('.ys-mail'), [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-10px) scale(1.02)', opacity: 1, offset: 0.3 }, { transform: `translateY(${Math.round(card.clientHeight * 0.16)}px) scale(.34)`, opacity: 0 }], 1720, 520, 'ease-in');
  return 2080;
}
