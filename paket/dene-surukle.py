#!/usr/bin/env python3
"""A tiny file manager for the tests: a square in the corner of the screen that holds one file, to be dragged with a real mouse (xdotool).
Like every GTK program it also offers the desktop's file transfer portal where there is one; that is the way into a Flatpak.
Denemeler için küçücük bir dosya yöneticisi: ekranın köşesinde, tek dosya tutan ve gerçek fareyle (xdotool) sürüklenen bir kare. Her GTK programı gibi,
varsa masaüstünün dosya aktarma portalını da sunar; Flatpak'ın içine giden yol budur.

    dene-surukle.py <file · dosya> <x> <y>      drops it at that point of the screen · ekranın o noktasına bırakır
"""
import pathlib, subprocess, sys
import gi

gi.require_version("Gdk", "3.0")
gi.require_version("Gtk", "3.0")
from gi.repository import Gdk, GLib, Gtk

dosya, x, y = pathlib.Path(sys.argv[1]).resolve(), int(sys.argv[2]), int(sys.argv[3])
ekran = Gdk.Display.get_default().get_primary_monitor() or Gdk.Display.get_default().get_monitor(0)
g = ekran.get_geometry()
kx, ky = g.width - 80, g.height - 60
p = Gtk.Window(type=Gtk.WindowType.POPUP)
p.set_default_size(70, 50)
p.move(kx, ky)
kutu = Gtk.EventBox()
kutu.add(Gtk.Label(label="dosya"))
kutu.drag_source_set(Gdk.ModifierType.BUTTON1_MASK, [], Gdk.DragAction.COPY)
kutu.drag_source_add_uri_targets()
# GTK4 file managers offer the names as text too. · GTK4 dosya yöneticileri adları yazı olarak da sunar.
kutu.drag_source_add_text_targets()


def ver(_k, _s, veri, _b, _z):
    print("  istenen:", veri.get_target().name(), flush=True)
    if not veri.set_uris([dosya.as_uri()]):
        veri.set_text(str(dosya), -1)


kutu.connect("drag-data-get", ver)
kutu.connect("drag-failed", lambda _k, _s, neden: print("  bırakılamadı:", neden.value_nick, flush=True))
kutu.connect("drag-end", lambda *_: GLib.timeout_add(800, Gtk.main_quit))
p.add(kutu)
p.show_all()
yol = f"mousemove {kx + 20} {ky + 20} sleep 0.4 mousedown 1 sleep 0.2 mousemove {kx + 5} {ky + 5} sleep 0.1 mousemove {kx - 20} {ky - 20} sleep 0.2 mousemove {x} {y} sleep 0.4 mousemove {x + 8} {y + 8} sleep 1.2 mousemove {x} {y} sleep 0.6 mouseup 1"
GLib.timeout_add(500, lambda: subprocess.Popen(["xdotool", *yol.split()]) and False)
GLib.timeout_add(20000, Gtk.main_quit)
Gtk.main()
