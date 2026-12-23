// node tools/encode-music.mjs : turns the songs built into assets/music/ (24-bit WAV, with their cues) into
// the MP3s the walk plays, and writes their loops into public/audio/manifest.json. Needs ffmpeg.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';

const FROM = 'assets/music';
const TO = 'public/audio';
/** The walk's name for each song, and the song's own. `loop` (seconds) where the walk loops part of it itself. */
const SONGS = {
  title: { song: 'yonder-star' },
  tree: { song: 'the-tree-and-the-field' },
  kaleidoscope: { song: 'kaleidoscope', loop: [8, 56] },
  'let-go': { song: 'let-go', once: true },
  field: { song: 'across-the-field' },
  gate: { song: 'somebody-tall' },
  quilt: { song: 'the-quilt' },
  candy: { song: 'the-sugar-road' },
  trees: { song: 'the-wrapped-trees' },
  pole: { song: 'the-north-pole' },
  // (the three books on the train: each read through once)
  'book-bat': { song: 'a-bat-named-tuesday', once: true },
  'book-soup': { song: 'soup-mostly', once: true },
  'book-moon': { song: 'the-moon-went-home', once: true },
  upside: { song: 'upside-down' },
  wings: { song: 'every-wing', loop: [48, 80] },
  wheel: { song: 'going-round' },
  'whole-night': { song: 'the-whole-night', loop: [60, 92] },
  stars: { song: 'out-of-step' },
  'every-star': { song: 'every-star-answers', loop: [28, 60] },
  lanterns: { song: 'the-way-back' },
  lullaby: { song: 'slowly-this-time', loop: [8, 56] },
  home: { song: 'every-light-home', loop: [80, 112] },
};
/** Small sounds cut out of a song: where each begins (s), how long it is, and what it's called. */
const CUTS = [
  { song: 'small-sounds-ii', key: 'patch', first: 0, every: 2, count: 10, seconds: 1.9 },
  { song: 'small-sounds-ii', key: 'clack', first: 20, every: 2, count: 2, seconds: 1.5 },
  { song: 'small-sounds-iii', key: 'gumdrop', first: 0, every: 2, count: 10, seconds: 1.9 },
  { song: 'small-sounds-iii', key: 'pop', first: 20, every: 4, count: 1, seconds: 3.8 },
  { song: 'small-sounds-iii', key: 'crackle', first: 24, every: 2, count: 3, seconds: 1.9 },
  { song: 'small-sounds-iii', key: 'spin-turn', first: 30, every: 2, count: 3, seconds: 1.9 },
  { song: 'small-sounds-iii', key: 'spin-gather', first: 36, every: 8, count: 1, seconds: 7.5 },
  ...[0, 1, 2, 3, 4, 5].map((i) => ({ song: 'small-sounds-iv', key: `tree-${i}`, first: i * 20, every: 4, count: 5, seconds: 3.8 })),
  { song: 'small-sounds-iv', key: 'sleeper', first: 120, every: 8, count: 4, seconds: 7.8 },
  { song: 'small-sounds-v', key: 'tick', first: 0, every: 2, count: 4, seconds: 1.2 },
  { song: 'small-sounds-v', key: 'bell', first: 8, every: 4, count: 1, seconds: 3.9 },
  { song: 'small-sounds-v', key: 'chuff', first: 12, every: 2, count: 1, seconds: 1.9 },
  { song: 'small-sounds-v', key: 'letter', first: 14, every: 2, count: 1, seconds: 1.9 },
  { song: 'small-sounds-v', key: 'letter-in', first: 16, every: 2, count: 1, seconds: 1.9 },
  { song: 'small-sounds-v', key: 'letter-up', first: 18, every: 4, count: 1, seconds: 3.9 },
  { song: 'small-sounds-v', key: 'blink', first: 22, every: 2, count: 1, seconds: 1.8 },
  { song: 'small-sounds-v', key: 'wings-rush', first: 24.6, every: 4, count: 1, seconds: 4.6 },
  { song: 'small-sounds-v', key: 'car', first: 32, every: 2, count: 3, seconds: 1.95 },
  { song: 'small-sounds-vi', key: 'wheel-stop', first: 0, every: 4, count: 1, seconds: 3.9 },
  { song: 'small-sounds-vi', key: 'step-up', first: 4, every: 2, count: 1, seconds: 1.9 },
  { song: 'small-sounds-vi', key: 'call', first: 6, every: 2, count: 4, seconds: 1.95 },
  { song: 'small-sounds-vi', key: 'starnote', first: 14, every: 2, count: 10, seconds: 1.95 },
  { song: 'small-sounds-vi', key: 'found', first: 34, every: 4, count: 3, seconds: 3.9 },
  { song: 'small-sounds-vi', key: 'dazzle', first: 46, every: 4, count: 1, seconds: 3.9 },
  { song: 'small-sounds-vi', key: 'lantern', first: 50, every: 2, count: 10, seconds: 1.95 },
  { song: 'small-sounds-vi', key: 'rise', first: 70, every: 2, count: 6, seconds: 1.95 },
  { song: 'small-sounds-vi', key: 'wake', first: 82, every: 6, count: 1, seconds: 5.9 },
  { song: 'small-sounds-vi', key: 'snow', first: 88, every: 2, count: 2, seconds: 1.95 },
  { song: 'small-sounds-vi', key: 'hands', first: 92, every: 4, count: 1, seconds: 3.9 },
  // (each passage's downbeat is 2.6 s in: see PASSAGE_DOWNBEAT)
  ...['gate', 'candy', 'trees', 'pole', 'wheel', 'stars', 'lanterns'].map((to, i) => ({ song: 'passages', key: `passage-${to}`, first: 1.4 + i * 8, every: 8, count: 1, seconds: 6.5 })),
];

const manifestPath = `${TO}/manifest.json`;
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const mp3 = (args, out) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args, '-map_metadata', '-1', '-c:a', 'libmp3lame', out]);
mkdirSync(`${TO}/music`, { recursive: true });
mkdirSync(`${TO}/sfx`, { recursive: true });

for (const [key, s] of Object.entries(SONGS)) {
  const wav = `${FROM}/${s.song}.wav`;
  if (!existsSync(wav)) {
    console.log(`${key}: ${s.song} isn't built yet`);
    continue;
  }
  const cues = JSON.parse(readFileSync(`${FROM}/${s.song}.cues.json`, 'utf8'));
  const out = `${TO}/music/${key}.mp3`;
  if (!existsSync(out) || statSync(out).mtimeMs < statSync(wav).mtimeMs) mp3(['-i', wav, '-b:a', '160k'], out);
  const entry = { file: `music/${key}.mp3`, title: cues.title };
  if (!s.once) {
    const TAIL = 4;
    const [from, to] = s.loop ?? [0, cues.seconds - TAIL];
    entry.loopSeconds = to - from;
    if (from) entry.loopStart = from;
    entry.tailSeconds = TAIL;
  }
  manifest.music[key] = entry;
  console.log(`${key}: ${cues.title}, ${cues.seconds} s, ${(statSync(out).size / 1e6).toFixed(1)} MB`);
}
for (const c of CUTS) {
  const wav = `${FROM}/${c.song}.wav`;
  if (!existsSync(wav)) {
    console.log(`${c.key}: ${c.song} isn't built yet`);
    continue;
  }
  manifest.sfx[c.key] = [];
  for (let i = 0; i < c.count; i++) {
    const file = `sfx/${c.key}-${i + 1}.mp3`;
    rmSync(`${TO}/${file}`, { force: true });
    mp3(['-ss', String(c.first + i * c.every), '-t', String(c.seconds), '-i', wav, '-af', `afade=t=out:st=${c.seconds - 0.35}:d=0.35`, '-ac', '2', '-b:a', '128k'], `${TO}/${file}`);
    manifest.sfx[c.key].push(file);
  }
  console.log(`${c.key}: ${c.count} sounds`);
}
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 1)}\n`);
