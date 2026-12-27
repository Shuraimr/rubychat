#!/usr/bin/env bash
# Turns the finished .rpm and .deb into addresses that dnf, zypper and apt update from: <site>/rpm with rubychat.repo, <site>/apt with
# rubychat.sources. One file added to the system once, and rubychat comes with every system update. The app's own updater keeps working beside it.
# Bitmiş .rpm ve .deb'i dnf, zypper ve apt'ın güncelleme aldığı adreslere çevirir: rubychat.repo ile <site>/rpm, rubychat.sources ile
# <site>/apt. Sisteme bir kez tek dosya eklenir, rubychat her sistem güncellemesiyle birlikte gelir. Uygulamanın kendi güncelleyicisi yanında çalışmayı sürdürür.
#
#   paket/depo.sh <folder with the packages · paketlerin klasörü> <address · adres> <site folder · site klasörü>
#
# The key: paket/anahtar.sh · Anahtar: paket/anahtar.sh
set -euo pipefail
PAKETLER=$1; ADRES=${2%/}; SITE=$3
. "$(dirname "$0")/anahtar.sh"
mkdir -p "$SITE"
gpg --batch --yes --armor --output "$SITE/rubychat.asc" --export "$IMZA"

# ---- dnf, zypper ----
rm -rf "$SITE/rpm"; mkdir -p "$SITE/rpm"
cp "$PAKETLER"/rubychat-*-x86_64.rpm "$SITE/rpm/"
# The release's own file carries no signature; the copy here must, because dnf asks for it. · Sürümdeki dosyanın imzası yok; buradaki kopyanın olmalı, çünkü dnf ister.
rpmsign --define "_gpg_name $IMZA" --addsign "$SITE"/rpm/*.rpm
createrepo_c --quiet "$SITE/rpm"
gpg --batch --yes --local-user "$IMZA" --digest-algo SHA512 --armor --detach-sign "$SITE/rpm/repodata/repomd.xml"
cp "$SITE/rubychat.asc" "$SITE/rpm/repodata/repomd.xml.key"
cat > "$SITE/rubychat.repo" <<EOF
[rubychat]
name=rubychat
baseurl=$ADRES/rpm
enabled=1
gpgcheck=1
repo_gpgcheck=1
gpgkey=$ADRES/rubychat.asc
metadata_expire=6h
EOF

# ---- apt ----
rm -rf "$SITE/apt"; d=$SITE/apt/dists/stable; mkdir -p "$SITE/apt/pool" "$d/main/binary-amd64"
cp "$PAKETLER"/rubychat-*-amd64.deb "$SITE/apt/pool/"
(cd "$SITE/apt" && apt-ftparchive packages pool > dists/stable/main/binary-amd64/Packages)
gzip -9 -k "$d/main/binary-amd64/Packages"
apt-ftparchive -o APT::FTPArchive::Release::Origin=rubychat -o APT::FTPArchive::Release::Label=rubychat -o APT::FTPArchive::Release::Suite=stable \
  -o APT::FTPArchive::Release::Codename=stable -o APT::FTPArchive::Release::Architectures=amd64 -o APT::FTPArchive::Release::Components=main release "$d" > "$SITE/apt/Release"
mv "$SITE/apt/Release" "$d/Release"
gpg --batch --yes --local-user "$IMZA" --digest-algo SHA512 --clearsign --output "$d/InRelease" "$d/Release"
gpg --batch --yes --local-user "$IMZA" --digest-algo SHA512 --armor --detach-sign --output "$d/Release.gpg" "$d/Release"
# The key sits inside the file and counts for this address only (apt 2.4 and newer: Ubuntu 22.04, Debian 12). · Anahtar dosyanın içindedir ve yalnızca bu adres için geçerlidir (apt 2.4 ve sonrası: Ubuntu 22.04, Debian 12).
{
  printf 'Types: deb\nURIs: %s/apt\nSuites: stable\nComponents: main\nArchitectures: amd64\nSigned-By:\n' "$ADRES"
  sed -e 's/^$/./' -e 's/^/ /' "$SITE/rubychat.asc"
} > "$SITE/rubychat.sources"
ls -la "$SITE" "$SITE"/rpm/*.rpm "$SITE"/apt/pool/*.deb
