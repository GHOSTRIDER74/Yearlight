; Added to the uninstaller by electron-builder.
; "Start with my computer" is an entry that the app itself writes, so the uninstaller has to take it away.
; It is left alone during an update, and when it belongs to the portable version somewhere else.
; The planner's own data is never touched here.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "2027 Planner"
    StrLen $R1 $INSTDIR
    StrCpy $R2 $R0 $R1
    StrCpy $R3 $R0 $R1 1
    ${if} $R2 == $INSTDIR
    ${orIf} $R3 == $INSTDIR
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "2027 Planner"
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "2027 Planner"
    ${endIf}
    ; How Windows opens the app from an old notification: lib/toast.js
    ReadRegStr $R0 HKCU "Software\Classes\CLSID\{73AB7C78-BB3B-4A24-B4A8-650C148D26B9}\LocalServer32" ""
    StrCpy $R2 $R0 $R1
    StrCpy $R3 $R0 $R1 1
    ${if} $R2 == $INSTDIR
    ${orIf} $R3 == $INSTDIR
      DeleteRegKey HKCU "Software\Classes\CLSID\{73AB7C78-BB3B-4A24-B4A8-650C148D26B9}"
    ${endIf}
  ${endIf}
!macroend
