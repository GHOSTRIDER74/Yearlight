; Added to the installer and the uninstaller by electron-builder. The planner's own data is never touched here.
;
; From "2027 Planner" 1.0.0 to Yearlight. What electron-builder 26 does by itself, read in its templates:
; - It finds an earlier version by a number made from the appId alone (HKCU\Software\5e5b6815-058c-5714-ba07-27f5c2334f32).
;   So the appId must never change. The names may, and did.
; - The new version goes into the folder of the earlier one, also when that is called planner-2027. That is wanted: the
;   earlier version is closed by looking for programs in that folder. A first installation gets a folder called yearlight.
; - Before copying, it runs the old uninstaller, which removes the old program and both old shortcuts. It cannot keep them
;   under a new name, because the program file has a new name too, so it makes new ones.
; What is left for us is the entry of "Start with my computer", which the app itself writes.

!macro customInstall
  ; The old shortcuts once more, in case the old uninstaller could not finish. These are the ones it was installed with.
  ${if} $oldShortcutName == "2027 Planner"
    Delete "$oldDesktopLink"
    Delete "$oldStartMenuLink"
  ${endIf}
  ; "Start with my computer" named a program that is gone now. It is pointed at the new one here, so it works even if the
  ; computer restarts before the app was opened. On its first start the app gives the entry its new name and removes this
  ; one (lib/move.js). Not done here, because Windows keeps "switched off in Task Manager" under the old name.
  ; An entry of the portable version somewhere else is left to the app.
  ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "2027 Planner"
  StrCpy $R1 "$INSTDIR\2027 Planner.exe"
  StrLen $R2 $R1
  StrCpy $R1 $R0 $R2
  StrCpy $R2 $R0 $R2 1
  ${if} $R1 == "$INSTDIR\2027 Planner.exe"
  ${orIf} $R2 == "$INSTDIR\2027 Planner.exe"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "2027 Planner" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --hidden'
  ${endIf}
  ; Only there when the old uninstaller could not finish. Left behind, the old program could still be started by hand.
  Delete "$INSTDIR\2027 Planner.exe"
  Delete "$INSTDIR\Uninstall 2027 Planner.exe"
  ; The templates keep a copy of every installer, about 100 MB, for updates that download only a part. This app has none of those.
  Delete "$LOCALAPPDATA\planner-2027-updater\installer.exe"
  RMDir "$LOCALAPPDATA\planner-2027-updater"
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  RMDir "$LOCALAPPDATA\${APP_PACKAGE_NAME}-updater"
!macroend

; An entry of "Start with my computer", when it belongs to this installation and not to the portable version somewhere else
!macro removeLogin NAME
  ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${NAME}"
  StrLen $R1 $INSTDIR
  StrCpy $R2 $R0 $R1
  StrCpy $R3 $R0 $R1 1
  ${if} $R2 == $INSTDIR
  ${orIf} $R3 == $INSTDIR
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${NAME}"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${NAME}"
  ${endIf}
!macroend

; Left alone during an update
!macro customUnInstall
  ${ifNot} ${isUpdated}
    !insertmacro removeLogin "Yearlight"
    !insertmacro removeLogin "2027 Planner"
    ; How Windows opens the app from an old notification: lib/toast.js
    ReadRegStr $R0 HKCU "Software\Classes\CLSID\{73AB7C78-BB3B-4A24-B4A8-650C148D26B9}\LocalServer32" ""
    StrLen $R1 $INSTDIR
    StrCpy $R2 $R0 $R1
    StrCpy $R3 $R0 $R1 1
    ${if} $R2 == $INSTDIR
    ${orIf} $R3 == $INSTDIR
      DeleteRegKey HKCU "Software\Classes\CLSID\{73AB7C78-BB3B-4A24-B4A8-650C148D26B9}"
    ${endIf}
  ${endIf}
!macroend
