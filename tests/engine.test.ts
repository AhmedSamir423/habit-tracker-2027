import test from 'node:test'; import assert from 'node:assert/strict';
import { make, near } from './helpers.ts';
import * as E from '../src/core/engine.ts';
import { cairoToday, eachDay, addDays, weekStartOf, weekday } from '../src/core/dates.ts';
import { goalProgress, retrospective } from '../src/core/goals.ts';
import { monthReport, yearReport } from '../src/core/wrapped.ts';
import type { Goal } from '../src/core/types.ts';

const goal = (g: Partial<Goal>): any => ({ title: 'G', description: '', category: '', type: 'numeric', startValue: 0, currentValue: 0, targetValue: 100, unit: '', startDate: '2027-01-01', deadline: '2027-12-31', priority: 'medium', status: 'active', done: false, icon: 'target', image: null, notes: '', milestones: [], habitIds: [], agg: 'sum', ...g });

test('dates: Cairo day boundary, summer time, 365 days', () => {
  assert.equal(cairoToday(new Date('2026-12-31T21:59:00Z')), '2026-12-31');
  assert.equal(cairoToday(new Date('2026-12-31T22:00:00Z')), '2027-01-01');
  assert.equal(cairoToday(new Date('2027-07-01T21:00:00Z')), '2027-07-02'); // summer: UTC+3
  assert.equal(eachDay('2027-01-01', '2027-12-31').length, 365);
  assert.equal(weekday('2027-01-01'), 5);
  assert.equal(weekStartOf('2027-01-05', 6), '2027-01-02');
});

test('missing and skipped data never lower a score', () => {
  const { s, id, ix } = make();
  assert.equal(E.scoreRange(ix(), '2027-01-01', '2027-03-15').score, null);
  s.setEntry(id('fajr'), '2027-03-01', 'answered', { performed: true, onTime: true, masjid: true });
  near(E.scoreRange(ix(), '2027-03-01', '2027-03-01').score, 100);
  near(E.scoreRange(ix(), '2027-01-01', '2027-03-15').score, 100);
  s.setEntry(id('usmle'), '2027-03-01', 'skipped');
  near(E.scoreRange(ix(), '2027-03-01', '2027-03-01').score, 100);
  const r = E.scoreRange(ix(), '2027-01-01', '2027-03-15');
  assert.ok(r.coverage! < 1, 'coverage shows how little was recorded');
});

test('weights: default 30/20/15… and renormalising over categories with data', () => {
  const { s, id, ix, cat } = make();
  const d = '2027-03-01';
  s.setEntry(id('fajr'), d, 'answered', { performed: true });         // Deen 100
  s.setEntry(id('gym'), d, 'answered', 'no');                         // Gym 0
  near(E.scoreRange(ix(), d, d).score, (30 * 100) / 50);
  s.setEntry(id('diet'), d, 'answered', 'mostly');                    // Diet 60
  near(E.scoreRange(ix(), d, d).score, (3000 + 0 + 900) / 65);
  const c = s.snapshot().categories.find((x) => x.id === cat('gym'))!;
  s.saveCategory({ ...c, included: false });
  near(E.scoreRange(ix(), d, d).score, 3900 / 45);
});

test('rest day is neutral, completion differs from score', () => {
  const { s, id, ix } = make(); const d = '2027-03-01';
  s.setEntry(id('gym'), d, 'answered', 'rest');
  assert.equal(E.scoreRange(ix(), d, d).score, null);
  s.setEntry(id('fajr'), d, 'answered', { performed: true, onTime: false, masjid: false });
  const r = E.scoreRange(ix(), d, d);
  near(r.score, 70); near(r.completion, 100);
});

test('prayer points ignore unanswered details', () => {
  const p = { prayerPoints: { performed: 70, onTime: 20, masjid: 10 } }, def = { name: '', schedule: { kind: 'daily' as const } };
  near(E.scoreValue('prayer', def, { performed: true, onTime: false }, p), 70 / 90, 1e-9);
  near(E.scoreValue('prayer', def, { performed: false }, p), 0);
  near(E.scoreValue('prayer', def, { performed: true, onTime: true, masjid: false }, p), 0.9, 1e-9);
});

test('targets: at least, at most, between', () => {
  const p = { prayerPoints: { performed: 1, onTime: 0, masjid: 0 } }, sch = { schedule: { kind: 'daily' as const }, name: '' };
  near(E.scoreValue('number', { ...sch, target: 40 }, 30, p), 0.75);
  near(E.scoreValue('number', { ...sch, target: 4, direction: 'max' }, 5, p), 0.75);
  near(E.scoreValue('number', { ...sch, target: 7, targetMax: 9, direction: 'range' }, 8, p), 1);
  near(E.scoreValue('number', { ...sch, target: 7, targetMax: 9, direction: 'range' }, 3.5, p), 0.5);
  assert.equal(E.scoreValue('number', sch, 5, p), null);
  near(E.scoreValue('yesno', { ...sch, goodAnswer: 'no' }, false, p), 1);
});

test('QBank accuracy', () => {
  const { s, id, ix } = make();
  assert.deepEqual(E.qbankParts({ total: 40, correct: 26 }), { total: 40, correct: 26, incorrect: 14, accuracy: 0.65 });
  s.setEntry(id('qbank'), '2027-03-01', 'answered', { total: 40, correct: 26 });
  s.setEntry(id('qbank'), '2027-03-02', 'answered', { total: 10, correct: 9, incorrect: 1 });
  s.setEntry(id('qbank'), '2027-03-03', 'answered', { total: 20 });
  const q = E.qbankStats(ix(), '2027-03-01', '2027-03-31');
  assert.equal(q.total, 70); near(q.accuracy, 70);                     // 35 / 50, unmarked 20 left out
  assert.throws(() => s.setEntry(id('qbank'), '2027-03-04', 'answered', { total: 10, correct: 11 }));
});

test('gym volume, units and records', () => {
  const { s, ix } = make();
  const sets = [{ reps: 10, weight: 60, unit: 'kg' as const }, { reps: 8, weight: 70, unit: 'kg' as const }];
  assert.equal(E.volume(sets, 'kg'), 1160); assert.equal(E.totalReps(sets), 18);
  near(E.volume([{ reps: 10, weight: 100, unit: 'lb' }], 'kg'), 453.592);
  s.saveExercise({ date: '2027-03-01', name: 'Bench Press', notes: '', sets });
  s.saveExercise({ date: '2027-03-05', name: 'bench  press', notes: '', sets: [{ reps: 5, weight: 176.37, unit: 'lb' }] });
  const h = E.exerciseHistory(ix());
  assert.equal(h.length, 1); assert.equal(h[0]!.sessions.length, 2);
  near(h[0]!.best!.weight, 80, 0.01); assert.equal(h[0]!.best!.date, '2027-03-05'); assert.equal(h[0]!.bestVolume!.volume, 1160);
  assert.deepEqual(E.gymDays(ix(), '2027-03-01', '2027-03-31'), ['2027-03-01', '2027-03-05']);
});

test('streaks: a miss breaks, a blank or skipped day does not; backfilling recalculates', () => {
  const { s, id, ix } = make('2027-03-08'); const h = () => ix().byKey.get('usmle')!;
  for (const d of ['2027-03-01', '2027-03-02', '2027-03-04', '2027-03-05']) s.setEntry(id('usmle'), d, 'answered', true);
  let k = E.streak(ix(), h()); assert.equal(k.current, 4); assert.equal(k.blanks, 1);
  s.setEntry(id('usmle'), '2027-03-03', 'answered', false);
  k = E.streak(ix(), h()); assert.equal(k.current, 2); assert.equal(k.longest, 2);
  s.setEntry(id('usmle'), '2027-03-03', 'answered', true);
  k = E.streak(ix(), h()); assert.equal(k.current, 5); assert.equal(k.longest, 5); assert.equal(k.from, '2027-03-01');
});

test('day status and incomplete days', () => {
  const { s, id, ix } = make('2027-01-04');
  const need = () => ix().snap.habits.filter((h) => E.isDue(ix().snap, h, '2027-01-02'));
  assert.equal(E.dayStatus(ix(), '2027-01-02').status, 'empty');
  s.setEntry(id('fajr'), '2027-01-02', 'answered', { performed: true });
  assert.equal(E.dayStatus(ix(), '2027-01-02').status, 'partial');
  s.skipBlank('2027-01-02', need().map((h) => h.id));
  assert.equal(E.dayStatus(ix(), '2027-01-02').status, 'complete');
  assert.deepEqual(s.snapshot().entries.find((e) => e.habitId === id('fajr'))!.value, { performed: true }, 'skip never overwrites');
  assert.deepEqual(E.incompleteDays(ix()).map((d) => d.date), ['2027-01-03', '2027-01-01']);
  assert.equal(E.dayStatus(ix(), '2027-01-05').status, 'future');
});

test('Friday, Monday and Thursday schedules; Ramadan has no built-in dates', () => {
  const { s, ix } = make('2027-06-30');
  const on = (k: string, d: string) => E.applies(ix().snap, ix().byKey.get(k)!, d);
  assert.ok(on('kahf', '2027-01-01')); assert.ok(!on('kahf', '2027-01-02'));
  assert.ok(on('fast-mon', '2027-01-04')); assert.ok(on('fast-thu', '2027-01-07'));
  for (const d of eachDay('2027-01-01', '2027-06-30')) assert.ok(!on('tarawih', d));
  s.startRamadan('2027-02-08');
  assert.ok(on('tarawih', '2027-02-08')); assert.ok(on('tahajjud', '2027-03-01')); assert.ok(!on('tarawih', '2027-02-07')); assert.ok(!on('fast-mon', '2027-02-15'));
  const t = ix().byKey.get('tarawih')!.id; s.setEntry(t, '2027-02-10', 'answered', true);
  s.endRamadan('2027-03-09');
  assert.ok(!on('tarawih', '2027-03-10')); assert.ok(on('tarawih', '2027-02-10'));
  assert.equal(E.habitStats(ix(), ix().byKey.get('tarawih')!, '2027-01-01', '2027-12-31').wins, 1);
  s.startRamadan('2027-06-01'); assert.throws(() => s.startRamadan('2027-06-02'));
});

test('weekly target: scored only once the week is over, and only if logged', () => {
  const { s, id, ix, clock } = make('2027-01-07');                       // week Sat 2 – Fri 8 Jan
  s.setEntry(id('quran'), '2027-01-03', 'answered', 1); s.setEntry(id('quran'), '2027-01-05', 'answered', 0.5);
  assert.equal(ix().periods.length, 0);
  clock.now = new Date('2027-01-20T10:00:00Z');
  const p = ix().periods; assert.equal(p.length, 1); near(p[0]!.score, 0.75); assert.equal(p[0]!.to, '2027-01-08');
  near(E.scoreRange(ix(), '2027-01-02', '2027-01-08').score, 75);
});

test('target and name changes keep history; "all dates" rewrites', () => {
  const { s, id, ix } = make(); const q = id('qbank'); const h = ix().habits.get(q)!;
  s.setEntry(q, '2027-02-01', 'answered', { total: 40 }); s.setEntry(q, '2027-03-10', 'answered', { total: 40 });
  const input = (x: object) => ({ ...h, def: { ...h.versions.at(-1)!.def, ...x } });
  s.updateHabit(q, input({ target: 80, name: 'UWorld' }), '2027-03-01');
  const c = (d: string) => E.scoreRange(ix(), d, d).score;
  near(c('2027-02-01'), 100); near(c('2027-03-10'), 50);
  assert.equal(E.defAt(ix().habits.get(q)!, '2027-02-01').name, 'QBank questions'); assert.equal(E.currentDef(ix().habits.get(q)!).name, 'UWorld');
  s.updateHabit(q, input({ target: 80, name: 'UWorld' }), null); near(c('2027-02-01'), 50);
});

test('custom habits of every type join questionnaire, scores, metrics, reports', () => {
  const { s, ix } = make('2027-02-10');
  const cat = s.saveCategory({ name: 'Arabic', icon: 'star', color: '#fff', weight: 10, included: true, page: 'custom', archived: false });
  const mk = (type: any, def: object) => s.createHabit({ categoryId: cat, type, icon: 'star', color: null, optional: false, hidden: false, scored: true, start: '2027-01-01', def: { name: type, schedule: { kind: 'daily' }, ...def } });
  const o = [{ id: 'a', label: 'A', score: 100 }, { id: 'b', label: 'B', score: 0 }];
  const vals: [number, any][] = [[mk('yesno', {}), true], [mk('choice', { options: o }), 'a'], [mk('number', { target: 10 }), 10], [mk('duration', { target: 30 }), 30], [mk('rating5', {}), 5], [mk('rating10', {}), 10], [mk('multi', { options: o }), ['a', 'b']], [mk('target', { target: 3 }), 3]];
  for (const d of eachDay('2027-01-02', '2027-01-08')) for (const [h, v] of vals) { assert.ok(E.isDue(ix().snap, ix().habits.get(h)!, d)); s.setEntry(h, d, 'answered', v); }
  near(E.categoryScore(E.scoreRange(ix(), '2027-01-02', '2027-01-02'), cat)!.score, 100);
  assert.ok(E.metrics(ix()).some((m) => m.id === `cat:${cat}`) && vals.every(([h]) => E.metrics(ix()).some((m) => m.id === `habit:${h}`)));
  const m = monthReport(ix(), '2027-01');
  assert.equal(m.bestCategory!.category.name, 'Arabic'); assert.equal(m.longest!.streak.longest, 7);
  assert.throws(() => s.setEntry(vals[4]![0], '2027-01-02', 'answered', 6));
});

test('pause excludes days, resume continues, archive keeps records', () => {
  const { s, id, ix, clock } = make('2027-03-01'); const r = id('read');
  s.setEntry(r, '2027-02-20', 'answered', true); s.setHabitStatus(r, 'paused');
  clock.now = new Date('2027-03-10T10:00:00Z'); assert.ok(!E.applies(ix().snap, ix().habits.get(r)!, '2027-03-05'));
  s.setHabitStatus(r, 'active');
  assert.ok(E.applies(ix().snap, ix().habits.get(r)!, '2027-03-10')); assert.ok(!E.applies(ix().snap, ix().habits.get(r)!, '2027-03-05')); assert.ok(E.applies(ix().snap, ix().habits.get(r)!, '2027-02-21'));
  s.setHabitStatus(r, 'archived'); assert.equal(E.habitStats(ix(), ix().habits.get(r)!, '2027-01-01', '2027-12-31').wins, 1);
});

test('goals of every type; linked goals do not double count', () => {
  const { s, id, ix } = make('2027-03-15');
  const p = (g: Partial<Goal>) => { const n = s.saveGoal(goal(g)); return goalProgress(ix(), ix().snap.goals.find((x) => x.id === n)!); };
  let g = p({ startValue: 90, currentValue: 85, targetValue: 80 }); near(g.progress, 50); near(g.remaining, 5); assert.equal(g.daysLeft, 291);
  near(p({ type: 'percent', currentValue: 30 }).progress, 30);
  near(p({ type: 'milestone', milestones: [{ id: '1', title: 'a', done: true }, { id: '2', title: 'b', done: false }] }).progress, 50);
  near(p({ type: 'once', done: true }).progress, 100);
  s.setEntry(id('pages'), '2027-03-01', 'answered', 30); s.setEntry(id('pages'), '2027-03-02', 'answered', 20);
  g = p({ type: 'habit', targetValue: 200, habitIds: [id('pages'), id('pages')] }); assert.equal(g.current, 50); near(g.progress, 25);
  s.setEntry(id('pages'), '2027-03-02', 'answered', 40); near(goalProgress(ix(), ix().snap.goals.at(-1)!).current, 70);
  s.setEntry(id('read'), '2027-03-01', 'answered', true);
  assert.equal(p({ type: 'habit', agg: 'count', targetValue: 10, habitIds: [id('pages'), id('read')] }).current, 2, 'two habits, same day = one day');
  s.setEntry(id('weight'), '2027-03-01', 'answered', 88);
  near(p({ type: 'habit', agg: 'latest', startValue: 90, targetValue: 80, habitIds: [id('weight')] }).progress, 20);
  const r = retrospective(ix()); assert.equal(r.achieved.length, 1); assert.equal(r.achieved.length + r.partial.length + r.unfinished.length, 7);
});

test('correlation needs enough paired days and pairs by date', () => {
  const a = new Map<string, number>(), b = new Map<string, number>();
  eachDay('2027-01-01', '2027-01-13').forEach((d, i) => { a.set(d, i); b.set(d, i * 2); });
  assert.equal(E.correlate(a, b).enough, false);
  a.set('2027-01-14', 13); b.set('2027-01-14', 26); a.set('2027-02-01', 99);
  const c = E.correlate(a, b); near(c.r, 1, 1e-9); assert.equal(c.n, 14);
  near(E.pearson([[1, 2], [2, 1], [3, 4], [4, 3]]), 0.6, 1e-9);
  assert.equal(E.pearson([[1, 1], [1, 2], [1, 3]]), null);
});

test('rolling average skips missing days', () => {
  const s = new Map([['2027-01-01', 10], ['2027-01-03', 20], ['2027-01-05', 30]]);
  assert.deepEqual(E.rolling(s, ['2027-01-03', '2027-01-05', '2027-01-20']), [null, 20, null]);
});

test('monthly comparison and annual report', () => {
  const { s, id, ix } = make('2027-12-31');
  for (let i = 0; i < 10; i++) {
    s.setEntry(id('usmle'), addDays('2027-01-01', i), 'answered', i < 5); s.setEntry(id('usmle'), addDays('2027-02-01', i), 'answered', true);
    s.setEntry(id('read'), addDays('2027-01-01', i), 'answered', true); s.setEntry(id('read'), addDays('2027-02-01', i), 'answered', i < 8);
  }
  const f = monthReport(ix(), '2027-02');
  near(f.previous!.score.score, (50 * 15 + 100 * 5) / 20); near(f.score.score, (100 * 15 + 80 * 5) / 20); near(f.delta, 95 - 62.5);
  assert.equal(f.improvement!.delta, 50); assert.equal(Math.round(f.decline!.delta), -20);
  const y = yearReport(ix()); assert.equal(y.bestMonth!.month, '2027-02'); assert.equal(y.worstMonth!.month, '2027-01');
  assert.equal(monthReport(ix(), '2027-06').hasData, false);
});

test('speed: a full year with every habit indexes quickly', () => {
  const { s, ix } = make('2027-12-31'); const snap = s.snapshot();
  s.tx(() => { for (const h of snap.habits.filter((x) => x.type === 'yesno')) for (const d of eachDay('2027-01-01', '2027-12-31')) s.setEntry(h.id, d, 'answered', true); });
  const x = s.snapshot(), t = performance.now(); E.buildIndex(x, '2027-12-31'); const ms = performance.now() - t;
  assert.ok(ms < 1500, `${ms} ms`); ix();
});
