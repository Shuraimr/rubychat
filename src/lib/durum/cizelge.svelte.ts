// Which of the open room's messages are drawn, where the view stays, and when more is asked for.
//
// Only a slice of the list is on the page: a few screens above and below what is being looked at. Rows are added a handful per frame before
// they are needed and taken away once they are far. So a room opens as fast with ten thousand messages as with ten, no frame has to draw a
// whole page of history, and scrolling up runs into messages instead of placeholders: the backend is asked for the next page while there are
// still plenty of undrawn messages waiting.
// Every change goes one way: the list (or the slice) changes → the anchor row is measured → the page is drawn → the view is put back on the
// anchor, on the newest message or on a jump's target, all before the frame is painted.
//
// Açık odanın mesajlarından hangilerinin çizildiği, görünümün nerede durduğu ve daha fazlasının ne zaman istendiği.
//
// Sayfada listenin yalnızca bir dilimi vardır: bakılan yerin birkaç ekran üstü ve altı. Satırlar gerekmeden önce kare başına birer avuç eklenir,
// uzakta kalınca kaldırılır. Böylece oda on bin mesajla da on mesajla da aynı hızda açılır, hiçbir kare bütün bir geçmiş sayfasını çizmek zorunda
// kalmaz ve yukarı kaydırınca yer tutucuya değil mesaja varılır: çizilmemiş bol mesaj beklerken arka uçtan sonraki sayfa istenir.
// Her değişim tek yoldan geçer: liste (ya da dilim) değişir → çapa satır ölçülür → sayfa çizilir → görünüm çapaya, en yeni mesaja ya da atlamanın
// hedefine konur; hepsi kare boyanmadan önce.
import { onDestroy, untrack, tick } from "svelte";
import type { ZamanOgesi } from "../api/tipler";
import { vurgula } from "../arama-mesaj/vurgula";
import { hareketVar, sureMs } from "../hareket";
import { masaustuUygulama } from "../pano";
import { ayarlar } from "./ayarlar.svelte";
import { Gunler } from "./gunler";
import { gezinme } from "./gezinme.svelte";
import { odalar } from "./odalar.svelte";
import { zaman } from "./zaman.svelte";
import { ayniMi, dilim, doldurandan, sonuncu } from "./zamanListe";

/** Undrawn messages that must be waiting before the next page may wait, and how much a page brings
 *  Sonraki sayfanın bekleyebilmesi için çizilmeden hazır durması gereken mesaj ve bir sayfanın getirdiği */
const STOK = 80;
const SAYFA = 100;
/** Both while flinging: a fast finger passes ~150 messages a second · Savururken ikisi de: hızlı bir parmak saniyede ~150 mesaj geçer */
const HIZLI = 200;
/** The first page of a room we know nothing of: small, so it comes soon · Hiçbir şeyini bilmediğimiz odanın ilk sayfası: küçük, çabuk gelsin */
const ILK_SAYFA = 30;
/** Pages without a single message to show before we stop asking by ourselves · Kendiliğimizden istemeyi bırakmadan önce, gösterilecek mesajı olmayan sayfa */
const BOS_SAYFA = 10;
/** What adding rows may cost a frame, ms · Satır eklemenin bir kareye maliyeti (ms) */
const KARE_PAYI = 7;
/** Lowest a row can be, px: how many fill a screen · Bir satır en az bu kadar yüksek (px): ekranı kaç tanesi doldurur */
const EN_ALCAK = 38;

const GERCEK = new Set(["metin", "resim", "video", "dosya", "diger", "sifre_cozulemedi", "cikartma", "anket", "silindi"]);
/** A message, as opposed to a date, a divider or a call line · Mesaj; tarih, ayırıcı ya da arama satırı değil */
export const gercekMi = (o: ZamanOgesi) => GERCEK.has(o.tur);

/** Is the person looking at the app? On the desktop a window behind others is still "visible": the focus decides (as in bildirim.rs).
 *  Kişi uygulamaya bakıyor mu? Masaüstünde arkadaki pencere de "görünür"dür: odak belirler (bildirim.rs'teki gibi). */
// Settings cover the room in a wide window: what arrives meanwhile has not been seen. · Geniş pencerede ayarlar odayı örter: o sırada gelen görülmüş sayılmaz.
const bakiliyor = () => !(gezinme.genis && gezinme.sekme === "ben") && !document.hidden && (!masaustuUygulama || document.hasFocus());

const sikistir = (n: number, en: number, ust: number) => Math.min(ust, Math.max(en, n));

/** What the last rooms measured. A room starts with its own heights (or the last room's): they are inherited by every message, so starting with a
 *  guess and correcting it styled the whole room twice.
 *  Son odaların ölçtükleri. Oda kendi yükseklikleriyle (yoksa son odanınkilerle) başlar: bunlar her mesaja geçer; tahminle başlayıp düzeltmek
 *  bütün odayı iki kez biçimlendiriyordu. */
interface Olcu { tepe: number; alt: number; iskelet: number; ekran: number }
const olculer = new Map<string, Olcu>();
let sonOlcu: Olcu = { tepe: 64, alt: 76, iskelet: 26, ekran: 0 };

/** A row and where it stood: `ust` is measured inside the content, so scrolling does not change it · Bir satır ve durduğu yer: `ust` içeriğin içinde ölçülür, kaydırma değiştirmez */
interface Capa { olayId: string; ust: number }

export class Cizelge {
  /** The scrolling box · Kayan kutu */
  kutu = $state<HTMLDivElement>();
  /** Heights of the header and the composer that float over the list · Listenin üstünde yüzen başlık ve yazma alanının yükseklikleri */
  tepe = $state(sonOlcu.tepe);
  alt = $state(sonOlcu.alt);
  /** The rows on the page · Sayfadaki satırlar */
  #cizilen = $state.raw<ZamanOgesi[]>([]);
  /** Glued to the newest message · En yeni mesaja yapışık */
  altta = $state(true);
  /** Nothing newer than the drawn rows · Çizilen satırlardan yenisi yok */
  sonda = $state(true);
  /** Nothing older that we know of waits undrawn · Bildiğimiz daha eski, çizilmemiş bir şey yok */
  ustte = $state(true);
  /** Asked and asked, no message came · İstendi istendi, mesaj gelmedi */
  tukendi = $state(false);
  /** First unread message, remembered while the room stays open (the backend's line moves once we mark as read)
   *  İlk okunmamış mesaj; oda açıkken hatırlanır (okundu işaretleyince arka ucun çizgisi kayar) */
  yeniKilit = $state<string | null>(null);
  /** Messages that came while the room was open: they rise into place once · Oda açıkken gelen mesajlar: yerlerine bir kez yükselir */
  yeniGelenler = $state<Record<string, true>>({});
  /** Placeholder rows above the history: about two screens, so there is always something to scroll into · Geçmişin üstündeki yer tutucu satırlar: yaklaşık iki ekran, kaydırılacak bir şey hep olsun */
  iskeletSayisi = $state(sonOlcu.iskelet);
  /** The day whose date hangs over the messages instead of standing in its own place · Tarihi kendi yerinde durmayıp mesajların üstünde asılı kalan gün */
  asiliGun = $state<string | null>(null);
  /** The hanging date shows while the person moves, and gets off the words once they read · Asılı tarih kişi kaydırırken görünür, okumaya başlayınca kelimelerin üstünden çekilir */
  tarihGorunur = $state(false);
  #tarihZ: ReturnType<typeof setTimeout> | undefined;
  /** The row for missing messages shows only if the wait is long enough to see · Eksik mesajların satırı yalnızca bekleme görülecek kadar uzunsa çıkar */
  #boslukla = $state(false);
  #sonGorulen = $state<string | null>(null);

  #kurucu = new Gunler();
  gunler = $derived(this.#kurucu.kur(this.#cizilen, this.yeniKilit, this.#boslukla));

  /** Messages of others after the last one seen at the bottom · Altta görülen son mesajdan sonra başkalarından gelenler */
  yeniSayi = $derived.by(() => {
    // What comes meanwhile is not in an old place; the room list counts it · Bu arada gelenler eski yerde değildir; onları oda listesi sayar
    if (zaman.odak !== null) return odalar.liste.find((o) => o.id === zaman.bilgi?.id)?.okunmamis ?? 0;
    if (this.altta || (!this.#sonGorulen && !this.yeniKilit)) return 0;
    let say = 0;
    let kilitten = 0;
    for (let i = zaman.ogeler.length - 1; i >= 0; i--) {
      const o = zaman.ogeler[i];
      if (o.id === this.#sonGorulen) return say;
      if (gercekMi(o) && !o.kendi) say++;
      if (o.id === this.yeniKilit) {
        kilitten = say;
        if (!this.#sonGorulen) break;
      }
    }
    return kilitten;
  });

  // The slice [bas, son) and the messages it starts and ends at (indexes move when the list grows) · Dilim [bas, son) ve başladığı/bittiği mesajlar (liste büyüyünce sıralar kayar)
  #bas = 0;
  #son = 0;
  #ilkId: string | null = null;
  #sonId: string | null = null;
  /** Newest message of the last list · Son listenin en yeni mesajı */
  #enYeni: string | null = null;

  /** The view was put where the room opens · Görünüm, odanın açıldığı yere kondu */
  #acildi = false;
  #yapisik = true;
  /** Rows on screen before a change, best first · Değişimden önce ekrandaki satırlar, en iyisi önce */
  #capalar: Capa[] = [];
  /** The first of them right now, for content that grows by itself (images) · Şu anki ilki; kendiliğinden uzayan içerik (görseller) için */
  #surekliCapa: Capa | null = null;
  #kutuBoyu = 0;

  /** Fast scrolling: writing `scrollTop` now would stop the glide in WebKit · Hızlı kaydırma: şu an `scrollTop` yazmak WebKit'te süzülmeyi keser */
  #savurma = false;
  #savurmaZ: ReturnType<typeof setTimeout> | undefined;
  #sonKaydirma = 0;
  #sonKonum = 0;
  /** Position at the last scroll event: tells which way it went · Son kaydırma olayındaki konum: hangi yöne gidildiğini söyler */
  #oncekiKonum = 0;
  /** Where we last put the view ourselves: its scroll event is not the person's · Görünümü en son kendimizin koyduğu yer: kaydırma olayı kişinin değil */
  #biz: number | null = null;

  #kare = 0;
  #parca = 10;
  #olcum = 0;
  /** While the room slides in, only what is on screen is drawn · Oda kayarak girerken yalnızca ekranda olan çizilir */
  #girisSonu = performance.now() + sureMs("--sure-ekran") + 40;
  #bosSayfa = 0;
  #sayfaBasi: string | null = null;
  #bostaZ: ReturnType<typeof setTimeout> | undefined;
  #okunduZ: ReturnType<typeof setTimeout> | undefined;
  /** The newest message already told as read · Okundu diye bildirilmiş en yeni mesaj */
  #okunan: string | null = null;

  constructor(odaId: string) {
    const olcu = olculer.get(odaId);
    if (olcu) {
      this.tepe = olcu.tepe;
      this.alt = olcu.alt;
    }
    $effect(() => {
      const { tepe, alt } = this;
      // Zero while the bars are being taken down · Çubuklar kaldırılırken sıfır
      if (tepe > 0 && alt > 0) olculer.set(odaId, (sonOlcu = { ...sonOlcu, tepe, alt }));
    });
    // Before the page changes: choose the slice, measure the anchor · Sayfa değişmeden önce: dilimi seç, çapayı ölç
    $effect.pre(() => {
      const liste = zaman.ogeler;
      this.#degisenler();
      untrack(() => this.#listeyiAl(liste));
    });
    // After it changed, before it is painted: put the view where it belongs · Değiştikten sonra, boyanmadan önce: görünümü yerine koy
    $effect(() => {
      void this.#cizilen;
      void zaman.ogeler;
      // On phones the box comes a moment after the rows were chosen · Telefonda kutu, satırlar seçildikten az sonra gelir
      void this.kutu;
      this.#degisenler();
      untrack(() => this.#yerlestir());
    });
    // A page came (perhaps with nothing to show), or the first list did · Bir sayfa (belki gösterilecek şeysiz) ya da ilk liste geldi
    $effect(() => {
      if (zaman.eskiYukleniyor || zaman.ileriYukleniyor || zaman.yukleniyor || zaman.onbellekten) return;
      untrack(() => this.#gerekli());
    });
    // Back online: what failed is asked for again · Bağlantı döndü: gelemeyen yeniden istenir
    $effect(() => {
      if (odalar.esitleme.durum === "calisiyor") untrack(() => zaman.eskiHata && this.eskiYeniden());
    });
    $effect(() => {
      if (!this.#cizilen.some((o) => o.tur === "bosluk")) {
        this.#boslukla = false;
        return;
      }
      const z = setTimeout(() => (this.#boslukla = true), 700);
      return () => clearTimeout(z);
    });
    // Back from the settings that covered the room · Odayı örten ayarlardan dönüldü
    $effect(() => {
      if (gezinme.sekme !== "ben") untrack(() => this.#okunduPlanla());
    });
    $effect(() => {
      const kutu = this.kutu;
      if (!kutu) return;
      const g = new ResizeObserver(() => this.#boyDegisti());
      g.observe(kutu);
      // Images that load late make the content taller · Geç yüklenen görseller içeriği uzatır
      if (kutu.firstElementChild) g.observe(kutu.firstElementChild, { box: "border-box" });
      const durdu = () => this.#durdu();
      const donuldu = () => this.#okunduPlanla();
      kutu.addEventListener("scrollend", durdu, { passive: true });
      document.addEventListener("visibilitychange", donuldu);
      window.addEventListener("focus", donuldu);
      return () => {
        g.disconnect();
        kutu.removeEventListener("scrollend", durdu);
        document.removeEventListener("visibilitychange", donuldu);
        window.removeEventListener("focus", donuldu);
      };
    });
    onDestroy(() => {
      cancelAnimationFrame(this.#kare);
      clearTimeout(this.#savurmaZ);
      clearTimeout(this.#bostaZ);
      clearTimeout(this.#okunduZ);
      clearTimeout(this.#tarihZ);
    });
  }

  /** What else changes the height above the view: the top of the list, the unread line, the row for missing messages · Görünümün üstündeki yüksekliği başka ne değiştirir: listenin tepesi, okunmamış çizgisi, eksik mesajların satırı */
  #degisenler() {
    void zaman.basaUlasildi;
    void zaman.eskiHata;
    void zaman.hedef;
    void this.yeniKilit;
    void this.#boslukla;
  }

  // ---- The slice · Dilim ----

  /** Rows that surely fill the screen · Ekranı kesin dolduran satır sayısı */
  get #ekran() {
    return sikistir(Math.ceil((this.kutu?.clientHeight || window.innerHeight) / EN_ALCAK), 14, 60);
  }

  /** First of the newest rows that fill the screen · Ekranı dolduran en yeni satırların ilki */
  #dolduran(liste: ZamanOgesi[]) {
    // Chat zoom and density make rows smaller than their least size at normal size · Sohbet ölçeği satırları normal boydaki en azlarından küçültebilir
    const olcek = Math.min(1, ayarlar.sohbetOlcek);
    return doldurandan(liste, ((this.kutu?.clientHeight || sonOlcu.ekran || window.innerHeight) + 80) / olcek, this.#ekran + 4);
  }

  #listeyiAl(liste: ZamanOgesi[]) {
    if (liste.length === 0) {
      // The room starts over (opened again after an error) · Oda baştan başlıyor (hatadan sonra yeniden açıldı)
      this.#acildi = false;
      this.#yapisik = true;
      this.#enYeni = null;
      this.#bosSayfa = 0;
    }
    this.#yenileriAyir(liste);
    const hedef = zaman.hedef ? liste.findIndex((o) => o.olayId === zaman.hedef!.olayId) : -1;
    this.#dilimle(liste, ...this.#sinirlar(liste, hedef));
  }

  #sinirlar(liste: ZamanOgesi[], hedef: number): [number, number] {
    const n = liste.length;
    // Only what the screen shows; the rest follows a few rows per frame · Yalnızca ekranın gösterdiği; kalanı kare başına birkaç satırla gelir
    const yeni = this.#dolduran(liste);
    // Keep the slice at the messages it had · Dilimi bulunduğu mesajlarda tut
    let bas = this.#ilkId === null ? -1 : liste.findIndex((o) => o.id === this.#ilkId);
    let son = this.sonda && zaman.odak === null ? n : this.#sonId === null ? -1 : liste.findIndex((o) => o.id === this.#sonId) + 1;
    if (son <= 0 && bas >= 0) son = Math.min(n, bas + this.#cizilen.length);
    // The oldest drawn one went away (deleted): keep the size · En eski çizilen gitti (silindi): boyu koru
    if (bas < 0 && son > 0 && this.#ilkId !== null) bas = Math.max(0, son - this.#cizilen.length);

    if (hedef >= 0 && !(bas >= 0 && hedef >= bas && hedef < son)) {
      const pay = Math.ceil(this.#ekran * 0.75);
      return [Math.max(0, hedef - pay), Math.min(n, hedef + pay)];
    }
    // Nothing of what was drawn is in here: open it like a room · Çizilenlerden hiçbiri burada yok: oda gibi aç
    if (bas < 0 || son <= bas) this.#yapisik = zaman.odak === null;
    if (bas < 0 || son <= bas || (this.#yapisik && son < n)) return [yeni, n];
    if (!this.#acildi && this.yeniKilit) {
      // The room opens at the first unread message, with a little of what came before · Oda ilk okunmamış mesajda, öncesinden biraz ile açılır
      const k = liste.findIndex((o) => o.id === this.yeniKilit);
      if (k >= 0) bas = Math.min(bas, Math.max(0, k - 12));
    }
    return [bas, son];
  }

  #dilimle(liste: ZamanOgesi[], bas: number, son: number) {
    // Only a date in front: nothing is left out · Önünde yalnızca bir tarih var: dışarıda kalan yok
    if (bas === 1 && liste[0].tur === "tarih_ayirici") bas = 0;
    this.#capalar = this.#acildi && !this.#yapisik ? this.#ekrandakiler() : [];
    this.#bas = bas;
    this.#son = son;
    this.#ilkId = liste.slice(bas, son).find((o) => o.tur !== "tarih_ayirici")?.id ?? null;
    this.#sonId = liste[son - 1]?.id ?? null;
    this.ustte = bas === 0;
    this.sonda = son >= liste.length && zaman.odak === null;
    const d = dilim(liste, bas, son);
    if (!ayniMi(this.#cizilen, d)) this.#cizilen = d;
  }

  /** Tells what came since the last list: the unread line, what rises into place, what I just sent · Son listeden beri geleni ayırır: okunmamış çizgisi, yerine yükselenler, az önce yolladığım */
  #yenileriAyir(liste: ZamanOgesi[]) {
    const eskiSon = this.#enYeni === null ? -1 : liste.findIndex((o) => o.id === this.#enYeni);
    if (!this.yeniKilit) {
      const cizgi = liste.findIndex((o) => o.tur === "okunmamis_ayirici");
      const i = cizgi < 0 ? -1 : liste.findIndex((o, j) => j > cizgi && (gercekMi(o) || o.tur === "arama"));
      // Someone reading along needs no line between what they see arrive · Gelenleri anında okuyan kişiye arada çizgi gerekmez
      const izliyor = this.#acildi && this.#yapisik && eskiSon >= 0 && i > eskiSon && bakiliyor();
      if (i >= 0 && !liste[i].kendi && !izliyor) this.yeniKilit = liste[i].id;
    }
    if (this.#acildi && eskiSon >= 0 && zaman.odak === null) {
      const gelen = liste.slice(eskiSon + 1).filter(gercekMi);
      const benden = gelen.some((o) => o.kendi && !o.olayId);
      // I sent something: that is what I want to see · Bir şey yolladım: görmek istediğim odur
      if (benden) this.#yapisik = true;
      // A flood after a gap does not rise one by one · Boşluktan sonraki yığın tek tek yükselmez
      if (gelen.length <= 4) {
        for (const o of gelen) {
          this.yeniGelenler[o.id] = true;
          setTimeout(() => delete this.yeniGelenler[o.id], 1000);
        }
      }
    }
    if (zaman.odak === null) this.#enYeni = sonuncu(liste, (o) => gercekMi(o) || o.tur === "arama")?.id ?? null;
  }

  // ---- Measuring · Ölçme ----

  /** Where `el` begins inside the content · `el`in içerikte başladığı yer */
  #ust(el: HTMLElement): number {
    let ust = 0;
    for (let d: HTMLElement | null = el; d && d !== this.kutu; d = d.offsetParent as HTMLElement | null) ust += d.offsetTop;
    return ust;
  }

  #satir(olayId: string): HTMLElement | null {
    return this.kutu?.querySelector<HTMLElement>(`[data-olay-id="${CSS.escape(olayId)}"]`) ?? null;
  }

  /** The first rows below the header. Not the topmost drawn one if there is another: it loses its sender name (and height) once older rows of the
   *  same person appear above it.
   *  Başlığın altındaki ilk satırlar. Başkası varsa en üstte çizili olan değil: üstünde aynı kişinin eski satırları belirince gönderen adını (ve
   *  yüksekliğini) yitirir. */
  #ekrandakiler(adet = 4): Capa[] {
    const kutu = this.kutu;
    if (!kutu) return [];
    const satirlar = kutu.querySelectorAll<HTMLElement>("[data-olay-id]");
    const sinir = kutu.getBoundingClientRect().top + this.tepe;
    let a = 0;
    let b = satirlar.length;
    while (a < b) {
      const orta = (a + b) >> 1;
      if (satirlar[orta].getBoundingClientRect().bottom <= sinir) a = orta + 1;
      else b = orta;
    }
    const sonuc: Capa[] = [];
    for (let i = Math.min(Math.max(a, 1), satirlar.length - 1); i >= 0 && i < satirlar.length && sonuc.length < adet; i++) {
      sonuc.push({ olayId: satirlar[i].dataset.olayId!, ust: this.#ust(satirlar[i]) });
    }
    return sonuc;
  }

  /** Drawn pixels above and below what is on screen · Ekrandakinin üstünde ve altında çizili duran piksel */
  #pay(): { ust: number; alt: number } {
    const kutu = this.kutu!;
    const gunler = kutu.querySelectorAll<HTMLElement>(".gun");
    if (gunler.length === 0) return { ust: 0, alt: 0 };
    const k = kutu.getBoundingClientRect();
    return { ust: k.top + this.tepe - gunler[0].getBoundingClientRect().top, alt: gunler[gunler.length - 1].getBoundingClientRect().bottom - k.bottom + this.alt };
  }

  get #hedefPay() {
    return Math.max(1600, (this.kutu?.clientHeight ?? 0) * 2.5);
  }

  #dipten() {
    const kutu = this.kutu!;
    return kutu.scrollHeight - kutu.scrollTop - kutu.clientHeight;
  }

  // ---- Where the view stays · Görünümün durduğu yer ----

  #kaydir(hedef: number) {
    const kutu = this.kutu!;
    kutu.scrollTop = hedef;
    this.#biz = kutu.scrollTop;
  }

  #capayaDon(capalar: Capa[]) {
    for (const c of capalar) {
      const el = this.#satir(c.olayId);
      if (!el) continue;
      const fark = this.#ust(el) - c.ust;
      if (Math.abs(fark) > 0.5) this.#kaydir(this.kutu!.scrollTop + fark);
      return;
    }
  }

  /** Are the rows of the slice on the page yet? · Dilimin satırları sayfaya yazıldı mı? */
  #sayfada(): boolean {
    const ilk = this.#cizilen.find((o) => o.olayId);
    const son = sonuncu(this.#cizilen, (o) => !!o.olayId);
    return !ilk || !son || (!!this.#satir(ilk.olayId!) && !!this.#satir(son.olayId!));
  }

  #yerlestir(sonSans = false) {
    // A jump replaces every row, and then Svelte runs this before it has written them: the old place was measured, and two frames showed the
    // wrong messages. Wait for the rows; that is still before the paint.
    // Atlama bütün satırları değiştirir; Svelte o zaman burayı satırları yazmadan önce çalıştırır: eski yer ölçülüyor, iki kare yanlış
    // mesajları gösteriyordu. Satırları bekle; bu hâlâ boyamadan öncedir.
    if (!sonSans && this.kutu && !this.#sayfada()) {
      void tick().then(() => this.#yerlestir(true));
      return;
    }
    const kutu = this.kutu;
    const capalar = this.#capalar;
    this.#capalar = [];
    if (!kutu) return;
    if (this.#cizilen.length > 0) {
      const hedef = zaman.hedef;
      const el = hedef && this.#satir(hedef.olayId);
      if (hedef && el) {
        this.#acildi = true;
        const k = kutu.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        const yer = kutu.clientHeight - this.tepe - this.alt;
        // In the middle; one taller than the screen starts at its top · Ortaya; ekrandan uzunu tepesinden başlar
        this.#kaydir(kutu.scrollTop + r.top - k.top - this.tepe - (r.height < yer ? (yer - r.height) / 2 : 8));
        this.#yapisik = this.sonda && this.#dipten() < 60;
        zaman.hedef = null;
        vurgula(el);
        // Landed somewhere else: say when that was · Başka bir yere varıldı: ne zaman olduğunu söyle
        this.#tarihiGoster(2500);
      } else if (!this.#acildi) {
        // A list from memory is only a first look: the real one decides where to open. · Bellekten gelen liste yalnızca ilk bakıştır: nerede açılacağına gerçeği karar verir.
        this.#acildi = !zaman.onbellekten;
        const yeni = this.yeniKilit ? kutu.querySelector<HTMLElement>("[data-yeni]") : null;
        this.#kaydir(yeni ? this.#ust(yeni) - this.tepe - 40 : kutu.scrollHeight);
        this.#yapisik = this.sonda && this.#dipten() < 80;
      } else if (this.#yapisik) {
        this.#kaydir(kutu.scrollHeight);
      } else {
        this.#capayaDon(capalar);
      }
    } else if (this.#yapisik) {
      // Placeholders of a room that is loading: its newest messages will be at the bottom · Yüklenen odanın yer tutucuları: en yeni mesajları altta olacak
      this.#kaydir(kutu.scrollHeight);
    }
    if (this.#olcum) {
      const ms = performance.now() - this.#olcum;
      this.#olcum = 0;
      // As many rows as a frame can take on this device · Bu cihazda bir karenin kaldırdığı kadar satır
      this.#parca = sikistir(Math.round((this.#parca * (1 + KARE_PAYI / Math.max(1, ms))) / 2), 6, 30);
    }
    this.#durumuYaz();
    this.#gerekli();
  }

  #tarihiGoster(ms: number) {
    this.tarihGorunur = true;
    clearTimeout(this.#tarihZ);
    this.#tarihZ = setTimeout(() => (this.tarihGorunur = false), ms);
  }

  #asiliyiBul(): string | null {
    const kutu = this.kutu;
    if (!kutu) return null;
    const cizgi = kutu.getBoundingClientRect().top + this.tepe - 12;
    let asili: string | null = null;
    for (const gun of kutu.querySelectorAll<HTMLElement>(".gun")) {
      if (gun.getBoundingClientRect().top >= cizgi) break;
      asili = gun.dataset.gun ?? null;
    }
    return asili;
  }

  #durumuYaz() {
    this.asiliGun = this.#asiliyiBul();
    this.altta = this.#yapisik;
    if (this.#yapisik) {
      this.#sonGorulen = this.#enYeni;
      this.#okunduPlanla();
    }
    this.#surekliCapa = this.#acildi && !this.#yapisik ? (this.#ekrandakiler(1)[0] ?? null) : null;
  }

  /** The keyboard, the window or late images changed a height · Klavye, pencere ya da geç gelen görseller bir yüksekliği değiştirdi */
  #boyDegisti() {
    const kutu = this.kutu;
    if (!kutu) return;
    this.#kutuBoyu = kutu.clientHeight - this.alt;
    this.iskeletSayisi = Math.max(26, Math.ceil((kutu.clientHeight * 2.2) / 52));
    sonOlcu = { ...sonOlcu, iskelet: this.iskeletSayisi, ekran: kutu.clientHeight };
    if (this.#yapisik) this.#kaydir(kutu.scrollHeight);
    else if (!this.#savurma && this.#surekliCapa) this.#capayaDon([this.#surekliCapa]);
    this.#durumuYaz();
    this.#gerekli();
  }

  // ---- The person scrolls · Kişi kaydırır ----

  /** `onscroll` of the box · Kutunun `onscroll`u */
  kaydirildi = () => {
    const kutu = this.kutu;
    if (!kutu) return;
    const kisi = this.#biz === null || Math.abs(kutu.scrollTop - this.#biz) > 2;
    this.#biz = null;
    // The box itself changed size (keyboard, emoji panel): this is not the person scrolling away. · Kutunun boyu değişti (klavye, emoji paneli): kişi kaydırmadı.
    if (kutu.clientHeight - this.alt !== this.#kutuBoyu) {
      this.#kutuBoyu = kutu.clientHeight - this.alt;
      if (this.#yapisik) {
        this.#kaydir(kutu.scrollHeight);
        return;
      }
    }
    if (kisi) {
      // They chose their place; the real list must not move them · Yerini kendi seçti; gerçek liste onu oynatmamalı
      this.#acildi ||= this.#cizilen.length > 0;
      const simdi = performance.now();
      const gecen = simdi - this.#sonKaydirma;
      this.#savurma = gecen > 0 && gecen < 250 && Math.abs(kutu.scrollTop - this.#sonKonum) / gecen > 0.6;
      this.#sonKaydirma = simdi;
      this.#sonKonum = kutu.scrollTop;
      this.#tarihiGoster(1200);
      clearTimeout(this.#savurmaZ);
      this.#savurmaZ = setTimeout(() => this.#durdu(), 110);
    }
    // Two thresholds, so the button does not flicker at the edge · İki eşik; düğme sınırda titremesin
    // Going up lets go sooner: rows drawn meanwhile would throw someone who just left the bottom back to it.
    // Yukarı giden daha erken bırakılır: o sırada çizilen satırlar, dipten yeni ayrılanı geri dibe atıyordu.
    const yukari = kisi && kutu.scrollTop < this.#oncekiKonum;
    this.#oncekiKonum = kutu.scrollTop;
    // Only the person lets go of the bottom. Messages that grew right after opening did it too, and the room stayed above its newest message.
    // Dibi yalnızca kişi bırakır. Açılışın hemen ardından uzayan mesajlar da bıraktırıyordu; oda en yeni mesajının yukarısında kalıyordu.
    this.#yapisik = this.sonda && ((!kisi && this.#yapisik) || this.#dipten() < (yukari ? 8 : this.#yapisik ? 160 : 60));
    this.#durumuYaz();
    this.#gerekli(kisi);
  };

  #durdu() {
    clearTimeout(this.#savurmaZ);
    if (!this.#savurma) return;
    this.#savurma = false;
    if (this.#surekliCapa && !this.#yapisik) this.#capayaDon([this.#surekliCapa]);
    this.#durumuYaz();
    this.#gerekli();
  }

  /** Down to the newest message · En yeni mesaja in */
  asagiIn = () => {
    const kutu = this.kutu;
    if (!kutu) return;
    if (!this.sonda) {
      // Another place, or too far to draw the way: straight there · Başka bir yer ya da yolu çizilemeyecek kadar uzak: doğrudan oraya
      this.#yapisik = true;
      if (zaman.odak !== null) {
        this.#ilkId = this.#sonId = null;
        void zaman.canliyaDon();
      } else this.#dilimle(zaman.ogeler, this.#dolduran(zaman.ogeler), zaman.ogeler.length);
      return;
    }
    // Far away: jump near the end first, so the smooth part is always short. · Uzaktaysa önce sona yakın atla; yumuşak kısım hep kısa olsun.
    kutu.scrollTop = Math.max(kutu.scrollTop, kutu.scrollHeight - kutu.clientHeight * 2.5);
    kutu.scrollTo({ top: kutu.scrollHeight, behavior: hareketVar() ? "smooth" : "instant" });
  };

  // ---- More rows, more messages · Daha çok satır, daha çok mesaj ----

  /** Is there enough around the view? If not: rows for the page, pages from the backend. · Görünümün çevresinde yeterince var mı? Yoksa: sayfaya satır, arka uçtan sayfa. */
  #gerekli(kisi = false) {
    const kutu = this.kutu;
    if (!kutu || zaman.hata) return;
    const { ust, alt } = this.#pay();
    const n = zaman.ogeler.length;
    const yakin = Math.max(320, kutu.clientHeight * 0.75);
    const ustGerek = this.#bas > 0 && ust < this.#hedefPay && (!this.#savurma || ust < yakin);
    const altGerek = this.#son < n && alt < this.#hedefPay;
    // The rows do not even reach the top of the screen: fill it now, before this frame is painted · Satırlar ekranın tepesine bile varmıyor: bu kare boyanmadan doldur
    if (ustGerek && ust < 0 && !this.#savurma && this.#cizilen.length > 0) {
      this.#buyut();
      return;
    }
    if (ustGerek || altGerek) this.#kareIste(ustGerek && ust < yakin && kisi);
    else this.#bostaBuda();

    if (zaman.onbellekten || zaman.yukleniyor) return;
    if (zaman.odak !== null && alt < this.#hedefPay && this.#son >= n) void zaman.yenileriYukle();
    if (zaman.eskiYukleniyor || zaman.eskiHata || zaman.arkaBasa || this.#bas - zaman.canliBas >= (this.#savurma ? HIZLI : STOK)) return;
    const basi = zaman.arkaIlk;
    if (kisi || basi !== this.#sayfaBasi) this.#bosSayfa = 0;
    this.#sayfaBasi = basi;
    this.tukendi = this.#bosSayfa >= BOS_SAYFA;
    if (this.tukendi) return;
    this.#bosSayfa++;
    void zaman.eskileriYukle(n - zaman.canliBas < 20 ? ILK_SAYFA : this.#savurma ? HIZLI : SAYFA);
  }

  #kareIste(hemen: boolean) {
    if (this.#kare) return;
    const bekle = this.#girisSonu - performance.now();
    if (bekle > 0 && !hemen) {
      clearTimeout(this.#bostaZ);
      this.#bostaZ = setTimeout(() => this.#gerekli(), bekle);
      return;
    }
    this.#kare = requestAnimationFrame(() => {
      this.#kare = 0;
      this.#buyut();
    });
  }

  /** One frame's worth of rows on the side that needs them more · İhtiyacı çok olan yana bir karelik satır */
  #buyut() {
    if (!this.kutu) return;
    const liste = zaman.ogeler;
    const { ust, alt } = this.#pay();
    let bas = this.#bas;
    let son = this.#son;
    if (bas > 0 && ust < this.#hedefPay && (ust <= alt || son >= liste.length || alt >= this.#hedefPay)) bas = Math.max(0, bas - this.#parca);
    else if (son < liste.length && alt < this.#hedefPay) son = Math.min(liste.length, son + this.#parca);
    else return;
    this.#olcum = performance.now();
    this.#dilimle(liste, bas, son);
  }

  /** Far more on the page than needed: take the far rows away once nothing moves · Sayfada gerekenden çok fazlası var: hiçbir şey kıpırdamazken uzaktaki satırları kaldır */
  #bostaBuda() {
    clearTimeout(this.#bostaZ);
    this.#bostaZ = setTimeout(() => {
      const kutu = this.kutu;
      if (!kutu || this.#savurma) return;
      const { ust, alt } = this.#pay();
      const cok = this.#hedefPay * 3;
      if (ust <= cok && alt <= cok) return;
      const satirlar = [...kutu.querySelectorAll<HTMLElement>("[data-olay-id]")];
      const ustSinir = kutu.scrollTop - this.#hedefPay * 2;
      const altSinir = kutu.scrollTop + kutu.clientHeight + this.#hedefPay * 2;
      const liste = zaman.ogeler;
      const sira = (el: HTMLElement | undefined) => (el ? liste.findIndex((o) => o.olayId === el.dataset.olayId) : -1);
      const ilk = ust > cok ? sira(satirlar.find((e) => this.#ust(e) >= ustSinir)) : -1;
      const sonra = alt > cok ? sira(satirlar.find((e) => this.#ust(e) >= altSinir)) : -1;
      this.#dilimle(liste, ilk > this.#bas ? ilk : this.#bas, sonra > 0 && sonra < this.#son ? sonra : this.#son);
    }, 1200);
  }

  /** "Try again" on the row that says a page did not come · Sayfanın gelmediğini söyleyen satırdaki "Yeniden dene" */
  eskiYeniden = () => {
    zaman.eskiHata = false;
    this.#bosSayfa = 0;
    this.#gerekli(true);
  };

  // ---- Read · Okundu ----

  #okunduPlanla() {
    if (!this.#yapisik || !this.#acildi || zaman.onbellekten) return;
    const son = sonuncu(zaman.ogeler, gercekMi);
    if (!son || son.kendi || son.id === this.#okunan) return;
    clearTimeout(this.#okunduZ);
    this.#okunduZ = setTimeout(async () => {
      // Only what the person can see counts as read; coming back to the app asks again · Yalnızca kişinin görebildiği okunmuş sayılır; uygulamaya dönünce yeniden sorulur
      if (this.#yapisik && bakiliyor() && (await zaman.okundu())) this.#okunan = son.id;
    }, 600);
  }
}
