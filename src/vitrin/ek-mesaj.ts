// Showcase mock additions for Task A (message info, read receipts with timestamps).
// Wired into `src/vitrin/kur.ts` by the integrator so parallel tasks never collide on `kur.ts`.
// Görev A için vitrin sahte veri eklentileri (mesaj bilgisi, zaman damgalı okundu bilgisi).
// Paralel görevler `kur.ts` üzerinde çakışmasın diye birleştirici tarafından bağlanır.
import type { OlayBilgisi, OkuyanKisi, ZamanOgesi } from "../lib/api/tipler";
import type { VitrinVerisi } from "./veri";

const DK = 60_000;

/**
 * Populates realistic read receipts on the latest messages of showcase rooms (both group and DM)
 * so `OkuyanAvatarlar`, `OkuyanListesi` and `MesajBilgisi` can be inspected in `?vitrin`.
 * Vitrin odalarının son mesajlarına (hem grup hem DM) gerçekçi okundu bilgileri ekler;
 * böylece `OkuyanAvatarlar`, `OkuyanListesi` ve `MesajBilgisi` `?vitrin` kipinde denenebilir.
 */
export function ekMesajVeriHazirla(veri: VitrinVerisi): void {
  const benId = veri.ben.kullaniciId;
  for (const [odaId, ogeler] of Object.entries(veri.zamanlar)) {
    const uyeler = (veri.uyeler[odaId] ?? []).filter((u) => u.uyelik === "join" && u.kullaniciId !== benId);
    const son = [...ogeler].reverse().find((o) => o.olayId && o.tur === "metin");
    if (!son || son.okuyanlar.length > 0) continue;

    const bilgi = veri.bilgiler[odaId];
    if (bilgi?.karsiKullanici) {
      // DM: if the newest message is mine, the other person has read it. · DM: son mesaj benimse karşı kişi okumuştur.
      if (son.kendi) {
        son.okuyanlar = [{ id: bilgi.karsiKullanici, ad: bilgi.ad, avatarMxc: bilgi.avatarMxc, zaman: son.zaman + DK + 18_000 }];
      }
      continue;
    }

    // Group: 2–3 members other than the sender have read the newest message.
    // Grup: gönderen dışındaki 2–3 üye en yeni mesajı okumuş görünür.
    const adaylar = uyeler.filter((u) => u.kullaniciId !== son.gonderen).slice(0, 3);
    son.okuyanlar = adaylar.map((u, i) => ({
      id: u.kullaniciId,
      ad: u.ad,
      avatarMxc: u.avatarMxc,
      zaman: son.zaman + (i + 1) * DK + 18_000,
    }));
  }
}

/**
 * Handles the `olay_bilgisi` Tauri command in showcase mode.
 * Vitrin kipinde `olay_bilgisi` Tauri komutunu yanıtlar.
 */
export function ekMesajOlayBilgisi(veri: VitrinVerisi, odaId: string, olayId: string): OlayBilgisi | null {
  const ogeler: ZamanOgesi[] = veri.zamanlar[odaId] ?? [];
  const oge = ogeler.find((o) => o.olayId === olayId);
  if (!oge) return null;

  const bilgi = veri.bilgiler[odaId];
  const sifreli = bilgi?.sifreli ?? false;
  const benId = veri.ben.kullaniciId;

  // Build readers with staggered realistic read timestamps after the message's sent time.
  // Mesaj gönderim zamanından sonra kademeli gerçekçi okuma saatleriyle okuyan listesi kur.
  let hamOkuyanlar = oge.okuyanlar.filter((k) => k.id !== oge.gonderen && k.id !== benId);
  if (hamOkuyanlar.length === 0 && bilgi && !bilgi.karsiKullanici) {
    const uyeler = (veri.uyeler[odaId] ?? []).filter(
      (u) => u.uyelik === "join" && u.kullaniciId !== benId && u.kullaniciId !== oge.gonderen,
    );
    hamOkuyanlar = uyeler.slice(0, 3).map((u, i) => ({
      id: u.kullaniciId,
      ad: u.ad,
      avatarMxc: u.avatarMxc,
      zaman: oge.zaman + (i + 1) * DK + 18_000,
    }));
  }
  const okuyanlar: OkuyanKisi[] = hamOkuyanlar.map((k, i) => ({
    id: k.id,
    ad: k.ad,
    avatarMxc: k.avatarMxc,
    zaman: k.zaman ?? oge.zaman + (i + 1) * DK + 18_000,
  }));

  const matrixTuru =
    oge.tur === "cikartma"
      ? "m.sticker"
      : oge.tur === "anket"
        ? "org.matrix.msc3381.poll.start"
        : oge.tur === "arama"
          ? "m.call.invite"
          : oge.tur === "sifre_cozulemedi"
            ? "m.room.encrypted"
            : "m.room.message";

  return {
    olayId,
    gonderen: oge.gonderen,
    gonderenAd: oge.gonderenAd,
    gonderenAvatarMxc: oge.gonderenAvatarMxc,
    zaman: oge.zaman,
    duzenlendi: oge.duzenlendi,
    sonDuzenlemeZamani: oge.duzenlendi ? oge.zaman + 2 * DK : null,
    sifreli,
    cihazDogrulama: !sifreli
      ? "sifresiz"
      : oge.tur === "sifre_cozulemedi"
        ? "bilinmiyor"
        : oge.kendi
          ? "dogrulandi"
          : "dogrulandi",
    cihazId: sifreli ? (oge.kendi ? veri.ben.cihazId : "RUBYDEMO9") : null,
    algoritma: sifreli ? "m.megolm.v1.aes-sha2" : null,
    mesajTuru: oge.tur,
    matrixTuru,
    dosyaAdi: oge.medya?.dosyaAdi ?? null,
    boyut: oge.medya?.boyut ?? null,
    genislik: oge.medya?.genislik ?? null,
    yukseklik: oge.medya?.yukseklik ?? null,
    sureMs: oge.medya?.sureMs ?? null,
    mime: oge.medya?.mime ?? null,
    yanit: oge.yanit,
    okuyanlar,
  };
}
