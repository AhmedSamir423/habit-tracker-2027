import type { Goal, ISODate } from './types.ts';
import { diffDays, maxDate, minDate } from './dates.ts';
import { clamp01, defAt, isWin, numeric, scoreValue, type Index } from './engine.ts';

export interface GoalProgress {
  progress: number;            // 0–100
  current: number; remaining: number;
  daysLeft: number; expected: number; // expected = share of time used, 0–100
  state: 'upcoming' | 'in-progress' | 'achieved' | 'overdue' | 'paused' | 'dropped';
  onTrack: boolean;
}

/** Linked goals read the habit records directly. Nothing is copied, so progress can never be counted twice. */
export function linkedValue(ix: Index, g: Goal): number | null {
  const ids = [...new Set(g.habitIds)];
  const vals: { date: ISODate; n: number }[] = [];
  let count = 0;
  const wonDays = new Set<ISODate>();
  for (const id of ids) {
    const h = ix.habits.get(id);
    if (!h) continue;
    for (const e of ix.entries.get(id)?.values() ?? []) {
      if (e.state !== 'answered' || e.date < g.startDate || e.date > minDate(g.deadline, ix.today)) continue;
      const def = defAt(h, e.date), n = numeric(h.type, e.value, def);
      if (n != null) vals.push({ date: e.date, n });
      const s = scoreValue(h.type, def, e.value, ix.settings);
      if (s != null ? isWin(h.type, e.value, s) : (n ?? 0) > 0) { count++; wonDays.add(e.date); }
    }
  }
  if (g.agg === 'count') return ids.length > 1 ? wonDays.size : count; // several habits on one day = one day
  if (g.agg === 'sum') return vals.reduce((s, v) => s + v.n, 0);
  if (!vals.length) return null;
  if (g.agg === 'average') return vals.reduce((s, v) => s + v.n, 0) / vals.length;
  return vals.reduce((a, b) => (b.date >= a.date ? b : a)).n;
}

export function goalProgress(ix: Index, g: Goal): GoalProgress {
  let progress = 0, current = g.currentValue, remaining = 0;
  if (g.type === 'once') { progress = g.done ? 1 : 0; current = progress; remaining = 1 - progress; }
  else if (g.type === 'milestone') {
    current = g.milestones.filter((m) => m.done).length;
    remaining = g.milestones.length - current;
    progress = g.milestones.length ? current / g.milestones.length : 0;
  } else if (g.type === 'percent') { progress = clamp01(current / 100); remaining = Math.max(0, 100 - current); }
  else {
    if (g.type === 'habit') {
      const v = linkedValue(ix, g);
      // Totals build on the starting value; "latest" and "average" replace it.
      current = v == null ? g.startValue : g.agg === 'sum' || g.agg === 'count' ? g.startValue + v : v;
    }
    const span = g.targetValue - g.startValue;
    progress = span === 0 ? (current >= g.targetValue ? 1 : 0) : clamp01((current - g.startValue) / span);
    remaining = Math.max(0, span >= 0 ? g.targetValue - current : current - g.targetValue);
  }
  if (g.done) { progress = 1; remaining = 0; }
  const total = Math.max(1, diffDays(g.startDate, g.deadline) + 1);
  const used = ix.today < g.startDate ? 0 : diffDays(g.startDate, minDate(ix.today, g.deadline)) + 1;
  const daysLeft = Math.max(0, diffDays(maxDate(ix.today, g.startDate), g.deadline) + (ix.today < g.startDate ? 1 : 0));
  const expected = (used / total) * 100, p = progress * 100;
  const state: GoalProgress['state'] = p >= 99.999 ? 'achieved' : g.status === 'dropped' ? 'dropped' : g.status === 'paused' ? 'paused'
    : ix.today > g.deadline ? 'overdue' : ix.today < g.startDate ? 'upcoming' : 'in-progress';
  return { progress: p, current, remaining, daysLeft, expected, state, onTrack: p >= expected - 10 };
}

export function retrospective(ix: Index) {
  const all = [...ix.snap.goals].map((goal) => ({ goal, p: goalProgress(ix, goal) }));
  return {
    achieved: all.filter((x) => x.p.progress >= 99.999),
    partial: all.filter((x) => x.p.progress > 0 && x.p.progress < 99.999),
    unfinished: all.filter((x) => x.p.progress <= 0),
  };
}
