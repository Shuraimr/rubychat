#!/usr/bin/env bash
# Installs one package on a clean system the way a person would, opens rubychat on X11 and on Wayland and takes a picture of each.
# Then the package's own installer (paket/kur.sh) puts a later file in, as an update from inside the app does.
# Fails when a library is missing, the program ends by itself or the window stays blank.
# Bir paketi temiz bir sisteme insanların yaptığı gibi kurar, rubychat'i X11'de ve Wayland'da açıp birer görüntü alır.
# Sonra paketin kendi kurucusu (paket/kur.sh), uygulamanın içinden gelen güncellemedeki gibi yeni bir dosya kurar.
# Kitaplık eksikse, program kendiliğinden kapanırsa ya da pencere boş kalırsa hata verir.
#
#   paket/dene-linux.sh <package · paket> <folder for pictures · görüntü klasörü>
set -uo pipefail
PAKET="$(realpath "$1")"; CIKTI="$(mkdir -p "$2" && cd "$2" && pwd)"
. /etc/os-release
echo "== $PRETTY_NAME · $(basename "$PAKET")"
hata=0
kotu() { echo "✗ $*"; hata=1; }
iyi() { echo "✓ $*"; }

# A mirror that goes silent is given up after half a minute and asked again; one held a test for twelve minutes. · Susan aynadan yarım dakikada vazgeçilip yeniden istenir; biri bir denemeyi on iki dakika bekletmişti.
[ ! -d /etc/apt/apt.conf.d ] || printf 'Acquire::Retries "5";\nAcquire::http::Timeout "30";\n' > /etc/apt/apt.conf.d/80sabir

# ---- A minimal desktop, then the package · Küçük bir masaüstü, sonra paket ----
kur_bir() {
  if command -v apt-get >/dev/null; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -q >/dev/null && apt-get install -yq --no-install-recommends "$@"
  elif command -v dnf >/dev/null; then dnf install -yq --setopt=install_weak_deps=False "$@"
  else zypper --non-interactive install --no-recommends --allow-unsigned-rpm "$@"; fi
}
# A mirror that drops one file must not stop a release; a package that really cannot be installed fails all three times.
# Tek dosyayı veremeyen bir ayna sürümü durdurmasın; gerçekten kurulamayan paket üç denemede de kurulamaz.
kur() { local i; for i in 1 2 3; do kur_bir "$@" && return 0; echo "-- $i. deneme olmadı"; [ $i = 3 ] || sleep 20; done; return 1; }
if command -v apt-get >/dev/null; then araclar="xvfb dbus dbus-x11 imagemagick weston x11-apps fonts-dejavu-core libgl1 libegl1 libgl1-mesa-dri procps"
elif command -v dnf >/dev/null; then araclar="xorg-x11-server-Xvfb dbus-daemon ImageMagick weston dejavu-sans-fonts mesa-libGL mesa-libEGL mesa-dri-drivers procps-ng"
else araclar="xorg-x11-server-Xvfb dbus-1 dbus-1-daemon ImageMagick weston dejavu-fonts Mesa-libGL1 Mesa-libEGL1 Mesa-dri procps"; fi
# shellcheck disable=SC2086
kur $araclar > "$CIKTI/kurulum.log" 2>&1 || { kotu "araçlar kurulamadı"; tail -20 "$CIKTI/kurulum.log"; exit 1; }

case "$PAKET" in
  *.AppImage)
    program="$PAKET"; chmod +x "$PAKET"
    # No FUSE in a container; on a real desktop it mounts itself. · Kapta FUSE yok; gerçek masaüstünde kendini bağlar.
    export APPIMAGE_EXTRACT_AND_RUN=1
    ;;
  *)
    if ! kur "$PAKET" > "$CIKTI/paket.log" 2>&1; then kotu "paket kurulamadı"; tail -40 "$CIKTI/paket.log"; exit 1; fi
    iyi "paket kuruldu"
    program=/usr/bin/rubychat
    eksik=$(ldd "$program" | grep "not found"); [ -z "$eksik" ] && iyi "bütün kitaplıklar yerinde" || kotu "eksik kitaplık: $eksik"
    for f in /usr/share/applications/dev.rubyyard.rubychat.desktop /usr/lib/rubychat/paket /usr/lib/rubychat/kur /usr/share/polkit-1/actions/dev.rubyyard.rubychat.policy; do [ -s "$f" ] || kotu "yok: $f"; done
    ;;
esac

export XDG_RUNTIME_DIR=/tmp/calisma HOME=/tmp/ev LIBGL_ALWAYS_SOFTWARE=1 NO_AT_BRIDGE=1
mkdir -p $XDG_RUNTIME_DIR $HOME && chmod 700 $XDG_RUNTIME_DIR

# Opens the program, waits for the first page and calls `cek <file>` for the picture. · Programı açar, ilk sayfayı bekler ve görüntü için `cek <dosya>` çağırır.
ac() {
  local ad=$1 resim="$CIKTI/$1.png"
  RUST_BACKTRACE=1 dbus-run-session -- "$program" > "$CIKTI/$ad.log" 2>&1 &
  local is=$!
  local renk=0
  for _ in $(seq 1 45); do
    sleep 1
    kill -0 $is 2>/dev/null || break
    "cek_$ad" "$resim" 2>/dev/null
    # Blank = a handful of colours; a drawn page has hundreds. · Boş = birkaç renk; çizilmiş sayfada yüzlerce olur.
    renk=$(identify -format %k "$resim" 2>/dev/null || echo 0)
    [ "${renk:-0}" -gt 200 ] && { sleep 4; "cek_$ad" "$resim" 2>/dev/null; break; }
  done
  if ! kill -0 $is 2>/dev/null; then kotu "$ad: program kendiliğinden kapandı"; tail -30 "$CIKTI/$ad.log"
  elif [ "${renk:-0}" -gt 200 ]; then iyi "$ad: pencere açıldı ($renk renk)"
  else kotu "$ad: pencere boş kaldı ($renk renk)"; tail -30 "$CIKTI/$ad.log"; fi
  pkill -f rubychat 2>/dev/null; sleep 1; pkill -9 -f 'rubychat|WebKit' 2>/dev/null; wait $is 2>/dev/null
}

cek_x11() { import -display :99 -window root "$1"; }
Xvfb :99 -screen 0 1280x860x24 >/dev/null 2>&1 & sleep 2
DISPLAY=:99 GDK_BACKEND=x11 ac x11

cek_wayland() { (cd /tmp/cekim && rm -f ./*.png && WAYLAND_DISPLAY=wl-deneme weston-screenshooter >/dev/null 2>&1; mv ./*.png "$1"); }
mkdir -p /tmp/cekim
arka=headless; [ -e "$(find / -name headless-backend.so -path '*weston*' 2>/dev/null | head -1)" ] && arka=headless-backend.so
weston --backend=$arka --renderer=pixman --width=1280 --height=860 --socket=wl-deneme --debug --idle-time=0 > "$CIKTI/weston.log" 2>&1 &
sleep 3
if [ ! -S $XDG_RUNTIME_DIR/wl-deneme ]; then
  kill %2 2>/dev/null; weston --backend=$arka --use-pixman --width=1280 --height=860 --socket=wl-deneme --debug --idle-time=0 >> "$CIKTI/weston.log" 2>&1 & sleep 3
fi
if [ -S $XDG_RUNTIME_DIR/wl-deneme ]; then unset DISPLAY; WAYLAND_DISPLAY=wl-deneme GDK_BACKEND=wayland ac wayland
else kotu "deneme için Wayland açılamadı"; tail -5 "$CIKTI/weston.log"; fi

# ---- The update's last step, as root · Güncellemenin son adımı, root olarak ----
case "$PAKET" in *.AppImage) ;; *)
  cp /usr/lib/rubychat/kur /tmp/kur
  ozet=$(sha256sum "$PAKET" | cut -d' ' -f1)
  # Taken out first: the same version would count as already there. · Önce kaldırılır: aynı sürüm zaten kurulu sayılırdı.
  if command -v apt-get >/dev/null; then apt-get remove -yq rubychat; elif command -v dnf >/dev/null; then dnf remove -yq rubychat; else zypper --non-interactive remove rubychat; fi > /dev/null 2>&1
  [ -e /usr/bin/rubychat ] && kotu "paket kaldırılamadı"
  /tmp/kur "$PAKET" "${ozet%?}x" > "$CIKTI/guncelle.log" 2>&1; [ $? = 65 ] && [ ! -e /usr/bin/rubychat ] && iyi "özeti tutmayan dosyayı kurmuyor" || kotu "özeti tutmayan dosya kuruldu"
  if /tmp/kur "$PAKET" "$ozet" > "$CIKTI/guncelle.log" 2>&1 && [ -x /usr/bin/rubychat ]; then iyi "güncellemeyi kuruyor"; else kotu "güncelleme kurulamadı"; tail -20 "$CIKTI/guncelle.log"; fi
;; esac

[ $hata = 0 ] && echo "== tamam" || echo "== HATA VAR"
exit $hata
