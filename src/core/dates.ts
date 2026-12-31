import type { ISODate } from './types.ts';

export const YEAR = 2027;
export const YEAR_START: ISODate = '2027-01-01';
export const YEAR_END: ISODate = '2027-12-31';
export const TIME_ZONE = 'Africa/Cairo';
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const DAY = 86400000;
const toMs = (d: ISODate) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const fromMs = (ms: number): ISODate => new Date(ms).toISOString().slice(0, 10);

const cairo = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const cairoTime = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** The real calendar date in Cairo, whatever the computer's own time zone is. */
export const cairoToday = (now = new Date()): ISODate => cairo.format(now);
export const cairoClock = (now = new Date()): string => cairoTime.format(now);

export const isDate = (s: unknown): s is ISODate =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && fromMs(toMs(s)) === s;
export const inYear = (d: ISODate) => d >= YEAR_START && d <= YEAR_END;
export const clampYear = (d: ISODate) => (d < YEAR_START ? YEAR_START : d > YEAR_END ? YEAR_END : d);
export const addDays = (d: ISODate, n: number) => fromMs(toMs(d) + n * DAY);
export const diffDays = (a: ISODate, b: ISODate) => Math.round((toMs(b) - toMs(a)) / DAY);
export const weekday = (d: ISODate) => new Date(toMs(d)).getUTCDay();
export const monthOf = (d: ISODate) => d.slice(0, 7);
export const monthName = (m: string) => MONTHS[+m.slice(5, 7) - 1]!;
export const monthStart = (d: ISODate): ISODate => d.slice(0, 7) + '-01';
export const monthEnd = (d: ISODate): ISODate =>
  fromMs(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0));
export const weekStartOf = (d: ISODate, first: number): ISODate => addDays(d, -((weekday(d) - first + 7) % 7));
export const minDate = (a: ISODate, b: ISODate) => (a < b ? a : b);
export const maxDate = (a: ISODate, b: ISODate) => (a > b ? a : b);

export function eachDay(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let ms = toMs(from), end = toMs(to); ms <= end; ms += DAY) out.push(fromMs(ms));
  return out;
}
export const allMonths = (): string[] => MONTHS.map((_, i) => `${YEAR}-${String(i + 1).padStart(2, '0')}`);

export function fmtDate(d: ISODate, style: 'long' | 'medium' | 'short' = 'medium'): string {
  const day = +d.slice(8, 10), mon = MONTHS[+d.slice(5, 7) - 1]!;
  if (style === 'long') return `${DAYS[weekday(d)]}, ${day} ${mon} ${d.slice(0, 4)}`;
  if (style === 'medium') return `${DAYS[weekday(d)]!.slice(0, 3)}, ${day} ${mon.slice(0, 3)}`;
  return `${day} ${mon.slice(0, 3)}`;
}
