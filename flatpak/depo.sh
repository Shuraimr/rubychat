#!/usr/bin/env bash
# Turns the finished app folder into what people install from: a signed repository with its .flatpakref (the update address, published on
# GitHub Pages by adres.yml; the .flatpakrepo moves an older copy to it) and one .flatpak file that knows this address. Installed either way, rubychat can update itself (guncelleme_flatpak.rs).
# Bitmiş uygulama klasörünü insanların kurduğu şeye çevirir: imzalı depo ile .flatpakref'i (güncelleme adresi; adres.yml GitHub Pages'te
# yayınlar; .flatpakrepo eski bir kopyayı ona taşır) ve bu adresi bilen tek .flatpak dosyası. İkisinden hangisiyle kurulursa kurulsun rubychat kendini güncelleyebilir (guncelleme_flatpak.rs).
#
#   flatpak/depo.sh <app folder or finished .flatpak · uygulama klasörü ya da bitmiş .flatpak> <address · adres> <site folder · site klasörü> [<file.flatpak>]
#
# The key: paket/anahtar.sh · Anahtar: paket/anahtar.sh
set -euo pipefail
UYGULAMA=$1; ADRES=${2%/}; SITE=$3; PAKET=${4:-}
KIMLIK=dev.rubyyard.rubychat
# One branch for every version, betas included: an update replaces the installed copy instead of landing next to it.
# Beta dahil her sürüm için tek dal: güncelleme kurulu kopyanın yanına değil yerine geçer.
DAL=stable
FLATHUB=https://dl.flathub.org/repo/flathub.flatpakrepo

mkdir -p "$SITE"
. "$(dirname "$0")/../paket/anahtar.sh"
gpg --batch --export "$IMZA" > "$SITE/rubychat.gpg"

if [ -d "$UYGULAMA" ]; then
  flatpak build-export --disable-sandbox --gpg-sign="$IMZA" --gpg-homedir="$GNUPGHOME" "$SITE/depo" "$UYGULAMA" $DAL
else
  # The very commit inside the file, so nobody is offered an update to what they already have. · Dosyanın içindeki commit'in ta kendisi; kimseye elindekinin güncellemesi sunulmaz.
  ostree init --repo="$SITE/depo" --mode=archive
  flatpak build-import-bundle --gpg-sign="$IMZA" --gpg-homedir="$GNUPGHOME" "$SITE/depo" "$UYGULAMA"
fi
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
