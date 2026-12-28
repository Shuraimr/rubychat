#!/usr/bin/env bash
# Prepares what paket/dene-masaustu.mjs needs on an Ubuntu machine: a screen, sound without a sound card, a keyring, a file manager that only
# writes down what it was asked to show, and sample films. Needs xdotool. The server is started before (paket/dene-sunucu.sh).
# paket/dene-masaustu.mjs'nin Ubuntu makinesinde gerektirdiklerini hazırlar: ekran, ses kartsız ses, anahtarlık, kendisinden ne göstermesi istendiğini
# yalnızca yazan bir dosya yöneticisi ve örnek filmler. xdotool ister. Sunucu önceden açılır (paket/dene-sunucu.sh).
#
#   paket/dene-masaustu.sh <program> <folder for pictures · görüntü klasörü> <server · sunucu>
set -euo pipefail
cd "$(dirname "$0")/.."
PROGRAM="$(realpath "$1")"; CIKTI="$(mkdir -p "$2" && cd "$2" && pwd)"; SUNUCU="$3"
if [ -z "${DENEME_ICERIDE:-}" ]; then
  EV="$(mktemp -d)"
  export DENEME_ICERIDE=1 HOME="$EV" XDG_CONFIG_HOME="$EV/ayar" XDG_DATA_HOME="$EV/veri" XDG_CACHE_HOME="$EV/onbellek" XDG_RUNTIME_DIR="$EV/calisma"
  export DENEME_DOSYA_YONETICISI="$EV/gosterilen" GDK_BACKEND=x11 LIBGL_ALWAYS_SOFTWARE=1 NO_AT_BRIDGE=1
  mkdir -p -m 700 "$XDG_CONFIG_HOME" "$XDG_DATA_HOME" "$XDG_CACHE_HOME" "$XDG_RUNTIME_DIR"
  exec xvfb-run -a -s "-screen 0 1280x860x24" dbus-run-session -- "$0" "$PROGRAM" "$CIKTI" "$SUNUCU"
fi
echo -n deneme | gnome-keyring-daemon --unlock --components=secrets > /dev/null
pulseaudio --start --exit-idle-time=-1 && pactl load-module module-null-sink > /dev/null
python3 - <<'P' &
import os
from gi.repository import Gio, GLib
XML = '<node><interface name="org.freedesktop.FileManager1"><method name="ShowItems"><arg type="as" direction="in"/><arg type="s" direction="in"/></method></interface></node>'
def cagri(b, g, y, a, m, p, d):
    open(os.environ["DENEME_DOSYA_YONETICISI"], "a").write("\n".join(p.unpack()[0]) + "\n"); d.return_value(None)
yol = Gio.bus_get_sync(Gio.BusType.SESSION)
yol.register_object("/org/freedesktop/FileManager1", Gio.DBusNodeInfo.new_for_xml(XML).interfaces[0], cagri)
Gio.bus_own_name_on_connection(yol, "org.freedesktop.FileManager1", 0, None, None)
GLib.MainLoop().run()
P
O="$HOME/ornek"; mkdir -p "$O"
ses=(-f lavfi -i "sine=frequency=440:duration=20")
ffmpeg -v error -f lavfi -i "testsrc2=size=640x360:rate=25:duration=20" "${ses[@]}" -pix_fmt yuv420p -c:v libx264 -c:a aac -shortest "$O/film.mp4"
ffmpeg -v error "${ses[@]}" -c:a libopus "$O/ses.ogg"
ffmpeg -v error "${ses[@]}" -c:a libmp3lame "$O/ses.mp3"
echo "Perşembe 19.00, kitap kulübü" > "$O/not.txt"
node paket/dene-masaustu.mjs "$PROGRAM" "$CIKTI" "$O" "$SUNUCU"
