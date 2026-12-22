// Member lists and my permissions, cached per room (members screen, user card and ban dialog share it). The backend does the real checks;
// this only decides what the UI shows (buttons the user may not use are HIDDEN, not disabled).
// Üye listeleri ve kendi yetkilerim, oda başına önbellekli (üyeler ekranı, kullanıcı kartı ve yasaklama penceresi paylaşır). Gerçek denetimi
// arka uç yapar; bu yalnızca arayüzün neyi göstereceğine karar verir (kullanıcının kullanamayacağı düğmeler devre dışı değil GİZLENİR).
import { benimYetkilerim, gucAyarla, mesajlariniSil, uyeCikar, uyeleriListele, uyeYasakla, yasakKaldir } from "../api/komutlar";
import type { BenimYetkilerim, Uye } from "../api/tipler";
import { t } from "../i18n";
import { bildirim } from "./bildirim.svelte";

interface OdaUyeleri {
  liste: Uye[];
  yetki: BenimYetkilerim | null;
  yukleniyor: boolean;
  hata: boolean;
}

class Uyeler {
  // Raw: big rooms hold hundreds/thousands of members and entries are replaced whole per room, so deep proxies are pure cost.
  // Ham: büyük odalar yüzlerce/binlerce üye taşır ve kayıtlar oda başına bütün olarak değişir; derin vekil saf maliyettir.
  odalar = $state.raw<Record<string, OdaUyeleri>>({});

  al(odaId: string): OdaUyeleri {
    return this.odalar[odaId] ?? { liste: [], yetki: null, yukleniyor: false, hata: false };
  }

  async yukle(odaId: string) {
    const eski = this.odalar[odaId] ?? { liste: [], yetki: null, yukleniyor: false, hata: false };
    this.odalar = { ...this.odalar, [odaId]: { ...eski, yukleniyor: true, hata: false } };
    try {
      const [liste, yetki] = await Promise.all([uyeleriListele(odaId), benimYetkilerim(odaId)]);
      this.odalar = { ...this.odalar, [odaId]: { liste, yetki, yukleniyor: false, hata: false } };
    } catch (e) {
      console.error(e);
      this.odalar = { ...this.odalar, [odaId]: { ...eski, yukleniyor: false, hata: true } };
    }
  }

  uye(odaId: string, kullaniciId: string): Uye | undefined {
    return this.odalar[odaId]?.liste.find((u) => u.kullaniciId === kullaniciId);
  }

  // ---- What may I do to this person? (the target must have a LOWER power level than me) · Bu kişiye ne yapabilirim? (hedefin gücü benimkinden DÜŞÜK olmalı) ----
  atabilir(odaId: string, u: Uye): boolean {
    const y = this.odalar[odaId]?.yetki;
    return !!y && y.atabilir && u.uyelik === "join" && u.guc < y.guc;
  }
  yasaklayabilir(odaId: string, u: Uye): boolean {
    const y = this.odalar[odaId]?.yetki;
    return !!y && y.yasaklayabilir && u.uyelik !== "ban" && u.guc < y.guc;
  }
  yasagiKaldirabilir(odaId: string, u: Uye): boolean {
    const y = this.odalar[odaId]?.yetki;
    return !!y && y.yasaklayabilir && u.uyelik === "ban";
  }
  /** Taking an invitation back is removing somebody who is not in yet. · Daveti geri çekmek, henüz girmemiş birini çıkarmaktır. */
  davetiCekebilir(odaId: string, u: Uye): boolean {
    const y = this.odalar[odaId]?.yetki;
    return !!y && y.atabilir && u.uyelik === "invite" && u.guc < y.guc;
  }
  gucDegistirebilir(odaId: string, u: Uye): boolean {
    const y = this.odalar[odaId]?.yetki;
    return !!y && y.gucDegistirebilir && u.uyelik === "join" && u.guc < y.guc;
  }
  /** Below the room's own default AND unable to write. In an announcement room nobody without a role can write: that is not being muted.
   *  Odanın kendi varsayılanının altında VE yazamıyor. Duyuru odasında rolü olmayan kimse yazamaz: bu, susturulmuş olmak değildir. */
  susturulmus(odaId: string, u: Uye): boolean {
    const y = this.odalar[odaId]?.yetki;
    return !!y && u.guc < y.varsayilanGuc && u.guc < y.yazmaEsigi;
  }
  /** Muting takes the right to write from an ordinary member; somebody with a role loses the role first. · Susturmak sıradan üyeden yazma hakkını alır; rolü olan önce rolünü bırakır. */
  susturabilir(odaId: string, u: Uye): boolean {
    const y = this.odalar[odaId]?.yetki;
    return !!y && this.gucDegistirebilir(odaId, u) && y.varsayilanGuc >= y.yazmaEsigi && u.guc <= y.varsayilanGuc;
  }
  async sustur(odaId: string, id: string, deger: boolean) {
    const y = this.odalar[odaId]?.yetki;
    if (y) await this.guc(odaId, id, deger ? Math.min(y.yazmaEsigi, y.varsayilanGuc) - 1 : y.varsayilanGuc);
  }

  async cikar(odaId: string, id: string, sebep?: string) {
    await uyeCikar(odaId, id, sebep);
    await this.yukle(odaId);
  }
  async yasakla(odaId: string, id: string, sebep: string | undefined, mesajlariSil: boolean) {
    await uyeYasakla(odaId, id, sebep);
    bildirim.goster(t(mesajlariSil ? "yasakla.siliniyor" : "yasakla.bitti"), 3000, { tur: "tamam" });
    if (mesajlariSil) void this.#mesajlariniSil(odaId, id);
    await this.yukle(odaId);
  }
  /** Runs behind the closed window: the ban is done, and servers slow a long row of deletions down.
   *  Kapanmış pencerenin arkasında yürür: yasak bitti, sunucular uzun bir silme dizisini yavaşlatır. */
  async #mesajlariniSil(odaId: string, id: string) {
    try {
      const n = await mesajlariniSil(odaId, id);
      bildirim.goster(n > 0 ? t("yasakla.bittiSilinen", { n }) : t("yasakla.bitti"), 3000, { tur: "tamam" });
    } catch (e) {
      bildirim.goster(t("yasakla.silinemedi", { mesaj: (e as { mesaj?: string }).mesaj ?? "" }), 5000, { tur: "hata" });
    }
  }
  async yasagiKaldir(odaId: string, id: string) {
    await yasakKaldir(odaId, id);
    await this.yukle(odaId);
  }
  async guc(odaId: string, id: string, guc: number) {
    await gucAyarla(odaId, id, guc);
    await this.yukle(odaId);
  }
}
export const uyeler = new Uyeler();

/** Role name for a power level · Yetki düzeyi için rol adı */
export const rolAdi = (guc: number): "yonetici" | "moderator" | "uye" => (guc >= 100 ? "yonetici" : guc >= 50 ? "moderator" : "uye");
