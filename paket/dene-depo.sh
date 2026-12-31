#!/usr/bin/env bash
# Runs inside a clean distribution: adds the address with the commands people are given, moves an older hand-installed copy to the new
# version, installs from nothing, and refuses the same package from an address signed by somebody else.
# Temiz bir dağıtımın içinde çalışır: adresi insanlara verilen komutlarla ekler, elle kurulmuş eski kopyayı yeni sürüme taşır, sıfırdan
# kurar ve başkasının imzaladığı bir adresten gelen aynı paketi geri çevirir.
#
#   paket/dene-depo.sh <address in the files · dosyalardaki adres> <address to fetch from · alınacak adres> <version · sürüm> [<older packages · eski paketler>] [<forged address · sahte adres>]
set -uo pipefail
ADRES=${1%/}; YEREL=${2%/}; SURUM=$3; ESKI=${4:-}; SAHTE=${5:-}
. /etc/os-release; echo "== $PRETTY_NAME"
hata=0; K=/tmp/kayit
kotu() { echo "✗ $*"; tail -25 $K 2>/dev/null; hata=1; }
iyi() { echo "✓ $*"; }
tekrar() { local i; for i in 1 2 3; do "$@" && return 0; [ $i = 3 ] || sleep 15; done; return 1; }
yerel() { [ "$ADRES" = "$YEREL" ] || sed -i "s|$ADRES|$YEREL|g" "$1"; }
if command -v apt-get > /dev/null; then
  export DEBIAN_FRONTEND=noninteractive
  DOSYA=/etc/apt/sources.list.d/rubychat.sources
  [ -e /etc/apt/apt.conf.d/80sabir ] || printf 'Acquire::Retries "5";\nAcquire::http::Timeout "30";\n' > /etc/apt/apt.conf.d/80sabir
  tekrar apt-get update -q > $K 2>&1; tekrar apt-get install -yq --no-install-recommends wget ca-certificates > $K 2>&1 || kotu "wget kurulamadı"
  ekle() { wget -qO $DOSYA "$YEREL/rubychat.sources" && yerel $DOSYA; }
  kur() { apt-get update -q && apt-get install -yq rubychat; }
  dosyadan() { apt-get install -yq "$ESKI"/*.deb; }
  kaldir() { apt-get purge -yq rubychat; rm -rf /var/lib/apt/lists/*rubychat* /var/lib/apt/lists/*_apt_dists_stable_*; apt-get clean; }
  surum() { dpkg-query -W -f '${Version}' rubychat 2>/dev/null; }
else
  DOSYA=/etc/yum.repos.d/rubychat.repo
  if command -v dnf > /dev/null; then
    ekle() { curl -fsSLo $DOSYA "$YEREL/rubychat.repo" && yerel $DOSYA; }
    kur() { dnf install -y rubychat; }
    # "dnf install" leaves an older installed copy as it is; the system update is what moves it. · "dnf install" kurulu eski kopyaya dokunmaz; onu sistem güncellemesi taşır.
    yenile() { dnf upgrade -y rubychat; }
    dosyadan() { dnf install -y --nogpgcheck "$ESKI"/*.rpm; }
    kaldir() { dnf remove -y rubychat; dnf clean all; }
  else
    DOSYA=/etc/zypp/repos.d/rubychat.repo
    # The distribution's own servers sometimes refuse; nothing can be tried then, and that must not hold back a release.
    # Dağıtımın kendi sunucuları bazen reddeder; o zaman denenecek bir şey yoktur ve bu, sürümü durdurmamalı.
    tekrar zypper --non-interactive refresh > $K 2>&1 || { tail -5 $K; echo "::warning::$PRETTY_NAME kendi depolarını vermedi, denenemedi"; exit 0; }
    ekle() { curl -fsSLo /tmp/rubychat.repo "$YEREL/rubychat.repo" && yerel /tmp/rubychat.repo && zypper --non-interactive addrepo /tmp/rubychat.repo && zypper --non-interactive --gpg-auto-import-keys refresh rubychat; }
    kur() { zypper --non-interactive install --no-recommends rubychat; }
    dosyadan() { zypper --non-interactive --no-gpg-checks install --no-recommends --allow-unsigned-rpm "$ESKI"/*.rpm; }
    kaldir() { zypper --non-interactive remove rubychat; zypper clean --all; }
  fi
  surum() { rpm -q --qf '%{VERSION}' rubychat 2>/dev/null; }
fi

declare -F yenile > /dev/null || yenile() { kur; }
if [ -n "$ESKI" ]; then tekrar dosyadan > $K 2>&1 && [ "$(surum)" != "$SURUM" ] && iyi "eski sürüm dosyadan kuruldu: $(surum)" || kotu "eski sürüm kurulamadı"; fi
ekle > $K 2>&1 && iyi "adres eklendi" || kotu "adres eklenemedi"
if [ -n "$ESKI" ]; then tekrar yenile > $K 2>&1; else tekrar kur > $K 2>&1; fi
[ "$(surum)" = "$SURUM" ] && iyi "adresten geldi: $SURUM" || kotu "beklenen $SURUM, kurulu: $(surum)"
if [ -n "$ESKI" ]; then
  kaldir > $K 2>&1; [ -e /usr/bin/rubychat ] && kotu "kaldırılamadı"
  tekrar kur > $K 2>&1; [ "$(surum)" = "$SURUM" ] && iyi "sıfırdan kuruldu" || kotu "sıfırdan kurulamadı"
fi
if [ -n "$SAHTE" ]; then
  kaldir > $K 2>&1
  # Only the packages' address changes; the key stays the real one. · Yalnızca paketlerin adresi değişir, anahtar gerçeği kalır.
  sed -i -E "s#^(URIs: |baseurl=)$YEREL#\1${SAHTE%/}#" $DOSYA; grep -q "${SAHTE%/}" $DOSYA || kotu "sahte adres yazılamadı"
  kur > $K 2>&1; [ ! -e /usr/bin/rubychat ] && ! grep -q "nothing provides" $K && grep -qiE "imza|sign|gpg|key|verif" $K && iyi "başkasının imzaladığını kurmuyor" || kotu "sahte adresten kuruldu ya da başka bir nedenle durdu"
fi
[ $hata = 0 ] && echo "== tamam" || echo "== HATA VAR"
exit $hata
