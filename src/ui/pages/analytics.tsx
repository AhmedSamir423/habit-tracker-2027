import { useMemo, useState } from 'react';
import { FileText } from 'lucide-react';
import { DAYS, MONTHS, YEAR_START, addDays, eachDay, fmtDate, maxDate, monthEnd } from '../../core/dates.ts';
import { categoryScore, correlate, currentDef, dayScores, habitStats, isPeriodic, metrics, monthlyScores, rolling, scoreRange, series, streak, weekdayAverages, weeklyScores, type Series } from '../../core/engine.ts';
import { colorOf } from '../answer.tsx';
import { ChartCard, Dots, HBars, PieBlock, XY, useChart } from '../charts.tsx';
import { Button, Card, Empty, Field, Page, Segmented, Stat, Tip, cx, f1, pct, plural } from '../kit.tsx';
import { api, useApp } from '../state.tsx';
import { HowScored, LowData, TIPS, Trio } from '../widgets.tsx';
import { HabitChart, useSpan } from './areas.tsx';
import { YearGrid, HeatLegend } from '../charts.tsx';

type Tab = 'overview' | 'compare' | 'habits' | 'links' | 'heat';
export function AnalyticsPage() {
  const { run, toast, started } = useApp(), [tab, setTab] = useState<Tab>('overview'), { from, to, picker, span } = useSpan('90');
  return (
    <Page title="Analytics" sub="Worked out from what you recorded. Blank days are left out, never counted as zero." actions={<Button icon={<FileText size={16} />} disabled={!started} onClick={async () => { const f = await run(() => api.exportReport('summary', null, 'pdf')); if (typeof f === 'string') toast('Report saved', 'good', { label: 'Show file', run: () => api.showFile(f) }); }}>PDF report</Button>}>
      <div className="mb-5 flex flex-wrap justify-between gap-3"><Segmented label="View" value={tab} onChange={setTab} options={[{ id: 'overview', label: 'Overview' }, { id: 'compare', label: 'Compare' }, { id: 'habits', label: 'Habits' }, { id: 'heat', label: 'Heatmaps' }, { id: 'links', label: 'Connections' }]} />{tab !== 'heat' && picker}</div>
      {!started ? <Empty>Analytics begin with your first check-in on 1 January 2027.</Empty> : tab === 'overview' ? <Overview from={from} to={to} label={{ week: 'this week', month: 'this month', 90: 'the last 90 days', year: '2027' }[span]} /> : tab === 'compare' ? <Compare from={from} to={to} /> : tab === 'habits' ? <Habits from={from} to={to} /> : tab === 'heat' ? <Heat /> : <Links from={from} to={to} />}
    </Page>
  );
}
interface P { from: string; to: string }

function Overview({ from, to, label }: P & { label: string }) {
  const { ix } = useApp(), c = useChart(), [how, setHow] = useState(false), [win, setWin] = useState(7), [grain, setGrain] = useState<'day' | 'week' | 'month'>('day');
  const r = scoreRange(ix, from, to), s = useMemo(() => series(ix, 'score', maxDate(addDays(from, -30), YEAR_START), to), [ix, from, to]), days = eachDay(from, to), roll = rolling(s, days, win);
  const scores = dayScores(ix, from, to).sort((a, b) => b.score - a.score), wk = weekdayAverages(ix, from, to);
  const rows = grain === 'day' ? days.map((d, i) => ({ x: d, day: s.get(d) ?? null, roll: roll[i] })) : (grain === 'week' ? weeklyScores(ix, from, to) : monthlyScores(ix).filter((m) => m.to >= from && m.from <= to)).map((b) => ({ x: b.from, day: b.result.score, roll: null }));
  if (!r.answers) return <Empty>Nothing is recorded in this period yet.</Empty>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card title={`Performance, ${label}`} actions={<Button small onClick={() => setHow(true)}>How is this scored?</Button>}><Trio r={r} /><LowData r={r} /><p className="mt-3 text-[13.5px] text-soft">{plural(r.daysLogged, 'day')} logged out of {r.days}. {plural(r.answers, 'scored answer')}.</p></Card>
      <Card title="Best and hardest days"><div className="grid grid-cols-2 gap-4"><div><p className="mb-1 text-[13px] text-soft">Best</p>{scores.slice(0, 3).map((d) => <p key={d.date} className="num flex justify-between"><span>{fmtDate(d.date)}</span><b>{pct(d.score)}</b></p>)}</div><div><p className="mb-1 text-[13px] text-soft">Hardest</p>{scores.length > 3 ? scores.slice(-3).reverse().map((d) => <p key={d.date} className="num flex justify-between"><span>{fmtDate(d.date)}</span><b>{pct(d.score)}</b></p>) : <p className="text-soft">Needs more days.</p>}</div></div></Card>
      <ChartCard title="Score over time" tip={TIPS.score} className="md:col-span-2" actions={<><Segmented label="Group by" value={grain} onChange={setGrain} options={[{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }]} />{grain === 'day' && <select aria-label="Rolling average" className="field !min-h-9 !w-auto !py-1 text-[13.5px]" value={win} onChange={(e) => setWin(+e.target.value)}><option value={7}>7-day average</option><option value={14}>14-day average</option><option value={30}>30-day average</option></select>}</>}
        table={{ head: ['From', 'Score %', ...(grain === 'day' ? [`${win}-day average`] : [])], rows: rows.filter((x) => x.day != null).map((x) => [fmtDate(x.x), x.day, ...(grain === 'day' ? [x.roll ?? null] : [])]) }}>
        <XY key={grain} unit="%" data={rows} fmtX={(d) => grain === 'month' ? MONTHS[+d.slice(5, 7) - 1]!.slice(0, 3) : fmtDate(d, 'short')} series={grain === 'day' ? [{ key: 'day', name: 'Each day', color: 'var(--soft)', faint: true }, { key: 'roll', name: `${win}-day average`, color: c.tint() }] : [{ key: 'day', name: 'Score', color: c.tint(), type: 'bar' }]} />
      </ChartCard>
      <Card title="Where your points come from" tip="How much each category adds to the overall score, after weights."><PieBlock unit=" pts" data={r.categories.filter((x) => x.share).map((x) => ({ name: x.category.name, value: x.share * x.score!, color: x.category.color }))} center={<div><div className="display num text-[25px] font-bold">{pct(r.score)}</div><div className="text-[12px] text-soft">score</div></div>} /></Card>
      <Card title="Category scores"><HBars data={r.categories.filter((x) => !x.category.archived).map((x) => ({ name: x.category.name, value: x.score, color: x.category.color, note: x.coverage != null ? `${pct(x.coverage)} filled` : undefined }))} /></Card>
      <ChartCard title="By weekday" table={{ head: ['Day', 'Score %', 'Days'], rows: DAYS.map((d, i) => [d, wk.days[i]!.average, wk.days[i]!.n]) }}><XY unit="%" data={DAYS.map((d, i) => ({ x: d.slice(0, 3), v: wk.days[i]!.average }))} series={[{ key: 'v', name: 'Average score', color: c.tint(), type: 'bar' }]} /></ChartCard>
      <Card title="Weekdays and weekends" tip="The weekend is Friday and Saturday."><div className="grid grid-cols-2 gap-4"><Stat label="Sunday to Thursday" value={pct(wk.weekday.average)} sub={plural(wk.weekday.n, 'day')} /><Stat label="Friday and Saturday" value={pct(wk.weekend.average)} sub={plural(wk.weekend.n, 'day')} /></div>{wk.weekday.average != null && wk.weekend.average != null && <p className="mt-4 text-soft">{Math.abs(wk.weekday.average - wk.weekend.average) < 2 ? 'No real difference between them.' : `${wk.weekday.average > wk.weekend.average ? 'Weekdays' : 'Weekends'} score ${f1(Math.abs(wk.weekday.average - wk.weekend.average))} points higher.`}</p>}</Card>
      {how && <HowScored r={r} title={label} onClose={() => setHow(false)} />}
    </div>
  );
}

function Compare({ from, to }: P) {
  const { ix, snap } = useApp(), months = monthlyScores(ix), cats = snap.categories.filter((x) => !x.archived);
  const [on, setOn] = useState<number[]>(() => cats.slice(0, 3).map((x) => x.id)), shown = cats.filter((x) => on.includes(x.id)), weeks = weeklyScores(ix, from, to);
  const contrib = months.map((m, i) => ({ x: MONTHS[i]!.slice(0, 3), ...Object.fromEntries(m.result.categories.map((k) => [`c${k.category.id}`, k.share ? k.share * k.score! : null])) }));
  const [a, setA] = useState(0), [b, setB] = useState(1), A = months[a]!.result, B = months[b]!.result;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <ChartCard title="Months" className="md:col-span-2" tip="Each bar is a month's overall score. The colours show how many points each category added." empty={!months.some((m) => m.result.score != null) && 'Months appear once you have scored answers.'} table={{ head: ['Month', 'Score %', 'Completion %', 'Coverage %', 'Days logged'], rows: months.map((m, i) => [MONTHS[i]!, m.result.score, m.result.completion, m.result.coverage, m.result.daysLogged]) }}><XY data={contrib} unit="points" domain={[0, 100]} series={cats.filter((k) => k.included).map((k) => ({ key: `c${k.id}`, name: k.name, color: k.color, type: 'bar' as const, stack: 's' }))} /></ChartCard>
      <ChartCard title="Categories, week by week" className="md:col-span-2" empty={weeks.length < 2 && 'Choose a longer period to compare weeks.'} table={{ head: ['Week from', ...shown.map((x) => x.name)], rows: weeks.map((w) => [fmtDate(w.from), ...shown.map((x) => categoryScore(w.result, x.id)?.score ?? null)]) }}>
        <div className="mb-3 flex flex-wrap gap-2">{cats.map((x) => <button key={x.id} type="button" className="lamp !min-h-8 !px-3 text-[13px]" style={{ '--c': x.color } as React.CSSProperties} aria-pressed={on.includes(x.id)} onClick={() => setOn(on.includes(x.id) ? on.filter((y) => y !== x.id) : [...on, x.id])}>{x.name}</button>)}</div>
        <XY unit="%" fmtX={(d) => fmtDate(d, 'short')} bridge data={weeks.map((w) => ({ x: w.from, ...Object.fromEntries(shown.map((x) => [`c${x.id}`, categoryScore(w.result, x.id)?.score ?? null])) }))} series={shown.map((x) => ({ key: `c${x.id}`, name: x.name, color: x.color }))} /></ChartCard>
      <Card title="Two months side by side" className="md:col-span-2"><div className="mb-4 flex items-center gap-3">{([[a, setA], [b, setB]] as const).map(([v, set], i) => <select key={i} aria-label={`Month ${i + 1}`} className="field !w-auto" value={v} onChange={(e) => set(+e.target.value)}>{MONTHS.map((m, k) => <option key={m} value={k}>{m}</option>)}</select>)}</div>
        <table className="num w-full text-right"><thead className="text-[13px] text-soft"><tr><th className="py-1.5 text-left font-semibold">Category</th><th className="font-semibold">{MONTHS[a]}</th><th className="font-semibold">{MONTHS[b]}</th><th className="font-semibold">Change</th></tr></thead><tbody>{[{ id: 0, name: 'Overall', color: 'transparent', x: A.score, y: B.score }, ...cats.map((k) => ({ id: k.id, name: k.name, color: k.color, x: categoryScore(A, k.id)?.score ?? null, y: categoryScore(B, k.id)?.score ?? null }))].map((k) => <tr key={k.id} className={cx('border-t border-line', !k.id && 'font-bold')}><td className="py-2 text-left"><span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: k.color }} />{k.name}</td><td>{pct(k.x)}</td><td>{pct(k.y)}</td><td className={cx(k.x != null && k.y != null && (k.y > k.x ? 'text-good' : k.y < k.x ? 'text-bad' : ''))}>{k.x != null && k.y != null ? `${k.y >= k.x ? '+' : '−'}${f1(Math.abs(k.y - k.x))}` : '–'}</td></tr>)}</tbody></table></Card>
    </div>
  );
}

function Habits({ from, to }: P) {
  const { ix, snap } = useApp(), list = snap.habits.filter((h) => h.type !== 'text' && (h.status !== 'archived' || ix.entries.has(h.id))), [id, setId] = useState(list.find((h) => h.key === 'qbank')?.id ?? list[0]?.id), h = ix.habits.get(id!);
  const [sort, setSort] = useState<'win' | 'streak' | 'name'>('win');
  const rows = useMemo(() => list.filter((x) => x.scored).map((x) => ({ h: x, s: habitStats(ix, x, from, to), k: streak(ix, x) })).filter((x) => x.s.answered).sort((a, b) => (sort === 'name' ? currentDef(a.h).name.localeCompare(currentDef(b.h).name) : sort === 'streak' ? b.k.longest - a.k.longest : (b.s.winRate ?? -1) - (a.s.winRate ?? -1))), [ix, from, to, sort, snap]);
  if (!h) return <Empty>No habits yet.</Empty>;
  const s = habitStats(ix, h, from, to), k = streak(ix, h), wd = weekdayAverages(ix, from, to, series(ix, h.type === 'prayer' ? 'prayers' : `habit:${h.id}`, from, to)), d = currentDef(h), yes = h.type === 'yesno';
  return (
    <div className="flex flex-col gap-4">
      <Card title="One habit in detail" actions={<select aria-label="Habit" className="field !w-auto" value={h.id} onChange={(e) => setId(+e.target.value)}>{snap.categories.map((c) => { const o = list.filter((x) => x.categoryId === c.id); return o.length ? <optgroup key={c.id} label={c.name}>{o.map((x) => <option key={x.id} value={x.id}>{currentDef(x).name}</option>)}</optgroup> : null; })}</select>}>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5"><Stat label="Answers" value={s.answered} sub={s.skipped ? `${s.skipped} skipped` : undefined} /><Stat label="Success" value={pct(s.winRate)} /><Stat label={yes ? 'Yes answers' : 'Average'} value={s.average == null ? '–' : yes ? s.total : f1(s.average)} sub={yes ? undefined : d.unit} /><Stat label="Current streak" value={k.current} sub={k.blanks ? `${k.unit}, across ${plural(k.blanks, 'blank day')}` : k.unit} /><Stat label="Longest streak" value={k.longest} sub={k.from && k.to ? `${fmtDate(k.from, 'short')} to ${fmtDate(k.to, 'short')}` : k.unit} /></div></Card>
      <div className="grid gap-4 md:grid-cols-2">{h.type !== 'prayer' && <HabitChart key={h.id} metric={`habit:${h.id}`} title={d.name} unit={d.unit} bars={yes || isPeriodic(d)} from={from} to={to} color={colorOf(ix, h)} />}<Card title="Average by weekday"><HBars unit={yes ? '%' : ''} max={yes ? 100 : Math.max(1, ...wd.days.map((x) => x.average ?? 0))} data={DAYS.map((n, i) => ({ name: n, value: wd.days[i]!.average == null ? null : wd.days[i]!.average! * (yes ? 100 : 1), color: colorOf(ix, h) }))} /></Card></div>
      <Card title="All scored habits" actions={<Segmented label="Sort by" value={sort} onChange={setSort} options={[{ id: 'win', label: 'Success' }, { id: 'streak', label: 'Streak' }, { id: 'name', label: 'Name' }]} />}>{rows.length ? <div className="overflow-x-auto"><table className="num w-full text-right"><thead className="text-[13px] text-soft"><tr><th className="py-1.5 text-left font-semibold">Habit</th><th className="font-semibold">Answers</th><th className="font-semibold">Success</th><th className="font-semibold">Score</th><th className="font-semibold">Current</th><th className="font-semibold">Longest</th></tr></thead><tbody>{rows.map((x) => <tr key={x.h.id} className="border-t border-line"><td className="py-2 text-left"><span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: colorOf(ix, x.h) }} />{currentDef(x.h).name}</td><td>{x.s.answered}</td><td>{pct(x.s.winRate)}</td><td>{pct(x.s.score)}</td><td>{x.k.current}</td><td>{x.k.longest}</td></tr>)}</tbody></table></div> : <p className="text-soft">No scored answers in this period.</p>}</Card>
    </div>
  );
}
function Heat() {
  const { snap, settings, go } = useApp(), [id, set] = useState('all'), cat = snap.categories.find((c) => String(c.id) === id), color = !cat || settings.heatColor === 'accent' ? settings.accent : cat.color;
  return <Card title={cat ? cat.name : 'Overall performance'} actions={<select aria-label="Heatmap" className="field !w-auto" value={id} onChange={(e) => set(e.target.value)}><option value="all">Overall</option>{snap.categories.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}><div className="mb-5"><HeatLegend color={color} /></div><YearGrid src={cat ? { kind: 'category', id: cat.id } : { kind: 'overall' }} color={color} onPick={(d) => go(`/calendar/${d}`)} /></Card>;
}

function Links({ from, to }: P) {
  const { ix } = useApp(), c = useChart(), list = useMemo(() => metrics(ix), [ix]), key = (k: string) => `habit:${ix.byKey.get(k)?.id}`;
  const [a, setA] = useState(ix.byKey.has('sleep') ? key('sleep') : list[0]!.id), [b, setB] = useState(ix.byKey.has('mood') ? key('mood') : list[1]!.id), [lag, setLag] = useState(0);
  const data = useMemo(() => new Map<string, Series>(list.map((m) => [m.id, series(ix, m.id, from, to)])), [ix, list, from, to]);
  const A = list.find((m) => m.id === a) ?? list[0]!, B = list.find((m) => m.id === b) ?? list[1]!, r = correlate(data.get(A.id)!, data.get(B.id)!, lag);
  const presets = ([['sleep', 'mood'], ['sleep', 'energy'], ['gym', 'energy'], ['screen', 'sleep'], ['water', 'energy'], ['diet', 'energy']] as const).filter(([x, y]) => ix.byKey.has(x) && ix.byKey.has(y));
  // Only pairs of different habits; a category score is made of its habits, so those pairs would be trivially linked.
  const found = useMemo(() => {
    const hs = list.filter((m) => m.id.startsWith('habit:') && data.get(m.id)!.size >= 20), out: { a: typeof A; b: typeof A; r: number; n: number }[] = [];
    for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) { const x = correlate(data.get(hs[i]!.id)!, data.get(hs[j]!.id)!); if (x.n >= 20 && x.r != null && Math.abs(x.r) >= 0.3) out.push({ a: hs[i]!, b: hs[j]!, r: x.r, n: x.n }); }
    return out.sort((x, y) => Math.abs(y.r) - Math.abs(x.r)).slice(0, 8);
  }, [list, data]);
  const months = monthlyScores(ix), w = ix.byKey.get('weight'), gym = ix.byKey.get('gym');
  const wm = months.filter((m) => m.from <= ix.today).map((m) => ({ x: MONTHS[+m.key.slice(5) - 1]!.slice(0, 3), g: gym ? [...(ix.entries.get(gym.id)?.values() ?? [])].filter((e) => e.value === 'yes' && e.date >= m.from && e.date <= monthEnd(m.from)).length : 0, w: w ? habitStats(ix, w, m.from, m.to).average : null }));
  const pick = (v: string, set: (s: string) => void, label: string) => <Field label={label}><select className="field" value={v} onChange={(e) => set(e.target.value)}>{[...new Set(list.map((m) => m.group))].map((g) => <optgroup key={g} label={g}>{list.filter((m) => m.group === g).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>)}</select></Field>;
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border border-warn/60 px-5 py-3.5"><b>A connection is not a cause.</b> <span className="text-soft">Two things can move together by chance, or because of a third thing. Use these as questions to test, not as answers.</span></div>
      <Card title="Compare any two things"><div className="mb-4 flex flex-wrap gap-2">{presets.map(([x, y]) => <Button key={x + y} small onClick={() => { setA(key(x)); setB(key(y)); }}>{currentDef(ix.byKey.get(x)!).name.replace('?', '')} and {currentDef(ix.byKey.get(y)!).name.toLowerCase()}</Button>)}</div>
        <div className="grid gap-4 sm:grid-cols-3">{pick(A.id, setA, 'First')}{pick(B.id, setB, 'Second')}<Field label="Compare with" tip="Next day checks whether the first thing goes together with the second thing one day later."><select className="field" value={lag} onChange={(e) => setLag(+e.target.value)}><option value={0}>The same day</option><option value={1}>The next day</option></select></Field></div>
        <div className="mt-5 flex flex-wrap items-baseline gap-x-6 gap-y-1"><span className="display text-[21px] font-semibold">{r.label}</span><span className="num text-soft">{r.enough ? <>r = {r.r!.toFixed(2)} <Tip text="r runs from −1 to +1. Near 0 means no straight-line link. Near +1 they rise together; near −1 one rises as the other falls." /> from {plural(r.n, 'day')}</> : `${r.n} of 14 days needed with both recorded`}</span></div>
        {r.enough && <div className="mt-4"><Dots pairs={r.pairs} xName={A.name + (A.unit ? ` (${A.unit})` : '')} yName={B.name + (B.unit ? ` (${B.unit})` : '')} color={c.tint(A.color)} /></div>}</Card>
      <Card title="Strongest connections in this period" tip="Needs at least 20 days with both habits recorded. When many pairs are checked, some will look linked by luck.">{found.length ? found.map((f) => <button key={f.a.id + f.b.id} type="button" onClick={() => { setA(f.a.id); setB(f.b.id); setLag(0); document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' }); }} className="flex w-full items-center justify-between gap-4 border-t border-line py-2.5 text-left first:border-0 hover:text-accent"><span>{f.a.name.replace('?', '')} and {f.b.name.replace('?', '')}</span><span className="num shrink-0 text-soft">{f.r > 0 ? 'rise together' : 'move in opposite directions'}, r = {f.r.toFixed(2)}, {f.n} days</span></button>) : <p className="text-soft">Nothing stands out yet, or there are not enough days.</p>}</Card>
      <div className="grid gap-4 md:grid-cols-2"><ChartCard title="Gym sessions by month" table={{ head: ['Month', 'Sessions'], rows: wm.map((m) => [m.x, m.g]) }}><XY data={wm} unit="sessions" series={[{ key: 'g', name: 'Sessions', color: c.tint('#d95926'), type: 'bar' }]} /></ChartCard><ChartCard title="Average body weight by month" empty={!wm.some((m) => m.w != null) && 'Record your body weight to compare it with gym attendance.'} table={{ head: ['Month', 'Weight'], rows: wm.map((m) => [m.x, m.w]) }}><XY data={wm} unit={w ? currentDef(w).unit : ''} domain="fit" bridge series={[{ key: 'w', name: 'Weight', color: c.tint('#159bb0') }]} /></ChartCard></div>
    </div>
  );
}
