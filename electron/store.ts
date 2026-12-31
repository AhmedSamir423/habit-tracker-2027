// All database access lives here. No Electron imports, so the same code runs in the automated tests.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Cardio, Category, Entry, EntryChange, EntryValue, Goal, GymExercise, Habit, HabitDef, HabitType, ISODate, RamadanPeriod, Settings, Snapshot,
} from '../src/core/types.ts';
import { YEAR_START, addDays, cairoToday, inYear, isDate, maxDate } from '../src/core/dates.ts';
import { DEFAULT_SETTINGS, DEFAULT_WIDGETS, SEED_CATEGORIES, SEED_HABITS } from '../src/core/defaults.ts';
import { defAt, isValidValue } from '../src/core/engine.ts';

export const APPLICATION_ID = 0x48543237; // "HT27": marks a file as ours, so a restore can refuse anything else

type Migration = (db: DatabaseSync) => void;
export const MIGRATIONS: Migration[] = [
  (db) => db.exec(`
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT UNIQUE, name TEXT NOT NULL, icon TEXT NOT NULL, color TEXT NOT NULL,
      weight REAL NOT NULL DEFAULT 5 CHECK (weight >= 0), included INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0,
      page TEXT NOT NULL DEFAULT 'custom', archived INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE habits (
      id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT UNIQUE, category_id INTEGER NOT NULL REFERENCES categories(id),
      type TEXT NOT NULL, icon TEXT NOT NULL, color TEXT, sort INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','archived')),
      optional INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, scored INTEGER NOT NULL DEFAULT 1,
      start TEXT NOT NULL, inactive TEXT NOT NULL DEFAULT '[]');
    CREATE TABLE habit_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT, habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
      from_date TEXT NOT NULL, def TEXT NOT NULL, UNIQUE (habit_id, from_date));
    CREATE TABLE entries (
      habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE, date TEXT NOT NULL CHECK (date GLOB '2027-[01][0-9]-[0-3][0-9]'),
      state TEXT NOT NULL CHECK (state IN ('answered','skipped')), value TEXT, updated_at TEXT NOT NULL,
      PRIMARY KEY (habit_id, date));
    CREATE INDEX entries_date ON entries(date);
    CREATE TABLE entry_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT, habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
      date TEXT NOT NULL, at TEXT NOT NULL, before TEXT, after TEXT);
    CREATE INDEX entry_history_date ON entry_history(date);
    CREATE TABLE day_notes (date TEXT PRIMARY KEY, note TEXT NOT NULL);
    CREATE TABLE exercises (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, name TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE sets (
      id INTEGER PRIMARY KEY AUTOINCREMENT, exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE, sort INTEGER NOT NULL,
      reps INTEGER NOT NULL CHECK (reps >= 0), weight REAL NOT NULL CHECK (weight >= 0), unit TEXT NOT NULL CHECK (unit IN ('kg','lb')));
    CREATE TABLE cardio (
      id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, activity TEXT NOT NULL, minutes REAL, distance REAL,
      distance_unit TEXT NOT NULL DEFAULT 'km', steps INTEGER, intensity TEXT, notes TEXT NOT NULL DEFAULT '');
    CREATE TABLE goals (id INTEGER PRIMARY KEY AUTOINCREMENT, sort INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL);
    CREATE TABLE goal_habits (
      goal_id INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE, habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
      PRIMARY KEY (goal_id, habit_id));
    CREATE TABLE ramadan (id INTEGER PRIMARY KEY AUTOINCREMENT, start TEXT NOT NULL, end TEXT);
  `),
];

export type BackupKind = 'auto' | 'manual' | 'before-update' | 'before-restore' | 'before-delete';
export interface BackupInfo { file: string; name: string; kind: string; at: string; size: number }
export class CorruptDatabase extends Error {}
export class NewerDatabase extends Error {}
export class UserError extends Error {}

const j = JSON.stringify;
const need = (ok: unknown, msg: string): void => { if (!ok) throw new UserError(msg); };

export interface HabitInput {
  categoryId: number; type: HabitType; icon: string; color: string | null; optional: boolean; hidden: boolean; scored: boolean; start: ISODate; def: HabitDef;
}

export class Store {
  db!: DatabaseSync;
  readonly dir: string; readonly file: string; readonly backupDir: string;
  dirty = false;                 // changed since the last backup
  private migrations: Migration[];
  private now: () => Date;

  constructor(dir: string, opts: { migrations?: Migration[]; now?: () => Date } = {}) {
    this.dir = dir;
    this.file = path.join(dir, 'data', 'tracker.db');
    this.backupDir = path.join(dir, 'backups');
    this.migrations = opts.migrations ?? MIGRATIONS;
    this.now = opts.now ?? (() => new Date());
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.mkdirSync(this.backupDir, { recursive: true });
    this.open();
  }

  today(): ISODate { return cairoToday(this.now()); }

  private open() {
    const existed = fs.existsSync(this.file) && fs.statSync(this.file).size > 0;
    try {
      this.db = new DatabaseSync(this.file, { enableForeignKeyConstraints: true, timeout: 4000 });
      if (existed && this.pragma('quick_check') !== 'ok') throw new Error('quick_check failed');
      this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
    } catch (e) {
      try { this.db?.close(); } catch { /* already closed */ }
      throw new CorruptDatabase(String((e as Error).message));
    }
    const version = Number(this.pragma('user_version'));
    if (version > this.migrations.length) { this.db.close(); throw new NewerDatabase('This database was made by a newer version of the app.'); }
    if (version < this.migrations.length) {
      if (version > 0) this.backup('before-update');
      this.tx(() => {
        for (let i = version; i < this.migrations.length; i++) this.migrations[i]!(this.db);
        if (version === 0) this.seed();
        this.db.exec(`PRAGMA application_id = ${APPLICATION_ID}; PRAGMA user_version = ${this.migrations.length};`);
      });
    }
  }
  close() { try { this.db.close(); } catch { /* already closed */ } }

  private pragma(name: string) { return Object.values(this.db.prepare(`PRAGMA ${name}`).get() ?? {})[0]; }
  private run(sql: string, ...args: (string | number | null)[]) { this.dirty = true; return this.db.prepare(sql).run(...args); }
  private all<T>(sql: string, ...args: (string | number | null)[]) { return this.db.prepare(sql).all(...args) as T[]; }
  private one<T>(sql: string, ...args: (string | number | null)[]) { return this.db.prepare(sql).get(...args) as T | undefined; }
  private depth = 0;
  tx<T>(fn: () => T): T {
    if (this.depth) return fn();
    this.db.exec('BEGIN IMMEDIATE'); this.depth++;
    try { const r = fn(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; } finally { this.depth--; }
  }

  private seed() {
    const ids = new Map<string, number>();
    SEED_CATEGORIES.forEach((c, i) => ids.set(c.key, Number(this.run(
      'INSERT INTO categories (key,name,icon,color,weight,included,sort,page) VALUES (?,?,?,?,?,?,?,?)', c.key, c.name, c.icon, c.color, c.weight, 1, i, c.page).lastInsertRowid)));
    SEED_HABITS.forEach((h, i) => {
      const id = Number(this.run('INSERT INTO habits (key,category_id,type,icon,sort,optional,scored,start) VALUES (?,?,?,?,?,?,?,?)',
        h.key, ids.get(h.cat)!, h.type, h.icon, i, h.optional ? 1 : 0, h.scored === false ? 0 : 1, YEAR_START).lastInsertRowid);
      this.run('INSERT INTO habit_versions (habit_id,from_date,def) VALUES (?,?,?)', id, YEAR_START, j(h.def));
    });
  }

  /* ----------------------------------------------------------- reading */

  settings(): Settings {
    const saved = Object.fromEntries(this.all<{ key: string; value: string }>('SELECT key, value FROM settings').map((r) => [r.key, JSON.parse(r.value)]));
    const s = { ...DEFAULT_SETTINGS, ...saved } as Settings;
    for (const k of ['prayerPoints', 'notify', 'backup'] as const) Object.assign(s, { [k]: { ...DEFAULT_SETTINGS[k], ...s[k] } });
    return s;
  }

  snapshot(): Snapshot {
    type R = Record<string, string | number | null>;
    const versions = new Map<number, Habit['versions']>();
    for (const v of this.all<R>('SELECT * FROM habit_versions ORDER BY habit_id, from_date')) {
      const list = versions.get(v.habit_id as number) ?? [];
      list.push({ id: v.id as number, habitId: v.habit_id as number, from: v.from_date as string, def: JSON.parse(v.def as string) });
      versions.set(v.habit_id as number, list);
    }
    const sets = new Map<number, GymExercise['sets']>();
    for (const s of this.all<R>('SELECT * FROM sets ORDER BY exercise_id, sort')) {
      const list = sets.get(s.exercise_id as number) ?? [];
      list.push({ reps: s.reps as number, weight: s.weight as number, unit: s.unit as 'kg' | 'lb' });
      sets.set(s.exercise_id as number, list);
    }
    const links = this.all<{ goal_id: number; habit_id: number }>('SELECT * FROM goal_habits');
    return {
      categories: this.all<R>('SELECT * FROM categories ORDER BY sort, id').map((c) => ({ ...c, included: !!c.included, archived: !!c.archived }) as unknown as Category),
      habits: this.all<R>('SELECT * FROM habits ORDER BY sort, id').map((h) => ({
        id: h.id, key: h.key, categoryId: h.category_id, type: h.type, icon: h.icon, color: h.color, sort: h.sort, status: h.status,
        optional: !!h.optional, hidden: !!h.hidden, scored: !!h.scored, start: h.start, inactive: JSON.parse(h.inactive as string), versions: versions.get(h.id as number)!,
      }) as Habit),
      entries: this.all<R>('SELECT * FROM entries').map((e) => ({ habitId: e.habit_id, date: e.date, state: e.state, value: e.value == null ? null : JSON.parse(e.value as string), updatedAt: e.updated_at }) as Entry),
      exercises: this.all<R>('SELECT * FROM exercises ORDER BY date, sort, id').map((x) => ({ ...x, sets: sets.get(x.id as number) ?? [] }) as unknown as GymExercise),
      cardio: this.all<R>('SELECT * FROM cardio ORDER BY date, id').map(({ distance_unit, ...c }) => ({ ...c, distanceUnit: distance_unit }) as unknown as Cardio),
      goals: this.all<{ id: number; sort: number; data: string }>('SELECT * FROM goals ORDER BY sort, id').map((g) => ({ ...JSON.parse(g.data), id: g.id, sort: g.sort, habitIds: links.filter((l) => l.goal_id === g.id).map((l) => l.habit_id) }) as Goal),
      ramadan: this.all<RamadanPeriod>('SELECT * FROM ramadan ORDER BY start').map((r) => ({ ...r })),
      settings: this.settings(),
      dayNotes: Object.fromEntries(this.all<{ date: string; note: string }>('SELECT * FROM day_notes').map((n) => [n.date, n.note])),
    };
  }

  /* ----------------------------------------------------------- entries */

  private checkDate(date: ISODate) {
    need(isDate(date) && inYear(date), 'That date is outside 2027.');
    need(date <= this.today(), 'You can only record today or earlier days.');
  }

  /** state null clears the answer. One row per habit and date: the primary key makes duplicates impossible. */
  setEntry(habitId: number, date: ISODate, state: 'answered' | 'skipped' | null, value: EntryValue | null = null): Entry | null {
    this.checkDate(date);
    const h = this.habit(habitId);
    if (state === 'answered') need(isValidValue(h.type, value, defAt(h, date)), 'That answer is not valid for this question.');
    return this.tx(() => {
      const old = this.one<{ state: string; value: string | null }>('SELECT state, value FROM entries WHERE habit_id = ? AND date = ?', habitId, date);
      const at = this.now().toISOString(), val = state === 'answered' ? j(value) : null;
      if (state == null) { if (!old) return null; this.run('DELETE FROM entries WHERE habit_id = ? AND date = ?', habitId, date); }
      else {
        if (old && old.state === state && old.value === val) return { habitId, date, state, value: state === 'answered' ? value : null, updatedAt: at };
        this.run(`INSERT INTO entries (habit_id,date,state,value,updated_at) VALUES (?,?,?,?,?)
          ON CONFLICT (habit_id,date) DO UPDATE SET state = excluded.state, value = excluded.value, updated_at = excluded.updated_at`, habitId, date, state, val, at);
      }
      const pack = (s: string, v: string | null) => j({ state: s, value: v == null ? null : JSON.parse(v) });
      // Typing or stepping through numbers quickly becomes one history line, keeping the original "before".
      const recent = this.one<{ id: number; at: string }>('SELECT id, at FROM entry_history WHERE habit_id = ? AND date = ? ORDER BY id DESC LIMIT 1', habitId, date);
      const after = state == null ? null : pack(state, val);
      if (recent && +new Date(at) - +new Date(recent.at) < 60000) this.run('UPDATE entry_history SET after = ?, at = ? WHERE id = ?', after, at, recent.id);
      else this.run('INSERT INTO entry_history (habit_id,date,at,before,after) VALUES (?,?,?,?,?)', habitId, date, at, old ? pack(old.state, old.value) : null, after);
      return state == null ? null : { habitId, date, state, value: state === 'answered' ? value : null, updatedAt: at };
    });
  }
  /** Marks only blank questions; existing answers are never touched. */
  skipBlank(date: ISODate, habitIds: number[]): number[] {
    this.checkDate(date);
    return this.tx(() => habitIds.filter((id) => {
      if (this.one('SELECT 1 AS x FROM entries WHERE habit_id = ? AND date = ?', id, date)) return false;
      this.setEntry(id, date, 'skipped'); return true;
    }));
  }
  history(date: ISODate): EntryChange[] {
    return this.all<Record<string, string | number | null>>('SELECT * FROM entry_history WHERE date = ? ORDER BY id DESC LIMIT 200', date)
      .map((r) => ({ id: r.id, habitId: r.habit_id, date: r.date, at: r.at, before: r.before ? JSON.parse(r.before as string) : null, after: r.after ? JSON.parse(r.after as string) : null }) as EntryChange);
  }
  setDayNote(date: ISODate, note: string) {
    this.checkDate(date);
    if (note.trim()) this.run('INSERT INTO day_notes VALUES (?,?) ON CONFLICT (date) DO UPDATE SET note = excluded.note', date, note.slice(0, 10000));
    else this.run('DELETE FROM day_notes WHERE date = ?', date);
  }

  /* ------------------------------------------------ habits, categories */

  private habit(id: number): Habit {
    const h = this.one<Record<string, string | number | null>>('SELECT * FROM habits WHERE id = ?', id);
    need(h, 'That habit no longer exists.');
    const versions = this.all<{ id: number; habit_id: number; from_date: string; def: string }>('SELECT * FROM habit_versions WHERE habit_id = ? ORDER BY from_date', id)
      .map((v) => ({ id: v.id, habitId: v.habit_id, from: v.from_date, def: JSON.parse(v.def) }));
    return { ...h!, categoryId: h!.category_id, optional: !!h!.optional, hidden: !!h!.hidden, scored: !!h!.scored, inactive: JSON.parse(h!.inactive as string), versions } as unknown as Habit;
  }
  private checkDef(type: HabitType, d: HabitDef) {
    need(d.name?.trim(), 'Give the habit a name.');
    const s = d.schedule;
    if (s.kind === 'weekdays') need(s.days.length, 'Pick at least one weekday.');
    if (s.kind === 'dates') need(s.dates.length && s.dates.every((x) => isDate(x) && inYear(x)), 'Pick at least one date in 2027.');
    if (s.kind === 'weekly' || s.kind === 'monthly') need(s.target > 0, 'The target must be more than zero.');
    if (type === 'choice' || type === 'multi') need((d.options?.filter((o) => o.label.trim()).length ?? 0) >= 2, 'Add at least two answers.');
    if (d.direction === 'range' && d.target != null) need((d.targetMax ?? 0) >= d.target, 'The upper target must not be below the lower one.');
  }
  createHabit(h: HabitInput): number {
    this.checkDef(h.type, h.def);
    need(isDate(h.start) && inYear(h.start), 'The start date must be in 2027.');
    return this.tx(() => {
      const sort = (this.one<{ m: number | null }>('SELECT MAX(sort) AS m FROM habits')!.m ?? 0) + 1;
      const id = Number(this.run('INSERT INTO habits (category_id,type,icon,color,sort,optional,hidden,scored,start) VALUES (?,?,?,?,?,?,?,?,?)',
        h.categoryId, h.type, h.icon, h.color, sort, +h.optional, +h.hidden, +h.scored, h.start).lastInsertRowid);
      this.run('INSERT INTO habit_versions (habit_id,from_date,def) VALUES (?,?,?)', id, h.start, j(h.def));
      return id;
    });
  }
  /** `from` null rewrites every date; a date keeps the past exactly as it was and applies the change from then on. */
  updateHabit(id: number, h: HabitInput, from: ISODate | null) {
    const old = this.habit(id);
    this.checkDef(old.type, h.def);
    need(isDate(h.start) && inYear(h.start), 'The start date must be in 2027.');
    this.tx(() => {
      this.run('UPDATE habits SET category_id=?, icon=?, color=?, optional=?, hidden=?, scored=?, start=? WHERE id=?', h.categoryId, h.icon, h.color, +h.optional, +h.hidden, +h.scored, h.start, id);
      if (j(old.versions.at(-1)!.def) === j(h.def) && (from != null || old.versions.length === 1)) return;
      if (from == null) this.run('DELETE FROM habit_versions WHERE habit_id = ?', id);
      else this.run('DELETE FROM habit_versions WHERE habit_id = ? AND from_date >= ?', id, from);
      this.run('INSERT INTO habit_versions (habit_id,from_date,def) VALUES (?,?,?)', id, from ?? h.start, j(h.def));
    });
  }
  patchHabit(id: number, p: Partial<Pick<Habit, 'optional' | 'hidden' | 'scored'>>) {
    for (const k of ['optional', 'hidden', 'scored'] as const) if (p[k] != null) this.run(`UPDATE habits SET ${k} = ? WHERE id = ?`, +p[k]!, id);
  }
  setHabitStatus(id: number, status: Habit['status']) {
    const h = this.habit(id);
    if (h.status === status) return;
    let r = h.inactive.map((x) => ({ ...x }));
    const today = maxDate(this.today(), YEAR_START);
    const open = r.find((x) => x.to == null);
    if (status === 'active') {
      if (open) { open.to = addDays(today, -1); r = r.filter((x) => x.to == null || x.to >= x.from); }
    } else if (!open) {
      const used = this.one('SELECT 1 AS x FROM entries WHERE habit_id = ? AND date = ?', id, today);
      r.push({ from: used ? addDays(today, 1) : today, to: null });
    }
    this.run('UPDATE habits SET status = ?, inactive = ? WHERE id = ?', status, j(r), id);
  }
  deleteHabit(id: number) {
    if (this.one('SELECT 1 AS x FROM entries WHERE habit_id = ? LIMIT 1', id)) this.backup('before-delete');
    this.run('DELETE FROM habits WHERE id = ?', id);
  }
  countEntries(habitId: number) { return this.one<{ n: number }>('SELECT COUNT(*) AS n FROM entries WHERE habit_id = ?', habitId)!.n; }
  reorder(table: 'habits' | 'categories' | 'goals', ids: number[]) {
    need(['habits', 'categories', 'goals'].includes(table), 'Unknown list.');
    this.tx(() => ids.forEach((id, i) => this.run(`UPDATE ${table} SET sort = ? WHERE id = ?`, i, id)));
  }
  saveCategory(c: Omit<Category, 'id' | 'key' | 'sort'> & { id?: number }): number {
    need(c.name.trim(), 'Give the category a name.');
    need(Number.isFinite(c.weight) && c.weight >= 0, 'The weight must be zero or more.');
    if (c.id) {
      this.run('UPDATE categories SET name=?, icon=?, color=?, weight=?, included=?, page=?, archived=? WHERE id=?', c.name.trim(), c.icon, c.color, c.weight, +c.included, c.page, +c.archived, c.id);
      return c.id;
    }
    const sort = (this.one<{ m: number | null }>('SELECT MAX(sort) AS m FROM categories')!.m ?? 0) + 1;
    return Number(this.run('INSERT INTO categories (name,icon,color,weight,included,sort,page) VALUES (?,?,?,?,?,?,?)', c.name.trim(), c.icon, c.color, c.weight, +c.included, sort, c.page).lastInsertRowid);
  }
  deleteCategory(id: number) {
    need(!this.one('SELECT 1 AS x FROM habits WHERE category_id = ?', id), 'Move or delete the habits in this category first.');
    need(!this.one('SELECT 1 AS x FROM categories WHERE id = ? AND key IS NOT NULL', id), 'Built-in categories can be archived but not deleted.');
    this.run('DELETE FROM categories WHERE id = ?', id);
  }
  resetWeights() { for (const c of SEED_CATEGORIES) this.run('UPDATE categories SET weight = ?, included = 1 WHERE key = ?', c.weight, c.key); }

  /* --------------------------------------------- gym, goals, ramadan */

  saveExercise(x: Omit<GymExercise, 'id' | 'sort'> & { id?: number }): number {
    this.checkDate(x.date);
    need(x.name.trim(), 'Give the exercise a name.');
    need(x.sets.length && x.sets.every((s) => Number.isFinite(s.reps) && s.reps >= 0 && Number.isFinite(s.weight) && s.weight >= 0), 'Each set needs repetitions and a weight (0 is fine for bodyweight).');
    return this.tx(() => {
      let id = x.id;
      if (id) { this.run('UPDATE exercises SET date=?, name=?, notes=? WHERE id=?', x.date, x.name.trim(), x.notes, id); this.run('DELETE FROM sets WHERE exercise_id = ?', id); }
      else {
        const sort = (this.one<{ m: number | null }>('SELECT MAX(sort) AS m FROM exercises WHERE date = ?', x.date)!.m ?? 0) + 1;
        id = Number(this.run('INSERT INTO exercises (date,name,notes,sort) VALUES (?,?,?,?)', x.date, x.name.trim(), x.notes, sort).lastInsertRowid);
      }
      x.sets.forEach((s, i) => this.run('INSERT INTO sets (exercise_id,sort,reps,weight,unit) VALUES (?,?,?,?,?)', id!, i, Math.round(s.reps), s.weight, s.unit));
      return id;
    });
  }
  deleteExercise(id: number) { this.run('DELETE FROM exercises WHERE id = ?', id); }
  saveCardio(c: Omit<Cardio, 'id'> & { id?: number }): number {
    this.checkDate(c.date);
    need(c.activity.trim(), 'Choose an activity.');
    const v = [c.date, c.activity.trim(), c.minutes, c.distance, c.distanceUnit, c.steps, c.intensity, c.notes] as const;
    if (c.id) { this.run('UPDATE cardio SET date=?, activity=?, minutes=?, distance=?, distance_unit=?, steps=?, intensity=?, notes=? WHERE id=?', ...v, c.id); return c.id; }
    return Number(this.run('INSERT INTO cardio (date,activity,minutes,distance,distance_unit,steps,intensity,notes) VALUES (?,?,?,?,?,?,?,?)', ...v).lastInsertRowid);
  }
  deleteCardio(id: number) { this.run('DELETE FROM cardio WHERE id = ?', id); }

  saveGoal(g: Omit<Goal, 'id' | 'sort'> & { id?: number }): number {
    need(g.title.trim(), 'Give the goal a title.');
    need(isDate(g.startDate) && isDate(g.deadline) && g.startDate <= g.deadline, 'The deadline must be after the start date.');
    if (g.type === 'habit') need(g.habitIds.length, 'Link at least one habit.');
    if (g.type === 'numeric' || g.type === 'habit') need(g.startValue !== g.targetValue, 'The target must differ from the starting value.');
    const { id: gid, habitIds, sort: _s, ...data } = g as Goal;
    return this.tx(() => {
      let id = gid as number | undefined;
      if (id) this.run('UPDATE goals SET data = ? WHERE id = ?', j(data), id);
      else {
        const sort = (this.one<{ m: number | null }>('SELECT MAX(sort) AS m FROM goals')!.m ?? 0) + 1;
        id = Number(this.run('INSERT INTO goals (sort,data) VALUES (?,?)', sort, j(data)).lastInsertRowid);
      }
      this.run('DELETE FROM goal_habits WHERE goal_id = ?', id);
      if (g.type === 'habit') for (const h of new Set(habitIds)) this.run('INSERT INTO goal_habits VALUES (?,?)', id, h);
      return id;
    });
  }
  deleteGoal(id: number) { this.backup('before-delete'); this.run('DELETE FROM goals WHERE id = ?', id); }

  startRamadan(start: ISODate) {
    need(isDate(start) && inYear(start), 'Choose a date in 2027.');
    const all = this.all<RamadanPeriod>('SELECT * FROM ramadan');
    need(!all.some((r) => r.end == null), 'Ramadan mode is already on.');
    need(!all.some((r) => r.end != null && r.end >= start), 'That date is inside or before an earlier Ramadan period.');
    this.run('INSERT INTO ramadan (start) VALUES (?)', start);
  }
  /** Closes the period. Every Tarawih and Tahajjud record stays exactly where it is. */
  endRamadan(end: ISODate) {
    const r = this.one<RamadanPeriod>('SELECT * FROM ramadan WHERE end IS NULL');
    need(r, 'Ramadan mode is not on.');
    need(isDate(end) && end >= r!.start, 'The last day cannot be before the first day.');
    this.run('UPDATE ramadan SET end = ? WHERE id = ?', end, r!.id);
  }
  updateRamadan(id: number, start: ISODate, end: ISODate | null) {
    need(isDate(start) && inYear(start) && (end == null || (isDate(end) && end >= start)), 'Check the two dates.');
    need(!this.all<RamadanPeriod>('SELECT * FROM ramadan WHERE id <> ?', id).some((r) => r.start <= (end ?? '9999') && (r.end ?? '9999') >= start), 'That overlaps another Ramadan period.');
    this.run('UPDATE ramadan SET start = ?, end = ? WHERE id = ?', start, end, id);
  }
  deleteRamadan(id: number) { this.run('DELETE FROM ramadan WHERE id = ?', id); }

  /* ---------------------------------------------------------- settings */

  saveSettings(p: Partial<Settings>) {
    this.tx(() => {
      for (const [k, v] of Object.entries(p)) if (k in DEFAULT_SETTINGS) this.run('INSERT INTO settings VALUES (?,?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', k, j(v));
    });
  }
  /** Look and layout only. Records, habits, goals and backup choices are not touched. */
  resetLayout() { const d = DEFAULT_SETTINGS; this.saveSettings({ widgets: DEFAULT_WIDGETS, theme: d.theme, accent: d.accent, chartPalette: d.chartPalette, chartGrid: d.chartGrid, chartSmooth: d.chartSmooth, chartHeight: d.chartHeight, heatColor: d.heatColor, collapsedOptional: d.collapsedOptional }); }
  resetSettings() { this.resetLayout(); const d = DEFAULT_SETTINGS; this.saveSettings({ weekStart: d.weekStart, prayerPoints: d.prayerPoints, weightUnit: d.weightUnit, notify: d.notify, startWithWindows: d.startWithWindows, keepInTray: d.keepInTray }); this.resetWeights(); }

  /* ----------------------------------------------- backup and restore */

  checkIntegrity(): { ok: boolean; detail: string } {
    const rows = this.all<Record<string, string>>('PRAGMA integrity_check').map((r) => Object.values(r)[0]!);
    const fk = this.all('PRAGMA foreign_key_check').length;
    const ok = rows.length === 1 && rows[0] === 'ok' && fk === 0;
    return { ok, detail: ok ? 'No problems found.' : [...rows, fk ? `${fk} broken links` : ''].filter(Boolean).join('; ') };
  }

  backup(kind: BackupKind): BackupInfo {
    const stamp = this.now().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
    let file = path.join(this.backupDir, `${kind}_${stamp}.db`);
    for (let i = 2; fs.existsSync(file); i++) file = path.join(this.backupDir, `${kind}_${stamp}_${i}.db`);
    const part = file + '.part';
    fs.rmSync(part, { force: true });
    this.db.prepare('VACUUM INTO ?').run(part);   // a complete, consistent single-file copy
    inspect(part, this.migrations.length);        // never keep a backup that cannot be read back
    fs.renameSync(part, file);
    if (kind === 'auto' || kind === 'manual') {
      this.dirty = false;
      const s = this.settings().backup;
      const extra = s.extraFolder;
      if (extra) try { fs.mkdirSync(extra, { recursive: true }); fs.copyFileSync(file, path.join(extra, path.basename(file))); } catch { /* e.g. USB stick not plugged in; the main copy exists */ }
      if (kind === 'auto') this.prune(s.keep);
    }
    return this.info(file);
  }
  private prune(keep: number) {
    // Manual backups are never removed automatically.
    const autos = this.backups().filter((b) => b.kind === 'auto');
    for (const b of autos.slice(Math.max(3, keep))) fs.rmSync(b.file, { force: true });
  }
  private info(file: string): BackupInfo {
    const st = fs.statSync(file), name = path.basename(file);
    // The time comes from the name, because copying a file changes its timestamp.
    const m = /_(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)/.exec(name);
    return { file, name, kind: name.split('_')[0]!, at: m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}.000Z` : st.mtime.toISOString(), size: st.size };
  }
  backups(): BackupInfo[] {
    return fs.readdirSync(this.backupDir).filter((f) => f.endsWith('.db')).map((f) => this.info(path.join(this.backupDir, f))).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : b.name.localeCompare(a.name)));
  }
  autoBackupIfDue(force = false): BackupInfo | null {
    const s = this.settings().backup;
    if (!s.auto) return null;
    const last = this.backups().find((b) => b.kind === 'auto');
    const age = last ? (+this.now() - +new Date(last.at)) / 3600000 : Infinity;
    return (force && this.dirty) || age >= s.everyHours ? this.backup('auto') : null;
  }
  deleteBackup(file: string) {
    need(path.dirname(path.resolve(file)) === path.resolve(this.backupDir) && file.endsWith('.db'), 'Not a backup file.');
    fs.rmSync(file, { force: true });
  }

  /** Checks the file first, keeps a copy of the present data, then swaps. If the swap fails, the present data goes back. */
  restore(source: string) {
    inspect(source, this.migrations.length);
    const temp = this.file + '.incoming';
    fs.copyFileSync(source, temp);
    const safety = this.backup('before-restore');
    this.close();
    try {
      for (const x of ['-wal', '-shm']) fs.rmSync(this.file + x, { force: true });
      fs.renameSync(temp, this.file);
      this.open();
    } catch (e) {
      this.close();
      for (const x of ['-wal', '-shm']) fs.rmSync(this.file + x, { force: true });
      fs.copyFileSync(safety.file, this.file);
      this.open();
      throw e;
    }
    this.dirty = true;
  }
}

/** Throws a readable error unless the file is an intact backup this version can open. */
export function inspect(file: string, maxVersion = MIGRATIONS.length) {
  need(fs.existsSync(file), 'That file could not be found.');
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    const get = (p: string) => Object.values(db!.prepare(`PRAGMA ${p}`).get() ?? {})[0];
    const id = Number(get('application_id')), ver = Number(get('user_version')), ok = get('integrity_check');
    need(id === APPLICATION_ID, 'This is not a Habit Tracker 2027 backup.');
    need(ver <= maxVersion, 'This backup was made by a newer version of the app. Update the app first.');
    need(ok === 'ok', 'This backup is damaged and cannot be restored.');
  } catch (e) {
    if (e instanceof UserError) throw e;
    throw new UserError('This file is not a readable Habit Tracker 2027 backup.');
  } finally { try { db?.close(); } catch { /* not opened */ } }
}

/** Startup rescue: set the damaged file aside (never delete it) and put the newest good backup in its place. */
export function rescue(dir: string): { restored: string | null; aside: string } {
  const file = path.join(dir, 'data', 'tracker.db'), bdir = path.join(dir, 'backups');
  const aside = path.join(dir, 'data', `damaged_${Date.now()}.db`);
  if (fs.existsSync(file)) fs.renameSync(file, aside);
  for (const x of ['-wal', '-shm']) if (fs.existsSync(file + x)) fs.renameSync(file + x, aside + x);
  const list = fs.existsSync(bdir) ? fs.readdirSync(bdir).filter((f) => f.endsWith('.db')).map((f) => path.join(bdir, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs) : [];
  for (const b of list) try { inspect(b); fs.copyFileSync(b, file); return { restored: b, aside }; } catch { /* try the next one */ }
  return { restored: null, aside };
}
