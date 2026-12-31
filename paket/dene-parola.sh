#!/usr/bin/env bash
# The password way of .deb updates on a whole system with its real polkit: what the app gets when nobody can ask, when the person agrees,
# and when the file is not the one we verified. Runs on GitHub's own machine, not in a container; needs sudo.
# .deb güncellemesinin parola yolu, gerçek polkit'iyle tam bir sistemde: soracak kimse yokken, kişi onaylayınca ve dosya doğruladığımız
# dosya değilken uygulamaya ne döner. Kapta değil, GitHub'ın kendi makinesinde çalışır; sudo ister.
#
#   paket/dene-parola.sh <package.deb>
set -uo pipefail
PAKET="$(realpath "$1")"; IS=$(mktemp -d); hata=0
kotu() { echo "✗ $*"; hata=1; }
iyi() { echo "✓ $*"; }
kur() { pkexec --disable-internal-agent /usr/lib/rubychat/kur "$@" > "$IS/kayit" 2>&1; }
surum() { dpkg-query -W -f '${Version}' rubychat; }

printf 'Acquire::Retries "5";\nAcquire::http::Timeout "30";\n' | sudo tee /etc/apt/apt.conf.d/80sabir > /dev/null
sudo apt-get update -q > /dev/null
sudo apt-get install -yq "$PAKET" pkexec polkitd > "$IS/kurulum" 2>&1 || { tail -20 "$IS/kurulum"; exit 1; }
# A "new version" of the same package · Aynı paketin "yeni sürümü"
dpkg-deb -R "$PAKET" "$IS/yeni" && sed -i 's/^Version:.*/Version: 99.0/' "$IS/yeni/DEBIAN/control" && dpkg-deb --root-owner-group -b "$IS/yeni" "$IS/yeni.deb" > /dev/null
ozet=$(sha256sum "$IS/yeni.deb" | cut -d' ' -f1)

pkaction --action-id dev.rubyyard.rubychat.kur > /dev/null && iyi "sistem soruyu tanıyor" || kotu "sistem soruyu tanımıyor"
kur "$IS/yeni.deb" "$ozet"; [ $? = 127 ] && iyi "soracak pencere yoksa 127" || { kotu "127 beklendi"; cat "$IS/kayit"; }

# The person's "yes" · Kişinin "evet"i
echo 'polkit.addRule(function(a) { if (a.id == "dev.rubyyard.rubychat.kur") return polkit.Result.YES; });' | sudo tee /etc/polkit-1/rules.d/00-deneme.rules > /dev/null
sudo systemctl restart polkit; sleep 1
kur "$IS/yeni.deb" "$(printf 0%.0s {1..64})"; [ $? = 65 ] && [ "$(surum)" != 99.0 ] && iyi "değiştirilmiş dosyayı kurmuyor" || { kotu "65 beklendi"; cat "$IS/kayit"; }
kur "$IS/yeni.deb" "$ozet"; [ $? = 0 ] && [ "$(surum)" = 99.0 ] && iyi "onaylanınca yeni sürüm kuruluyor" || { kotu "kurulmadı"; tail -20 "$IS/kayit"; }

[ $hata = 0 ] && echo "== tamam" || echo "== HATA VAR"
exit $hata
