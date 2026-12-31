import { BrowserWindow, Menu, Notification, Tray, app, dialog, ipcMain, nativeImage, session, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { cairoClock, cairoToday, inYear } from '../src/core/dates.ts';
import { buildIndex, dayStatus, incompleteDays } from '../src/core/engine.ts';
import { STORE_METHODS, type AppMethods, type ReportKind, type StoreMethod } from './api.ts';
import { CorruptDatabase, NewerDatabase, Store, UserError, rescue } from './store.ts';
import { tables, toCsv, toJson, toXlsx } from './exports.ts';

const NAME = 'Habit Tracker 2027';
app.setName(NAME);
app.commandLine.appendSwitch('lang', 'en-GB'); // day/month/year in date boxes
app.setAppUserModelId('com.habittracker2027.app');
// Automated tests use their own folder and clock, so they can never touch real records.
const testDir = process.env.HT_DATA_DIR;
app.setPath('userData', testDir || path.join(app.getPath('appData'), NAME));
const now = () => (process.env.HT_NOW && testDir ? new Date(process.env.HT_NOW) : new Date());

let store: Store, win: BrowserWindow | null = null, tray: Tray | null = null, quitting = false, notice: string | null = null;
const dir = () => app.getPath('userData');
const asset = (f: string) => path.join(__dirname, '..', 'dist', f);

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => showWindow());
  app.whenReady().then(start).catch((e) => { dialog.showErrorBox(NAME, String(e?.stack ?? e)); app.exit(1); });
}

function openStore(): boolean {
  try { store = new Store(dir(), { now }); return true; } catch (e) {
    if (e instanceof NewerDatabase) {
      dialog.showErrorBox(NAME, 'Your records were saved by a newer version of this app.\n\nPlease install the newest version. Nothing has been changed.');
      return false;
    }
    if (!(e instanceof CorruptDatabase)) throw e;
    const pick = dialog.showMessageBoxSync({
      type: 'warning', title: NAME, buttons: ['Restore the newest backup', 'Close the app'], defaultId: 0, cancelId: 1, noLink: true,
      message: 'Your records file could not be read.',
      detail: 'The app can put your newest good backup in its place. The unreadable file is kept, not deleted.',
    });
    if (pick !== 0) return false;
    const r = rescue(dir());
    store = new Store(dir(), { now });
    notice = r.restored ? `Restored from ${path.basename(r.restored)}. The unreadable file was kept as ${path.basename(r.aside)}.` : `No backup was found, so a new empty database was created. The unreadable file was kept as ${path.basename(r.aside)}.`;
    return true;
  }
}

async function start() {
  Menu.setApplicationMenu(null);
  // Strictly offline: nothing in this app may reach the network.
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(file|devtools|data|blob):/.test(d.url) }));
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  if (!openStore()) { app.exit(0); return; }
  if (store.settings().setupDone) safeBackup();
  registerIpc();
  applySystemSettings();
  if (!process.argv.includes('--hidden')) createWindow();
  else if (!store.settings().keepInTray) createWindow(true);
  let day = cairoToday(now()), sent = '';
  setInterval(() => {
    const t = cairoToday(now());
    if (t !== day) { day = t; win?.webContents.send('day-changed', t); }
    const n = store.settings().notify;
    if (n.enabled && sent !== t && cairoClock(now()) === n.time) { sent = t; remind(); }
  }, 20000);
  setInterval(() => safeBackup(), 30 * 60000);
}

function safeBackup(force = false) { try { store.autoBackupIfDue(force); } catch (e) { console.error('backup failed', e); } }

function remind() {
  const today = store.today();
  if (!inYear(today) || !Notification.isSupported()) return;
  const ix = buildIndex(store.snapshot(), today), s = dayStatus(ix, today), missed = store.settings().notify.missed ? incompleteDays(ix).length : 0;
  if (s.status === 'complete' && !missed) return;
  const body = s.status === 'complete' ? `Today is done. ${missed} earlier ${missed === 1 ? 'day has' : 'days have'} blanks you can still fill in.`
    : `${s.due - s.done} questions left for today.${missed ? ` ${missed} earlier ${missed === 1 ? 'day has' : 'days have'} blanks.` : ''}`;
  const n = new Notification({ title: 'Daily check-in', body, icon: asset('icon.png') });
  n.on('click', () => { showWindow(); win?.webContents.send('open', '/checkin'); });
  n.show();
}

function applySystemSettings() {
  const s = store.settings();
  if (process.platform === 'win32' && app.isPackaged && !testDir) app.setLoginItemSettings({ openAtLogin: s.startWithWindows, args: ['--hidden'] });
  if (s.keepInTray && !tray) {
    tray = new Tray(nativeImage.createFromPath(asset('icon.png')).resize({ width: 16, height: 16 }));
    tray.setToolTip(NAME);
    tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open', click: showWindow }, { type: 'separator' }, { label: 'Quit', click: () => { quitting = true; app.quit(); } }]));
    tray.on('click', showWindow);
  } else if (!s.keepInTray && tray) { tray.destroy(); tray = null; }
}

function showWindow() {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
}

const prefs = { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false };
function lock(w: BrowserWindow) {
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e) => e.preventDefault());
}
function createWindow(minimized = false) {
  win = new BrowserWindow({
    width: 1360, height: 880, minWidth: 940, minHeight: 620, show: false, backgroundColor: '#0d1013', title: NAME, icon: asset('icon.png'), webPreferences: prefs,
  });
  lock(win);
  win.once('ready-to-show', () => (minimized ? win?.minimize() : win?.show()));
  win.on('close', (e) => { if (tray && !quitting) { e.preventDefault(); win?.hide(); } });
  win.on('closed', () => { win = null; });
  win.webContents.on('before-input-event', (_e, i) => {
    if (i.type !== 'keyDown' || !i.control) return;
    const z = win!.webContents.getZoomLevel();
    if (i.key === '=' || i.key === '+') win!.webContents.setZoomLevel(Math.min(3, z + 0.5));
    if (i.key === '-') win!.webContents.setZoomLevel(Math.max(-2, z - 0.5));
    if (i.key === '0') win!.webContents.setZoomLevel(0);
  });
  win.loadFile(asset('index.html'));
}

app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { if (!tray || quitting) app.quit(); });
app.on('will-quit', () => { if (store) { if (store.settings().setupDone) safeBackup(true); store.close(); } });

/* ------------------------------------------------------------ requests */

const parent = () => win ?? undefined!;
async function saveAs(name: string, filters: Electron.FileFilter[]): Promise<string | null> {
  if (testDir && process.env.HT_EXPORT_DIR) return path.join(process.env.HT_EXPORT_DIR, name);
  const base = store.settings().exportFolder ?? app.getPath('documents');
  const r = await dialog.showSaveDialog(parent(), { defaultPath: path.join(base, name), filters });
  if (r.canceled || !r.filePath) return null;
  store.saveSettings({ exportFolder: path.dirname(r.filePath) });
  return r.filePath;
}

const app_: AppMethods = {
  info: () => {
    const n = notice; notice = null;
    return { version: app.getVersion(), dataFile: store.file, dataDir: store.dir, backupDir: store.backupDir, platform: process.platform, today: store.today(), portable: fs.existsSync(path.join(path.dirname(process.execPath), 'portable.txt')), notice: n };
  },
  backupNow: () => store.backup('manual'),
  restore: async (file) => {
    if (!file) {
      const r = await dialog.showOpenDialog(parent(), { title: 'Choose a backup', defaultPath: store.backupDir, filters: [{ name: 'Habit Tracker backup', extensions: ['db'] }], properties: ['openFile'] });
      if (r.canceled || !r.filePaths[0]) return null;
      file = r.filePaths[0];
      const c = await dialog.showMessageBox(parent(), {
        type: 'warning', title: NAME, message: `Restore ${path.basename(file)}?`, noLink: true, buttons: ['Restore', 'Cancel'], defaultId: 1, cancelId: 1,
        detail: 'Your present records will be replaced by the ones in this backup. A safety copy of your present records is made first.',
      });
      if (c.response !== 0) return null;
    }
    store.restore(file);
    applySystemSettings();
    return path.basename(file);
  },
  pickFolder: async () => {
    const r = await dialog.showOpenDialog(parent(), { properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? null : r.filePaths[0] ?? null;
  },
  openFolder: (which) => { void shell.openPath(which === 'data' ? store.dir : which === 'backups' ? store.backupDir : store.settings().exportFolder ?? app.getPath('documents')); },
  showFile: (file) => { if (fs.existsSync(file)) shell.showItemInFolder(file); },
  exportData: async (format) => {
    const snap = store.snapshot(), stamp = store.today();
    if (format === 'csv') {
      const base = await saveAs(`Habit Tracker CSV ${stamp}`, []);
      if (!base) return null;
      fs.mkdirSync(base, { recursive: true });
      for (const t of tables(snap, stamp)) fs.writeFileSync(path.join(base, `${t.name}.csv`), toCsv(t));
      return base;
    }
    const file = await saveAs(`Habit Tracker ${stamp}.${format}`, [{ name: format === 'json' ? 'JSON' : 'Excel workbook', extensions: [format] }]);
    if (!file) return null;
    fs.writeFileSync(file, format === 'json' ? toJson(snap, app.getVersion()) : await toXlsx(tables(snap, stamp)));
    return file;
  },
  exportReport: async (kind, month, format) => {
    const label = kind === 'annual' ? '2027 Wrapped' : kind === 'monthly' ? `${month} Wrapped` : 'Habit Tracker report';
    const file = await saveAs(`${label}.${format}`, [{ name: format === 'pdf' ? 'PDF' : 'Image', extensions: [format] }]);
    if (!file) return null;
    fs.writeFileSync(file, await renderReport(kind, month, format));
    return file;
  },
  testNotification: () => {
    if (!Notification.isSupported()) return false;
    new Notification({ title: 'Reminders are working', body: `You will be reminded at ${store.settings().notify.time}, Cairo time, while the app is running.`, icon: asset('icon.png') }).show();
    return true;
  },
  printReady: () => {},
};

/** Reports are laid out by the same interface code in an invisible window, then printed or photographed. */
async function renderReport(kind: ReportKind, month: string | null, format: 'pdf' | 'png'): Promise<Buffer> {
  const w = new BrowserWindow({ show: false, width: 1280, height: 800, webPreferences: prefs });
  lock(w);
  try {
    const ready = new Promise<void>((res, rej) => {
      const t = setTimeout(() => rej(new UserError('The report took too long to prepare. Please try again.')), 20000);
      waiting.set(w.webContents.id, () => { clearTimeout(t); res(); });
    });
    await w.loadFile(asset('index.html'), { hash: `/print/${kind}/${month ?? 'all'}/${format}` });
    await ready;
    if (format === 'pdf') return await w.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true });
    w.webContents.debugger.attach('1.3');
    const { x, y, width, height } = await w.webContents.executeJavaScript(`(() => { const r = document.querySelector('[data-poster]').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
    const shot = await w.webContents.debugger.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x, y, width, height, scale: 1 } });
    return Buffer.from(shot.data, 'base64');
  } finally { waiting.delete(w.webContents.id); w.destroy(); }
}
const waiting = new Map<number, () => void>();

function registerIpc() {
  ipcMain.handle('call', async (e, name: string, args: unknown[]) => {
    try {
      if (name === 'printReady') { waiting.get(e.sender.id)?.(); return { ok: true }; }
      if ((STORE_METHODS as readonly string[]).includes(name)) {
        const value = (store[name as StoreMethod] as (...a: unknown[]) => unknown).apply(store, args);
        if (name === 'saveSettings' || name === 'resetSettings') applySystemSettings();
        return { ok: true, value };
      }
      if (!Object.hasOwn(app_, name)) throw new Error(`Unknown request ${name}`);
      return { ok: true, value: await (app_[name as keyof AppMethods] as (...a: unknown[]) => unknown)(...args) };
    } catch (err) {
      const friendly = err instanceof UserError;
      if (!friendly) console.error(name, err);
      return { ok: false, error: friendly ? (err as Error).message : `Something went wrong and nothing was changed. (${(err as Error).message})` };
    }
  });
}
