// Open-room timeline state. Shows cached items synchronously on room open, keeps persistent event listeners (zero subscribe/unsubscribe
// round-trips per room switch), and applies incremental `zaman-fark` deltas without JSON.stringify while keeping full-list compatibility.
// Açık odanın zaman çizelgesi durumu. Oda açılışında önbellekteki öğeleri eşzamanlı gösterir, kalıcı olay dinleyicileri tutar (oda
// değişiminde sıfır abone/çıkış gidiş-dönüşü) ve tam liste uyumluluğunu koruyarak `zaman-fark` artımlı farklarını JSON.stringify olmadan uygular.
import { geriSayfala, mesajGonder, medyaGonderimiIptal, mesajYenidenDene, odayiAc, odayiKapat, okunduIsaretle } from "../api/komutlar";
import { acilisOlc, onYukle } from "./onYukle.svelte";
import { odalar } from "./odalar.svelte";
import { yazanlar as yazanlarDurum } from "./yazanlar.svelte";
import { zamanFark, zamanGuncellendi } from "../api/olaylar";
import type { Hata, KisiBilgisi, OdaBilgisi, ZamanFark, ZamanGuncelleme, ZamanHazir, ZamanOgesi } from "../api/tipler";
import { paylas } from "../paylas";

/** The last state of the rooms opened recently: going back to one draws it in the first frame · Son açılan odaların son hâli; birine dönünce ilk karede çizilir */
interface Kayit { bilgi: OdaBilgisi | null; ogeler: ZamanOgesi[]; sabitler: string[]; sabitleyebilir: boolean }
const bellek = new Map<string, Kayit>();
const EN_COK_ODA = 24;
const EN_COK_OGE = 60;

/** Newest last; the oldest falls out · En yeni sonda; en eski düşer */
function bellekYaz(id: string, k: Kayit) {
  bellek.delete(id);
  bellek.set(id, { ...k, ogeler: k.ogeler.filter((o) => o.durum === "gonderildi").slice(-EN_COK_OGE) });
  if (bellek.size > EN_COK_ODA) bellek.delete(bellek.keys().next().value!);
}

class Zaman {
  /** What is shown came from memory; the backend's list is on its way · Gösterilen bellekten; arka ucun listesi yolda */
  onbellekten = $state(false);
  bilgi = $state<OdaBilgisi | null>(null);
  // Raw on purpose: the list is replaced as a whole, deep proxies over hundreds of messages only cost time.
  // Bilerek ham: liste bütün olarak değişir; yüzlerce mesaj üstünde derin vekiller yalnızca zaman harcar.
  ogeler = $state.raw<ZamanOgesi[]>([]);
  basaUlasildi = $state(false);
  yukleniyor = $state(false);
  eskiYukleniyor = $state(false);
  hata = $state<Hata | null>(null);
  /** Event ids pinned in this room, and whether I may change them · Bu odada sabitli olay kimlikleri ve değiştirmeye yetkim olup olmadığı */
  sabitler = $state.raw<string[]>([]);
  sabitleyebilir = $state(false);
  /** The OTHER people typing right now, read from the shared client-wide typing store · Şu an yazan DİĞER kişiler; ortak istemci geneli yazanlar deposundan okunur */
  #aktifId = $state<string | null>(null);
  yazanlar = $derived<KisiBilgisi[]>(this.#aktifId ? yazanlarDurum.al(this.#aktifId) : []);
  #sayfaSira = 0;
  #olc: (() => void) | null = null;
  #dinleyiciler: Promise<void> | null = null;

  /** Registers Tauri listeners once and keeps them alive, avoiding 2 sequential IPC round-trips on every room switch. · Tauri dinleyicilerini bir kez kurar ve canlı tutar; her oda değişiminde 2 sıralı IPC gidiş-dönüşünü kaldırır. */
  #dinleyicileriKur(): Promise<void> {
    if (!this.#dinleyiciler) {
      this.#dinleyiciler = Promise.all([
        zamanGuncellendi((g) => this.#tamGuncelleme(g)),
        zamanFark((f) => this.#farkGuncelleme(f)),
        yazanlarDurum.baslat(),
      ])
        .then(() => {})
        .catch((e) => {
          this.#dinleyiciler = null;
          throw e;
        });
    }
    return this.#dinleyiciler;
  }

  #tamGuncelleme(g: ZamanGuncelleme) {
    if (g.odaId !== this.#aktifId) return;
    this.onbellekten = false;
    // Full emit (initial open, pin/power-level change, showcase): unchanged messages still keep their objects.
    // Tam yayın (ilk açılış, sabit/yetki değişimi, vitrin): değişmeyen mesajlar yine nesnelerini korur.
    this.ogeler = paylas(this.ogeler, g.ogeler, (o) => o.id);
    this.#olc?.();
    this.basaUlasildi = g.basaUlasildi;
    this.sabitler = g.sabitler;
    this.sabitleyebilir = g.sabitleyebilir;
    this.eskiYukleniyor = false;
    this.yukleniyor = false;
  }

  #farkGuncelleme(f: ZamanFark) {
    if (f.odaId !== this.#aktifId) return;
    const harita = new Map<string, ZamanOgesi>();
    for (const o of this.ogeler) harita.set(o.id, o);
    for (const o of f.degisen) harita.set(o.id, o);
    const yeni: ZamanOgesi[] = [];
    for (const id of f.sira) {
      const o = harita.get(id);
      if (!o) {
        // Missing base item (rare race if a delta arrived before initial full emit): wait for full emit.
        // Eksik taban öğesi (nadir yarış): tam yayını bekle.
        console.warn("zaman-fark eksik öğe:", id);
        return;
      }
      yeni.push(o);
    }
    this.onbellekten = false;
    this.ogeler = yeni;
    this.#olc?.();
    this.basaUlasildi = f.basaUlasildi;
    this.sabitler = f.sabitler;
    this.sabitleyebilir = f.sabitleyebilir;
    this.eskiYukleniyor = false;
    this.yukleniyor = false;
  }

  /** Saves the outgoing room's snapshot and clears live fields synchronously; returns the old room id to close in Rust. · Çıkılan odanın görüntüsünü saklar ve canlı alanları eşzamanlı temizler; Rust'ta kapatılacak eski oda kimliğini döndürür. */
  #temizle(): string | null {
    const eski = this.#aktifId;
    if (eski && this.ogeler.length > 0) {
      // Upload progress and unsent echoes belong to the live list. · Yükleme ilerlemesi ve gitmemiş yankılar canlı listenindir.
      bellekYaz(eski, { bilgi: this.bilgi, ogeler: this.ogeler, sabitler: this.sabitler, sabitleyebilir: this.sabitleyebilir });
    }
    this.onbellekten = false;
    if (eski) onYukle.odaKapandi(eski);
    this.#aktifId = null;
    this.#olc = null;
    this.bilgi = null;
    this.ogeler = [];
    this.sabitler = [];
    this.sabitleyebilir = false;
    this.basaUlasildi = false;
    this.yukleniyor = false;
    this.eskiYukleniyor = false;
    this.hata = null;
    return eski;
  }

  async ac(odaId: string) {
    if (this.#aktifId === odaId) return;
    // Close the previous room in the background so switching chats shows cached messages on frame 0 without awaiting an IPC close first.
    // Önceki odayı arka planda kapat; sohbet değiştirirken IPC kapanışını beklemeden önbellekteki mesajlar 0. karede çizilsin.
    const onceki = this.#temizle();
    if (onceki) void odayiKapat(onceki).catch((e) => console.error(e));

    // Set the id and hydrate from cache BEFORE any await so the UI paints cached messages immediately and never drops early events.
    // Herhangi bir await'ten ÖNCE kimliği yaz ve önbellekten doldur ki arayüz önbellekteki mesajları hemen çizsin ve erken olayları kaçırmasın.
    this.#aktifId = odaId;
    const eski = bellek.get(odaId);
    if (eski) {
      this.bilgi = eski.bilgi;
      this.ogeler = eski.ogeler;
      this.sabitler = eski.sabitler;
      this.sabitleyebilir = eski.sabitleyebilir;
      this.onbellekten = eski.ogeler.length > 0;
    } else {
      // For DMs we already know the exact header (including 2-member count) from the room list; show it on frame 0 without a skeleton flash.
      // DM'lerde tam başlığı (2 üye dahil) oda listesinden zaten biliyoruz; iskelet yanıp sönmeden 0. karede göster.
      const ozet = odalar.liste.find((o) => o.id === odaId);
      if (ozet && ozet.dm) {
        this.bilgi = {
          id: ozet.id,
          ad: ozet.ad,
          avatarHarf: ozet.avatarHarf,
          sifreli: ozet.sifreli,
          uyeSayisi: 2,
          avatarMxc: ozet.avatarMxc,
          karsiKullanici: null,
        };
      }
    }
    this.yukleniyor = !this.onbellekten;
    this.hata = null;
    this.#olc = acilisOlc(this.onbellekten);
    onYukle.odaAcildi(odaId);

    await this.#dinleyicileriKur();
    if (this.#aktifId !== odaId) return;

    try {
      const bilgi = await odayiAc(odaId);
      if (this.#aktifId === odaId) this.bilgi = bilgi;
      // Left before it finished opening: the late timeline must not stay open. · Açılmadan çıkıldı: geç gelen çizelge açık kalmasın.
      else void odayiKapat(odaId).catch(() => {});
    } catch (e) {
      if (this.#aktifId === odaId) {
        this.hata = e as Hata;
        this.yukleniyor = false;
      }
    }
  }

  /** `beklenen`: close only if that room is still the open one. A room screen that leaves late (after its exit animation)
   * must not close the room opened meanwhile. · `beklenen`: yalnızca o oda hâlâ açıksa kapat. Geç ayrılan (çıkış
   * animasyonundan sonra) bir oda ekranı bu arada açılan odayı kapatmamalı. */
  async kapat(beklenen?: string) {
    if (beklenen !== undefined && this.#aktifId !== beklenen) return;
    const eski = this.#temizle();
    if (eski) {
      try {
        await odayiKapat(eski);
      } catch (e) {
        console.error(e);
      }
    }
  }

  async eskileriYukle() {
    const id = this.#aktifId;
    if (!id || this.eskiYukleniyor || this.basaUlasildi) return;
    // The update arrives before the call returns and may already have started the next page: only the newest call clears the flag.
    // Güncelleme çağrı dönmeden gelir ve sonraki sayfayı başlatmış olabilir: bayrağı yalnızca en yeni çağrı indirir.
    const sira = ++this.#sayfaSira;
    this.eskiYukleniyor = true;
    try {
      await geriSayfala(id);
    } catch (e) {
      console.error(e);
    } finally {
      // Clear only if the same room is still active (a room switch already reset state for the next room).
      // Yalnızca aynı oda hâlâ etkinse temizle (oda değişimi sonraki oda için durumu zaten sıfırladı).
      if (this.#aktifId === id && sira === this.#sayfaSira) this.eskiYukleniyor = false;
    }
  }

  /** Sends text; `html` = formatted body, `yanitOlayId` = reply target, `bahsedilenler`/`odaBahset` = `m.mentions` · Metin yollar; `html` = biçimli gövde, `yanitOlayId` = yanıtlanan mesaj, `bahsedilenler`/`odaBahset` = `m.mentions` */
  async gonder(
    metin: string,
    html: string | null = null,
    yanitOlayId: string | null = null,
    bahsedilenler: string[] = [],
    odaBahset = false,
  ) {
    if (!this.#aktifId) return;
    await mesajGonder({ odaId: this.#aktifId, metin, html, yanitOlayId, bahsedilenler, odaBahset });
  }

  async yenidenDene(ogeId: string) {
    if (!this.#aktifId) return;
    await mesajYenidenDene(this.#aktifId, ogeId);
  }

  /** Drops a message that was not sent; the ones behind it go out. · Gönderilmemiş mesajı bırakır; arkasındakiler yola çıkar. */
  async vazgec(ogeId: string) {
    if (!this.#aktifId) return;
    await medyaGonderimiIptal(this.#aktifId, ogeId);
  }

  /** A room prepared in the background · Arka planda hazırlanan oda */
  hazirla(g: ZamanHazir) {
    if (g.zaman.odaId === this.#aktifId || g.zaman.ogeler.length === 0) return;
    bellekYaz(g.zaman.odaId, { bilgi: g.bilgi, ogeler: g.zaman.ogeler, sabitler: g.zaman.sabitler, sabitleyebilir: g.zaman.sabitleyebilir });
  }

  /** Forget everything (logout) · Her şeyi unut (çıkış) */
  bellekSil() {
    bellek.clear();
    yazanlarDurum.temizle();
  }

  async okundu() {
    if (!this.#aktifId) return;
    try {
      await okunduIsaretle(this.#aktifId);
    } catch (e) {
      console.error(e);
    }
  }
}

export const zaman = new Zaman();
