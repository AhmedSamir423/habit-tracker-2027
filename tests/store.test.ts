import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { make, tmp } from './helpers.ts';
import { CorruptDatabase, MIGRATIONS, NewerDatabase, Store, rescue } from '../electron/store.ts';
import { tables, toCsv, toJson, toXlsx } from '../electron/exports.ts';

test('fresh database has categories and habits but no records', () => {
  const x = make().s.snapshot();
  assert.equal(x.categories.length, 7); assert.equal(x.categories.reduce((a, c) => a + c.weight, 0), 100);
  assert.equal(x.entries.length + x.goals.length + x.exercises.length + x.cardio.length + x.ramadan.length, 0); assert.equal(x.settings.setupDone, false);
});
test('records survive a restart and stay unique', () => {
  const { s, dir, id } = make(); const f = id('fajr');
  s.setEntry(f, '2027-01-05', 'answered', { performed: false }); s.setEntry(f, '2027-01-05', 'answered', { performed: true }); s.close();
  const e = new Store(dir).snapshot().entries; assert.equal(e.length, 1); assert.deepEqual(e[0]!.value, { performed: true }); assert.equal(e[0]!.date, '2027-01-05');
});
test('rejects bad dates, future dates, wrong values', () => {
  const { s, id } = make('2027-03-15'); const f = id('usmle');
  for (const d of ['2026-12-31', '2028-01-01', '2027-02-30', '2027-03-16', "x'"]) assert.throws(() => s.setEntry(f, d, 'answered', true));
  assert.throws(() => s.setEntry(f, '2027-03-01', 'answered', 'yes')); assert.throws(() => s.setEntry(9999, '2027-03-01', 'answered', true));
});
test('change history keeps the earlier answer', () => {
  const { s, id, clock } = make(); const f = id('usmle');
  s.setEntry(f, '2027-03-01', 'answered', true); clock.now = new Date(+clock.now + 120000); s.setEntry(f, '2027-03-01', 'answered', false);
  const h = s.history('2027-03-01'); assert.equal(h.length, 2); assert.equal(h[0]!.before!.value, true); assert.equal(h[0]!.after!.value, false);
});
test('backup and restore round trip, with a safety copy', () => {
  const { s, id, clock } = make(); const f = id('usmle');
  s.setEntry(f, '2027-03-01', 'answered', true); const b = s.backup('manual'); const before = JSON.stringify(s.snapshot());
  clock.now = new Date(+clock.now + 5000);
  s.setEntry(f, '2027-03-02', 'answered', true); s.setEntry(f, '2027-03-01', null); s.restore(b.file);
  assert.equal(JSON.stringify(s.snapshot()), before);
  const safe = s.backups().find((x) => x.kind === 'before-restore')!; s.restore(safe.file); assert.equal(s.snapshot().entries[0]!.date, '2027-03-02');
  assert.ok(s.checkIntegrity().ok); s.setEntry(f, '2027-03-05', 'answered', true);
});
test('restore refuses other files and leaves data alone', () => {
  const { s, dir, id } = make(); s.setEntry(id('usmle'), '2027-03-01', 'answered', true);
  const txt = path.join(dir, 'a.db'); fs.writeFileSync(txt, 'hello'.repeat(500)); assert.throws(() => s.restore(txt), /not a readable/);
  const other = path.join(dir, 'b.db'); const d = new DatabaseSync(other); d.exec('create table t(x)'); d.close(); assert.throws(() => s.restore(other), /not a Habit Tracker/);
  assert.equal(s.snapshot().entries.length, 1);
});
test('automatic backups: when due, pruned; manual ones kept; extra folder copy', () => {
  const { s, dir, id, clock } = make(); const extra = path.join(dir, 'usb');
  s.saveSettings({ backup: { auto: true, everyHours: 24, keep: 3, extraFolder: extra } });
  s.backup('manual'); assert.ok(s.autoBackupIfDue()); assert.equal(s.autoBackupIfDue(), null);
  s.setEntry(id('usmle'), '2027-03-01', 'answered', true);
  for (let i = 0; i < 5; i++) { clock.now = new Date(+clock.now + 1000); s.setEntry(id('usmle'), '2027-03-01', 'answered', i % 2 === 0); assert.ok(s.autoBackupIfDue(true)); }
  assert.equal(s.autoBackupIfDue(true), null, 'nothing changed'); 
  assert.equal(s.backups().filter((b) => b.kind === 'auto').length, 3); assert.equal(s.backups().filter((b) => b.kind === 'manual').length, 1); assert.ok(fs.readdirSync(extra).length >= 5);
});
test('update: migration backs up first, keeps everything; failure rolls back', () => {
  const { s, dir, id } = make(); s.setEntry(id('usmle'), '2027-03-01', 'answered', true); const old = JSON.stringify(s.snapshot().entries); s.close();
  assert.throws(() => new Store(dir, { migrations: [...MIGRATIONS, (d) => { d.exec('DROP TABLE entries'); throw new Error('boom'); }] }));
  let n = new Store(dir); assert.equal(JSON.stringify(n.snapshot().entries), old); n.close();
  n = new Store(dir, { migrations: [...MIGRATIONS, (d) => d.exec('ALTER TABLE entries ADD COLUMN extra TEXT')] });
  assert.equal(JSON.stringify(n.snapshot().entries), old); assert.ok(n.backups().some((b) => b.kind === 'before-update')); n.close();
  assert.throws(() => new Store(dir), NewerDatabase);
});
test('damaged database is detected, set aside and rescued', () => {
  const { s, dir, id } = make(); s.setEntry(id('usmle'), '2027-03-01', 'answered', true); s.backup('auto'); s.close();
  const f = path.join(dir, 'data', 'tracker.db'); const buf = fs.readFileSync(f); buf.fill(0x41, 0, 9000); fs.writeFileSync(f, buf);
  assert.throws(() => new Store(dir), CorruptDatabase);
  const r = rescue(dir); assert.ok(r.restored && fs.existsSync(r.aside)); assert.equal(new Store(dir).snapshot().entries.length, 1);
});
test('delete habit removes its records after a backup; reset keeps records', () => {
  const { s, id } = make(); s.setEntry(id('usmle'), '2027-03-01', 'answered', true); s.setEntry(id('read'), '2027-03-01', 'answered', true);
  s.saveSettings({ theme: 'light' }); s.resetSettings(); assert.equal(s.snapshot().settings.theme, 'dark'); assert.equal(s.snapshot().entries.length, 2);
  s.deleteHabit(id('usmle')); assert.equal(s.snapshot().entries.length, 1); assert.ok(s.backups().some((b) => b.kind === 'before-delete'));
});
test('exports', async () => {
  const { s, id } = make(); const n = s.createHabit({ ...s.snapshot().habits.find((h) => h.key === 'diet-notes')!, def: { name: 'ملاحظات', schedule: { kind: 'daily' } } });
  s.setEntry(n, '2027-03-01', 'answered', '=1+1, "quoted"\nline'); s.setEntry(id('qbank'), '2027-03-01', 'answered', { total: 40, correct: 30 });
  s.saveExercise({ date: '2027-03-01', name: 'Squat', notes: '', sets: [{ reps: 5, weight: 100, unit: 'kg' }] });
  const t = tables(s.snapshot(), '2027-03-15'); const csv = toCsv(t[0]!);
  assert.ok(csv.includes('ملاحظات') && csv.includes(`"'=1+1, ""quoted""\nline"`));
  assert.deepEqual(JSON.parse(toJson(s.snapshot(), '1')).entries.length, 2);
  const f = path.join(tmp(), 't.xlsx'); fs.writeFileSync(f, await toXlsx(t)); assert.ok(fs.statSync(f).size > 3000); console.log('XLSX', f);
});
