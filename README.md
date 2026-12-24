# Yonder Star

![Two rows of paper lanterns crossing a dark field to a tall tree made of light: Yonder Star, one December night](docs/banner.jpg)

[![Music composed with HO[LO] Desk](https://img.shields.io/badge/music-composed%20with%20HO%5BLO%5D%20Desk-1f1f1f)](https://github.com/shooter-git/holo-desk)

On the longest nights of the year there's a tree in the park made of nothing but light. Stand under
it, hold on tight, look straight up and spin, and the whole sky turns into a kaleidoscope. Tonight,
the star at the top wants a turn.

Yonder Star is one winter's night as an immersive walk: follow a runaway star through a mile of
lights beside a river, and bring it home across a dark field. It takes about half an hour at an easy
pace, on a phone, a tablet or a computer, and it runs entirely in the browser (three.js, WebGL2).
Headphones are a good idea.

**[Walk it now](https://shooter-git.github.io/yonder-star/)**

The story, chapter by chapter, is in [docs/STORY.md](docs/STORY.md).

## The night

| | Chapter | |
|---|---|---|
| I | The Tree and the Field | The star slides down its tree, string by string, and holds out both its hands. Take them, and spin. |
| II | The Gate and the Tunnel of Colors | A very tall guard with a very serious jaw; then a quilt of ten thousand lights, with a note in every patch. |
| III | The Sugar Road | Candy canes, gumdrops and a gingerbread gatehouse. It tries one of everything, and gets stuck in the window. |
| IV | The Wrapped Trees | Every branch of every tree, drawn in light. Stand still under one and it sings. |
| V | The North Pole and the Bat Tunnel | Write a letter and post it. Ring the bell on a train full of books and choose one: the star can't read yet, but it can climb in. Then find out what's in the roof. |
| VI | The Wheel | All of it, all at once. Then the twelve days of Christmas, counted properly, and something written across three trees. |
| VII | The Star Tunnel | Everything in here is a star, and one of them is hiding. Listen for it. |
| VIII | The Lantern Field | Paper lanterns, all the way home. |

Walk at your own pace, or let **Walk with me** walk for you, from a dawdle to striding out (in the
settings, under the star in the corner, which also say how long the whole walk takes at that pace). Letters you post stay on your device.
With reduced motion switched on, the view keeps still and only the lights turn.

## The music

The score was written for the walk, a piece for every place in it, and is played by the walk itself:
chapters hand over on a bar line, the lights you touch play notes in time and in key, and the longest
moments (the spin, the wheel, the last tree) keep time by their music rather than the other way
round. One four-note call runs through all of it. It isn't answered until the end.

## Running it

```bash
pnpm install
pnpm dev        # a local copy that reloads as you work
pnpm build      # dist/ is what gets published
pnpm typecheck
```

While developing, `?at=<metres>` starts straight away partway along a chapter, `?chapter=<n>` starts
at chapter n (0–7), and `?tier=low|mid|high` forces a quality level.

## As an app

Opened on its own, it can be added to a home screen: Share → **Add to Home Screen** on an iPhone or
iPad, ⋮ → **Install app** in Chrome on Android, the install icon in the address bar on a computer. It
opens full screen, and once the night has been walked through it plays offline.

## Versions

The walk says which version it is at the bottom of its settings (the star, top right), and reads it from
`package.json`. To publish one: raise that number, push, and publish a GitHub release tagged `v` and the
same number. The release puts it on the site, unless the two don't match. (The repository's
`github-pages` environment has to allow `v*` tags for that; until it does, run the Pages workflow on `main`.)

## What isn't here

No people are shown. No real brands, signs or characters are copied: every creature, sign and set
piece was designed for this walk.

## Credits

- The engine grew out of [Hallowed Lanterns](https://github.com/shooter-git/hallowed-lanterns), an
  October night by the same hands.
- Drawn with [three.js](https://threejs.org) (MIT).
- Music composed, played and mixed in [HO[LO] Desk](https://github.com/shooter-git/holo-desk). Its
  instruments come from:
  - [Greg Sullivan's E-Pianos](https://github.com/sfzinstruments/GregSullivan.E-Pianos), mapped by kinwie
    ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)), trimmed and mixed for HO[LO];
  - [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) and the
    [Versilian Community Sample Library](https://github.com/sgossner/VCSL) by Versilian Studios, the
    [FreePats](https://freepats.zenvoid.org) guitars, bass and upright piano, and Karoryfer
    Lecolds' [Swirly](https://github.com/sfzinstruments/karoryfer.swirly-drums) and
    [Unruly Drums](https://github.com/sfzinstruments/karoryfer.unruly-drums) and
    [Meatbass](https://github.com/sfzinstruments/karoryfer.meatbass) (all CC0);
  - the [University of Iowa Musical Instrument Samples](https://theremin.music.uiowa.edu/MIS.html) and
    [Ethan Winer's](https://ethanwiner.com) instrument samples, both free to use;
  - HO[LO]'s own synthesizers, and commercial libraries played under licence and not included here.
- The handwriting on the letters: [Kalam](https://github.com/itfoundry/kalam) by the Indian Type Foundry,
  under the [SIL Open Font License](src/fonts/OFL-Kalam.txt).
- Footsteps and night air: recordings by Joseph Sardin,
  [BigSoundBank.com](https://bigsoundbank.com).

## Licence

The code is [MIT](LICENSE). The music, in `public/audio`, is not covered by that licence: all rights
reserved, except to be played as part of this walk.
