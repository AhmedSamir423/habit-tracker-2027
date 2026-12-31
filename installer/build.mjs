// Builds the Windows app, the installer and the portable zip. Works on Linux and Windows without Wine.
import { execFileSync, spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const root = path.resolve(import.meta.dirname, '..'), { version, productName } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const app = path.join(root, '.work/win-unpacked'), run = (c, a, o = {}) => execFileSync(c, a, { cwd: root, stdio: 'inherit', ...o });
run(process.execPath, ['node_modules/electron-builder/cli.js', '--win', 'dir', '--x64', '--publish', 'never']);
const files = [], dirs = []; let size = 0;
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name), r = path.relative(app, f).replaceAll('/', '\\'); if (e.isDirectory()) { walk(f); dirs.push(r); } else { files.push(r); size += fs.statSync(f).size; } } })(app);
const list = path.join(root, '.work/uninstall-files.nsh');
fs.writeFileSync(list, [...files.map((f) => `Delete "$INSTDIR\\${f}"`), ...dirs.map((d) => `RMDir "$INSTDIR\\${d}"`)].join('\r\n') + '\r\n');
const cache = process.env.ELECTRON_BUILDER_CACHE ?? (process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA, 'electron-builder/Cache') : path.join(os.homedir(), '.cache/electron-builder'));
const find = (prefix, probe) => { const b = path.join(cache, prefix); for (const d of fs.existsSync(b) ? fs.readdirSync(b) : []) if (fs.existsSync(path.join(b, d, probe))) return path.join(b, d); throw new Error(`${prefix} is missing from ${cache}. Run "npx electron-builder --win nsis" once to download it.`); };
const nsis = find('nsis-3.0.4.1', 'Include/MUI2.nsh'), plugins = path.join(find('nsis-resources-3.4.1', 'plugins'), 'plugins/x86-unicode');
fs.mkdirSync(path.join(root, 'release'), { recursive: true });
const out = path.join(root, 'release', `Habit-Tracker-2027-Setup-${version}.exe`), def = (o) => Object.entries(o).map(([k, v]) => `-D${k}=${v}`);
const start = (c, a, o = {}) => new Promise((ok, no) => spawn(c, a, { cwd: root, stdio: 'inherit', ...o }).on('error', no).on('exit', (n) => (n ? no(new Error(`${c} stopped with code ${n}`)) : ok())));
const setup = start(process.platform === 'win32' ? path.join(nsis, 'Bin/makensis.exe') : path.join(nsis, 'linux/makensis'), ['-V2', '-WX', ...def({ S: path.sep, ROOT: root, APP: app, OUT: out, VERSION: version, FILES: list, PLUGINS: plugins, SIZEKB: Math.round(size / 1024) }), path.join(root, 'installer/installer.nsi')], { env: { ...process.env, NSISDIR: nsis } });
// Portable: the same files in a zip, with a marker so the app can say so in Settings.
const p = path.join(root, '.work/portable', productName); fs.rmSync(path.dirname(p), { recursive: true, force: true }); fs.cpSync(app, p, { recursive: true });
fs.writeFileSync(path.join(p, 'portable.txt'), 'Portable copy of Habit Tracker 2027.\r\nOpen "Habit Tracker 2027.exe". Records are kept in %APPDATA%\\Habit Tracker 2027.\r\n');
const zip = path.join(root, 'release', `Habit-Tracker-2027-Portable-${version}.zip`); fs.rmSync(zip, { force: true });
const portable = process.platform === 'win32' ? start('tar', ['-a', '-cf', zip, '-C', path.dirname(p), productName]) : start('python3', ['-c', 'import shutil,sys; shutil.make_archive(sys.argv[1][:-4],"zip",sys.argv[2],sys.argv[3])', zip, path.dirname(p), productName]);
await Promise.all([setup, portable]);
fs.rmSync(path.dirname(p), { recursive: true, force: true });
for (const f of [out, zip]) console.log(path.basename(f), (fs.statSync(f).size / 1048576).toFixed(1), 'MB');
await import('../docs/html.mjs');
