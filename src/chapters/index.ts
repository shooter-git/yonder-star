import type { ChapterInfo } from './types.ts';

/** The night, in order. Each chapter's code loads only when it's needed. */
export const CHAPTERS: ChapterInfo[] = [
  {
    id: 'tree',
    numeral: 'I',
    name: 'The Tree and the Field',
    subtitle: 'Early evening, and the star wants a turn',
    load: () => import('./tree.ts'),
  },
  {
    id: 'gate',
    numeral: 'II',
    name: 'The Gate and the Tunnel of Colors',
    subtitle: 'The road learns to sing',
    load: () => import('./gate.ts'),
  },
  {
    id: 'candy',
    numeral: 'III',
    name: 'The Sugar Road',
    subtitle: 'The star has never seen candy',
    load: () => import('./candy.ts'),
  },
  {
    id: 'trees',
    numeral: 'IV',
    name: 'The Wrapped Trees',
    subtitle: 'Everybody here is asleep',
    load: () => import('./trees.ts'),
  },
  {
    id: 'pole',
    numeral: 'V',
    name: 'The North Pole and the Bat Tunnel',
    subtitle: 'Something in the roof is only pretending',
    load: () => import('./pole.ts'),
  },
  {
    id: 'wheel',
    numeral: 'VI',
    name: 'The Wheel',
    subtitle: 'All of it, all at once',
    load: () => import('./wheel.ts'),
  },
  {
    id: 'stars',
    numeral: 'VII',
    name: 'The Star Tunnel',
    subtitle: 'Everything here is a star',
    load: () => import('./stars.ts'),
  },
  {
    id: 'lanterns',
    numeral: 'VIII',
    name: 'The Lantern Field',
    subtitle: 'The long way back to the car',
    load: () => import('./lanterns.ts'),
  },
];
