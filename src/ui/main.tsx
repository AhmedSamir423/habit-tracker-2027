import { Component, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Check } from 'lucide-react';
import './styles.css';
import { incompleteDays } from '../core/engine.ts';
import { Icon } from './icons.tsx';
import { Button, Overlays, cx } from './kit.tsx';
import { AppProvider, useApp } from './state.tsx';
import { AnalyticsPage } from './pages/analytics.tsx';
import { CategoryPageView, DeenPage, DietPage, GymPage, StudyPage, WellnessPage } from './pages/areas.tsx';
import { CalendarPage, CheckIn, Dashboard } from './pages/daily.tsx';
import { GoalsPage } from './pages/goals.tsx';
import { HabitsPage } from './pages/habits.tsx';
import { HelpPage, SettingsPage, Setup } from './pages/system.tsx';
import { AnnualWrapped, MonthlyWrapped, PrintView } from './pages/wrapped.tsx';

const NAV: [string, string, string][][] = [
  [['dashboard', 'Dashboard', 'dashboard'], ['checkin', 'Daily Check-in', 'list-checks'], ['calendar', 'Calendar', 'calendar']],
  [['deen', 'Deen', 'moon-star'], ['gym', 'Gym', 'dumbbell'], ['diet', 'Diet', 'salad'], ['study', 'Study', 'stethoscope'], ['wellness', 'Wellness', 'heart-pulse']],
  [['habits', 'Habits', 'target'], ['goals', '2027 Goals', 'flag'], ['analytics', 'Analytics', 'chart'], ['monthly', 'Monthly Wrapped', 'sparkles'], ['annual', 'Annual Wrapped', 'trophy']],
  [['settings', 'Settings', 'settings'], ['help', 'Help / How to Use', 'help']],
];
const PAGES: Record<string, () => ReactNode> = {
  dashboard: Dashboard, checkin: CheckIn, calendar: CalendarPage, deen: DeenPage, gym: GymPage, diet: DietPage, study: StudyPage, wellness: WellnessPage,
  habits: HabitsPage, goals: GoalsPage, analytics: AnalyticsPage, monthly: MonthlyWrapped, annual: AnnualWrapped, settings: SettingsPage, help: HelpPage,
};

function Saved() {
  const { saved } = useApp(), [on, set] = useState(false);
  useEffect(() => { if (!saved) return; set(true); const t = setTimeout(() => set(false), 1800); return () => clearTimeout(t); }, [saved]);
  return <div className="flex h-6 items-center gap-1.5 px-3 text-[13px] text-soft" aria-live="polite">{on ? <><Check size={14} className="text-good" />Saved</> : 'Saved automatically'}</div>;
}
function Shell() {
  const { route, go, settings, ix } = useApp(), page = route[0]!;
  if (page === 'print') return <PrintView />;
  if (!settings.setupDone) return <><Setup /><Overlays /></>;
  const P = PAGES[page] ?? Dashboard, blank = incompleteDays(ix).length;
  return (
    <div className="flex h-full">
      <nav aria-label="Main" className="flex w-[226px] shrink-0 flex-col overflow-y-auto border-r border-line bg-panel px-3 py-5">
        <div className="display mb-5 px-3 text-[19px] font-extrabold tracking-tight">Habits <span className="text-accent">2027</span></div>
        {NAV.map((g, i) => <div key={i} className={cx('flex flex-col gap-0.5 py-2.5', i > 0 && 'border-t border-line')}>{g.map(([id, name, icon]) => { const on = page === id; return <button key={id} type="button" aria-current={on ? 'page' : undefined} onClick={() => go('/' + id)} className={cx('flex min-h-9 items-center gap-3 rounded-lg px-3 text-left font-semibold', on ? 'bg-raised text-ink' : 'text-soft hover:text-ink')}><Icon name={icon} size={17} color={on ? 'var(--accent)' : undefined} />{name}{id === 'calendar' && blank > 0 && <span className="num ml-auto text-[12px] font-normal" title={`${blank} incomplete days`}>{blank}</span>}</button>; })}</div>)}
        <div className="mt-auto pt-3"><Saved /></div>
      </nav>
      <main key={page} className="min-w-0 flex-1 overflow-y-auto">{page === 'category' ? <CategoryPageView id={Number(route[1])} /> : <P />}</main>
      <Overlays />
    </div>
  );
}
/** One broken page must never take the whole app, or the way out of it, down. */
class Guard extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(e: Error) { console.error('PAGE-ERROR', e.message, e.stack); }
  render() { return this.state.err ? <div className="p-10"><h1 className="text-[24px] font-bold">This page could not be shown</h1><p className="selectable mt-2 mb-5 text-soft">Your records are safe. ({this.state.err.message})</p><Button kind="main" onClick={() => { location.hash = '#/dashboard'; location.reload(); }}>Back to the dashboard</Button></div> : this.props.children; }
}
createRoot(document.getElementById('root')!).render(<Guard><AppProvider><Shell /></AppProvider></Guard>);
