import { useMemo, useState, type ReactNode } from 'react';
import { Copy, Moon, Pencil, Plus, Trash2, Trophy } from 'lucide-react';
import { MONTHS, YEAR_END, YEAR_START, addDays, allMonths, eachDay, fmtDate, inYear, isDate, maxDate, minDate, monthEnd, monthStart, weekStartOf } from '../../core/dates.ts';
import { categoryScore, convert, currentDef, entryOf, exerciseHistory, gymDays, habitStats, isPeriodic, monthlyScores, periodResult, prayerStats, qbankStats, rolling, scoreRange, series, totalReps, volume } from '../../core/engine.ts';
import type { Cardio, Category, GymExercise, GymSet, ISODate } from '../../core/types.ts';
import { Question, colorOf } from '../answer.tsx';
import { ChartCard, HBars, PieBlock, XY, useChart, type Serie } from '../charts.tsx';
import { Button, Card, Empty, Field, IconButton, Modal, NumberInput, Page, Segmented, Stat, f0, f1, pct, plural } from '../kit.tsx';
import { api, useApp } from '../state.tsx';
import { TIPS } from '../widgets.tsx';
import { DateBar, HabitLine, questionsFor } from './daily.tsx';
import { HabitEditor } from './habits.tsx';

type Span = 'week' | 'month' | '90' | 'year';
export function useSpan(initial: Span = 'month') {
  const { today, settings } = useApp(), [span, set] = useState<Span>(initial);
  const from = maxDate(span === 'week' ? weekStartOf(today, settings.weekStart) : span === 'month' ? monthStart(today) : span === '90' ? addDays(today, -89) : YEAR_START, YEAR_START);
  const picker = <Segmented label="Period" value={span} onChange={set} options={[{ id: 'week', label: 'This week' }, { id: 'month', label: 'This month' }, { id: '90', label: '90 days' }, { id: 'year', label: '2027' }]} />;
  return { from, to: today, span, picker };
}

/** A habit's values over time: thin marks for each day, a rolling average on top. */
export function HabitChart({ metric, title, from, to, unit, color, bars, tip }: { metric: string; title: string; from: ISODate; to: ISODate; unit?: string; color: string; bars?: boolean; tip?: string }) {
  const { ix } = useApp(), c = useChart(), tint = c.tint(color);
  const s = useMemo(() => series(ix, metric, maxDate(addDays(from, -7), YEAR_START), to), [ix, metric, from, to]);
  const days = eachDay(from, to), roll = rolling(s, days), n = days.filter((d) => s.has(d)).length;
  const list: Serie[] = bars ? [{ key: 'v', name: title, color: tint, type: 'bar' }] : [{ key: 'v', name: 'Each day', color: tint, faint: true }, { key: 'avg', name: '7-day average', color: tint }];
  return (
    <ChartCard title={title} tip={tip} empty={n < 2 && 'This chart appears once two days are recorded in this period.'} table={{ head: ['Date', title + (unit ? ` (${unit})` : '')], rows: days.filter((d) => s.has(d)).map((d) => [fmtDate(d), s.get(d)!]) }}>
      <XY data={days.map((d, i) => ({ x: d, v: s.get(d) ?? null, avg: roll[i] }))} series={list} unit={unit} fmtX={(d) => fmtDate(d, 'short')} domain={bars ? undefined : unit === '%' ? [0, 100] : unit === '/ 5' ? [0, 5] : unit === '/ 10' ? [0, 10] : 'fit'} bridge={!bars} />
    </ChartCard>
  );
}
function MonthBars({ cat }: { cat: Category }) {
  const { ix } = useApp(), c = useChart(), m = monthlyScores(ix).map((b, i) => ({ x: MONTHS[i]!.slice(0, 3), v: categoryScore(b.result, cat.id)?.score ?? null }));
  return <ChartCard title={`${cat.name} by month`} tip={TIPS.score} empty={!m.some((x) => x.v != null) && 'Monthly bars appear after your first scored answer.'} table={{ head: ['Month', 'Score %'], rows: m.map((x) => [x.x, x.v]) }}><XY data={m} unit="%" series={[{ key: 'v', name: 'Score', color: c.tint(cat.color), type: 'bar' }]} /></ChartCard>;
}

function useDay() {
  const { today, route, go } = useApp(), q = route.at(-1), date = q && isDate(q) && inYear(q) && q <= today ? q : today;
  const base = route.filter((r) => !isDate(r)).join('/');
  return { date, setDate: (d: ISODate) => go(`/${base}/${d}`) };
}
function DayQuestions({ cats, date }: { cats: Category[]; date: ISODate }) {
  const { ix } = useApp(), secs = questionsFor(ix, date, true).filter((s) => cats.some((c) => c.id === s.cat.id));
  if (!secs.length) return <Empty>Nothing is scheduled for this day.</Empty>;
  return <>{secs.map((s) => <section key={s.cat.id} className="mt-4 overflow-hidden rounded-2xl border border-line bg-panel">{cats.length > 1 && <h2 className="flex items-center gap-2.5 px-5 pt-4 pb-1 text-[16.5px] font-semibold"><span className="h-4 w-1 rounded-full" style={{ background: s.cat.color }} />{s.cat.name}</h2>}{[...s.main, ...s.extra].map((h) => <Question key={h.id} habit={h} date={date} />)}</section>)}</>;
}
const NotYet = () => <Empty>Recording opens on 1 January 2027. You can already add and adjust habits.</Empty>;

function AreaPage({ title, sub, cats, addLabel, children, extra }: { title: string; sub: string; cats: Category[]; addLabel: string; children?: (span: { from: ISODate; to: ISODate }) => ReactNode; extra?: ReactNode }) {
  const { ix, started, snap } = useApp(), { date, setDate } = useDay(), { from, to, picker } = useSpan(), [add, setAdd] = useState(false);
  const habits = snap.habits.filter((h) => cats.some((c) => c.id === h.categoryId) && h.type !== 'text' && (h.status !== 'archived' || ix.entries.has(h.id)));
  return (
    <Page title={title} sub={sub} actions={<Button icon={<Plus size={17} />} onClick={() => setAdd(true)}>{addLabel}</Button>}>
      {extra}
      {started ? <><DateBar date={date} onChange={setDate} /><DayQuestions cats={cats} date={date} /></> : <NotYet />}
      <div className="mt-9 mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-[21px] font-bold">Progress</h2>{picker}</div>
      {children?.({ from, to })}
      <Card title="Habits" className="mt-4">{habits.map((h) => <HabitLine key={h.id} h={h} from={from} to={to} />)}</Card>
      {add && <HabitEditor habit={null} categoryId={cats[0]?.id} onClose={() => setAdd(false)} />}
    </Page>
  );
}
const byPage = (cats: Category[], p: Category['page']) => cats.filter((c) => c.page === p && !c.archived);

/* -------------------------------------------------------------------- deen */

export function DeenPage() {
  const { snap, ix, today } = useApp(), cats = byPage(snap.categories, 'deen');
  const prayers = snap.habits.filter((h) => h.type === 'prayer'), quran = ix.byKey.get('quran'), c = useChart(), color = cats[0]?.color ?? '#199e70';
  return (
    <AreaPage title="Deen" sub="Prayers, Friday, fasting, Quran and any worship habit you add." cats={cats} addLabel="Add worship habit" extra={<Ramadan />}>
      {({ from, to }) => {
        const p = prayerStats(ix, from, to), share = (a: number, b: number) => (b ? (a / b) * 100 : null);
        const weeks: { x: string; v: number | null }[] = [];
        if (quran) for (let d = YEAR_START; d <= today;) { const r = periodResult(ix, quran, d); if (!r) break; weeks.push({ x: r.from, v: r.logged ? r.total : null }); d = addDays(r.to, 1); }
        return <>
          <div className="grid gap-4 md:grid-cols-2">
            <Card title="Five daily prayers" tip="Shares are worked out only from prayers you recorded.">
              {p.recorded ? <div className="grid grid-cols-3 gap-4"><Stat label="Performed" value={pct(share(p.performed, p.recorded))} sub={`${p.performed} of ${p.recorded} recorded`} /><Stat label="On time" value={pct(share(p.onTime, p.onTimeKnown))} sub={plural(p.onTime, 'prayer')} /><Stat label="In masjid" value={pct(share(p.masjid, p.masjidKnown))} sub={plural(p.masjid, 'prayer')} /></div> : <Empty>No prayers recorded in this period.</Empty>}
            </Card>
            <Card title="On time, by prayer">{p.onTimeKnown ? <HBars data={prayers.map((h) => { const x = prayerStats(ix, from, to, h); return { name: currentDef(h).name, value: share(x.onTime, x.onTimeKnown), color: c.tint(color), note: x.recorded ? `${x.performed}/${x.recorded} performed` : undefined }; })} /> : <Empty>Mark prayers as on time or delayed to compare them here.</Empty>}</Card>
            <ChartCard title="Quran pages by week" empty={!weeks.some((w) => w.v) && 'Pages you log on any day are added up by week here.'} table={{ head: ['Week from', 'Pages'], rows: weeks.map((w) => [fmtDate(w.x), w.v]) }}>
              <XY data={weeks} fmtX={(d) => fmtDate(d, 'short')} unit="pages" series={[{ key: 'v', name: 'Pages', color: c.tint(color), type: 'bar' }]} refY={quran && isPeriodic(currentDef(quran)) ? { y: (currentDef(quran).schedule as { target: number }).target, label: 'Weekly target' } : undefined} />
            </ChartCard>
            {cats[0] && <MonthBars cat={cats[0]} />}
          </div></>;
      }}
    </AreaPage>
  );
}
function Ramadan() {
  const { snap, today, run, ask, started } = useApp(), on = snap.ramadan.find((r) => !r.end), [modal, setModal] = useState(false);
  const [start, setStart] = useState(today), [end, setEnd] = useState(today);
  const past = snap.ramadan.filter((r) => r.end);
  return (
    <div className="mb-5 flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-panel px-5 py-4" style={on ? { borderColor: '#c98500', boxShadow: '0 0 28px -14px #e8a33d' } : undefined}>
      <Moon size={22} color="#e8a33d" fill={on ? '#e8a33d' : 'none'} /><div className="min-w-0 flex-1"><b>{on ? 'Ramadan mode is on' : 'Ramadan mode is off'}</b><p className="text-[13.5px] text-soft">{on ? `Since ${fmtDate(on.start)}. Tarawih and Tahajjud are in your daily check-in.` : 'Turn it on when Ramadan begins. It adds Tarawih and Tahajjud. All records stay when it is turned off.'}{past.length > 0 && ` Earlier: ${past.map((r) => `${fmtDate(r.start, 'short')} to ${fmtDate(r.end!, 'short')}`).join(', ')}.`}</p></div>
      {past.length > 0 && <Button small kind="ghost" onClick={async () => { const r = past.at(-1)!; if (await ask({ title: 'Reopen this Ramadan period?', body: `${fmtDate(r.start)} to ${fmtDate(r.end!)} will be marked as still going on. Records are not changed.`, yes: 'Reopen' })) run(() => api.updateRamadan(r.id, r.start, null)); }} disabled={!!on}>Reopen</Button>}
      <Button kind={on ? 'plain' : 'main'} disabled={!started && !on} onClick={() => { setStart(today); setEnd(today); setModal(true); }}>{on ? 'Turn off' : 'Turn on'}</Button>
      {modal && <Modal title={on ? 'Turn off Ramadan mode' : 'Turn on Ramadan mode'} onClose={() => setModal(false)} footer={<><Button onClick={() => setModal(false)}>Cancel</Button><Button kind="main" onClick={async () => { if (await run<unknown>(() => (on ? api.endRamadan(end) : api.startRamadan(start)), on ? 'Ramadan mode is off. All records are kept.' : 'Ramadan mode is on')) setModal(false); }}>{on ? 'Turn off' : 'Turn on'}</Button></>}>
        {on ? <Field label="Last day of Ramadan" hint="Tarawih and Tahajjud stay visible for the days up to this one."><input type="date" className="field" min={on.start} max={YEAR_END} value={end} onChange={(e) => setEnd(e.target.value)} /></Field> : <Field label="First day of Ramadan" hint="If it already began, choose the earlier date and fill in the missed nights."><input type="date" className="field" min={YEAR_START} max={YEAR_END} value={start} onChange={(e) => setStart(e.target.value)} /></Field>}
      </Modal>}
    </div>
  );
}

/* --------------------------------------------------------------------- gym */

export function GymPage() {
  const { snap, ix, today, settings, run, started, ask } = useApp(), { date, setDate } = useDay(), cats = byPage(snap.categories, 'gym'), c = useChart();
  const { from, to, picker } = useSpan('90'), unit = settings.weightUnit, color = c.tint(cats[0]?.color ?? '#d95926');
  const [edit, setEdit] = useState<Partial<GymExercise> | null>(null), [card, setCard] = useState<Partial<Cardio> | null>(null);
  const hist = useMemo(() => exerciseHistory(ix), [ix]), [pick, setPick] = useState(''), h = hist.find((x) => x.name === pick) ?? hist[0];
  const mine = snap.exercises.filter((x) => x.date === date), cardio = snap.cardio.filter((x) => x.date === date), last = [...new Set(snap.exercises.map((x) => x.date))].filter((d) => d < date).at(-1);
  const weeks = useMemo(() => { const out: { x: string; n: number; v: number; m: number }[] = []; for (let d = weekStartOf(YEAR_START, settings.weekStart); d <= today; d = addDays(d, 7)) { const a = maxDate(d, YEAR_START), b = minDate(addDays(d, 6), YEAR_END); if (b < from) continue; out.push({ x: a, n: gymDays(ix, a, b).length, v: snap.exercises.filter((x) => x.date >= a && x.date <= b).reduce((s, x) => s + volume(x.sets, unit), 0), m: snap.cardio.filter((x) => x.date >= a && x.date <= b).reduce((s, x) => s + (x.minutes ?? 0), 0) }); } return out; }, [ix, from, today, unit, settings.weekStart, snap]);
  const total = mine.reduce((s, x) => s + volume(x.sets, unit), 0), hs = h?.sessions.filter((s) => s.date >= from) ?? [];
  const intensity = (['easy', 'moderate', 'hard'] as const).map((k, i) => ({ name: k[0]!.toUpperCase() + k.slice(1), value: snap.cardio.filter((x) => x.date >= from && x.intensity === k).reduce((s, x) => s + (x.minutes ?? 0), 0), color: `color-mix(in oklab, ${color} ${[40, 68, 100][i]}%, var(--panel))` }));
  const saved = async (fn: () => Promise<unknown>) => {
    const ok = await run(fn, 'Workout saved'); if (!ok) return false;
    const g = ix.byKey.get('gym'); // logging a workout answers "Gym today?" when it is still blank
    if (g && !entryOf(ix, g.id, date)) await run(() => api.setEntry(g.id, date, 'answered', 'yes'));
    return true;
  };
  return (
    <Page title="Gym" sub="Log what you lifted and your cardio. Totals, progress and records are worked out for you.">
      {started ? <>
        <DateBar date={date} onChange={setDate} /><DayQuestions cats={cats} date={date} />
        <Card className="mt-4" title={`Exercises, ${fmtDate(date)}`} actions={<>{!mine.length && last && <Button small icon={<Copy size={14} />} onClick={() => saved(async () => { for (const x of snap.exercises.filter((y) => y.date === last)) await api.saveExercise({ date, name: x.name, notes: '', sets: x.sets }); })}>Copy workout from {fmtDate(last, 'short')}</Button>}<Button small kind="main" icon={<Plus size={15} />} onClick={() => setEdit({ date })}>Add exercise</Button></>}>
          {!mine.length ? <p className="text-soft">No exercises logged for this day.</p> : <>
            {mine.map((x) => <div key={x.id} className="flex items-center gap-4 border-t border-line py-3 first:border-0"><div className="min-w-0 flex-1"><b>{x.name}</b><div className="num mt-1 flex flex-wrap gap-1.5 text-[13px]">{x.sets.map((s, i) => <span key={i} className="rounded-md bg-raised px-2 py-0.5">{s.weight ? `${f1(s.weight)} ${s.unit} × ${s.reps}` : `${s.reps} reps`}</span>)}</div>{x.notes && <p className="mt-1 text-[13px] text-soft">{x.notes}</p>}</div>
              <div className="num text-right text-[13.5px]"><b>{f0(volume(x.sets, unit))}</b> {unit}<div className="text-soft">{totalReps(x.sets)} reps</div></div>
              <IconButton label={`Edit ${x.name}`} onClick={() => setEdit(x)}><Pencil size={16} /></IconButton><IconButton label={`Delete ${x.name}`} onClick={async () => (await ask({ title: `Delete ${x.name}?`, body: `This removes its ${plural(x.sets.length, 'set')} on ${fmtDate(date)}.`, yes: 'Delete', danger: true })) && run(() => api.deleteExercise(x.id), 'Exercise deleted')}><Trash2 size={16} /></IconButton></div>)}
            <div className="num mt-2 flex justify-end gap-6 border-t border-line pt-3"><span className="text-soft">Total repetitions <b className="text-ink">{f0(mine.reduce((s, x) => s + totalReps(x.sets), 0))}</b></span><span className="text-soft">Total volume <b className="text-ink" data-testid="volume">{f0(total)} {unit}</b></span></div></>}
        </Card>
        <Card className="mt-4" title="Cardio" actions={<Button small icon={<Plus size={15} />} onClick={() => setCard({ date })}>Add cardio</Button>}>
          {!cardio.length ? <p className="text-soft">No cardio logged for this day.</p> : cardio.map((x) => <div key={x.id} className="flex items-center gap-4 border-t border-line py-3 first:border-0"><div className="min-w-0 flex-1"><b>{x.activity}</b><div className="num text-[13.5px] text-soft">{[x.minutes != null && `${f1(x.minutes)} min`, x.distance != null && `${f1(x.distance)} ${x.distanceUnit}`, x.steps != null && `${f0(x.steps)} steps`, x.intensity].filter(Boolean).join(', ')}{x.notes && <div>{x.notes}</div>}</div></div><IconButton label={`Edit ${x.activity}`} onClick={() => setCard(x)}><Pencil size={16} /></IconButton><IconButton label={`Delete ${x.activity}`} onClick={async () => (await ask({ title: `Delete ${x.activity}?`, body: `Logged on ${fmtDate(date)}.`, yes: 'Delete', danger: true })) && run(() => api.deleteCardio(x.id), 'Cardio deleted')}><Trash2 size={16} /></IconButton></div>)}
        </Card></> : <NotYet />}
      <div className="mt-9 mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-[21px] font-bold">Progress</h2>{picker}</div>
      <div className="grid gap-4 md:grid-cols-2">
        <ChartCard title="Workouts per week" empty={!weeks.some((w) => w.n) && 'Weekly bars appear after your first workout.'} table={{ head: ['Week from', 'Workouts'], rows: weeks.map((w) => [fmtDate(w.x), w.n]) }}><XY data={weeks} fmtX={(d) => fmtDate(d, 'short')} unit="workouts" domain={[0, 7]} series={[{ key: 'n', name: 'Workouts', color, type: 'bar' }]} /></ChartCard>
        <ChartCard title="Weekly volume" tip="Total volume is weight × repetitions, added up over every set." empty={!weeks.some((w) => w.v) && 'Log sets with weight to see your weekly volume.'} table={{ head: ['Week from', `Volume (${unit})`], rows: weeks.map((w) => [fmtDate(w.x), w.v]) }}><XY data={weeks} fmtX={(d) => fmtDate(d, 'short')} unit={unit} series={[{ key: 'v', name: 'Volume', color, type: 'area' }]} /></ChartCard>
        <ChartCard title={h ? `${h.name}: heaviest set` : 'Exercise progress'} className="md:col-span-2" actions={hist.length > 0 && <select aria-label="Exercise" className="field !min-h-8 !w-auto !py-1" value={h?.name} onChange={(e) => setPick(e.target.value)}>{hist.map((x) => <option key={x.name}>{x.name}</option>)}</select>} empty={!h && 'Log an exercise to follow its progress.'} table={{ head: ['Date', `Heaviest (${unit})`, 'Reps', `Volume (${unit})`], rows: hs.map((s) => [fmtDate(s.date), s.top, s.topReps, s.volume]) }}>
          {hs.length ? <XY data={hs.map((s) => ({ x: s.date, t: s.top }))} fmtX={(d) => fmtDate(d, 'short')} unit={unit} domain="fit" series={[{ key: 't', name: 'Heaviest set', color }]} /> : <p className="text-soft">Not trained in this period.</p>}
        </ChartCard>
        <Card title={<><Trophy size={17} color="#e8a33d" /> Personal records</>} className="md:col-span-2">{hist.length ? <div className="overflow-x-auto"><table className="num w-full text-left"><thead className="text-[13px] text-soft"><tr><th className="py-1.5 font-semibold">Exercise</th><th className="font-semibold">Heaviest set</th><th className="font-semibold">Best session volume</th><th className="font-semibold">Most repetitions</th><th className="font-semibold">Sessions</th></tr></thead><tbody>{hist.map((x) => <tr key={x.name} className="border-t border-line"><td className="py-2 font-semibold">{x.name}</td><td>{f1(x.best!.weight)} {unit} × {x.best!.reps} <span className="text-[13px] text-soft">{fmtDate(x.best!.date, 'short')}</span></td><td>{f0(x.bestVolume!.volume)} {unit}</td><td>{x.mostReps!.reps}</td><td>{x.sessions.length}</td></tr>)}</tbody></table></div> : <p className="text-soft">Your best sets appear here automatically.</p>}</Card>
        <ChartCard title="Cardio minutes per week" empty={!weeks.some((w) => w.m) && 'Log cardio to see your weekly minutes.'} table={{ head: ['Week from', 'Minutes'], rows: weeks.map((w) => [fmtDate(w.x), w.m]) }}><XY data={weeks} fmtX={(d) => fmtDate(d, 'short')} unit="min" series={[{ key: 'm', name: 'Minutes', color, type: 'bar' }]} /></ChartCard>
        <Card title="Cardio by intensity"><PieBlock data={intensity} donut={false} unit=" min" /></Card>
      </div>
      <Card title="Habits" className="mt-4">{snap.habits.filter((x) => cats.some((k) => k.id === x.categoryId)).map((x) => <HabitLine key={x.id} h={x} from={from} to={to} />)}</Card>
      {edit && <ExerciseForm init={edit} names={hist.map((x) => x.name)} prev={(n) => hist.find((x) => x.name.toLowerCase() === n.trim().toLowerCase()) && [...snap.exercises].reverse().find((x) => x.name.toLowerCase() === n.trim().toLowerCase() && x.id !== edit.id)} onClose={() => setEdit(null)} onSave={async (x) => { if (await saved(() => api.saveExercise(x))) setEdit(null); }} />}
      {card && <CardioForm init={card} onClose={() => setCard(null)} onSave={async (x) => { if (await saved(() => api.saveCardio(x))) setCard(null); }} />}
    </Page>
  );
}
function ExerciseForm({ init, names, prev, onClose, onSave }: { init: Partial<GymExercise>; names: string[]; prev: (n: string) => GymExercise | undefined | false; onClose: () => void; onSave: (x: GymExercise) => void }) {
  const { settings } = useApp(), [unit, setUnit] = useState(init.sets?.[0]?.unit ?? settings.weightUnit), [name, setName] = useState(init.name ?? ''), [notes, setNotes] = useState(init.notes ?? '');
  const [sets, setSets] = useState<{ reps: number | null; weight: number | null }[]>(init.sets?.map((s) => ({ reps: s.reps, weight: s.weight })) ?? [{ reps: null, weight: null }]);
  const before = name ? prev(name) : undefined, good: GymSet[] = sets.filter((s) => s.reps != null).map((s) => ({ reps: s.reps!, weight: s.weight ?? 0, unit }));
  const put = (i: number, p: Partial<GymSet>) => setSets((a) => a.map((s, k) => (k === i ? { ...s, ...p } : s)));
  return (
    <Modal title={init.id ? 'Edit exercise' : 'Add exercise'} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button kind="main" disabled={!name.trim() || !good.length} onClick={() => onSave({ ...(init as GymExercise), name, notes, sets: good })}>Save exercise</Button></>}>
      <div className="flex flex-col gap-4">
        <Field label="Exercise"><input className="field" list="ex-names" autoFocus={!init.id} value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: Bench press" /></Field><datalist id="ex-names">{[...new Set([...names, 'Bench press', 'Squat', 'Deadlift', 'Overhead press', 'Lat pulldown', 'Seated row', 'Leg press', 'Biceps curl', 'Triceps pushdown', 'Pull-up'])].map((n) => <option key={n} value={n} />)}</datalist>
        {before && !init.id && <button type="button" className="rounded-lg border border-line bg-raised px-3 py-2 text-left text-[13.5px] hover:border-soft" onClick={() => { setUnit(before.sets[0]!.unit); setSets(before.sets.map((s) => ({ reps: s.reps, weight: s.weight }))); }}><b>Use last time</b> <span className="num text-soft">({fmtDate(before.date, 'short')}: {before.sets.map((s) => `${f1(s.weight)}×${s.reps}`).join(', ')})</span></button>}
        <div><div className="mb-2 flex items-center justify-between"><b>Sets</b><Segmented label="Weight unit" value={unit} onChange={(u) => { setSets((a) => a.map((s) => ({ ...s, weight: s.weight == null ? null : Math.round(convert(s.weight, unit, u) * 10) / 10 }))); setUnit(u); }} options={[{ id: 'kg', label: 'kg' }, { id: 'lb', label: 'lb' }]} /></div>
          <div className="num grid grid-cols-[28px_1fr_1fr_36px] items-center gap-2 text-[13px] text-soft"><span /><span>Weight ({unit})</span><span>Repetitions</span><span />{sets.map((s, i) => <SetRow key={i} i={i} s={s} put={put} drop={() => setSets((a) => a.filter((_, k) => k !== i))} one={sets.length === 1} />)}</div>
          <Button small className="mt-3" icon={<Plus size={14} />} onClick={() => setSets((a) => [...a, { ...(a.at(-1) ?? { reps: null, weight: null }) }])}>Add set</Button></div>
        <div className="num flex gap-6 rounded-lg bg-raised px-3 py-2"><span className="text-soft">Repetitions <b className="text-ink">{totalReps(good)}</b></span><span className="text-soft">Volume <b className="text-ink">{f1(volume(good, unit))} {unit}</b></span></div>
        <Field label="Notes (optional)"><input className="field" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}
function SetRow({ i, s, put, drop, one }: { i: number; s: { reps: number | null; weight: number | null }; put: (i: number, p: Partial<GymSet>) => void; drop: () => void; one: boolean }) {
  return <><span className="text-center font-semibold">{i + 1}</span><NumberInput label={`Set ${i + 1} weight`} value={s.weight} step={2.5} max={2000} onChange={(n) => put(i, { weight: n as number })} /><NumberInput label={`Set ${i + 1} repetitions`} value={s.reps} max={1000} onChange={(n) => put(i, { reps: n == null ? (null as unknown as number) : Math.round(n) })} /><IconButton label={`Remove set ${i + 1}`} disabled={one} onClick={drop}><Trash2 size={15} /></IconButton></>;
}
function CardioForm({ init, onClose, onSave }: { init: Partial<Cardio>; onClose: () => void; onSave: (x: Cardio) => void }) {
  const { snap } = useApp(), [x, set] = useState<Cardio>({ activity: 'Treadmill', minutes: null, distance: null, distanceUnit: 'km', steps: null, intensity: null, notes: '', ...init } as Cardio), put = (p: Partial<Cardio>) => set((o) => ({ ...o, ...p }));
  const acts = [...new Set(['Treadmill', 'StairMaster', ...snap.cardio.map((c) => c.activity)])], [own, setOwn] = useState(!acts.includes(x.activity));
  return (
    <Modal title={init.id ? 'Edit cardio' : 'Add cardio'} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button kind="main" disabled={!x.activity.trim()} onClick={() => onSave(x)}>Save cardio</Button></>}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Activity">{acts.map((a) => <button key={a} type="button" className="lamp" aria-pressed={!own && x.activity === a} onClick={() => { setOwn(false); put({ activity: a }); }}>{a}</button>)}<button type="button" className="lamp" aria-pressed={own} onClick={() => { setOwn(true); put({ activity: '' }); }}>Other</button></div>
        {own && <Field label="Activity name"><input className="field" autoFocus value={x.activity} onChange={(e) => put({ activity: e.target.value })} placeholder="For example: Cycling" /></Field>}
        <div className="grid grid-cols-2 gap-4"><Field label="Duration (minutes)"><NumberInput value={x.minutes} max={1440} step={5} onChange={(n) => put({ minutes: n })} /></Field><Field label="Steps"><NumberInput value={x.steps} max={200000} step={100} onChange={(n) => put({ steps: n })} /></Field><Field label="Distance"><NumberInput value={x.distance} max={1000} step={0.5} onChange={(n) => put({ distance: n })} /></Field><div><span className="mb-1.5 block text-[13.5px] font-semibold">Distance unit</span><Segmented label="Distance unit" value={x.distanceUnit} onChange={(u) => put({ distanceUnit: u })} options={[{ id: 'km', label: 'km' }, { id: 'mi', label: 'miles' }]} /></div></div>
        <div><span className="mb-1.5 block text-[13.5px] font-semibold">Intensity</span><div className="flex gap-2">{(['easy', 'moderate', 'hard'] as const).map((k) => <button key={k} type="button" className="lamp" aria-pressed={x.intensity === k} onClick={() => put({ intensity: x.intensity === k ? null : k })}>{k[0]!.toUpperCase() + k.slice(1)}</button>)}</div></div>
        <Field label="Notes (optional)"><input className="field" value={x.notes} onChange={(e) => put({ notes: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

/* --------------------------------------------- diet, study, wellness, own */

const charted = (keys: string[], ix: ReturnType<typeof useApp>['ix']) => keys.flatMap((k) => ix.byKey.get(k) ?? []).filter((h) => h.status !== 'archived' || ix.entries.has(h.id));
export function DietPage() {
  const { snap, ix } = useApp(), cats = byPage(snap.categories, 'diet'), water = ix.byKey.get('water');
  return (
    <AreaPage title="Diet" sub="Rate your day from 1 to 5. No calorie counting." cats={cats} addLabel="Add diet habit">
      {({ from, to }) => {
        const h = ix.byKey.get('diet'), color = cats[0]?.color ?? '#3987e5', es = [...(h ? ix.entries.get(h.id)?.values() ?? [] : [])].filter((e) => e.date >= from && e.date <= to && e.state === 'answered');
        const opts = (h && currentDef(h).options) || [], days = opts.map((o, i) => ({ name: o.label, value: es.filter((e) => e.value === o.id).length, color: `color-mix(in oklab, ${color} ${[100, 58, 26][i] ?? 40}%, var(--soft))` }));
        return <div className="grid gap-4 md:grid-cols-2">
          <Card title="Did I stay on track?"><PieBlock data={days} unit=" days" center={<div><div className="display num text-[24px] font-bold">{es.length}</div><div className="text-[12px] text-soft">days</div></div>} /></Card>
          <Card title="Average ratings" tip="From 1 to 5, using only the days you rated.">{(() => { const r = snap.habits.filter((x) => cats.some((c) => c.id === x.categoryId) && x.type === 'rating5').map((x) => ({ name: currentDef(x).name, value: habitStats(ix, x, from, to).average, color })); return r.some((x) => x.value != null) ? <HBars data={r} unit="" max={5} /> : <Empty>Rate your food, portions or hydration to see averages here.</Empty>; })()}</Card>
          {charted(['diet-overall', 'protein', 'produce'], ix).map((x) => <HabitChart key={x.id} metric={`habit:${x.id}`} title={currentDef(x).name} unit={currentDef(x).unit ?? '/ 5'} from={from} to={to} color={color} />)}
          {water && <HabitChart metric={`habit:${water.id}`} title="Water (from Wellness)" unit={currentDef(water).unit} from={from} to={to} color={colorOf(ix, water)} />}
          {cats[0] && <MonthBars cat={cats[0]} />}
        </div>;
      }}
    </AreaPage>
  );
}
export function StudyPage() {
  const { snap, ix, today } = useApp(), cats = byPage(snap.categories, 'study'), c = useChart(), q = ix.byKey.get('qbank');
  return (
    <AreaPage title="Study" sub="USMLE, Anki, university, reading and any subject you add." cats={cats} addLabel="Add study habit">
      {({ from, to }) => {
        const s = qbankStats(ix, from, to), col = (k: string) => c.tint(snap.categories.find((x) => x.key === k)?.color), book = ix.byKey.get('book'), pages = ix.byKey.get('pages');
        const books = new Map<string, number>(); if (book && pages) for (const e of ix.entries.get(book.id)?.values() ?? []) if (e.date >= from && e.date <= to && typeof e.value === 'string') books.set(e.value.trim(), (books.get(e.value.trim()) ?? 0) + (Number(entryOf(ix, pages.id, e.date)?.value) || 0));
        const months = allMonths().filter((m) => `${m}-01` <= today).map((m) => { const r = qbankStats(ix, `${m}-01`, monthEnd(`${m}-01`)); return { x: MONTHS[+m.slice(5) - 1]!.slice(0, 3), c: r.correct, i: r.incorrect, u: r.total - r.correct - r.incorrect, a: r.accuracy }; });
        return <>
          <Card title="QBank"><div className="grid grid-cols-2 gap-4 sm:grid-cols-5"><Stat label="Questions" value={f0(s.total)} /><Stat label="Correct" value={f0(s.correct)} /><Stat label="Incorrect" value={f0(s.incorrect)} /><Stat label="Accuracy" value={<span data-testid="accuracy">{s.accuracy == null ? '–' : `${f1(s.accuracy)}%`}</span>} /><Stat label="Per active day" value={s.days ? f0(s.total / s.days) : '–'} /></div></Card>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <ChartCard title="QBank questions by month" empty={!months.some((m) => m.c + m.i + m.u) && 'Your monthly totals appear after your first block of questions.'} table={{ head: ['Month', 'Correct', 'Incorrect', 'Not marked', 'Accuracy %'], rows: months.map((m) => [m.x, m.c, m.i, m.u, m.a]) }}><XY data={months} unit="questions" series={[{ key: 'c', name: 'Correct', color: 'var(--good)', type: 'bar', stack: 'a' }, { key: 'i', name: 'Incorrect', color: '#b5574c', type: 'bar', stack: 'a' }, ...(months.some((m) => m.u) ? [{ key: 'u', name: 'Not marked', color: 'var(--line)', type: 'bar' as const, stack: 'a' }] : [])]} /></ChartCard>
            {q && <HabitChart metric={`accuracy:${q.id}`} title="QBank accuracy" unit="%" from={from} to={to} color={col('usmle')} />}
            {charted(['anki-cards', 'usmle-time', 'uni-time', 'pages'], ix).map((x) => <HabitChart key={x.id} bars metric={`habit:${x.id}`} title={currentDef(x).name} unit={currentDef(x).unit} from={from} to={to} color={colorOf(ix, x)} />)}
            {books.size > 0 && <Card title="Books"><ul>{[...books].sort((a, b) => b[1] - a[1]).map(([n, p]) => <li key={n} className="flex justify-between gap-4 border-t border-line py-2 first:border-0"><span className="truncate">{n}</span><span className="num text-soft">{plural(p, 'page')}</span></li>)}</ul></Card>}
          </div></>;
      }}
    </AreaPage>
  );
}
export function WellnessPage() {
  const { snap, ix } = useApp(), cats = byPage(snap.categories, 'wellness');
  return (
    <AreaPage title="Wellness" sub="Everything here is optional. Record only what helps you." cats={cats} addLabel="Add wellness habit">
      {({ from, to }) => <div className="grid gap-4 md:grid-cols-2">{snap.habits.filter((h) => cats.some((c) => c.id === h.categoryId) && h.type !== 'text' && (h.status === 'active' || ix.entries.has(h.id))).map((h) => <HabitChart key={h.id} metric={`habit:${h.id}`} title={currentDef(h).name} unit={currentDef(h).unit ?? (h.type === 'rating5' ? '/ 5' : undefined)} from={from} to={to} color={colorOf(ix, h)} />)}</div>}
    </AreaPage>
  );
}
export function CategoryPageView({ id }: { id: number }) {
  const { snap, ix } = useApp(), cat = snap.categories.find((c) => c.id === id);
  if (!cat) return <Page title="Category"><Empty>This category no longer exists.</Empty></Page>;
  return (
    <AreaPage title={cat.name} sub={cat.included ? `Counts towards your overall score with a weight of ${f1(cat.weight)}.` : 'Not part of your overall score.'} cats={[cat]} addLabel="Add habit">
      {({ from, to }) => { const r = categoryScore(scoreRange(ix, from, to), cat.id); return <><Card><div className="grid grid-cols-3 gap-4"><Stat label="Score" value={pct(r?.score)} /><Stat label="Completion" value={pct(r?.completion)} /><Stat label="Coverage" value={pct(r?.coverage)} /></div></Card><div className="mt-4 grid gap-4 md:grid-cols-2"><MonthBars cat={cat} />{snap.habits.filter((h) => h.categoryId === cat.id && h.type !== 'text' && h.type !== 'prayer').map((h) => <HabitChart key={h.id} metric={`habit:${h.id}`} title={currentDef(h).name} unit={currentDef(h).unit} bars={h.type === 'yesno'} from={from} to={to} color={colorOf(ix, h)} />)}</div></>; }}
    </AreaPage>
  );
}
