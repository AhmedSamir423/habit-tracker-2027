// Shared data model. The database, the main process and the interface all use these shapes.

export type ISODate = string; // YYYY-MM-DD, always a calendar day in the user's time zone

export type HabitType =
  | 'yesno' | 'choice' | 'number' | 'duration' | 'rating5' | 'rating10' | 'multi' | 'target'
  | 'text' | 'prayer' | 'qbank';

export type Schedule =
  | { kind: 'daily' }
  | { kind: 'weekdays'; days: number[] }      // 0 = Sunday … 6 = Saturday
  | { kind: 'dates'; dates: ISODate[] }
  | { kind: 'weekly'; target: number }        // total (numbers) or number of successful days
  | { kind: 'monthly'; target: number };

export interface Option { id: string; label: string; score: number | null } // 0–100; null = not scored

/** Everything about a habit that may change over time without rewriting the past. */
export interface HabitDef {
  name: string;
  unit?: string;
  target?: number | null;
  targetMax?: number | null;          // with direction "range"
  direction?: 'min' | 'max' | 'range'; // at least / at most / between
  goodAnswer?: 'yes' | 'no';          // yes/no habits: which answer is the win
  options?: Option[];
  step?: number;
  min?: number;
  max?: number;
  schedule: Schedule;
  ramadan?: 'only' | 'hide' | null;
  help?: string;
}

export interface HabitVersion { id: number; habitId: number; from: ISODate; def: HabitDef }

export interface Range { from: ISODate; to: ISODate | null }

export interface Habit {
  id: number;
  key: string | null;      // stable id of built-in habits, null for custom ones
  categoryId: number;
  type: HabitType;
  icon: string;
  color: string | null;    // null = category colour
  sort: number;
  status: 'active' | 'paused' | 'archived';
  optional: boolean;       // optional questions never make a day "incomplete"
  hidden: boolean;         // hidden from the daily check-in
  scored: boolean;         // counts towards the performance score
  start: ISODate;
  inactive: Range[];       // paused / archived periods
  versions: HabitVersion[]; // ascending by from
}

export type CategoryPage = 'deen' | 'gym' | 'diet' | 'study' | 'wellness' | 'custom';

export interface Category {
  id: number; key: string | null; name: string; icon: string; color: string;
  weight: number; included: boolean; sort: number; page: CategoryPage; archived: boolean;
}

export interface PrayerValue { performed: boolean; onTime?: boolean | null; masjid?: boolean | null }
export interface QbankValue { total: number; correct?: number | null; incorrect?: number | null }
export type EntryValue = boolean | number | string | string[] | PrayerValue | QbankValue;

export interface Entry {
  habitId: number; date: ISODate; state: 'answered' | 'skipped';
  value: EntryValue | null; updatedAt: string;
}

export interface EntryChange {
  id: number; habitId: number; date: ISODate; at: string;
  before: { state: string; value: EntryValue | null } | null;
  after: { state: string; value: EntryValue | null } | null;
}

export type WeightUnit = 'kg' | 'lb';
export interface GymSet { reps: number; weight: number; unit: WeightUnit }
export interface GymExercise { id: number; date: ISODate; name: string; notes: string; sort: number; sets: GymSet[] }
export interface Cardio {
  id: number; date: ISODate; activity: string; minutes: number | null; distance: number | null;
  distanceUnit: 'km' | 'mi'; steps: number | null; intensity: 'easy' | 'moderate' | 'hard' | null; notes: string;
}

export type GoalType = 'numeric' | 'percent' | 'milestone' | 'habit' | 'once';
export type GoalAgg = 'sum' | 'count' | 'latest' | 'average';
export interface Milestone { id: string; title: string; done: boolean; doneAt?: ISODate | null }
export interface Goal {
  id: number; title: string; description: string; category: string; type: GoalType;
  startValue: number; currentValue: number; targetValue: number; unit: string;
  startDate: ISODate; deadline: ISODate; priority: 'low' | 'medium' | 'high';
  status: 'active' | 'paused' | 'dropped'; done: boolean;
  icon: string; image: string | null; notes: string;
  milestones: Milestone[]; habitIds: number[]; agg: GoalAgg; sort: number;
}

export interface RamadanPeriod { id: number; start: ISODate; end: ISODate | null }

export interface Widget { id: string; w: 1 | 2 | 3 | 4 }

export interface Settings {
  setupDone: boolean;
  theme: 'dark' | 'midnight' | 'light';
  accent: string;
  weekStart: number;
  widgets: Widget[];
  chartPalette: 'categories' | 'accent' | 'mono';
  chartGrid: boolean;
  chartSmooth: boolean;
  chartHeight: 'compact' | 'normal' | 'tall';
  heatColor: 'category' | 'accent';
  prayerPoints: { performed: number; onTime: number; masjid: number };
  weightUnit: WeightUnit;
  notify: { enabled: boolean; time: string; missed: boolean };
  startWithWindows: boolean;
  keepInTray: boolean;
  backup: { auto: boolean; everyHours: number; keep: number; extraFolder: string | null; last?: string | null };
  exportFolder: string | null;
  collapsedOptional: boolean;
}

export interface Snapshot {
  categories: Category[]; habits: Habit[]; entries: Entry[];
  exercises: GymExercise[]; cardio: Cardio[]; goals: Goal[];
  ramadan: RamadanPeriod[]; settings: Settings; dayNotes: Record<ISODate, string>;
}
