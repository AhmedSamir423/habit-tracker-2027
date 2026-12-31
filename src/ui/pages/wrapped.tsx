import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, FileText, Image } from 'lucide-react';
import { MONTHS, YEAR, YEAR_START, allMonths, eachDay, fmtDate, monthEnd, monthName, monthOf } from '../../core/dates.ts';
import { scoreRange, type Index } from '../../core/engine.ts';
import { monthReport, yearReport, type MonthReport, type Report, type YearReport } from '../../core/wrapped.ts';
import { Button, Empty, IconButton, Page, cx, f0, f1, pct, plural } from '../kit.tsx';
import { api, useApp } from '../state.tsx';

const W = 1280, H = 720;
type Field = { bg: string; ink: string; soft: string; lit: string };
const F: Record<string, Field> = {
  night: { bg: '#0c1218', ink: '#f7f3e8', soft: '#a9b3b6', lit: '#f0ab3f' }, amber: { bg: '#efab3e', ink: '#1c1405', soft: '#5d430d', lit: '#1c1405' }, green: { bg: '#0d4f3b', ink: '#effaf3', soft: '#a7d3bf', lit: '#ffd27a' },
  rust: { bg: '#c2481a', ink: '#fff5ee', soft: '#ffd2bb', lit: '#ffd88a' }, blue: { bg: '#173f7d', ink: '#eff5ff', soft: '#b0c9ee', lit: '#ffc861' }, plum: { bg: '#5a1e48', ink: '#fff0f8', soft: '#e3b2d0', lit: '#ffc861' }, sand: { bg: '#ece5d4', ink: '#1a1c17', soft: '#5f604f', lit: '#c2481a' },
};
interface Slide { id: string; field: Field; body: ReactNode }
const Big = ({ children, size = 220 }: { children: ReactNode; size?: number }) => <div className="num" style={{ fontFamily: 'Archivo', fontStretch: '118%', fontWeight: 800, fontSize: size, lineHeight: 0.92, letterSpacing: '-.04em' }}>{children}</div>;
const Head = ({ children, size = 46 }: { children: ReactNode; size?: number }) => <div style={{ fontFamily: 'Archivo', fontWeight: 700, fontSize: size, lineHeight: 1.08, letterSpacing: '-.02em', textWrap: 'balance' }}>{children}</div>;
const Say = ({ children, f, w = 620 }: { children: ReactNode; f: Field; w?: number }) => <p style={{ fontSize: 25, lineHeight: 1.4, color: f.soft, maxWidth: w }}>{children}</p>;
const Num = ({ v, l, f, size = 76 }: { v: ReactNode; l: string; f: Field; size?: number }) => <div><Big size={size}>{v}</Big><div style={{ fontSize: 22, color: f.soft, marginTop: 10 }}>{l}</div></div>;

/** One lamp per day. How brightly it burns is that day's score; blank days stay as unlit outlines. */
function Lamps({ days, f, size = 58, gap = 14, cols = 7 }: { days: (number | null)[]; f: Field; size?: number; gap?: number; cols?: number }) {
  return <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, ${size}px)`, gap }}>{days.map((s, i) => <span key={i} style={{ width: size, height: size, borderRadius: '50%', ...(s == null ? { border: `1.5px solid ${f.soft}`, opacity: 0.35 } : { background: f.lit, opacity: 0.18 + (s / 100) * 0.82, boxShadow: s >= 70 && size > 20 ? `0 0 ${size * 0.5}px -${size * 0.1}px ${f.lit}` : undefined }) }} />)}</div>;
}
function Bars({ rows, f, w = 560, max = 100, unit = '%' }: { rows: { n: string; v: number }[]; f: Field; w?: number; max?: number; unit?: string }) {
  return <div style={{ width: w, display: 'flex', flexDirection: 'column', gap: 14 }}>{rows.map((r) => <div key={r.n}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 21, marginBottom: 6 }}><span>{r.n}</span><b className="num">{f0(r.v)}{unit}</b></div><div style={{ height: 13, borderRadius: 9, background: `color-mix(in srgb, ${f.ink} 16%, transparent)` }}><div style={{ height: '100%', borderRadius: 9, width: `${Math.min(100, (r.v / (max || 1)) * 100)}%`, background: f.lit }} /></div></div>)}</div>;
}
const Split = ({ a, b, gap = 80 }: { a: ReactNode; b: ReactNode; gap?: number }) => <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'space-between', gap }}><div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 26 }}>{a}</div>{b}</div>;
const Stack = ({ children }: { children: ReactNode }) => <div style={{ display: 'flex', height: '100%', flexDirection: 'column', justifyContent: 'center', gap: 28 }}>{children}</div>;
const dayValues = (ix: Index, from: string, to: string) => eachDay(from, to).map((d) => (d > ix.today ? null : scoreRange(ix, d, d).score));
const share = (a: number, b: number) => (b ? (a / b) * 100 : 0);

/** Slides that months and the year have in common. A slide only exists when there is data for it. */
function shared(r: Report, unit: string, period: string): Slide[] {
  const out: Slide[] = [], p = r.prayers;
  if (r.bestCategory) out.push({ id: 'best', field: F.sand!, body: <Split a={<><Head>Your strongest area was</Head><Big size={Math.max(48, Math.min(140, Math.floor(540 / (0.68 * Math.max(...r.bestCategory.category.name.split(' ').map((w) => w.length))))))}>{r.bestCategory.category.name}</Big><Say f={F.sand!}>It averaged {pct(r.bestCategory.score)} over {period}.</Say></>} b={<Bars f={F.sand!} w={470} rows={r.ranking.slice(0, 8).map((x) => ({ n: x.category.name, v: x.score }))} />} /> });
  if (p.recorded) out.push({ id: 'prayers', field: F.green!, body: <Split a={<><Head>You recorded {plural(p.recorded, 'prayer')} and prayed</Head><Big>{f0(p.performed)}</Big>{r.quran > 0 && <Say f={F.green!}>You also memorized {f1(r.quran)} pages of Quran.</Say>}</>} b={<Bars f={F.green!} w={430} rows={[{ n: 'Performed', v: share(p.performed, p.recorded) }, ...(p.onTimeKnown ? [{ n: 'On time', v: share(p.onTime, p.onTimeKnown) }] : []), ...(p.masjidKnown ? [{ n: 'In the masjid', v: share(p.masjid, p.masjidKnown) }] : [])]} />} /> });
  if (r.consistent || r.longest) out.push({ id: 'steady', field: F.amber!, body: <Stack>{r.consistent && <><Head>Your most consistent habit was {r.consistent.name.replace('?', '')}</Head><Say f={F.amber!} w={900}>{r.consistent.stats.wins} of {r.consistent.stats.scored} recorded times, {pct(r.consistent.stats.winRate)}.</Say></>}{r.longest && <div style={{ display: 'flex', alignItems: 'flex-end', gap: 34, marginTop: 14 }}><Big size={250}>{r.longest.streak.longest}</Big><div style={{ paddingBottom: 26 }}><Head size={40}>{r.longest.streak.longest === 1 ? 'day' : 'days'} in a row</Head><Say f={F.amber!}>{r.longest.name.replace('?', '')} was your longest streak.</Say></div></div>}</Stack> });
  const st = [r.qbank.total > 0 && { v: f0(r.qbank.total), l: 'QBank questions' }, r.qbank.accuracy != null && { v: pct(r.qbank.accuracy), l: 'correct' }, (r.anki.cards > 0 || r.anki.days > 0) && (r.anki.cards ? { v: f0(r.anki.cards), l: 'Anki cards reviewed' } : { v: r.anki.days, l: 'days of Anki reviews' }), (r.reading.pages > 0 || r.reading.days > 0) && (r.reading.pages ? { v: f0(r.reading.pages), l: 'pages read' } : { v: r.reading.days, l: 'days with reading' })].filter(Boolean) as { v: ReactNode; l: string }[];
  if (st.length) out.push({ id: 'study', field: F.blue!, body: <Stack><Head>What you put in your head</Head><div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '48px 60px' }}>{st.map((x) => <Num key={x.l} f={F.blue!} size={116} v={x.v} l={x.l} />)}</div>{r.reading.books.length > 0 && <Say f={F.blue!} w={1000}>On your shelf: {r.reading.books.slice(0, 4).join(', ')}{r.reading.books.length > 4 ? ` and ${r.reading.books.length - 4} more` : ''}.</Say>}</Stack> });
  if (r.gym.sessions) out.push({ id: 'gym', field: F.rust!, body: <Split a={<><Head>You trained</Head><Big size={260}>{r.gym.sessions}</Big><Head>{r.gym.sessions === 1 ? 'time' : 'times'}</Head></>} b={<div style={{ width: 480, display: 'flex', flexDirection: 'column', gap: 38 }}>{r.gym.volume > 0 && <Num f={F.rust!} v={f0(r.gym.volume)} l={`${unit} lifted in total`} />}{r.gym.cardioMinutes > 0 && <Num f={F.rust!} v={f0(r.gym.cardioMinutes)} l="minutes of cardio" />}{r.gym.topExercise && <Say f={F.rust!}>Most trained: {r.gym.topExercise}.</Say>}</div>} /> });
  const d = r.diet, dn = d.yes + d.mostly + d.no;
  if (dn || r.weight || r.wellness.length) out.push({ id: 'body', field: F.plum!, body: <Stack>{dn > 0 && <><Head>You stayed on track with food on {d.yes} of {plural(dn, 'day')}</Head><div style={{ display: 'flex', height: 34, gap: 4, borderRadius: 10, overflow: 'hidden' }}>{([[d.yes, 1], [d.mostly, 0.5], [d.no, 0.18]] as const).map(([n, o], i) => n > 0 && <span key={i} style={{ flex: n, background: F.plum!.lit, opacity: o }} />)}</div><Say f={F.plum!} w={900}>{d.yes} yes, {d.mostly} mostly, {d.no} no.</Say></>}<div style={{ display: 'flex', flexWrap: 'wrap', gap: '30px 56px', marginTop: 10 }}>{r.weight && <Num f={F.plum!} size={64} v={`${r.weight.change > 0 ? '+' : r.weight.change < 0 ? '−' : ''}${f1(Math.abs(r.weight.change))}`} l={`${r.weight.unit}, from ${f1(r.weight.first)} to ${f1(r.weight.last)}`} />}{r.wellness.slice(0, r.weight ? 3 : 4).map((x) => <Num key={x.name} f={F.plum!} size={64} v={f1(x.average)} l={x.unit === '/ 5' ? `average ${x.name.toLowerCase()}, out of 5` : `${x.unit} of ${x.name.toLowerCase()} on average`} />)}</div></Stack> });
  return out;
}
function movement(r: Report, a: string, b: string): Slide[] {
  if (!r.improvement && !r.weakest && !r.decline) return [];
  const f = F.sand!;
  return [{ id: 'change', field: f, body: <div style={{ display: 'grid', height: '100%', gridTemplateColumns: '1fr 1fr', gap: 70, alignItems: 'center' }}>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>{r.improvement ? <><Head size={34}>Biggest improvement</Head><Big size={130}>+{f0(r.improvement.delta)}</Big><Say f={f}>{r.improvement.name.replace('?', '')} went from {pct(r.improvement.before)} {a} to {pct(r.improvement.after)} {b}.</Say></> : <><Head size={34}>Biggest improvement</Head><Say f={f}>There are not enough records from two periods to compare yet.</Say></>}</div>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}><Head size={34}>Needs the most care</Head>{r.weakest ? <><Big size={130}>{pct(r.weakest.stats.score)}</Big><Say f={f}>{r.weakest.name.replace('?', '')} had your lowest score.</Say></> : <Say f={f}>Nothing scored below 80%.</Say>}{r.decline && <Say f={f}>{r.decline.name.replace('?', '')} slipped by {f0(-r.decline.delta)} points.</Say>}</div></div> }];
}
export function monthSlides(ix: Index, r: MonthReport): Slide[] {
  const name = monthName(r.month), days = dayValues(ix, r.from, monthEnd(r.from)), n = F.night!, p = r.previous;
  return [
    { id: 'cover', field: n, body: <Split a={<><Big size={name.length > 7 ? 112 : 150}>{name}</Big><Head size={54}>wrapped</Head><Say f={n}>One lamp for each day. You lit {r.score.daysLogged} of {days.length}{r.inProgress ? ' so far' : ''}.</Say></>} b={<Lamps days={days} f={n} />} /> },
    ...(r.score.score != null ? [{ id: 'score', field: F.amber!, body: <Split a={<><Head>Your {name} score</Head><Big size={300}>{f0(r.score.score)}</Big><Say f={F.amber!}>{r.delta != null ? `${r.delta >= 0 ? 'Up' : 'Down'} ${f1(Math.abs(r.delta))} points from ${monthName(p!.from)}.` : 'This is your first month to compare against.'} {r.score.coverage != null && `Based on ${pct(r.score.coverage)} of the expected questions.`}</Say></>} b={<div style={{ width: 330, display: 'flex', flexDirection: 'column', gap: 40 }}><Num f={F.amber!} v={pct(r.score.completion)} l="of answers met their target" />{r.bestDay && <Num f={F.amber!} v={pct(r.bestDay.score)} l={`on your best day, ${fmtDate(r.bestDay.date, 'short')}`} />}</div>} /> }] : []),
    ...shared(r, ix.settings.weightUnit, name), ...movement(r, p ? `in ${monthName(p.from)}` : '', `in ${name}`),
    ...(p ? [{ id: 'compare', field: n, body: <Stack><Head>{name} next to {monthName(p.from)}</Head><table className="num" style={{ fontSize: 27, width: '100%', borderCollapse: 'collapse' }}><tbody>{([['Score', pct(p.score.score), pct(r.score.score)], ['Days logged', p.score.daysLogged, r.score.daysLogged], ['Prayers performed', p.prayers.performed, r.prayers.performed], ['Gym sessions', p.gym.sessions, r.gym.sessions], ['QBank questions', f0(p.qbank.total), f0(r.qbank.total)], ['Anki cards', f0(p.anki.cards), f0(r.anki.cards)], ['Pages read', f0(p.reading.pages), f0(r.reading.pages)]] as const).map(([l, x, y]) => <tr key={l} style={{ borderTop: `1px solid ${n.soft}44` }}><td style={{ padding: '13px 0', color: n.soft }}>{l}</td><td style={{ textAlign: 'right', color: n.soft }}>{x}</td><td style={{ textAlign: 'right', fontWeight: 700, width: 240 }}>{y}</td></tr>)}</tbody></table></Stack> }] : []),
  ];
}
export function yearSlides(ix: Index, r: YearReport): Slide[] {
  const n = F.night!, days = dayValues(ix, YEAR_START, `${YEAR}-12-31`), g = r.goals, gn = ix.snap.goals.length, first = r.months.filter((m) => m.daysLogged >= 7), f = F.blue!;
  return [
    { id: 'cover', field: n, body: <Split gap={50} a={<><Big size={138}>2027</Big><Head size={54}>wrapped</Head><Say f={n} w={420}>365 lamps. You lit {r.score.daysLogged}{r.inProgress ? ' so far' : ''}.</Say></>} b={<Lamps days={days} f={n} size={17} gap={9} cols={25} />} /> },
    ...(r.score.score != null ? [{ id: 'score', field: F.amber!, body: <Split a={<><Head>Your score for the year</Head><Big size={300}>{f0(r.score.score)}</Big><Say f={F.amber!}>{plural(r.score.answers, 'scored answer')}, covering {pct(r.score.coverage)} of what was asked.</Say></>} b={<div style={{ width: 330 }}><Num f={F.amber!} v={pct(r.score.completion)} l="of answers met their target" /></div>} /> }] : []),
    ...(first.length ? [{ id: 'months', field: f, body: <Stack><Head>{r.bestMonth && r.worstMonth && r.bestMonth.month !== r.worstMonth.month ? `${monthName(r.bestMonth.month)} was your best month, ${monthName(r.worstMonth.month)} the hardest` : 'Month by month'}</Head><div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 14, height: 360, alignItems: 'end' }}>{r.months.map((m) => <div key={m.month} style={{ textAlign: 'center' }}><div className="num" style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>{m.score == null ? '' : f0(m.score)}</div><div style={{ height: m.score == null ? 4 : Math.max(4, m.score * 2.7), borderRadius: 8, background: m.month === r.bestMonth?.month ? f.lit : f.soft, opacity: m.score == null ? 0.3 : m.month === r.bestMonth?.month ? 1 : 0.55 }} /><div style={{ fontSize: 19, marginTop: 10, color: f.soft }}>{monthName(m.month).slice(0, 3)}</div></div>)}</div></Stack> }] : []),
    ...shared(r, ix.settings.weightUnit, 'the year'),
    ...(r.quran > 0 ? [{ id: 'quran', field: F.green!, body: <Stack><Head>Quran pages memorized</Head><Big size={300}>{f1(r.quran)}</Big><Say f={F.green!}>May they stay with you.</Say></Stack> }] : []),
    ...(gn ? [{ id: 'goals', field: F.night!, body: <Split a={<><Head>Of {plural(gn, 'goal')} you reached</Head><Big size={280}>{g.achieved.length}</Big><Say f={n}>{plural(g.partial.length, 'more was', 'more were')} partly done, {g.unfinished.length} not started.</Say></>} b={<Bars f={n} w={500} rows={[...g.achieved, ...g.partial, ...g.unfinished].slice(0, 7).map((x) => ({ n: x.goal.title.slice(0, 38), v: x.p.progress }))} />} /> }] : []),
    ...movement(r, first[0] ? `in ${monthName(first[0].month)}` : '', first.length ? `in ${monthName(first.at(-1)!.month)}` : ''),
  ];
}

function Canvas({ s, style }: { s: Slide; style?: CSSProperties }) {
  return <div data-slide={s.id} style={{ width: W, height: H, padding: '72px 88px', background: s.field.bg, color: s.field.ink, overflow: 'hidden', position: 'relative', fontFamily: 'var(--font-sans)', ...style }}>{s.body}</div>;
}
/** The shareable picture: the whole period on one 1080 × 1350 card. */
export function Poster({ ix, r, title }: { ix: Index; r: Report; title: string }) {
  const f = F.night!, year = title === '2027', p = r.prayers;
  const facts = [p.recorded > 0 && [f0(p.performed), 'prayers performed'], r.gym.sessions > 0 && [f0(r.gym.sessions), 'gym sessions'], r.qbank.total > 0 && [f0(r.qbank.total), 'QBank questions'], r.anki.cards > 0 && [f0(r.anki.cards), 'Anki cards'], r.reading.pages > 0 && [f0(r.reading.pages), 'pages read'], r.quran > 0 && [f1(r.quran), 'Quran pages'], r.longest && [String(r.longest.streak.longest), `day streak, ${r.longest.name.replace('?', '')}`], r.diet.score != null && [pct(r.diet.score), 'diet score']].filter(Boolean).slice(0, 6) as string[][];
  return (
    <div data-poster style={{ width: 1080, height: 1350, padding: 80, background: f.bg, color: f.ink, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', fontFamily: 'var(--font-sans)', overflow: 'hidden' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}><div><Big size={title.length > 7 ? 96 : 124}>{title}</Big><Head size={44}>wrapped</Head></div><div style={{ textAlign: 'right' }}><div style={{ color: f.lit }}><Big size={150}>{r.score.score == null ? '–' : f0(r.score.score)}</Big></div><div style={{ fontSize: 24, color: f.soft, marginTop: 8 }}>overall score</div></div></div>
      {year ? <Lamps days={dayValues(ix, YEAR_START, `${YEAR}-12-31`)} f={f} size={20} gap={9.6} cols={31} /> : <Lamps days={dayValues(ix, r.from, monthEnd(r.from))} f={f} size={64} gap={24} cols={10} />}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '34px 50px' }}>{facts.map(([v, l]) => <Num key={l} f={f} size={74} v={v} l={l!} />)}</div>
      {r.bestCategory && <Head size={34}>Best area: {r.bestCategory.category.name}, {pct(r.bestCategory.score)}</Head>}
    </div>
  );
}

function Player({ slides, onExport, busy }: { slides: Slide[]; onExport: (f: 'pdf' | 'png') => void; busy: boolean }) {
  const [i, setI] = useState(0), box = useRef<HTMLDivElement>(null), [scale, setScale] = useState(0.8), at = Math.min(i, slides.length - 1), s = slides[at]!;
  useEffect(() => { const o = new ResizeObserver(([e]) => setScale(e!.contentRect.width / W)); o.observe(box.current!); return () => o.disconnect(); }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest('input,select,textarea,dialog')) return; if (e.key === 'ArrowRight') setI((x) => Math.min(slides.length - 1, x + 1)); if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1)); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [slides.length]);
  return (
    <>
      <div ref={box} className="relative overflow-hidden rounded-2xl" style={{ height: H * scale }} aria-live="polite" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setI((x) => Math.max(0, Math.min(slides.length - 1, x + (e.clientX - r.left < r.width / 3 ? -1 : 1)))); }}><div key={s.id} className="rise" style={{ transformOrigin: '0 0', width: W, height: H, zoom: scale }}><Canvas s={s} /></div></div>
      <div className="mt-4 flex items-center justify-between gap-4"><div className="flex items-center gap-2"><IconButton label="Previous slide" disabled={at === 0} onClick={() => setI(at - 1)}><ChevronLeft size={20} /></IconButton><div className="flex gap-1.5">{slides.map((x, k) => <button key={x.id} type="button" aria-label={`Slide ${k + 1}`} aria-current={k === at} onClick={() => setI(k)} className={cx('h-2 rounded-full transition-all', k === at ? 'w-8 bg-accent' : 'w-4 bg-line hover:bg-soft')} />)}</div><IconButton label="Next slide" disabled={at === slides.length - 1} onClick={() => setI(at + 1)}><ChevronRight size={20} /></IconButton></div>
        <div className="flex gap-2"><Button disabled={busy} icon={<Image size={16} />} onClick={() => onExport('png')}>Save as image</Button><Button disabled={busy} icon={<FileText size={16} />} onClick={() => onExport('pdf')}>Save as PDF</Button></div></div>
    </>
  );
}
function useExport() {
  const { run, toast } = useApp(), [busy, set] = useState(false);
  return { busy, go: async (kind: 'monthly' | 'annual', month: string | null, f: 'pdf' | 'png') => { set(true); const file = await run(() => api.exportReport(kind, month, f)); set(false); if (typeof file === 'string') toast('Saved', 'good', { label: 'Show file', run: () => api.showFile(file) }); } };
}
export function MonthlyWrapped() {
  const { ix, today, route, go, started } = useApp(), ex = useExport(), month = allMonths().includes(route[1] ?? '') ? route[1]! : monthOf(today);
  const r = useMemo(() => monthReport(ix, month), [ix, month]), slides = useMemo(() => (r.hasData ? monthSlides(ix, r) : []), [ix, r]);
  return (
    <Page title="Monthly Wrapped" sub={r.inProgress && r.hasData ? 'This month is still going, so the story will keep changing.' : 'The story of your month, from your own records.'}>
      <div className="mb-5 flex flex-wrap gap-1.5" role="group" aria-label="Month">{MONTHS.map((m, i) => { const id = allMonths()[i]!; return <button key={m} type="button" className="lamp !min-h-9 !px-3 text-[13.5px]" aria-pressed={id === month} disabled={!started || `${id}-01` > today} onClick={() => go(`/monthly/${id}`)}>{m.slice(0, 3)}</button>; })}</div>
      {slides.length ? <Player key={month} slides={slides} busy={ex.busy} onExport={(f) => ex.go('monthly', month, f)} /> : <Empty>{started ? `Nothing is recorded in ${monthName(month)} yet. Complete a check-in and the story starts here.` : 'Your first story starts in January 2027.'}</Empty>}
    </Page>
  );
}
export function AnnualWrapped() {
  const { ix } = useApp(), ex = useExport(), r = useMemo(() => yearReport(ix), [ix]), slides = useMemo(() => (r.hasData ? yearSlides(ix, r) : []), [ix, r]);
  return <Page title="Annual Wrapped" sub={r.inProgress && r.hasData ? 'A preview. The full story is ready on 31 December 2027.' : 'Your whole 2027, from your own records.'}>{slides.length ? <Player slides={slides} busy={ex.busy} onExport={(f) => ex.go('annual', null, f)} /> : <Empty>Your year in review builds up as you check in.</Empty>}</Page>;
}

/** Rendered in an invisible window for PDF and image export. */
export function PrintView() {
  const { route, ix } = useApp(), [, kind, month, format] = route;
  useEffect(() => {
    document.body.classList.add('printing');
    void document.fonts.ready.then(() => Promise.all([...document.fonts].map((f) => f.load().catch(() => null)))).then(() => requestAnimationFrame(() => requestAnimationFrame(() => api.printReady())));
  }, []);
  if (kind === 'summary') return <Summary />;
  const m = kind === 'monthly' ? monthReport(ix, month!) : null, y = m ? null : yearReport(ix);
  if (format === 'png') return <Poster ix={ix} r={(m ?? y)!} title={m ? monthName(month!) : '2027'} />;
  const slides = m ? monthSlides(ix, m) : yearSlides(ix, y!);
  return <><style>{`@page { size: ${W}px ${H}px; margin: 0 } * { print-color-adjust: exact }`}</style>{slides.map((s) => <Canvas key={s.id} s={s} style={{ breakAfter: 'page', breakInside: 'avoid' }} />)}</>;
}
function Summary() {
  const { ix, today } = useApp(), r = yearReport(ix), th: CSSProperties = { textAlign: 'right', padding: '6px 0', borderBottom: '1px solid #999' }, td: CSSProperties = { textAlign: 'right', padding: '6px 0', borderBottom: '1px solid #ddd' }, l: CSSProperties = { textAlign: 'left' };
  const rows = r.months.filter((m) => m.daysLogged).map((m) => ({ m, s: monthReport(ix, m.month) }));
  return (
    <div style={{ background: '#fff', color: '#161b1d', padding: 0, fontSize: 13, fontFamily: 'var(--font-sans)' }}><style>{':root { color-scheme: light !important; --bg: #fff !important } @page { size: A4; margin: 18mm 16mm } h2 { font-size: 17px; margin: 24px 0 8px; font-weight: 700 } table { width: 100%; border-collapse: collapse } tr { break-inside: avoid }'}</style>
      <h1 style={{ fontSize: 28, fontWeight: 800 }}>Habit Tracker 2027</h1><p>Summary up to {fmtDate(today, 'long')}. Only recorded answers are counted.</p>
      <h2>Overall</h2><p>Score {pct(r.score.score)}. Completion {pct(r.score.completion)}. Coverage {pct(r.score.coverage)}. {plural(r.score.daysLogged, 'day')} logged.</p>
      <h2>Categories</h2><table><thead><tr><th style={{ ...th, ...l }}>Category</th><th style={th}>Score</th><th style={th}>Completion</th><th style={th}>Coverage</th><th style={th}>Answers</th></tr></thead><tbody>{r.score.categories.map((c) => <tr key={c.category.id}><td style={{ ...td, ...l }}>{c.category.name}</td><td style={td}>{pct(c.score)}</td><td style={td}>{pct(c.completion)}</td><td style={td}>{pct(c.coverage)}</td><td style={td}>{c.answers}</td></tr>)}</tbody></table>
      {rows.length > 0 && <><h2>Months</h2><table><thead><tr><th style={{ ...th, ...l }}>Month</th>{['Score', 'Days', 'Prayers', 'Gym', 'QBank', 'Anki', 'Pages'].map((x) => <th key={x} style={th}>{x}</th>)}</tr></thead><tbody>{rows.map(({ m, s }) => <tr key={m.month}><td style={{ ...td, ...l }}>{monthName(m.month)}</td><td style={td}>{pct(m.score)}</td><td style={td}>{m.daysLogged}</td><td style={td}>{s.prayers.performed}</td><td style={td}>{s.gym.sessions}</td><td style={td}>{f0(s.qbank.total)}</td><td style={td}>{f0(s.anki.cards)}</td><td style={td}>{f0(s.reading.pages)}</td></tr>)}</tbody></table></>}
      <h2>Totals</h2><p>{plural(r.prayers.performed, 'prayer')} performed out of {r.prayers.recorded} recorded. {plural(r.gym.sessions, 'gym session')}, {f0(r.gym.volume)} {ix.settings.weightUnit} lifted. {f0(r.qbank.total)} QBank questions{r.qbank.accuracy != null && ` at ${pct(r.qbank.accuracy)} accuracy`}. {f0(r.anki.cards)} Anki cards. {f0(r.reading.pages)} pages read. {f1(r.quran)} Quran pages memorized.</p>
      {ix.snap.goals.length > 0 && <><h2>Goals</h2><table><tbody>{[...r.goals.achieved, ...r.goals.partial, ...r.goals.unfinished].map((g) => <tr key={g.goal.id}><td style={{ ...td, ...l }}>{g.goal.title}</td><td style={td}>{pct(g.p.progress)}</td></tr>)}</tbody></table></>}
    </div>
  );
}
