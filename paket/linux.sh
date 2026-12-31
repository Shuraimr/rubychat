#!/usr/bin/env bash
# One program, three packages: .deb, .rpm and .AppImage. Runs in an Ubuntu 22.04 container on GitHub (.github/workflows/paketler.yml): a
# program only starts on systems at least as new as the one it was built on, and almost everybody's is newer than that.
# Tek program, üç paket: .deb, .rpm ve .AppImage. GitHub'da Ubuntu 22.04 kabında çalışır (.github/workflows/paketler.yml): program yalnızca
# derlendiği sistem kadar yeni sistemlerde açılır; neredeyse herkesinki ondan yenidir.
#
#   paket/linux.sh <output folder · çıktı klasörü>
set -euo pipefail
cd "$(dirname "$0")/.."
CIKTI="$(mkdir -p "$1" && cd "$1" && pwd)"
KIMLIK=dev.rubyyard.rubychat
SURUM=$(sed -n 's/^pub const SURUM: &str = "\(.*\)";/\1/p' src-tauri/src/guncelleme.rs)
# "~" sorts before the release itself in both worlds: 0.2.0~beta.1 < 0.2.0. · "~" iki dünyada da sürümün kendisinden önce gelir.
PAKET_SURUMU=${SURUM/-/\~}
HEDEF="$PWD/src-tauri/target"
IS="$HEDEF/paket"
TAURI_CLI=2.12.6 # same as in flake.lock · flake.lock'taki ile aynı
rm -rf "$IS"; mkdir -p "$IS"

npm run build
# Same features and compiler as the Flatpak (flatpak/derle.sh). · Flatpak'teki özellikler ve derleyici (flatpak/derle.sh).
CC=clang CXX=clang++ cargo build --release --locked --features tauri/custom-protocol,yerel-arama --bin rubychat --manifest-path src-tauri/Cargo.toml
# Enough for keeping the compiled dependencies (onbellek.yml) · Derlenmiş bağımlılıkları saklamaya bu kadarı yeter (onbellek.yml)
[ -z "${YALNIZ_DERLE:-}" ] || exit 0

# ---- The files both packages install · İki paketin de kurduğu dosyalar ----
kok="$IS/kok"
install -Dm755 "$HEDEF/release/rubychat" "$kok/usr/bin/rubychat"
install -Dm644 flatpak/$KIMLIK.desktop "$kok/usr/share/applications/$KIMLIK.desktop"
install -Dm644 flatpak/$KIMLIK.metainfo.xml "$kok/usr/share/metainfo/$KIMLIK.metainfo.xml"
for b in 32 64 128; do install -Dm644 "src-tauri/icons/${b}x${b}.png" "$kok/usr/share/icons/hicolor/${b}x${b}/apps/$KIMLIK.png"; done
install -Dm644 src-tauri/icons/128x128@2x.png "$kok/usr/share/icons/hicolor/256x256/apps/$KIMLIK.png"
install -Dm644 src-tauri/icons/icon.png "$kok/usr/share/icons/hicolor/512x512/apps/$KIMLIK.png"
desktop-file-validate "$kok/usr/share/applications/$KIMLIK.desktop"
# The app updates itself with these two: the system asks for the password, the small program installs. · Uygulama kendini bu ikisiyle günceller: sistem parolayı sorar, küçük program kurar.
install -Dm755 paket/kur.sh "$kok/usr/lib/rubychat/kur"
install -Dm644 paket/$KIMLIK.policy "$kok/usr/share/polkit-1/actions/$KIMLIK.policy"
OZET="Encrypted chat on the Matrix network"
ACIKLAMA="rubychat is a chat client for the Matrix network with end-to-end encryption, spaces, polls, stickers and group calls."

# ---- .deb ----
d="$IS/deb"; cp -a "$kok" "$d"
# The updater reads this to know which file to offer (src-tauri/src/paket.rs). · Güncelleyici hangi dosyayı sunacağını buradan bilir.
install -Dm644 /dev/stdin "$d/usr/lib/rubychat/paket" <<< deb
install -Dm644 LICENSE "$d/usr/share/doc/rubychat/copyright"
mkdir -p "$IS/shlib/debian" "$d/DEBIAN"
printf 'Source: rubychat\n\nPackage: rubychat\nArchitecture: amd64\n' > "$IS/shlib/debian/control"
# The libraries the program is linked to, with the oldest versions that will do. · Programın bağlı olduğu kitaplıklar, yeterli en eski sürümleriyle.
bagli=$(cd "$IS/shlib" && dpkg-shlibdeps -O -e"$d/usr/bin/rubychat" | sed -n 's/^shlibs:Depends=//p')
[ -n "$bagli" ] || { echo "bağımlılıklar bulunamadı"; exit 1; }
cat > "$d/DEBIAN/control" <<EOF
Package: rubychat
Version: $PAKET_SURUMU
Architecture: amd64
Maintainer: rubyyard <noreply@github.com>
Installed-Size: $(du -sk --exclude=DEBIAN "$d" | cut -f1)
Depends: $bagli, libpulse0
Recommends: pkexec | policykit-1, gstreamer1.0-plugins-good, gstreamer1.0-plugins-bad, gstreamer1.0-plugins-ugly, gstreamer1.0-libav, gnome-keyring | libkf6wallet-bin | kwallet6 | libkf5wallet-bin | keepassxc
Section: net
Priority: optional
Homepage: https://github.com/Shuraimr/rubychat
Description: $OZET
 $ACIKLAMA
EOF
dpkg-deb --root-owner-group -Zxz --build "$d" "$CIKTI/rubychat-$SURUM-amd64.deb"
dpkg-deb --info "$CIKTI/rubychat-$SURUM-amd64.deb"

# ---- .rpm ----
r="$IS/rpm"; cp -a "$kok" "$r"
install -Dm644 /dev/stdin "$r/usr/lib/rubychat/paket" <<< rpm
install -Dm644 LICENSE "$r/usr/share/licenses/rubychat/LICENSE"
# rpmbuild finds the libraries by itself and asks for them by file name, so one package fits Fedora and openSUSE.
# rpmbuild kitaplıkları kendisi bulur ve dosya adıyla ister; tek paket hem Fedora'ya hem openSUSE'ye uyar.
cat > "$IS/rubychat.spec" <<EOF
%global debug_package %{nil}
%global __strip /bin/true
%global _build_id_links none
%global _binary_payload w19.zstdio
Name: rubychat
Version: $PAKET_SURUMU
Release: 1
Summary: $OZET
License: AGPL-3.0-or-later
URL: https://github.com/Shuraimr/rubychat
Requires: libpulse.so.0()(64bit)
Recommends: /usr/bin/pkexec
Recommends: gstreamer1-plugins-good
Recommends: gstreamer1-plugins-bad-free
Recommends: gstreamer1-plugin-openh264
Recommends: gstreamer1-plugin-libav
Recommends: libavcodec-freeworld
Recommends: gstreamer-plugins-good
Recommends: gstreamer-plugins-bad
Recommends: gstreamer-plugins-libav

%description
$ACIKLAMA

%install
cp -a $r/. %{buildroot}/

%files
/usr/bin/rubychat
/usr/lib/rubychat
/usr/share/applications/$KIMLIK.desktop
/usr/share/metainfo/$KIMLIK.metainfo.xml
/usr/share/polkit-1/actions/$KIMLIK.policy
/usr/share/icons/hicolor/*/apps/$KIMLIK.png
%license /usr/share/licenses/rubychat/LICENSE
EOF
rpmbuild -bb --target x86_64 --define "_topdir $IS/rpmbuild" "$IS/rubychat.spec"
cp "$IS"/rpmbuild/RPMS/x86_64/rubychat-*.rpm "$CIKTI/rubychat-$SURUM-x86_64.rpm"
rpm -qp --requires --recommends "$CIKTI/rubychat-$SURUM-x86_64.rpm"

# ---- .AppImage ----
# Tauri's own packer gathers WebKitGTK and the GStreamer plugins. Containers have no FUSE, so its tools unpack themselves instead of mounting.
# WebKitGTK'yi ve GStreamer eklentilerini Tauri'nin kendi paketleyicisi toplar. Kapta FUSE yok; araçları bağlanmak yerine kendini açar.
export APPIMAGE_EXTRACT_AND_RUN=1 NO_STRIP=1 ARCH=x86_64
npx --yes "@tauri-apps/cli@$TAURI_CLI" bundle --verbose --bundles appimage
ad=$(ls -d "$HEDEF"/release/bundle/appimage/*.AppDir)
# The graphics driver comes from the system and must meet the system's own Wayland libraries, not ours from 2022: with ours no window opens.
# Ekran kartı sürücüsü sistemden gelir ve sistemin kendi Wayland kitaplıklarıyla buluşmalı, bizim 2022'den kalanlarla değil: onlarla pencere açılmaz.
find "$ad" -name 'libwayland-*.so*' -print -delete
# With those gone Wayland works, so the X11-only setting of the packer goes too. · Onlar gidince Wayland çalışır; paketleyicinin "yalnızca X11" ayarı da kalkar.
kanca="$ad/apprun-hooks/linuxdeploy-plugin-gtk.sh"
sed -i 's/^export GDK_BACKEND=x11.*/export GDK_BACKEND="${GDK_BACKEND:-wayland,x11}"/' "$kanca"
cat "$kanca"
arac=$(find "${XDG_CACHE_HOME:-$HOME/.cache}/tauri" "$HEDEF" -maxdepth 3 -name 'linuxdeploy-plugin-appimage*.AppImage' 2>/dev/null | head -1)
[ -n "$arac" ] || { echo "AppImage aracı bulunamadı"; ls -R "${XDG_CACHE_HOME:-$HOME/.cache}/tauri"; exit 1; }
rm -f "$HEDEF"/release/bundle/appimage/*.AppImage
(cd "$IS" && LDAI_OUTPUT="$CIKTI/rubychat-$SURUM-x86_64.AppImage" OUTPUT="$CIKTI/rubychat-$SURUM-x86_64.AppImage" "$arac" --appdir "$ad")
chmod 755 "$CIKTI/rubychat-$SURUM-x86_64.AppImage"
ls -la "$CIKTI"
