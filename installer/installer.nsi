; Habit Tracker 2027 installer. Built by "npm run dist"; see installer/build.mjs.
; Installs for the current Windows user, so no administrator password is needed.
Unicode true
!addplugindir /x86-unicode "${PLUGINS}"
!include MUI2.nsh
!include nsDialogs.nsh
!include LogicLib.nsh
!include x64.nsh
!include WinVer.nsh

!define NAME "Habit Tracker 2027"
!define EXE "${NAME}.exe"
!define AUMID "com.habittracker2027.app"
!define UNREG "Software\Microsoft\Windows\CurrentVersion\Uninstall\${NAME}"
!define DATA "$APPDATA\${NAME}"

Name "${NAME}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\${NAME}"
InstallDirRegKey HKCU "Software\${NAME}" "InstallDir"
RequestExecutionLevel user
SetCompressor zlib
ManifestDPIAware true
BrandingText "${NAME} ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey ProductName "${NAME}"
VIAddVersionKey FileDescription "${NAME} installer"
VIAddVersionKey FileVersion "${VERSION}"
VIAddVersionKey ProductVersion "${VERSION}"
VIAddVersionKey LegalCopyright "Personal use"

!define MUI_ICON "${ROOT}${S}build${S}icon.ico"
!define MUI_UNICON "${ROOT}${S}build${S}icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${ROOT}${S}installer${S}welcome.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "${ROOT}${S}installer${S}welcome.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "${ROOT}${S}installer${S}header.bmp"
!define MUI_HEADERIMAGE_RIGHT
!define MUI_ABORTWARNING
!define MUI_COMPONENTSPAGE_SMALLDESC

!define MUI_WELCOMEPAGE_TITLE "Welcome to ${NAME}"
!define MUI_WELCOMEPAGE_TEXT "This will install ${NAME} ${VERSION} on your computer.$\r$\n$\r$\nIf you already use the app, this updates it. Your records, settings and backups are kept.$\r$\n$\r$\nPlease close the app before you continue."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE CheckFolder
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "${NAME} is ready"
!define MUI_FINISHPAGE_TEXT "Open it any time from the Start Menu.$\r$\n$\r$\nYour records are stored separately from the program, so updating or reinstalling never removes them."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Open ${NAME} now"
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
UninstPage custom un.DataPage un.DataLeave
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

!macro CLOSEAPP un
Function ${un}CloseApp
  again:
  nsProcess::_FindProcess "${EXE}"
  Pop $R0
  ${If} $R0 == 0
    ; Silent mode cannot ask, so it stops with an error instead of touching a running app.
    IfSilent 0 +3
    SetErrorLevel 2
    Quit
    MessageBox MB_RETRYCANCEL|MB_ICONINFORMATION "${NAME} is still open.$\r$\n$\r$\nPlease close it, then choose Retry. If you do not see its window, right-click its icon next to the clock and choose Quit." IDRETRY again
    Quit
  ${EndIf}
FunctionEnd
!macroend
!insertmacro CLOSEAPP ""
!insertmacro CLOSEAPP "un."

Function .onInit
  SetShellVarContext current
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "${NAME} needs a 64-bit version of Windows 10 or Windows 11." /SD IDOK
    Quit
  ${EndIf}
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "${NAME} needs Windows 10 or Windows 11." /SD IDOK
    Quit
  ${EndIf}
  Call CloseApp
FunctionEnd

Function CheckFolder
  ; The program must never be placed inside the records folder.
  StrLen $0 "${DATA}"
  StrCpy $1 $INSTDIR $0
  ${If} $1 == "${DATA}"
    MessageBox MB_OK|MB_ICONEXCLAMATION "That folder holds your records. Please choose a different one for the program."
    Abort
  ${EndIf}
FunctionEnd

Section "${NAME} (required)" SecMain
  SectionIn RO
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "${APP}${S}*"
  WriteUninstaller "$INSTDIR\Uninstall ${NAME}.exe"
  CreateShortCut "$SMPROGRAMS\${NAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  WinShell::SetLnkAUMI "$SMPROGRAMS\${NAME}.lnk" "${AUMID}"
  WriteRegStr HKCU "Software\${NAME}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNREG}" "DisplayName" "${NAME}"
  WriteRegStr HKCU "${UNREG}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNREG}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${UNREG}" "Publisher" "${NAME}"
  WriteRegStr HKCU "${UNREG}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNREG}" "UninstallString" '"$INSTDIR\Uninstall ${NAME}.exe"'
  WriteRegStr HKCU "${UNREG}" "QuietUninstallString" '"$INSTDIR\Uninstall ${NAME}.exe" /S'
  WriteRegDWORD HKCU "${UNREG}" "EstimatedSize" ${SIZEKB}
  WriteRegDWORD HKCU "${UNREG}" "NoModify" 1
  WriteRegDWORD HKCU "${UNREG}" "NoRepair" 1
SectionEnd

Section "Desktop shortcut" SecDesk
  SetShellVarContext current
  CreateShortCut "$DESKTOP\${NAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  WinShell::SetLnkAUMI "$DESKTOP\${NAME}.lnk" "${AUMID}"
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMain} "The app and its Start Menu shortcut."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesk} "Adds an icon to your desktop."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Var Wipe
Var WipeBox

Function un.onInit
  SetShellVarContext current
  StrCpy $Wipe 0
  Call un.CloseApp
FunctionEnd

Function un.DataPage
  !insertmacro MUI_HEADER_TEXT "Your records" "Choose what happens to your personal tracking data."
  nsDialogs::Create 1018
  Pop $0
  ${NSD_CreateLabel} 0 0 100% 42u "Removing the program does not remove your records. They stay on this computer, and the app finds them again if you install it later.$\r$\n$\r$\nYour records are in:$\r$\n${DATA}"
  Pop $0
  ${NSD_CreateCheckbox} 0 58u 100% 12u "Also delete all my records, settings and backups"
  Pop $WipeBox
  ${NSD_CreateLabel} 12u 73u 95% 24u "Warning: this cannot be undone. Leave this empty if you might use the app again."
  Pop $0
  nsDialogs::Show
FunctionEnd

Function un.DataLeave
  ${NSD_GetState} $WipeBox $0
  StrCpy $Wipe 0
  ${If} $0 == ${BST_CHECKED}
    MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "Delete ALL your habit records, goals, settings and backups?$\r$\n$\r$\n${DATA}$\r$\n$\r$\nThis cannot be undone." IDYES +2
    Abort
    StrCpy $Wipe 1
  ${EndIf}
FunctionEnd

Section "Uninstall"
  SetShellVarContext current
  SetOutPath "$TEMP"
  ; Removes exactly the files that were installed, nothing else, whatever folder was chosen.
  !include "${FILES}"
  Delete "$INSTDIR\Uninstall ${NAME}.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\${NAME}.lnk"
  Delete "$DESKTOP\${NAME}.lnk"
  DeleteRegKey HKCU "${UNREG}"
  DeleteRegKey HKCU "Software\${NAME}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${AUMID}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.${NAME}"
  ${If} $Wipe == 1
  ${AndIf} $APPDATA != ""
    RMDir /r "${DATA}"
  ${EndIf}
SectionEnd
