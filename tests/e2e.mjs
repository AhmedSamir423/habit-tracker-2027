// Drives the real app window, as a person would. Usage: node tests/e2e.mjs <A|B|C|D>  (each part uses its own empty folder)
import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { launch } from './drive.mjs';
const part = process.argv[2], dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'e2e-')), NOW = '2027-03-10T10:00:00Z';
const ok = (m) => console.log(`${part} ok  ${m}`), snap = (p) => p.evaluate(async () => (await window.bridge.call('snapshot')).value);
const q = (p, k) => p.locator(`[data-habit="${k}"]`), btn = (l, n) => l.getByRole('button', { name: n, exact: true }), wait = (p, ms = 250) => p.waitForTimeout(ms);
const skip = async (p) => { await btn(p, 'Skip setup').click(); await p.waitForSelector('nav'); };
const parts = {
  async A() { // first launch, check-in, restart, backfill, protection
    let a = await launch(dir, NOW), p = a.page;
    assert.match(await p.locator('h1').innerText(), /Welcome/); assert.equal((await snap(p)).entries.length, 0); ok('first launch shows setup, database is created and empty of records');
    for (let i = 0; i < 2; i++) await btn(p, 'Continue').click();
    await p.getByRole('switch', { name: 'Count University' }).click(); await btn(p, 'Continue').click();
    await btn(p, 'Read today?').click(); await btn(p, 'Continue').click();
    await p.getByLabel('Target for QBank questions').fill('50'); await p.getByLabel('Target for QBank questions').blur(); await wait(p); await btn(p, 'Continue').click();
    await btn(p, 'Screen time').click(); await btn(p, 'Finish and start today').click(); await p.waitForSelector('[data-testid=progress]');
    let s = await snap(p); assert.equal(s.habits.find((h) => h.key === 'read').status, 'archived'); assert.equal(s.habits.find((h) => h.key === 'qbank').versions.at(-1).def.target, 50); assert.equal(s.categories.find((c) => c.key === 'university').included, false); assert.equal(await q(p, 'read').count(), 0); ok('setup choices are applied');
    const t0 = Date.now(); let taps = 0; const tap = async (l) => { await l.click(); taps++; };
    await tap(btn(p, 'All prayed on time')); await tap(btn(q(p, 'gym'), 'Trained')); await tap(btn(q(p, 'diet'), 'Mostly')); await tap(btn(q(p, 'usmle'), 'Yes'));
    await q(p, 'qbank').getByLabel('questions done', { exact: true }).fill('40'); await q(p, 'qbank').getByLabel('Correct answers').click(); await wait(p); await q(p, 'qbank').getByLabel('Correct answers').fill('26'); await q(p, 'qbank').getByLabel('Correct answers').blur();
    await tap(btn(q(p, 'anki'), 'Yes')); await tap(btn(q(p, 'uni'), 'No')); await wait(p);
    assert.match(await p.getByTestId('progress').innerText(), /11 of 11, day complete/); assert.match(await q(p, 'qbank').innerText(), /14\s+incorrect\s*65%/); ok(`a complete basic check-in takes ${taps} taps and 2 numbers`);
    await btn(q(p, 'fajr'), 'Masjid').click(); await wait(p); assert.deepEqual((await snap(p)).entries.find((e) => e.habitId === s.habits.find((h) => h.key === 'fajr').id).value, { performed: true, onTime: true, masjid: true });
    await a.app.close(); a = await launch(dir, NOW); p = a.page; assert.match(await p.locator('main').innerText(), /Everything for today is filled in/); ok('records survive closing and reopening the app');
    assert.ok(fs.readdirSync(path.join(dir, 'backups')).some((f) => f.startsWith('auto_'))); ok('automatic backup was made');
    await a.go('/calendar'); await p.locator('main').getByRole('button', { name: 'Complete This Day' }).first().click(); await wait(p);
    assert.match(await p.locator('h1').innerText(), /9 March 2027/); await btn(q(p, 'usmle'), 'Yes').click(); await wait(p);
    s = await snap(p); assert.ok(s.entries.some((e) => e.date === '2027-03-09')); await a.go('/analytics'); await btn(p.locator('main'), 'Habits').click(); await p.getByLabel('Habit', { exact: true }).selectOption({ label: 'Studied USMLE today?' }); await wait(p);
    assert.match(await p.locator('main').innerText(), /Current streak\s*2/); ok('backfilling keeps the original date and updates the streak');
    await a.go('/checkin/2027-03-09'); await btn(p, 'Skip the rest').click(); await wait(p, 500); await a.go('/dashboard'); await a.go('/checkin/2027-03-09');
    assert.ok(await btn(p, 'Edit this day').isVisible()); assert.ok(await btn(q(p, 'usmle'), 'No').isDisabled()); await btn(p, 'Edit this day').click(); await btn(q(p, 'usmle'), 'No').click(); await wait(p);
    await btn(p, 'Undo').click(); await wait(p); const uid = s.habits.find((h) => h.key === 'usmle').id; assert.equal((await snap(p)).entries.find((e) => e.habitId === uid && e.date === '2027-03-09').value, true); ok('finished days are locked; an accidental change can be undone');
    return a;
  },
  async B() { // custom habit everywhere, goals, ramadan, dashboard
    const a = await launch(dir, NOW), p = a.page, m = p.locator('main'); await skip(p);
    await a.go('/habits'); await btn(p, 'New category').click(); await p.getByLabel('Name', { exact: true }).fill('Arabic'); await btn(p, 'Save category').click(); await wait(p, 400);
    await btn(p, 'New habit').click(); await p.getByLabel('Name', { exact: true }).fill('Vocabulary'); await p.locator('dialog').getByLabel(/^Category/).selectOption({ label: 'Arabic' }); await p.getByRole('button', { name: /^Custom target/ }).click(); await p.getByLabel('Unit').fill('words'); await p.getByLabel('Daily target').fill('10'); await p.getByLabel('Track from').fill('2027-03-01'); await btn(p, 'Add habit').click(); await wait(p, 400);
    let s = await snap(p); const h = s.habits.find((x) => x.versions[0].def.name === 'Vocabulary'); assert.ok(h); assert.equal(h.versions[0].def.target, 10);
    for (const [d, n] of [['2027-03-08', '10'], ['2027-03-09', '5'], ['2027-03-10', '20']]) { await a.go('/checkin/' + d); await q(p, h.id).getByLabel('Vocabulary', { exact: true }).fill(n); await q(p, h.id).getByLabel('Vocabulary', { exact: true }).blur(); await wait(p); }
    await a.go('/dashboard'); assert.match(await m.innerText(), /Arabic\s*83%/); await a.go('/calendar'); await btn(m, 'Arabic').click(); assert.match(await p.locator('.day[aria-label^="Tuesday, 9 March"]').getAttribute('aria-label'), /Completed, 50%/);
    await a.go('/analytics'); assert.match(await m.innerText(), /Arabic\s*83%/); await a.go('/monthly/2027-03'); await p.locator('[aria-label="Slide 3"]').click(); assert.match(await p.locator('[data-slide]').innerText(), /strongest area was\s*Arabic/); await a.go('/category/' + h.categoryId); assert.match(await m.innerText(), /Vocabulary/); ok('a custom habit appears in the check-in, dashboard, calendar, analytics and Wrapped');
    await a.go('/habits'); await btn(p, 'Edit Vocabulary').click(); await p.getByLabel('Name', { exact: true }).fill('New words'); await p.getByLabel('Daily target').fill('40'); await btn(p, 'Save changes').click(); await wait(p, 400);
    await a.go('/calendar/2027-03-09'); assert.match(await p.locator('dialog').innerText(), /Vocabulary/); await p.keyboard.press('Escape'); await a.go('/calendar/2027-03-10'); assert.match(await p.locator('dialog').innerText(), /New words\s*20 words/); assert.match(await p.locator('dialog').innerText(), /Score\s*50%/); await p.keyboard.press('Escape'); ok('renaming and retargeting leaves earlier days as they were');
    await a.go('/goals'); await btn(p, 'New goal').click(); await p.getByLabel('Title').fill('Learn 100 words'); await p.getByRole('button', { name: /^Linked to habits/ }).click(); await btn(p.locator('dialog'), 'New words').click(); await btn(p, 'Save goal').click(); await wait(p, 400); assert.match(await m.innerText(), /35%\s*35 of 100 words\s*65 words to go/); ok('a linked goal adds up habit records');
    await btn(p, 'New goal').click(); await p.getByLabel('Title').fill('Lose weight'); await p.getByLabel('Starting value').fill('90'); await p.getByLabel('Target value').fill('80'); await p.getByLabel('Current value').fill('87'); await btn(p, 'Save goal').click(); await wait(p, 400); assert.match(await m.innerText(), /30%\s*87 of 80/); ok('a decreasing goal is calculated correctly');
    await a.go('/checkin'); assert.equal(await q(p, 'tarawih').count(), 0); await a.go('/deen'); await btn(p, 'Turn on').click(); await p.getByLabel(/First day/).fill('2027-03-08'); await btn(p.locator('dialog'), 'Turn on').click(); await wait(p, 400); await a.go('/checkin/2027-03-09'); await btn(q(p, 'tarawih'), 'Yes').click(); await wait(p); assert.equal(await q(p, 'tahajjud').count(), 1);
    await a.go('/deen'); await btn(p, 'Turn off').click(); await p.getByLabel(/Last day/).fill('2027-03-09'); await btn(p.locator('dialog'), 'Turn off').click(); await wait(p, 400); await a.go('/checkin'); assert.equal(await q(p, 'tarawih').count(), 0); await a.go('/checkin/2027-03-09'); assert.equal(await btn(q(p, 'tarawih'), 'Yes').getAttribute('aria-pressed'), 'true'); ok('Ramadan mode adds its questions by hand-picked dates and keeps records when turned off');
    await a.go('/dashboard'); await btn(p, 'Arrange').click(); await btn(p, 'Remove Today').click(); await p.getByLabel('Width of Score trend').selectOption('4'); await btn(p, 'Done').click(); await wait(p); s = await snap(p); assert.ok(!s.settings.widgets.some((w) => w.id === 'today')); assert.equal(s.settings.widgets.find((w) => w.id === 'trend').w, 4); ok('dashboard widgets can be removed and resized');
    await a.go('/habits'); await btn(p, 'Archive New words').click(); await wait(p, 400); await a.go('/checkin/2027-03-10'); assert.equal(await q(p, h.id).count(), 1, 'recorded answer stays visible'); assert.equal((await snap(p)).entries.filter((e) => e.habitId === h.id).length, 3); ok('archiving keeps every record');
    return a;
  },
  async C() { // gym, exports, wrapped files, backups, reset
    const out = path.join(dir, 'exports'); fs.mkdirSync(out); const a = await launch(dir, NOW, { HT_EXPORT_DIR: out }), p = a.page, m = p.locator('main'); await skip(p);
    await a.go('/gym'); await btn(p, 'Add exercise').click(); await p.getByLabel('Exercise', { exact: true }).fill('Bench press'); await p.getByLabel('Set 1 weight').fill('60'); await p.getByLabel('Set 1 repetitions').fill('10'); await p.getByLabel('Set 1 repetitions').blur(); await btn(p, 'Add set').click(); await p.getByLabel('Set 2 weight').fill('70'); await p.getByLabel('Set 2 repetitions').fill('8'); await btn(p, 'Save exercise').click(); await wait(p, 500);
    assert.equal(await p.getByTestId('volume').innerText(), '1,160 kg'); assert.match(await m.innerText(), /70 kg × 8/); let s = await snap(p); assert.equal(s.entries.find((e) => e.habitId === s.habits.find((h) => h.key === 'gym').id).value, 'yes'); ok('workout volume 60×10 + 70×8 = 1,160 kg, record found, attendance filled in');
    await btn(p, 'Add cardio').click(); await btn(p.locator('dialog'), 'StairMaster').click(); await p.getByLabel('Duration (minutes)').fill('20'); await btn(p, 'Hard').click(); await btn(p, 'Save cardio').click(); await wait(p, 400); assert.match(await m.innerText(), /StairMaster\s*20 min, hard/); ok('cardio saves');
    await a.go('/study'); await q(p, 'qbank').getByLabel('questions done', { exact: true }).fill('50'); await q(p, 'qbank').getByLabel('questions done', { exact: true }).blur(); await wait(p); await q(p, 'qbank').getByLabel('Correct answers').fill('31'); await q(p, 'qbank').getByLabel('Correct answers').blur(); await wait(p); assert.equal(await p.getByTestId('accuracy').innerText(), '62%'); await q(p, 'book').getByLabel('Book name', { exact: true }).fill('كتاب'); await wait(p, 800); ok('QBank accuracy 31 of 50 = 62%');
    await a.go('/settings'); await btn(p, 'Back up now').click(); await wait(p, 500); const before = JSON.stringify((await snap(p)).entries.length);
    await a.go('/checkin'); await btn(q(p, 'usmle'), 'Yes').click(); await wait(p); await a.go('/settings'); await m.locator('div').filter({ hasText: /^.*Made by you.*Restore$/ }).last().getByRole('button', { name: 'Restore', exact: true }).click(); await btn(p.locator('dialog'), 'Restore').click(); await wait(p, 700); s = await snap(p); assert.equal(JSON.stringify(s.entries.length), before); assert.ok(fs.readdirSync(path.join(dir, 'backups')).some((f) => f.startsWith('before-restore'))); ok('backup and restore work from the Settings page');
    for (const n of ['Excel', 'CSV files', 'JSON']) { await btn(m, n).click(); await wait(p, 600); } await btn(m, 'PDF report').click(); await p.waitForTimeout(2500);
    await a.go('/monthly/2027-03'); await btn(p, 'Save as image').click(); await wait(p, 2200); await btn(p, 'Save as PDF').click(); await wait(p, 2200); await a.go('/annual'); await btn(p, 'Save as PDF').click(); await wait(p, 2200);
    const f = fs.readdirSync(out).sort(); console.log(f.map((x) => `${x} ${fs.statSync(path.join(out, x)).size}`).join('\n')); assert.equal(f.length, 7); console.log('EXPORTS', out); ok('all exports are written');
    await a.go('/settings'); await btn(p, 'Light').click(); await btn(m, 'Reset layout').click(); await btn(p.locator('dialog'), 'Reset layout').click(); await wait(p, 400); s = await snap(p); assert.equal(s.settings.theme, 'dark'); assert.equal(String(s.entries.length), before); ok('resetting the layout keeps records'); await btn(p, 'Check now').click(); await p.getByText('Your records file is healthy.').waitFor(); ok('integrity check');
    return a;
  },
  async D() { // before the year starts, last day of the year, offline
    let a = await launch(dir, '2026-12-31T15:00:00Z'), p = a.page; await skip(p); assert.match(await p.locator('main').innerText(), /Tracking starts on Friday, 1 January 2027/);
    for (const r of ['checkin', 'calendar', 'deen', 'gym', 'diet', 'study', 'wellness', 'habits', 'goals', 'analytics', 'monthly', 'annual', 'settings', 'help']) { await a.go('/' + r); assert.ok(await p.locator('main h1').isVisible(), r); assert.ok(!(await p.locator('body').innerText()).includes('could not be shown'), r); }
    const r = await p.evaluate(async () => { const s = (await window.bridge.call('snapshot')).value; return window.bridge.call('setEntry', s.habits[0].id, '2027-01-01', 'answered', { performed: true }); }); assert.equal(r.ok, false); ok('31 December 2026: every page opens, recording is closed');
    assert.equal(await p.evaluate(() => fetch('https://example.com').then(() => 'online', () => 'blocked')), 'blocked'); a.errors.length = 0; ok('the app cannot reach the internet'); await a.app.close();
    a = await launch(dir, '2026-12-31T22:30:00Z'); p = a.page; await a.go('/checkin'); assert.match(await p.locator('main').innerText(), /Friday, 1 January 2027/); await btn(q(p, 'kahf'), 'Yes').click(); await wait(p); assert.equal((await snap(p)).entries[0].date, '2027-01-01'); ok('00:30 on 1 January in Cairo: tracking opens although it is still 2026 in UTC'); await a.app.close();
    a = await launch(dir, '2028-01-05T10:00:00Z'); p = a.page; await a.go('/checkin'); assert.match(await p.locator('main').innerText(), /31 December 2027/); await a.go('/annual'); assert.ok(await p.locator('[data-slide]').isVisible()); ok('after the year: December can still be completed, annual story opens');
    return a;
  },
};
const a = await parts[part](); assert.deepEqual(a.errors, []); await a.app.close(); console.log(`${part} PASSED`);
