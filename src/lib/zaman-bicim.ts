// Small date/time formatting helpers (locale follows the app language). · Küçük tarih/saat biçimleme yardımcıları (yerel ayar uygulama dilini izler).
import { tercihler } from "./durum/tercihler.svelte";
import { t, yerel } from "./i18n";

// Building a formatter costs far more than using it, and `toLocale…String` builds one per call: a room full of messages paid for that at every
// opening. Each kind is built once. · Biçimleyici kurmak kullanmaktan çok daha pahalıdır ve `toLocale…String` her çağrıda yenisini kurar: mesaj
// dolu bir oda bunu her açılışta ödüyordu. Her tür bir kez kurulur.
const kurulu = new Map<string, Intl.DateTimeFormat>();
function bicimle(ms: number, secenek: Intl.DateTimeFormatOptions): string {
  // A formatter keeps the time zone it was born in; the phone may travel · Biçimleyici doğduğu saat diliminde kalır; telefon ise yolculuk edebilir
  const ad = `${new Date(ms).getTimezoneOffset()} ${JSON.stringify(secenek)}`;
  let b = kurulu.get(ad);
  if (!b) kurulu.set(ad, (b = new Intl.DateTimeFormat(yerel, secenek)));
  return b.format(ms);
}

// 24h / 12h follows Görünüm › Saat biçimi · 24 / 12 saat Görünüm › Saat biçimini izler
export const saatYaz = (ms: number): string =>
  bicimle(ms, { hour: "2-digit", minute: "2-digit", hour12: !tercihler.d.saat24 });

/** "Bugün" / "Dün" / "12 Mart" (with year if not this year) · "Bugün" / "Dün" / "12 Mart" (bu yıl değilse yılıyla) */
export function gunEtiketi(ms: number): string {
  const d = new Date(ms);
  const bugun = new Date();
  const dun = new Date();
  dun.setDate(bugun.getDate() - 1);
  if (d.toDateString() === bugun.toDateString()) return t("oda.bugun");
  if (d.toDateString() === dun.toDateString()) return t("oda.dun");
  return bicimle(ms, {
    day: "numeric",
    month: "long",
    year: d.getFullYear() === bugun.getFullYear() ? undefined : "numeric",
  });
}


/** Chat-list time: "şimdi", "14:02", "Dün", weekday (within a week), else "12 Mar". · Sohbet listesi zamanı. */
export function goreliZaman(ms: number | null): string {
  if (!ms) return "";
  const d = new Date(ms);
  const simdi = new Date();
  if (simdi.getTime() - ms < 60_000 && simdi.getTime() >= ms) return t("sohbetler.simdi");
  if (d.toDateString() === simdi.toDateString()) return saatYaz(ms);
  const gunBasi = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const fark = Math.round((gunBasi(simdi) - gunBasi(d)) / 86_400_000);
  if (fark === 1) return t("oda.dun");
  if (fark > 1 && fark < 7) return bicimle(ms, { weekday: "long" });
  return bicimle(ms, { day: "numeric", month: "short", year: d.getFullYear() === simdi.getFullYear() ? undefined : "numeric" });
}

/** 42 → "00:42", 3725 → "1:02:05" */
export function sureYaz(sn: number): string {
  const s = Math.max(0, Math.floor(sn));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const iki = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${iki(m)}:${iki(s % 60)}` : `${iki(m)}:${iki(s % 60)}`;
}
