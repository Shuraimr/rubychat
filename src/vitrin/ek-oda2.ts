// Showcase mock additions for Task A (typing indicators across multiple rooms + 6 readers for "+N" check).
// Wired into `src/vitrin/kur.ts` by the integrator so parallel tasks never collide on `kur.ts`.
// Görev A için vitrin sahte veri eklentileri (birkaç odada "yazıyor" göstergesi + "+N" denemesi için 6 okuyan).
// Paralel görevler `kur.ts` üzerinde çakışmasın diye birleştirici tarafından `kur.ts`'e bağlanır.
import { emit } from "@tauri-apps/api/event";
import type { VitrinVerisi } from "./veri";

const DK = 60_000;

/**
 * Adds sample typing users to several rooms (a 1-person group, a 2-person group and a DM) and populates
 * 6 read receipts on the latest message of the first group so the 4-avatar + "+2" stack is visible in `?vitrin`.
 * Birkaç odaya (1 kişilik grup, 2 kişilik grup ve bir DM) örnek yazıyor verisi ekler ve ilk grubun son
 * mesajına 6 okuyan yazar ki 4 avatar + "+2" yığını `?vitrin` kipinde doğrudan görülebilsin.
 */
export function ekOda2VeriHazirla(veri: VitrinVerisi): void {
  const s = veri.sunucu;
  const kitapId = `!kitap:${s}`;
  const rubychatId = `!rubychat:${s}`;
  const dmAyseId = `!dm-ayse:${s}`;

  veri.yazanlar[kitapId] = [{ id: `@mert:${s}`, ad: "Mert", avatarMxc: null }];
  veri.yazanlar[rubychatId] = [
    { id: `@elif:${s}`, ad: "Elif", avatarMxc: null },
    { id: `@burak:${s}`, ad: "Burak", avatarMxc: null },
  ];
  veri.yazanlar[dmAyseId] = [{ id: `@ayse:${s}`, ad: "Ayşe Demir", avatarMxc: null }];

  // Give the newest message in Book Club 6 readers (4 overlapping avatars + "+2").
  // Kitap kulübünün en yeni mesajına 6 okuyan ver (4 üst üste binen avatar + "+2").
  const ogeler = veri.zamanlar[kitapId];
  const son = ogeler ? [...ogeler].reverse().find((o) => o.olayId && o.tur === "metin") : undefined;
  if (son) {
    const benId = veri.ben.kullaniciId;
    const uyeler = (veri.uyeler[kitapId] ?? []).filter(
      (u) => u.uyelik === "join" && u.kullaniciId !== benId && u.kullaniciId !== son.gonderen,
    );
    son.okuyanlar = uyeler.slice(0, 6).map((u, i) => ({
      id: u.kullaniciId,
      ad: u.ad,
      avatarMxc: u.avatarMxc,
      zaman: son.zaman + (i + 1) * DK + 12_000,
    }));
  }
}

/**
 * Emits `yaziyor-guncellendi` for every showcase room that has typing users so the chat list and headers show them immediately.
 * Yazıyor verisi olan her vitrin odası için `yaziyor-guncellendi` olayını yayınlar; sohbet listesi ve başlıklar hemen gösterir.
 */
export function ekOda2YazanlariYayinla(veri: VitrinVerisi): void {
  const yayinla = () => {
    for (const [odaId, kisiler] of Object.entries(veri.yazanlar)) {
      if (kisiler.length > 0) {
        void emit("yaziyor-guncellendi", { odaId, kisiler });
      }
    }
  };
  queueMicrotask(yayinla);
  // Re-emit once shortly after mount in case `yazanlar.baslat()` subscribes after the first `odalari_al` call.
  // `yazanlar.baslat()` ilk `odalari_al` çağrısından sonra abone olursa diye kısa süre sonra bir kez daha yayınla.
  setTimeout(yayinla, 150);
}
