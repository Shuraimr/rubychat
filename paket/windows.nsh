; The taskbar takes our icon from the new shortcut; without this note Explorer first shows a blank one.
; Görev çubuğu simgemizi yeni kısayoldan alır; bu haber verilmezse Gezgin önce boş bir simge gösterir.
!macro NSIS_HOOK_POSTINSTALL
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0x1000, p 0, p 0)'
!macroend

; What rubychat itself writes to the registry (src-tauri/src/masaustu_windows.rs) goes away with it; an update keeps it.
; rubychat'in kayıt defterine kendi yazdıkları (src-tauri/src/masaustu_windows.rs) onunla birlikte gider; güncelleme dokunmaz.
!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    DeleteRegKey HKCU "Software\Classes\AppUserModelId\dev.rubyyard.rubychat"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "rubychat"
  ${EndIf}
!macroend
