#!/usr/bin/env bash
# Turns the finished app folder into what people install from: a signed repository with its .flatpakref (the update address, published on
# GitHub Pages by surum.yml; the .flatpakrepo moves an older copy to it) and one .flatpak file that knows this address. Installed either way, rubychat can update itself (guncelleme_flatpak.rs).
# Bitmiş uygulama klasörünü insanların kurduğu şeye çevirir: imzalı depo ile .flatpakref'i (güncelleme adresi; surum.yml GitHub Pages'te
# yayınlar; .flatpakrepo eski bir kopyayı ona taşır) ve bu adresi bilen tek .flatpak dosyası. İkisinden hangisiyle kurulursa kurulsun rubychat kendini güncelleyebilir (guncelleme_flatpak.rs).
#
#   flatpak/depo.sh <app folder · uygulama klasörü> <address · adres> <site folder · site klasörü> [<file.flatpak>]
#
# FLATPAK_ANAHTAR: the signing key (`gpg --export-secret-keys | base64`). Without it a key is made for this run: fine for a test, never for a release.
# FLATPAK_ANAHTAR: imza anahtarı (`gpg --export-secret-keys | base64`). Yoksa bu çalışmaya özel bir anahtar üretilir: denemeye yeter, sürüme asla.
set -euo pipefail
UYGULAMA=$1; ADRES=${2%/}; SITE=$3; PAKET=${4:-}
KIMLIK=dev.rubyyard.rubychat
# One branch for every version, betas included: an update replaces the installed copy instead of landing next to it.
# Beta dahil her sürüm için tek dal: güncelleme kurulu kopyanın yanına değil yerine geçer.
DAL=stable
FLATHUB=https://dl.flathub.org/repo/flathub.flatpakrepo

# RUBYCHAT_ANAHTARLIK lets several runs share a key: an update must carry the same signature. · RUBYCHAT_ANAHTARLIK birkaç çalışmanın aynı anahtarı kullanmasını sağlar: güncelleme aynı imzayı taşımalı.
export GNUPGHOME=${RUBYCHAT_ANAHTARLIK:-$(mktemp -d)}
mkdir -p "$GNUPGHOME" "$SITE"; chmod 700 "$GNUPGHOME"
if ! gpg --batch --list-secret-keys --with-colons 2>/dev/null | grep -q '^fpr'; then
  if [ -n "${FLATPAK_ANAHTAR:-}" ]; then base64 -d <<< "$FLATPAK_ANAHTAR" | gpg --batch --quiet --import
  # A shared keyring means dene-flatpak.sh, which publishes to this machine only. · Ortak anahtarlık dene-flatpak.sh demektir; o yalnızca bu makineye yayınlar.
  elif [ "${GITHUB_REF_TYPE:-}" = tag ] && [ -z "${RUBYCHAT_ANAHTARLIK:-}" ]; then echo "::error::FLATPAK_ANAHTAR sırrı yok: sürüm imzasız yayınlanamaz"; exit 1
  else gpg --batch --quiet --passphrase '' --quick-generate-key "rubychat (deneme)" rsa3072 sign never; fi
fi
IMZA=$(gpg --batch --list-secret-keys --with-colons | awk -F: '/^fpr/ { print $10; exit }')
gpg --batch --export "$IMZA" > "$SITE/rubychat.gpg"

flatpak build-export --disable-sandbox --gpg-sign="$IMZA" --gpg-homedir="$GNUPGHOME" "$SITE/depo" "$UYGULAMA" $DAL
flatpak build-update-repo --gpg-sign="$IMZA" --gpg-homedir="$GNUPGHOME" --title=rubychat "$SITE/depo"
cat > "$SITE/rubychat.flatpakref" <<EOF
[Flatpak Ref]
Title=rubychat
Name=$KIMLIK
Branch=$DAL
Url=$ADRES/depo
Homepage=https://github.com/Shuraimr/rubychat
IsRuntime=false
RuntimeRepo=$FLATHUB
GPGKey=$(base64 -w0 "$SITE/rubychat.gpg")
EOF
cat > "$SITE/rubychat.flatpakrepo" <<EOF
[Flatpak Repo]
Title=rubychat
Url=$ADRES/depo
Homepage=https://github.com/Shuraimr/rubychat
GPGKey=$(base64 -w0 "$SITE/rubychat.gpg")
EOF
# Somebody who opens the address in a browser belongs on the project's page. · Adresi tarayıcıda açan kişinin yeri projenin sayfası.
echo '<!doctype html><meta charset="utf-8"><title>rubychat</title><meta http-equiv="refresh" content="0; url=https://github.com/Shuraimr/rubychat"><a href="https://github.com/Shuraimr/rubychat">rubychat</a>' > "$SITE/index.html"

if [ -n "$PAKET" ]; then
  flatpak build-bundle --runtime-repo=$FLATHUB --repo-url="$ADRES/depo" --gpg-keys="$SITE/rubychat.gpg" "$SITE/depo" "$PAKET" $KIMLIK $DAL
  ls -la "$PAKET"
fi
