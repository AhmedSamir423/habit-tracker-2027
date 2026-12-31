# Installs, opens, updates and uninstalls the app on a CLEAN Windows computer and checks each step.
# It refuses to run where Habit Tracker 2027 already has records.
param([Parameter(Mandatory)][string]$Setup)
$ErrorActionPreference = 'Stop'
$name = 'Habit Tracker 2027'; $data = "$env:APPDATA\$name"; $db = "$data\data\tracker.db"; $dir = "$env:LOCALAPPDATA\Programs\$name"
$reg = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$name"; $lnk = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\$name.lnk"
function Check($ok, $msg) { if (-not $ok) { throw "FAILED: $msg" }; Write-Host "ok  $msg" }
if (Test-Path $data) { throw "Records already exist in $data. This test is only for a clean computer." }
function Install { $p = Start-Process $Setup '/S' -Wait -PassThru; Check ($p.ExitCode -eq 0) 'installer finished' }
function Open-App {
  $p = Start-Process "$dir\$name.exe" -PassThru
  foreach ($i in 1..60) { Start-Sleep 1; $w = Get-Process $name -ErrorAction SilentlyContinue | Where-Object MainWindowTitle; if ((Test-Path $db) -and $w) { break } }
  Check (Test-Path $db) 'app opened and its database exists'; Check ([bool]$w) 'app window is visible'
  $w | ForEach-Object { [void]$_.CloseMainWindow() }; Start-Sleep 5
  Check (-not (Get-Process $name -ErrorAction SilentlyContinue)) 'app closes normally'
}
Install
Check (Test-Path "$dir\$name.exe") 'program files are in place'; Check (Test-Path $lnk) 'Start Menu shortcut exists'
Check ((Get-ItemProperty $reg).DisplayName -eq $name) 'registered in Windows Apps'
Open-App
Set-Content "$data\backups\keep-me.txt" 'test'
Install; Check (Test-Path $db) 'records survive an update'; Open-App
Start-Process "$dir\Uninstall $name.exe" '/S' -Wait
foreach ($i in 1..30) { if (-not (Test-Path "$dir\$name.exe")) { break }; Start-Sleep 1 }
Check (-not (Test-Path "$dir\$name.exe")) 'program removed'; Check (-not (Test-Path $reg)) 'removed from Windows Apps'; Check (-not (Test-Path $lnk)) 'shortcut removed'
Check ((Test-Path $db) -and (Test-Path "$data\backups\keep-me.txt")) 'records and backups are still there after uninstalling'
Write-Host 'ALL PASSED'
