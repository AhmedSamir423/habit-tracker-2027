import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Store } from '../electron/store.ts';
import { buildIndex } from '../src/core/engine.ts';
export const tmp = () => fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'ht-'));
export function make(today = '2027-03-15', dir = tmp()) {
  const clock = { now: new Date(`${today}T10:00:00Z`) };
  const s = new Store(dir, { now: () => clock.now });
  const id = (k: string) => s.snapshot().habits.find((h) => h.key === k)!.id;
  const cat = (k: string) => s.snapshot().categories.find((c) => c.key === k)!.id;
  const ix = () => buildIndex(s.snapshot(), s.today());
  return { s, dir, clock, id, cat, ix };
}
export const near = (a: number | null | undefined, b: number, e = 0.01) => { if (a == null || Math.abs(a - b) > e) throw new Error(`expected ${b}, got ${a}`); };
