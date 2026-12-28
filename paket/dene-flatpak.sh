#!/usr/bin/env bash
# Does the installed Flatpak really update itself? Publishes "new versions" of the finished app at an address on this machine and lets
# rubychat fetch them through Flatpak's portal, as it does for people (src-tauri/src/guncelleme_flatpak.rs). Needs flatpak/derle.sh to have run.
# At the end a file is dragged into it with a real mouse.
# Kurulu Flatpak kendini gerçekten güncelliyor mu? Bitmiş uygulamanın "yeni sürümlerini" bu makinedeki bir adreste yayınlar ve rubychat'e
# onları insanlardaki gibi Flatpak'ın portalıyla aldırır (src-tauri/src/guncelleme_flatpak.rs). Önce flatpak/derle.sh çalışmış olmalı.
# Sonunda içine gerçek fareyle bir dosya sürüklenir.
#
#   paket/dene-flatpak.sh <folder for logs · kayıt klasörü>
set -uo pipefail
cd "$(dirname "$0")/.."
CIKTI="$(mkdir -p "$1" && cd "$1" && pwd)"
KIMLIK=dev.rubyyard.rubychat
D="$PWD/src-tauri/target/flatpak"; IS="$D/deneme"; KAPI=8765; ADRES="http://127.0.0.1:$KAPI"
hata=0
kotu() { echo "✗ $*"; hata=1; }
iyi() { echo "✓ $*"; }
rm -rf "$IS"; mkdir -p "$IS/site"
export RUBYCHAT_ANAHTARLIK="$IS/anahtarlik"; unset FLATPAK_ANAHTAR
cp -a --reflink=auto "$D/app" "$IS/app"

# A new version = the same program with another note in it. · Yeni sürüm = içinde başka bir not olan aynı program.
yayinla() { echo "$1" > "$IS/app/files/share/deneme"; ./flatpak/depo.sh "$IS/app" "$ADRES" "$IS/site" "${2:-}" >> "$CIKTI/depo.log" 2>&1 || { kotu "yayınlanamadı: $1"; tail -20 "$CIKTI/depo.log"; exit 1; }; }
kurulu() { flatpak info --user --show-commit $KIMLIK 2>/dev/null; }
yayindaki() { ostree --repo="$IS/site/depo" rev-parse "app/$KIMLIK/x86_64/stable" 2>/dev/null || cat "$IS/site/depo/refs/heads/app/$KIMLIK/x86_64/stable"; }
calisan() { flatpak ps --columns=application,commit | awk -v k=$KIMLIK '$1 == k { print $2 }'; }
kapat() { flatpak kill $KIMLIK 2>/dev/null; sleep 2; }
guncelle() { timeout 300 flatpak run --user $KIMLIK --guncelle > "$CIKTI/$1.log" 2>&1; }

Xvfb :98 -screen 0 1280x860x24 -ac > /dev/null 2>&1 & ekran=$!
python3 -m http.server $KAPI --bind 127.0.0.1 --directory "$IS/site" > "$CIKTI/adres.log" 2>&1 & sunucu=$!
trap 'kill $ekran $sunucu 2>/dev/null; flatpak kill '$KIMLIK' 2>/dev/null' EXIT
sleep 1

echo "== Adresten kurulu kopya"
yayinla 1
flatpak install --user -y --noninteractive "$IS/site/rubychat.flatpakref" > "$CIKTI/kur.log" 2>&1 && iyi "adresten kuruldu" || { kotu "adresten kurulamadı"; tail -20 "$CIKTI/kur.log"; exit 1; }
# The person's "yes" to the system's question, given beforehand. · Kişinin sistemin sorusuna "evet"i, önceden verilmiş.
flatpak permission-set flatpak updates $KIMLIK yes || kotu "izin yazılamadı"
yayinla 2
guncelle bir; kod=$?; sleep 6
if [ $kod = 0 ] && [ "$(kurulu)" = "$(yayindaki)" ]; then iyi "kendini güncelledi"; else kotu "güncellenmedi (çıkış $kod)"; tail -20 "$CIKTI/bir.log"; fi
c=$(calisan); [ -n "$c" ] && case "$(kurulu)" in "$c"*) true;; *) false;; esac && iyi "yeni sürümüyle yeniden açıldı" || kotu "yeni sürüm açılmadı (çalışan: ${c:-yok})"
import -display :98 -window root "$CIKTI/yeni-surum.png" 2>/dev/null
kapat

echo "== Dosyadan kurulu kopya"
yayinla 3 "$IS/dosya.flatpak"
flatpak uninstall --user -y --noninteractive $KIMLIK > /dev/null 2>&1
flatpak install --user -y --noninteractive "$IS/dosya.flatpak" > "$CIKTI/dosya.log" 2>&1 && iyi "dosyadan kuruldu" || { kotu "dosyadan kurulamadı"; tail -20 "$CIKTI/dosya.log"; }
yayinla 4
guncelle iki; kod=$?; sleep 3
if [ $kod = 0 ] && [ "$(kurulu)" = "$(yayindaki)" ]; then iyi "kendini güncelledi"; else kotu "güncellenmedi (çıkış $kod)"; tail -20 "$CIKTI/iki.log"; fi
kapat

echo "== 0.1.1 ve öncesi gibi, adresini bilmeyen kopya"
flatpak uninstall --user -y --noninteractive $KIMLIK > /dev/null 2>&1
flatpak build-bundle "$IS/site/depo" "$IS/eski.flatpak" $KIMLIK stable > /dev/null 2>&1
flatpak install --user -y --noninteractive "$IS/eski.flatpak" > "$CIKTI/eski.log" 2>&1 || { kotu "eski dosya kurulamadı"; tail -20 "$CIKTI/eski.log"; }
veri="$HOME/.var/app/$KIMLIK/data/deneme"; mkdir -p "$(dirname "$veri")" && echo hesap > "$veri"
yayinla 5
guncelle uc; kod=$?
[ $kod = 3 ] && iyi "yolu olmadığını anlayıp komutu gösteriyor" || { kotu "beklenen çıkış 3, gelen $kod"; tail -20 "$CIKTI/uc.log"; }
# Exactly the command people are shown, only with this machine's address. · İnsanlara gösterilen komutun ta kendisi, yalnızca bu makinenin adresiyle.
komut=$(grep "^flatpak remote-add" "$CIKTI/uc.log" | sed -e "s|https://[^ ]*/rubychat\.flatpakrepo|$ADRES/rubychat.flatpakrepo|" -e "s/flatpak install /flatpak install -y --noninteractive /")
[ -n "$komut" ] || kotu "komut gösterilmedi"
bash -c "$komut" > "$CIKTI/yeniden.log" 2>&1
if [ "$(kurulu)" = "$(yayindaki)" ]; then iyi "komut yeni sürümü kurdu"; else kotu "komut kurmadı"; tail -20 "$CIKTI/yeniden.log"; fi
[ "$(cat "$veri" 2>/dev/null)" = hesap ] && iyi "hesabın dosyaları yerinde" || kotu "hesabın dosyaları silindi"
yayinla 6
guncelle dort; kod=$?; sleep 3
if [ $kod = 0 ] && [ "$(kurulu)" = "$(yayindaki)" ]; then iyi "sonraki güncelleme uygulamanın içinden geldi"; else kotu "güncellenmedi (çıkış $kod)"; tail -20 "$CIKTI/dort.log"; fi

echo "== Dışarıdan sürüklenen dosya"
# From a folder the sandbox does not see: only the desktop's portal can hand it over. Nobody is signed in, so it must be refused: 3.1.0 – 3.4.0
# opened the file in place of the app, or closed.
# Korumalı alanın görmediği bir klasörden: onu yalnızca masaüstünün portalı verebilir. Giriş yapılmamıştır, dosya geri çevrilmelidir: 3.1.0 – 3.4.0
# dosyayı uygulamanın yerine açıyor ya da kapanıyordu.
kapat
flatpak run --user $KIMLIK > "$CIKTI/surukle.log" 2>&1 &
sleep 15
echo "Perşembe 19.00, kitap kulübü" > "$IS/not.txt"
import -display :98 -window root "$CIKTI/surukle-once.png"
GDK_BACKEND=x11 python3 paket/dene-surukle.py "$IS/not.txt" 550 380 > "$CIKTI/kaynak.log" 2>&1
sleep 2
import -display :98 -window root "$CIKTI/surukle.png"
grep -q "istenen: application/vnd.portal.filetransfer" "$CIKTI/kaynak.log" && iyi "dosya portaldan istendi" || { kotu "dosya portaldan istenmedi"; cat "$CIKTI/kaynak.log"; }
[ -n "$(calisan)" ] && iyi "uygulama açık kaldı" || { kotu "uygulama kapandı"; tail -20 "$CIKTI/surukle.log"; }
# The first screen is still there: at most a tenth of the picture changed. · İlk ekran yerinde: görüntünün en çok onda biri değişti.
fark=$(compare -metric AE -fuzz 8% "$CIKTI/surukle-once.png" "$CIKTI/surukle.png" null: 2>&1 | grep -oE '^[0-9.e+]+')
awk -v f="${fark:-9e9}" 'BEGIN { exit !(f < 1280 * 860 / 10) }' && iyi "dosya uygulamanın yerine açılmadı" || kotu "ekran değişti (${fark:-?} nokta)"

[ $hata = 0 ] && echo "== tamam" || echo "== HATA VAR"
exit $hata
