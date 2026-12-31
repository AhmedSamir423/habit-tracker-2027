import { memo, useEffect, useRef, useState } from 'react';
import { Check, RotateCcw, SkipForward } from 'lucide-react';
import type { EntryValue, Habit, ISODate, PrayerValue, QbankValue } from '../core/types.ts';
import { addDays } from '../core/dates.ts';
import { defAt, entryOf, isPeriodic, isValidValue, periodResult, qbankParts, type Index } from '../core/engine.ts';
import { Badge, Bar, NumberInput, Stepper, Tip, cx, f1 } from './kit.tsx';
import { useApp } from './state.tsx';

export const colorOf = (ix: Index, h: Habit) => h.color ?? ix.cats.get(h.categoryId)?.color ?? '#888888';

function Lamp({ on, onClick, children, no, color, disabled, className }: { on: boolean; onClick: () => void; children: React.ReactNode; no?: boolean; color: string; disabled?: boolean; className?: string }) {
  return <button type="button" className={cx('lamp', no && 'no', className)} style={{ '--c': color } as React.CSSProperties} aria-pressed={on} disabled={disabled} onClick={onClick}>{children}</button>;
}
function TextAnswer({ value, onSave, label, disabled, suggestions }: { value: string; onSave: (v: string) => void; label: string; disabled?: boolean; suggestions: string[] }) {
  const [text, set] = useState(value), last = useRef(value), latest = useRef({ text, onSave });
  latest.current = { text, onSave };
  useEffect(() => { if (value !== last.current) { last.current = value; set(value); } }, [value]);
  const flush = () => { const t = latest.current.text; if (t !== last.current) { last.current = t; latest.current.onSave(t); } };
  useEffect(() => { const t = setTimeout(flush, 500); return () => clearTimeout(t); }, [text]);
  useEffect(() => flush, []); // leaving the page mid-sentence still saves
  const id = `s-${label.replace(/\W/g, '')}`;
  return <><input className="field sm:!w-[320px]" aria-label={label} list={suggestions.length ? id : undefined} disabled={disabled} value={text} placeholder="Type here" onChange={(e) => set(e.target.value)} onBlur={flush} />{suggestions.length > 0 && <datalist id={id}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>}</>;
}

/** The right control for each kind of habit. onChange(null) clears the answer. */
export function AnswerControl({ habit: h, date, value, onChange, disabled }: { habit: Habit; date: ISODate; value: EntryValue | null; onChange: (v: EntryValue | null) => void; disabled?: boolean }) {
  const { ix } = useApp();
  const d = defAt(h, date), color = colorOf(ix, h);
  const pick = (v: EntryValue) => onChange(JSON.stringify(v) === JSON.stringify(value) ? null : v); // tapping a lit answer clears it
  switch (h.type) {
    case 'yesno': {
      const bad = d.goodAnswer === 'no';
      return <div className="flex gap-2"><Lamp color={color} disabled={disabled} no={bad} on={value === true} onClick={() => pick(true)} className="min-w-[76px]">Yes</Lamp><Lamp color={color} disabled={disabled} no={!bad} on={value === false} onClick={() => pick(false)} className="min-w-[76px]">No</Lamp></div>;
    }
    case 'choice': return <div className="flex flex-wrap gap-2">{d.options?.map((o) => <Lamp key={o.id} color={color} disabled={disabled} no={o.score === 0 || o.score == null} on={value === o.id} onClick={() => pick(o.id)}>{o.label}</Lamp>)}</div>;
    case 'multi': {
      const v = (value as string[] | null) ?? [];
      const known = d.options?.map((o) => o.id) ?? [];
      return <div className="flex flex-wrap gap-2">{d.options?.map((o) => <Lamp key={o.id} color={color} disabled={disabled} on={v.includes(o.id)} onClick={() => { const n = v.includes(o.id) ? v.filter((x) => x !== o.id) : [...v, o.id].sort((a, b) => known.indexOf(a) - known.indexOf(b)); onChange(n.length ? n : null); }}>{o.label}</Lamp>)}<Lamp color={color} no disabled={disabled} on={Array.isArray(value) && !v.length} onClick={() => pick([])}>None</Lamp></div>;
    }
    case 'rating5': case 'rating10': {
      const n = h.type === 'rating5' ? 5 : 10, cur = typeof value === 'number' ? value : 0;
      return <div role="group" aria-label={`${d.name}, 1 to ${n}`} className="flex gap-1.5">{Array.from({ length: n }, (_, i) => i + 1).map((k) => <button key={k} type="button" disabled={disabled} aria-pressed={cur === k} aria-label={`${k} of ${n}`} onClick={() => pick(k)} className={cx('lamp num !px-0', n === 5 ? '!w-12' : '!w-9')} style={{ '--c': color, ...(k < cur ? { background: `color-mix(in oklab, ${color} 22%, var(--panel))`, color: 'var(--ink)' } : {}) } as React.CSSProperties}>{k}</button>)}</div>;
    }
    case 'prayer': {
      const v = value as PrayerValue | null;
      const set = (p: Partial<PrayerValue>) => onChange({ performed: true, onTime: v?.performed ? v.onTime ?? null : null, masjid: v?.performed ? v.masjid ?? null : null, ...p });
      const flip = (k: 'onTime' | 'masjid', x: boolean) => set({ [k]: v?.[k] === x && v.performed ? null : x });
      const off = disabled || v?.performed === false;
      return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex gap-1.5"><Lamp color={color} disabled={disabled} on={v?.performed === true} onClick={() => (v?.performed ? onChange(null) : set({}))}>Prayed</Lamp><Lamp color={color} no disabled={disabled} on={v?.performed === false} onClick={() => (v?.performed === false ? onChange(null) : onChange({ performed: false }))}>Missed</Lamp></div>
          <div className="flex gap-1.5"><Lamp color={color} disabled={off} on={!!v?.performed && v.onTime === true} onClick={() => flip('onTime', true)}>On time</Lamp><Lamp color={color} no disabled={off} on={!!v?.performed && v.onTime === false} onClick={() => flip('onTime', false)}>Delayed</Lamp></div>
          <div className="flex gap-1.5"><Lamp color={color} disabled={off} on={!!v?.performed && v.masjid === true} onClick={() => flip('masjid', true)}>Masjid</Lamp><Lamp color={color} no disabled={off} on={!!v?.performed && v.masjid === false} onClick={() => flip('masjid', false)}>Not in masjid</Lamp></div>
        </div>
      );
    }
    case 'qbank': return <Qbank value={value as QbankValue | null} onChange={onChange} disabled={disabled} step={d.step ?? 5} max={d.max} />;
    case 'text': return <TextAnswer label={d.name} disabled={disabled} value={(value as string) ?? ''} onSave={(t) => onChange(t.trim() ? t : null)} suggestions={h.key === 'book' ? [...new Set([...(ix.entries.get(h.id)?.values() ?? [])].map((e) => e.value as string).filter(Boolean))] : []} />;
    default: {
      const near = lastValue(ix, h, date);
      const chips = h.type === 'duration' ? [...new Set([15, 30, 60, 120, ...(d.target != null && d.direction !== 'max' ? [d.target] : [])])].sort((a, b) => a - b) : d.target != null && d.direction !== 'max' ? [d.target] : [];
      return (
        <fieldset disabled={disabled} className="flex flex-wrap items-center gap-3">
          <Stepper label={d.name} value={typeof value === 'number' ? value : null} start={h.key === 'weight' ? near ?? 70 : undefined} min={h.key === 'weight' ? d.min ?? 0 : 0} max={d.max} step={d.step ?? 1} unit={d.unit} onChange={(n) => onChange(n != null && isValidValue(h.type, n, d) ? n : null)} />
          {chips.map((c) => <button key={c} type="button" className="lamp num !min-h-9 !px-3 text-[13px]" style={{ '--c': color } as React.CSSProperties} aria-pressed={value === c} onClick={() => pick(c)}>{h.type === 'duration' && c >= 60 && c % 30 === 0 ? `${c / 60} h` : f1(c)}</button>)}
        </fieldset>
      );
    }
  }
}
function lastValue(ix: Index, h: Habit, date: ISODate): number | null {
  for (let i = 1; i <= 60; i++) { const v = ix.entries.get(h.id)?.get(addDays(date, -i))?.value; if (typeof v === 'number') return v; }
  return null;
}
function Qbank({ value, onChange, disabled, step, max }: { value: QbankValue | null; onChange: (v: QbankValue | null) => void; disabled?: boolean; step: number; max?: number }) {
  const p = value ? qbankParts(value) : null;
  return (
    <fieldset disabled={disabled} className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <Stepper label="questions done" unit="done" step={step} max={max} value={value?.total ?? null} onChange={(n) => onChange(n == null ? null : { total: n, correct: value?.correct == null ? null : Math.min(value.correct, n) })} />
      <label className="flex items-center gap-2 text-[13px] text-soft"><NumberInput label="Correct answers" className="!w-[76px] text-center text-[16px] font-semibold" value={p?.correct ?? null} max={value?.total ?? max} onChange={(n) => (value ? onChange(n == null ? { total: value.total } : { total: value.total, correct: n }) : n != null && onChange({ total: n, correct: n }))} />correct</label>
      {p?.accuracy != null && <span className="num text-[13.5px]"><b>{p.incorrect}</b> <span className="text-soft">incorrect</span><b className="ml-3 text-[16px]">{Math.round(p.accuracy * 100)}%</b> <span className="text-soft">accuracy</span></span>}
    </fieldset>
  );
}

export const Question = memo(function Question({ habit: h, date, locked }: { habit: Habit; date: ISODate; locked?: boolean }) {
  const { ix, answer } = useApp();
  const d = defAt(h, date), e = entryOf(ix, h.id, date), color = colorOf(ix, h), skipped = e?.state === 'skipped';
  const p = isPeriodic(d) ? periodResult(ix, h, date) : null;
  return (
    <div className={cx('group flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line px-5 py-3.5 first:border-0', skipped && 'opacity-60')} data-habit={h.key ?? h.id}>
      <div className={cx('flex flex-1 items-center gap-3', h.type === 'prayer' ? 'min-w-[130px]' : 'min-w-[220px]')}>
        <Badge icon={h.icon} color={color} />
        <div className="min-w-0"><div className="flex items-center gap-1 leading-snug font-semibold">{d.name}{d.help && <Tip text={d.help} />}</div>
          {p && <div className="mt-1 flex items-center gap-2 text-[13px] text-soft"><div className="w-24"><Bar value={(p.total / p.target) * 100} color={color} /></div><span className="num">{f1(p.total)} of {f1(p.target)} this {d.schedule.kind === 'weekly' ? 'week' : 'month'}</span></div>}
          {!p && d.target != null && h.type !== 'multi' && <div className="num text-[13px] text-soft">{d.direction === 'max' ? 'At most' : d.direction === 'range' ? 'Between' : 'Target'} {f1(d.target)}{d.direction === 'range' && ` and ${f1(d.targetMax ?? d.target)}`} {d.unit}</div>}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {skipped ? <span className="text-soft">Skipped, not counted</span> : <AnswerControl habit={h} date={date} disabled={locked} value={e?.value ?? null} onChange={(v) => answer(h, date, v == null ? null : 'answered', v)} />}
        <button type="button" disabled={locked} title={skipped ? 'Answer this after all' : 'Skip: does not apply today. Skipped questions never lower your score.'} aria-label={skipped ? `Un-skip ${d.name}` : `Skip ${d.name}`}
          onClick={() => answer(h, date, skipped ? null : 'skipped')} className="grid size-9 place-items-center rounded-lg text-soft opacity-55 group-hover:opacity-100 hover:bg-raised hover:text-ink disabled:invisible">{skipped ? <RotateCcw size={16} /> : <SkipForward size={16} />}</button>
        {e?.state === 'answered' ? <Check size={16} className="text-good" aria-label="Saved" /> : <span className="w-4" />}
      </div>
    </div>
  );
});
