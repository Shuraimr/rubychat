# Installs rubychat on GitHub's Windows machine, opens it, uses it, removes it. Pictures of every step and a film of the whole go to -Cikti,
# so somebody without Windows can see what happens there.
# rubychat'i GitHub'ın Windows makinesine kurar, açar, kullanır, kaldırır. Her adımın görüntüsü ve bütünün filmi -Cikti'ye gider;
# Windows'u olmayan biri orada ne olduğunu görebilir.
#
#   pwsh paket/dene-windows.ps1 -Kurucu rubychat-X-x64-setup.exe -Cikti goruntuler [-Sunucu http://localhost:8008]
# With -Sunucu it starts the one that dene-sunucu.sh installed, signs in, chats, and waits for a notification.
# -Sunucu verilince dene-sunucu.sh'nin kurduğunu açar, giriş yapar, yazışır ve bildirim bekler.
param([Parameter(Mandatory)][string]$Kurucu, [Parameter(Mandatory)][string]$Cikti, [string]$Sunucu = '')
$ErrorActionPreference = 'Stop'
$Kurucu = (Resolve-Path $Kurucu).Path
New-Item -ItemType Directory -Force $Cikti | Out-Null; $Cikti = (Resolve-Path $Cikti).Path
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$script:hata = 0
function Iyi($m) { Write-Host "✓ $m" }
function Kotu($m) { Write-Host "✗ $m"; $script:hata++ }
function Bak([bool]$kosul, $m, $ek = '') { if ($kosul) { Iyi $m } else { Kotu "$m $ek" } }

# The whole screen as a picture · Bütün ekranın görüntüsü
function Cek($ad) {
  $e = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $r = New-Object System.Drawing.Bitmap $e.Width, $e.Height
  $g = [System.Drawing.Graphics]::FromImage($r)
  $g.CopyFromScreen($e.Location, [System.Drawing.Point]::Empty, $e.Size)
  $r.Save("$Cikti\$ad.png"); $g.Dispose(); $r.Dispose()
}
# Waits until something is true · Bir şey doğru olana dek bekler
function Bekle([scriptblock]$ne, [int]$sn = 60) {
  $son = (Get-Date).AddSeconds($sn)
  while ((Get-Date) -lt $son) { if (& $ne) { return $true }; Start-Sleep -Milliseconds 300 }
  return $false
}
function Kopyalar { @(Get-Process rubychat -ErrorAction SilentlyContinue) }
# Looked up by its title: tao keeps an invisible helper window that Windows counts as visible, so MainWindowHandle is never empty.
# Başlığıyla aranır: tao'nun Windows'a göre "görünür" sayılan görünmez bir yardımcı penceresi var, MainWindowHandle bu yüzden hiç boş kalmaz.
Add-Type -Namespace Deneme -Name Win -MemberDefinition @'
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string sinif, string baslik);
[DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr p);
[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr p, uint ileti, IntPtr w, IntPtr l);
[DllImport("user32.dll")] public static extern void keybd_event(byte tus, byte tarama, uint bayrak, UIntPtr ek);
'@
function Pencere($baslik = 'rubychat') { [Deneme.Win]::FindWindow([NullString]::Value, $baslik) }
function Gorunuyor { $p = Pencere; $p -ne [IntPtr]::Zero -and [Deneme.Win]::IsWindowVisible($p) }
function Kapat($baslik = 'rubychat') { $p = Pencere $baslik; if ($p -ne [IntPtr]::Zero) { [void][Deneme.Win]::PostMessage($p, 0x10, [IntPtr]::Zero, [IntPtr]::Zero) } }
function Tus([byte[]]$tuslar) {
  foreach ($t in $tuslar) { [Deneme.Win]::keybd_event($t, 0, 0, [UIntPtr]::Zero) }
  [array]::Reverse($tuslar); foreach ($t in $tuslar) { [Deneme.Win]::keybd_event($t, 0, 2, [UIntPtr]::Zero) }
}
function Sayfa($asama, $m) { node "$PSScriptRoot\dene-sayfa.mjs" $Cikti $asama $Sunucu; Bak ($LASTEXITCODE -eq 0) $m }
function SayfaHazir { try { [bool]((Invoke-RestMethod http://127.0.0.1:9222/json/list -TimeoutSec 2) | Where-Object type -eq page) } catch { $false } }

try { Set-DisplayResolution -Width 1600 -Height 900 -Force -ErrorAction Stop } catch { Write-Host "çözünürlük değişmedi: $_" }
Get-Process | Where-Object { $_.MainWindowTitle } | ForEach-Object { Write-Host "açık pencere: $($_.ProcessName) · $($_.MainWindowTitle)" }
# The server lives as long as this script. · Sunucu bu betik kadar yaşar.
$wsl = $null
if ($Sunucu) {
  $gunluk = "$env:TEMP\sunucu.log"
  $wsl = Start-Process wsl -ArgumentList '-d', 'Ubuntu-24.04', '-u', 'root', '--', 'bash', 'paket/dene-sunucu.sh', 'calistir' -RedirectStandardOutput $gunluk -RedirectStandardError "$gunluk.hata" -WindowStyle Hidden -PassThru
  $acik = Bekle { (Get-Content $gunluk -Raw -ErrorAction SilentlyContinue) -match 'HAZIR' } 120
  if ($acik) { $acik = Bekle { try { [bool](Invoke-RestMethod "$Sunucu/_matrix/client/versions" -TimeoutSec 3) } catch { $false } } 20 }
  Bak $acik 'deneme sunucusu açık'
  if (-not $acik) { Get-Content $gunluk, "$gunluk.hata" -Tail 40 -ErrorAction SilentlyContinue; $Sunucu = '' }
}
# WSL greets us with a window of its own. · WSL bizi kendi penceresiyle karşılıyor.
Get-Process wslsettings -ErrorAction SilentlyContinue | Stop-Process -Force
Kapat 'System Properties'
(New-Object -ComObject Shell.Application).MinimizeAll()

$film = $null
if (Get-Command ffmpeg -ErrorAction SilentlyContinue) {
  $b = New-Object System.Diagnostics.ProcessStartInfo 'ffmpeg', "-hide_banner -loglevel error -y -f gdigrab -framerate 12 -i desktop -vf scale=1280:-2 -c:v libx264 -preset veryfast -crf 26 -pix_fmt yuv420p `"$Cikti\film.mp4`""
  $b.RedirectStandardInput = $true; $b.UseShellExecute = $false
  $film = [System.Diagnostics.Process]::Start($b)
} else { Write-Host 'ffmpeg yok: film çekilmiyor' }

$klasor = "$env:LOCALAPPDATA\rubychat"; $program = "$klasor\rubychat.exe"
$kaldirAnahtari = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\rubychat'
try {
  # ---- The installer, first as a person sees it · Kurucu, önce insanın gördüğü gibi ----
  $k = Start-Process $Kurucu -PassThru
  Start-Sleep 4; Cek '1-kurucu'
  Get-Process | Where-Object { $_.Path -eq $Kurucu -or $_.Id -eq $k.Id } | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep 1
  $k = Start-Process $Kurucu -ArgumentList '/P' -PassThru
  Start-Sleep 2; Cek '2-kuruluyor'
  Bak ($k.WaitForExit(180000) -and $k.ExitCode -eq 0) 'kurucu bitti' "(çıkış kodu $($k.ExitCode))"
  Bak (Test-Path $program) 'program yerinde'
  Bak (Test-Path $kaldirAnahtari) 'uygulama listesinde görünüyor'
  $kisayol = Get-ChildItem "$env:APPDATA\Microsoft\Windows\Start Menu\Programs" -Recurse -Filter 'rubychat.lnk'
  Bak ([bool]$kisayol) 'Başlat menüsünde kısayolu var'
  Bak ((Get-ItemProperty 'HKCU:\Software\Classes\matrix\shell\open\command' -ErrorAction SilentlyContinue).'(default)' -like '*rubychat.exe*') 'matrix: bağlantıları rubychat''e bağlı'

  # ---- First start; the extra port only lets this script talk to the page · İlk açılış; ek kapı yalnızca bu betik sayfayla konuşsun diye ----
  Kopyalar | Stop-Process -Force -ErrorAction SilentlyContinue
  # As a policy, because this machine runs everything as administrator and there the environment variable did nothing.
  # İlke olarak yazılır: bu makine her şeyi yönetici olarak çalıştırıyor ve orada ortam değişkeni işe yaramadı.
  $ilke = 'HKLM:\Software\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments'
  New-Item $ilke -Force | Out-Null
  foreach ($ad in 'rubychat.exe', 'dev.rubyyard.rubychat') { Set-ItemProperty $ilke $ad '--remote-debugging-port=9222 --remote-allow-origins=*' }
  $env:RUST_BACKTRACE = '1'
  $bas = Get-Date
  $p = Start-Process $program -PassThru
  Bak (Bekle { Gorunuyor }) 'pencere açıldı'
  $hazir = Bekle { SayfaHazir }
  Bak $hazir 'sayfa yüklendi'
  if (-not $hazir) {
    Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Select-Object -First 2 | ForEach-Object { Write-Host "  webview: $($_.CommandLine)" }
    Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object LocalPort -eq 9222 | ForEach-Object { Write-Host "  9222: $($_.LocalAddress)" }
  }
  Write-Host "  pencere ve sayfa: $([int]((Get-Date) - $bas).TotalMilliseconds) ms"
  Start-Sleep 6; Cek '3-acildi'
  if ($p.HasExited) { Kotu "program kapandı (çıkış kodu $($p.ExitCode))" }
  Sayfa 'acilis' 'ilk açılış denetimleri'
  Cek '4-giris'
  $girdi = $false
  if ($Sunucu -and $hazir) { Sayfa 'giris' 'giriş ve yazışma'; $girdi = $LASTEXITCODE -eq 0; Cek '4-sohbet' }
  if ($girdi) {
    # A folder on the clipboard, as Explorer copies it (only Windows PowerShell can put one there). · Panoda, Dosya Gezgini'nin kopyaladığı gibi bir klasör (onu yalnızca Windows PowerShell koyabilir).
    $env:DENEME_KLASORU = "$env:TEMP\proje"
    New-Item "$env:DENEME_KLASORU\src" -ItemType Directory -Force | Out-Null
    Set-Content "$env:DENEME_KLASORU\oku.txt" ('satır ' * 200); Set-Content "$env:DENEME_KLASORU\src\ana.js" 'console.log(1)'
    powershell.exe -NoProfile -STA -Command "Set-Clipboard -Path '$env:DENEME_KLASORU'"
    Sayfa 'klasor' 'klasör yapıştırma ve bırakma'; Cek '4-klasor'
  }

  # ---- A link while it runs goes to the same window · Açıkken gelen bağlantı aynı pencereye gider ----
  Start-Process $program -ArgumentList 'matrix:r/matrix:matrix.org'
  Start-Sleep 4
  Bak ((Kopyalar).Count -eq 1) 'ikinci açılış yeni kopya bırakmadı' "($((Kopyalar).Count) kopya)"
  Cek '5-baglanti'

  # ---- Closing the window keeps it next to the clock; without an account there is nothing to wait for and it ends ----
  # ---- Pencereyi kapatınca saatin yanında kalır; hesap yoksa bekleyecek bir şey de yoktur, kapanır ----
  Kapat
  Start-Sleep 3
  if ($girdi) { Bak ((Kopyalar).Count -eq 1) 'pencere kapanınca arka planda kalıyor' } else { Bak ((Kopyalar).Count -eq 0) 'hesap yokken kapatınca bitiyor' }
  Bak (-not (Gorunuyor)) 'pencere gizlendi'
  Cek '6-arka-plan'
  if ($girdi) { node "$PSScriptRoot\dene-sayfa.mjs" $Cikti yaz $Sunucu; Start-Sleep 3
    # This machine is on "do not disturb": the notification waits in the centre (Win+N). · Bu makine "rahatsız etme"de: bildirim merkezde bekler (Win+N).
    Tus 0x5B, 0x4E; Start-Sleep 3; Cek '6-bildirim'; Tus 0x1B; Start-Sleep 1 }
  Start-Process $program
  Bak (Bekle { Gorunuyor } 15) 'yeniden açınca aynı pencere geliyor'
  Start-Sleep 2; Cek '7-geri-geldi'

  # ---- Installing over a running copy, as an update does · Çalışan kopyanın üstüne kurmak, güncellemenin yaptığı gibi ----
  $eski = (Kopyalar)[0].Id
  $k = Start-Process $Kurucu -ArgumentList '/P', '/R', '/UPDATE' -PassThru
  Bak ($k.WaitForExit(180000) -and $k.ExitCode -eq 0) 'güncelleme kuruldu' "(çıkış kodu $($k.ExitCode))"
  Bak (Bekle { $y = Kopyalar; $y.Count -eq 1 -and $y[0].Id -ne $eski -and (Gorunuyor) } 40) 'güncellemeden sonra kendiliğinden açıldı'
  if ($girdi -and (Bekle { SayfaHazir })) { Sayfa 'yeniden' 'güncellemeden sonra oturum' }
  Start-Sleep 3; Cek '8-guncelleme-sonrasi'

  # ---- Removing it · Kaldırma ----
  Kopyalar | Stop-Process -Force; Start-Sleep 1
  $s = Start-Process "$klasor\uninstall.exe" -ArgumentList '/S' -PassThru; [void]$s.WaitForExit(60000)
  Bak (Bekle { -not (Test-Path $program) } 40) 'program silindi'
  Bak (Bekle { -not (Test-Path $kaldirAnahtari) } 10) 'uygulama listesinden çıktı'
  Bak (-not (Test-Path 'HKCU:\Software\Classes\AppUserModelId\dev.rubyyard.rubychat')) 'bildirim kaydı silindi'
  Bak (-not (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -ErrorAction SilentlyContinue).rubychat) 'açılışta başlama kaydı yok'
} catch { Kotu "beklenmeyen hata: $_"; Cek 'hata' }
finally {
  if ($film -and -not $film.HasExited) { $film.StandardInput.Write('q'); if (-not $film.WaitForExit(20000)) { $film.Kill() } }
  if ($wsl -and -not $wsl.HasExited) { $wsl.Kill() }
  # Crashes that Windows noted · Windows'un not ettiği çökmeler
  Get-WinEvent -FilterHashtable @{ LogName = 'Application'; ProviderName = 'Application Error'; StartTime = (Get-Date).AddMinutes(-20) } -ErrorAction SilentlyContinue |
    Where-Object Message -like '*rubychat*' | ForEach-Object { Kotu "çökme: $($_.Message)" }
  Get-ChildItem $Cikti | ForEach-Object { Write-Host "  $($_.Name) $([int]($_.Length / 1KB)) KB" }
}
if ($script:hata) { Write-Host "== $($script:hata) HATA"; exit 1 } else { Write-Host '== tamam' }
