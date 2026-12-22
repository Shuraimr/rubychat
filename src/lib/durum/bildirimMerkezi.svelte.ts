// Notification center store (bell): keeps up to 50 newest-first items across messages, mentions, invites, updates and setup checks.
// Persisted in localStorage (wrapped in try/catch) and wiped on sign-out so another account never sees the previous one's alerts.
// A notice must not outlive its cause: a chat that was read, an invite that was answered, an update that is installed (the `…Esle` methods).
// Bildirim merkezi deposu (zil): mesaj, bahsetme, davet, güncelleme ve kurulum öğelerini en yeni üstte en çok 50 adet tutar.
// localStorage'da saklanır (try/catch ile) ve oturum kapanınca silinir; başka hesap öncekinin bildirimlerini görmez.
// Bildirim nedeninden uzun yaşamamalı: okunan sohbet, yanıtlanan davet, kurulan güncelleme (`…Esle` yöntemleri).
import type { Istekler, OdaOzeti } from "../api/tipler";
import { t } from "../i18n";
import { surumSirala } from "../surum";

export type BildirimMerkeziTuru = "mesaj" | "bahsetme" | "davet" | "guncelleme" | "kurulum";

export interface BildirimOgesi {
  id: string;
  tur: BildirimMerkeziTuru;
  baslik: string;
  metin: string;
  zaman: number;
  odaId?: string;
  avatarMxc?: string | null;
  harf?: string;
  okundu: boolean;
  /** Optional small context line (e.g. room name) · İsteğe bağlı küçük bağlam satırı (ör. oda adı) */
  baglam?: string;
  /** Yellow warning tint for setup report items · Kurulum raporu öğeleri için sarı uyarı tonu */
  uyari?: boolean;
  /** Version tag for update items · Güncelleme öğeleri için sürüm etiketi */
  surum?: string;
  /** That version is the one running now · O sürüm, şu an çalışan sürüm */
  kurulu?: boolean;
  /** Messages behind a chat's one row · Bir sohbetin tek satırının ardındaki mesajlar */
  sayi?: number;
}

export type YeniBildirimOgesi = Omit<BildirimOgesi, "id" | "zaman" | "okundu"> & {
  id?: string;
  zaman?: number;
  okundu?: boolean;
};

const ANAHTAR = "rubychat.bildirimMerkezi";
const MAKS = 50;
const TURLER = new Set<BildirimMerkeziTuru>(["mesaj", "bahsetme", "davet", "guncelleme", "kurulum"]);
const sohbetMi = (o: { tur: BildirimMerkeziTuru }) => o.tur === "mesaj" || o.tur === "bahsetme";

function oku(): BildirimOgesi[] {
  try {
    const ham = JSON.parse(localStorage.getItem(ANAHTAR) ?? "[]") as unknown;
    if (!Array.isArray(ham)) return [];
    const sonuc: BildirimOgesi[] = [];
    const sohbetler = new Set<string>();
    for (const x of ham) {
      if (!x || typeof x !== "object") continue;
      const o = x as Record<string, unknown>;
      if (typeof o.id !== "string" || !TURLER.has(o.tur as BildirimMerkeziTuru)) continue;
      if (typeof o.baslik !== "string" || typeof o.metin !== "string" || typeof o.zaman !== "number") continue;
      const tur = o.tur as BildirimMerkeziTuru;
      const sohbet = sohbetMi({ tur });
      // Older versions kept a row per message. · Eski sürümler her mesaja bir satır tutuyordu.
      if (sohbet && (typeof o.odaId !== "string" || sohbetler.has(o.odaId))) continue;
      if (sohbet) sohbetler.add(o.odaId as string);
      sonuc.push({
        id: o.id,
        tur,
        baslik: o.baslik,
        metin: sohbet ? "" : o.metin,
        zaman: o.zaman,
        odaId: typeof o.odaId === "string" ? o.odaId : undefined,
        avatarMxc: typeof o.avatarMxc === "string" || o.avatarMxc === null ? o.avatarMxc : undefined,
        harf: typeof o.harf === "string" ? o.harf : undefined,
        okundu: Boolean(o.okundu),
        baglam: typeof o.baglam === "string" ? o.baglam : undefined,
        uyari: typeof o.uyari === "boolean" ? o.uyari : undefined,
        surum: typeof o.surum === "string" ? o.surum : undefined,
        kurulu: o.kurulu === true ? true : undefined,
        sayi: typeof o.sayi === "number" ? o.sayi : undefined,
      });
      if (sonuc.length >= MAKS) break;
    }
    return sonuc;
  } catch {
    return [];
  }
}

class BildirimMerkezi {
  // Raw: always replaced as a whole array, avoiding deep proxies over up to 50 notification entries.
  // Ham: her zaman bütün dizi olarak değiştirilir; 50 bildirime kadar derin vekil maliyeti önlenir.
  ogeler = $state.raw<BildirimOgesi[]>(oku());
  /** Panel open state (phone AltSayfa / desktop popover) · Panelin açık olma durumu (telefonda AltSayfa / masaüstünde açılır panel) */
  acik = $state(false);
  /** Trigger element that opened the panel (used to anchor desktop popover and restore focus) · Paneli açan düğme (masaüstü konumlandırma ve odağı geri vermek için) */
  tetik = $state<HTMLElement | null>(null);
  #sayac = 0;
  /** Chats with something unread at the last look; null = not looked yet · Son bakışta okunmamışı olan sohbetler; null = henüz bakılmadı */
  #okunmamisti: Set<string> | null = null;

  constructor() {
    // Rewritten at once: older versions left message texts in there. · Hemen yeniden yazılır: eski sürümler mesaj metinlerini orada bırakmıştı.
    if (this.ogeler.length > 0) this.#sakla();
  }

  okunmamis = $derived(this.ogeler.reduce((n, o) => n + (o.okundu ? 0 : 1), 0));

  /** Without the message texts: the Matrix store on disk is encrypted, this browser storage is not. · Mesaj metinleri olmadan: diskteki Matrix deposu şifreli, bu tarayıcı deposu değil. */
  #sakla() {
    try {
      localStorage.setItem(ANAHTAR, JSON.stringify(this.ogeler.map((o) => (sohbetMi(o) ? { ...o, metin: "" } : o))));
    } catch {
      /* blocked or full storage: keep working in memory · depo engelli ya da dolu: bellekte çalışmayı sürdür */
    }
  }

  /** Prepends an item (deduplicated when `id` is given) and trims to 50. · Bir öğeyi başa ekler (`id` verildiyse yinelemez) ve 50 ile sınırlar. */
  ekle(girdi: YeniBildirimOgesi): string {
    const id = girdi.id ?? `${girdi.tur}:${Date.now()}:${++this.#sayac}`;
    if (girdi.id && this.ogeler.some((o) => o.id === id)) return id;
    const oge: BildirimOgesi = {
      ...girdi,
      id,
      zaman: girdi.zaman ?? Date.now(),
      okundu: girdi.okundu ?? false,
    };
    this.ogeler = [oge, ...this.ogeler].slice(0, MAKS);
    this.#sakla();
    return id;
  }

  /** One row per chat, as phones do it: ten messages from one person are one notice that says 10. · Sohbet başına tek satır, telefonlardaki gibi: bir kişiden on mesaj, 10 yazan tek bildirimdir. */
  sohbetEkle(girdi: Omit<YeniBildirimOgesi, "id" | "tur" | "sayi"> & { odaId: string; bahsetme: boolean }) {
    const { bahsetme, ...kalan } = girdi;
    const buSohbet = (o: BildirimOgesi) => sohbetMi(o) && o.odaId === girdi.odaId;
    const onceki = this.ogeler.find((o) => buSohbet(o) && !o.okundu);
    const oge: BildirimOgesi = {
      ...kalan,
      id: `sohbet:${girdi.odaId}`,
      // Being mentioned stays the headline until it is read. · Benden bahsedilmesi, okunana dek öne çıkan kalır.
      tur: bahsetme || onceki?.tur === "bahsetme" ? "bahsetme" : "mesaj",
      zaman: Date.now(),
      okundu: false,
      sayi: (onceki?.sayi ?? (onceki ? 1 : 0)) + 1,
    };
    this.ogeler = [oge, ...this.ogeler.filter((o) => !buSohbet(o))].slice(0, MAKS);
    this.#sakla();
  }

  /** The chat is on the screen · Sohbet ekranda */
  sohbetOkundu(odaId: string) {
    this.#duzelt((o) => (sohbetMi(o) && o.odaId === odaId && !o.okundu ? { ...o, okundu: true } : o));
  }

  /**
   * `liste`: every room, as the backend sees it. What was read in the list or on another device is read here too, and a room I left takes its
   * notice along. A notice can arrive a moment before the list counts its message, so only a chat that HAD something unread counts as read.
   * `liste`: arka ucun gördüğü bütün odalar. Listede ya da başka cihazda okunan burada da okunur; ayrıldığım oda bildirimini de götürür.
   * Bildirim, liste mesajını saymadan bir an önce gelebilir; bu yüzden yalnızca okunmamışı OLAN sohbet okunmuş sayılır.
   */
  sohbetleriEsle(liste: readonly OdaOzeti[]) {
    const onceki = this.#okunmamisti;
    const odalar = new Set(liste.map((o) => o.id));
    const okunmamis = new Set(liste.filter((o) => o.okunmamis > 0 || o.bahsedilme > 0).map((o) => o.id));
    this.#okunmamisti = okunmamis;
    this.#duzelt((o) => {
      if (!sohbetMi(o) || !o.odaId) return o;
      if (!odalar.has(o.odaId)) return null;
      const okundu = !okunmamis.has(o.odaId) && (!onceki || onceki.has(o.odaId));
      return okundu && !o.okundu ? { ...o, okundu: true } : o;
    });
  }

  /**
   * Update notices follow what is installed: the one for the running version says so, those for older versions go. `yeni`: the newest release
   * on offer (null = none); undefined = not asked yet, so nothing is known about the newer ones.
   * Güncelleme bildirimleri kurulu olanı izler: çalışan sürümünki bunu söyler, daha eskilerinki gider. `yeni`: sunulan en yeni sürüm
   * (null = yok); undefined = henüz sorulmadı, daha yeniler hakkında bir şey bilinmiyor.
   */
  guncellemeleriEsle(kurulu: string, yeni?: string | null) {
    this.#duzelt((o) => {
      if (o.tur !== "guncelleme") return o;
      const surum = o.surum ?? o.id.replace(/^guncelleme:/, "");
      const sira = surumSirala(surum, kurulu);
      if (sira === 0) return o.kurulu ? o : { ...o, surum, kurulu: true, okundu: true, zaman: Date.now() };
      return sira !== null && sira > 0 && (yeni === undefined || yeni === surum) ? o : null;
    });
  }

  /** null drops the item; the newest stay on top · null öğeyi kaldırır; en yeniler üstte kalır */
  #duzelt(yap: (o: BildirimOgesi) => BildirimOgesi | null) {
    let degisti = false;
    const yeni = this.ogeler.flatMap((o) => {
      const s = yap(o);
      degisti ||= s !== o;
      return s ?? [];
    });
    if (!degisti) return;
    this.ogeler = yeni.sort((a, b) => b.zaman - a.zaman);
    this.#sakla();
  }

  /** Syncs pending incoming invitations into the center without duplicates and drops resolved ones. · Bekleyen gelen davetleri yinelemeden merkeze işler, bitenleri kaldırır. */
  davetleriEsle(gelen: Istekler["gelen"]) {
    const aktif = new Set(gelen.map((d) => `davet:${d.oda.id}`));
    let degisti = false;
    const kalan = this.ogeler.filter((o) => {
      if (o.tur === "davet" && o.id.startsWith("davet:") && !aktif.has(o.id)) {
        degisti = true;
        return false;
      }
      return true;
    });
    const mevcut = new Set(kalan.map((o) => o.id));
    const yeniler: BildirimOgesi[] = [];
    const simdi = Date.now();
    for (const d of gelen) {
      const id = `davet:${d.oda.id}`;
      if (mevcut.has(id)) continue;
      degisti = true;
      yeniler.push({
        id,
        tur: "davet",
        baslik: d.oda.ad,
        metin: d.davetEden ? t("bildirimMerkezi.davetEden", { ad: d.davetEden.ad }) : t("sohbetler.davetli"),
        zaman: simdi,
        odaId: d.oda.id,
        avatarMxc: d.oda.avatarMxc,
        harf: d.oda.avatarHarf,
        okundu: false,
      });
    }
    if (!degisti) return;
    this.ogeler = [...yeniler, ...kalan].slice(0, MAKS);
    this.#sakla();
  }

  okunduSay(id: string) {
    this.#duzelt((o) => (o.id === id && !o.okundu ? { ...o, okundu: true } : o));
  }

  tumunuOkunduSay() {
    this.#duzelt((o) => (o.okundu ? o : { ...o, okundu: true }));
  }

  temizle() {
    this.ogeler = [];
    this.#okunmamisti = null;
    this.acik = false;
    this.tetik = null;
    try {
      localStorage.removeItem(ANAHTAR);
    } catch {
      /* ignore · yoksay */
    }
  }

  ac(kaynak?: HTMLElement | null) {
    if (kaynak !== undefined) this.tetik = kaynak;
    this.acik = true;
  }

  kapat() {
    this.acik = false;
  }

  degistir(kaynak?: HTMLElement | null) {
    if (this.acik) this.kapat();
    else this.ac(kaynak);
  }
}

export const bildirimMerkezi = new BildirimMerkezi();
