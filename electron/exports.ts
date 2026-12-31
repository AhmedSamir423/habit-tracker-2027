import writeXlsxFile from 'write-excel-file/node';
import type { Snapshot } from '../src/core/types.ts';
import { buildIndex, currentDef, defAt, scoreRange, scoreValue, totalReps, volume, qbankParts } from '../src/core/engine.ts';
import { goalProgress } from '../src/core/goals.ts';
import type { EntryValue, Habit, HabitDef, PrayerValue, QbankValue } from '../src/core/types.ts';

type Cell = string | number | null;
export interface Table { name: string; head: string[]; rows: Cell[][] }

export function describe(h: Habit, def: HabitDef, v: EntryValue | null): string {
  if (v == null) return '';
  const label = (id: string) => def.options?.find((o) => o.id === id)?.label ?? id;
  switch (h.type) {
    case 'yesno': return v ? 'Yes' : 'No';
    case 'choice': return label(v as string);
    case 'multi': return (v as string[]).map(label).join('; ');
    case 'prayer': {
      const p = v as PrayerValue;
      if (!p.performed) return 'Not performed';
      return ['Performed', p.onTime == null ? '' : p.onTime ? 'on time' : 'delayed', p.masjid == null ? '' : p.masjid ? 'in masjid' : 'not in masjid'].filter(Boolean).join(', ');
    }
    case 'qbank': {
      const q = qbankParts(v as QbankValue);
      return `${q.total} questions${q.correct == null ? '' : `, ${q.correct} correct, ${q.incorrect} incorrect`}`;
    }
    default: return String(v);
  }
}

export function tables(snap: Snapshot, today: string): Table[] {
  const ix = buildIndex(snap, today), r1 = (n: number | null | undefined) => (n == null ? null : Math.round(n * 10) / 10);
  const unit = snap.settings.weightUnit;
  return [
    { name: 'Answers', head: ['Date', 'Category', 'Habit', 'Status', 'Answer', 'Number', 'Unit', 'Score %'],
      rows: [...snap.entries].sort((a, b) => a.date.localeCompare(b.date) || a.habitId - b.habitId).flatMap((e) => {
        const h = ix.habits.get(e.habitId); if (!h) return [];
        const d = defAt(h, e.date), s = h.scored ? scoreValue(h.type, d, e.value, snap.settings) : null;
        const n = typeof e.value === 'number' ? e.value : h.type === 'qbank' && e.value ? (e.value as QbankValue).total : null;
        return [[e.date, ix.cats.get(h.categoryId)?.name ?? '', d.name, e.state === 'skipped' ? 'Skipped' : 'Answered', describe(h, d, e.value), n, d.unit ?? '', s == null ? null : r1(s * 100)]];
      }) },
    { name: 'Daily scores', head: ['Date', 'Score %', 'Completion %', 'Coverage %', ...snap.categories.map((c) => `${c.name} %`)],
      rows: [...ix.days.keys()].map((d) => { const s = scoreRange(ix, d, d); return [d, r1(s.score), r1(s.completion), r1(s.coverage), ...snap.categories.map((c) => r1(s.categories.find((x) => x.category.id === c.id)?.score))]; }) },
    { name: 'Workouts', head: ['Date', 'Exercise', 'Set', 'Repetitions', 'Weight', 'Unit', 'Notes'],
      rows: snap.exercises.flatMap((x) => x.sets.map((s, i) => [x.date, x.name, i + 1, s.reps, s.weight, s.unit, x.notes])) },
    { name: 'Workout totals', head: ['Date', 'Exercise', 'Sets', 'Total repetitions', `Volume (${unit})`],
      rows: snap.exercises.map((x) => [x.date, x.name, x.sets.length, totalReps(x.sets), r1(volume(x.sets, unit))]) },
    { name: 'Cardio', head: ['Date', 'Activity', 'Minutes', 'Distance', 'Distance unit', 'Steps', 'Intensity', 'Notes'],
      rows: snap.cardio.map((c) => [c.date, c.activity, c.minutes, c.distance, c.distanceUnit, c.steps, c.intensity ?? '', c.notes]) },
    { name: 'Goals', head: ['Goal', 'Category', 'Type', 'Start', 'Current', 'Target', 'Unit', 'Progress %', 'Status', 'Start date', 'Deadline', 'Priority', 'Description', 'Notes'],
      rows: snap.goals.map((g) => { const p = goalProgress(ix, g); return [g.title, g.category, g.type, g.startValue, r1(p.current), g.targetValue, g.unit, r1(p.progress), p.state, g.startDate, g.deadline, g.priority, g.description, g.notes]; }) },
    { name: 'Day notes', head: ['Date', 'Note'], rows: Object.entries(snap.dayNotes).sort() },
    { name: 'Habits', head: ['Habit', 'Category', 'Type', 'Status', 'Schedule', 'Target', 'Unit', 'Scored', 'Optional'],
      rows: snap.habits.map((h) => { const d = currentDef(h), s = d.schedule; return [d.name, ix.cats.get(h.categoryId)?.name ?? '', h.type, h.status, s.kind, 'target' in s ? s.target : d.target ?? null, d.unit ?? '', h.scored ? 'Yes' : 'No', h.optional ? 'Yes' : 'No']; }) },
  ];
}

export function toCsv(t: Table): string {
  const q = (c: Cell) => {
    if (c == null) return '';
    let s = String(c);
    if (typeof c === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;  // stop spreadsheets running text as a formula
    return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return '\ufeff' + [t.head, ...t.rows].map((r) => r.map(q).join(',')).join('\r\n') + '\r\n'; // BOM so Excel reads Arabic correctly
}

export async function toXlsx(list: Table[]): Promise<Buffer> {
  const sheets = list.map((t) => ({
    sheet: t.name,
    data: [t.head.map((h) => ({ value: h, fontWeight: 'bold' as const })), ...t.rows.map((r) => r.map((c) => (c == null || c === '' ? null : typeof c === 'number' ? { value: c, type: Number } : { value: c, type: String })))],
    columns: t.head.map((h, i) => ({ width: Math.min(50, Math.max(h.length + 2, ...t.rows.slice(0, 200).map((r) => String(r[i] ?? '').length + 1))) })),
    stickyRowsCount: 1,
  }));
  const out = await (writeXlsxFile as unknown as (s: unknown) => { toBuffer(): Promise<Buffer> })(sheets);
  return out.toBuffer();
}

export const toJson = (snap: Snapshot, version: string) => JSON.stringify({ app: 'Habit Tracker 2027', version, exportedAt: new Date().toISOString(), ...snap }, null, 2);
