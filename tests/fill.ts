// Fills a TEST folder with invented records for automated checks and guide pictures. Never used by the app itself.
import { Store } from '../electron/store.ts';
import { eachDay, weekday } from '../src/core/dates.ts';
import { applies } from '../src/core/engine.ts';
const [dir, today] = process.argv.slice(2);
if (!dir || !today) throw new Error('usage: node tests/fill.ts <test folder> <today>');
const s = new Store(dir, { now: () => new Date(`${today}T10:00:00Z`) });
let seed = 7; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), chance = (p: number) => R() < p;
const id = (k: string) => s.snapshot().habits.find((h) => h.key === k)!.id;
s.tx(() => {
  if (today > '2027-02-08') { s.startRamadan('2027-02-08'); if (today > '2027-03-09') s.endRamadan('2027-03-09'); }
  s.saveSettings({ setupDone: true });
  const c = s.saveCategory({ name: 'Arabic', icon: 'languages', color: '#6f9a1f', weight: 5, included: true, page: 'custom', archived: false });
  s.createHabit({ categoryId: c, type: 'duration', icon: 'languages', color: null, optional: false, hidden: false, scored: true, start: '2027-01-01', def: { name: 'Arabic practice', unit: 'min', step: 5, target: 20, direction: 'min', max: 1440, schedule: { kind: 'daily' } } });
  const snap = s.snapshot(); let kg = 86, i = 0; const days = eachDay('2027-01-01', today);
  for (const d of days) {
    i++; if (d === today || chance(0.06)) continue;
    const t = i / 365, good = 0.62 + 0.3 * t, sleep = Math.round((5.5 + R() * 3.5) * 2) / 2, up = sleep > 7 ? 1 : 0, gym = chance(0.55); kg += (R() - 0.56) * 0.35;
    const put = (h: (typeof snap.habits)[0], v: any) => { if (applies(snap, h, d)) s.setEntry(h.id, d, 'answered', v); };
    for (const h of snap.habits) {
      const partial = chance(0.03); if (partial) continue;
      if (h.type === 'prayer') { const p = chance(0.93 + 0.05 * t); put(h, p ? { performed: true, onTime: chance(good), masjid: chance(h.key === 'fajr' ? 0.35 : 0.5) } : { performed: false }); continue; }
      switch (h.key) {
        case 'gym': put(h, gym ? 'yes' : chance(0.7) ? 'rest' : 'no'); break;
        case 'diet': put(h, chance(good) ? 'yes' : chance(0.6) ? 'mostly' : 'no'); break;
        case 'qbank': { const n = weekday(d) === 5 ? 10 : 20 + Math.floor(R() * 5) * 10; put(h, { total: n, correct: Math.round(n * (0.52 + 0.2 * t + R() * 0.1)) }); break; }
        case 'anki-cards': put(h, Math.round(80 + R() * 120)); break; case 'pages': put(h, Math.round(5 + R() * 25)); break;
        case 'book': put(h, t < 0.3 ? 'The Sealed Nectar' : t < 0.7 ? 'When Breath Becomes Air' : 'Atomic Habits'); break;
        case 'sleep': put(h, sleep); break; case 'weight': if (weekday(d) === 6) put(h, Math.round(kg * 10) / 10); break;
        case 'mood': case 'energy': put(h, Math.min(5, 2 + up + Math.floor(R() * 2.4))); break;
        case 'water': put(h, 1 + Math.floor(R() * 9) / 4); break; case 'screen': put(h, 2 + Math.floor(R() * 10) / 2); break;
        case 'quran': if (weekday(d) === 5 || weekday(d) === 1) put(h, 0.5 + Math.floor(R() * 3) / 2); break;
        case 'sunnah': if (chance(0.5)) put(h, ['fajr', 'dhuhr-a', 'maghrib'].slice(0, 1 + Math.floor(R() * 3))); break;
        case 'usmle-time': put(h, 60 + Math.floor(R() * 8) * 15); break; case 'uni-time': if (chance(0.5)) put(h, 30 + Math.floor(R() * 5) * 15); break;
        case null: put(h, 10 + Math.floor(R() * 5) * 5); break;
        default: if (h.type === 'yesno') put(h, chance(good)); else if (h.type === 'rating5' && chance(0.6)) put(h, 2 + Math.floor(R() * 4));
      }
    }
    if (gym) { const w = 60 + Math.floor(t * 12) * 2.5; for (const [n, k] of [['Bench press', 1], ['Squat', 1.4], ['Lat pulldown', 0.9]] as const) if (chance(0.7)) s.saveExercise({ date: d, name: n, notes: '', sets: [10, 8, 6].map((r, q) => ({ reps: r, weight: Math.round((w * k + q * 5) / 2.5) * 2.5, unit: 'kg' as const })) });
      if (chance(0.5)) s.saveCardio({ date: d, activity: chance(0.6) ? 'Treadmill' : 'StairMaster', minutes: 15 + Math.floor(R() * 5) * 5, distance: 2.5, distanceUnit: 'km', steps: 3000, intensity: (['easy', 'moderate', 'hard'] as const)[Math.floor(R() * 3)]!, notes: '' }); }
  }
  const g = { description: '', category: 'USMLE', startValue: 0, currentValue: 0, unit: '', startDate: '2027-01-01', deadline: '2027-12-31', priority: 'high' as const, status: 'active' as const, done: false, icon: 'target', image: null, notes: '', milestones: [], habitIds: [] as number[], agg: 'sum' as const };
  s.saveGoal({ ...g, title: 'Finish 12,000 QBank questions', type: 'habit', targetValue: 12000, unit: 'questions', habitIds: [id('qbank')], icon: 'stethoscope' });
  s.saveGoal({ ...g, title: 'Reach 80 kg', category: 'Gym', type: 'habit', startValue: 86, targetValue: 80, unit: 'kg', habitIds: [id('weight')], agg: 'latest' as any, icon: 'weight' });
  s.saveGoal({ ...g, title: 'Apply for clinical electives', category: 'University', type: 'milestone', targetValue: 0, icon: 'graduation-cap', milestones: ['Choose hospitals', 'Prepare documents', 'Send applications', 'Book travel'].map((title, k) => ({ id: String(k), title, done: k < 2 })) });
  s.saveGoal({ ...g, title: 'Visit family in Alexandria', category: 'Family', type: 'once', targetValue: 1, done: today > '2027-06', icon: 'car' });
});
console.log(s.snapshot().entries.length, 'answers'); s.close();
