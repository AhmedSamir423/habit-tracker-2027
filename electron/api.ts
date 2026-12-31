// The complete list of things the interface may ask the main process to do.
import type { Store, BackupInfo } from './store.ts';
import type { ISODate, Settings } from '../src/core/types.ts';

export const STORE_METHODS = [
  'snapshot', 'setEntry', 'skipBlank', 'history', 'setDayNote', 'createHabit', 'updateHabit', 'patchHabit', 'setHabitStatus', 'deleteHabit', 'countEntries',
  'reorder', 'saveCategory', 'deleteCategory', 'resetWeights', 'saveExercise', 'deleteExercise', 'saveCardio', 'deleteCardio', 'saveGoal', 'deleteGoal',
  'startRamadan', 'endRamadan', 'updateRamadan', 'deleteRamadan', 'saveSettings', 'resetLayout', 'resetSettings', 'checkIntegrity', 'backups', 'deleteBackup',
] as const;
export type StoreMethod = (typeof STORE_METHODS)[number];

export interface AppInfo { version: string; dataFile: string; dataDir: string; backupDir: string; platform: string; today: ISODate; portable: boolean; notice: string | null }
export type ReportKind = 'monthly' | 'annual' | 'summary';
export interface AppMethods {
  info(): AppInfo;
  backupNow(): BackupInfo;
  /** Returns the restored file name, or null when the user cancelled. */
  restore(file: string | null): Promise<string | null>;
  pickFolder(): Promise<string | null>;
  openFolder(which: 'data' | 'backups' | 'exports'): void;
  showFile(file: string): void;
  exportData(format: 'json' | 'csv' | 'xlsx'): Promise<string | null>;
  exportReport(kind: ReportKind, month: string | null, format: 'pdf' | 'png'): Promise<string | null>;
  testNotification(): boolean;
  printReady(): void;
}
export type Api = {
  [K in StoreMethod]: Store[K] extends (...a: infer A) => infer R ? (...a: A) => Promise<R> : never;
} & { [K in keyof AppMethods]: AppMethods[K] extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never };
export type { BackupInfo, Settings };
