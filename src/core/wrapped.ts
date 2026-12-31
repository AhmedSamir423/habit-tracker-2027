import type { Category, Habit, ISODate } from './types.ts';
import { YEAR_END, YEAR_START, addDays, allMonths, minDate, monthEnd } from './dates.ts';
import {
  currentDef, exerciseHistory, gymDays, habitStats, isPeriodic, prayerStats, qbankStats, rolling, scoreRange, series, streak, volume,
  type HabitStats, type Index, type RangeScore, type Streak,
} from './engine.ts';
import { retrospective } from './goals.ts';

export interface Change { name: string; before: number; after: number; delta: number; color: string }
export interface Report {
  from: ISODate; to: ISODate; score: RangeScore; hasData: boolean;
  bestCategory: { category: Category; score: number } | null;
  ranking: { category: Category; score: number; answers: number }[];
  consistent: { habit: Habit; name: string; stats: HabitStats } | null;
  weakest: { habit: Habit; name: string; stats: HabitStats } | null;
  longest: { habit: Habit; name: string; streak: Streak } | null;
  gym: { sessions: number; volume: number; cardioMinutes: number; topExercise: string | null };
  qbank: ReturnType<typeof qbankStats>;
  anki: { cards: number; days: number };
  reading: { pages: number; days: number; books: string[] };
  quran: number;
  prayers: ReturnType<typeof prayerStats>;
  diet: { yes: number; mostly: number; no: number; score: number | null };
  weight: { first: number; last: number; change: number; n: number; unit: string } | null;
  wellness: { name: string; average: number; unit: string }[];
  bestDay: { date: ISODate; score: number } | null;
  improvement: Change | null; decline: Change | null;
}

const MIN = 4;         // answers needed before a habit can win or lose an award
const MIN_CHANGE = 8;  // answers needed in both periods before a change is worth mentioning
/** Pulls results based on few answers towards 50%, so 28 out of 29 beats 4 out of 4. Used only for ranking. */
const fair = (s: HabitStats, k: 'winRate' | 'score') => ((s[k]! / 100) * s.scored + 1) / (s.scored + 2);

function report(ix: Index, from: ISODate, to: ISODate): Report {
  const score = scoreRange(ix, from, to);
  const ranking = score.categories.filter((c) => c.score != null && c.answers >= 1)
    .map((c) => ({ category: c.category, score: c.score!, answers: c.answers })).sort((a, b) => b.score - a.score);
  const rated = ix.snap.habits.filter((h) => h.scored).map((habit) => ({ habit, name: currentDef(habit).name, stats: habitStats(ix, habit, from, to) }))
    .filter((x) => x.stats.scored >= (isPeriodic(currentDef(x.habit)) ? 2 : MIN));
  const byWin = [...rated].sort((a, b) => fair(b.stats, 'winRate') - fair(a.stats, 'winRate'));
  const byLow = [...rated].sort((a, b) => fair(a.stats, 'score') - fair(b.stats, 'score'));
  const streaks = ix.snap.habits.filter((h) => h.scored && !isPeriodic(currentDef(h)))
    .map((habit) => ({ habit, name: currentDef(habit).name, streak: streak(ix, habit, to, from) }))
    .filter((s) => s.streak.longest > 0).sort((a, b) => b.streak.longest - a.streak.longest);
  const st = (key: string) => { const h = ix.byKey.get(key); return h ? habitStats(ix, h, from, to) : null; };
  const ex = ix.snap.exercises.filter((x) => x.date >= from && x.date <= to);
  const top = exerciseHistory(ix).map((h) => ({ n: h.name, c: h.sessions.filter((s) => s.date >= from && s.date <= to).length })).sort((a, b) => b.c - a.c)[0];
  const dietH = ix.byKey.get('diet'), diet = { yes: 0, mostly: 0, no: 0, score: st('diet')?.score ?? null };
  if (dietH) for (const e of ix.entries.get(dietH.id)?.values() ?? []) if (e.date >= from && e.date <= to && e.state === 'answered') {
    if (e.value === 'yes') diet.yes++; else if (e.value === 'mostly') diet.mostly++; else if (e.value === 'no') diet.no++;
  }
  const bookH = ix.byKey.get('book'), books = new Set<string>();
  if (bookH) for (const e of ix.entries.get(bookH.id)?.values() ?? []) if (e.date >= from && e.date <= to && typeof e.value === 'string' && e.value.trim()) books.add(e.value.trim());
  const w = st('weight'), wDef = ix.byKey.get('weight');
  const days = [...series(ix, 'score', from, to)].sort((a, b) => b[1] - a[1]);
  const wellness = ['sleep', 'mood', 'energy', 'water', 'screen'].flatMap((k) => {
    const s = st(k), h = ix.byKey.get(k);
    return s?.average != null && h ? [{ name: currentDef(h).name, average: s.average, unit: h.type === 'rating5' ? '/ 5' : currentDef(h).unit ?? '' }] : [];
  });
  const anki = st('anki'), cards = st('anki-cards'), read = st('read'), pages = st('pages');
  return {
    from, to, score, ranking, wellness, diet,
    hasData: score.daysLogged > 0 || ex.length > 0 || ix.snap.cardio.some((c) => c.date >= from && c.date <= to),
    bestCategory: ranking[0] ? { category: ranking[0].category, score: ranking[0].score } : null,
    consistent: byWin[0] && byWin[0].stats.winRate! > 0 ? byWin[0] : null,
    weakest: byLow[0] && byLow[0].stats.score! < 80 ? byLow[0] : null,
    longest: streaks[0] ?? null,
    gym: {
      sessions: gymDays(ix, from, to).length, volume: ex.reduce((s, x) => s + volume(x.sets, ix.settings.weightUnit), 0),
      cardioMinutes: ix.snap.cardio.filter((c) => c.date >= from && c.date <= to).reduce((s, c) => s + (c.minutes ?? 0), 0),
      topExercise: top && top.c > 0 ? top.n : null,
    },
    qbank: qbankStats(ix, from, to),
    anki: { cards: cards?.total ?? 0, days: anki?.wins ?? 0 },
    reading: { pages: pages?.total ?? 0, days: read?.wins ?? 0, books: [...books] },
    quran: st('quran')?.total ?? 0,
    prayers: prayerStats(ix, from, to),
    weight: w && w.first != null && w.last != null && w.answered >= 2 && wDef ? { first: w.first, last: w.last, change: w.last - w.first, n: w.answered, unit: currentDef(wDef).unit ?? 'kg' } : null,
    bestDay: days[0] ? { date: days[0][0], score: days[0][1] } : null,
    improvement: null, decline: null,
  };
}

/** Compares habits and categories that have enough answers in both spans. */
function changes(ix: Index, a: [ISODate, ISODate], b: [ISODate, ISODate], min: number): { up: Change | null; down: Change | null } {
  const out: Change[] = [];
  const ra = scoreRange(ix, ...a), rb = scoreRange(ix, ...b);
  for (const c of rb.categories) {
    const p = ra.categories.find((x) => x.category.id === c.category.id);
    if (p?.score != null && c.score != null && p.answers >= min && c.answers >= min) out.push({ name: c.category.name, before: p.score, after: c.score, delta: c.score - p.score, color: c.category.color });
  }
  for (const h of ix.snap.habits.filter((x) => x.scored)) {
    const x = habitStats(ix, h, ...a), y = habitStats(ix, h, ...b);
    if (x.scored >= min && y.scored >= min) out.push({ name: currentDef(h).name, before: x.score!, after: y.score!, delta: y.score! - x.score!, color: h.color ?? ix.cats.get(h.categoryId)!.color });
  }
  out.sort((x, y) => y.delta - x.delta);
  const up = out[0], down = out.at(-1);
  return { up: up && up.delta >= 1 ? up : null, down: down && down.delta <= -1 ? down : null };
}

export interface MonthReport extends Report { month: string; previous: Report | null; delta: number | null; inProgress: boolean }
export function monthReport(ix: Index, month: string): MonthReport {
  const from = `${month}-01`, to = monthEnd(from);
  const r = report(ix, from, minDate(to, ix.today) < from ? to : minDate(to, ix.today));
  const pTo = addDays(from, -1), pFrom = pTo.slice(0, 7) + '-01';
  const prev = pFrom >= YEAR_START ? report(ix, pFrom, pTo) : null;
  const previous = prev?.hasData ? prev : null;
  if (previous) { const c = changes(ix, [pFrom, pTo], [from, r.to], MIN_CHANGE); r.improvement = c.up; r.decline = c.down; }
  return {
    ...r, month, previous, inProgress: ix.today >= from && ix.today <= to,
    delta: previous?.score.score != null && r.score.score != null ? r.score.score - previous.score.score : null,
  };
}

export interface YearReport extends Report {
  months: { month: string; score: number | null; daysLogged: number }[];
  bestMonth: { month: string; score: number } | null; worstMonth: { month: string; score: number } | null;
  goals: ReturnType<typeof retrospective>; weightTrend: { date: ISODate; value: number }[]; inProgress: boolean;
}
export function yearReport(ix: Index): YearReport {
  const r = report(ix, YEAR_START, minDate(YEAR_END, ix.today) < YEAR_START ? YEAR_END : minDate(YEAR_END, ix.today));
  const months = allMonths().map((m) => {
    const s = scoreRange(ix, `${m}-01`, monthEnd(`${m}-01`));
    return { month: m, score: s.score, daysLogged: s.daysLogged };
  });
  // A month needs a week of records before it can be called best or worst.
  const ranked = months.filter((m) => m.score != null && m.daysLogged >= 7).sort((a, b) => b.score! - a.score!);
  if (ranked.length >= 2) {
    const order = ranked.map((m) => m.month).sort(), a = order[0]!, b = order.at(-1)!;
    const c = changes(ix, [`${a}-01`, monthEnd(`${a}-01`)], [`${b}-01`, minDate(monthEnd(`${b}-01`), ix.today)], MIN_CHANGE);
    r.improvement = c.up; r.decline = c.down;
  }
  const wh = ix.byKey.get('weight'), ws = wh ? series(ix, `habit:${wh.id}`) : new Map<string, number>();
  const dates = [...ws.keys()], roll = rolling(ws, dates, 14, 1);
  return {
    ...r, months, inProgress: ix.today < YEAR_END,
    bestMonth: ranked[0] ? { month: ranked[0].month, score: ranked[0].score! } : null,
    worstMonth: ranked.length > 1 ? { month: ranked.at(-1)!.month, score: ranked.at(-1)!.score! } : null,
    goals: retrospective(ix), weightTrend: dates.map((date, i) => ({ date, value: roll[i]! })),
  };
}
