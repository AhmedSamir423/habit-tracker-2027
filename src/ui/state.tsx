import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Api } from '../../electron/api.ts';
import type { Entry, EntryValue, Habit, ISODate, Settings, Snapshot } from '../core/types.ts';
import { YEAR_END, YEAR_START, cairoToday, clampYear } from '../core/dates.ts';
import { buildIndex, currentDef, entryOf, type Index } from '../core/engine.ts';

interface Bridge { call(name: string, ...a: unknown[]): Promise<{ ok: boolean; value?: unknown; error?: string }>; on(n: string, fn: (v: string) => void): () => void }
declare global { interface Window { bridge: Bridge } }

/** Every request goes through here; a refused request becomes a readable Error. */
export const api = new Proxy({} as Api, {
  get: (_t, name: string) => async (...args: unknown[]) => {
    const r = await window.bridge.call(name, ...args);
    if (!r.ok) throw new Error(r.error ?? 'Something went wrong.');
    return r.value;
  },
});

export interface Toast { id: number; text: string; tone: 'info' | 'good' | 'bad'; action?: { label: string; run: () => void } }
interface Confirm { title: string; body: string; yes: string; danger?: boolean; word?: string; resolve: (v: boolean) => void }
export interface App {
  snap: Snapshot; ix: Index; settings: Settings;
  today: ISODate;                 // last day that can be filled in, always inside 2027
  realToday: ISODate;             // the actual Cairo date
  started: boolean;               // has 2027 begun?
  route: string[]; go: (path: string) => void;
  refresh: () => Promise<void>;
  /** Runs a change, refreshes everything, and shows problems as a message. Resolves to undefined on failure. */
  run: <T>(fn: () => Promise<T>, done?: string) => Promise<T | undefined>;
  answer: (h: Habit, date: ISODate, state: 'answered' | 'skipped' | null, value?: EntryValue | null) => void;
  saveSettings: (p: Partial<Settings>) => Promise<void>;
  toast: (text: string, tone?: Toast['tone'], action?: Toast['action']) => void;
  ask: (c: Omit<Confirm, 'resolve'>) => Promise<boolean>;
  toasts: Toast[]; dismiss: (id: number) => void; confirm: Confirm | null; setConfirm: (c: null) => void;
  saved: number;                  // time of the last automatic save
}
const Ctx = createContext<App>(null!);
export const useApp = () => useContext(Ctx);

const parse = () => (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/').map(decodeURIComponent);

export function AppProvider({ children }: { children: ReactNode }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [realToday, setRealToday] = useState<ISODate>(cairoToday());
  const [route, setRoute] = useState(parse);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [saved, setSaved] = useState(0);
  const [fatal, setFatal] = useState('');
  const n = useRef(0);

  const refresh = useCallback(async () => { setSnap(await api.snapshot()); }, []);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback((text: string, tone: Toast['tone'] = 'info', action?: Toast['action']) => {
    const id = ++n.current;
    // Only the newest Undo stays, so an old one can never overwrite a later answer.
    setToasts((t) => [...t.filter((x) => !action || !x.action).slice(-2), { id, text, tone, action }]);
    setTimeout(() => dismiss(id), action || tone === 'bad' ? 8000 : 3500);
  }, [dismiss]);
  const go = useCallback((p: string) => { location.hash = '#' + (p.startsWith('/') ? p : '/' + p); }, []);

  useEffect(() => {
    api.info().then((i) => { setRealToday(i.today); if (i.notice) toast(i.notice, 'info'); }).then(refresh).catch((e) => setFatal(e.message));
    const h = () => setRoute(parse());
    addEventListener('hashchange', h);
    const off = [window.bridge.on('day-changed', (d) => setRealToday(d)), window.bridge.on('open', go)];
    return () => { removeEventListener('hashchange', h); off.forEach((f) => f()); };
  }, [refresh, toast, go]);

  const today = clampYear(realToday);
  const started = realToday >= YEAR_START;
  // Before 1 January nothing has happened yet, so statistics stop the day before the year begins.
  const ix = useMemo(() => (snap ? buildIndex(snap, started ? today : '2026-12-31') : null), [snap, today, started]);

  const run = useCallback(async <T,>(fn: () => Promise<T>, done?: string) => {
    try { const r = await fn(); await refresh(); setSaved(Date.now()); if (done) toast(done, 'good'); return r ?? (true as T); }
    catch (e) { toast((e as Error).message, 'bad'); return undefined; }
  }, [refresh, toast]);

  const live = useRef<Index | null>(null);
  live.current = ix;
  const queue = useRef(Promise.resolve());
  const answer = useCallback<App['answer']>((h, date, state, value = null) => {
    setToasts((t) => t.filter((x) => !x.action));
    const before = live.current ? entryOf(live.current, h.id, date) : undefined;
    const put = (s: Entry['state'] | null, v: EntryValue | null) => {
      setSnap((cur) => cur && ({
        ...cur, entries: [...cur.entries.filter((e) => e.habitId !== h.id || e.date !== date), ...(s ? [{ habitId: h.id, date, state: s, value: v, updatedAt: new Date().toISOString() }] : [])],
      }));
      // One at a time and in order, so quick taps can never overtake each other.
      queue.current = queue.current.then(() => api.setEntry(h.id, date, s, v)).then(() => setSaved(Date.now()), async (e) => { toast((e as Error).message, 'bad'); await refresh(); });
    };
    put(state, value);
    const replaced = before?.state === 'answered' && (state !== 'answered' || (date !== live.current?.today && typeof value !== 'number' && typeof value !== 'string' && JSON.stringify(before.value) !== JSON.stringify(value) && h.type !== 'prayer' && h.type !== 'qbank' && h.type !== 'multi'));
    if (replaced) toast(`${currentDef(h).name}: ${state ? 'answer changed' : 'answer cleared'}`, 'info', { label: 'Undo', run: () => put(before.state, before.value) });
  }, [refresh, toast]);

  const saveSettings = useCallback(async (p: Partial<Settings>) => {
    setSnap((s) => s && ({ ...s, settings: { ...s.settings, ...p } }));
    await api.saveSettings(p).then(() => setSaved(Date.now())).catch((e) => toast(e.message, 'bad'));
  }, [toast]);
  const ask = useCallback((c: Omit<Confirm, 'resolve'>) => new Promise<boolean>((resolve) => setConfirm({ ...c, resolve })), []);

  useEffect(() => {
    if (!snap) return;
    const r = document.documentElement, s = snap.settings;
    r.dataset.theme = s.theme; r.style.setProperty('--accent', s.accent); r.style.setProperty('--on-accent', inkOn(s.accent));
  }, [snap]);

  if (fatal) return <div className="p-10 selectable">The app could not start: {fatal}</div>;
  if (!snap || !ix) return null;
  return (
    <Ctx.Provider value={{ snap, ix, settings: snap.settings, today, realToday, started, route, go, refresh, run, answer, saveSettings, toast, ask, toasts, dismiss, confirm, setConfirm: () => setConfirm(null), saved }}>
      {children}
    </Ctx.Provider>
  );
}

export function inkOn(hex: string): string {
  const c = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]! > 0.3 ? '#14110a' : '#ffffff';
}
export { YEAR_END, YEAR_START };
