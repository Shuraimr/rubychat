// Finding a person by name, username or full Matrix id: "New chat" and "Invite" share it. The server's directory is asked while one types.
// A complete id (or a bare username on my own server) is always offered as well, because many servers keep people out of the directory.
// Ada, kullanıcı adına ya da tam Matrix kimliğine göre kişi bulma: "Yeni sohbet" ve "Davet et" paylaşır. Yazdıkça sunucunun dizini aranır.
// Tam kimlik (ya da kendi sunucumda düz kullanıcı adı) ayrıca hep önerilir; birçok sunucu kişileri dizinde göstermez.
import { kullaniciAra } from "../api/komutlar";
import type { BulunanKisi } from "../api/tipler";
import { hataCoz, zamanAsimli, type FormHata } from "../bilesenler/BosDurum.svelte";
import { odalar } from "./odalar.svelte";
import { oturum } from "./oturum.svelte";

const KIMLIK = /^@[^:\s]+:[^\s]+$/;
const DUZ_AD = /^@?[a-z0-9._=\-/+]+$/i;

/** What a person is called when only the id is known · Yalnızca kimliği bilinen kişiye ne denir */
export const kimlikAdi = (kimlik: string) => kimlik.replace(/^@/, "").split(":")[0];

/** People I already talk to, latest chat first; two chats with one person count once · Zaten konuştuğum kişiler, en son konuşulan önce; aynı kişiyle iki sohbet bir kez sayılır */
export function konustuklarim(): BulunanKisi[] {
  const kisiler = new Map<string, BulunanKisi>();
  for (const o of odalar.liste) {
    if (o.dm && o.dmKisi && !o.davet && !kisiler.has(o.dmKisi)) kisiler.set(o.dmKisi, { kullaniciId: o.dmKisi, ad: o.ad, avatarMxc: o.avatarMxc });
  }
  return [...kisiler.values()];
}

/** Create it while a component is being set up: the search stops with the component. · Bileşen kurulurken oluştur: arama bileşenle birlikte durur. */
export class KisiArama {
  sorgu = $state("");
  sonuclar = $state.raw<BulunanKisi[]>([]);
  araniyor = $state(false);
  /** Nothing to show after 400 ms: time for placeholder rows · 400 ms sonra hâlâ gösterecek bir şey yok: yer tutucu satırların sırası */
  iskelet = $state(false);
  hata = $state<FormHata | null>(null);
  #tetik = $state(0);

  /** The typed text means myself · Yazılan benim */
  kendim = $derived.by(() => {
    const s = this.sorgu.trim().toLowerCase();
    const ben = oturum.ben?.kullaniciId.toLowerCase();
    if (!s || !ben) return false;
    return s === ben || s.replace(/^@/, "") === kimlikAdi(ben);
  });
  /** The id that the typed text stands for, if it can be one · Yazılanın karşılık geldiği kimlik, olabiliyorsa */
  dogrudan = $derived.by(() => {
    const s = this.sorgu.trim();
    if (this.kendim) return null;
    if (KIMLIK.test(s)) return s;
    const sunucu = oturum.ben?.kullaniciId.split(":").slice(1).join(":");
    return sunucu && DUZ_AD.test(s) ? `@${s.replace(/^@/, "").toLowerCase()}:${sunucu}` : null;
  });
  /** …and the directory did not find that person itself · …ve dizin o kişiyi kendisi bulmamış */
  dogrudanSatir = $derived(this.dogrudan && !this.sonuclar.some((k) => k.kullaniciId.toLowerCase() === this.dogrudan!.toLowerCase()) ? this.dogrudan : null);
  bulunamadi = $derived(this.sorgu.trim().length >= 2 && !this.araniyor && !this.hata && !this.kendim && this.sonuclar.length === 0 && !this.dogrudan);

  constructor() {
    $effect(() => {
      void this.#tetik;
      const s = this.sorgu.trim();
      this.hata = null;
      this.iskelet = false;
      if (s.length < 2) {
        this.sonuclar = [];
        this.araniyor = false;
        return;
      }
      this.araniyor = true;
      // A late answer must not refill a box that has moved on. · Geç gelen yanıt, çoktan değişmiş kutuyu doldurmamalı.
      let guncel = true;
      const iskeletZ = setTimeout(() => (this.iskelet = true), 400);
      const z = setTimeout(async () => {
        try {
          const r = await zamanAsimli(kullaniciAra(s), 15_000);
          if (guncel) this.sonuclar = r.filter((k) => k.kullaniciId !== oturum.ben?.kullaniciId);
        } catch (e) {
          if (guncel) {
            this.sonuclar = [];
            this.hata = hataCoz(e);
          }
        } finally {
          if (guncel) {
            clearTimeout(iskeletZ);
            this.araniyor = false;
            this.iskelet = false;
          }
        }
      }, 300);
      return () => {
        guncel = false;
        clearTimeout(z);
        clearTimeout(iskeletZ);
      };
    });
  }

  yeniden = () => void this.#tetik++;
}
