; What rubychat itself writes to the registry (src-tauri/src/masaustu_windows.rs) goes away with it; an update keeps it.
; rubychat'in kayıt defterine kendi yazdıkları (src-tauri/src/masaustu_windows.rs) onunla birlikte gider; güncelleme dokunmaz.
!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    DeleteRegKey HKCU "Software\Classes\AppUserModelId\dev.rubyyard.rubychat"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "rubychat"
  ${EndIf}
!macroend
