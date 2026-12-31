import type { ReactNode } from 'react';
import { CalendarCheck, ChevronRight } from 'lucide-react';
import { addDays, eachDay, fmtDate, maxDate, monthStart, weekStartOf, YEAR_START } from '../core/dates.ts';
import { currentDef, dayStatus, exerciseHistory, gymDays, habitStats, incompleteDays, isPeriodic, loggingStreak, periodResult, prayerStats, qbankStats, rolling, scoreRange, series, streak, volume, type RangeScore } from '../core/engine.ts';
import { goalProgress } from '../core/goals.ts';
import { colorOf } from './answer.tsx';
import { HBars, HeatLegend, XY, YearStrip, useChart } from './charts.tsx';
import { Badge, Bar, Button, Empty, Modal, Stat, Tip, cx, f0, f1, pct, plural } from './kit.tsx';
import { useApp } from './state.tsx';

export const TIPS = {
  score: 'Performance score: how well you did, using only the questions you answered. Blank and skipped questions are left out.',
  completion: 'Completion rate: of the scored answers you gave, how many fully met their target.',
  coverage: 'Data coverage: how many of the expected questions you filled in. A low number means the score is based on little information.',
};
export function Dial({ value, size = 128, label, color = 'var(--accent)' }: { value: number | null; size?: number; label: string; color?: string }) {
  const r = size / 2 - 8, c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${pct(value)}`}>
      <svg width={size} height={size} className="-rotate-90"><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--raised)" strokeWidth={9} />{value != null && value > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={9} strokeLinecap="round" strokeDasharray={`${(c * Math.min(100, value)) / 100} ${c}`} />}</svg>
      <div className="absolute inset-0 grid place-content-center text-center"><div className="display num text-[29px] leading-none font-bold">{pct(value)}</div><div className="mt-1 text-[12px] text-soft">{label}</div></div>
    </div>
  );
}
export function Trio({ r }: { r: RangeScore }) {
  return (
    <div className="grid grid-cols-3 gap-4">
      {([['Score', r.score, TIPS.score], ['Completion', r.completion, TIPS.completion], ['Coverage', r.coverage, TIPS.coverage]] as const).map(([l, v, t]) => <div key={l}><div className="flex items-center gap-1 text-[13px] text-soft">{l}<Tip text={t} /></div><div className="display num text-[24px] font-semibold">{pct(v)}</div></div>)}
    </div>
  );
}
export const LowData = ({ r }: { r: RangeScore }) => (r.score != null && r.coverage != null && r.coverage < 50 ? <p className="mt-3 text-[13px] text-warn">Based on limited data: only {pct(r.coverage)} of the expected questions are filled in.</p> : null);

/** Shows the arithmetic behind a score, line by line. */
export function HowScored({ r, title, onClose }: { r: RangeScore; title: string; onClose: () => void }) {
  const { settings: { prayerPoints: p } } = useApp();
  return (
    <Modal wide title={`How the score is made: ${title}`} onClose={onClose}>
      <table className="num w-full text-right text-[14px]"><thead className="text-soft"><tr><th className="py-1.5 text-left font-semibold">Category</th><th className="font-semibold">Answers scored</th><th className="font-semibold">Category score</th><th className="font-semibold">Your weight</th><th className="font-semibold">Weight used</th><th className="font-semibold">Points</th></tr></thead>
        <tbody>{r.categories.map((c) => <tr key={c.category.id} className={cx('border-t border-line', !c.share && 'text-soft')}><td className="py-2 text-left"><span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: c.category.color }} />{c.category.name}</td><td>{c.answers}</td><td>{pct(c.score)}</td><td>{c.weight ? f1(c.weight) : 'left out'}</td><td>{c.share ? `${f1(c.share * 100)}%` : '–'}</td><td>{c.share ? f1(c.share * c.score!) : '–'}</td></tr>)}
          <tr className="border-t-2 border-line font-bold"><td className="py-2 text-left">Overall</td><td>{r.answers}</td><td /><td /><td>{r.score == null ? '–' : '100%'}</td><td>{r.score == null ? '–' : f1(r.score)}</td></tr></tbody></table>
      <ul className="mt-5 max-w-[72ch] list-disc space-y-1.5 pl-5 text-soft">
        <li>A category's score is the average of its scored answers.</li>
        <li>Categories without answers are left out, and the other weights are stretched to fill 100%.</li>
        <li>Blank, skipped, and rest-day answers never count as failure.</li>
        <li>Prayers are worth {p.performed} points for praying, {p.onTime} for on time and {p.masjid} for the masjid. Details you leave blank are not counted.</li>
        <li>Ratings score by share of the maximum (4 out of 5 is 80%). Targets score by how close you came.</li>
        <li>Weekly and monthly targets count once, when the week or month is over.</li>
      </ul>
    </Modal>
  );
}

function Today() {
  const { ix, today, started, go } = useApp();
  if (!started) return <Empty action={<div className="flex gap-2"><Button kind="main" onClick={() => go('/habits')}>Review my habits</Button><Button onClick={() => go('/goals')}>Set 2027 goals</Button></div>}>Tracking starts on Friday, 1 January 2027. Until then you can set up your habits and goals.</Empty>;
  const st = dayStatus(ix, today), r = scoreRange(ix, today, today), log = loggingStreak(ix), month = scoreRange(ix, monthStart(today), today);
  return (<div className="flex flex-col gap-7">
    <div className="flex flex-wrap items-center gap-6">
      <Dial value={st.due ? (st.done / st.due) * 100 : null} label="filled in" />
      <div className="min-w-[200px] flex-1">
        <p className="text-[16px]">{st.status === 'complete' ? 'Everything for today is filled in.' : st.done ? `${plural(st.due - st.done, 'question')} left for today.` : `${plural(st.due, 'question')} for today. It takes about a minute.`}</p>
        <p className="mt-1 text-soft">Today's score so far: <b className="num text-ink">{pct(r.score)}</b>{log > 1 && <>, {log} days logged in a row</>}</p>
        <Button kind="main" className="mt-4 !min-h-12 !px-6 text-[16px]" icon={<CalendarCheck size={19} />} onClick={() => go('/checkin')}>{st.done ? st.status === 'complete' ? 'Review today' : 'Continue check-in' : 'Start check-in'}</Button>
      </div>
    </div>
    {month.answers > 0 && <div className="border-t border-line pt-5"><p className="mb-3 font-semibold">This month so far</p><Trio r={month} /><LowData r={month} /></div>}
  </div>);
}
function Categories() {
  const { ix, today } = useApp();
  const r = scoreRange(ix, maxDate(addDays(today, -29), YEAR_START), today);
  if (!r.answers) return <Empty>Your category scores appear here after your first check-in.</Empty>;
  return <><HBars data={r.categories.filter((c) => !c.category.archived).map((c) => ({ name: c.category.name, value: c.score, color: c.category.color }))} /><LowData r={r} /></>;
}
function Missed() {
  const { ix, go } = useApp();
  const list = incompleteDays(ix);
  if (!list.length) return <p className="text-soft">No earlier days are waiting. Blank days never count as failure.</p>;
  return (
    <div className="flex flex-col gap-1">
      {list.slice(0, 4).map((d) => <button key={d.date} type="button" onClick={() => go(`/checkin/${d.date}`)} className="flex min-h-10 items-center justify-between rounded-lg px-2 text-left hover:bg-raised"><span>{fmtDate(d.date)}<span className="num ml-2 text-[13px] text-soft">{d.done}/{d.due}</span></span><ChevronRight size={16} className="text-soft" /></button>)}
      {list.length > 4 && <Button small kind="ghost" className="self-start" onClick={() => go('/calendar')}>See all {list.length}</Button>}
    </div>
  );
}
function Prayers() {
  const { ix, today, settings } = useApp();
  const from = maxDate(weekStartOf(today, settings.weekStart), YEAR_START), p = prayerStats(ix, from, today);
  if (!p.recorded) return <p className="text-soft">No prayers recorded this week yet.</p>;
  const share = (a: number, b: number) => (b ? (a / b) * 100 : null);
  return <HBars data={[{ name: 'Performed', value: share(p.performed, p.recorded), color: '#199e70' }, { name: 'On time', value: share(p.onTime, p.onTimeKnown), color: '#199e70' }, { name: 'In the masjid', value: share(p.masjid, p.masjidKnown), color: '#199e70' }]} />;
}
function Streaks() {
  const { ix } = useApp();
  const list = ix.snap.habits.filter((h) => h.status === 'active' && h.scored).map((h) => ({ h, s: streak(ix, h) })).filter((x) => x.s.current > 0).sort((a, b) => b.s.current - a.s.current).slice(0, 5);
  if (!list.length) return <Empty>Streaks start with your first completed habit. A blank day never breaks one.</Empty>;
  return (
    <ul className="flex flex-col gap-2.5">{list.map(({ h, s }) => <li key={h.id} className="flex items-center gap-3"><Badge icon={h.icon} color={colorOf(ix, h)} size={32} /><span className="min-w-0 flex-1 truncate">{currentDef(h).name}</span><span className="num"><b className="text-[17px]">{s.current}</b> <span className="text-soft">{s.current === 1 ? s.unit.slice(0, -1) : s.unit}, best {s.longest}</span></span></li>)}</ul>
  );
}
function Trend() {
  const { ix, today } = useApp(), c = useChart();
  const from = maxDate(addDays(today, -29), YEAR_START), s = series(ix, 'score', maxDate(addDays(today, -40), YEAR_START), today);
  const days = eachDay(from, today), roll = rolling(s, days);
  if (s.size < 2) return <Empty>Your trend line appears after two days of check-ins.</Empty>;
  return <XY unit="%" data={days.map((d, i) => ({ x: d, day: s.get(d) ?? null, roll: roll[i] }))} fmtX={(d) => fmtDate(d, 'short')} series={[{ key: 'day', name: 'Each day', color: 'var(--soft)', faint: true }, { key: 'roll', name: '7-day average', color: c.tint() }]} />;
}
function Goals() {
  const { ix, go } = useApp();
  const list = ix.snap.goals.map((g) => ({ g, p: goalProgress(ix, g) })).filter((x) => x.p.state === 'in-progress' || x.p.state === 'upcoming').slice(0, 4);
  if (!list.length) return <Empty action={<Button small onClick={() => go('/goals')}>Add a goal</Button>}>No active goals yet. What should be different by 31 December?</Empty>;
  return <div className="flex flex-col gap-3.5">{list.map(({ g, p }) => <div key={g.id}><div className="mb-1.5 flex justify-between gap-3"><span className="truncate font-semibold">{g.title}</span><span className="num shrink-0 text-soft"><b className="text-ink">{pct(p.progress)}</b> · {plural(p.daysLeft, 'day')} left</span></div><Bar value={p.progress} label={g.title} /></div>)}</div>;
}
function Heat() {
  const { go, settings } = useApp();
  const c = settings.accent;
  return <><YearStrip src={{ kind: 'overall' }} color={c} onPick={(d) => go(`/calendar/${d}`)} /><div className="mt-4"><HeatLegend color={c} /></div></>;
}
function Weekly() {
  const { ix, today } = useApp();
  const list = ix.snap.habits.filter((h) => h.status === 'active' && isPeriodic(currentDef(h)));
  if (!list.length) return <Empty>Habits with a weekly or monthly target show their progress here.</Empty>;
  return <div className="flex flex-col gap-3.5">{list.map((h) => { const p = periodResult(ix, h, today)!, d = currentDef(h); return <div key={h.id}><div className="mb-1.5 flex justify-between"><span className="font-semibold">{d.name}</span><span className="num text-soft"><b className="text-ink">{f1(p.total)}</b> of {f1(p.target)} {d.unit}</span></div><Bar value={(p.total / p.target) * 100} color={colorOf(ix, h)} label={d.name} /></div>; })}</div>;
}
function Study() {
  const { ix, today } = useApp();
  const from = monthStart(today), q = qbankStats(ix, from, today), a = ix.byKey.get('anki-cards'), p = ix.byKey.get('pages');
  return <div className="grid grid-cols-2 gap-4"><Stat label="QBank" value={f0(q.total)} sub="questions" /><Stat label="Accuracy" value={pct(q.accuracy)} />{a && <Stat label="Anki" value={f0(habitStats(ix, a, from, today).total)} sub="cards" />}{p && <Stat label="Reading" value={f0(habitStats(ix, p, from, today).total)} sub="pages" />}</div>;
}
function Gym() {
  const { ix, today, settings } = useApp();
  const from = monthStart(today), v = ix.snap.exercises.filter((x) => x.date >= from).reduce((s, x) => s + volume(x.sets, settings.weightUnit), 0);
  const best = exerciseHistory(ix).filter((h) => h.best).sort((a, b) => (a.best!.date < b.best!.date ? 1 : -1))[0];
  return <div className="flex flex-col gap-4"><Stat label="Sessions" value={gymDays(ix, from, today).length} /><Stat label="Volume lifted" value={<>{f0(v)} <span className="text-[15px] text-soft">{settings.weightUnit}</span></>} />{best && <Stat label={`Latest record: ${best.name}`} value={<span className="text-[19px]">{f1(best.best!.weight)} {settings.weightUnit} × {best.best!.reps}</span>} />}</div>;
}
function Note() {
  const { ix, today } = useApp();
  const r = scoreRange(ix, monthStart(today), today);
  return <><Trio r={r} /><LowData r={r} /></>;
}

export const WIDGETS: Record<string, { name: string; body: () => ReactNode; tip?: string }> = {
  today: { name: 'Today', body: Today }, categories: { name: 'Categories, last 30 days', body: Categories, tip: TIPS.score }, missed: { name: 'Days to fill in', body: Missed },
  prayers: { name: 'Prayers this week', body: Prayers }, streaks: { name: 'Current streaks', body: Streaks, tip: 'Only a recorded miss ends a streak. Blank and skipped days do not.' }, trend: { name: 'Score trend', body: Trend, tip: TIPS.score },
  goals: { name: '2027 goals', body: Goals }, heatmap: { name: 'Year at a glance', body: Heat }, weekly: { name: 'Weekly and monthly targets', body: Weekly },
  study: { name: 'Study this month', body: Study }, gym: { name: 'Gym this month', body: Gym }, month: { name: 'This month in three numbers', body: Note },
};
