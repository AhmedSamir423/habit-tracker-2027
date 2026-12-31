import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { CircleHelp, Minus, Plus, X } from 'lucide-react';
import { Icon, PICKABLE } from './icons.tsx';
import { useApp } from './state.tsx';

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');
export const f0 = (n: number) => Math.round(n).toLocaleString('en-US');
export const f1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-US');
export const f2 = (n: number) => (Math.round(n * 100) / 100).toLocaleString('en-US');
export const pct = (n: number | null | undefined) => (n == null ? '–' : `${Math.round(n)}%`);
export const plural = (n: number, one: string, many = one + 's') => `${f0(n)} ${n === 1 ? one : many}`;

export function Button({ kind = 'plain', small, icon, children, className, ...p }: { kind?: 'main' | 'plain' | 'ghost' | 'danger'; small?: boolean; icon?: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...p} className={cx('inline-flex items-center justify-center gap-2 rounded-[10px] font-semibold whitespace-nowrap transition-colors disabled:opacity-45',
      small ? 'min-h-8 px-3 text-[13px]' : 'min-h-10 px-4',
      kind === 'main' && 'bg-accent text-on-accent hover:brightness-110',
      kind === 'plain' && 'bg-raised border border-line hover:border-soft',
      kind === 'ghost' && 'text-soft hover:text-ink hover:bg-raised',
      kind === 'danger' && 'border border-bad text-bad hover:bg-bad/15', className)}>
      {icon}{children}
    </button>
  );
}
export function IconButton({ label, children, className, ...p }: { label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" aria-label={label} title={label} {...p} className={cx('grid size-9 shrink-0 place-items-center rounded-lg text-soft hover:bg-raised hover:text-ink disabled:opacity-30', className)}>{children}</button>;
}

export function Page({ title, sub, actions, children }: { title: string; sub?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[1240px] px-7 pt-7 pb-16">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0"><h1 className="text-[30px] font-bold">{title}</h1>{sub && <p className="mt-1.5 max-w-[68ch] text-soft">{sub}</p>}</div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}
export function Card({ title, actions, children, className, style, tip }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; style?: CSSProperties; tip?: string }) {
  return (
    <section className={cx('min-w-0 rounded-2xl border border-line bg-panel p-5', className)} style={style}>
      {(title || actions) && <div className="mb-4 flex items-center justify-between gap-3"><h2 className="flex min-w-0 items-center gap-2 text-[16.5px] font-semibold">{title}{tip && <Tip text={tip} />}</h2>{actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}</div>}
      {children}
    </section>
  );
}
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-line p-5 text-soft"><div className="max-w-[60ch]">{children}</div>{action}</div>;
}
export function Stat({ label, value, sub, color }: { label: string; value: ReactNode; sub?: ReactNode; color?: string }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-[13px] text-soft">{color && <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />}{label}</div>
      <div className="display num mt-0.5 text-[25px] font-semibold break-words">{value}</div>
      {sub && <div className="text-[13px] text-soft">{sub}</div>}
    </div>
  );
}
export function Bar({ value, color, label }: { value: number | null; color?: string; label?: string }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  return <div role="progressbar" aria-label={label ?? 'Progress'} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${v}%`, background: color ?? 'var(--accent)' }} /></div>;
}

export function Tip({ text }: { text: string }) {
  const [on, set] = useState<{ x: number; y: number } | null>(null);
  const show = (e: { currentTarget: Element }) => { const r = e.currentTarget.getBoundingClientRect(); set({ x: Math.max(12, Math.min(innerWidth - 292, r.left - 130)), y: r.bottom + 8 }); };
  return (
    <>
      <button type="button" aria-label={text} className="inline-grid size-5 shrink-0 cursor-help place-items-center text-soft hover:text-ink" onMouseEnter={show} onFocus={show} onMouseLeave={() => set(null)} onBlur={() => set(null)}><CircleHelp size={15} /></button>
      {on && <span role="tooltip" className="pointer-events-none fixed z-[80] w-[280px] rounded-lg border border-line bg-raised px-3 py-2 text-[13px] leading-snug font-normal tracking-normal text-ink shadow-xl" style={{ left: on.x, top: on.y, fontFamily: 'var(--font-sans)' }}>{text}</span>}
    </>
  );
}

export function Field({ label, hint, tip, children }: { label: string; hint?: ReactNode; tip?: string; children: ReactNode }) {
  return <label className="block"><span className="mb-1.5 flex items-center gap-1 text-[13.5px] font-semibold">{label}{tip && <Tip text={tip} />}</span>{children}{hint && <span className="mt-1 block text-[13px] text-soft">{hint}</span>}</label>;
}
/** A number box that lets people clear it and type freely. */
export function NumberInput({ value, onChange, min = 0, max, step = 1, placeholder, className, label }: { value: number | null; onChange: (n: number | null) => void; min?: number; max?: number; step?: number; placeholder?: string; className?: string; label?: string }) {
  const show = value == null ? '' : String(value);
  const [text, set] = useState(show);
  const pending = useRef<string | null>(null), timer = useRef(0), save = useRef(onChange);
  save.current = onChange;
  useEffect(() => { if (pending.current == null) set(show); }, [show]);
  // Saved a moment after typing stops, on Enter, on leaving the box, and when the page changes. Half-typed numbers are never saved.
  const commit = () => {
    clearTimeout(timer.current);
    const t = pending.current; pending.current = null;
    if (t == null) return;
    const n = Number(t);
    if (t === '') save.current(null);
    else if (Number.isFinite(n) && n >= min && (max == null || n <= max)) save.current(n);
    else set(show);
  };
  const latest = useRef(commit); latest.current = commit;
  useEffect(() => () => latest.current(), []);
  return <input className={cx('field num', className)} inputMode="decimal" aria-label={label} placeholder={placeholder} value={text} title={max == null ? undefined : `${min} to ${max}`}
    onFocus={(e) => { e.target.select(); }}
    onKeyDown={(e) => { const d = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0; if (d) { e.preventDefault(); commit(); const v = clampStep((value ?? 0) + d, min, max); set(String(v)); onChange(v); } if (e.key === 'Enter') e.currentTarget.blur(); }}
    onChange={(e) => { const t = e.target.value.replace(',', '.').replace(/[^\d.-]/g, ''); set(t); pending.current = t; clearTimeout(timer.current); timer.current = window.setTimeout(() => latest.current(), 800); }}
    onBlur={() => { commit(); }} />;
}
const clampStep = (n: number, min: number, max?: number) => Math.round(Math.max(min, Math.min(max ?? Infinity, n)) * 100) / 100;
export function Stepper({ value, onChange, min = 0, max, step = 1, unit, label, start }: { value: number | null; onChange: (n: number | null) => void; min?: number; max?: number; step?: number; unit?: string; label: string; start?: number }) {
  // The first tap on a blank value begins from a sensible number (e.g. your last weight).
  const bump = (d: number) => onChange(clampStep(value == null ? (start ?? (d > 0 ? Math.max(min, step) : min)) : value + d, min, max));
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" className="lamp grid !w-11 place-items-center !px-0" aria-label={`Less ${label}`} onClick={() => bump(-step)}><Minus size={17} /></button>
      <NumberInput label={label} value={value} onChange={onChange} min={0} max={max} step={step} placeholder="–" className="!w-[84px] text-center text-[16px] font-semibold" />
      <button type="button" className="lamp grid !w-11 place-items-center !px-0" aria-label={`More ${label}`} onClick={() => bump(step)}><Plus size={17} /></button>
      {unit && <span className="ml-1 min-w-10 text-[13px] text-soft">{unit}</span>}
    </div>
  );
}
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={cx('relative h-6 w-11 shrink-0 rounded-full border transition-colors', on ? 'border-accent bg-accent' : 'border-line bg-raised')}><span className={cx('absolute top-[3px] size-4 rounded-full transition-[left]', on ? 'left-[23px] bg-on-accent' : 'left-[3px] bg-soft')} /></button>;
}
export function Row({ label, hint, children, tip }: { label: ReactNode; hint?: ReactNode; children: ReactNode; tip?: string }) {
  return <div className="flex items-center justify-between gap-5 border-t border-line py-3 first:border-0 first:pt-0 last:pb-0"><div className="min-w-0"><div className="flex items-center gap-1 font-semibold">{label}{tip && <Tip text={tip} />}</div>{hint && <div className="text-[13px] text-soft">{hint}</div>}</div><div className="flex shrink-0 items-center gap-2">{children}</div></div>;
}
export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-[11px] border border-line bg-panel p-1">{options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)} className={cx('min-h-8 rounded-lg px-3 text-[13.5px] font-semibold', o.id === value ? 'bg-raised text-ink shadow-[inset_0_0_0_1px_var(--line)]' : 'text-soft hover:text-ink')}>{o.label}</button>)}</div>;
}

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} className={cx('m-auto flex max-h-[88vh] w-[calc(100%-48px)] flex-col rounded-2xl border border-line bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/65', wide ? 'max-w-[860px]' : 'max-w-[560px]')}>
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5"><h2 id={id} className="text-[18px] font-semibold">{title}</h2><IconButton label="Close" onClick={onClose}><X size={18} /></IconButton></div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</div>}
    </dialog>
  );
}
export function Overlays() {
  const { toasts, dismiss, confirm, setConfirm } = useApp();
  const [word, setWord] = useState('');
  const end = (v: boolean) => { confirm!.resolve(v); setConfirm(null); setWord(''); };
  return (
    <>
      <div className="pointer-events-none fixed right-6 bottom-6 z-[70] flex w-[380px] flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={cx('rise pointer-events-auto flex items-center gap-3 rounded-xl border bg-raised px-4 py-3 shadow-xl', t.tone === 'bad' ? 'border-bad' : t.tone === 'good' ? 'border-good' : 'border-line')}>
            <span className="selectable min-w-0 flex-1 break-words">{t.text}</span>
            {t.action && <Button small onClick={() => { t.action!.run(); dismiss(t.id); }}>{t.action.label}</Button>}
            <IconButton label="Dismiss" className="!size-7" onClick={() => dismiss(t.id)}><X size={15} /></IconButton>
          </div>
        ))}
      </div>
      {confirm && (
        <Modal title={confirm.title} onClose={() => end(false)} footer={<><Button onClick={() => end(false)}>Cancel</Button><Button kind={confirm.danger ? 'danger' : 'main'} disabled={!!confirm.word && word.trim().toLowerCase() !== confirm.word.toLowerCase()} onClick={() => end(true)}>{confirm.yes}</Button></>}>
          <p className="whitespace-pre-line">{confirm.body}</p>
          {confirm.word && <div className="mt-4"><Field label={`Type "${confirm.word}" to confirm`}><input className="field" value={word} onChange={(e) => setWord(e.target.value)} /></Field></div>}
        </Modal>
      )}
    </>
  );
}

export const SWATCHES = ['#199e70', '#d95926', '#3987e5', '#c98500', '#9085e9', '#d55181', '#159bb0', '#e8a33d', '#e2645a', '#6f9a1f', '#b06fd6', '#8a96a0'];
export function ColorPick({ value, onChange, none }: { value: string | null; onChange: (c: string | null) => void; none?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Colour">
      {none && <button type="button" aria-pressed={value == null} onClick={() => onChange(null)} className="lamp !min-h-8 !px-3 text-[13px]">{none}</button>}
      {SWATCHES.map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={value === c} onClick={() => onChange(c)} className={cx('size-8 rounded-full', value === c && 'ring-2 ring-ink ring-offset-2 ring-offset-panel')} style={{ background: c }} />)}
      <label className="flex items-center gap-1.5 text-[13px] text-soft"><input type="color" className="size-8 cursor-pointer rounded border-0 bg-transparent p-0" value={value ?? '#888888'} onChange={(e) => onChange(e.target.value)} />Own colour</label>
    </div>
  );
}
export function IconPick({ value, onChange, color }: { value: string; onChange: (n: string) => void; color?: string }) {
  return <div role="group" aria-label="Icon" className="grid max-h-[152px] grid-cols-[repeat(auto-fill,minmax(40px,1fr))] gap-1 overflow-y-auto rounded-xl border border-line p-2">{PICKABLE.map((n) => <button key={n} type="button" aria-label={n.replaceAll('-', ' ')} title={n.replaceAll('-', ' ')} aria-pressed={n === value} onClick={() => onChange(n)} className={cx('grid h-10 place-items-center rounded-lg', n === value ? 'bg-raised ring-2 ring-accent' : 'text-soft hover:bg-raised hover:text-ink')}><Icon name={n} color={n === value ? color : undefined} /></button>)}</div>;
}
export function Badge({ icon, color, size = 36 }: { icon: string; color: string; size?: number }) {
  return <span className="grid shrink-0 place-items-center rounded-[10px]" style={{ width: size, height: size, background: `color-mix(in oklab, ${color} 20%, var(--panel))`, color: `color-mix(in oklab, ${color} 72%, var(--ink))` }}><Icon name={icon} size={size * 0.5} /></span>;
}
/** Reordering by dragging, with buttons elsewhere as the keyboard route. */
export function move<T>(list: T[], from: number, to: number): T[] { const a = [...list]; const [x] = a.splice(from, 1); a.splice(to, 0, x!); return a; }
