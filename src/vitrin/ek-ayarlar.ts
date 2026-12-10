// Showcase ("vitrin") mock error triggers for Task D (settings, room settings, and creation/invite forms).
// Wire into src/vitrin/kur.ts at the top of `isleyici(komut, payload)`:
//   const ayarHata = vitrinAyarlarHataDenetle(komut, arg);
//   if (ayarHata) throw ayarHata;
// Optional for "Add room to space" testing in `kur.ts`:
//   case "eklenebilir_odalar": return vitrinAyarlarEklenebilirOdalar();
//
// Görev D (ayarlar, oda ayarları ve oluşturma/davet formları) için vitrin sahte hata tetikleyicileri.
// src/vitrin/kur.ts içindeki `isleyici(komut, payload)` başında bağlanır:
//   const ayarHata = vitrinAyarlarHataDenetle(komut, arg);
//   if (ayarHata) throw ayarHata;
// İsteğe bağlı olarak "Alana oda ekle" denemesi için `kur.ts` içinde:
//   case "eklenebilir_odalar": return vitrinAyarlarEklenebilirOdalar();

import type { EklenebilirOda, Hata } from "../lib/api/tipler";

function metinHataEsles(metin: string): Hata | null {
  const k = metin.trim().toLocaleLowerCase("tr");
  if (!k) return null;
  if (k.includes("zaman") || k.includes("timeout")) {
    return { tur: "ag", mesaj: "zaman_asimi" };
  }
  if (k.includes("alinmis") || k.includes("alınmış") || k.includes("dolu")) {
    return { tur: "matrix", mesaj: "M_ROOM_IN_USE: Room alias already in use" };
  }
  if (k.includes("yetki") || k.includes("yasak")) {
    return { tur: "matrix", mesaj: "M_FORBIDDEN: Insufficient power level" };
  }
  if (k.includes("limit") || k.includes("429")) {
    return { tur: "matrix", mesaj: "M_LIMIT_EXCEEDED: Too many requests" };
  }
  if (k.includes("bulunamadi") || k.includes("bulunamadı") || k.includes("404")) {
    return { tur: "oda_bulunamadi", mesaj: "M_NOT_FOUND" };
  }
  if (k.includes("cevrimdisi") || k.includes("çevrimdışı") || k.includes("agyok")) {
    return { tur: "ag", mesaj: "network_error" };
  }
  if (k.includes("hata") || k.includes("sunucu")) {
    return { tur: "matrix", mesaj: "500 Internal Server Error" };
  }
  return null;
}

function sorguHatasi(): Hata | null {
  if (typeof location === "undefined") return null;
  const kip = new URLSearchParams(location.search).get("ayarHata");
  if (!kip) return null;
  return metinHataEsles(kip);
}

/**
 * Inspects a showcase IPC command and returns a simulated `Hata` when form input contains trigger keywords
 * (e.g. "hata", "alınmış", "yetki", "zaman", "limit", "bulunamadı", "çevrimdışı") or when `?ayarHata=...` is set.
 * Vitrin IPC komutunu inceler; form girdisinde tetik sözcükleri ("hata", "alınmış", "yetki", "zaman", "limit",
 * "bulunamadı", "çevrimdışı") ya da `?ayarHata=...` varsa taklit bir `Hata` döndürür.
 */
export function vitrinAyarlarHataDenetle(komut: string, arg: Record<string, unknown>): Hata | null {
  // Optional URL-triggered load failure for testing screen-level error states (?vitrin&ayarHata=zaman|ag|yetki|hata).
  // Ekran düzeyinde yükleme hatalarını denemek için isteğe bağlı URL parametresi (?vitrin&ayarHata=zaman|ag|yetki|hata).
  const urlHata = sorguHatasi();
  if (
    urlHata &&
    (komut === "hesap_bilgisi" ||
      komut === "oda_ayarlari" ||
      komut === "oturumlar_listele" ||
      komut === "eklenebilir_odalar" ||
      komut === "alan_icerigi")
  ) {
    return urlHata;
  }

  switch (komut) {
    case "oda_olustur":
    case "profil_ad_ayarla":
    case "cihaz_yeniden_adlandir":
      return metinHataEsles(String(arg.ad ?? ""));
    case "alanda_oda_olustur":
      return metinHataEsles(String(arg.ad ?? "")) ?? metinHataEsles(String(arg.konu ?? ""));
    case "oda_ayarlarini_yaz":
      return metinHataEsles(String(arg.ad ?? "")) ?? metinHataEsles(String(arg.konu ?? ""));
    case "alana_katil":
      return metinHataEsles(String(arg.kimlik ?? ""));
    case "dm_ac":
    case "uye_davet_et":
      return metinHataEsles(String(arg.kullaniciId ?? ""));
    case "kullanici_ara":
      return metinHataEsles(String(arg.sorgu ?? ""));
    case "alana_oda_ekle": {
      const idler = Array.isArray(arg.odaIdler) ? arg.odaIdler.map(String) : [];
      for (const id of idler) {
        const h = metinHataEsles(id);
        if (h) return h;
      }
      return null;
    }
    case "sifre_degistir":
      return metinHataEsles(String(arg.eski ?? "")) ?? metinHataEsles(String(arg.yeni ?? ""));
    case "hesap_kapat":
      return metinHataEsles(String(arg.parola ?? ""));
    default:
      return null;
  }
}

/**
 * Sample rooms for "Add existing rooms to space" in showcase mode: includes a normal room, a room whose id triggers
 * a server error on add, and a room where the user has no admin permission.
 * Vitrin kipinde "Alana oda ekle" için örnek odalar: normal bir oda, eklenirken sunucu hatası döndüren bir oda ve
 * kullanıcının yetkisiz olduğu bir oda içerir.
 */
export function vitrinAyarlarEklenebilirOdalar(): EklenebilirOda[] {
  return [
    {
      id: "!tasarim-ekibi:ornek.org",
      ad: "Tasarım ekibi",
      avatarHarf: "T",
      avatarMxc: null,
      uyeSayisi: 14,
      sifreli: true,
      alan: false,
      yetkili: true,
    },
    {
      id: "!hata-test-odasi:ornek.org",
      ad: "Hata deneme odası",
      avatarHarf: "H",
      avatarMxc: null,
      uyeSayisi: 3,
      sifreli: false,
      alan: false,
      yetkili: true,
    },
    {
      id: "!duyurular-salt:ornek.org",
      ad: "Genel duyurular",
      avatarHarf: "G",
      avatarMxc: null,
      uyeSayisi: 120,
      sifreli: false,
      alan: false,
      yetkili: false,
    },
  ];
}
