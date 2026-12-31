import { useState } from 'react';
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Eye, EyeOff, FolderPlus, GripVertical, Pause, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import { DAYS, YEAR_END, YEAR_START, fmtDate } from '../../core/dates.ts';
import { currentDef } from '../../core/engine.ts';
import type { Category, Habit, HabitDef, HabitType, Option, Schedule } from '../../core/types.ts';
import { colorOf } from '../answer.tsx';
import { Badge, Button, Card, ColorPick, Field, IconButton, IconPick, Modal, NumberInput, Page, Row, SWATCHES, Segmented, Toggle, cx, f1, move, plural } from '../kit.tsx';
import { api, useApp } from '../state.tsx';

export const TYPES: { id: HabitType; name: string; hint: string }[] = [
  { id: 'yesno', name: 'Yes / No', hint: 'Did I do it?' }, { id: 'choice', name: 'Multiple choice', hint: 'Pick one answer' }, { id: 'multi', name: 'Multi-select', hint: 'Pick several answers' },
  { id: 'number', name: 'Number', hint: 'Any amount' }, { id: 'duration', name: 'Duration', hint: 'Minutes spent' }, { id: 'target', name: 'Custom target', hint: 'Count towards a goal' },
  { id: 'rating5', name: 'Rating 1–5', hint: 'How good was it?' }, { id: 'rating10', name: 'Rating 1–10', hint: 'A finer scale' }, { id: 'text', name: 'Short text', hint: 'A note, never scored' },
];
const typeName = (t: HabitType) => TYPES.find((x) => x.id === t)?.name ?? (t === 'prayer' ? 'Prayer' : 'QBank');
export function scheduleText(s: Schedule, unit?: string): string {
  switch (s.kind) {
    case 'daily': return 'Every day';
    case 'weekdays': return s.days.length === 7 ? 'Every day' : [...s.days].sort().map((d) => DAYS[d]!.slice(0, 3)).join(', ');
    case 'dates': return plural(s.dates.length, 'chosen date');
    default: return `${f1(s.target)} ${unit ?? 'times'} a ${s.kind === 'weekly' ? 'week' : 'month'}`;
  }
}

export function HabitsPage() {
  const { snap, ix, run, ask, go } = useApp();
  const [edit, setEdit] = useState<Habit | 'new' | null>(null), [cat, setCat] = useState<Partial<Category> | null>(null), [drag, setDrag] = useState<number | null>(null), [view, setView] = useState<'active' | 'archived'>('active');
  const archived = snap.habits.filter((h) => h.status === 'archived'), oldCats = snap.categories.filter((c) => c.archived);
  const del = async (h: Habit) => {
    const n = await api.countEntries(h.id), name = currentDef(h).name, linked = snap.goals.filter((g) => g.type === 'habit' && g.habitIds.includes(h.id));
    if (await ask({ title: `Delete ${name}?`, danger: true, yes: 'Delete for good', word: n ? name : undefined, body: (n ? `This also deletes its ${plural(n, 'recorded answer')}. A backup is made first.\n\nTo stop tracking but keep the history, choose Archive instead.` : 'It has no recorded answers.') + (linked.length ? `\n\nLinked goals will lose this habit: ${linked.map((g) => g.title).join(', ')}.` : '') })) run(() => api.deleteHabit(h.id), `${name} deleted`);
  };
  const line = (h: Habit, list: Habit[]) => {
    const d = currentDef(h), i = list.indexOf(h), reorder = (to: number) => { const ids = snap.habits.map((x) => x.id), a = move(list, i, to).map((x) => x.id); let k = 0; run(() => api.reorder('habits', ids.map((id) => (list.some((x) => x.id === id) ? a[k++]! : id)))); };
    return (
      <div key={h.id} draggable={h.status !== 'archived'} onDragStart={() => setDrag(h.id)} onDragEnd={() => setDrag(null)} onDragOver={(e) => list.some((x) => x.id === drag) && e.preventDefault()}
        onDrop={() => { const from = list.findIndex((x) => x.id === drag); if (from >= 0 && from !== i) { const ids = snap.habits.map((x) => x.id), a = move(list, from, i).map((x) => x.id); let k = 0; run(() => api.reorder('habits', ids.map((id) => (list.some((x) => x.id === id) ? a[k++]! : id)))); } }}
        className={cx('flex items-center gap-3 border-t border-line py-2.5 first:border-0', drag === h.id && 'opacity-40', h.status === 'paused' && 'opacity-65')} data-habit-row={d.name}>
        {h.status !== 'archived' && <GripVertical size={16} className="cursor-grab text-soft" />}<Badge icon={h.icon} color={colorOf(ix, h)} />
        <div className="min-w-0 flex-1"><b className="block truncate">{d.name}</b><span className="text-[13px] text-soft">{[typeName(h.type), scheduleText(d.schedule, d.unit), d.ramadan === 'only' && 'Ramadan only', h.optional && 'optional', !h.scored && 'not scored', h.hidden && 'hidden from check-in', h.status === 'paused' && 'paused'].filter(Boolean).join(' · ')}</span></div>
        {h.status !== 'archived' ? <>
          <IconButton label="Move up" disabled={i === 0} onClick={() => reorder(i - 1)}><ArrowUp size={16} /></IconButton><IconButton label="Move down" disabled={i === list.length - 1} onClick={() => reorder(i + 1)}><ArrowDown size={16} /></IconButton>
          <IconButton label={h.hidden ? 'Show in check-in' : 'Hide from check-in'} onClick={() => run(() => api.patchHabit(h.id, { hidden: !h.hidden }))}>{h.hidden ? <EyeOff size={16} /> : <Eye size={16} />}</IconButton>
          <IconButton label={h.status === 'paused' ? 'Resume' : 'Pause'} onClick={() => run(() => api.setHabitStatus(h.id, h.status === 'paused' ? 'active' : 'paused'), h.status === 'paused' ? `${d.name} resumed` : `${d.name} paused. Paused days are not counted.`)}>{h.status === 'paused' ? <Play size={16} /> : <Pause size={16} />}</IconButton>
          <IconButton label={`Edit ${d.name}`} onClick={() => setEdit(h)}><Pencil size={16} /></IconButton>
          <IconButton label={`Archive ${d.name}`} onClick={() => run(() => api.setHabitStatus(h.id, 'archived'), `${d.name} archived. Its history is kept.`)}><Archive size={16} /></IconButton></>
          : <><Button small icon={<ArchiveRestore size={15} />} onClick={() => run(() => api.setHabitStatus(h.id, 'active'), `${d.name} restored`)}>Restore</Button><IconButton label={`Delete ${d.name}`} onClick={() => del(h)}><Trash2 size={16} /></IconButton></>}
      </div>
    );
  };
  const cats = snap.categories.filter((c) => !c.archived);
  return (
    <Page title="Habits" sub="Everything you are asked in the daily check-in, in this order. Add, change, pause or remove anything." actions={<><Button icon={<FolderPlus size={17} />} onClick={() => setCat({})}>New category</Button><Button kind="main" icon={<Plus size={17} />} onClick={() => setEdit('new')}>New habit</Button></>}>
      <Segmented label="Show" value={view} onChange={setView} options={[{ id: 'active', label: 'In use' }, { id: 'archived', label: `Archived (${archived.length + oldCats.length})` }]} />
      <div className="mt-4 flex flex-col gap-4">
        {view === 'active' ? cats.map((c, i) => { const list = snap.habits.filter((h) => h.categoryId === c.id && h.status !== 'archived'); return (
          <Card key={c.id} title={<><span className="h-4 w-1 rounded-full" style={{ background: c.color }} />{c.name}<span className="text-[13px] font-normal text-soft">{c.included ? `weight ${f1(c.weight)}` : 'not in overall score'}</span></>} actions={<>
            {(c.page === 'custom') && <Button small kind="ghost" onClick={() => go(`/category/${c.id}`)}>Open page</Button>}
            <IconButton label={`Move ${c.name} up`} disabled={i === 0} onClick={() => run(() => api.reorder('categories', move(cats, i, i - 1).map((x) => x.id)))}><ArrowUp size={16} /></IconButton><IconButton label={`Move ${c.name} down`} disabled={i === cats.length - 1} onClick={() => run(() => api.reorder('categories', move(cats, i, i + 1).map((x) => x.id)))}><ArrowDown size={16} /></IconButton><IconButton label={`Edit category ${c.name}`} onClick={() => setCat(c)}><Pencil size={16} /></IconButton></>}>
            {list.length ? list.map((h) => line(h, list)) : <p className="text-soft">No habits in this category yet.</p>}
          </Card>); }) : <Card>{!archived.length && !oldCats.length && <p className="text-soft">Archived habits keep their history and can be restored at any time.</p>}{archived.map((h) => line(h, archived))}
          {oldCats.map((c) => <div key={c.id} className="flex items-center gap-3 border-t border-line py-2.5"><Badge icon={c.icon} color={c.color} /><b className="flex-1">{c.name} <span className="font-normal text-soft">category</span></b><Button small onClick={() => run(() => api.saveCategory({ ...c, archived: false }), `${c.name} restored`)}>Restore</Button></div>)}</Card>}
      </div>
      {edit && <HabitEditor habit={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      {cat && <CategoryEditor cat={cat} onClose={() => setCat(null)} />}
    </Page>
  );
}

export function CategoryEditor({ cat, onClose }: { cat: Partial<Category>; onClose: () => void }) {
  const { run, ask, snap } = useApp(), [c, set] = useState({ name: '', icon: 'star', color: SWATCHES[snap.categories.length % SWATCHES.length]!, weight: 5, included: true, page: 'custom' as Category['page'], archived: false, ...cat }), put = (p: Partial<Category>) => set((o) => ({ ...o, ...p }));
  const count = snap.habits.filter((h) => h.categoryId === c.id).length;
  return (
    <Modal title={c.id ? 'Edit category' : 'New category'} onClose={onClose} footer={<>
      {c.id && !cat.key && !count && <Button kind="danger" onClick={async () => (await ask({ title: `Delete ${c.name}?`, body: 'It has no habits.', yes: 'Delete', danger: true })) && (await run(() => api.deleteCategory(c.id!))) && onClose()}>Delete</Button>}
      {c.id && <Button onClick={async () => { if (await ask({ title: `Archive ${cat.name}?`, body: 'Its questions leave the check-in. All records are kept, and you can restore it later.', yes: 'Archive' })) if (await run(() => api.saveCategory({ ...c, archived: true }), `${c.name} archived`)) onClose(); }}>Archive</Button>}
      <Button onClick={onClose}>Cancel</Button><Button kind="main" disabled={!c.name.trim()} onClick={async () => { if (await run(() => api.saveCategory(c), 'Category saved')) onClose(); }}>Save category</Button></>}>
      <div className="flex flex-col gap-5">
        <Field label="Name"><input className="field" autoFocus value={c.name} onChange={(e) => put({ name: e.target.value })} placeholder="For example: Arabic" /></Field>
        <Field label="Colour"><ColorPick value={c.color} onChange={(v) => put({ color: v! })} /></Field><Field label="Icon"><IconPick value={c.icon} color={c.color} onChange={(icon) => put({ icon })} /></Field>
        <Row label="Count in the overall score" hint="Turn off to track without scoring."><Toggle label="Count in the overall score" on={c.included} onChange={(included) => put({ included })} /></Row>
        {c.included && <Field label="Weight" hint="Compared with the other categories. The defaults add up to 100."><NumberInput value={c.weight} max={1000} onChange={(n) => put({ weight: n ?? 0 })} /></Field>}
        {!cat.key && <Field label="Show it under"><select className="field" value={c.page} onChange={(e) => put({ page: e.target.value as Category['page'] })}><option value="custom">Its own page (open it from Habits)</option><option value="study">Study</option><option value="deen">Deen</option><option value="diet">Diet</option><option value="wellness">Wellness</option></select></Field>}
      </div>
    </Modal>
  );
}

const uid = () => Math.random().toString(36).slice(2, 9);
export function HabitEditor({ habit, categoryId, onClose }: { habit: Habit | null; categoryId?: number; onClose: () => void }) {
  const { snap, run, today, ix, started } = useApp();
  const first = habit ? currentDef(habit) : null;
  const [h, setH] = useState({ categoryId: habit?.categoryId ?? categoryId ?? snap.categories.find((c) => !c.archived)!.id, type: habit?.type ?? ('yesno' as HabitType), icon: habit?.icon ?? 'star', color: habit?.color ?? null, optional: habit?.optional ?? false, hidden: habit?.hidden ?? false, scored: habit?.scored ?? true, start: habit?.start ?? today });
  const [d, setD] = useState<HabitDef>(first ?? { name: '', schedule: { kind: 'daily' } });
  const [scope, setScope] = useState<'from' | 'all'>('from');
  const put = (p: Partial<typeof h>) => setH((o) => ({ ...o, ...p })), def = (p: Partial<HabitDef>) => setD((o) => ({ ...o, ...p }));
  const type = h.type, amount = ['number', 'duration', 'target', 'qbank'].includes(type), opts = type === 'choice' || type === 'multi', s = d.schedule, periodic = s.kind === 'weekly' || s.kind === 'monthly';
  const color = h.color ?? ix.cats.get(h.categoryId)!.color, hasData = !!habit && (ix.entries.get(habit.id)?.size ?? 0) > 0, changed = JSON.stringify(first) !== JSON.stringify(d);
  const setType = (t: HabitType) => {
    put({ type: t, scored: t !== 'text' });
    setD((o) => ({ name: o.name, schedule: o.schedule, ramadan: o.ramadan, help: o.help,
      ...(t === 'choice' ? { options: [{ id: uid(), label: 'Yes', score: 100 }, { id: uid(), label: 'Partly', score: 50 }, { id: uid(), label: 'No', score: 0 }] } : {}), ...(t === 'multi' ? { options: [{ id: uid(), label: '', score: 100 }, { id: uid(), label: '', score: 100 }] } : {}),
      ...(t === 'duration' ? { unit: 'min', step: 5, target: 30, direction: 'min' as const, max: 1440 } : {}), ...(t === 'number' ? { unit: '', step: 1, target: null, direction: 'min' as const } : {}), ...(t === 'target' ? { unit: 'times', step: 1, target: 3, direction: 'min' as const } : {}) }));
  };
  const save = async () => {
    const clean: HabitDef = { ...d, name: d.name.trim(), options: opts ? d.options?.filter((o) => o.label.trim()) : undefined };
    const input = { ...h, def: clean };
    // Without records there is no history to protect, so a later backfill should see the new settings.
    const from = hasData && started && scope === 'from' ? today : null;
    if (await run<unknown>(() => (habit ? api.updateHabit(habit.id, input, from) : api.createHabit(input)), habit ? 'Habit saved' : `${clean.name} added to your check-in`)) onClose();
  };
  const setOpt = (i: number, p: Partial<Option>) => def({ options: d.options!.map((o, k) => (k === i ? { ...o, ...p } : o)) });
  return (
    <Modal wide title={habit ? `Edit ${first!.name}` : 'New habit'} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button kind="main" disabled={!d.name.trim()} onClick={save}>{habit ? 'Save changes' : 'Add habit'}</Button></>}>
      <div className="flex flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]"><Field label="Name"><input className="field" autoFocus={!habit} value={d.name} onChange={(e) => def({ name: e.target.value })} placeholder="For example: Morning adhkar" /></Field><Field label="Category"><select className="field" value={h.categoryId} onChange={(e) => put({ categoryId: +e.target.value })}>{snap.categories.filter((c) => !c.archived || c.id === h.categoryId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field></div>
        {!habit ? <div><span className="mb-1.5 block text-[13.5px] font-semibold">How do you want to answer?</span><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{TYPES.map((t) => <button key={t.id} type="button" className="lamp !h-auto !justify-start !px-3.5 py-2 text-left" aria-pressed={type === t.id} style={{ '--c': color } as React.CSSProperties} onClick={() => setType(t.id)}><span className="block">{t.name}</span><span className="block text-[12.5px] font-normal opacity-80">{t.hint}</span></button>)}</div></div>
          : <p className="text-[13.5px] text-soft">Answer type: <b className="text-ink">{typeName(type)}</b>. The type stays fixed so that old answers keep their meaning.</p>}
        {opts && <div><span className="mb-1.5 block text-[13.5px] font-semibold">Answers</span>{d.options!.map((o, i) => <div key={o.id} className="mb-2 flex items-center gap-2"><input className="field" aria-label={`Answer ${i + 1}`} placeholder={`Answer ${i + 1}`} value={o.label} onChange={(e) => setOpt(i, { label: e.target.value })} />{type === 'choice' && <select className="field !w-[210px]" aria-label={`Score for answer ${i + 1}`} value={o.score == null ? 'none' : o.score} onChange={(e) => setOpt(i, { score: e.target.value === 'none' ? null : +e.target.value })}>{[...new Set([100, 75, 60, 50, 25, 0, ...(o.score == null ? [] : [o.score])])].sort((a, b) => b - a).map((n) => <option key={n} value={n}>Worth {n}%</option>)}<option value="none">Neutral, not scored</option></select>}<IconButton label={`Remove answer ${i + 1}`} disabled={d.options!.length <= 2} onClick={() => def({ options: d.options!.filter((_, k) => k !== i) })}><X size={16} /></IconButton></div>)}<Button small icon={<Plus size={14} />} onClick={() => def({ options: [...d.options!, { id: uid(), label: '', score: type === 'multi' ? 100 : 50 }] })}>Add answer</Button></div>}
        {type === 'yesno' && <Field label="Which answer is good?"><Segmented label="Good answer" value={d.goodAnswer ?? 'yes'} onChange={(goodAnswer) => def({ goodAnswer })} options={[{ id: 'yes', label: 'Yes (build a habit)' }, { id: 'no', label: 'No (avoid something)' }]} /></Field>}
        {amount && <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Unit"><input className="field" value={d.unit ?? ''} onChange={(e) => def({ unit: e.target.value })} placeholder="pages" /></Field>
          {!periodic && <><Field label="Goal"><select className="field" value={d.direction ?? 'min'} disabled={type === 'qbank'} onChange={(e) => def({ direction: e.target.value as HabitDef['direction'], targetMax: e.target.value === 'range' ? d.targetMax ?? d.target : null })}><option value="min">At least</option><option value="max">At most</option><option value="range">Between</option></select></Field>
            <Field label={d.direction === 'range' ? 'From' : 'Daily target'} hint={d.target == null ? 'Empty: tracked, not scored' : undefined}><NumberInput value={d.target ?? null} onChange={(target) => def({ target })} /></Field></>}
          {!periodic && d.direction === 'range' && <Field label="To"><NumberInput value={d.targetMax ?? null} onChange={(targetMax) => def({ targetMax })} /></Field>}
          <Field label="Button step" tip="How much the + and − buttons change the number."><NumberInput value={d.step ?? 1} onChange={(n) => def({ step: n || 1 })} /></Field></div>}
        {type === 'multi' && <Field label="How many make a full score?" hint="Empty: all of them"><NumberInput className="!w-32" value={d.target ?? null} onChange={(target) => def({ target })} /></Field>}
        <div><span className="mb-1.5 block text-[13.5px] font-semibold">When?</span>
          <Segmented label="Schedule" value={s.kind} onChange={(k) => def({ schedule: k === 'daily' ? { kind: k } : k === 'weekdays' ? { kind: k, days: [1] } : k === 'dates' ? { kind: k, dates: [] } : { kind: k, target: k === 'weekly' ? 3 : 10 } })} options={[{ id: 'daily', label: 'Every day' }, { id: 'weekdays', label: 'Chosen weekdays' }, { id: 'dates', label: 'Specific dates' }, { id: 'weekly', label: 'Weekly target' }, { id: 'monthly', label: 'Monthly target' }]} />
          <div className="mt-3">
            {s.kind === 'weekdays' && <div className="flex flex-wrap gap-2">{DAYS.map((n, i) => <button key={n} type="button" className="lamp !px-3.5" aria-pressed={s.days.includes(i)} onClick={() => def({ schedule: { kind: 'weekdays', days: s.days.includes(i) ? s.days.filter((x) => x !== i) : [...s.days, i] } })}>{n.slice(0, 3)}</button>)}</div>}
            {s.kind === 'dates' && <div className="flex flex-wrap items-center gap-2"><input type="date" aria-label="Add a date" className="field !w-[170px]" min={YEAR_START} max={YEAR_END} onChange={(e) => { const v = e.target.value; if (v >= YEAR_START && v <= YEAR_END && !s.dates.includes(v)) def({ schedule: { kind: 'dates', dates: [...s.dates, v].sort() } }); }} />{s.dates.map((x) => <button key={x} type="button" title="Remove this date" className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line bg-raised px-2.5 text-[13px]" onClick={() => def({ schedule: { kind: 'dates', dates: s.dates.filter((y) => y !== x) } })}>{fmtDate(x)}<X size={13} /></button>)}</div>}
            {periodic && <div className="flex items-center gap-3"><NumberInput className="!w-28" label="Target" value={s.target} onChange={(n) => def({ schedule: { kind: s.kind, target: n ?? 0 } })} /><span className="text-soft">{amount ? d.unit || 'in total' : 'successful days'} each {s.kind === 'weekly' ? 'week' : 'month'}. Log on any day; blanks never make a day incomplete.</span></div>}
          </div></div>
        <div className="grid gap-5 md:grid-cols-2"><Field label="Icon"><IconPick value={h.icon} color={color} onChange={(icon) => put({ icon })} /></Field><Field label="Colour"><ColorPick value={h.color} none="Category colour" onChange={(c) => put({ color: c })} /></Field></div>
        <div>
          {type !== 'text' && <Row label="Count towards the score" hint="Turn off to track it without scoring it."><Toggle label="Count towards the score" on={h.scored} onChange={(scored) => put({ scored })} /></Row>}
          <Row label="Optional question" hint="Optional questions sit under Optional details and never leave a day incomplete."><Toggle label="Optional question" on={h.optional} onChange={(optional) => put({ optional })} /></Row>
          <Row label="Show in the daily check-in" hint="Hidden habits can still be answered on their category page."><Toggle label="Show in the daily check-in" on={!h.hidden} onChange={(v) => put({ hidden: !v })} /></Row>
          <Row label="Ramadan"><select className="field !w-[210px]" aria-label="Ramadan" value={d.ramadan ?? ''} onChange={(e) => def({ ramadan: (e.target.value || null) as HabitDef['ramadan'] })}><option value="">Ask all year</option><option value="only">Only during Ramadan</option><option value="hide">Not during Ramadan</option></select></Row>
          <Row label="Track from" hint="Earlier days are not asked for."><input type="date" aria-label="Track from" className="field !w-[170px]" min={YEAR_START} max={YEAR_END} value={h.start} onChange={(e) => e.target.value >= YEAR_START && e.target.value <= YEAR_END && put({ start: e.target.value })} /></Row>
        </div>
        {habit && hasData && changed && <div className="rounded-xl border border-accent p-4"><b>Apply name, target and schedule changes to:</b><div className="mt-2"><Segmented label="Apply changes to" value={scope} onChange={setScope} options={[{ id: 'from', label: 'From today on' }, { id: 'all', label: 'All dates, past too' }]} /></div><p className="mt-2 text-[13.5px] text-soft">{scope === 'from' ? 'Earlier days keep the old name, target and scores.' : 'Earlier days are scored again with the new settings. Your answers themselves are not changed.'}</p></div>}
      </div>
    </Modal>
  );
}
