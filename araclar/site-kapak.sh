#!/bin/sh
# Photographs site/kapak.html as site/kapak-tr.png and kapak-en.png. The dev server must be running; Firefox runs with an empty profile of its own.
# site/kapak.html'in resmini site/kapak-tr.png ve kapak-en.png olarak çeker. Geliştirme sunucusu açık olmalı; Firefox kendi boş profiliyle çalışır.
set -eu
kapi="${1:-1420}"
cd "$(dirname "$0")/../site"
for dil in tr en; do
  profil="$(mktemp -d)"
  timeout 60 firefox --no-remote --profile "$profil" --headless --window-size=1200,630 --screenshot "$PWD/kapak-$dil.png" "http://localhost:$kapi/site/kapak.html?dil=$dil"
  rm -rf "$profil"
done
