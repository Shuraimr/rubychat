// Showcase ("vitrin") helpers for Task C (chat-list sorting, Turkish A–Z collation, null-timestamp bottom rule,
// invites on top, and live incoming/own message bumping via `odalar-fark`).
// Wire into `src/vitrin/kur.ts`:
//   1. After `vitrinVerisiOlustur()`: `ekListeVeriHazirla(veri);`
//   2. Inside `odalariYayinla()` (or after `mesaj_gonder`): `ekListeOdaSirala(veri);`
//   3. Inside `vitrinKur()` after listeners are ready: `ekListeCanliBaslat(veri, (f) => void emit("odalar-fark", f));`
//
// Görev C için vitrin yardımcıları (sohbet listesi sıralama, Türkçe A–Z harf sırası, zaman damgasız odanın altta kalması,
// davetlerin üstte kalması ve `odalar-fark` ile yeni gelen / kendi mesajımızda odanın üste çıkması).
// `src/vitrin/kur.ts` içine bağlanır.
import type { OdaListeFarki, OdaOzeti } from "../lib/api/tipler";
import { odaSirala, odalar, type Siralama } from "../lib/durum/odalar.svelte";
import { SIRADAN_ODA, type VitrinVerisi } from "./veri";

const SAAT = 60 * 60_000;

function sorguParam(): URLSearchParams | null {
  if (typeof location === "undefined") return null;
  return new URLSearchParams(location.search);
}

/**
 * Sorts `veri.odalar` in canonical newest-first order (matching Rust's `odalar::sirala`).
 * `veri.odalar` dizisini kurallı en yeni önce sırasında (Rust `odalar::sirala` ile aynı) sıralar.
 */
export function ekListeOdaSirala(veri: VitrinVerisi): void {
  veri.odalar.sort((a, b) => odaSirala(a, b, "son"));
}

/**
 * Adds extra rooms when `?liste` (or `?siralama`) is present in the URL so every sorting edge case can be tried:
 * Turkish diacritics (Ç/İ/Ö/Ş/Ü), unread vs read, pinned, canonical-alias fallback, an empty joined room (`sonZaman: null` → bottom),
 * and a pending invite (`davet: true` → always top). Leaves the default `?vitrin` screenshot dataset untouched.
 * URL'de `?liste` (veya `?siralama`) varsa tüm sıralama uç durumlarını denemek için ek odalar ekler:
 * Türkçe harfler (Ç/İ/Ö/Ş/Ü), okunmamış/okunmuş, sabitli, takma ad yedeği, boş katılınmış oda (`sonZaman: null` → en alt)
 * ve bekleyen davet (`davet: true` → her sırada en üst). Varsayılan `?vitrin` ekran görüntüsü verisine dokunmaz.
 */
export function ekListeVeriHazirla(veri: VitrinVerisi): void {
  const p = sorguParam();
  if (!p || (!p.has("liste") && !p.has("siralama"))) return;

  const simdi = Date.now();
  const sunucu = veri.sunucu;
  const ekler: OdaOzeti[] = [
    {
      ...SIRADAN_ODA,
      id: `!cay-saati:${sunucu}`,
      takmaAd: `#cay-saati:${sunucu}`,
      ad: "Çay saati",
      avatarHarf: "Ç",
      avatarMxc: null,
      sonMesaj: "Demlik hazır, 16:30'da balkondayız",
      sonGonderen: "Dr. Selin Aksoy",
      sonZaman: simdi - 2 * SAAT,
      okunmamis: 2,
      bahsedilme: 0,
      sifreli: false,
      dm: false,
      davet: false,
      alan: false,
      sabit: false,
    },
    {
      ...SIRADAN_ODA,
      id: `!izmir:${sunucu}`,
      takmaAd: null,
      ad: "İzmir buluşması",
      avatarHarf: "İ",
      avatarMxc: null,
      sonMesaj: "Kordon tarafında buluşalım mı?",
      sonBenden: true,
      sonDurum: "hata",
      sonZaman: simdi - 5 * SAAT,
      okunmamis: 0,
      bahsedilme: 0,
      sifreli: true,
      dm: false,
      davet: false,
      alan: false,
      sabit: false,
    },
    {
      ...SIRADAN_ODA,
      id: `!ozgur:${sunucu}`,
      takmaAd: `#ozgur-yazilim:${sunucu}`,
      ad: "Özgür yazılım",
      avatarHarf: "Ö",
      avatarMxc: null,
      sonMesaj: "Yeni sürüm derlemesi tamamlandı",
      sonGonderen: "Mert",
      sessiz: true,
      sonZaman: simdi - 8 * SAAT,
      okunmamis: 4,
      bahsedilme: 1,
      sifreli: false,
      dm: false,
      davet: false,
      alan: false,
      sabit: false,
    },
    {
      ...SIRADAN_ODA,
      id: `!sehir:${sunucu}`,
      takmaAd: null,
      ad: "Şehir yürüyüşü",
      avatarHarf: "Ş",
      avatarMxc: null,
      sonMesaj: "Cumartesi rotası paylaşıldı",
      sonBenden: true,
      sonDurum: "gonderiliyor",
      sonZaman: simdi - 30 * SAAT,
      okunmamis: 0,
      bahsedilme: 0,
      sifreli: false,
      dm: false,
      davet: false,
      alan: false,
      sabit: false,
    },
    {
      ...SIRADAN_ODA,
      id: `!uretim:${sunucu}`,
      takmaAd: null,
      ad: "Üretim notları",
      avatarHarf: "Ü",
      avatarMxc: null,
      sonMesaj: "Kontrol listesi güncel",
      sonZaman: simdi - 48 * SAAT,
      okunmamis: 0,
      bahsedilme: 0,
      sifreli: true,
      dm: false,
      davet: false,
      alan: false,
      sabit: true,
    },
    {
      ...SIRADAN_ODA,
      id: `!bos-oda:${sunucu}`,
      takmaAd: null,
      ad: "Yeni boş oda",
      avatarHarf: "Y",
      avatarMxc: null,
      sonMesaj: null,
      sonZaman: null,
      okunmamis: 0,
      bahsedilme: 0,
      sifreli: true,
      dm: false,
      davet: false,
      alan: false,
      sabit: false,
    },
    {
      ...SIRADAN_ODA,
      id: `!davet-tasarim:${sunucu}`,
      takmaAd: `#tasarim-kulubu:${sunucu}`,
      ad: "Tasarım kulübü",
      avatarHarf: "T",
      avatarMxc: null,
      sonMesaj: null,
      sonZaman: null,
      okunmamis: 0,
      bahsedilme: 0,
      sifreli: false,
      dm: false,
      davet: true,
      alan: false,
      sabit: false,
    },
  ];

  const mevcut = new Set(veri.odalar.map((o) => o.id));
  for (const o of ekler) {
    if (!mevcut.has(o.id)) veri.odalar.push(o);
  }
  ekListeOdaSirala(veri);
}

/**
 * Simulates a new message arriving in an existing room (defaults to the oldest non-pinned joined chat at the bottom)
 * and returns the incremental `OdaListeFarki` delta so callers can emit `"odalar-fark"` and watch it jump to the top.
 * Var olan bir odaya (varsayılan: en alttaki sabitli olmayan katılınmış sohbet) yeni mesaj gelmesini taklit eder ve
 * çağıranın `"odalar-fark"` yayınlayabilmesi için artımlı `OdaListeFarki` farkını döndürür.
 */
export function ekListeMesajGeldi(
  veri: VitrinVerisi,
  odaId?: string,
  metin = "Yeni mesaj geldi — bu sohbet hemen en üste çıkmalı!",
  kendi = false,
): OdaListeFarki | null {
  const adaylar = veri.odalar.filter((o) => !o.davet && !o.alan);
  const hedef =
    (odaId ? adaylar.find((o) => o.id === odaId) : undefined) ??
    adaylar
      .filter((o) => !o.sabit)
      .sort((a, b) => (a.sonZaman ?? 0) - (b.sonZaman ?? 0))[0];
  if (!hedef) return null;

  const simdi = Date.now();
  const guncel: OdaOzeti = {
    ...hedef,
    sonMesaj: metin,
    sonBenden: kendi,
    sonGonderen: kendi || hedef.dm ? null : "Mert",
    sonZaman: simdi,
    okunmamis: kendi ? hedef.okunmamis : hedef.okunmamis + 1,
  };
  const i = veri.odalar.findIndex((o) => o.id === hedef.id);
  if (i >= 0) veri.odalar[i] = guncel;
  ekListeOdaSirala(veri);
  return { guncellenen: [guncel], silinen: [] };
}

/**
 * Wires dev-console helpers (`window.__vitrinListe`) and, when `?liste=canli` is set, triggers one simulated incoming
 * `"odalar-fark"` message on the bottom chat after 2.5 s so reordering can be observed live.
 * Geliştirici konsolu yardımcılarını (`window.__vitrinListe`) bağlar; `?liste=canli` varsa 2,5 sn sonra en alttaki sohbete
 * taklit bir `"odalar-fark"` mesajı yollayarak sıranın canlı güncellenmesini gösterir.
 */
export function ekListeCanliBaslat(veri: VitrinVerisi, emitFark: (fark: OdaListeFarki) => void): () => void {
  const p = sorguParam();
  if (typeof window !== "undefined") {
    (window as unknown as Record<string, unknown>).__vitrinListe = {
      mesajGeldi: (odaId?: string, metin?: string) => {
        const f = ekListeMesajGeldi(veri, odaId, metin, false);
        if (f) emitFark(f);
        return f;
      },
      kendiMesajim: (odaId?: string, metin = "Az önce gönderdiğim mesaj") => {
        const f = ekListeMesajGeldi(veri, odaId, metin, true);
        if (f) emitFark(f);
        return f;
      },
      siralamaSec: (kip: Siralama) => odalar.siralamaYaz(kip),
    };
  }
  if (p?.get("liste") !== "canli") return () => {};
  const z = setTimeout(() => {
    const f = ekListeMesajGeldi(veri);
    if (f) emitFark(f);
  }, 2500);
  return () => clearTimeout(z);
}
