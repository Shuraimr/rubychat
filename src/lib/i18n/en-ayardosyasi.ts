// Settings file (config.toml) · Ayar dosyası (config.toml)
import type { trAyarDosyasi } from "./tr-ayardosyasi";

export const enAyarDosyasi: Record<keyof typeof trAyarDosyasi, string> = {
  "ayarDosyasi.baslik": "Settings file",
  "ayarDosyasi.yokAlt": "Keep your settings, theme and shortcuts in config.toml. Saving it applies them at once.",
  "ayarDosyasi.olustur": "Create",
  "ayarDosyasi.goster": "Open folder",
  "ayarDosyasi.sayi": "Settings coming from it: {n}.",
  "ayarDosyasi.sifir": "No line is switched on yet. Delete the # in front of one and save.",
  "ayarDosyasi.okunamadi": "The file could not be read. The settings last read from it still apply.",
  "ayarDosyasi.kilitli": "This setting comes from config.toml (line {satir}).",
  "ayarDosyasi.satir": "line {n}",
  "ayarDosyasi.hataFazla": "More mistakes in it: {n}.",
  "ayarDosyasi.hata.yazim": "This line could not be read.",
  "ayarDosyasi.hata.tirnak": "Text goes in quotes: \"dark\".",
  "ayarDosyasi.hata.yok": "This notation is not used in the settings file.",
  "ayarDosyasi.hata.tekrar": "{ad} is already set above.",
  "ayarDosyasi.hata.bilinmeyen": "There is no setting called {ad}.",
  "ayarDosyasi.hata.deger": "{ad} can be one of: {olur}.",
  "ayarDosyasi.hata.sayi": "{ad} has to be a number in this range: {olur}.",
  "ayarDosyasi.hata.evet": "{ad} is either true or false, without quotes.",
  "ayarDosyasi.hata.temaYok": "No theme has this name. There are: {olur}.",
  "ayarDosyasi.hata.cizim": "“{ad}” must be a drawing path: letters and numbers, at most 6000 characters.",
  "ayarDosyasi.hata.renk": "A colour is written like \"#A7C080\".",
  "ayarDosyasi.hata.tus": "A shortcut is written like \"Ctrl+K\", \"Alt+K\" or \"F5\".",
  "ayarDosyasi.hata.ayniTus": "{olur} is already used for something else above.",
  "ayarDosyasi.hata.koruma": "{ad} protects you; the file cannot loosen it. If you want to, change it in the app's settings first.",
  "ayarDosyasi.ornekBas":
    "rubychat settings file. Saving it applies it at once.\nTo set something here, delete the # in front of its line.\nWhat is written here goes before what you chose in the app; delete the line and your own choice is back.\nThe file can make privacy settings stricter, not looser; that is done in the app's settings.\nDo not write passwords or keys here: this file is not encrypted.",
};
