#!/usr/bin/env bash
# The name under which compiled dependencies are kept between runs: it changes only when they would have to be compiled again. Our own version
# number is left out, or every release would throw them all away.
# Derlenmiş bağımlılıkların çalışmalar arasında saklandığı ad: yalnızca yeniden derlenmeleri gerekeceğinde değişir. Kendi sürüm numaramız
# sayılmaz; yoksa her sürüm hepsini çöpe atardı.
#
#   araclar/onbellek-anahtari.sh <name · ad>
set -euo pipefail
cd "$(dirname "$0")/.."
surumsuz() { tr -d '\r' < "$1" | sed -e '/^name = "rubychat"$/{' -e 'n' -e '/^version = /d' -e '}'; }
# Everything but the APK is compiled by the runner's own Rust; the APK's comes with flake.lock. · APK dışındakileri makinenin Rust'ı derler; APK'ninki flake.lock ile gelir.
ozet=$({
  surumsuz src-tauri/Cargo.lock
  surumsuz src-tauri/Cargo.toml
  git -c safe.directory='*' ls-files -s motor
  if [ "$1" = apk ]; then git -c safe.directory='*' ls-files -s flake.lock flake.nix; else rustc -V; fi
} | sha256sum | cut -c1-32)
echo "anahtar=$1-$ozet"
