<!--
  One open room: header (back, avatar, name, encryption chip, call button in 1:1 rooms), timeline and the composer.
  Timeline: grouped by day (sticky date chip) and by sender (5 min, Tek/İlk/Orta/Son corners), "Yeni mesajlar" divider, jump-to-bottom button with
  an unread count, load older on scroll to top, stick to bottom for new messages (also when the keyboard resizes the view), new messages rise in.
  Encryption is said ONCE (header chip, start of the conversation); messages carry only a small status icon. Long press / right click = context menu.
  Açık bir oda: başlık (geri, avatar, ad, şifreleme çipi, 1:1 odalarda arama düğmesi), zaman çizelgesi ve yazma alanı.
  Zaman çizelgesi: güne (yapışkan tarih hapı) ve gönderene (5 dk, Tek/İlk/Orta/Son köşeleri) göre gruplu, "Yeni mesajlar" ayırıcısı, sayılı en alta in düğmesi,
  üste kaydırınca eskileri yükler, yeni mesajda alta yapışır (klavye görünümü yeniden boyutlasa da), yeni mesajlar yükselerek gelir.
  Şifreleme BİR kez söylenir (başlık çipi, konuşmanın başı); mesajlarda yalnızca küçük durum simgesi var. Uzun basma / sağ tık = bağlam menüsü.
  Context menu (long press): a quick reaction bar on top, then only the actions that work for that message (Yanıtla, Düzenle, Kopyala, İlet, Sabitle,
  Sil), gated by ownership and the room's power levels. Nothing can leave this screen black: a load error, a 15 s timeout and any render error
  all end in the mascot error state (the whole screen sits inside a <svelte:boundary>).
  Bağlam menüsü (uzun basma): üstte hızlı tepki çubuğu, altında yalnızca o mesaj için çalışan eylemler (Yanıtla, Düzenle, Kopyala, İlet, Sabitle, Sil);
  sahiplik ve odanın yetki düzeylerine bağlı. Hiçbir şey bu ekranı siyah bırakamaz: yükleme hatası, 15 sn zaman aşımı ve her çizim hatası maskotlu hata
  durumuna varır (ekranın tamamı bir <svelte:boundary> içindedir).
-->
<script lang="ts">
  import { panoyaYaz } from "../pano";
  import { medyaKaydet } from "../api/komutlar";
  import { saatYaz } from "../zaman-bicim";
  import { egri, hareketVar, sureMs } from "../hareket";
  import { odalar } from "../durum/odalar.svelte";
  import { onDestroy, untrack } from "svelte";
  import type { OkuyanKisi, ZamanOgesi } from "../api/tipler";
  import Avatar from "../bilesenler/Avatar.svelte";
  import BosDurum from "../bilesenler/BosDurum.svelte";
  import OzellestirSayfasi from "../bilesenler/OzellestirSayfasi.svelte";
  import OdaBilgisi from "./OdaBilgisi.svelte";
  import Uyeler from "./Uyeler.svelte";
  import OdaIciArama from "../arama-mesaj/OdaIciArama.svelte";
  import { uzunBasma } from "../dokunma";
  import { gorunumStili, sohbetGorunumu } from "../durum/sohbetGorunum.svelte";
  import BaglamMenusu, { type MenuEylemi } from "../bilesenler/BaglamMenusu.svelte";
  import { hizliGecis } from "../durum/hizliGecis.svelte";
  import EsitlemeSeridi from "../bilesenler/EsitlemeSeridi.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import OdaAramasi from "../arama-mesaj/OdaAramasi.svelte";
  import MesajBalonu, { type Konum } from "../bilesenler/MesajBalonu.svelte";
  import MesajBilgisi from "../bilesenler/MesajBilgisi.svelte";
  import MedyaBekleyenler from "../medya/MedyaBekleyenler.svelte";
  import YazmaAlani from "../bilesenler/YazmaAlani.svelte";
  import EmojiSayfasi from "../bilesenler/EmojiSayfasi.svelte";
  import IletSayfasi from "../bilesenler/IletSayfasi.svelte";
  import OkuyanListesi from "../bilesenler/OkuyanListesi.svelte";
  import SabitCubugu from "../bilesenler/SabitCubugu.svelte";
  import KisilerPaneli from "../bilesenler/KisilerPaneli.svelte";
  import GonderilemediSayfasi from "../bilesenler/GonderilemediSayfasi.svelte";
  import SilOnay from "../bilesenler/SilOnay.svelte";
  import TepkiCubugu from "../bilesenler/TepkiCubugu.svelte";
  import TepkiKimler from "../bilesenler/TepkiKimler.svelte";
  import TepkiMenusu from "../bilesenler/TepkiMenusu.svelte";
  import VarlikRozeti from "../bilesenler/VarlikRozeti.svelte";
  import { mesajaGit } from "../arama-mesaj/atla";
  import { gercekOlay, iletilebilir, sil as mesajiSil, sabitle as mesajiSabitle, tepkiVer } from "../mesaj/eylemler";
  import { yazma } from "../durum/yazma.svelte";
  import type { Tepki } from "../api/tipler";
  import { arama } from "../durum/arama.svelte";
  import { ec } from "../arama-ec/ec.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { duzen } from "../durum/duzen.svelte";
  import { klavye, type OdaKlavye } from "../klavyeKisayol.svelte";
  import { kullaniciKartiAc } from "../durum/kullaniciKarti.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { uyeler } from "../durum/uyeler.svelte";
  import { varlik } from "../durum/varlik.svelte";
  import { yazanMetniKur } from "../durum/yazanlar.svelte";
  import { zaman } from "../durum/zaman.svelte";
  import { t, type Anahtar } from "../i18n";
  import { gunEtiketi } from "../zaman-bicim";
  import SohbetZemini from "../bilesenler/SohbetZemini.svelte";
  import { GRUP_ARALIGI } from "../gruplama";

  let { odaId }: { odaId: string } = $props();

  // A call running in this room that we are not in: the header's call button becomes a green "Katıl" (no separate strip above the app).
  // Bu odada süren ve içinde olmadığımız arama: başlıktaki arama düğmesi yeşil "Katıl" olur (uygulamanın üstünde ayrı şerit yok).
  const surenArama = $derived(!ec.etkin ? ec.aktifler[odaId] : undefined);
  const katilinabilir = $derived(!!surenArama && !surenArama.benIcinde);
  function aramayaKatil() {
    const o = odalar.liste.find((x) => x.id === odaId);
    if (o) ec.katil({ id: o.id, ad: o.ad, avatarHarf: o.avatarHarf, avatarMxc: o.avatarMxc, dm: o.dm, sesli: o.dm });
  }

  // This room's header, kept until the screen is gone: jumping straight to another room clears `zaman.bilgi` while this screen is still
  // drawn, and reading it then crashed the whole room. · Bu odanın başlığı, ekran gidene dek tutulur: doğrudan başka odaya geçmek,
  // bu ekran hâlâ çizilirken `zaman.bilgi`yi siler; o an okumak bütün odayı çökertiyordu.
  const buOda = untrack(() => odaId);
  let sonBilgi: typeof zaman.bilgi = null;
  const bilgi = $derived.by(() => {
    if (zaman.bilgi?.id === buOda) sonBilgi = zaman.bilgi;
    return sonBilgi;
  });

  let kutu: HTMLDivElement | undefined = $state();
  /** Height of the floating header: the timeline starts below it and scrolls under it · Yüzen başlığın yüksekliği: çizelge onun altından başlar, altına kayar */
  let tepeYuk = $state(64);
  /** Height of the floating composer: the timeline ends above it and scrolls under it · Yüzen yazma alanının yüksekliği: çizelge onun üstünde biter, altına kayar */
  let altYuk = $state(76);
  let kutuBoyu = 0;
  let altaYapisik = true;
  /** Mirror of `altaYapisik` for the template (the jump button) · `altaYapisik`in şablon için yansısı (en alta in düğmesi) */
  let altaGorunur = $state(true);
  let oncekiIlkId: string | null = null;
  let oncekiSonId: string | null = null;
  let oncekiBasa = false;
  let oncekiYukseklik = 0;
  /** Number of placeholder rows above the history; sized from the viewport so there is always something to scroll into (about 2 screens, at least 1200px).
   *  Geçmişin üstündeki yer tutucu satır sayısı; görünüm yüksekliğinden hesaplanır, kaydırılacak bir şey hep olsun (yaklaşık 2 ekran, en az 1200px). */
  let iskeletSayisi = $state(26);
  /** Average skeleton row height in px (bubble + gap), only used to size the count · Ortalama iskelet satır yüksekliği (balon + boşluk), yalnızca sayıyı ölçmek için */
  const ISKELET_SATIR_PX = 52;
  // Fixed cycles with coprime lengths: the pattern looks irregular but is identical on every render (nothing flickers or shifts).
  // Uzunlukları aralarında asal sabit döngüler: desen düzensiz görünür ama her çizimde aynıdır (titreme ya da kayma olmaz).
  const ISKELET_TARAF = [0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 0, 1, 1];
  const ISKELET_GENISLIK = [58, 42, 66, 36, 52, 70, 46, 62, 34, 56, 48];
  const ISKELET_YUKSEKLIK = [2.75, 2.35, 3.5, 2.35, 2.75, 4.6, 2.35];
  /** Row `i` of the history skeleton: side, whether the left avatar shows (last of a left run), and size.
   *  Geçmiş iskeletinin `i`. satırı: taraf, sol avatarın görünüp görünmediği (sol dizinin sonuncusu) ve boyut. */
  function iskeletSatiri(i: number) {
    const sag = ISKELET_TARAF[i % ISKELET_TARAF.length] === 1;
    const sonrakiSag = ISKELET_TARAF[(i + 1) % ISKELET_TARAF.length] === 1;
    const oncekiAyni = i > 0 && ISKELET_TARAF[(i - 1) % ISKELET_TARAF.length] === (sag ? 1 : 0);
    return {
      sag,
      avatar: !sag && (sonrakiSag || i === iskeletSayisi - 1),
      grup: oncekiAyni,
      g: ISKELET_GENISLIK[(i * 3) % ISKELET_GENISLIK.length],
      y: ISKELET_YUKSEKLIK[(i * 5) % ISKELET_YUKSEKLIK.length],
    };
  }
  /** Visible timeline snapshot rendered into DOM; older-page prepends are buffered briefly during a high-speed momentum flick. */
  /** DOM'a çizilen görünür zaman çizelgesi; hızlı savurma (momentum) sırasında başa eklenen eski sayfalar kısa süre tamponlanır. */
  let gorunenOgeler = $state.raw<ZamanOgesi[]>([]);
  let bekleyenOgeler: ZamanOgesi[] | null = null;
  /** First visible event row captured right before a list DOM update (offsetTop inside `kutu`, independent of `scrollTop`). */
  /** Liste DOM güncellemesinden hemen önce yakalanan ilk görünür olay satırı (`kutu` içindeki `offsetTop`, `scrollTop`'tan bağımsız). */
  let capa: { olayId: string; offsetTop: number } | null = null;
  /** High-speed momentum scroll tracker: writing `scrollTop` mid-flick cancels inertial scrolling in iOS/WebKit. */
  /** Hızlı savurma (momentum) izleyici: savurma ortasında `scrollTop` yazmak iOS/WebKit'te eylemsizlik kaydırmasını keser. */
  let savurmaAktif = false;
  let savurmaZamanlayici: ReturnType<typeof setTimeout> | undefined;
  let sonKaydirmaMs = 0;
  let sonScrollTop = 0;
  /** Consecutive automatic (non-scroll) pagination attempts that did not change the oldest visible row */
  /** En eski görünür satırı değiştirmeyen ardışık otomatik (kaydırmasız) sayfalama denemeleri */
  let otoBosSayac = 0;
  let otoSonIlk: string | null | undefined = undefined;
  let programatikKaydirma = false;
  let programatikKonum = 0;
  let okunduZamanlayici: ReturnType<typeof setTimeout> | undefined;
  /** Id of the first unread message, remembered while the room stays open (the SDK marker moves once we mark as read) */
  /** İlk okunmamış mesajın kimliği; oda açıkken hatırlanır (okundu işaretleyince SDK işareti kayar) */
  let yeniKilit = $state<string | null>(null);
  let ilkKaydirmaYapildi = false;
  /** Last item the user has seen at the bottom · Kullanıcının altta gördüğü son öğe */
  let sonGorulenId = $state<string | null>(null);
  /** Ids that arrived after the room was opened: they play the rise animation once · Oda açıldıktan sonra gelen kimlikler: yükselme animasyonunu bir kez oynar */
  let yeniGelenler = $state<Record<string, true>>({});
  let kendiGonderildi = false;

  // Skeleton only after 400 ms of waiting (no flash on a quick open). · İskelet yalnızca 400 ms beklenince (hızlı açılışta yanıp sönme olmasın).
  let iskeletZamani = $state(false);
  $effect(() => {
    if (!zaman.yukleniyor) {
      iskeletZamani = false;
      return;
    }
    const z = setTimeout(() => (iskeletZamani = true), 400);
    return () => clearTimeout(z);
  });

  // If the room has not answered in 15 s, show the error state instead of waiting forever (a hung command used to leave an empty dark screen).
  // Oda 15 sn içinde cevap vermediyse sonsuza dek beklemek yerine hata durumunu göster (takılan bir komut boş, karanlık bir ekran bırakıyordu).
  let zamanAsimi = $state(false);
  $effect(() => {
    if (!zaman.yukleniyor || bilgi) {
      zamanAsimi = false;
      return;
    }
    const z = setTimeout(() => (zamanAsimi = true), 15_000);
    return () => clearTimeout(z);
  });
  function yenidenAc() {
    zamanAsimi = false;
    void zaman.kapat().then(() => zaman.ac(odaId));
  }

  // Open on mount (the parent re-creates this component per room with {#key}). · Bağlanınca aç (üst bileşen {#key} ile her odada yeniden kurar).
  $effect(() => {
    const id = odaId;
    untrack(() => zaman.ac(id));
  });
  onDestroy(() => {
    clearTimeout(okunduZamanlayici);
    clearTimeout(savurmaZamanlayici);
    void zaman.kapat(odaId);
  });

  const GERCEK = new Set(["metin", "resim", "diger", "sifre_cozulemedi", "cikartma", "anket", "silindi"]);
  // Kinds the media work adds later still count as real messages. · Medya işinin sonradan ekleyeceği türler de gerçek mesaj sayılır.
  const gercekMi = (o: ZamanOgesi) => GERCEK.has(o.tur) || o.tur === ("video" as string) || o.tur === ("dosya" as string);

  // Latch the "new messages" position the first time the SDK reports it. · SDK bildirince "yeni mesajlar" konumunu bir kez kilitle.
  $effect(() => {
    const ogeler = zaman.ogeler;
    if (yeniKilit) return;
    const i = ogeler.findIndex((o) => o.tur === "okunmamis_ayirici");
    if (i < 0) return;
    const sonraki = ogeler.slice(i + 1).find((o) => gercekMi(o) || o.tur === "arama");
    if (sonraki && !sonraki.kendi) yeniKilit = sonraki.id;
  });

  /** Sets `scrollTop` programmatically so the resulting `scroll` event is not mistaken for a user scroll.
   *  `scrollTop`ı programlı ayarlar; oluşan `scroll` olayı kullanıcı kaydırması sanılmasın. */
  function kaydirAyarla(hedef: number) {
    if (!kutu) return;
    const onceki = kutu.scrollTop;
    kutu.scrollTop = hedef;
    if (kutu.scrollTop !== onceki) {
      programatikKaydirma = true;
      programatikKonum = kutu.scrollTop;
      requestAnimationFrame(() => (programatikKaydirma = false));
    }
  }

  /** Vertical offset of `el` relative to `kutu`'s content top (independent of current `scrollTop`).
   *  `el`'in `kutu` içerik tepesine göre dikey konumu (güncel `scrollTop`'tan bağımsız). */
  function icerikUst(el: HTMLElement): number {
    let ust = 0;
    let dugum: HTMLElement | null = el;
    while (dugum && dugum !== kutu) {
      ust += dugum.offsetTop;
      dugum = dugum.offsetParent as HTMLElement | null;
    }
    return ust;
  }

  /** First message row visible below the floating header and its `offsetTop` inside `kutu`.
   *  When the viewport shows only the top skeleton, every row is below it, so this returns the topmost row in the DOM: that is the anchor
   *  that keeps the user's distance from the old first message after older pages are inserted.
   *  Üst başlığın altında görünür ilk mesaj satırı ve `kutu` içindeki `offsetTop` konumu.
   *  Görünümde yalnızca üstteki iskelet varsa bütün satırlar onun altındadır; bu durumda DOM'daki en üst satır döner: eski sayfalar
   *  eklenince kullanıcının eski ilk mesaja olan uzaklığını koruyan çapa budur. */
  function ilkGorunurOlay(): { olayId: string; offsetTop: number } | null {
    if (!kutu) return null;
    const satirlar = kutu.querySelectorAll<HTMLElement>("[data-olay-id]");
    if (satirlar.length === 0) return null;
    const kutuUst = kutu.getBoundingClientRect().top;
    const sinir = kutuUst + untrack(() => tepeYuk);
    let lo = 0;
    let hi = satirlar.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (satirlar[mid].getBoundingClientRect().bottom <= sinir) lo = mid + 1;
      else hi = mid;
    }
    const el = satirlar[lo];
    const olayId = el?.dataset.olayId;
    if (!el || !olayId) return null;
    return { olayId, offsetTop: icerikUst(el) };
  }

  // CSS `overflow-anchor` is disabled on `.zaman` (WebKitGTK does not support it, and leaving it on in Chromium would
  // double-adjust alongside our JS anchor). We anchor explicitly using `offsetTop` diffs on every platform.
  // `.zaman` üzerinde CSS `overflow-anchor` kapalıdır (WebKitGTK desteklemez, Chromium'da açık kalması JS çapamızla
  // çift düzeltme yapardı). Tüm platformlarda `offsetTop` farkıyla kendimiz sabitleriz.
  let surekliCapa: { olayId: string; offsetTop: number } | null = null;
  function capaTut() {
    surekliCapa = kutu && ilkKaydirmaYapildi && !altaYapisik ? ilkGorunurOlay() : null;
  }
  function capayaDon() {
    // Changing `scrollTop` during momentum scrolling cancels inertial flicks in iOS/WebKit: defer until momentum ends.
    // Hızlı savurma (momentum) sırasında `scrollTop` değiştirmek iOS/WebKit'te savurmayı keser: bitene dek ertele.
    if (savurmaAktif || !kutu || !surekliCapa || altaYapisik) return;
    const el = kutu.querySelector<HTMLElement>(`[data-olay-id="${CSS.escape(surekliCapa.olayId)}"]`);
    if (!el) return;
    const yeniUst = icerikUst(el);
    const fark = yeniUst - surekliCapa.offsetTop;
    if (Math.abs(fark) > 0.5) {
      kaydirAyarla(kutu.scrollTop + fark);
      surekliCapa = { olayId: surekliCapa.olayId, offsetTop: yeniUst };
    }
  }

  /** Commits a buffered older-page update in one frame together with its `offsetTop` anchor measurement.
   *  Tamponlanan eski sayfa güncellemesini `offsetTop` çapa ölçümüyle birlikte tek karede uygular. */
  function bekleyenListeyiUygula() {
    if (!bekleyenOgeler) return;
    const sonraki = bekleyenOgeler;
    bekleyenOgeler = null;
    capa = kutu && ilkKaydirmaYapildi && !altaYapisik ? ilkGorunurOlay() : null;
    gorunenOgeler = sonraki;
  }

  /** Called when momentum scrolling stops (`scrollend` or idle timeout): applies any deferred history page or resize fix.
   *  Savurma kaydırması bitince (`scrollend` ya da durulma zamanlayıcısı) ertelenen eski sayfayı ya da boyut düzeltmesini uygular. */
  function savurmaBitti() {
    clearTimeout(savurmaZamanlayici);
    savurmaZamanlayici = undefined;
    if (!savurmaAktif && !bekleyenOgeler) return;
    savurmaAktif = false;
    if (bekleyenOgeler) {
      bekleyenListeyiUygula();
    } else {
      capayaDon();
      capaTut();
    }
  }

  /** Event id (or unique id) of the oldest rendered message row, used to stop empty automatic pagination.
   *  Çizilen en eski mesaj satırının olay kimliği (veya tekil kimliği); boş otomatik sayfalamayı durdurmak için. */
  function ilkListeOlayi(): string | null {
    for (const g of gunler) {
      for (const s of g.satirlar) {
        if (s.tur === "oge") return s.oge.olayId ?? s.oge.id;
      }
    }
    return null;
  }

  /** Requests older messages whenever the top buffer is short (scroll, list update or resize).
   *  Üst tampon kısaldığında eski mesajları ister (kaydırma, liste güncellemesi veya boyut değişimi). */
  function eskiGerekli(kaydirmadan = false) {
    if (!kutu || !ilkKaydirmaYapildi || zaman.onbellekten || zaman.yukleniyor || zaman.eskiYukleniyor || zaman.basaUlasildi || zaman.hata || zamanAsimi) return;
    // Ask well ahead of the top (about 5 screens, at least 3200px): even a hard flick stays inside loaded history.
    // Tepeye epey kala iste (yaklaşık 5 ekran, en az 3200px): sert bir savurma bile yüklü geçmişin içinde kalır.
    if (kutu.scrollTop >= Math.max(3200, kutu.clientHeight * 5)) return;
    if (!kaydirmadan) {
      const ilk = ilkListeOlayi();
      if (otoSonIlk !== undefined && ilk === otoSonIlk) {
        if (otoBosSayac >= 9) {
          otoBosSayac = 10;
          return;
        }
        otoBosSayac++;
      } else {
        otoBosSayac = 0;
        otoSonIlk = ilk;
      }
    }
    oncekiYukseklik = kutu.scrollHeight;
    void zaman.eskileriYukle();
  }

  // Decide whether to commit `zaman.ogeler` right now or buffer a mid-flick prepend, and capture the anchor's `offsetTop`
  // BEFORE Svelte mutates the DOM for the next item list (or swaps the top skeleton for "Start of the chat").
  // `zaman.ogeler` güncellemesini şimdi mi işleyeceğimize yoksa savurma ortasında tamponlayacağımıza karar ver;
  // Svelte DOM'u değiştirmeden ÖNCE (veya üstteki iskelet "Sohbetin başı" ile değişmeden önce) çapa satırın `offsetTop`'ını ölç.
  $effect.pre(() => {
    const gelen = zaman.ogeler;
    void yeniKilit;
    void zaman.basaUlasildi;
    const mevcut = untrack(() => gorunenOgeler);
    const mevcutIlk = mevcut[0]?.id;
    const yalnizBasaEklendi =
      ilkKaydirmaYapildi &&
      !altaYapisik &&
      mevcut.length > 0 &&
      gelen.length > mevcut.length &&
      !!mevcutIlk &&
      gelen[0]?.id !== mevcutIlk &&
      gelen.some((o, i) => i > 0 && o.id === mevcutIlk);
    // Changing `scrollTop` mid-momentum interrupts inertial scrolling in iOS/WebKit. While the user is still far enough
    // from the top skeleton, keep the DOM untouched until momentum settles (or they near the skeleton), then commit + anchor
    // in a single pre-paint frame so the screen neither stalls nor jumps.
    // Savurma ortasında `scrollTop` değiştirmek iOS/WebKit'te ivmeli kaydırmayı keser. Kullanıcı üstteki iskelete hâlâ
    // yeterince uzakken DOM'a dokunmayıp savurma bitince (ya da iskelete yaklaşınca) tek bir boyama-öncesi karede ekle ve tuttur.
    const tepeyeUzak = !!kutu && kutu.scrollTop > Math.max(320, kutu.clientHeight * 0.75);
    if (yalnizBasaEklendi && savurmaAktif && tepeyeUzak) {
      bekleyenOgeler = gelen;
      return;
    }
    capa = kutu && ilkKaydirmaYapildi && !altaYapisik ? ilkGorunurOlay() : null;
    bekleyenOgeler = null;
    gorunenOgeler = gelen;
  });

  // After every DOM commit (runs post-DOM, pre-paint in one frame): keep the view anchored to the exact pixel.
  // Her DOM güncellemesinden sonra (DOM sonrası, boyama öncesi tek karede çalışır): görünümü tam pikselinde tut.
  $effect(() => {
    const ogeler = gorunenOgeler;
    const ilkId = ogeler[0]?.id ?? null;
    const sonId = ogeler.at(-1)?.id ?? null;
    const basa = zaman.basaUlasildi;
    const anlikCapa = capa;
    capa = null;
    void yeniKilit;

    // Mark what arrived at the bottom since the last run (not older pages added on top, not the first load).
    // Son çalışmadan beri altta gelenleri işaretle (üste eklenen eski sayfaları ve ilk yüklemeyi değil).
    if (ilkKaydirmaYapildi && oncekiSonId && sonId !== oncekiSonId) {
      const i = ogeler.findIndex((o) => o.id === oncekiSonId);
      if (i >= 0) {
        for (const o of ogeler.slice(i + 1)) {
          if (!gercekMi(o)) continue;
          // Own messages animate once, when sent; their later id swap (local echo → real event) must not replay it.
          // Giden mesajlar gönderilirken bir kez canlanır; sonraki kimlik değişimi (yerel yankı → gerçek olay) tekrar oynatmamalı.
          if (o.kendi && !kendiGonderildi) continue;
          yeniGelenler[o.id] = true;
          if (o.kendi) kendiGonderildi = false;
        }
      }
    }
    oncekiSonId = sonId;

    if (!kutu) return;
    if (!ilkKaydirmaYapildi && ogeler.length > 0) {
      // A list from memory is only a preview: the real one decides where to open. · Bellekten gelen liste yalnızca ön izlemedir: nerede açılacağına gerçeği karar verir.
      ilkKaydirmaYapildi = !zaman.onbellekten;
      const yeni = yeniKilit ? kutu.querySelector<HTMLElement>(`[data-yeni]`) : null;
      if (yeni) {
        // Open at the first unread message. · İlk okunmamış mesajda aç.
        altaYapisik = false;
        kaydirAyarla(kutu.scrollTop + yeni.getBoundingClientRect().top - kutu.getBoundingClientRect().top - tepeYuk - 40);
        // A short room may already show everything: no scroll event will come, so measure. · Kısa oda zaten her şeyi gösteriyor olabilir: kaydırma olayı gelmez, ölç.
        altaYapisik = kutu.scrollHeight - kutu.scrollTop - kutu.clientHeight < 80;
        if (altaYapisik) okunduPlanla();
      } else {
        kaydirAyarla(kutu.scrollHeight);
      }
    } else if (!altaYapisik && ((ilkId !== oncekiIlkId && oncekiIlkId !== null) || basa !== oncekiBasa)) {
      // Older messages were prepended (or the top skeleton swapped to "Start of the chat"):
      // shift scrollTop by the anchor's exact `offsetTop` delta in one frame so the message being read never moves.
      // Üste eski mesajlar eklendi (ya da üstteki iskelet "Sohbetin başı"na döndü):
      // okunan mesaj hiç kıpırdamasın diye tek karede çapanın tam `offsetTop` farkı kadar `scrollTop` ekle.
      const el = anlikCapa ? kutu.querySelector<HTMLElement>(`[data-olay-id="${CSS.escape(anlikCapa.olayId)}"]`) : null;
      if (el && anlikCapa) {
        const fark = icerikUst(el) - anlikCapa.offsetTop;
        if (Math.abs(fark) > 0.5) kaydirAyarla(kutu.scrollTop + fark);
      } else {
        // No anchor row existed (empty list before): the height delta is the only reference left.
        // Çapa satır yoktu (önceki liste boştu): geriye yalnızca yükseklik farkı kalır.
        kaydirAyarla(kutu.scrollTop + (kutu.scrollHeight - oncekiYukseklik));
      }
    } else if (altaYapisik) {
      kaydirAyarla(kutu.scrollHeight);
    }
    oncekiIlkId = ilkId;
    oncekiBasa = basa;
    oncekiYukseklik = kutu.scrollHeight;
    altaGorunur = altaYapisik;
    if (altaYapisik) sonGorulenId = sonId;
    capaTut();
    eskiGerekli();
    if (altaYapisik) okunduPlanla();
  });

  // When a page finishes loading (even if filtered events left the visible list unchanged), keep requesting while still inside the top threshold.
  // Bir sayfa yüklenmesi bittiğinde (süzülen olaylar görünür listeyi değiştirmese bile), hâlâ üst eşiğin içindeysek sonraki sayfayı hemen iste.
  $effect(() => {
    if (zaman.eskiYukleniyor || zaman.yukleniyor || zaman.onbellekten || zaman.basaUlasildi || zaman.hata || zamanAsimi) return;
    untrack(() => eskiGerekli());
  });

  // Keyboard / window resize: stay glued to the newest message, and listen to `scrollend` for momentum settle.
  // Klavye / pencere boyutu değişince en yeni mesaja yapışık kal ve savurma bitişi için `scrollend` dinle.
  $effect(() => {
    const el = kutu;
    if (!el) return;
    const g = new ResizeObserver(() => {
      if (!kutu) return;
      kutuBoyu = kutu.clientHeight - altYuk;
      // Grow the skeleton with the viewport (never shrink below the default) so a tall screen still has ~2 screens to scroll into.
      // İskeleti görünümle birlikte büyüt (varsayılanın altına inmez); uzun ekranda da kaydırılacak ~2 ekran kalsın.
      iskeletSayisi = Math.max(26, Math.ceil(Math.max(1200, kutu.clientHeight * 2.2) / ISKELET_SATIR_PX));
      if (altaYapisik) {
        kaydirAyarla(kutu.scrollHeight);
        capaTut();
      } else if (!savurmaAktif) {
        capayaDon();
        capaTut();
      }
      eskiGerekli();
    });
    g.observe(el);
    // Late images make the content taller · Geç yüklenen görseller içeriği uzatır
    if (el.firstElementChild) g.observe(el.firstElementChild);
    el.addEventListener("scrollend", savurmaBitti, { passive: true });
    return () => {
      g.disconnect();
      el.removeEventListener("scrollend", savurmaBitti);
    };
  });

  function okunduPlanla() {
    let son: ZamanOgesi | undefined;
    const ogeler = zaman.ogeler;
    for (let i = ogeler.length - 1; i >= 0; i--) {
      if (gercekMi(ogeler[i])) {
        son = ogeler[i];
        break;
      }
    }
    if (!son || son.kendi) return;
    clearTimeout(okunduZamanlayici);
    okunduZamanlayici = setTimeout(() => zaman.okundu(), 600);
  }

  function kaydir() {
    if (!kutu) return;
    const kullanici = !programatikKaydirma || Math.abs(kutu.scrollTop - programatikKonum) > 2;
    programatikKaydirma = false;
    const alttaydi = altaYapisik;
    // The box itself changed size (keyboard, emoji panel): this is not the user scrolling away, stay glued. · Kutunun boyu değişti (klavye, emoji paneli): kullanıcı kaydırmadı, yapışık kal.
    if (kutu.clientHeight - altYuk !== kutuBoyu) {
      kutuBoyu = kutu.clientHeight - altYuk;
      if (altaYapisik) {
        kaydirAyarla(kutu.scrollHeight);
        return;
      }
    }
    if (kullanici) {
      otoBosSayac = 0;
      otoSonIlk = undefined;
      const simdi = performance.now();
      const dt = simdi - sonKaydirmaMs;
      const hiz = dt > 0 && dt < 250 ? Math.abs(kutu.scrollTop - sonScrollTop) / dt : 0;
      sonKaydirmaMs = simdi;
      sonScrollTop = kutu.scrollTop;
      savurmaAktif = hiz > 0.6;
      clearTimeout(savurmaZamanlayici);
      savurmaZamanlayici = setTimeout(savurmaBitti, 110);
      // If the user is already nearing the top skeleton, flush any buffered older page immediately so they scroll straight into messages.
      // Kullanıcı üstteki iskelete yaklaştıysa tamponlanan eski sayfayı hemen yerleştir ki doğrudan mesajların içine kaysın.
      if (bekleyenOgeler && kutu.scrollTop <= Math.max(320, kutu.clientHeight * 0.75)) {
        savurmaAktif = false;
        bekleyenListeyiUygula();
      }
    }
    // Two thresholds, so the button does not flicker at the edge. · İki eşik; düğme sınırda titremesin.
    altaYapisik = kutu.scrollHeight - kutu.scrollTop - kutu.clientHeight < (alttaydi ? 160 : 60);
    altaGorunur = altaYapisik;
    if (altaYapisik) {
      sonGorulenId = zaman.ogeler.at(-1)?.id ?? null;
      if (!alttaydi) okunduPlanla();
    }
    capaTut();
    eskiGerekli(kullanici);
  }

  function asagiIn() {
    if (!kutu) return;
    // Far away: jump near the end first, so the smooth part is always short. · Uzaktaysa önce sona yakın atla; yumuşak kısım hep kısa olsun.
    const uzak = kutu.scrollHeight - kutu.clientHeight * 2.5;
    if (kutu.scrollTop < uzak) kutu.scrollTop = uzak;
    const hareket = hareketVar();
    kutu.scrollTo({ top: kutu.scrollHeight, behavior: hareket ? "smooth" : "instant" });
  }

  async function gonder(metin: string, html: string | null, yanitOlayId: string | null, bahsedilenler: string[] = [], odaBahset = false) {
    altaYapisik = true;
    kendiGonderildi = true;
    try {
      await zaman.gonder(metin, html, yanitOlayId, bahsedilenler, odaBahset);
    } catch (e) {
      bildirim.goster(t(`hata.${(e as { tur: string }).tur}` as Anahtar), 4000, { tur: "hata" });
    }
  }

  async function yenidenDene(ogeId: string) {
    try {
      await zaman.yenidenDene(ogeId);
    } catch {
      bildirim.goster(t("oda.yenidenDeneHata"), 4000, { tur: "hata" });
    }
  }

  async function vazgec(oge: ZamanOgesi) {
    try {
      await zaman.vazgec(oge.id);
    } catch {
      bildirim.goster(t("hata.diger"), 4000, { tur: "hata" });
    }
  }

  // Ask once per failed message; `sorulan` is not reactive on purpose. · Başarısız mesaj başına bir kez sor; `sorulan` bilerek reaktif değil.
  let basarisizHedef = $state<ZamanOgesi | null>(null);
  const sorulan = new Set<string>();
  $effect(() => {
    const b = zaman.ogeler.find((o) => o.kendi && o.durum === "hata" && !sorulan.has(o.id));
    if (!b || untrack(() => basarisizHedef)) return;
    sorulan.add(b.id);
    basarisizHedef = b;
  });

  // ---- Layers owned by the room: info, members, customize sheet, in-chat search · Odanın sahip olduğu katmanlar: bilgi, üyeler, özelleştir sayfası, sohbet içi arama ----
  let bilgiAcik = $state(false);
  let uyelerAcik = $state(false);
  let ozellestirAcik = $state(false);
  let aramaAcik = $state(false);
  let aramaVim = $state(false);
  let aramaApi: { adim: (yon: -1 | 1) => string | null; odakla: () => void; kapat: () => void } | null = null;
  let aramaDurum = $state({ sira: 0, toplam: 0 });
  /** Words of the CURRENT results and the events they matched: only those bubbles highlight (others keep their formatting).
   *  GÜNCEL sonuçların kelimeleri ve eşleştikleri olaylar: yalnızca o balonlar vurgulanır (diğerleri biçimini korur). */
  let aramaVurgu = $state.raw<{ sorgu: string; idler: Set<string> }>({ sorgu: "", idler: new Set() });
  let aktifOlay = $state<string | null>(null);
  let aramaSorgu = $state("");
  const gorunum = $derived(sohbetGorunumu.al(odaId));

  // ---- Context menu: only actions that really work · Bağlam menüsü: yalnızca gerçekten çalışan eylemler ----
  let menu = $state<{ x: number; y: number; oge: ZamanOgesi } | null>(null);
  let hizliTepki = $state<{ x: number; y: number; oge: ZamanOgesi } | null>(null);
  // Sheets opened from the menu · Menüden açılan sayfalar
  let tepkiSecici = $state<{ oge: ZamanOgesi; capa: DOMRect | null } | null>(null);
  let tepkiKimlerHedef = $state<{ oge: ZamanOgesi; anahtar: string } | null>(null);
  let okuyanHedef = $state<{ oge: ZamanOgesi; capa: DOMRect | null } | null>(null);
  let bilgiHedef = $state<{ oge: ZamanOgesi; capa: DOMRect | null } | null>(null);
  // A Matrix read receipt sits only on the newest event a person has read, so whoever read a later message has read this one too.
  // Matrix'te okundu bilgisi yalnızca kişinin okuduğu en yeni olayda durur; sonraki bir mesajı okuyan bunu da okumuştur.
  function sonrakiOkuyanlar(oge: ZamanOgesi): ZamanOgesi["okuyanlar"] {
    const ogeler = zaman.ogeler;
    const i = ogeler.findIndex((o) => o.id === oge.id);
    if (i < 0) return [];
    const sonraki = ogeler.slice(i + 1);
    // Someone who wrote after it has read it as well; their read time is unknown, so none is shown.
    // Sonrasında yazan kişi de okumuştur; okuma saati bilinmediği için saat gösterilmez.
    const yazanlar = sonraki
      .filter((o) => !o.kendi && o.olayId && (o.metin !== null || o.medya !== null))
      .map((o) => ({ id: o.gonderen, ad: o.gonderenAd, avatarMxc: o.gonderenAvatarMxc, zaman: null }));
    return [...sonraki.flatMap((o) => o.okuyanlar ?? []), ...yazanlar];
  }
  let silHedef = $state<ZamanOgesi | null>(null);
  let iletHedef = $state<ZamanOgesi | null>(null);

  /** Live readers already exclude the sender in `zaman.rs`; guard only if stale/mock data includes them. */
  /** Canlı okuyanlar `zaman.rs`'te göndereni zaten eler; yalnızca eski/örnek veride varsa süz. */
  function okuyanlarIcin(oge: ZamanOgesi): OkuyanKisi[] {
    return oge.okuyanlar.some((k) => k.id === oge.gonderen)
      ? oge.okuyanlar.filter((k) => k.id !== oge.gonderen)
      : oge.okuyanlar;
  }

  async function medyayiKaydet(oge: ZamanOgesi) {
    try {
      const ad = await medyaKaydet(oge.medya!.kaynakId);
      bildirim.goster(t("menu.kaydedildi", { ad }), 3500, { tur: "tamam" });
    } catch {
      bildirim.goster(t("hata.diger"), 4000, { tur: "hata" });
    }
  }
  /** One line that tells what the message is · Mesajın ne olduğunu söyleyen tek satır */
  const ozet = (o: ZamanOgesi) => o.metin || o.medya?.dosyaAdi || t("menu.mesaj");

  async function panoya(metin: string) {
    // navigator.clipboard can be missing/blocked in a webview: say so instead of failing silently. · navigator.clipboard webview'da olmayabilir/engellenebilir: sessizce başarısız olmak yerine söyle.
    try {
      await panoyaYaz(metin);
      bildirim.goster(t("bildirim.kopyalandi"), 4000, { tur: "tamam" });
    } catch {
      bildirim.goster(t("bildirim.kopyalanamadi"), 4000, { tur: "hata" });
    }
  }

  function eylemleriKur(oge: ZamanOgesi, konum: DOMRect | null = null): MenuEylemi[] {
    const liste: MenuEylemi[] = [];
    const gercek = gercekOlay(oge);
    const okuyanListe = okuyanlarIcin(oge);
    // The four frequent ones are tiles, the rest a list. · Sık kullanılan dördü karo, gerisi liste.
    if (gercek) liste.push({ ikon: "yanitla", etiket: t("menu.yanitla"), karo: true, calistir: () => yazma.yanitla(oge) });
    if (oge.metin) liste.push({ ikon: "kopya", etiket: t("menu.kopyala"), karo: true, calistir: () => void panoya(oge.metin!) });
    if (gercek && iletilebilir(oge)) liste.push({ ikon: "ilet", etiket: t("menu.ilet"), karo: true, calistir: () => (iletHedef = oge) });
    if (oge.duzenlenebilir) liste.push({ ikon: "kalem", etiket: t("menu.duzenle"), karo: true, calistir: () => yazma.duzenleBaslat(oge) });
    if (gercek && zaman.sabitleyebilir) liste.push({ ikon: "sabitle", etiket: oge.sabit ? t("menu.sabitiKaldir") : t("menu.sabitle"), calistir: () => void mesajiSabitle(oge, !oge.sabit) });
    const adres = /https?:\/\/[^\s<>"]+/.exec(oge.metin ?? "")?.[0];
    if (adres) liste.push({ ikon: "atac", etiket: t("menu.adresKopyala"), calistir: () => void panoya(adres) });
    if (oge.medya && !oge.medya.ilerleme) liste.push({ ikon: "asagi", etiket: t("menu.kaydet"), calistir: () => void medyayiKaydet(oge) });
    if (okuyanListe.length > 0) liste.push({ ikon: "tikCift", etiket: t("menu.gorenler", { n: okuyanListe.length }), calistir: () => (okuyanHedef = { oge, capa: konum }) });
    if (oge.olayId) liste.push({ ikon: "bilgi", etiket: t("mesajBilgi.menu"), calistir: () => (bilgiHedef = { oge, capa: konum }) });
    if (gercek) liste.push({ ikon: "dosya", etiket: t("menu.mesajBaglantisi"), calistir: () => void panoya(`https://matrix.to/#/${encodeURIComponent(odaId)}/${encodeURIComponent(oge.olayId!)}`) });
    if (oge.kendi && oge.durum === "hata") liste.push({ ikon: "yenile", etiket: t("eylem.yenidenDene"), calistir: () => void yenidenDene(oge.id) });
    if (oge.kendi && !oge.olayId && oge.durum !== "gonderildi") liste.push({ ikon: "cop", etiket: oge.durum === "hata" ? t("menu.sil") : t("gonderilemedi.iptal"), tehlike: true, calistir: () => void vazgec(oge) });
    if (oge.silinebilir) liste.push({ ikon: "cop", etiket: t("menu.sil"), tehlike: true, calistir: () => (silHedef = oge) });
    return liste;
  }
  const menuEylemleri = $derived(menu ? eylemleriKur(menu.oge, new DOMRect(menu.x, menu.y, 0, 0)) : []);
  const menuTepkiler = $derived(new Set(menu?.oge.tepkiler.filter((r) => r.benim).map((r) => r.anahtar) ?? []));
  const hizliTepkiTepkiler = $derived(new Set(hizliTepki?.oge.tepkiler.filter((r) => r.benim).map((r) => r.anahtar) ?? []));
  const seciliOge = $derived(klavye.seciliId ? zaman.ogeler.find((o) => o.olayId === klavye.seciliId) ?? null : null);

  function menuAc(x: number, y: number, oge: ZamanOgesi) {
    if (eylemleriKur(oge).length === 0 && !gercekOlay(oge)) return;
    menu = { x, y, oge };
  }

  /** Event id currently in view (selected row, else newest when at bottom, else centred visible row) for Ctrl+O. */
  /** Ctrl+O için şu an bakılan olay kimliği (seçili satır, yoksa en alttayken en yeni, yoksa ortadaki görünür satır). */
  function mevcutKonum(): string | null {
    if (klavye.seciliId) return klavye.seciliId;
    if (!kutu) return null;
    const satirlar = [...kutu.querySelectorAll<HTMLElement>(".satir[data-olay-id]")];
    if (satirlar.length === 0) return null;
    if (altaYapisik) return satirlar.at(-1)?.dataset.olayId ?? null;
    const kr = kutu.getBoundingClientRect();
    const orta = (kr.top + untrack(() => tepeYuk) + kr.bottom - untrack(() => altYuk)) / 2;
    let enYakin: HTMLElement | null = null;
    let enAz = Infinity;
    for (const s of satirlar) {
      const r = s.getBoundingClientRect();
      const d = Math.abs((r.top + r.bottom) / 2 - orta);
      if (d < enAz) {
        enAz = d;
        enYakin = s;
      }
    }
    return enYakin?.dataset.olayId ?? null;
  }

  // Keyboard shortcuts act on the open room through this. · Klavye kısayolları açık odada bununla iş görür.
  $effect(() => {
    const k: OdaKlavye = {
      odaId: buOda,
      kutu: () => kutu,
      seciliOge: () => seciliOge,
      konum: mevcutKonum,
      enYeniId: () => {
        for (let i = zaman.ogeler.length - 1; i >= 0; i--) {
          if (zaman.ogeler[i].olayId) return zaman.ogeler[i].olayId;
        }
        return null;
      },
      aramaAcik: () => aramaAcik,
      sabitleyebilir: () => zaman.sabitleyebilir,
      ara: (metin?: string, vim = false) => {
        aramaVim = vim;
        if (metin !== undefined) aramaSorgu = metin;
        if (aramaAcik) {
          if (metin === undefined) aramaApi?.odakla();
          else document.querySelector<HTMLInputElement>('.oda .cubuk input[type="search"]')?.blur();
        } else {
          aramaAcik = true;
        }
      },
      aramaKapat: () => {
        if (aramaApi) aramaApi.kapat();
        else aramaAcik = false;
      },
      aramaAdim: (yon) => aramaApi?.adim(yon) ?? null,
      enAlta: asagiIn,
      olayaAtla: (olayId) => void mesajaGit(buOda, olayId, false),
      menu: (o, x, y) => menuAc(x, y, o),
      menuVar: (o) => gercekOlay(o) || eylemleriKur(o).length > 0,
      yanitla: (o) => {
        if (gercekOlay(o)) yazma.yanitla(o);
      },
      duzenle: (o) => {
        if (o.duzenlenebilir) yazma.duzenleBaslat(o);
      },
      sil: (o) => {
        if (o.silinebilir) silHedef = o;
      },
      tepki: (o, x, y) => {
        if (gercekOlay(o)) hizliTepki = { x, y, oge: o };
      },
      kopyala: (o) => {
        if (o.metin) void panoya(o.metin);
      },
      sabitle: (o) => {
        if (gercekOlay(o) && zaman.sabitleyebilir) void mesajiSabitle(o, !o.sabit);
      },
      ilet: (o) => {
        if (gercekOlay(o) && iletilebilir(o)) iletHedef = o;
      },
      profil: (o) => {
        if (o.gonderen) kullaniciKartiAc(o.gonderen, buOda, o.gonderenAd, o.gonderenAvatarMxc);
      },
    };
    klavye.oda = k;
    return () => {
      if (klavye.oda === k) klavye.oda = null;
    };
  });

  // Mirror in-room search state to the mode indicator and sync message selection while browsing matches in Normal mode.
  // Oda içi arama durumunu kip göstergesine yansıt ve Normal kipte eşleşmeleri gezerken mesaj seçimini eşle.
  $effect(() => {
    klavye.aramaAcik = aramaAcik;
    klavye.aramaSira = aramaAcik ? aramaDurum.sira : 0;
    klavye.aramaToplam = aramaAcik ? aramaDurum.toplam : 0;
    if (aramaAcik && aramaSorgu.trim()) klavye.sonArama.set(buOda, aramaSorgu.trim());
    if (aramaAcik && aktifOlay && !klavye.odakAramada) klavye.seciliId = aktifOlay;
    return () => {
      if (klavye.oda?.odaId === buOda) {
        klavye.aramaAcik = false;
        klavye.aramaSira = 0;
        klavye.aramaToplam = 0;
      }
    };
  });

  function tepkiKimleri(oge: ZamanOgesi, r: Tepki) {
    tepkiKimlerHedef = { oge, anahtar: r.anahtar };
  }

  // ---- 1:1 chats: double tick on my messages up to the one the other person has read (or replied after) ----
  // ---- 1:1 sohbetler: karşı kişinin okuduğu (veya ardından yanıt yazdığı) mesaja kadar benim mesajlarımda çift tik ----
  const okunanlar = $derived.by(() => {
    const k = new Set<string>();
    if (!aranabilir) return k;
    let son = -1;
    for (let i = zaman.ogeler.length - 1; i >= 0; i--) {
      const o = zaman.ogeler[i];
      if ((gercekMi(o) && !o.kendi) || okuyanlarIcin(o).length > 0) {
        son = i;
        break;
      }
    }
    for (let i = 0; i <= son; i++) if (zaman.ogeler[i].kendi) k.add(zaman.ogeler[i].id);
    return k;
  });

  // ---- Day and sender grouping · Gün ve gönderen gruplama ----
  type Satir = { tur: "oge"; oge: ZamanOgesi; ilk: boolean; son: boolean; uzak: boolean } | { tur: "yeni" };
  interface Gun { id: string; zaman: number | null; satirlar: Satir[] }

  // Row and day objects are reused while their items and grouping flags stay the same, so unchanged days/bubbles skip re-renders.
  // Satır ve gün nesneleri öğeleri ile gruplama bayrakları aynı kaldıkça yeniden kullanılır; değişmeyen gün/balonlar yeniden çizilmez.
  const YENI_SATIR: Satir = { tur: "yeni" };
  let oncekiSatirlar = new Map<string, Satir & { tur: "oge" }>();
  let oncekiGunler = new Map<string, Gun>();
  const gunler = $derived.by(() => {
    const sonuc: Gun[] = [];
    let gun: Gun = { id: "basla", zaman: null, satirlar: [] };
    sonuc.push(gun);
    let onceki: (Satir & { tur: "oge" }) | null = null;
    // Only rows well above the newest screenfuls skip painting: estimates never touch the part that sticks to the bottom.
    // Yalnızca en yeni ekranların epey üstündeki satırlar boyanmaz: tahminler dibe yapışan kısma hiç dokunmaz.
    const sinir = gorunenOgeler.length - 50;
    for (const [sira, o] of gorunenOgeler.entries()) {
      if (o.tur === "tarih_ayirici") {
        gun = { id: o.id, zaman: o.zaman, satirlar: [] };
        sonuc.push(gun);
        onceki = null;
        continue;
      }
      if (o.tur === "okunmamis_ayirici") continue;
      if (o.id === yeniKilit) {
        gun.satirlar.push(YENI_SATIR);
        onceki = null;
      }
      const s: Satir & { tur: "oge" } = { tur: "oge", oge: o, ilk: true, son: true, uzak: sira < sinir };
      const grupluMu = (x: ZamanOgesi) => x.tur !== "arama";
      if (onceki && grupluMu(o) && grupluMu(onceki.oge) && onceki.oge.gonderen === o.gonderen && o.zaman - onceki.oge.zaman < GRUP_ARALIGI) {
        onceki.son = false;
        s.ilk = false;
      }
      gun.satirlar.push(s);
      onceki = s;
    }
    const yeniSatirlar = new Map<string, Satir & { tur: "oge" }>();
    const yeniGunler = new Map<string, Gun>();
    const doluGunler: Gun[] = [];
    for (const g of sonuc) {
      if (g.satirlar.length === 0) continue;
      for (let i = 0; i < g.satirlar.length; i++) {
        const x = g.satirlar[i];
        if (x.tur !== "oge") continue;
        const e = oncekiSatirlar.get(x.oge.id);
        const r = e && e.oge === x.oge && e.ilk === x.ilk && e.son === x.son && e.uzak === x.uzak ? e : x;
        yeniSatirlar.set(x.oge.id, r);
        g.satirlar[i] = r;
      }
      const eskiGun = oncekiGunler.get(g.id);
      let ayni = !!eskiGun && eskiGun.zaman === g.zaman && eskiGun.satirlar.length === g.satirlar.length;
      if (ayni && eskiGun) {
        for (let i = 0; i < g.satirlar.length; i++) {
          if (eskiGun.satirlar[i] !== g.satirlar[i]) {
            ayni = false;
            break;
          }
        }
      }
      const sonGun = ayni && eskiGun ? eskiGun : g;
      yeniGunler.set(sonGun.id, sonGun);
      doluGunler.push(sonGun);
    }
    oncekiSatirlar = yeniSatirlar;
    oncekiGunler = yeniGunler;
    return doluGunler;
  });

  const konumu = (s: { ilk: boolean; son: boolean }): Konum => (s.ilk && s.son ? "tek" : s.ilk ? "ilk" : s.son ? "son" : "orta");

  /** New messages from others after the last thing the user saw at the bottom · Kullanıcının altta gördüğü son şeyden sonraki başkalarının mesajları */
  const yeniSayi = $derived.by(() => {
    if (altaGorunur) return 0;
    const hedef = sonGorulenId;
    const kilit = yeniKilit;
    if (!hedef && !kilit) return 0;
    const ogeler = zaman.ogeler;
    let say = 0;
    let kilitSay: number | null = null;
    // Scan from the newest item backwards so we stop as soon as we reach the last seen row without copying arrays.
    // Dizi kopyalamadan en yeni öğeden geriye tara; son görülen satıra ulaşınca hemen dur.
    for (let i = ogeler.length - 1; i >= 0; i--) {
      const o = ogeler[i];
      if (hedef && o.id === hedef) return say;
      if (gercekMi(o) && !o.kendi) say++;
      if (kilit && o.id === kilit) {
        kilitSay = say;
        if (!hedef) return kilitSay;
      }
    }
    return kilitSay ?? 0;
  });

  // Sender names only matter in rooms with more than two people. · Gönderen adları yalnızca ikiden çok kişilik odalarda anlamlıdır.
  const grupOdasi = $derived(!!bilgi && bilgi.uyeSayisi > 2);

  // Calls only in rooms with exactly two joined members. · Arama yalnızca tam iki üyeli odalarda.
  const aranabilir = $derived(!!bilgi && bilgi.uyeSayisi === 2 && !!bilgi.karsiKullanici);
  // Direct chat (1:1): either 2-member callable room or flagged as DM in the room list. · Kişisel sohbet (DM): 2 üyeli aranabilir oda ya da listede DM işaretli.
  const dmMi = $derived(aranabilir || !!odalar.liste.find((o) => o.id === buOda)?.dm);

  // Face stack for the header People button: DM = other person; group = last 3 speakers (enriched/topped up from cached member list when loaded).
  // Başlıktaki Kişiler düğmesi yüz yığını: DM = karşıdaki; grup = son 3 konuşan (üye listesi yüklüyse ondan zenginleştirilir / tamamlanır).
  interface Yuz {
    id: string;
    harf: string;
    mxc: string | null;
  }
  const katilmisUyeler = $derived(uyeler.al(buOda).liste.filter((u) => u.uyelik === "join"));
  const yuzYigini = $derived.by((): Yuz[] => {
    if (!bilgi) return [];
    if (aranabilir && bilgi.karsiKullanici) {
      return [{ id: bilgi.karsiKullanici, harf: bilgi.avatarHarf, mxc: bilgi.avatarMxc }];
    }
    const uyeHarita = new Map(katilmisUyeler.map((u) => [u.kullaniciId, u]));
    const sonuc: Yuz[] = [];
    const goruldu = new Set<string>();
    for (let i = zaman.ogeler.length - 1; i >= 0 && sonuc.length < 3; i--) {
      const o = zaman.ogeler[i];
      if (!o.gonderen || goruldu.has(o.gonderen)) continue;
      if (!gercekMi(o) && o.tur !== "arama") continue;
      goruldu.add(o.gonderen);
      const u = uyeHarita.get(o.gonderen);
      const ad = u?.ad ?? o.gonderenAd;
      sonuc.push({
        id: o.gonderen,
        harf: ad.charAt(0).toUpperCase() || "#",
        mxc: u?.avatarMxc ?? o.gonderenAvatarMxc,
      });
    }
    if (sonuc.length < 3 && katilmisUyeler.length > 0) {
      for (const u of katilmisUyeler) {
        if (sonuc.length >= 3) break;
        if (goruldu.has(u.kullaniciId)) continue;
        goruldu.add(u.kullaniciId);
        sonuc.push({ id: u.kullaniciId, harf: u.ad.charAt(0).toUpperCase() || "#", mxc: u.avatarMxc });
      }
    }
    return sonuc;
  });

  /** Known online member count for group rooms (0 when presence is off or not yet loaded). · Grup odalarında bilinen çevrimiçi üye sayısı (varlık kapalı ya da yüklenmediyse 0). */
  const cevrimiciSayi = $derived.by(() => {
    if (!bilgi || aranabilir) return 0;
    const idler = katilmisUyeler.length > 0 ? katilmisUyeler.map((u) => u.kullaniciId) : yuzYigini.map((y) => y.id);
    return varlik.cevrimiciSayisi(idler);
  });

  const yazanMetni = $derived(yazanMetniKur(zaman.yazanlar));

  /** Call this room: a DM rings the other person, a group starts (or joins) a group call. · Bu odayı ara: DM karşı tarafı çaldırır, grup bir grup araması başlatır (ya da katılır). */
  function odayiAra() {
    if (bilgi) void arama.ara({ id: bilgi.id, ad: bilgi.ad, avatarHarf: bilgi.avatarHarf, avatarMxc: bilgi.avatarMxc });
  }

  /** Unread total across all other chats (excluding this open room), shown on the phone back button. · Açık oda dışındaki diğer sohbetlerdeki okunmamış toplamı (telefonda geri düğmesinde). */
  const digerOkunmamis = $derived(
    odalar.liste.reduce((n, o) => (o.id === buOda || o.davet || o.alan ? n : n + Math.max(o.okunmamis, o.bahsedilme)), 0),
  );

  /** Pulses the badge (or icon) once when a flying top banner lands on this button. · Uçan üst şerit bu düğmeye inince rozeti (ya da simgeyi) bir kez nabızlandırır. */
  function zilNabiz(node: HTMLElement) {
    const inis = () => {
      if (!hareketVar()) return;
      const hedef = node.querySelector<HTMLElement>(".geri-nokta") ?? node.querySelector<HTMLElement>("svg") ?? node;
      const sure = sureMs("--sure-orta") || 200;
      hedef.style.willChange = "transform";
      const temizle = () => {
        if (hedef.style.willChange === "transform") hedef.style.removeProperty("will-change");
      };
      const a = hedef.animate(
        [
          { transform: "scale(1)" },
          { transform: "scale(1.25)", offset: 0.45 },
          { transform: "scale(1)" },
        ],
        { duration: sure, easing: egri("--egri-cikis") },
      );
      a.onfinish = temizle;
      a.oncancel = temizle;
    };
    node.addEventListener("zil-inis", inis);
    return {
      destroy() {
        node.removeEventListener("zil-inis", inis);
      },
    };
  }
</script>

<div class="oda" data-oda-zemin={gorunum.zemin} class:itildi={bilgiAcik || uyelerAcik} style="{gorunumStili(gorunum)};--tepe-yer:{tepeYuk}px;--yazma-yer:{aramaAcik ? 0 : altYuk}px">
<svelte:boundary onerror={(e) => console.error("oda çizimi başarısız", e)}>
  <div class="oda-govde">
  <!-- Floating header: wide screens = single two-storey polished card (C); phone = three separated capsules over messages (B). -->
  {#snippet katilDugmesi(n: number, boyut: number, sayi = true)}
    <!-- 44px tap area, 36px green pill inside. · 44px dokunma alanı, içinde 36px yeşil hap. -->
    <button class="katil-dugme" aria-label={t("arama.ec.suruyor", { n })} title={t("arama.ec.suruyor", { n })} onclick={aramayaKatil}>
      <span class="katil-hap"><Ikon ad="telefon" {boyut} /><span class="katil-metin">{t("arama.ec.katil")}</span>{#if sayi}<span class="katil-sayi">{n}</span>{/if}</span>
    </button>
  {/snippet}
  <!-- Yüzen başlık: geniş ekran = tek iki katlı cilalı kart (C); telefon = mesajların üstünde üç ayrık kapsül (B). -->
  <div class="tepe" class:telefon={!gezinme.genis} data-oda-tepe bind:clientHeight={tepeYuk}>
    {#if gezinme.genis}
      <div class="kart">
        <header class="ust">
          {#if duzen.listeGizli}
            <button class="simge-dugme geri" data-zil-hedef="yanPanel" use:zilNabiz aria-label={t("klavye.listeAc")} title="{t("klavye.listeAc")} (Ctrl+B)" onclick={() => duzen.degistir()}><Ikon ad="yanPanel" /></button>
          {/if}
          <!-- Tap = room info, long press = customize sheet (both tactile) · Dokun = oda bilgisi, uzun bas = özelleştir sayfası (ikisi de dokunsal) -->
          {#if bilgi}
            <button class="kimlik" aria-label={t("oda.bilgiAc")} onclick={() => (bilgiAcik = true)} use:uzunBasma={{ ac: () => (ozellestirAcik = true) }}>
              <Avatar harf={bilgi.avatarHarf} mxc={bilgi.avatarMxc} boyut={40} anahtar={bilgi.id} />
              <span class="adlar">
                <span class="ad-satir"><span class="ad">{bilgi.ad}</span>{#if bilgi.sifreli}<span class="kilit" role="img" aria-label={t("oda.sifreli")}><Ikon ad="kilit" boyut={14} /></span>{/if}</span>
                {@render altSatir()}
              </span>
            </button>
          {:else}
            <!-- The header keeps its shape while the room opens. · Oda açılırken başlık biçimini korur. -->
            <div class="kimlik bekle" aria-hidden="true"><span class="b-yuz parilti"></span><span class="b-ad parilti"></span></div>
          {/if}
          <OdaAramasi {odaId} />
          {#if bilgi}
            <button
              class="kisiler-dugme"
              class:tonlu={duzen.kisilerAcik}
              aria-label={duzen.kisilerAcik ? t("baslik.kisilerKapat") : t("baslik.kisilerAc")}
              aria-pressed={duzen.kisilerAcik}
              title="{t("baslik.kisiler")} (Ctrl+Shift+L)"
              onclick={() => duzen.kisilerDegistir()}
            >
              {@render yuzler(24)}
              {#if !aranabilir}<span class="kisiler-sayi">{bilgi.uyeSayisi}</span>{/if}
            </button>
            <span class="ayrac" aria-hidden="true"></span>
          {/if}
          <button class="simge-dugme" class:tonlu={aramaAcik} aria-label={t("mesajAra.odadaAra")} aria-pressed={aramaAcik} use:hizliGecis onclick={() => (aramaAcik = true)}><Ikon ad="ara" /></button>
          {#if katilinabilir && surenArama}
            {@render katilDugmesi(surenArama.katilimcilar.length, 18)}
          {:else if bilgi}
            <button class="simge-dugme" aria-label={t("oda.sesliAra")} onclick={odayiAra}><Ikon ad="telefon" /></button>
          {/if}
          {#if bilgi}
            <button class="simge-dugme" aria-label={t("baslik.bilgi")} onclick={() => (bilgiAcik = true)}><Ikon ad="bilgi" /></button>
          {/if}
        </header>
        <SabitCubugu {odaId} idler={zaman.sabitler} />
        <EsitlemeSeridi />
      </div>
    {:else}
      <header class="kapsuller">
        <!-- Landscape phone keeps the list beside the room, so no back button. · Yatay telefonda liste odanın yanında durur; geri düğmesi gerekmez. -->
        {#if !gezinme.yatay}
        <button
          class="simge-dugme geri kapsul"
          data-zil-hedef="geri"
          use:zilNabiz
          aria-label={digerOkunmamis > 0 ? t("oda.digerOkunmamis", { n: digerOkunmamis }) : t("oda.geri")}
          onclick={() => gezinme.odaKapat()}
        >
          <Ikon ad="geri" />
          <!-- A dot, not a number: a count beside "back" read as this room's own unread (design 10). The label still says how many.
               Sayı değil nokta: "geri"nin yanındaki sayı bu odanın okunmamışı gibi okunuyordu (tasarım 10). Etiket kaç tane olduğunu yine söyler. -->
          {#if digerOkunmamis > 0}<span class="geri-nokta" aria-hidden="true"></span>{/if}
        </button>
        {/if}

        {#if bilgi}
          {#if dmMi}
            <button class="kapsul kapsul-kimlik" aria-label={t("oda.bilgiAc")} onclick={() => (bilgiAcik = true)} use:uzunBasma={{ ac: () => (ozellestirAcik = true) }}>
              <Avatar harf={bilgi.avatarHarf} mxc={bilgi.avatarMxc} boyut={32} anahtar={bilgi.id} />
              <span class="adlar">
                <span class="ad-satir"><span class="ad">{bilgi.ad}</span>{#if bilgi.sifreli}<span class="kilit" role="img" aria-label={t("oda.sifreli")}><Ikon ad="kilit" boyut={13} /></span>{/if}</span>
                {@render altSatir()}
              </span>
            </button>
          {:else}
            <!-- Group room capsule: room identity on the left, compact stacked members trigger (up to 3 + count) on the right.
                 Grup oda kapsülü: solda oda kimliği, sağda en çok 3 küçük avatar + sayı gösteren üyeler düğmesi. -->
            <div class="kapsul kapsul-oda">
              <button type="button" class="kapsul-kimlik-ic" aria-label={t("oda.bilgiAc")} onclick={() => (bilgiAcik = true)} use:uzunBasma={{ ac: () => (ozellestirAcik = true) }}>
                <Avatar harf={bilgi.avatarHarf} mxc={bilgi.avatarMxc} boyut={32} anahtar={bilgi.id} />
                <span class="adlar">
                  <span class="ad-satir"><span class="ad">{bilgi.ad}</span>{#if bilgi.sifreli}<span class="kilit" role="img" aria-label={t("oda.sifreli")}><Ikon ad="kilit" boyut={13} /></span>{/if}</span>
                  {#if zaman.yazanlar.length > 0}
                    <span class="alt"><span class="alt-yaziyor" role="status">{yazanMetni}</span></span>
                  {:else if cevrimiciSayi > 0}
                    <span class="alt"><span class="cevrimici"><i class="cevrimici-nokta" aria-hidden="true"></i>{t("baslik.cevrimici", { n: cevrimiciSayi })}</span></span>
                  {/if}
                </span>
              </button>
              <span class="kapsul-ayrac" aria-hidden="true"></span>
              <button
                type="button"
                class="kapsul-uyeler"
                aria-label={t("oda.uyelerAc", { n: bilgi.uyeSayisi })}
                onclick={() => (uyelerAcik = true)}
              >
                {@render yuzler(18)}
                <span class="kapsul-uye-sayi">{bilgi.uyeSayisi}</span>
              </button>
            </div>
          {/if}
        {:else}
          <div class="kapsul kapsul-kimlik bekle" aria-hidden="true"><span class="b-yuz kucuk parilti"></span><span class="b-ad parilti"></span></div>
        {/if}

        <!-- Design 10 (thumb layout): the top bar holds identity and the call only. Search in chat and room settings live in "+"
             (under the thumb), people in the room capsule; the call stays up here (used rarely, a stretch is fine) and turns into
             "Katıl" while one is running.
             Tasarım 10 (başparmak düzeni): üst çubukta yalnızca kimlik ve arama. Sohbette ara ve oda ayarları "+"da (başparmağın altında),
             kişiler oda kapsülünde; arama burada kalır (seyrek kullanılır, uzanmak sorun değil) ve sürerken "Katıl"a döner. -->
        {#if bilgi}
          <div class="kapsul kapsul-eylem">
            {#if katilinabilir && surenArama}
              {@render katilDugmesi(surenArama.katilimcilar.length, 18, false)}
            {:else}
              <button class="simge-dugme" aria-label={t("oda.sesliAra")} onclick={odayiAra}><Ikon ad="telefon" boyut={20} /></button>
            {/if}
          </div>
        {/if}
        <OdaAramasi {odaId} />
      </header>
      {#if zaman.sabitler.length > 0}
        <div class="telefon-sabit"><SabitCubugu {odaId} idler={zaman.sabitler} /></div>
      {/if}
      <div class="telefon-esitle"><EsitlemeSeridi /></div>
    {/if}
  </div>

  <SohbetZemini resim={gorunum.resim} resimAnahtari={odaId} karart={gorunum.karart} />
  <div class="zaman-sarmal">
    <div class="zaman" bind:this={kutu} onscroll={kaydir}>
      <div class="sutun">
        {#if zaman.hata}
          <!-- A room that cannot be opened as a chat (a space) says so; everything else is a normal load error. · Sohbet olarak açılamayan oda (alan) bunu söyler; gerisi normal yükleme hatası. -->
          <BosDurum maskot="hata" baslik={t("oda.acilamadi")} metin={zaman.hata.tur === "oda_turu" ? t("hata.oda_turu") : t("oda.acilamadiAlt")} eylem={zaman.hata.tur === "oda_turu" ? undefined : t("oda.yeniden")} onEylem={yenidenAc} />
        {:else if zamanAsimi}
          <BosDurum maskot="hata" baslik={t("oda.acilamadi")} metin={t("oda.zamanAsimi")} eylem={t("oda.yeniden")} onEylem={yenidenAc} />
        {:else}
          {#if zaman.basaUlasildi && gorunenOgeler.length > 0 && bilgi}
            <!-- Start of the conversation (design section 13) · Konuşmanın başı (tasarım bölüm 13) -->
            <div class="basi">
              <span class="basi-kutu"><Ikon ad="kilit" boyut={24} /></span>
              <strong>{t("oda.basinaGeldin")}</strong>
              {#if bilgi.sifreli}<span>{bilgi.karsiKullanici && bilgi.uyeSayisi === 2 ? t("oda.basiSifreliDm", { ad: bilgi.ad }) : t("oda.basiSifreliGrup")}</span>{/if}
            </div>
          {:else if !zaman.yukleniyor && gorunenOgeler.length > 0}
            <!-- Message-bubble skeleton rows at the top until the start of the room is reached: scrolling never stalls and older messages replace them cleanly. -->
            <!-- Odanın başına ulaşılana dek en üstte mesaj balonu biçiminde iskelet satırları: kaydırma hiç takılmaz, eski mesajlar zıplamadan yerlerine oturur. -->
            <div
              class="gecmis-iskelet"
              role={zaman.eskiYukleniyor ? "status" : undefined}
              aria-busy={zaman.eskiYukleniyor}
              aria-label={zaman.eskiYukleniyor ? t("oda.eskiYukleniyor") : undefined}
              aria-hidden={!zaman.eskiYukleniyor ? "true" : undefined}
            >
              <!-- Tall enough to keep scrolling while a page loads; real rows take its place and the anchor keeps the view still. -->
              <!-- Sayfa yüklenirken kaydırmaya devam etmeye yetecek uzunlukta; gerçek satırlar yerine geçer, çapa görünümü yerinde tutar. -->
              {#each { length: iskeletSayisi } as _, i (i)}
                {@const r = iskeletSatiri(i)}
                <div class="iskelet" class:sag={r.sag} class:grup={r.grup}>
                  {#if !r.sag}<span class="iskelet-av parilti" class:gizli={!r.avatar}></span>{/if}
                  <span class="iskelet-balon parilti" style:width="{r.g}%" style:height="{r.y}em"></span>
                </div>
              {/each}
            </div>
          {/if}

          {#if zaman.yukleniyor && gorunenOgeler.length === 0 && iskeletZamani}
            <!-- Skeleton while the first page loads · İlk sayfa yüklenirken iskelet -->
            {#each [0, 1, 2, 3, 4] as i (i)}
              <div class="iskelet" class:sag={i % 2 === 1}><span class="parilti" style:width="{i % 2 ? 46 : 62}%"></span></div>
            {/each}
          {/if}

          {#each gunler as gun (gun.id)}
            <section class="gun">
              {#if gun.zaman !== null}<div class="tarih"><span>{gunEtiketi(gun.zaman)}</span></div>{/if}
              {#each gun.satirlar as s (s.tur === "oge" ? s.oge.id : "__yeni__")}
                {#if s.tur === "yeni"}
                  <div class="yeni" data-yeni><span>{t("oda.yeniMesajlar")}</span></div>
                {:else}
                  <MesajBalonu oge={s.oge} konum={konumu(s)} uzak={s.uzak} gonderenGoster={grupOdasi} yeni={!!yeniGelenler[s.oge.id]} vurgulu={menu?.oge.id === s.oge.id || hizliTepki?.oge.id === s.oge.id} secili={!!s.oge.olayId && klavye.seciliId === s.oge.olayId} eslesme={aramaAcik && !!aktifOlay && s.oge.olayId === aktifOlay} vurguSorgu={aramaAcik && s.oge.olayId && aramaVurgu.idler.has(s.oge.olayId) ? aramaVurgu.sorgu : ""} dm={aranabilir} okundu={okunanlar.has(s.oge.id)} yanitla={(o) => yazma.yanitla(o)} {tepkiKimleri} okuyanlarAc={(o, c) => (okuyanHedef = { oge: o, capa: c ?? null })} {yenidenDene} vazgec={(o) => void vazgec(o)} {menuAc} />
                {/if}
              {/each}
            </section>
          {/each}
          <!-- Media still being compressed (before the SDK's local echo takes over) · Hâlâ sıkıştırılan medya (SDK'nın yerel yankısı devralmadan önce) -->
          <MedyaBekleyenler {odaId} />
          {#if !zaman.yukleniyor && zaman.ogeler.length === 0}<p class="orta">{t("oda.bos")}</p>{/if}
        {/if}
      </div>
    </div>
  </div>

  {#if aramaAcik}
    <OdaIciArama
      {odaId}
      onkapat={() => { aramaAcik = false; aramaVim = false; }}
      bind:aktifOlay
      bind:sorgu={aramaSorgu}
      vimKipi={aramaVim}
      adimBagla={(a) => (aramaApi = a)}
      durumDegis={(d) => (aramaDurum = d)}
      vurguDegis={(v) => (aramaVurgu = v)}
    />
  {:else}
    <YazmaAlani
      {odaId}
      sifreli={bilgi?.sifreli ?? false}
      sohbetteAra={() => (aramaAcik = true)}
      odaAyarlari={dmMi ? undefined : () => gezinme.odaAyarAc({ odaId })}
      kisiBilgisi={dmMi && bilgi?.karsiKullanici ? () => kullaniciKartiAc(bilgi.karsiKullanici!, buOda, bilgi.ad, bilgi.avatarMxc) : undefined}
      {gonder}
      altta={altaGorunur}
      {yeniSayi}
      enAlta={asagiIn}
      {seciliOge}
      bind:yukseklik={altYuk}
    />
  {/if}
  </div>

  {#if gezinme.genis && duzen.kisilerAcik}
    <KisilerPaneli {odaId} {bilgi} dm={aranabilir} kaplama={duzen.kisilerKaplama} onkapat={() => duzen.kisilerKapat()} />
  {/if}

  {#if bilgiAcik}
    <OdaBilgisi {odaId} onkapat={() => (bilgiAcik = false)} uyelerAc={() => (uyelerAcik = true)} gorunumAc={() => (ozellestirAcik = true)} ara={() => { bilgiAcik = false; aramaAcik = true; }} />
  {/if}
  {#if uyelerAcik}<Uyeler {odaId} onkapat={() => (uyelerAcik = false)} />{/if}

  {#snippet failed(_hata, sifirla)}
    <!-- Last line of defence: a render error ends here, with a way back, instead of a black screen. · Son savunma hattı: çizim hatası siyah ekran yerine burada, geri dönüş yoluyla biter. -->
    <div class="oda-govde">
      <div class="tepe"><header class="ust">
        {#if !gezinme.genis}<button class="simge-dugme geri" aria-label={t("oda.geri")} onclick={() => gezinme.odaKapat()}><Ikon ad="geri" /></button>{/if}
      </header></div>
      <BosDurum maskot="hata" baslik={t("oda.acilamadi")} metin={t("oda.cizimHatasi")} eylem={t("oda.yeniden")} onEylem={sifirla} />
    </div>
  {/snippet}
</svelte:boundary>
</div>

{#snippet altSatir()}
  {#if zaman.yazanlar.length > 0}
    <span class="alt"><span class="alt-yaziyor" role="status">{yazanMetni}</span></span>
  {:else if bilgi && aranabilir && bilgi.karsiKullanici}
    <span class="alt"><VarlikRozeti kullaniciId={bilgi.karsiKullanici} /></span>
  {:else if bilgi}
    <span class="alt">
      <span class="uye">{t("oda.uyeler", { n: bilgi.uyeSayisi })}</span>
      {#if cevrimiciSayi > 0}
        <span class="alt-ayrac" aria-hidden="true">·</span>
        <span class="cevrimici"><i class="cevrimici-nokta" aria-hidden="true"></i>{t("baslik.cevrimici", { n: cevrimiciSayi })}</span>
      {/if}
    </span>
  {/if}
{/snippet}

{#snippet yuzler(boyut: number)}
  {#if yuzYigini.length > 0}
    <span class="yuz-yigini" aria-hidden="true">
      {#each yuzYigini as y (y.id)}
        <span class="yuz-oge"><Avatar harf={y.harf} mxc={y.mxc} {boyut} yaricap={Math.round(boyut * 0.28)} anahtar={y.id} /></span>
      {/each}
    </span>
  {:else}
    <Ikon ad="kisi" boyut={18} />
  {/if}
{/snippet}

{#if ozellestirAcik}<OzellestirSayfasi {odaId} onkapat={() => (ozellestirAcik = false)} />{/if}

{#snippet tepkiUst(kapat: () => void)}
  {#if menu}
    {@const hedef = menu.oge}
    {@const konum = new DOMRect(menu.x, menu.y, 0, 0)}
    <TepkiCubugu
      benim={menuTepkiler}
      sec={(e) => { void tepkiVer(hedef, e); kapat(); }}
      dahaFazla={() => {
        // Read the {@const} values BEFORE closing: they are lazy and `menu` is null afterwards (this threw, so the picker never opened).
        // {@const} değerlerini kapatmadan ÖNCE oku: tembeldirler ve sonra `menu` null olur (bu hata fırlatıyordu, seçici hiç açılmıyordu).
        const secici = { oge: hedef, capa: konum };
        kapat();
        tepkiSecici = secici;
      }}
    />
  {/if}
{/snippet}
{#if menu && (menuEylemleri.length > 0 || gercekOlay(menu.oge))}
  <BaglamMenusu x={menu.x} y={menu.y} eylemler={menuEylemleri} ust={gercekOlay(menu.oge) ? tepkiUst : undefined} onizleme={{ ad: menu.oge.kendi ? t("menu.sen") : menu.oge.gonderenAd, zaman: saatYaz(menu.oge.zaman), metin: ozet(menu.oge) }} onkapat={() => (menu = null)} />
{/if}
{#if hizliTepki}
  {@const hedef = hizliTepki.oge}
  {@const konum = new DOMRect(hizliTepki.x, hizliTepki.y, 0, 0)}
  <TepkiMenusu
    x={hizliTepki.x}
    y={hizliTepki.y}
    benim={hizliTepkiTepkiler}
    sec={(e) => void tepkiVer(hedef, e)}
    dahaFazla={() => (tepkiSecici = { oge: hedef, capa: konum })}
    onkapat={() => (hizliTepki = null)}
  />
{/if}

{#if tepkiSecici}
  {@const hedef = tepkiSecici.oge}
  {@const benimTepkiler = new Set(hedef.tepkiler.filter((r) => r.benim).map((r) => r.anahtar))}
  <EmojiSayfasi
    capa={tepkiSecici.capa}
    benim={benimTepkiler}
    ekle={(e) => { void tepkiVer(hedef, e); tepkiSecici = null; }}
    onkapat={() => (tepkiSecici = null)}
  />
{/if}
{#if tepkiKimlerHedef}
  <TepkiKimler tepkiler={tepkiKimlerHedef.oge.tepkiler} {odaId} baslangic={tepkiKimlerHedef.anahtar} onkapat={() => (tepkiKimlerHedef = null)} />
{/if}
{#if okuyanHedef}
  <OkuyanListesi
    kisiler={okuyanlarIcin(okuyanHedef.oge)}
    {odaId}
    capa={okuyanHedef.capa}
    onkapat={() => (okuyanHedef = null)}
  />
{/if}
{#if bilgiHedef}
  <MesajBilgisi
    oge={bilgiHedef.oge}
    sonrakiOkuyanlar={sonrakiOkuyanlar(bilgiHedef.oge)}
    {odaId}
    odaSifreli={bilgi?.sifreli ?? false}
    capa={bilgiHedef.capa}
    onkapat={() => (bilgiHedef = null)}
  />
{/if}
{#if silHedef}
  {@const hedef = silHedef}
  <SilOnay baskasininki={!hedef.kendi} onay={() => void mesajiSil(hedef)} onkapat={() => (silHedef = null)} />
{/if}
{#if basarisizHedef}
  {@const b = basarisizHedef}
  <GonderilemediSayfasi oge={b} yeniden={() => void yenidenDene(b.id)} sil={() => void vazgec(b)} onkapat={() => (basarisizHedef = null)} />
{/if}
{#if iletHedef}<IletSayfasi oge={iletHedef} {odaId} onkapat={() => (iletHedef = null)} />{/if}

<style>
  /* The room moves aside under its info page (same parallax as list → room). · Oda, bilgi sayfasının altında kenara çekilir (liste → oda ile aynı paralaks). */
  /* Only the room itself moves (body + people panel). Sheets and dialogs opened from room info are also children of .oda; they are
     position: fixed, and pushing them left the sheet cut off and the scrim half covering the screen.
     Yalnızca odanın kendisi kayar (gövde + kişiler paneli). Oda bilgisinden açılan alt sayfalar ve pencereler de .oda'nın çocuğudur;
     position: fixed'dirler ve onları itmek alt sayfayı kesik, perdeyi ekranın yarısında bırakıyordu. */
  .oda > :global(:is(.oda-govde, [data-kisiler-paneli])) { transition: transform var(--sure-ekran) var(--egri-ac); }
  .oda.itildi > :global(:is(.oda-govde, [data-kisiler-paneli])) { transform: translate3d(-25%, 0, 0); }
  .oda { position: relative; overflow: hidden; flex: 1; min-height: 0; display: flex; flex-direction: row; min-width: 0; height: 100%; background: var(--sohbet-zemin, var(--zemin)); }
  .oda-govde { position: relative; overflow: hidden; flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; height: 100%; }
  /* Desktop / tablet header: flat bar docked flush to the top edge (no margin, radius or shadow), hairline bottom border,
     translucent `--panel-zemin` so messages scroll smoothly underneath. Phone keeps its three separated floating capsules. */
  /* Masaüstü / tablet başlığı: üst kenara yapışık düz çubuk (kenar boşluğu, yuvarlatma, gölge yok), altta 1px ince çizgi,
     mesajlar altından aksın diye `--panel-zemin`. Telefon üç ayrık yüzen kapsülünü korur. */
  .tepe { position: absolute; z-index: 3; top: 0; left: 0; right: 0; padding: 0; pointer-events: none; }
  .tepe.telefon { padding: calc(8px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right)) 0 calc(12px + env(safe-area-inset-left)); }
  .kart {
    pointer-events: auto;
    overflow: hidden;
    padding-top: env(safe-area-inset-top);
    border-radius: 0;
    box-shadow: none;
    background: var(--panel-zemin);
    border: 0;
    border-bottom: 1px solid var(--kenar-ince);
  }
  .kart :global(.cubuk) { width: 100%; }
  .kart :global(.serit) { border-bottom: 0; border-top: 1px solid var(--kenar-ince); }
  .ust { min-height: 60px; display: flex; align-items: center; gap: 4px; padding: 6px 12px 6px 10px; }
  .geri { position: relative; }
  .kimlik { flex: 1; min-width: 0; min-height: 44px; padding: 4px 10px 4px 6px; display: flex; align-items: center; gap: .625rem; text-align: left; border-radius: 14px; transition: background-color var(--sure-hizli) var(--egri-cikis); }
  @media (hover: hover) {
    .kimlik:hover { background: color-mix(in srgb, var(--yazi) 7%, transparent); }
  }
  .kimlik:active { background: color-mix(in srgb, var(--yazi) 12%, transparent); }
  .adlar { flex: 1; min-width: 0; display: grid; }
  .ad-satir { display: flex; align-items: center; gap: 5px; min-width: 0; }
  .kilit { flex: none; display: inline-flex; color: var(--cozum); }
  .b-yuz { width: 40px; height: 40px; border-radius: 10px; flex: none; }
  .b-yuz.kucuk { width: 32px; height: 32px; border-radius: 8px; }
  .b-ad { width: 96px; max-width: 45%; height: 14px; border-radius: 7px; }
  .ad { font-weight: 600; font-size: .9375rem; line-height: 1.25; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .alt { display: flex; align-items: center; gap: 5px; min-width: 0; font-size: .75rem; line-height: 1.25; color: var(--yazi-2); white-space: nowrap; overflow: hidden; }
  .alt-yaziyor { color: var(--vurgu); font-weight: 500; overflow: hidden; text-overflow: ellipsis; }
  .uye { overflow: hidden; text-overflow: ellipsis; }
  .alt-ayrac { flex: none; opacity: .7; }
  .cevrimici { flex: none; display: inline-flex; align-items: center; gap: 4px; color: var(--cozum); font-weight: 500; }
  .cevrimici-nokta { width: 6px; height: 6px; border-radius: 50%; background: var(--cozum); flex: none; }

  /* Header People button (face stack + count) and thin divider · Başlıktaki Kişiler düğmesi (yüz yığını + sayı) ve ince ayraç */
  .kisiler-dugme {
    flex: none;
    min-height: 44px;
    padding: 0 10px;
    border-radius: 14px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--yazi);
    --yuz-kenar: var(--yuzey-2);
    transition: background-color var(--sure-hizli) var(--egri-cikis), color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .kisiler-dugme:not(.tonlu):hover { background: color-mix(in srgb, var(--yazi) 7%, transparent); }
  }
  .kisiler-dugme:not(.tonlu):active { background: color-mix(in srgb, var(--yazi) 12%, transparent); }
  .kisiler-dugme.tonlu { background: var(--ton); color: var(--ton-ustu); --yuz-kenar: var(--ton); }
  .yuz-yigini { display: inline-flex; align-items: center; }
  .yuz-oge { display: inline-flex; border-radius: 8px; border: 2px solid var(--yuz-kenar); }
  .yuz-oge + .yuz-oge { margin-left: -7px; }
  .kisiler-sayi { font-size: .8125rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  .ayrac { flex: none; width: 1px; height: 20px; background: var(--kenar-ince); margin: 0 2px; }

  /* Phone B separated capsules over messages (no background gradient) · Telefon B mesajların üstünde üç ayrık kapsül (zemin geçişi yok) */
  .katil-dugme { flex: none; min-height: 44px; padding: 0 4px; display: inline-flex; align-items: center; }
  .katil-hap {
    display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 12px 0 10px; border-radius: 18px;
    background: var(--cozum); color: var(--zemin); font-weight: 600; font-size: .875rem; white-space: nowrap;
  }
  .katil-sayi { min-width: 20px; height: 20px; padding: 0 6px; box-sizing: border-box; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; font-size: .75rem; background: color-mix(in srgb, var(--zemin) 18%, transparent); }
  .katil-dugme:active .katil-hap { opacity: .85; }
  /* Narrow phones: icon only, so the room name keeps its place (the label stays for screen readers). · Dar telefon: yalnız simge, oda adı yerini korur (etiket ekran okuyucuda kalır). */
  @media (max-width: 360px) { .kapsuller .katil-metin { display: none; } .kapsuller .katil-hap { padding: 0 10px; } }
  .katil-dugme:focus-visible { outline: none; }
  .katil-dugme:focus-visible .katil-hap { outline: 2px solid var(--vurgu); outline-offset: 2px; }
  .kapsuller { display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0; pointer-events: none; }
  .kapsul {
    pointer-events: auto;
    background: var(--panel-zemin);
    border: 1px solid var(--kenar-ince);
    border-radius: 24px;
    height: 46px;
    min-height: 46px;
  }
  .kapsul.geri { width: 46px; min-width: 46px; }
  .kapsul.geri { position: relative; }
  .geri-nokta { position: absolute; top: 9px; right: 8px; width: 10px; height: 10px; border-radius: 50%; background: var(--vurgu); box-shadow: 0 0 0 2px var(--yuzey-2); }
  /* The room capsule takes all the room between back and the call (design 10): a short name no longer leaves a hole on the right,
     and the whole width is one big tap target for room info.
     Oda kapsülü geri ile arama arasındaki bütün yeri alır (tasarım 10): kısa ad sağda boşluk bırakmaz, bütün genişlik oda bilgisi
     için tek büyük dokunma hedefidir. */
  .kapsul-kimlik {
    flex: 1 1 auto;
    min-width: 0;
    padding: 0 16px 0 7px;
    display: flex;
    align-items: center;
    gap: 10px;
    text-align: left;
    max-width: 100%;
  }
  .kapsul-kimlik:active { background: var(--panel-zemin-3); }
  /* Group phone capsule: identity button + hairline + compact stacked members button (fits 320px at 1.35x text scale). */
  /* Grup telefon kapsülü: kimlik düğmesi + ince ayraç + kompakt yüz yığınlı üyeler düğmesi (1.35x yazıda 320px'e sığar). */
  .kapsul-oda {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    overflow: hidden;
    max-width: 100%;
  }
  .kapsul-kimlik-ic {
    flex: 1 1 auto;
    min-width: 0;
    height: 100%;
    min-height: 44px;
    padding: 0 8px 0 7px;
    display: flex;
    align-items: center;
    gap: 8px;
    text-align: left;
    border-radius: 24px 0 0 24px;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  .kapsul-kimlik-ic:active { background: var(--panel-zemin-3); }
  .kapsul-ayrac { flex: none; width: 1px; height: 22px; background: var(--kenar-ince); }
  .kapsul-uyeler {
    flex: none;
    height: 100%;
    min-height: 44px;
    min-width: 44px;
    padding: 0 10px 0 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    color: var(--yazi);
    --yuz-kenar: var(--yuzey-2);
    border-radius: 0 24px 24px 0;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  .kapsul-uyeler:active { background: var(--panel-zemin-3); --yuz-kenar: var(--yuzey-3); }
  .kapsul-uyeler .yuz-oge { border-radius: 6px; border-width: 1.5px; }
  .kapsul-uyeler .yuz-oge + .yuz-oge { margin-left: -6px; }
  .kapsul-uyeler :global(.avatar) {
    width: min(1.125rem, 18px) !important;
    height: min(1.125rem, 18px) !important;
    border-radius: 5px !important;
    font-size: 9px !important;
  }
  .kapsul-uye-sayi { font-size: min(.8125rem, 14px); font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  @media (max-width: 360px) {
    .tepe.telefon { padding-left: calc(8px + env(safe-area-inset-left)); padding-right: calc(8px + env(safe-area-inset-right)); }
    .kapsuller { gap: 6px; }
    .kapsul.geri { width: 44px; min-width: 44px; }
    .kapsul-kimlik-ic { gap: 6px; padding: 0 6px; }
    .kapsul-uyeler { padding: 0 8px 0 6px; gap: 3px; }
    .kapsul-uyeler .yuz-oge + .yuz-oge { margin-left: -7px; }
  }
  .kapsul-eylem { flex: none; display: inline-flex; align-items: center; padding: 0 2px; }
  .telefon-sabit {
    pointer-events: auto;
    margin-top: 6px;
    border-radius: 18px;
    background: var(--panel-zemin);
    border: 1px solid var(--kenar-ince);
    overflow: hidden;
  }
  .telefon-sabit :global(.cubuk) { border-top: 0; }
  .telefon-esitle { pointer-events: auto; margin-top: 6px; }
  .telefon-esitle:empty { margin-top: 0; }
  .telefon-esitle :global(.serit) { border-radius: 16px; border: 1px solid var(--kenar-ince); }
  .zaman-sarmal { contain: layout style; position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; }
  /* Desktop chat zoom (--sohbet-olcek) applies here via font-size so every em inside the timeline scales without zoom/transform.
     overflow-anchor is turned off on purpose: WebKitGTK does not implement it, so we run one explicit offsetTop anchor across all platforms. */
  /* Masaüstü sohbet ölçeği (--sohbet-olcek) burada font-size ile uygulanır; çizelgedeki tüm em değerleri zoom/transform olmadan ölçeklenir.
     overflow-anchor bilerek kapalıdır: WebKitGTK desteklemez, bu yüzden tüm platformlarda tek açık offsetTop çapamızı kullanırız. */
  .zaman { overflow-anchor: none; touch-action: pan-y; position: relative; z-index: 1; flex: 1; min-height: 0; overflow-y: auto; font-size: calc(1rem * var(--sohbet-olcek, 1)); padding: calc(var(--tepe-yer) + 4px) var(--sohbet-yatay-dolgu, .75rem) calc(var(--yazma-yer) + 4px); scroll-padding-top: calc(var(--tepe-yer) + 8px); scroll-padding-bottom: calc(var(--yazma-yer) + 8px); overscroll-behavior: contain; }
  :global([data-yogunluk="kompakt"]) .ust { min-height: 54px; padding: 5px 10px 5px 8px; }
  /* Landscape phone (height <= 500px): header 48px, message column at most 680px and centred (design section 15). */
  /* Yatay telefon (yükseklik <= 500px): başlık 48px, mesaj sütunu en fazla 680px ve ortalı (tasarım bölüm 15). */
  .sutun { width: 100%; }
  @media (max-height: 500px) {
    .tepe.telefon { padding-top: 4px; }
    .ust { min-height: 48px; padding: 1px 8px; }
    .sutun { max-width: 680px; margin: 0 auto; }
  }
  .orta { text-align: center; font-size: .8125em; color: var(--yazi-2); padding: .75em; }
  .basi { display: grid; justify-items: center; gap: .375em; padding: 1.5em 1.5em .5em; text-align: center; font-size: .875em; color: var(--yazi-2); }
  .basi strong { font-family: var(--baslik-tipi); font-size: 1.2em; color: var(--yazi); }
  .basi-kutu { width: 3em; height: 3em; border-radius: .75em; display: inline-flex; align-items: center; justify-content: center; background: var(--ton); color: var(--ton-ustu); margin-bottom: .25em; }

  /* Sticky date chip: sticks to the top while its day scrolls by, bounded by its own <section>. */
  /* Yapışkan tarih hapı: günü kayarken üstte kalır, kendi <section>'ıyla sınırlıdır. */
  .tarih { position: sticky; top: calc(var(--tepe-yer) - 4px); z-index: 2; display: flex; justify-content: center; padding: .5em 0 .25em; pointer-events: none; }
  :global([data-yogunluk="kompakt"]) .tarih { padding: .25em 0 .125em; }
  .tarih span { background: var(--yuzey-2); color: var(--yazi); font-size: .75em; font-weight: 600; padding: .25em .75em; border-radius: .75em; }

  .yeni { display: flex; align-items: center; gap: .75em; margin: .875em 0 .375em; color: var(--vurgu); font-size: .75em; font-weight: 600; }
  .yeni::before, .yeni::after { content: ""; flex: 1; height: 1px; background: var(--vurgu); opacity: .5; }

  .gecmis-iskelet { display: flex; flex-direction: column; gap: .5em; padding: .25em 0 .75em; }
  .iskelet { display: flex; align-items: flex-end; gap: .5em; margin-top: 10px; }
  .gecmis-iskelet .iskelet { margin-top: 0; }
  /* Same-side runs sit closer, like grouped messages; hidden avatar keeps the bubble column aligned · Aynı taraftaki dizi gruplanmış mesajlar gibi yakın durur; gizli avatar balon sütununu hizalı tutar */
  .gecmis-iskelet .iskelet.grup { margin-top: -.25em; }
  .iskelet-av.gizli { visibility: hidden; }
  .iskelet.sag { justify-content: flex-end; }
  .iskelet-av { width: var(--sohbet-avatar, 2em); height: var(--sohbet-avatar, 2em); border-radius: calc(var(--sohbet-avatar, 2em) * 0.25); flex: none; }
  .iskelet span:not(.iskelet-av) { height: 40px; border-radius: var(--balon-r, 1.25em); }
  .iskelet-balon { max-width: min(74%, 28em); border-radius: var(--balon-r, 1.25em); }
  .iskelet:not(.sag) .iskelet-balon { border-bottom-left-radius: 4px; }
  .iskelet.sag .iskelet-balon { border-bottom-right-radius: 4px; background: color-mix(in srgb, var(--ton) 45%, var(--yuzey-2)); }
</style>
