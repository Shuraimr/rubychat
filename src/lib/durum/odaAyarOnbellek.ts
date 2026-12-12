// Small per-account in-memory stale-while-revalidate caches for room/space info, settings, notifications, pins and message details.
// Reopening a sheet or screen renders the last known snapshot on frame 0 while a fresh request updates it in the background.
// Oda/alan bilgisi, ayarlar, bildirim modu, sabit mesajlar ve mesaj ayrıntıları için hesap başına küçük bellek SWR önbellekleri.
// Bir sayfa yeniden açılınca son bilinen görüntü 0. karede çizilir; güncel istek arkada yeniler.

import { untrack } from "svelte";
import type { AlanYetkim, EklenebilirOda, OdaAyarlari, OdaBildirimModu, OlayBilgisi, SabitMesaj } from "../api/tipler";
import { oturum } from "./oturum.svelte";

let sahip = "";
const ayarlar = new Map<string, OdaAyarlari>();
const alanYetkileri = new Map<string, AlanYetkim>();
const bildirimler = new Map<string, OdaBildirimModu>();
const sabitler = new Map<string, SabitMesaj[]>();
const olaylar = new Map<string, OlayBilgisi>();
const eklenebilirler = new Map<string, EklenebilirOda[]>();

/** Clears every map automatically whenever the signed-in account changes so nothing leaks across accounts. · Oturum açan hesap değişince tüm önbellekleri kendiliğinden temizler; hesaplar arası veri sızmaz. */
function hesapDenetle() {
  const suan = untrack(() => oturum.ben?.kullaniciId ?? "");
  if (suan === sahip) return;
  sahip = suan;
  ayarlar.clear();
  alanYetkileri.clear();
  bildirimler.clear();
  sabitler.clear();
  olaylar.clear();
  eklenebilirler.clear();
}

function lruYaz<T>(harita: Map<string, T>, anahtar: string, deger: T, sinir: number) {
  hesapDenetle();
  harita.delete(anahtar);
  harita.set(anahtar, deger);
  if (harita.size > sinir) {
    const ilk = harita.keys().next().value;
    if (ilk !== undefined) harita.delete(ilk);
  }
}

export function odaAyarOnbellekOku(odaId: string): OdaAyarlari | null {
  hesapDenetle();
  return ayarlar.get(odaId) ?? null;
}
export function odaAyarOnbellekYaz(odaId: string, deger: OdaAyarlari) {
  lruYaz(ayarlar, odaId, deger, 32);
}

export function alanYetkiOnbellekOku(alanId: string): AlanYetkim | null {
  hesapDenetle();
  return alanYetkileri.get(alanId) ?? null;
}
export function alanYetkiOnbellekYaz(alanId: string, deger: AlanYetkim) {
  lruYaz(alanYetkileri, alanId, deger, 32);
}

export function odaBildirimOnbellekOku(odaId: string): OdaBildirimModu | null {
  hesapDenetle();
  return bildirimler.get(odaId) ?? null;
}
export function odaBildirimOnbellekYaz(odaId: string, deger: OdaBildirimModu) {
  lruYaz(bildirimler, odaId, deger, 32);
}

export function sabitMesajOnbellekOku(odaId: string): SabitMesaj[] | null {
  hesapDenetle();
  return sabitler.get(odaId) ?? null;
}
export function sabitMesajOnbellekYaz(odaId: string, liste: SabitMesaj[]) {
  lruYaz(sabitler, odaId, liste, 24);
}

export function olayBilgisiOnbellekOku(odaId: string, olayId: string): OlayBilgisi | null {
  hesapDenetle();
  return olaylar.get(`${odaId}\u0000${olayId}`) ?? null;
}
export function olayBilgisiOnbellekYaz(odaId: string, olayId: string, detay: OlayBilgisi) {
  lruYaz(olaylar, `${odaId}\u0000${olayId}`, detay, 48);
}

export function eklenebilirOdaOnbellekOku(alanId: string): EklenebilirOda[] | null {
  hesapDenetle();
  return eklenebilirler.get(alanId) ?? null;
}
export function eklenebilirOdaOnbellekYaz(alanId: string, liste: EklenebilirOda[]) {
  lruYaz(eklenebilirler, alanId, liste, 16);
}
