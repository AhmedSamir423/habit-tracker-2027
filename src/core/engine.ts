import type {
  Category, Entry, EntryValue, Habit, HabitDef, HabitType, ISODate, PrayerValue, QbankValue, Settings, Snapshot,
} from './types.ts';
import {
  YEAR_END, YEAR_START, addDays, allMonths, diffDays, eachDay, maxDate, minDate, monthEnd, monthStart, weekStartOf, weekday,
} from './dates.ts';

/* ------------------------------------------------------------------ values */

export function defAt(h: Habit, date: ISODate): HabitDef {
  let def = h.versions[0]!.def;
  for (const v of h.versions) if (v.from <= date) def = v.def;
  return def;
}
export const currentDef = (h: Habit): HabitDef => h.versions[h.versions.length - 1]!.def;
export const isPeriodic = (d: HabitDef) => d.schedule.kind === 'weekly' || d.schedule.kind === 'monthly';
export const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** QBank: whichever of correct / incorrect is missing is derived from the total. */
export function qbankParts(v: QbankValue): { total: number; correct: number | null; incorrect: number | null; accuracy: number | null } {
  let c = v.correct ?? null, i = v.incorrect ?? null;
  if (c != null && i == null) i = Math.max(0, v.total - c);
  if (i != null && c == null) c = Math.max(0, v.total - i);
  const marked = c != null && i != null ? c + i : 0;
  return { total: v.total, correct: c, incorrect: i, accuracy: marked > 0 ? c! / marked : null };
}

/** The number a habit contributes to totals, averages and charts. null = nothing measurable. */
export function numeric(type: HabitType, value: EntryValue | null, def?: HabitDef): number | null {
  if (value == null) return null;
  switch (type) {
    case 'yesno': return value === true ? 1 : 0;
    case 'number': case 'duration': case 'target': case 'rating5': case 'rating10':
      return typeof value === 'number' ? value : null;
    case 'multi': return Array.isArray(value) ? value.length : null;
    case 'choice': {
      const s = def?.options?.find((o) => o.id === value)?.score;
      return s == null ? null : s / 100;
    }
    case 'prayer': return (value as PrayerValue).performed ? 1 : 0;
    case 'qbank': return (value as QbankValue).total;
    default: return null;
  }
}

/** Quality of one answer from 0 to 1. null means "recorded, but not part of any score". */
export function scoreValue(type: HabitType, def: HabitDef, value: EntryValue | null, s: Pick<Settings, 'prayerPoints'>): number | null {
  if (value == null) return null;
  switch (type) {
    case 'yesno': return (value === true) === (def.goodAnswer !== 'no') ? 1 : 0;
    case 'choice': {
      const o = def.options?.find((x) => x.id === value);
      return o == null || o.score == null ? null : clamp01(o.score / 100);
    }
    case 'rating5': return typeof value === 'number' ? clamp01(value / 5) : null;
    case 'rating10': return typeof value === 'number' ? clamp01(value / 10) : null;
    case 'multi': {
      if (!Array.isArray(value)) return null;
      const goal = def.target || def.options?.length || 1;
      return clamp01(value.length / goal);
    }
    case 'prayer': {
      const v = value as PrayerValue, p = s.prayerPoints;
      if (!v.performed) return 0;
      let got = p.performed, of = p.performed;           // unanswered details are left out, not failed
      if (v.onTime != null) { of += p.onTime; if (v.onTime) got += p.onTime; }
      if (v.masjid != null) { of += p.masjid; if (v.masjid) got += p.masjid; }
      return of > 0 ? got / of : 1;
    }
    case 'text': return null;
    default: {
      const n = numeric(type, value, def);
      const t = def.target;
      if (n == null || t == null) return null;
      if (def.direction === 'max') return t <= 0 ? (n <= 0 ? 1 : 0) : n <= t ? 1 : clamp01(1 - (n - t) / t);
      if (def.direction === 'range') {
        const hi = def.targetMax ?? t;
        if (n < t) return t > 0 ? clamp01(n / t) : 1;
        return n <= hi ? 1 : hi > 0 ? clamp01(1 - (n - hi) / hi) : 0;
      }
      return t <= 0 ? 1 : clamp01(n / t);
    }
  }
}

/** Was this answer a "win"? Drives streaks and completion rate. */
export function isWin(type: HabitType, value: EntryValue | null, score: number | null): boolean | null {
  if (score == null || value == null) return null;
  if (type === 'prayer') return (value as PrayerValue).performed;
  if (type === 'rating5' || type === 'rating10') return score >= 0.6;
  if (type === 'choice') return score >= 0.5;
  return score >= 0.999;
}

export function isValidValue(type: HabitType, value: unknown, def?: HabitDef): boolean {
  const num = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  switch (type) {
    case 'yesno': return typeof value === 'boolean';
    case 'choice': return typeof value === 'string' && value.length > 0;
    case 'text': return typeof value === 'string' && value.length <= 5000;
    case 'multi': return Array.isArray(value) && value.every((x) => typeof x === 'string');
    case 'rating5': return Number.isInteger(value) && num(value) && value >= 1 && value <= 5;
    case 'rating10': return Number.isInteger(value) && num(value) && value >= 1 && value <= 10;
    case 'prayer': return !!value && typeof (value as PrayerValue).performed === 'boolean';
    case 'qbank': {
      const v = value as QbankValue;
      if (!v || !num(v.total)) return false;
      if (v.correct != null && !num(v.correct)) return false;
      if (v.incorrect != null && !num(v.incorrect)) return false;
      return (v.correct ?? 0) + (v.incorrect ?? 0) <= v.total;
    }
    default: return num(value) && (def?.max == null || value <= def.max);
  }
}

/* ------------------------------------------------------------------- index */

export interface Agg { sum: number; n: number; wins: number; due: number; answered: number; skipped: number; any: number }
const zero = (): Agg => ({ sum: 0, n: 0, wins: 0, due: 0, answered: 0, skipped: 0, any: 0 });
const add = (a: Agg, b: Agg) => {
  a.sum += b.sum; a.n += b.n; a.wins += b.wins; a.due += b.due; a.answered += b.answered; a.skipped += b.skipped; a.any += b.any;
};

export interface PeriodResult { habit: Habit; from: ISODate; to: ISODate; total: number; target: number; score: number; logged: boolean; done: boolean; full: boolean }

export interface Index {
  snap: Snapshot; today: ISODate; settings: Settings;
  habits: Map<number, Habit>; cats: Map<number, Category>; byKey: Map<string, Habit>;
  entries: Map<number, Map<ISODate, Entry>>;
  days: Map<ISODate, Map<number, Agg>>;        // date → category → aggregate
  periods: PeriodResult[];                      // finished weekly / monthly targets
}

export const entryOf = (ix: Index, habitId: number, date: ISODate) => ix.entries.get(habitId)?.get(date);
export const inRamadan = (snap: Pick<Snapshot, 'ramadan'>, date: ISODate) =>
  snap.ramadan.some((r) => r.start <= date && (r.end == null || r.end >= date));

/** Can this habit be answered on this date? */
export function applies(snap: Pick<Snapshot, 'ramadan'>, h: Habit, date: ISODate): boolean {
  if (date < h.start || date < YEAR_START || date > YEAR_END) return false;
  if (h.inactive.some((r) => r.from <= date && (r.to == null || r.to >= date))) return false;
  const d = defAt(h, date);
  if (d.ramadan === 'only' && !inRamadan(snap, date)) return false;
  if (d.ramadan === 'hide' && inRamadan(snap, date)) return false;
  const s = d.schedule;
  if (s.kind === 'weekdays') return s.days.includes(weekday(date));
  if (s.kind === 'dates') return s.dates.includes(date);
  return true;
}
/** Is an answer expected, i.e. does leaving it blank make the day incomplete? */
export const isDue = (snap: Pick<Snapshot, 'ramadan'>, h: Habit, date: ISODate) =>
  !h.optional && !h.hidden && !isPeriodic(defAt(h, date)) && applies(snap, h, date);

export function periodOf(def: HabitDef, date: ISODate, weekStart: number): { from: ISODate; to: ISODate; full: boolean } {
  if (def.schedule.kind === 'monthly') return { from: monthStart(date), to: monthEnd(date), full: true };
  const s = weekStartOf(date, weekStart), e = addDays(s, 6);
  return { from: maxDate(s, YEAR_START), to: minDate(e, YEAR_END), full: s >= YEAR_START && e <= YEAR_END };
}

export function periodResult(ix: Pick<Index, 'entries' | 'settings' | 'today'>, h: Habit, date: ISODate): PeriodResult | null {
  // The target in force at the end of the period decides, so mid-period edits do not rewrite finished periods.
  const p = periodOf(defAt(h, date), date, ix.settings.weekStart);
  const def = defAt(h, p.to), s = def.schedule;
  if (s.kind !== 'weekly' && s.kind !== 'monthly') return null;
  const counts = h.type === 'number' || h.type === 'duration' || h.type === 'target' || h.type === 'qbank';
  let total = 0, logged = false;
  const map = ix.entries.get(h.id);
  if (map) for (const d of eachDay(p.from, p.to)) {
    const e = map.get(d);
    if (!e || e.state !== 'answered') continue;
    logged = true;
    const dd = defAt(h, d);
    if (counts) total += numeric(h.type, e.value, dd) ?? 0;
    else if (isWin(h.type, e.value, scoreValue(h.type, dd, e.value, ix.settings))) total += 1;
  }
  return {
    habit: h, from: p.from, to: p.to, total, target: s.target, logged,
    score: s.target > 0 ? clamp01(total / s.target) : 1,
    done: p.to < ix.today, full: p.full && h.start <= p.from,
  };
}

export function buildIndex(snap: Snapshot, today: ISODate): Index {
  const entries: Index['entries'] = new Map();
  for (const e of snap.entries) {
    let m = entries.get(e.habitId);
    if (!m) entries.set(e.habitId, (m = new Map()));
    m.set(e.date, e);
  }
  const ix: Index = {
    snap, today, settings: snap.settings, entries,
    habits: new Map(snap.habits.map((h) => [h.id, h])),
    cats: new Map(snap.categories.map((c) => [c.id, c])),
    byKey: new Map(snap.habits.filter((h) => h.key).map((h) => [h.key!, h])),
    days: new Map(), periods: [],
  };
  const last = minDate(today, YEAR_END);
  for (const date of last >= YEAR_START ? eachDay(YEAR_START, last) : []) {
    const day = new Map<number, Agg>();
    for (const h of snap.habits) {
      const e = entries.get(h.id)?.get(date);
      const due = isDue(snap, h, date);
      if (!e && !due) continue;
      let a = day.get(h.categoryId);
      if (!a) day.set(h.categoryId, (a = zero()));
      if (due) a.due++;
      if (!e) continue;
      a.any++;
      if (e.state === 'skipped') { if (due) a.skipped++; continue; }
      if (due) a.answered++;
      const def = defAt(h, date);
      if (!h.scored || isPeriodic(def)) continue;
      const s = scoreValue(h.type, def, e.value, snap.settings);
      if (s == null) continue;
      a.sum += s; a.n++;
      if (isWin(h.type, e.value, s)) a.wins++;
    }
    ix.days.set(date, day);
  }
  for (const h of snap.habits) {
    if (!h.scored || !h.versions.some((v) => isPeriodic(v.def)) || !entries.get(h.id)?.size) continue;
    const seen = new Set<string>();
    for (const date of entries.get(h.id)!.keys()) {
      if (!isPeriodic(defAt(h, date))) continue;
      const r = periodResult(ix, h, date);
      if (!r || seen.has(r.from)) continue;
      seen.add(r.from);
      if (r.done && r.full && r.logged) ix.periods.push(r);
    }
  }
  return ix;
}

/* ------------------------------------------------------------------ scores */

export interface CategoryScore {
  category: Category; score: number | null; completion: number | null; coverage: number | null;
  answers: number; wins: number; due: number; answered: number;
  weight: number; share: number;           // share = weight actually used, after leaving out categories with no data
}
export interface RangeScore {
  from: ISODate; to: ISODate; score: number | null; completion: number | null; coverage: number | null;
  answers: number; wins: number; due: number; answered: number; daysLogged: number; days: number;
  categories: CategoryScore[];
}

/**
 * Score any span of days. A category's score is the average of its scored answers; the overall score is the
 * weighted average of the categories that have answers. Blank and skipped questions never enter the maths.
 */
export function scoreRange(ix: Index, from: ISODate, to: ISODate): RangeScore {
  const per = new Map<number, Agg>();
  const single = from === to;
  let daysLogged = 0, days = 0;
  const end = minDate(to, ix.today), begin = maxDate(from, YEAR_START);
  if (begin <= end) for (const d of eachDay(begin, end)) {
    const day = ix.days.get(d);
    if (!day) continue;
    days++;
    let any = false;
    for (const [c, a] of day) {
      if (a.any) any = true;
      let t = per.get(c);
      if (!t) per.set(c, (t = zero()));
      // Today is still in progress, so unanswered questions do not lower coverage of longer spans yet.
      if (d === ix.today && !single) add(t, { ...a, due: a.answered + a.skipped });
      else add(t, a);
    }
    if (any) daysLogged++;
  }
  if (!single) for (const p of ix.periods) {
    if (p.to < from || p.to > to) continue;
    let t = per.get(p.habit.categoryId);
    if (!t) per.set(p.habit.categoryId, (t = zero()));
    t.sum += p.score; t.n++; if (p.score >= 0.999) t.wins++;
  }
  const cats: CategoryScore[] = ix.snap.categories.filter((c) => !c.archived || per.get(c.id)?.n).map((c) => {
    const a = per.get(c.id) ?? zero();
    const open = a.due - a.skipped;
    return {
      category: c, score: a.n ? (a.sum / a.n) * 100 : null, completion: a.n ? (a.wins / a.n) * 100 : null,
      coverage: open > 0 ? (a.answered / open) * 100 : null,
      answers: a.n, wins: a.wins, due: open, answered: a.answered, weight: c.included ? c.weight : 0, share: 0,
    };
  });
  const used = cats.filter((c) => c.score != null && c.weight > 0);
  const total = used.reduce((s, c) => s + c.weight, 0);
  for (const c of used) c.share = c.weight / total;
  const sum = (k: 'answers' | 'wins' | 'due' | 'answered') => cats.reduce((s, c) => s + c[k], 0);
  const answers = sum('answers'), due = sum('due');
  return {
    from, to, categories: cats, days, daysLogged, answers, wins: sum('wins'), due, answered: sum('answered'),
    score: total > 0 ? used.reduce((s, c) => s + c.score! * c.share, 0) : null,
    completion: answers ? (sum('wins') / answers) * 100 : null,
    coverage: due > 0 ? (sum('answered') / due) * 100 : null,
  };
}
export const categoryScore = (r: RangeScore, id: number) => r.categories.find((c) => c.category.id === id);

export type DayStatus = 'future' | 'na' | 'empty' | 'partial' | 'complete';
export function dayStatus(ix: Index, date: ISODate, categoryId?: number): { status: DayStatus; due: number; done: number } {
  if (date > ix.today || date < YEAR_START || date > YEAR_END) return { status: 'future', due: 0, done: 0 };
  const t = zero();
  for (const [c, a] of ix.days.get(date) ?? []) if (categoryId == null || c === categoryId) add(t, a);
  const done = t.answered + t.skipped;
  const status: DayStatus = t.due === 0 ? (t.any ? 'complete' : 'na') : done >= t.due ? 'complete' : t.any ? 'partial' : 'empty';
  return { status, due: t.due, done };
}
export function incompleteDays(ix: Index): { date: ISODate; status: DayStatus; due: number; done: number }[] {
  return [...ix.days.keys()].filter((d) => d < ix.today).map((date) => ({ date, ...dayStatus(ix, date) }))
    .filter((d) => d.status === 'empty' || d.status === 'partial').reverse();
}

/* ----------------------------------------------------------------- streaks */

export interface Streak { current: number; longest: number; from: ISODate | null; to: ISODate | null; blanks: number; unit: 'days' | 'weeks' | 'months' }

/** Blank and skipped days neither break nor extend a streak. Only a recorded miss ends it. */
export function streak(ix: Index, h: Habit, until: ISODate = ix.today, since: ISODate = YEAR_START): Streak {
  const def = currentDef(h);
  const unit = def.schedule.kind === 'weekly' ? 'weeks' : def.schedule.kind === 'monthly' ? 'months' : 'days';
  const out: Streak = { current: 0, longest: 0, from: null, to: null, blanks: 0, unit };
  let start: ISODate | null = null, pending = 0;
  const step = (r: boolean | null, a: ISODate, b: ISODate) => {
    if (r == null) { if (out.current) pending++; return; }
    if (!r) { out.current = 0; start = null; out.blanks = 0; pending = 0; return; }
    if (!out.current) start = a;
    out.current++; out.blanks += pending; pending = 0;
    if (out.current > out.longest) { out.longest = out.current; out.from = start; out.to = b; }
  };
  const last = minDate(until, ix.today), first = maxDate(since, YEAR_START);
  if (last < first) return out;
  if (unit === 'days') {
    const map = ix.entries.get(h.id);
    for (const d of eachDay(first, last)) {
      const e = map?.get(d);
      if (!e) { if (d < ix.today && applies(ix.snap, h, d)) step(null, d, d); continue; }
      if (e.state === 'skipped') continue;
      const dd = defAt(h, d);
      const w = isWin(h.type, e.value, scoreValue(h.type, dd, e.value, ix.settings));
      if (w != null) step(w, d, d);
    }
  } else {
    for (let d = first; d <= last;) {
      const p = periodResult(ix, h, d);
      if (!p) { d = addDays(d, 1); continue; }
      if (p.logged && p.total >= p.target) step(true, p.from, p.to);
      else if (p.done && p.full) step(p.logged ? false : null, p.from, p.to);
      d = addDays(p.to, 1);
    }
  }
  return out;
}
/** Consecutive days with at least one record, counting back from today (or yesterday if today is blank). */
export function loggingStreak(ix: Index): number {
  const has = (d: ISODate) => [...(ix.days.get(d)?.values() ?? [])].some((a) => a.any > 0);
  let d = has(ix.today) ? ix.today : addDays(ix.today, -1), n = 0;
  while (d >= YEAR_START && has(d)) { n++; d = addDays(d, -1); }
  return n;
}

/* ------------------------------------------------------------- habit stats */

export interface HabitStats {
  answered: number; skipped: number; wins: number; scored: number; winRate: number | null; score: number | null;
  total: number; average: number | null; min: number | null; max: number | null; first: number | null; last: number | null;
}
export function habitStats(ix: Index, h: Habit, from: ISODate, to: ISODate): HabitStats {
  const r: HabitStats = { answered: 0, skipped: 0, wins: 0, scored: 0, winRate: null, score: null, total: 0, average: null, min: null, max: null, first: null, last: null };
  let sum = 0, nums = 0;
  const list = [...(ix.entries.get(h.id)?.values() ?? [])].filter((e) => e.date >= from && e.date <= to).sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const e of list) {
    if (e.state === 'skipped') { r.skipped++; continue; }
    r.answered++;
    const def = defAt(h, e.date);
    const s = scoreValue(h.type, def, e.value, ix.settings);
    if (s != null && !isPeriodic(def)) { r.scored++; sum += s; if (isWin(h.type, e.value, s)) r.wins++; }
    const n = numeric(h.type, e.value, def);
    if (n != null) {
      nums++; r.total += n; r.last = n; r.first ??= n;
      r.min = r.min == null ? n : Math.min(r.min, n); r.max = r.max == null ? n : Math.max(r.max, n);
    }
  }
  if (nums) r.average = r.total / nums;
  if (isPeriodic(currentDef(h))) for (const p of ix.periods) if (p.habit.id === h.id && p.to >= from && p.to <= to) {
    r.scored++; sum += p.score; if (p.score >= 0.999) r.wins++;
  }
  if (r.scored) { r.winRate = (r.wins / r.scored) * 100; r.score = (sum / r.scored) * 100; }
  return r;
}

export interface PrayerStats { recorded: number; performed: number; onTime: number; onTimeKnown: number; masjid: number; masjidKnown: number }
export function prayerStats(ix: Index, from: ISODate, to: ISODate, habit?: Habit): PrayerStats {
  const r: PrayerStats = { recorded: 0, performed: 0, onTime: 0, onTimeKnown: 0, masjid: 0, masjidKnown: 0 };
  for (const h of habit ? [habit] : ix.snap.habits.filter((x) => x.type === 'prayer')) {
    for (const e of ix.entries.get(h.id)?.values() ?? []) {
      if (e.date < from || e.date > to || e.state !== 'answered') continue;
      const v = e.value as PrayerValue;
      r.recorded++;
      if (!v.performed) continue;
      r.performed++;
      if (v.onTime != null) { r.onTimeKnown++; if (v.onTime) r.onTime++; }
      if (v.masjid != null) { r.masjidKnown++; if (v.masjid) r.masjid++; }
    }
  }
  return r;
}
export function qbankStats(ix: Index, from: ISODate, to: ISODate) {
  let total = 0, correct = 0, incorrect = 0, days = 0;
  for (const h of ix.snap.habits.filter((x) => x.type === 'qbank')) for (const e of ix.entries.get(h.id)?.values() ?? []) {
    if (e.date < from || e.date > to || e.state !== 'answered') continue;
    const p = qbankParts(e.value as QbankValue);
    total += p.total; correct += p.correct ?? 0; incorrect += p.incorrect ?? 0; if (p.total) days++;
  }
  return { total, correct, incorrect, days, accuracy: correct + incorrect > 0 ? (correct / (correct + incorrect)) * 100 : null };
}

/* -------------------------------------------------------- series and maths */

export type Series = Map<ISODate, number>;
export interface Metric { id: string; name: string; unit: string; group: string; color?: string }

export function metrics(ix: Index): Metric[] {
  const out: Metric[] = [{ id: 'score', name: 'Overall score', unit: '%', group: 'Scores' }];
  for (const c of ix.snap.categories) if (!c.archived) out.push({ id: `cat:${c.id}`, name: `${c.name} score`, unit: '%', group: 'Scores', color: c.color });
  if (ix.snap.habits.some((h) => h.type === 'prayer')) {
    out.push({ id: 'prayers', name: 'Prayers performed', unit: 'per day', group: 'Deen' }, { id: 'ontime', name: 'Prayers on time', unit: 'per day', group: 'Deen' }, { id: 'masjid', name: 'Prayers in masjid', unit: 'per day', group: 'Deen' });
  }
  out.push({ id: 'volume', name: 'Workout volume', unit: ix.settings.weightUnit, group: 'Gym' }, { id: 'cardio', name: 'Cardio minutes', unit: 'min', group: 'Gym' });
  for (const h of ix.snap.habits) {
    if (h.type === 'text' || h.type === 'prayer') continue;
    const d = currentDef(h), c = ix.cats.get(h.categoryId);
    out.push({ id: `habit:${h.id}`, name: d.name, unit: d.unit ?? (h.type === 'rating5' ? '/ 5' : h.type === 'rating10' ? '/ 10' : ''), group: c?.name ?? 'Other', color: h.color ?? c?.color });
    if (h.type === 'qbank') out.push({ id: `accuracy:${h.id}`, name: 'QBank accuracy', unit: '%', group: c?.name ?? 'Other', color: c?.color });
  }
  return out;
}

export function series(ix: Index, id: string, from: ISODate = YEAR_START, to: ISODate = YEAR_END): Series {
  const out: Series = new Map();
  const end = minDate(to, ix.today);
  if (from > end) return out;
  const [kind, raw] = id.split(':'), num = Number(raw);
  if (kind === 'score' || kind === 'cat') {
    for (const d of eachDay(from, end)) {
      const r = scoreRange(ix, d, d);
      const v = kind === 'score' ? r.score : categoryScore(r, num)?.score;
      if (v != null) out.set(d, v);
    }
  } else if (kind === 'prayers' || kind === 'ontime' || kind === 'masjid') {
    for (const h of ix.snap.habits.filter((x) => x.type === 'prayer')) for (const e of ix.entries.get(h.id)?.values() ?? []) {
      if (e.state !== 'answered' || e.date < from || e.date > end) continue;
      const v = e.value as PrayerValue;
      const known = kind === 'prayers' || !v.performed || (kind === 'ontime' ? v.onTime : v.masjid) != null;
      if (!known) continue;
      const hit = v.performed && (kind === 'prayers' || (kind === 'ontime' ? v.onTime : v.masjid));
      out.set(e.date, (out.get(e.date) ?? 0) + (hit ? 1 : 0));
    }
  } else if (kind === 'volume') {
    for (const x of ix.snap.exercises) if (x.date >= from && x.date <= end) out.set(x.date, (out.get(x.date) ?? 0) + volume(x.sets, ix.settings.weightUnit));
  } else if (kind === 'cardio') {
    for (const c of ix.snap.cardio) if (c.date >= from && c.date <= end && c.minutes != null) out.set(c.date, (out.get(c.date) ?? 0) + c.minutes);
  } else {
    const h = ix.habits.get(num);
    if (h) for (const e of ix.entries.get(h.id)?.values() ?? []) {
      if (e.state !== 'answered' || e.date < from || e.date > end) continue;
      const v = kind === 'accuracy' ? pct(qbankParts(e.value as QbankValue).accuracy) : numeric(h.type, e.value, defAt(h, e.date));
      if (v != null) out.set(e.date, v);
    }
  }
  return new Map([...out].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
}
const pct = (n: number | null) => (n == null ? null : n * 100);

/** Average of the values that exist in the last `window` days; null when fewer than `min` exist. */
export function rolling(s: Series, dates: ISODate[], window = 7, min = 3): (number | null)[] {
  return dates.map((d) => {
    let sum = 0, n = 0;
    for (let i = 0; i < window; i++) { const v = s.get(addDays(d, -i)); if (v != null) { sum += v; n++; } }
    return n >= min ? sum / n : null;
  });
}
export const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

export function pearson(pairs: [number, number][]): number | null {
  const n = pairs.length;
  if (n < 3) return null;
  const mx = pairs.reduce((s, p) => s + p[0], 0) / n, my = pairs.reduce((s, p) => s + p[1], 0) / n;
  let xy = 0, xx = 0, yy = 0;
  for (const [x, y] of pairs) { xy += (x - mx) * (y - my); xx += (x - mx) ** 2; yy += (y - my) ** 2; }
  return xx < 1e-12 || yy < 1e-12 ? null : xy / Math.sqrt(xx * yy);
}
export const MIN_PAIRS = 14;
export interface Correlation { r: number | null; n: number; pairs: [number, number][]; enough: boolean; label: string }
/** Pairs only the days where both things were recorded. `lag` 1 compares a with the next day's b. */
export function correlate(a: Series, b: Series, lag = 0): Correlation {
  const pairs: [number, number][] = [];
  for (const [d, x] of a) { const y = b.get(lag ? addDays(d, lag) : d); if (y != null) pairs.push([x, y]); }
  const r = pearson(pairs), n = pairs.length, enough = n >= MIN_PAIRS && r != null;
  const m = Math.abs(r ?? 0);
  const label = !enough ? 'Not enough data yet' : m < 0.2 ? 'No clear link' : `${m < 0.4 ? 'Weak' : m < 0.6 ? 'Moderate' : 'Strong'} ${r! > 0 ? 'positive' : 'negative'} link`;
  return { r, n, pairs, enough, label };
}

export interface Bucket { key: string; label: string; from: ISODate; to: ISODate; result: RangeScore }
export function weeklyScores(ix: Index, from: ISODate, to: ISODate): Bucket[] {
  const out: Bucket[] = [];
  for (let d = weekStartOf(from, ix.settings.weekStart); d <= minDate(to, ix.today); d = addDays(d, 7)) {
    const a = maxDate(d, YEAR_START), b = minDate(addDays(d, 6), YEAR_END);
    if (a <= b) out.push({ key: a, label: a, from: a, to: b, result: scoreRange(ix, a, b) });
  }
  return out;
}
export const monthlyScores = (ix: Index): Bucket[] => allMonths().map((m) => {
  const from = `${m}-01`, to = monthEnd(from);
  return { key: m, label: m, from, to, result: scoreRange(ix, from, to) };
});
export function dayScores(ix: Index, from: ISODate, to: ISODate): { date: ISODate; score: number }[] {
  return [...series(ix, 'score', from, to)].map(([date, score]) => ({ date, score }));
}
export function weekdayAverages(ix: Index, from: ISODate, to: ISODate, s = series(ix, 'score', from, to)) {
  const b: number[][] = Array.from({ length: 7 }, () => []);
  for (const [d, v] of s) b[weekday(d)]!.push(v);
  const weekend = [...b[5]!, ...b[6]!], week = [0, 1, 2, 3, 4].flatMap((i) => b[i]!);   // Friday and Saturday in Egypt
  return { days: b.map((v) => ({ average: mean(v), n: v.length })), weekend: { average: mean(weekend), n: weekend.length }, weekday: { average: mean(week), n: week.length } };
}

/* --------------------------------------------------------------------- gym */

const LB = 0.45359237;
export const convert = (w: number, from: 'kg' | 'lb', to: 'kg' | 'lb') => (from === to ? w : from === 'lb' ? w * LB : w / LB);
/** Total volume = sum of weight × repetitions over every set. */
export const volume = (sets: { reps: number; weight: number; unit: 'kg' | 'lb' }[], unit: 'kg' | 'lb') =>
  sets.reduce((s, x) => s + convert(x.weight, x.unit, unit) * x.reps, 0);
export const totalReps = (sets: { reps: number }[]) => sets.reduce((s, x) => s + x.reps, 0);
const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

export interface ExerciseHistory {
  name: string; sessions: { date: ISODate; top: number; topReps: number; volume: number; reps: number }[];
  best: { weight: number; reps: number; date: ISODate } | null;
  bestVolume: { volume: number; date: ISODate } | null;
  mostReps: { reps: number; date: ISODate } | null;
}
export function exerciseHistory(ix: Index): ExerciseHistory[] {
  const unit = ix.settings.weightUnit, map = new Map<string, ExerciseHistory>();
  for (const x of [...ix.snap.exercises].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.sort - b.sort))) {
    if (!x.sets.length) continue;
    const k = norm(x.name);
    let h = map.get(k);
    if (!h) map.set(k, (h = { name: x.name.trim(), sessions: [], best: null, bestVolume: null, mostReps: null }));
    let s = h.sessions.at(-1);
    if (!s || s.date !== x.date) h.sessions.push((s = { date: x.date, top: 0, topReps: 0, volume: 0, reps: 0 }));
    for (const set of x.sets) {
      const w = convert(set.weight, set.unit, unit);
      if (w > s.top + 1e-9 || (Math.abs(w - s.top) < 1e-9 && set.reps > s.topReps)) { s.top = w; s.topReps = set.reps; }
      if (!h.best || w > h.best.weight + 1e-9 || (Math.abs(w - h.best.weight) < 1e-9 && set.reps > h.best.reps)) h.best = { weight: w, reps: set.reps, date: x.date };
      if (!h.mostReps || set.reps > h.mostReps.reps) h.mostReps = { reps: set.reps, date: x.date };
    }
    s.volume += volume(x.sets, unit); s.reps += totalReps(x.sets);
    if (!h.bestVolume || s.volume > h.bestVolume.volume) h.bestVolume = { volume: s.volume, date: x.date };
  }
  return [...map.values()].sort((a, b) => b.sessions.length - a.sessions.length || a.name.localeCompare(b.name));
}
/** Days trained: the attendance answer, or any logged exercise or cardio when attendance was left blank. */
export function gymDays(ix: Index, from: ISODate, to: ISODate): ISODate[] {
  const days = new Set<ISODate>(), ans = new Map<ISODate, boolean>();
  const h = ix.byKey.get('gym');
  if (h) for (const e of ix.entries.get(h.id)?.values() ?? []) if (e.state === 'answered') ans.set(e.date, e.value === 'yes');
  for (const [d, yes] of ans) if (yes) days.add(d);
  for (const x of [...ix.snap.exercises, ...ix.snap.cardio]) if (!ans.has(x.date)) days.add(x.date);
  return [...days].filter((d) => d >= from && d <= to).sort();
}

/* ---------------------------------------------------------------- insights */

export const spanDays = (from: ISODate, to: ISODate) => diffDays(from, to) + 1;
