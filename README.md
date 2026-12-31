# Habit Tracker 2027

An offline Windows desktop habit tracker for 2027. Electron, React, TypeScript, Tailwind, Recharts and SQLite (built into Electron, so there are no native add-ons).

![Daily check-in](docs/images/checkin.png)

## Download

**[Get the newest version](https://github.com/AhmedSamir423/habit-tracker-2027/releases/latest)** for 64-bit Windows 10 or 11.

1. Under **Assets**, click the file whose name contains **Setup**.
2. Double-click it. If Windows shows a blue warning, choose **More info**, then **Run anyway**. The app has no paid digital signature, so Windows does not recognise it.
3. Follow the steps. In the first-time setup, turn off anything you do not need.

Your records stay on your own computer. The app has no account and does not use the internet.

Help: [installation guide](INSTALLATION_GUIDE.md) and [user guide](USER_GUIDE.md).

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
