#!/bin/sh
# Installs a downloaded rubychat update as root; pkexec starts it after the system has asked for the password (src-tauri/src/guncelleme.rs).
# It trusts nothing but the checksum: the file lies in the person's own folder, where any of their programs could swap it after we checked.
# İndirilmiş rubychat güncellemesini root olarak kurar; sistem parolayı sorduktan sonra pkexec başlatır (src-tauri/src/guncelleme.rs).
# Özetten başka hiçbir şeye güvenmez: dosya kişinin kendi klasöründedir ve biz denetledikten sonra herhangi bir programı onu değiştirebilir.
#
#   /usr/lib/rubychat/kur <package · paket> <sha256>
set -eu
export PATH=/usr/sbin:/usr/bin:/sbin:/bin LC_ALL=C DEBIAN_FRONTEND=noninteractive
[ "$#" -eq 2 ] || exit 64
case $1 in
  /*.deb) son=deb ;;
  /*.rpm) son=rpm ;;
  *) exit 64 ;;
esac

# Root's own copy first, then the check on that copy. · Önce root'un kendi kopyası, sonra denetim o kopyada.
d=$(mktemp -d /var/tmp/rubychat.XXXXXX)
trap 'rm -rf "$d"' EXIT
y=$d/rubychat.$son
cp -- "$1" "$y"
printf '%s  %s\n' "$2" "$y" | sha256sum -c --quiet - || exit 65

if [ $son = deb ]; then
  [ "$(dpkg-deb -f "$y" Package)" = rubychat ] || exit 65
  # Another update may be running: wait for it instead of failing. · Başka bir güncelleme sürüyor olabilir: hata vermek yerine onu bekle.
  # A new dependency may not be where the old package lists say: read the lists again and retry. · Yeni bir bağımlılık eski paket listelerinin dediği yerde olmayabilir: listeleri yenileyip yeniden dene.
  apt-get install -y -o DPkg::Lock::Timeout=120 "$y" || {
    apt-get update -q -o DPkg::Lock::Timeout=120 || true
    apt-get install -y -o DPkg::Lock::Timeout=120 "$y"
  }
else
  [ "$(rpm -qp --nosignature --qf '%{NAME}' "$y")" = rubychat ] || exit 65
  # The checksum above came from the release itself; the package carries no signature of its own. · Özet sürümün kendisinden geldi; paketin ayrıca imzası yok.
  if command -v dnf >/dev/null; then dnf install -y --nogpgcheck "$y"
  else zypper --non-interactive --no-gpg-checks install --allow-unsigned-rpm "$y"; fi
fi
