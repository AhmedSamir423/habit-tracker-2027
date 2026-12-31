import type { Category, HabitDef, HabitType, Settings } from './types.ts';

export const DEFAULT_WIDGETS: Settings['widgets'] = [
  { id: 'today', w: 2 }, { id: 'categories', w: 2 },
  { id: 'missed', w: 1 }, { id: 'prayers', w: 1 }, { id: 'streaks', w: 2 },
  { id: 'trend', w: 2 }, { id: 'goals', w: 2 },
  { id: 'heatmap', w: 4 },
  { id: 'weekly', w: 2 }, { id: 'study', w: 1 }, { id: 'gym', w: 1 },
];

export const DEFAULT_SETTINGS: Settings = {
  setupDone: false, theme: 'dark', accent: '#e8a33d', weekStart: 6,
  widgets: DEFAULT_WIDGETS,
  chartPalette: 'categories', chartGrid: true, chartSmooth: false, chartHeight: 'normal', heatColor: 'category',
  prayerPoints: { performed: 70, onTime: 20, masjid: 10 },
  weightUnit: 'kg',
  notify: { enabled: true, time: '21:00', missed: true },
  startWithWindows: false, keepInTray: false,
  backup: { auto: true, everyHours: 24, keep: 30, extraFolder: null, last: null },
  exportFolder: null, collapsedOptional: true,
};

export type SeedCategory = Omit<Category, 'id' | 'sort' | 'archived' | 'key'> & { key: string };
export const SEED_CATEGORIES: SeedCategory[] = [
  { key: 'deen', name: 'Deen', icon: 'moon-star', color: '#199e70', weight: 30, included: true, page: 'deen' },
  { key: 'gym', name: 'Gym', icon: 'dumbbell', color: '#d95926', weight: 20, included: true, page: 'gym' },
  { key: 'diet', name: 'Diet', icon: 'salad', color: '#3987e5', weight: 15, included: true, page: 'diet' },
  { key: 'usmle', name: 'USMLE', icon: 'stethoscope', color: '#c98500', weight: 15, included: true, page: 'study' },
  { key: 'university', name: 'University', icon: 'graduation-cap', color: '#9085e9', weight: 5, included: true, page: 'study' },
  { key: 'reading', name: 'Reading', icon: 'book-open', color: '#d55181', weight: 5, included: true, page: 'study' },
  { key: 'wellness', name: 'Wellness', icon: 'heart-pulse', color: '#159bb0', weight: 10, included: true, page: 'wellness' },
];

export interface SeedHabit {
  key: string; cat: string; type: HabitType; icon: string;
  optional?: boolean; scored?: boolean; def: HabitDef;
}
const daily = { kind: 'daily' } as const;
const prayer = (key: string, name: string, icon: string): SeedHabit =>
  ({ key, cat: 'deen', type: 'prayer', icon, def: { name, schedule: daily } });

export const SEED_HABITS: SeedHabit[] = [
  prayer('fajr', 'Fajr', 'sunrise'), prayer('dhuhr', 'Dhuhr', 'sun'), prayer('asr', 'Asr', 'cloud-sun'),
  prayer('maghrib', 'Maghrib', 'sunset'), prayer('isha', 'Isha', 'moon'),
  { key: 'tarawih', cat: 'deen', type: 'yesno', icon: 'moon-star', def: { name: 'Tarawih', schedule: daily, ramadan: 'only' } },
  { key: 'tahajjud', cat: 'deen', type: 'yesno', icon: 'star', def: { name: 'Tahajjud', schedule: daily, ramadan: 'only' } },
  { key: 'kahf', cat: 'deen', type: 'yesno', icon: 'book-marked', def: { name: 'Surat Al-Kahf', schedule: { kind: 'weekdays', days: [5] } } },
  { key: 'relatives', cat: 'deen', type: 'yesno', icon: 'phone', def: { name: 'Called relatives', schedule: { kind: 'weekdays', days: [5] } } },
  { key: 'fast-mon', cat: 'deen', type: 'yesno', icon: 'utensils-crossed', def: { name: 'Monday fasting', schedule: { kind: 'weekdays', days: [1] }, ramadan: 'hide' } },
  { key: 'fast-thu', cat: 'deen', type: 'yesno', icon: 'utensils-crossed', def: { name: 'Thursday fasting', schedule: { kind: 'weekdays', days: [4] }, ramadan: 'hide' } },
  { key: 'sunnah', cat: 'deen', type: 'multi', icon: 'sparkles', optional: true, def: { name: 'Sunnah prayers', target: 3, schedule: daily,
    help: 'Tap each sunnah prayer you prayed. The target is how many make a full score.',
    options: [['fajr', 'Before Fajr'], ['dhuhr-b', 'Before Dhuhr'], ['dhuhr-a', 'After Dhuhr'], ['maghrib', 'After Maghrib'], ['isha', 'After Isha'], ['duha', 'Duha'], ['witr', 'Witr']].map(([id, label]) => ({ id: id!, label: label!, score: 100 })) } },
  { key: 'quran', cat: 'deen', type: 'number', icon: 'book-open-text', optional: true, def: { name: 'Quran pages memorized', unit: 'pages', step: 0.5, min: 0, max: 100, schedule: { kind: 'weekly', target: 2 },
    help: 'Log pages on any day. They add up to your weekly target.' } },

  { key: 'gym', cat: 'gym', type: 'choice', icon: 'dumbbell', def: { name: 'Gym today?', schedule: daily,
    help: 'A planned rest day is never counted against you.',
    options: [{ id: 'yes', label: 'Trained', score: 100 }, { id: 'rest', label: 'Rest day', score: null }, { id: 'no', label: 'Missed', score: 0 }] } },

  { key: 'diet', cat: 'diet', type: 'choice', icon: 'salad', def: { name: 'Did I stay on track with my diet today?', schedule: daily,
    options: [{ id: 'yes', label: 'Yes', score: 100 }, { id: 'mostly', label: 'Mostly', score: 60 }, { id: 'no', label: 'No', score: 0 }] } },
  ...([['diet-quality', 'Food quality', 'apple'], ['diet-portion', 'Portion control', 'scale'], ['diet-protein', 'Protein intake rating', 'beef'], ['diet-hydration', 'Hydration', 'glass-water'], ['diet-overall', 'Overall dietary adherence', 'badge-check']] as const)
    .map(([key, name, icon]): SeedHabit => ({ key, cat: 'diet', type: 'rating5', icon, optional: true, def: { name, schedule: daily } })),
  { key: 'meals', cat: 'diet', type: 'number', icon: 'utensils', optional: true, scored: false, def: { name: 'Meals', unit: 'meals', step: 1, min: 0, max: 15, schedule: daily } },
  { key: 'protein', cat: 'diet', type: 'number', icon: 'beef', optional: true, scored: false, def: { name: 'Protein', unit: 'g', step: 10, min: 0, max: 600, schedule: daily } },
  { key: 'produce', cat: 'diet', type: 'number', icon: 'carrot', optional: true, scored: false, def: { name: 'Fruit and vegetables', unit: 'servings', step: 1, min: 0, max: 30, schedule: daily } },
  { key: 'diet-notes', cat: 'diet', type: 'text', icon: 'notebook-pen', optional: true, scored: false, def: { name: 'Diet notes', schedule: daily } },

  { key: 'usmle', cat: 'usmle', type: 'yesno', icon: 'stethoscope', def: { name: 'Studied USMLE today?', schedule: daily } },
  { key: 'qbank', cat: 'usmle', type: 'qbank', icon: 'list-checks', def: { name: 'QBank questions', unit: 'questions', target: 40, step: 5, min: 0, max: 1000, schedule: daily,
    help: 'Enter questions done and how many were correct. Incorrect and accuracy are worked out for you.' } },
  { key: 'usmle-time', cat: 'usmle', type: 'duration', icon: 'timer', optional: true, scored: false, def: { name: 'USMLE study time', unit: 'min', step: 15, min: 0, max: 1440, schedule: daily } },
  { key: 'anki', cat: 'usmle', type: 'yesno', icon: 'layers', def: { name: 'Anki reviews done?', schedule: daily } },
  { key: 'anki-cards', cat: 'usmle', type: 'number', icon: 'layers', optional: true, scored: false, def: { name: 'Anki cards reviewed', unit: 'cards', step: 10, min: 0, max: 5000, schedule: daily } },
  { key: 'anki-notes', cat: 'usmle', type: 'text', icon: 'notebook-pen', optional: true, scored: false, def: { name: 'Anki notes', schedule: daily } },

  { key: 'uni', cat: 'university', type: 'yesno', icon: 'graduation-cap', def: { name: 'Studied for university today?', schedule: daily } },
  { key: 'uni-time', cat: 'university', type: 'duration', icon: 'timer', optional: true, scored: false, def: { name: 'University study time', unit: 'min', step: 15, min: 0, max: 1440, schedule: daily } },

  { key: 'read', cat: 'reading', type: 'yesno', icon: 'book-open', def: { name: 'Read today?', schedule: daily } },
  { key: 'pages', cat: 'reading', type: 'number', icon: 'file-text', optional: true, scored: false, def: { name: 'Pages read', unit: 'pages', step: 5, min: 0, max: 2000, schedule: daily } },
  { key: 'book', cat: 'reading', type: 'text', icon: 'book', optional: true, scored: false, def: { name: 'Book name', schedule: daily } },
  { key: 'read-time', cat: 'reading', type: 'duration', icon: 'timer', optional: true, scored: false, def: { name: 'Reading time', unit: 'min', step: 5, min: 0, max: 1440, schedule: daily } },

  { key: 'sleep', cat: 'wellness', type: 'number', icon: 'bed', optional: true, def: { name: 'Sleep', unit: 'hours', direction: 'range', target: 7, targetMax: 9, step: 0.5, min: 0, max: 24, schedule: daily } },
  { key: 'weight', cat: 'wellness', type: 'number', icon: 'weight', optional: true, scored: false, def: { name: 'Body weight', unit: 'kg', step: 0.1, min: 20, max: 400, schedule: daily } },
  { key: 'mood', cat: 'wellness', type: 'rating5', icon: 'smile', optional: true, def: { name: 'Mood', schedule: daily } },
  { key: 'energy', cat: 'wellness', type: 'rating5', icon: 'zap', optional: true, def: { name: 'Energy', schedule: daily } },
  { key: 'water', cat: 'wellness', type: 'number', icon: 'glass-water', optional: true, def: { name: 'Water', unit: 'litres', direction: 'min', target: 2.5, step: 0.25, min: 0, max: 15, schedule: daily } },
  { key: 'screen', cat: 'wellness', type: 'number', icon: 'smartphone', optional: true, def: { name: 'Screen time', unit: 'hours', direction: 'max', target: 4, step: 0.5, min: 0, max: 24, schedule: daily } },
];
