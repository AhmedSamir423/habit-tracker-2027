import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarCheck, Check, ChevronDown, ChevronLeft, ChevronRight, History, LayoutGrid, Lock, Pencil, Plus, SkipForward, SlidersHorizontal, X } from 'lucide-react';
import { DEFAULT_WIDGETS } from '../../core/defaults.ts';
import { DAYS, YEAR_END, YEAR_START, addDays, eachDay, fmtDate, inYear, isDate, maxDate, minDate, weekStartOf } from '../../core/dates.ts';
import { applies, currentDef, dayStatus, defAt, entryOf, habitStats, incompleteDays, isDue, isPeriodic, qbankParts, scoreRange, streak, totalReps, volume, type Index } from '../../core/engine.ts';
import type { Category, EntryChange, EntryValue, Habit, HabitDef, ISODate, PrayerValue, QbankValue, Widget } from '../../core/types.ts';
import { Question, colorOf } from '../answer.tsx';
import { HeatLegend, STATUS_TEXT, YearGrid, heatCell, type HeatSource } from '../charts.tsx';
import { Badge, Bar, Button, Card, Empty, IconButton, Modal, Page, cx, f0, f1, move, pct, plural } from '../kit.tsx';
import { api, useApp } from '../state.tsx';
import { HowScored, LowData, Trio, WIDGETS } from '../widgets.tsx';

/* --------------------------------------------------------------- dashboard */

const SPAN = { 1: 'lg:col-span-1', 2: 'md:col-span-2', 3: 'md:col-span-2 lg:col-span-3', 4: 'md:col-span-2 lg:col-span-4' } as const;
export function Dashboard() {
  const { settings, saveSettings, today, realToday, started, snap } = useApp();
  const [edit, setEdit] = useState(false), [drag, setDrag] = useState<number | null>(null);
  const w = settings.widgets.filter((x) => WIDGETS[x.id]);
  const save = (widgets: Widget[]) => void saveSettings({ widgets });
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hourCycle: 'h23' }).format());
  const missing = Object.keys(WIDGETS).filter((k) => !w.some((x) => x.id === k));
  return (
    <Page title={`Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}`} sub={fmtDate(started ? today : realToday, 'long') + (snap.ramadan.some((r) => !r.end) ? ', Ramadan mode is on' : '')}
      actions={edit ? <><Button onClick={() => save(DEFAULT_WIDGETS)}>Reset layout</Button><Button kind="main" icon={<Check size={17} />} onClick={() => setEdit(false)}>Done</Button></> : <Button kind="ghost" icon={<LayoutGrid size={17} />} onClick={() => setEdit(true)}>Arrange</Button>}>
      {edit && <div className="mb-5 rounded-xl border border-line bg-panel p-4"><p className="text-soft">Drag widgets to move them, or use the arrows. Change their width, or remove them. Your records are never affected.</p>{missing.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2"><b>Add:</b>{missing.map((k) => <Button key={k} small icon={<Plus size={15} />} onClick={() => save([...w, { id: k, w: 2 }])}>{WIDGETS[k]!.name}</Button>)}</div>}</div>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {w.map((x, i) => {
          const W = WIDGETS[x.id]!, B = W.body;
          return (
            <div key={x.id} className={cx('min-w-0', SPAN[x.w], edit && 'cursor-grab', drag === i && 'opacity-40')} draggable={edit} onDragStart={() => setDrag(i)} onDragEnd={() => setDrag(null)} onDragOver={(e) => edit && e.preventDefault()} onDrop={() => { if (drag != null && drag !== i) save(move(w, drag, i)); setDrag(null); }}>
              <Card title={W.name} tip={W.tip} className="h-full" actions={edit && <>
                <IconButton label="Move earlier" className="!size-7" disabled={i === 0} onClick={() => save(move(w, i, i - 1))}><ArrowUp size={15} /></IconButton>
                <IconButton label="Move later" className="!size-7" disabled={i === w.length - 1} onClick={() => save(move(w, i, i + 1))}><ArrowDown size={15} /></IconButton>
                <select aria-label={`Width of ${W.name}`} className="rounded-lg border border-line bg-raised px-1.5 py-1 text-[13px]" value={x.w} onChange={(e) => save(w.map((y) => (y.id === x.id ? { ...y, w: +e.target.value as Widget['w'] } : y)))}><option value={1}>Small</option><option value={2}>Medium</option><option value={3}>Wide</option><option value={4}>Full</option></select>
                <IconButton label={`Remove ${W.name}`} className="!size-7" onClick={() => save(w.filter((y) => y.id !== x.id))}><X size={15} /></IconButton></>}>
                <B />
              </Card>
            </div>
          );
        })}
      </div>
      {!w.length && <Empty action={<Button onClick={() => save(DEFAULT_WIDGETS)}>Restore the default layout</Button>}>Your dashboard is empty.</Empty>}
    </Page>
  );
}

/* ---------------------------------------------------------------- check-in */

export function describeValue(h: Habit, d: HabitDef, v: EntryValue | null): string {
  if (v == null) return 'Blank';
  const name = (id: string) => d.options?.find((o) => o.id === id)?.label ?? 'Removed answer';
  switch (h.type) {
    case 'yesno': return v ? 'Yes' : 'No';
    case 'choice': return name(v as string);
    case 'multi': return (v as string[]).map(name).join(', ') || 'None';
    case 'rating5': return `${v} of 5`; case 'rating10': return `${v} of 10`;
    case 'text': return v as string;
    case 'prayer': { const p = v as PrayerValue; return !p.performed ? 'Missed' : ['Prayed', p.onTime == null ? '' : p.onTime ? 'on time' : 'delayed', p.masjid == null ? '' : p.masjid ? 'in masjid' : 'not in masjid'].filter(Boolean).join(', '); }
    case 'qbank': { const q = qbankParts(v as QbankValue); return `${q.total} questions${q.accuracy == null ? '' : `, ${Math.round(q.accuracy * 100)}% correct`}`; }
    default: return `${f1(v as number)} ${d.unit ?? ''}`.trim();
  }
}

/** Questions to show on a date: everything that applies, plus anything already recorded that day. */
export function questionsFor(ix: Index, date: ISODate, all = false): { cat: Category; main: Habit[]; extra: Habit[] }[] {
  return ix.snap.categories.map((cat) => {
    const hs = ix.snap.habits.filter((h) => h.categoryId === cat.id && ((applies(ix.snap, h, date) && !cat.archived && (all || !h.hidden)) || entryOf(ix, h.id, date)));
    return { cat, main: hs.filter((h) => !h.optional), extra: hs.filter((h) => h.optional) };
  }).filter((s) => s.main.length || s.extra.length);
}

export function DateBar({ date, onChange }: { date: ISODate; onChange: (d: ISODate) => void }) {
  const { ix, today, settings } = useApp();
  const start = weekStartOf(date, settings.weekStart);
  return (
    <div className="flex items-center gap-2">
      <IconButton label="Previous week" disabled={start <= YEAR_START} onClick={() => onChange(maxDate(addDays(date, -7), YEAR_START))}><ChevronLeft size={19} /></IconButton>
      <div className="grid flex-1 grid-cols-7 gap-1.5">
        {eachDay(start, addDays(start, 6)).map((d) => {
          const c = heatCell(ix, d, { kind: 'overall' }), ok = inYear(d) && d <= today;
          return <button key={d} type="button" disabled={!ok} aria-current={d === date ? 'date' : undefined} aria-label={`${fmtDate(d, 'long')}, ${STATUS_TEXT[c.status]}`} onClick={() => onChange(d)} className={cx('flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-xl border disabled:opacity-35', d === date ? 'border-accent bg-raised' : 'border-line bg-panel enabled:hover:border-soft')}>
            <span className="num text-[13px]"><span className="text-soft">{DAYS[new Date(d + 'T12:00Z').getUTCDay()]!.slice(0, 3)}</span> <b>{+d.slice(8)}</b></span>
            <span className={cx('h-1.5 w-7 rounded-full', c.status === 'empty' && 'border border-dashed border-soft')} style={{ background: c.status === 'complete' ? 'var(--good)' : c.status === 'partial' ? 'linear-gradient(90deg, var(--good) 50%, var(--line) 50%)' : c.status === 'empty' ? undefined : 'var(--line)' }} />
          </button>;
        })}
      </div>
      <IconButton label="Next week" disabled={addDays(start, 7) > minDate(today, YEAR_END)} onClick={() => onChange(minDate(addDays(date, 7), today))}><ChevronRight size={19} /></IconButton>
      <input type="date" aria-label="Go to date" className="field !w-[150px]" min={YEAR_START} max={today} value={date} onChange={(e) => isDate(e.target.value) && inYear(e.target.value) && e.target.value <= today && onChange(e.target.value)} />
    </div>
  );
}

export function CheckIn() {
  const { ix, route, today, started, go, answer, run, settings, toast, snap } = useApp();
  const asked = route[1], date = asked && isDate(asked) && inYear(asked) && asked <= today ? asked : today;
  const [open, setOpen] = useState<Record<number, boolean>>({}), [note, setNote] = useState(false);
  const st = dayStatus(ix, date), past = date < today;
  // A finished past day opens locked, so browsing old days can never change them by accident.
  const [unlocked, unlock] = useState<ISODate | null>(null);
  const [wasDone, setWasDone] = useState(false);
  useEffect(() => { setWasDone(date < today && dayStatus(ix, date).status === 'complete'); }, [date, today]);
  const locked = past && wasDone && unlocked !== date;
  const sections = questionsFor(ix, date), prayers = ix.snap.habits.filter((h) => h.type === 'prayer' && applies(ix.snap, h, date));
  const blanks = ix.snap.habits.filter((h) => isDue(ix.snap, h, date) && !entryOf(ix, h.id, date));
  const others = incompleteDays(ix).filter((d) => d.date !== date);
  if (!started) return <Page title="Daily check-in"><Empty action={<Button kind="main" onClick={() => go('/habits')}>Review my habits</Button>}>Your first check-in opens on Friday, 1 January 2027, at midnight Cairo time. You can already choose your habits, targets and goals.</Empty></Page>;
  return (
    <Page title={date === today ? 'Daily check-in' : fmtDate(date, 'long')} sub={date === today ? `${fmtDate(date, 'long')}. Tap what applies; every tap is saved.` : `You are filling in an earlier day. It is saved under ${fmtDate(date, 'medium')}.`}
      actions={<><Button kind="ghost" icon={<SlidersHorizontal size={16} />} onClick={() => go('/habits')}>Choose questions</Button>{past && <Button onClick={() => go('/checkin')}>Back to today</Button>}</>}>
      <DateBar date={date} onChange={(d) => go(`/checkin/${d}`)} />
      <div className="sticky top-0 z-10 -mx-2 my-4 bg-bg px-2 py-2">
        <div className="flex items-center gap-4"><div className="flex-1"><Bar value={st.due ? (st.done / st.due) * 100 : 0} color={st.status === 'complete' ? 'var(--good)' : undefined} label="Questions filled in" /></div>
          <span className="num text-[13.5px] font-semibold" data-testid="progress">{st.done} of {st.due}{st.status === 'complete' ? ', day complete' : ''}</span>
          {blanks.length > 0 && !locked && <Button small icon={<SkipForward size={14} />} title="Marks the remaining questions as not applicable. They will not count against you." onClick={async () => { const ids = await run(() => api.skipBlank(date, blanks.map((h) => h.id))); if (Array.isArray(ids)) toast(`${plural(ids.length, 'question')} skipped`, 'info', { label: 'Undo', run: () => run(async () => { for (const id of ids) await api.setEntry(id, date, null); }) }); }}>Skip the rest</Button>}</div>
      </div>
      {locked && <div className="mb-4 flex items-center justify-between gap-4 rounded-xl border border-line bg-panel px-5 py-3.5"><span className="flex items-center gap-2.5"><Lock size={17} className="text-soft" />This day is complete and protected from accidental changes.</span><Button icon={<Pencil size={15} />} onClick={() => unlock(date)}>Edit this day</Button></div>}
      <div className="flex flex-col gap-4">
        {sections.map(({ cat, main, extra }) => {
          const filled = extra.filter((h) => entryOf(ix, h.id, date)).length, show = open[cat.id] ?? (!settings.collapsedOptional || !main.length);
          const mine = prayers.filter((h) => h.categoryId === cat.id);
          return (
            <section key={cat.id} className="overflow-hidden rounded-2xl border border-line bg-panel" data-cat={cat.key ?? cat.id}>
              <header className="flex items-center justify-between gap-3 px-5 pt-4 pb-2"><h2 className="flex items-center gap-2.5 text-[17px] font-semibold"><span className="h-4 w-1 rounded-full" style={{ background: cat.color }} />{cat.name}</h2>
                {mine.length > 1 && !locked && <Button small onClick={() => mine.forEach((h) => { const v = entryOf(ix, h.id, date); if (!v) answer(h, date, 'answered', { performed: true, onTime: true, masjid: null }); })} disabled={mine.every((h) => entryOf(ix, h.id, date))} title="Fills in only the prayers you have not answered yet.">All prayed on time</Button>}</header>
              {main.map((h) => <Question key={h.id} habit={h} date={date} locked={locked} />)}
              {extra.length > 0 && <>
                <button type="button" aria-expanded={show} onClick={() => setOpen({ ...open, [cat.id]: !show })} className="flex w-full items-center gap-2 border-t border-line px-5 py-3 text-left font-semibold text-soft hover:text-ink"><ChevronDown size={17} className={cx('transition-transform', !show && '-rotate-90')} />Optional details<span className="num font-normal">{filled ? `${filled} of ${extra.length} filled` : extra.length}</span></button>
                {show && extra.map((h) => <Question key={h.id} habit={h} date={date} locked={locked} />)}</>}
            </section>
          );
        })}
        {!sections.length && <Empty action={<Button onClick={() => go('/habits')}>Choose habits</Button>}>Nothing is scheduled for this day.</Empty>}
        <Card title="Note for the day" actions={!note && !snap.dayNotes[date] && !locked && <Button small onClick={() => setNote(true)}>Write a note</Button>}>
          {note || snap.dayNotes[date] ? <DayNote key={date} date={date} disabled={locked} /> : <p className="text-soft">Optional. Anything you want to remember.</p>}
        </Card>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-soft">{st.status === 'complete' ? 'All done. You can close the app; everything is saved.' : 'You can stop here and finish later. Blank questions are not failures.'}</p>
        {others[0] && <Button icon={<CalendarCheck size={16} />} onClick={() => { go(`/checkin/${others[0]!.date}`); document.querySelector('main')?.scrollTo(0, 0); }}>Fill in {fmtDate(others[0].date)}</Button>}
      </div>
    </Page>
  );
}
function DayNote({ date, disabled }: { date: ISODate; disabled?: boolean }) {
  const { snap, run } = useApp(), [t, set] = useState(snap.dayNotes[date] ?? '');
  return <textarea className="field min-h-24" aria-label="Note for the day" disabled={disabled} value={t} onChange={(e) => set(e.target.value)} onBlur={() => t !== (snap.dayNotes[date] ?? '') && run(() => api.setDayNote(date, t))} />;
}

/* ---------------------------------------------------------------- calendar */

export function CalendarPage() {
  const { ix, route, go, snap, settings, started } = useApp();
  const [src, setSrc] = useState('all');
  const cat = src === 'all' ? null : snap.categories.find((c) => c.id === +src) ?? null;
  const color = !cat || settings.heatColor === 'accent' ? settings.accent : cat.color;
  const source: HeatSource = cat ? { kind: 'category', id: cat.id } : { kind: 'overall' };
  const day = route[1] && isDate(route[1]) ? route[1] : null, list = useMemo(() => incompleteDays(ix), [ix]);
  const [more, setMore] = useState(false);
  return (
    <Page title="Calendar" sub="Brighter means a better day. Click any day to see it or change it.">
      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Show">
        {[{ id: 'all', name: 'Overall', color: settings.accent }, ...snap.categories.filter((c) => !c.archived).map((c) => ({ id: String(c.id), name: c.name, color: c.color }))].map((c) => <button key={c.id} type="button" className="lamp !min-h-9 !px-3.5 text-[13.5px]" style={{ '--c': c.color } as React.CSSProperties} aria-pressed={src === c.id} onClick={() => setSrc(c.id)}>{c.name}</button>)}
      </div>
      <Card><div className="mb-5"><HeatLegend color={color} /></div><YearGrid src={source} color={color} onPick={(d) => go(`/calendar/${d}`)} /></Card>
      <Card title={`Incomplete days${list.length ? ` (${list.length})` : ''}`} className="mt-4" tip="Earlier days with questions still blank. They do not lower any score. Fill them in whenever you like.">
        {!started ? <p className="text-soft">Tracking begins on 1 January 2027.</p> : !list.length ? <p className="text-soft">Every earlier day is filled in.</p> : <>
          <div className="grid gap-x-8 md:grid-cols-2">{(more ? list : list.slice(0, 10)).map((d) => <div key={d.date} className="flex items-center justify-between gap-3 border-t border-line py-2.5"><div><b>{fmtDate(d.date)}</b><span className="num ml-3 text-[13px] text-soft">{d.status === 'empty' ? 'Not filled' : `${d.done} of ${d.due} filled`}</span></div><Button small onClick={() => go(`/checkin/${d.date}`)}>Complete This Day</Button></div>)}</div>
          {list.length > 10 && !more && <Button kind="ghost" className="mt-3" onClick={() => setMore(true)}>Show all {list.length}</Button>}</>}
      </Card>
      {day && <DayModal date={day} onClose={() => go('/calendar')} />}
    </Page>
  );
}

function DayModal({ date, onClose }: { date: ISODate; onClose: () => void }) {
  const { ix, go, snap, settings, answer } = useApp();
  const [how, setHow] = useState(false), [log, setLog] = useState<EntryChange[] | null>(null);
  const r = scoreRange(ix, date, date), st = dayStatus(ix, date), secs = questionsFor(ix, date, true);
  const ex = snap.exercises.filter((x) => x.date === date), cardio = snap.cardio.filter((x) => x.date === date);
  if (how) return <HowScored r={r} title={fmtDate(date)} onClose={() => setHow(false)} />;
  return (
    <Modal wide title={fmtDate(date, 'long')} onClose={onClose} footer={<><Button kind="ghost" icon={<History size={16} />} onClick={async () => setLog(log ? null : await api.history(date))}>{log ? 'Hide change history' : 'Change history'}</Button><Button onClick={() => setHow(true)}>How is this scored?</Button><Button kind="main" icon={<Pencil size={16} />} onClick={() => go(`/checkin/${date}`)}>{st.status === 'complete' ? 'Open and edit' : 'Complete This Day'}</Button></>}>
      <p className="mb-4 text-soft">{STATUS_TEXT[st.status]}{st.due > 0 && `, ${st.done} of ${st.due} questions`}</p>
      <Trio r={r} /><LowData r={r} />
      {log && <div className="mt-5 rounded-xl border border-line p-4"><h3 className="mb-2 font-semibold">Change history</h3>{!log.length && <p className="text-soft">No changes recorded.</p>}{log.map((c) => { const h = ix.habits.get(c.habitId); if (!h) return null; const d = defAt(h, date), t = (x: EntryChange['before']) => (!x ? 'Blank' : x.state === 'skipped' ? 'Skipped' : describeValue(h, d, x.value)); return <div key={c.id} className="flex items-center justify-between gap-3 border-t border-line py-2 text-[13.5px] first:border-0"><span><b>{d.name}</b>: {t(c.before)} → {t(c.after)} <span className="text-soft">({new Date(c.at).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })})</span></span><Button small onClick={() => { answer(h, date, (c.before?.state as 'answered' | 'skipped') ?? null, c.before?.value ?? null); setLog(null); }}>Put back "{t(c.before).slice(0, 24)}"</Button></div>; })}</div>}
      <div className="mt-5 grid gap-x-8 gap-y-5 md:grid-cols-2">
        {secs.map(({ cat, main, extra }) => <div key={cat.id}><h3 className="mb-1.5 flex items-center gap-2 font-semibold"><span className="size-2.5 rounded-full" style={{ background: cat.color }} />{cat.name}</h3>{[...main, ...extra].map((h) => { const e = entryOf(ix, h.id, date), d = defAt(h, date); return (h.optional || isPeriodic(d)) && !e ? null : <div key={h.id} className="flex justify-between gap-4 py-0.5 text-[13.5px]"><span className="text-soft">{d.name}</span><span className={cx('text-right', !e && 'text-soft italic')}>{!e ? 'Blank' : e.state === 'skipped' ? 'Skipped' : describeValue(h, d, e.value)}</span></div>; })}</div>)}
        {(ex.length > 0 || cardio.length > 0) && <div><h3 className="mb-1.5 font-semibold">Workout</h3>{ex.map((x) => <div key={x.id} className="flex justify-between gap-4 py-0.5 text-[13.5px]"><span className="text-soft">{x.name}</span><span className="num">{x.sets.length} sets, {totalReps(x.sets)} reps, {f0(volume(x.sets, settings.weightUnit))} {settings.weightUnit}</span></div>)}{cardio.map((c) => <div key={c.id} className="flex justify-between gap-4 py-0.5 text-[13.5px]"><span className="text-soft">{c.activity}</span><span>{c.minutes != null && `${f0(c.minutes)} min`}</span></div>)}</div>}
        {snap.dayNotes[date] && <div className="md:col-span-2"><h3 className="mb-1 font-semibold">Note</h3><p className="selectable whitespace-pre-line text-soft">{snap.dayNotes[date]}</p></div>}
      </div>
    </Modal>
  );
}

/** Small summary line for one habit; used on every category page. */
export function HabitLine({ h, from, to }: { h: Habit; from: ISODate; to: ISODate }) {
  const { ix } = useApp(), d = currentDef(h), s = habitStats(ix, h, from, to), k = h.scored || h.type === 'yesno' ? streak(ix, h) : null, color = colorOf(ix, h);
  const measured = ['number', 'duration', 'target', 'qbank'].includes(h.type), rating = h.type === 'rating5' || h.type === 'rating10';
  return (
    <div className="flex items-center gap-4 border-t border-line py-3 first:border-0">
      <Badge icon={h.icon} color={color} /><div className="min-w-0 flex-1"><div className="truncate font-semibold">{d.name}{h.status !== 'active' && <span className="ml-2 text-[12.5px] font-normal text-soft">{h.status}</span>}</div><div className="num text-[13px] text-soft">{s.answered ? `${plural(s.answered, 'answer')}${s.skipped ? `, ${s.skipped} skipped` : ''}` : 'No answers in this period'}</div></div>
      <div className="num hidden gap-7 text-right sm:flex">
        {measured && s.average != null && <div><b>{h.key === 'weight' ? f1(s.last!) : f0(s.total)}</b> <span className="text-soft">{d.unit}{h.key === 'weight' && ' latest'}</span><div className="text-[13px] text-soft">average {f1(s.average)}</div></div>}
        {rating && s.average != null && <div><b>{f1(s.average)}</b><div className="text-[13px] text-soft">average</div></div>}
        {s.winRate != null && <div className="w-16"><b>{pct(s.winRate)}</b><div className="text-[13px] text-soft">success</div></div>}
        {k && k.longest > 0 && <div className="w-24"><b>{k.current}</b> <span className="text-soft">{k.current === 1 ? k.unit.slice(0, -1) : k.unit}</span><div className="text-[13px] text-soft">best {k.longest}</div></div>}
      </div>
    </div>
  );
}
