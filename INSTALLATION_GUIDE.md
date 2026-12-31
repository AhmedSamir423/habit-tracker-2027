# Installing Habit Tracker 2027

You need a computer with **Windows 10 or Windows 11 (64-bit)** and about 400 MB of free space. You do not need the internet, an account, or any other program.

## 1. Find the installer

The installer is one file:

**`Habit-Tracker-2027-Setup-1.0.0.exe`** (about 140 MB)

- **You were sent a GitHub link:** open it, find **Assets** under the newest version, and click the file whose name contains **Setup**.
- **You were given the file:** look in the folder or USB stick it came on.

## 2. Get it onto your computer

Your browser saves the file in your **Downloads** folder. If you have it on a USB stick, copy it to **Downloads**. If the browser says the file is not commonly downloaded, choose **Keep**.

## 3. Start the installer

Double-click `Habit-Tracker-2027-Setup-1.0.0.exe`.

## 4. If Windows shows a blue warning

Windows warns about programs that do not carry a paid digital signature. This one does not, so you will probably see "Windows protected your PC".

1. Click **More info**.
2. Click **Run anyway**.

Only do this for a copy that came from someone you trust.

![Click More info, then Run anyway](docs/images/install-warning.png)

## 5. Follow the steps

1. On the welcome page, click **Next**.
2. **Choose Components:** keep **Desktop shortcut** ticked if you want an icon on your desktop. Click **Next**.
3. **Choose Install Location:** the suggested folder is right for almost everyone. To use another, click **Browse** and choose one. Click **Install**.

![Keep Desktop shortcut ticked, then click Next](docs/images/install-options.png)

The app is installed for your own Windows user, so Windows does not ask for an administrator password.

## 6. Finish

Leave **Open Habit Tracker 2027 now** ticked and click **Finish**.

## 7. Open the app later

- **Start Menu:** press the Windows key, type **Habit**, and click **Habit Tracker 2027**.
- **Desktop:** double-click the **Habit Tracker 2027** icon.

**No desktop icon?** Run the installer again with **Desktop shortcut** ticked. Your records are kept.

## 8. First-time setup

The app asks a few short questions: the look, your categories, your habits, your targets, and which wellness questions you want.

![The welcome screen](docs/images/setup-welcome.png)

- Press **Continue** to go on, or **Skip setup** to use the defaults.
- You can change every choice later.
- The app starts empty. It contains no example records.

Check-ins open on **1 January 2027** (Cairo time). Before that you can already set up habits and goals.

## 9. Where things are stored

| What | Where |
|---|---|
| The program | `%LOCALAPPDATA%\Programs\Habit Tracker 2027` (unless you chose another folder) |
| Your records | `%APPDATA%\Habit Tracker 2027\data\tracker.db` |
| Your backups | `%APPDATA%\Habit Tracker 2027\backups` |

To open one of these folders, press **Windows key + R**, paste the folder path, and press Enter. In the app, **Settings** also has **Open folder** buttons.

Your records are kept apart from the program. That is why updating or reinstalling does not touch them.

## Updating

1. Close the app. If it is still next to the clock, right-click its icon and choose **Quit**.
2. Run the newer installer and follow the same steps.
3. Open the app. Records, habits, goals, settings and backups are still there.

If the new version needs to change the records file, the app makes a backup first.

## Uninstalling

**Removing the program and deleting your records are two separate things.**

1. Close the app.
2. Open Windows **Settings**, then **Apps**, then **Installed apps** (Windows 10: **Apps & features**).
3. Find **Habit Tracker 2027** and choose **Uninstall**. Control Panel, under **Programs and Features**, works too.
4. The uninstaller asks about your records. **Leave the box empty to keep them.** If you tick it, you are asked to confirm, and then everything is deleted for good.

![Leave the box empty to keep your records](docs/images/uninstall-records.png)

## Using it without installing

`Habit-Tracker-2027-Portable-1.0.0.zip` is an optional second choice.

1. Right-click the file, choose **Extract All**, and pick a folder.
2. Open that folder and double-click **Habit Tracker 2027.exe**.

It has no shortcuts. It keeps its records in the same place as the installed app, so on one computer both show the same records. To move to another computer, use a backup (see the user guide).

## If something goes wrong

| Problem | What to do |
|---|---|
| "Habit Tracker 2027 is still open" | Close the app, or right-click its icon near the clock and choose **Quit**. Then click **Retry**. |
| "needs Windows 10 or Windows 11" | This computer has an older Windows and cannot run the app. |
| The app says your records file could not be read | Choose **Restore the newest backup**. The unreadable file is kept, not deleted. |
| An antivirus program removes the file | Restore it from the antivirus program's quarantine and allow it. |
