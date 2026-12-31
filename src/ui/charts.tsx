import { useState, type ReactNode } from 'react';
import {
  Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Table2 } from 'lucide-react';
import { MONTHS, YEAR, YEAR_END, YEAR_START, addDays, diffDays, eachDay, fmtDate, monthEnd, weekStartOf, weekday } from '../core/dates.ts';
import { categoryScore, dayStatus, scoreRange, type Index } from '../core/engine.ts';
import type { ISODate } from '../core/types.ts';
import { Card, Empty, IconButton, cx, f1, pct } from './kit.tsx';
import { useApp } from './state.tsx';

export interface Serie { key: string; name: string; color: string; type?: 'line' | 'area' | 'bar'; dash?: boolean; faint?: boolean; stack?: string }
type Datum = Record<string, string | number | null | undefined>;

const axis = { stroke: 'var(--line)', tick: { fill: 'var(--soft)', fontSize: 12 }, tickLine: false } as const;
export function useChart() {
  const { settings: s } = useApp();
  return {
    height: s.chartHeight === 'compact' ? 180 : s.chartHeight === 'tall' ? 320 : 240,
    /** Charts of a single thing follow the chosen palette. Comparisons keep each category's own colour. */
    tint: (c?: string | null) => (s.chartPalette === 'accent' ? 'var(--accent)' : s.chartPalette === 'mono' ? 'var(--soft)' : c ?? 'var(--accent)'),
    curve: (s.chartSmooth ? 'monotone' : 'linear') as 'monotone' | 'linear', grid: s.chartGrid,
  };
}

function Tipbox({ active, payload, label, unit, fmtLabel }: { active?: boolean; payload?: { name: string; value: number | null; color?: string; fill?: string; stroke?: string; dataKey?: string }[]; label?: string | number; unit?: string; fmtLabel?: (l: string) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-raised px-3 py-2 text-[13px] shadow-xl">
      {label != null && <div className="mb-1 font-semibold">{fmtLabel ? fmtLabel(String(label)) : label}</div>}
      {payload.filter((p) => p.value != null).map((p, i) => <div key={i} className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: p.color && p.color !== '#fff' ? p.color : p.stroke ?? p.fill }} /><span className="text-soft">{p.name}</span><b className="num ml-auto pl-3">{f1(p.value!)}{unit && (unit === '%' ? '%' : ` ${unit}`)}</b></div>)}
    </div>
  );
}
export function Legend({ items }: { items: { name: string; color: string; dash?: boolean }[] }) {
  return <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-soft">{items.map((i) => <span key={i.name} className="flex items-center gap-1.5"><span className={cx('w-3 rounded-full', i.dash ? 'h-0 border-t-2 border-dashed' : 'h-2')} style={i.dash ? { borderColor: i.color } : { background: i.color }} />{i.name}</span>)}</div>;
}

/** Round axis numbers (0, 5, 10 rather than 0, 4.3, 8.6). */
export function scale(values: number[], fromZero: boolean): { domain: [number, number]; ticks: number[] } {
  if (!values.length) return { domain: [0, 1], ticks: [0, 1] };
  let lo = fromZero ? Math.min(0, ...values) : Math.min(...values), hi = Math.max(...values);
  if (hi === lo) { hi += Math.max(1, Math.abs(hi) * 0.02); if (!fromZero) lo -= Math.max(1, Math.abs(lo) * 0.02); }
  const raw = (hi - lo) / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find((k) => k * mag >= raw * 0.999)! * mag;
  const a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step, ticks: number[] = [];
  for (let v = a; v <= b + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { domain: [a, ticks.at(-1)!], ticks };
}

/** Line, area and bar series on one shared scale. Gaps in the data stay gaps. */
export function XY({ data, series, x = 'x', unit, height, domain, fmtX, refY, bridge }: { data: Datum[]; series: Serie[]; x?: string; unit?: string; height?: number; domain?: [number, number] | 'fit'; fmtX?: (s: string) => string; refY?: { y: number; label: string }; bridge?: boolean }) {
  const c = useChart();
  const top = [...series].reverse().find((s) => s.stack)?.key;
  const fixed = Array.isArray(domain) ? domain : !domain && unit === '%' ? ([0, 100] as [number, number]) : null;
  const vals = data.flatMap((d) => { const own = series.filter((s) => !s.stack).map((s) => d[s.key]), st = series.filter((s) => s.stack).map((s) => d[s.key]); return [...own, st.length ? st.reduce<number>((n, v) => n + (Number(v) || 0), 0) : null].filter((v): v is number => typeof v === 'number'); });
  const nice = scale(refY ? [...vals, refY.y] : vals, domain !== 'fit');
  return (
    <>
      {(series.length > 1 || refY) && <Legend items={[...series, ...(refY ? [{ name: refY.label, color: 'var(--ink)', dash: true }] : [])]} />}
      <ResponsiveContainer width="100%" height={height ?? c.height}>
        <ComposedChart data={data} margin={{ top: 8, right: 10, bottom: 0, left: -8 }} barGap={2} barCategoryGap="22%">
          {c.grid && <CartesianGrid vertical={false} stroke="var(--line)" strokeOpacity={0.6} />}
          <XAxis dataKey={x} {...axis} tickFormatter={fmtX} minTickGap={data.length <= 12 ? 4 : 26} />
          <YAxis {...axis} axisLine={false} domain={fixed ?? nice.domain} ticks={fixed ? undefined : nice.ticks} width={52} tickFormatter={(v) => (Math.abs(v) >= 10000 ? `${f1(v / 1000)}k` : f1(v))} allowDecimals />
          <Tooltip content={<Tipbox unit={unit} fmtLabel={fmtX} />} cursor={{ stroke: 'var(--soft)', strokeWidth: 1, fill: 'var(--raised)', fillOpacity: 0.5 }} />
          {refY && <ReferenceLine y={refY.y} stroke="var(--ink)" strokeDasharray="4 4" />}
          {series.map((s) => s.type === 'bar'
            ? <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} stackId={s.stack} maxBarSize={30} radius={!s.stack || s.key === top ? [4, 4, 0, 0] : 0} stroke={s.stack ? 'var(--panel)' : undefined} strokeWidth={s.stack ? 1.5 : 0} isAnimationActive={false} />
            : s.type === 'area'
              ? <Area key={s.key} dataKey={s.key} name={s.name} type={c.curve} stroke={s.color} fill={s.color} fillOpacity={s.stack ? 0.75 : 0.16} strokeWidth={2} stackId={s.stack} connectNulls={bridge} isAnimationActive={false} dot={data.length < 3} />
              : <Line key={s.key} dataKey={s.key} name={s.name} type={c.curve} stroke={s.color} strokeOpacity={s.faint ? 0.45 : 1} strokeWidth={s.faint ? 1.5 : 2} strokeDasharray={s.dash ? '5 4' : undefined} dot={s.faint || data.length <= 40 ? { r: s.faint ? 1.5 : 2.5, strokeWidth: 0, fill: s.color } : false} activeDot={{ r: 4 }} connectNulls={bridge} isAnimationActive={false} />)}
        </ComposedChart>
      </ResponsiveContainer>
    </>
  );
}

export function HBars({ data, unit = '%', max = 100 }: { data: { name: string; value: number | null; color: string; note?: string }[]; unit?: string; max?: number }) {
  return (
    <div className="flex flex-col gap-3">
      {data.map((d) => (
        <div key={d.name} title={`${d.name}: ${d.value == null ? 'no data' : f1(d.value) + unit}`}>
          <div className="mb-1 flex justify-between gap-3 text-[13.5px]"><span className="truncate">{d.name}</span><span className="num shrink-0 font-semibold">{d.value == null ? <span className="font-normal text-soft">no data</span> : <>{unit === '%' ? Math.round(d.value) : f1(d.value)}{unit}{d.note && <span className="ml-2 font-normal text-soft">{d.note}</span>}</>}</span></div>
          <div className="h-2.5 rounded-full bg-raised"><div className="h-full rounded-full" style={{ width: `${d.value == null ? 0 : Math.min(100, (d.value / (max || 1)) * 100)}%`, background: d.color }} /></div>
        </div>
      ))}
    </div>
  );
}

export function PieBlock({ data, donut = true, center, unit = '' }: { data: { name: string; value: number; color: string }[]; donut?: boolean; center?: ReactNode; unit?: string }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const rows = data.filter((d) => d.value > 0);
  if (!total) return <p className="text-soft">Nothing recorded yet.</p>;
  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative size-[170px] shrink-0">
        <PieChart width={170} height={170}><Pie data={rows} dataKey="value" nameKey="name" innerRadius={donut ? 54 : 0} outerRadius={82} paddingAngle={0} stroke="var(--panel)" strokeWidth={2} isAnimationActive={false} startAngle={90} endAngle={-270}>{rows.map((d) => <Cell key={d.name} fill={d.color} />)}</Pie><Tooltip content={<Tipbox unit={unit} />} /></PieChart>
        {donut && center && <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">{center}</div>}
      </div>
      <ul className="min-w-[150px] flex-1 space-y-1.5 text-[13.5px]">{rows.map((d) => <li key={d.name} className="flex items-center gap-2"><span className="size-2.5 shrink-0 rounded-full" style={{ background: d.color }} /><span className="min-w-0 truncate text-soft">{d.name}</span><b className="num ml-auto">{f1(d.value)}{unit}</b><span className="num w-10 text-right text-soft">{Math.round((d.value / total) * 100)}%</span></li>)}</ul>
    </div>
  );
}

export function Dots({ pairs, xName, yName, color }: { pairs: [number, number][]; xName: string; yName: string; color: string }) {
  const c = useChart(), sx = scale(pairs.map((p) => p[0]), false), sy = scale(pairs.map((p) => p[1]), false);
  return (
    <ResponsiveContainer width="100%" height={c.height + 40}>
      <ScatterChart margin={{ top: 8, right: 12, bottom: 18, left: 0 }}>
        {c.grid && <CartesianGrid stroke="var(--line)" strokeOpacity={0.6} />}
        <XAxis type="number" dataKey="x" name={xName} {...axis} {...sx} tickFormatter={f1} label={{ value: xName, position: 'insideBottom', offset: -10, fill: 'var(--soft)', fontSize: 12 }} />
        <YAxis type="number" dataKey="y" name={yName} {...axis} {...sy} tickFormatter={f1} width={60} label={{ value: yName, angle: -90, position: 'insideLeft', offset: 12, fill: 'var(--soft)', fontSize: 12, style: { textAnchor: 'middle' } }} />
        <Tooltip content={<Tipbox />} cursor={{ stroke: 'var(--soft)' }} />
        <Scatter data={pairs.map(([x, y]) => ({ x, y }))} fill={color} fillOpacity={0.75} stroke="var(--panel)" isAnimationActive={false} />
      </ScatterChart>
    </ResponsiveContainer>
  );
}
export function Spark({ values, color }: { values: { x: string; y: number }[]; color: string }) {
  return <ResponsiveContainer width="100%" height={48}><BarChart data={values} margin={{ top: 2, bottom: 0, left: 0, right: 0 }}><Bar dataKey="y" fill={color} radius={[2, 2, 0, 0]} isAnimationActive={false} /></BarChart></ResponsiveContainer>;
}

/** A chart with its own "show as table" switch, so every number can also be read as text. */
export function ChartCard({ title, tip, children, table, actions, className, empty }: { title: string; tip?: string; children: ReactNode; table?: { head: string[]; rows: (string | number | null)[][] }; actions?: ReactNode; className?: string; empty?: string | false }) {
  const [asTable, set] = useState(false);
  return (
    <Card title={title} tip={tip} className={className} actions={<>{actions}{table && !empty && <IconButton label={asTable ? 'Show as chart' : 'Show as table'} aria-pressed={asTable} className={cx(asTable && '!bg-raised !text-ink')} onClick={() => set(!asTable)}><Table2 size={16} /></IconButton>}</>}>
      {empty ? <Empty>{empty}</Empty> : asTable && table ? <DataTable {...table} /> : children}
    </Card>
  );
}
export function DataTable({ head, rows, max = 320 }: { head: string[]; rows: (string | number | null)[][]; max?: number }) {
  return (
    <div className="selectable overflow-auto" style={{ maxHeight: max }}>
      <table className="w-full text-left text-[13.5px]"><thead className="sticky top-0 bg-panel text-soft"><tr>{head.map((h, i) => <th key={h} className={cx('py-1.5 pr-4 font-semibold', i > 0 && 'text-right')}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, k) => <td key={k} className={cx('py-1.5 pr-4', k > 0 && 'num text-right')}>{c == null ? '–' : typeof c === 'number' ? f1(c) : c}</td>)}</tr>)}</tbody></table>
    </div>
  );
}

/* ---------------------------------------------------------------- heatmaps */

export type HeatSource = { kind: 'overall' } | { kind: 'category'; id: number };
export function heatCell(ix: Index, date: ISODate, src: HeatSource) {
  const cat = src.kind === 'category' ? src.id : undefined;
  const st = dayStatus(ix, date, cat);
  const r = st.status === 'future' ? null : scoreRange(ix, date, date);
  const score = r ? (cat == null ? r.score : categoryScore(r, cat)?.score ?? null) : null;
  return { ...st, score };
}
/** Five steps from dim to bright. 0% still shows, so a recorded low day never looks like a blank one. */
export const heat = (score: number | null, color: string) => {
  if (score == null) return `color-mix(in oklab, ${color} 14%, var(--raised))`;
  const step = [24, 42, 60, 80, 100][Math.min(4, Math.floor(score / 20))]!;
  return `color-mix(in oklab, ${color} ${step}%, var(--bg))`;
};
export const STATUS_TEXT = { complete: 'Completed', partial: 'Partly filled', empty: 'Not filled', na: 'Nothing scheduled', future: 'Not yet' } as const;

function DayCell({ date, src, color, onPick, num }: { date: ISODate; src: HeatSource; color: string; onPick?: (d: ISODate) => void; num?: boolean }) {
  const { ix, today, started } = useApp();
  const c = heatCell(ix, date, src);
  const filled = c.status === 'complete' || c.status === 'partial';
  const label = `${fmtDate(date, 'long')}: ${STATUS_TEXT[c.status]}${c.score != null ? `, ${Math.round(c.score)}%` : ''}`;
  return (
    <button type="button" className="day w-full" data-s={c.status} data-today={(started && date === today) || undefined} title={label} aria-label={label} disabled={c.status === 'future'} onClick={() => onPick?.(date)}
      style={filled ? { background: heat(c.score, color) } : undefined}>
      {num && <span className="num absolute inset-0 grid place-items-center text-[11.5px] font-semibold" style={{ color: filled && (c.score ?? 0) >= 60 ? '#fff' : 'var(--ink)', textShadow: filled && (c.score ?? 0) >= 60 ? '0 0 3px #0008' : undefined }}>{+date.slice(8)}</span>}
    </button>
  );
}
export function HeatLegend({ color }: { color: string }) {
  const item = (s: string, text: string, style?: object) => <span className="flex items-center gap-1.5"><span className="day inline-block size-3.5" data-s={s} style={style} />{text}</span>;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-soft">
      <span className="flex items-center gap-1.5">Low {[10, 30, 50, 70, 90].map((v) => <span key={v} className="day inline-block size-3.5" style={{ background: heat(v, color) }} />)} High</span>
      {item('complete', 'Completed', { background: heat(90, color) })}{item('partial', 'Partly filled', { background: heat(90, color) })}{item('empty', 'Not filled')}{item('na', 'Nothing scheduled')}
    </div>
  );
}
export function YearGrid({ src, color, onPick }: { src: HeatSource; color: string; onPick: (d: ISODate) => void }) {
  const { settings } = useApp();
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(232px,1fr))] gap-x-7 gap-y-6">
      {MONTHS.map((name, i) => {
        const first = `${YEAR}-${String(i + 1).padStart(2, '0')}-01`, pad = (weekday(first) - settings.weekStart + 7) % 7;
        return (
          <div key={name}>
            <h3 className="mb-2 text-[14.5px] font-semibold">{name}</h3>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: 7 }, (_, d) => <span key={d} className="text-center text-[11px] text-soft">{['S', 'M', 'T', 'W', 'T', 'F', 'S'][(d + settings.weekStart) % 7]}</span>)}
              {Array.from({ length: pad }, (_, d) => <span key={`p${d}`} />)}
              {eachDay(first, monthEnd(first)).map((d) => <DayCell key={d} date={d} src={src} color={color} onPick={onPick} num />)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
/** The whole year in one strip: one column per week. */
export function YearStrip({ src, color, onPick }: { src: HeatSource; color: string; onPick: (d: ISODate) => void }) {
  const { settings } = useApp();
  const start = weekStartOf(YEAR_START, settings.weekStart), weeks = Math.ceil((diffDays(start, YEAR_END) + 1) / 7);
  return (
    <div className="overflow-x-auto pb-1"><div className="min-w-[760px]">
      <div className="mb-1 grid text-[11.5px] text-soft" style={{ gridTemplateColumns: `repeat(${weeks}, 1fr)` }}>
        {MONTHS.map((m, i) => <span key={m} className="whitespace-nowrap" style={{ gridColumnStart: Math.floor(diffDays(start, `${YEAR}-${String(i + 1).padStart(2, '0')}-01`) / 7) + 1, gridRow: 1 }}>{m.slice(0, 3)}</span>)}
      </div>
      <div className="grid grid-flow-col gap-[3px]" style={{ gridTemplateRows: 'repeat(7, auto)', gridTemplateColumns: `repeat(${weeks}, 1fr)` }}>
        {Array.from({ length: weeks * 7 }, (_, i) => { const d = addDays(start, i); return d < YEAR_START || d > YEAR_END ? <span key={i} /> : <DayCell key={i} date={d} src={src} color={color} onPick={onPick} />; })}
      </div>
    </div></div>
  );
}
export const scoreLabel = (n: number | null | undefined) => pct(n);
