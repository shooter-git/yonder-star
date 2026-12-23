import type { Portal } from '@allthespaces/portal';

/** A letter somebody posted at the tent: what it says, and when (ms). */
export type Letter = {
  text: string;
  at: number;
};

const MOST = 40;
export const LONGEST = 280;

/** The letters you've posted, kept where the walk keeps your place in it (on this device, on its own). */
export class Letters {
  list: Letter[] = [];

  constructor(private readonly portal: Portal) {}

  async load() {
    try {
      const saved = await this.portal.save.personal.get<Letter[]>('letters');
      if (Array.isArray(saved)) this.list = saved.filter((l) => typeof l?.text === 'string').map((l) => ({ text: l.text.slice(0, LONGEST), at: Number(l.at) || 0 }));
    } catch {
      // None yet.
    }
  }

  add(text: string): number {
    this.list.push({ text: text.trim().slice(0, LONGEST), at: Date.now() });
    if (this.list.length > MOST) this.list = this.list.slice(-MOST);
    void this.portal.save.personal.set('letters', this.list).catch(() => undefined);
    return this.list.length - 1;
  }
}
