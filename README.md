# Habit Tracker 2027

An offline Windows desktop habit tracker for 2027. Electron, React, TypeScript, Tailwind, Recharts and SQLite (built into Electron, so there are no native add-ons).

**To use it:** open `release/` and see [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md) and [USER_GUIDE.md](USER_GUIDE.md).

## For development

- `npm install`, then `npm start` runs it. Set `HT_DATA_DIR` to a test folder first, or it uses your real records.
- `npm test` checks calculations and storage. `sh tests/run-e2e.sh` drives the real window.
- `npm run dist` writes the installer, portable zip and guides to `release/`. It works on Linux without Wine. On a new computer, run `npx electron-builder --win nsis` once first to download the installer tools.
- `tests/windows-smoke.ps1` installs, opens, updates and uninstalls on a clean Windows computer. `.github/workflows/windows.yml` runs it on GitHub.

## Where things are

- `src/core/`: every calculation, without interface code. `engine.ts` has scores, streaks and statistics.
- `electron/store.ts`: database, migrations, backups. **To change the database, add a function to the end of `MIGRATIONS`; never edit an earlier one.** A backup is made before it runs.
- `src/ui/`: the interface. `answer.tsx` has the control for each kind of question.
- `installer/`: the Windows installer.

For a new version, raise `version` in `package.json` and run `npm run dist`.
