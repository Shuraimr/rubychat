<!--
  Composer bar: one floating pill (emoji / keyboard · text, up to 6 lines · attach · send while there is text). Messages scroll under it. While
  scrolled up a round "go to the newest message" button floats above its right end. Enter sends, Shift+Enter inserts a newline.
  The unsent text is remembered per room as a draft ("Taslak:" in the chat list). While offline a yellow line says messages are queued.
  Yazma çubuğu: yüzen tek hap (emoji / klavye · 6 satıra kadar metin · ek · yazı varken gönder). Mesajlar altından kayar. Yukarı
  kaydırılmışken sağ ucunun üstünde yuvarlak "en yeni mesaja in" düğmesi yüzer. Enter gönderir, Shift+Enter yeni satır ekler.
  Gönderilmemiş yazı oda başına taslak olarak hatırlanır (sohbet listesinde "Taslak:"). Çevrimdışıyken sarı bir satır mesajların sıraya alındığını söyler.
  Also: a strip above the box while replying / editing (✕ cancels), Markdown (**kalın**, *italik*, ~~çizili~~, `kod`, ```blok```, [bağlantı](url), ||spoiler||)
  is sent as an HTML body, "+" also offers a poll, the emoji sheet offers the room's custom emoji and stickers, and "X yazıyor…" shows above the box
  while someone types (and my own typing is announced, throttled).
  Ayrıca: yanıtlarken / düzenlerken kutunun üstünde bir şerit (✕ iptal eder), Markdown HTML gövde olarak gönderilir, "+" bir anket de sunar, emoji
  sayfası odanın özel emojilerini ve çıkartmalarını sunar, biri yazarken kutunun üstünde "X yazıyor…" görünür (kendi yazdığım da, seyreltilerek, bildirilir).
-->
<script lang="ts">
  import { titret } from "../dokunma";
  import { masaustuUygulama } from "../pano";
  import { onDestroy, untrack } from "svelte";
  import { cikartmaGonder as cikartmaYolla, mesajDuzenle, yaziyorBildir } from "../api/komutlar";
  import type { PaketGorseli, ZamanOgesi } from "../api/tipler";
  import {
    bahisleriGuncelle,
    bahisleriTopla,
    bahisUygula,
    htmlBahisleriCikar,
    onerileriSuz,
    tetikBul,
    type BahisKaydi,
    type BahisOnerisi,
    type BahisTetik,
  } from "../bicim/bahis";
  import { markdownCevir } from "../bicim/markdown";
  import { emojiJetonu } from "../emoji/paketler.svelte";
  import TembelKatman from "./TembelKatman.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { gonderEkrani } from "../durum/gonderEkrani.svelte";
  import { odalar } from "../durum/odalar.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { tercihler } from "../durum/tercihler.svelte";
  import { uyeler } from "../durum/uyeler.svelte";
  import { yazma } from "../durum/yazma.svelte";
  import { zaman } from "../durum/zaman.svelte";
  import { hataBildir } from "../mesaj/eylemler";
  import { klavye } from "../klavyeKisayol.svelte";
  import { fareOynadi } from "../fareOynadi";
  import { t } from "../i18n";
  import AnketOlustur from "./AnketOlustur.svelte";
  import { ortulu } from "../ortulu";
  import { yaziyorBildirimiKur } from "../yaziyorBildirim";
  import AsagiIn from "./AsagiIn.svelte";
  import EkTepsisi from "./EkTepsisi.svelte";
  import Avatar from "./Avatar.svelte";
  import Ikon, { type IkonAdi } from "./Ikon.svelte";
  import KisayolIpucu from "./KisayolIpucu.svelte";
  import YanitOnizleme from "./YanitOnizleme.svelte";

  let {
    odaId,
    sifreli,
    gonder,
    altta,
    yeniSayi,
    enAlta,
    seciliOge = null,
    yukseklik = $bindable(0),
    sohbetteAra,
    odaAyarlari,
    kisiBilgisi,
  }: {
    odaId: string;
    sifreli: boolean;
    /** Send: plain text, optional HTML body, optional reply target, mentioned user ids and room flag · Gönder: düz metin, isteğe bağlı HTML gövde, yanıt, bahsedilenler ve oda bayrağı */
    gonder: (metin: string, html: string | null, yanitOlayId: string | null, bahsedilenler: string[], odaBahset: boolean) => void;
    /** The newest message is on screen · En yeni mesaj ekranda */
    altta: boolean;
    /** New messages below the screen · Ekranın altında kalan yeni mesaj sayısı */
    yeniSayi: number;
    /** Go to the newest message · En yeni mesaja git */
    enAlta: () => void;
    /** Message selected via keyboard shortcuts (drives the hint strip) · Klavye kısayollarıyla seçili mesaj (ipucu şeridini sürer) */
    seciliOge?: ZamanOgesi | null;
    /** Measured height of the bar, for the timeline padding · Çubuğun ölçülen yüksekliği, çizelgenin alt boşluğu için */
    yukseklik?: number;
    /** Phone "+" › This chat: open search in chat · Telefon "+" › Bu sohbet: sohbette aramayı aç */
    sohbetteAra?: () => void;
    /** Phone "+" › This chat: open the room settings (group rooms only) · Telefon "+" › Bu sohbet: oda ayarlarını aç (yalnızca grup odaları) */
    odaAyarlari?: () => void;
    /** Phone "+" › This chat: open contact card (DM only) · Telefon "+" › Bu sohbet: kişi bilgisini aç (yalnızca DM) */
    kisiBilgisi?: () => void;
  } = $props();

  // The component is re-created per room ({#key}), so reading the room id once is intended. · Bileşen her odada yeniden kurulur ({#key}); oda kimliğini bir kez okumak bilerek yapılır.
  type EkKaynagi = "galeri" | "kamera" | "dosya" | "anket";
  let deger = $state(untrack(() => odalar.taslaklar[odaId]) ?? "");
  let bahisler = $state<BahisKaydi[]>(untrack(() => [...(odalar.taslakBahisleri[odaId] ?? [])]));
  let oncekiDeger = untrack(() => deger);
  let kutu: HTMLTextAreaElement | undefined = $state();
  let ekAcik = $state(false);
  let kameraAcik = $state(false);
  let anketAcik = $state(false);
  let kok: HTMLDivElement;
  $effect(() => {
    gonderEkrani.alici = { odaId, yazma: kok };
    return () => {
      if (gonderEkrani.alici?.yazma === kok) gonderEkrani.alici = null;
    };
  });
  /** Custom emoji inserted from packs: shortcode → mxc:// (turned into <img> when the message is sent) · Paketlerden eklenen özel emojiler: kısa kod → mxc:// (mesaj yollanırken <img> olur) */
  let ozelEmoji: Record<string, string> = {};

  // ---- @mention autocomplete above the composer · Yazma alanının üstünde @bahsetme önerileri ----
  let bahisTetik = $state<BahisTetik | null>(null);
  let bahisSecili = $state(0);
  /** Index of the '@' dismissed with Esc / outside tap, so it stays closed until the user moves away · Esc / dış dokunma ile kapatılan '@' konumu */
  let kapatilanBas = $state<number | null>(null);
  let bahisListe: HTMLDivElement | undefined = $state();

  const odaUyeleri = $derived(uyeler.al(odaId));
  const bahisOnerileri = $derived.by<BahisOnerisi[]>(() => {
    if (!bahisTetik || (kapatilanBas !== null && kapatilanBas === bahisTetik.bas)) return [];
    return onerileriSuz(
      odaUyeleri.liste,
      bahisTetik.sorgu,
      oturum.ben?.kullaniciId,
      !!odaUyeleri.yetki?.odayiBildirebilir,
      6,
    );
  });
  const bahisAcik = $derived(bahisOnerileri.length > 0);

  $effect(() => {
    if (bahisOnerileri.length === 0 || bahisSecili >= bahisOnerileri.length) bahisSecili = 0;
  });
  $effect(() => {
    if (!bahisAcik || !bahisListe) return;
    (bahisListe.children[bahisSecili] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest" });
  });
  $effect(() => {
    if (bahisAcik) {
      panelKapat();
      ekKapat();
    }
  });

  function bahisKapat() {
    if (bahisTetik) kapatilanBas = bahisTetik.bas;
    bahisTetik = null;
  }
  function bahisTetikGuncelle() {
    if (!kutu) {
      bahisTetik = null;
      return;
    }
    const bas = kutu.selectionStart;
    const son = kutu.selectionEnd;
    if (bas === null || son === null || bas !== son) {
      bahisTetik = null;
      kapatilanBas = null;
      return;
    }
    const tetik = tetikBul(deger, bas);
    if (!tetik || bahisler.some((b) => b.bas === tetik.bas && b.son === tetik.son)) {
      bahisTetik = null;
      kapatilanBas = null;
      return;
    }
    if (kapatilanBas !== null && kapatilanBas !== tetik.bas) kapatilanBas = null;
    const yeniAcildi = !bahisTetik || bahisTetik.bas !== tetik.bas;
    bahisTetik = tetik;
    if (yeniAcildi) {
      bahisSecili = 0;
      const d = uyeler.al(odaId);
      if (!d.yetki && !d.yukleniyor) void uyeler.yukle(odaId);
    }
  }
  function bahisSec(secim: BahisOnerisi) {
    if (!bahisTetik) return;
    titret("tik");
    const sonuc = bahisUygula(deger, bahisler, bahisTetik, secim);
    deger = sonuc.metin;
    oncekiDeger = sonuc.metin;
    bahisler = sonuc.bahisler;
    bahisTetik = null;
    kapatilanBas = null;
    bahisSecili = 0;
    imlecYaz(sonuc.imlec);
    kutu?.focus({ preventScroll: true });
    if (!yazma.duzenle) odalar.taslakYaz(odaId, deger, bahisler);
    yaziyorBildirimi();
  }

  const cevrimdisi = $derived(odalar.esitleme.durum === "cevrimdisi");
  const yazili = $derived(deger.trim().length > 0);

  // ---- Files waiting to go out with this message · Bu mesajla gitmeyi bekleyen dosyalar ----
  const tepsi = gonderEkrani.tepsi(untrack(() => odaId));
  let dosyaGirdisi: HTMLInputElement;
  let ustveriSor = $state(false);
  // An edit is about one old message; the files wait for the next one. · Düzenleme eski bir mesajla ilgilidir; dosyalar sonrakini bekler.
  const dosyali = $derived(tepsi.dolu && !yazma.duzenle);
  const gonderilir = $derived(dosyali ? tepsi.hazir : yazili);
  $effect(() => {
    void tepsi.ogeler.length;
    ustveriSor = false;
  });
  function dosyaSec(k: "galeri" | "kamera" | "dosya") {
    dosyaGirdisi.accept = k === "dosya" ? "" : "image/*,video/*";
    dosyaGirdisi.multiple = k !== "kamera";
    if (k === "kamera") dosyaGirdisi.setAttribute("capture", "environment");
    else dosyaGirdisi.removeAttribute("capture");
    dosyaGirdisi.click();
  }
  function dosyaSecildi() {
    const d = Array.from(dosyaGirdisi.files ?? []);
    dosyaGirdisi.value = "";
    if (d.length) void tepsi.al(d);
    if (masaustuUygulama) kutu?.focus({ preventScroll: true });
  }

  /** Grow with the content up to 6 lines, at most 30% of the screen · İçerikle birlikte 6 satıra, en çok ekranın %30'una kadar büyür */
  function boyutla() {
    if (!kutu) return;
    // Nothing written: one line, nothing to measure. Measuring forces a layout, and every room opens with an empty box.
    // Yazı yok: tek satır, ölçülecek bir şey yok. Ölçmek yerleşim zorlar ve her oda boş kutuyla açılır.
    if (!deger) {
      kutu.style.height = "";
      return;
    }
    kutu.style.height = "auto";
    kutu.style.height = `${Math.min(kutu.scrollHeight, Math.max(44, Math.min(6 * parseFloat(getComputedStyle(kutu).lineHeight) + 28, innerHeight * 0.3)))}px`;
  }
  $effect(() => {
    deger;
    boyutla();
  });

  // The draft can change from outside (user card › Bahset): mirror both text and remembered mentions into the open composer.
  // Taslak dışarıdan değişebilir (kullanıcı kartı › Bahset): hem metni hem hatırlanan bahsetmeleri açık yazma alanına yansıt.
  $effect(() => {
    const tas = odalar.taslaklar[odaId] ?? "";
    const tasBahis = odalar.taslakBahisleri[odaId] ?? [];
    if (untrack(() => yazma.duzenle)) return;
    if (tas !== untrack(() => deger)) {
      deger = tas;
      oncekiDeger = tas;
      bahisler = [...tasBahis];
      bahisTetik = null;
      kapatilanBas = null;
      // Focus only when somebody asked for it: a draft that comes back after a restart must not open the phone keyboard.
      // Yalnızca istenince odaklan: yeniden başlatmadan sonra geri gelen taslak telefonda klavyeyi açmamalı.
      const odakla = odalar.taslakOdagi === odaId;
      if (odakla) odalar.taslakOdagi = null;
      if (kutu && tas) {
        imlecYaz(tas.length);
        if (odakla) kutu.focus({ preventScroll: true });
      }
    }
  });

  // ---- Reply / edit mode · Yanıt / düzenleme kipi ----
  // Editing swaps the box content (and mentions) for the message text; the unsent draft comes back afterwards.
  // Düzenleme kutu içeriğini (ve bahsetmeleri) mesaj metniyle değiştirir; gönderilmemiş taslak sonra geri gelir.
  let taslakYedek = "";
  let taslakBahisYedek: BahisKaydi[] = [];
  let oncekiDuzenle: ZamanOgesi | null = null;
  $effect(() => {
    const d = yazma.duzenle;
    if (d && !oncekiDuzenle) {
      taslakYedek = untrack(() => deger);
      taslakBahisYedek = untrack(() => [...bahisler]);
      const metin = d.metin ?? "";
      deger = metin;
      oncekiDeger = metin;
      bahisler = htmlBahisleriCikar(metin, d.html);
      bahisTetik = null;
      kapatilanBas = null;
      kutu?.focus();
    } else if (!d && oncekiDuzenle) {
      deger = taslakYedek;
      oncekiDeger = taslakYedek;
      bahisler = taslakBahisYedek;
      taslakYedek = "";
      taslakBahisYedek = [];
      bahisTetik = null;
      kapatilanBas = null;
    }
    oncekiDuzenle = d;
  });
  $effect(() => {
    if (yazma.yanit) kutu?.focus();
  });
  // The component is re-created per room; leaving the room cancels the modes. · Bileşen her odada yeniden kurulur; odadan çıkmak kipleri iptal eder.
  onDestroy(() => {
    yazma.iptal();
    bildirim.dur();
  });

  // ---- Typing notice · Yazıyor bildirimi ----
  // Tied to this room: a queued "stopped" must not go to the room I switched to. · Bu odaya bağlı: sıradaki "durdu" geçtiğim odaya gitmemeli.
  const bildirimOdasi = untrack(() => odaId);
  const bildirim = yaziyorBildirimiKur((yaziyor) => yaziyorBildir(bildirimOdasi, yaziyor));
  function yaziyorBildirimi() {
    // Respect privacy toggle, and never announce while editing or on an empty box. · Gizlilik ayarını gözet; düzenlerken ve boş kutuda duyurma.
    if (tercihler.d.gizlilikYaziyorKapat || yazma.duzenle || !deger.trim()) bildirim.dur();
    else bildirim.yazdi();
  }

  function degisti() {
    // Typing into the composer drops any keyboard message selection. · Yazma alanına yazmak klavye mesaj seçimini bırakır.
    klavye.secimBirak();
    const imlec = kutu?.selectionStart ?? deger.length;
    bahisler = bahisleriGuncelle(oncekiDeger, deger, bahisler, imlec);
    oncekiDeger = deger;
    // While editing, the box is not the room draft. · Düzenlerken kutu oda taslağı değildir.
    if (!yazma.duzenle) odalar.taslakYaz(odaId, deger, bahisler);
    bahisTetikGuncelle();
    yaziyorBildirimi();
  }

  function yolla(ustveriyle = false) {
    const metin = deger.trim();
    if (!gonderilir) return;
    if (dosyali && !ustveriyle && tepsi.ogeler.some((o) => tepsi.ustverisiKalir(o))) {
      ustveriSor = true;
      return;
    }
    titret("dokunus");
    bildirim.dur();
    bahisTetik = null;
    kapatilanBas = null;
    const toplanan = bahisleriTopla(deger, bahisler);
    // Markdown → HTML body; `bicim.html` is null when nothing needs formatting. · Markdown → HTML gövde; biçimlenecek bir şey yoksa `bicim.html` null.
    const bicim = markdownCevir(metin, ozelEmoji, toplanan.araliklar);
    const duzenle = yazma.duzenle;
    if (duzenle?.olayId) {
      const id = duzenle.olayId;
      yazma.iptal(); // restores the draft and its mentions through the effect above · yukarıdaki etki taslağı ve bahsetmelerini geri getirir
      void mesajDuzenle(odaId, id, bicim.metin, bicim.html, toplanan.kullanicilar, toplanan.oda).catch(hataBildir);
      ozelEmoji = {};
      return;
    }
    const yanit = yazma.yanit?.olayId ?? null;
    if (dosyali) tepsi.gonder({ metin: metin && bicim.metin, html: metin ? bicim.html : null, bahsedilenler: toplanan.kullanicilar, odaBahset: toplanan.oda, yanitOlayId: yanit });
    else gonder(bicim.metin, bicim.html, yanit, toplanan.kullanicilar, toplanan.oda);
    yazma.iptal();
    ozelEmoji = {};
    bahisler = [];
    deger = "";
    oncekiDeger = "";
    odalar.taslakYaz(odaId, "", []);
  }

  function tus(e: KeyboardEvent) {
    // While the mention list is open, Arrow keys move, Enter/Tab choose (never send) and Esc closes.
    // Bahsetme listesi açıkken ok tuşları gezer, Enter/Tab seçer (asla göndermez), Esc kapatır.
    if (bahisAcik) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        bahisSecili = (bahisSecili + 1) % bahisOnerileri.length;
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        bahisSecili = (bahisSecili - 1 + bahisOnerileri.length) % bahisOnerileri.length;
        return;
      }
      if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing) {
        e.preventDefault();
        const secim = bahisOnerileri[bahisSecili] ?? bahisOnerileri[0];
        if (secim) bahisSec(secim);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        bahisKapat();
        return;
      }
    }
    // isComposing: do not send while an IME (e.g. mobile keyboard) is still composing a word
    // isComposing: telefon klavyesi gibi bir giriş yöntemi hâlâ kelime oluşturuyorken gönderme
    // With "Enter ile gönder" off, Enter inserts a newline and only the arrow sends. · "Enter ile gönder" kapalıyken Enter satır ekler, yalnızca ok gönderir.
    if (e.key === "Enter" && !e.shiftKey && !(e.ctrlKey && klavye.seciliId) && !e.isComposing && tercihler.d.enterGonder) {
      e.preventDefault();
      yolla();
      return;
    }
    if (e.key === "Escape" && !klavye.seciliId && (yazma.yanit || yazma.duzenle)) {
      e.preventDefault();
      yazma.iptal();
      return;
    }
    // Typing a normal character drops any keyboard message selection immediately. · Normal bir karakter yazmak klavye mesaj seçimini hemen bırakır.
    if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing) {
      klavye.secimBirak();
    }
  }

  // ---- Emoji card above the bar: the text and the keyboard stay where they are ----
  // ---- Çubuğun üstünde emoji kartı: metin ve klavye yerinde kalır ----
  let emojiAcik = $state(false);
  let panelKatmani = 0;
  /** Built on the first opening and kept: later openings only show it · İlk açılışta kurulur ve tutulur: sonraki açılışlar yalnızca gösterir */
  let panelKuruldu = $state(false);

  // Built quietly when the person starts writing (the composer got focus) and the page is idle, so the first opening is only a
  // movement and not a construction. It used to be built 1.5 s after every room opened: ~1,900 buttons for rooms only read.
  // Kişi yazmaya başlayınca (yazma alanı odak alınca) ve sayfa boştayken sessizce kurulur; ilk açılış yalnızca hareket olur, kurulum
  // değil. Eskiden her oda açılışından 1,5 sn sonra kuruluyordu: yalnızca okunan odalar için ~1.900 düğme.
  $effect(() => {
    const k = kutu;
    if (!k || panelKuruldu) return;
    let bekleyen = 0;
    const kur = () => {
      if (bekleyen) return;
      const bosta = (window as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      bekleyen = bosta ? bosta(() => (panelKuruldu = true), { timeout: 2000 }) : window.setTimeout(() => (panelKuruldu = true), 300);
    };
    if (document.activeElement === k) kur();
    k.addEventListener("focus", kur);
    return () => {
      k.removeEventListener("focus", kur);
      const iptal = (window as { cancelIdleCallback?: (n: number) => void }).cancelIdleCallback;
      if (bekleyen) (iptal ?? clearTimeout)(bekleyen);
    };
  });

  // Neither the bar nor the keyboard moves: the card only appears above them. · Ne çubuk ne klavye oynar: kart yalnızca üstlerinde belirir.
  function panelAc() {
    if (emojiAcik) return panelKapat();
    ekKapat();
    bahisKapat();
    // Little room above the keyboard: let it go, or the card would be a slit. · Klavyenin üstünde yer az: klavye kapansın, yoksa kart ince bir şerit olurdu.
    if ((window.visualViewport?.height ?? innerHeight) < 460) kutu?.blur();
    panelKuruldu = true;
    emojiAcik = true;
    panelKatmani = gezinme.katmanAc(() => {
      panelKatmani = 0;
      emojiAcik = false;
    });
  }
  function panelKapat() {
    if (panelKatmani) gezinme.katmanKapat(panelKatmani);
  }
  // ---- Attach menu: the same kind of card above "+" ---- · ---- Ek menüsü: "+" üstünde aynı tür kart ----
  let ekKatmani = 0;
  /** Each has an icon of the same name · Her birinin aynı adlı bir simgesi var */
  const ekler: EkKaynagi[] = ["galeri", "kamera", "dosya", "anket"];
  function ekAc() {
    if (ekAcik) return ekKapat();
    panelKapat();
    bahisKapat();
    ekAcik = true;
    ekKatmani = gezinme.katmanAc(() => {
      ekKatmani = 0;
      ekAcik = false;
    });
  }
  function ekKapat() {
    if (ekKatmani) gezinme.katmanKapat(ekKatmani);
  }
  onDestroy(() => {
    if (ekKatmani) gezinme.katmanBirak(ekKatmani);
  });
  onDestroy(() => {
    if (panelKatmani) gezinme.katmanBirak(panelKatmani);
  });

  /** Deletes the selection or the character (whole emoji) before the caret · Seçimi ya da imleçten önceki karakteri (tam emojiyi) siler */
  function geriSil() {
    if (!kutu) return;
    const son = kutu.selectionEnd ?? deger.length;
    let bas = kutu.selectionStart ?? deger.length;
    if (bas === son) {
      const once = deger.slice(0, bas);
      const ozel = /:[^\s:]+:$/.exec(once);
      if (ozel && ozelEmoji[ozel[0].slice(1, -1)]) bas -= ozel[0].length;
      else bas -= [...new Intl.Segmenter("tr", { granularity: "grapheme" }).segment(once)].at(-1)?.segment.length ?? 0;
    }
    deger = deger.slice(0, bas) + deger.slice(son);
    imlecYaz(bas);
    degisti();
  }

  /** Text and caret are written at once (not on the next frame): two quick taps must land in order. · Metin ve imleç hemen yazılır (sonraki karede değil): iki hızlı dokunuş sırayla düşmeli. */
  function imlecYaz(yer: number) {
    if (!kutu) return;
    kutu.value = deger;
    kutu.setSelectionRange(yer, yer);
    boyutla();
    if (yer === deger.length) kutu.scrollTop = kutu.scrollHeight;
  }

  function emojiEkle(emoji: string) {
    const bas = kutu?.selectionStart ?? deger.length;
    const son = kutu?.selectionEnd ?? deger.length;
    deger = deger.slice(0, bas) + emoji + deger.slice(son);
    const yeni = bas + emoji.length;
    imlecYaz(yeni);
    degisti();
  }

  /** A custom emoji of a pack: the text gets `:shortcode:`, the mxc:// is remembered for sending · Paketten özel emoji: metne `:kisakod:` girer, mxc:// gönderim için hatırlanır */
  function ozelEmojiEkle(g: PaketGorseli) {
    const jeton = emojiJetonu(g);
    ozelEmoji[jeton] = g.mxc;
    emojiEkle(`:${jeton}:`);
  }

  /** A KLIPY GIF is sent as its plain link; the room draws it inline. · KLIPY GIF'i yalın bağlantısı olarak gönderilir; oda onu satır içi çizer. */
  function gifGonder(url: string) {
    panelKapat();
    gonder(url, null, yazma.yanit?.olayId ?? null, [], false);
    yazma.iptal();
  }

  async function cikartmaGonder(g: PaketGorseli) {
    panelKapat();
    const yanitOlayId = yazma.yanit?.olayId ?? null;
    // The strip goes at once; editing keeps its own mode (a sticker is not an edit). · Şerit hemen kalkar; düzenleme kipi durur (çıkartma düzenleme değildir).
    if (yazma.yanit) yazma.iptal();
    try {
      await cikartmaYolla({ odaId, yanitOlayId, mxc: g.mxc, metin: g.metin, genislik: g.genislik, yukseklik: g.yukseklik, mime: g.mime });
    } catch (e) {
      hataBildir(e);
    }
  }

  function medyaAc(k: EkKaynagi) {
    ekKapat();
    if (k === "anket") anketAcik = true;
    // On a computer `<input capture>` opens a file chooser, so the camera has a window of its own. · Bilgisayarda `<input capture>` dosya seçici açar; bu yüzden kameranın kendi penceresi var.
    else if (k === "kamera" && masaustuUygulama) kameraAcik = true;
    else dosyaSec(k);
  }
  function kameradanAl(dosya: File) {
    kameraAcik = false;
    void tepsi.al([dosya]);
  }
  /** Hide the shortcut hint strip whenever any composer popover or mention card is open. · Yazma alanı açılır kartı ya da bahsetme listesi açıkken kısayol ipucu şeridini gizle. */
  const normal = $derived(gezinme.genis && tercihler.d.ctrlKisayol && klavye.kip === "normal");
  const ipucuAcik = $derived(!!seciliOge && tercihler.d.ctrlKisayol && tercihler.d.kisayolIpucuAcik && !bahisAcik && !emojiAcik && !ekAcik);
</script>

<!-- Out of sight nobody types, and a phone stops our timer there: the others would go on seeing "typing…" for 30 s. · Göz önünde değilken yazılmaz, telefon da orada sayacımızı durdurur: karşıdakiler 30 sn daha "yazıyor…" görürdü. -->
<svelte:document onvisibilitychange={() => document.hidden && bildirim.dur()} />
<!-- A press on the header opens another page over the room: the cards must not stay open underneath. · Başlığa basmak odanın üstüne başka bir sayfa açar: kartlar altında açık kalmamalı. -->
<svelte:window onpointerdowncapture={(e) => { if ((ekAcik || emojiAcik) && !kok?.contains(e.target as Node)) { panelKapat(); ekKapat(); } }} />
<div class="yazma" data-alt-cubuk bind:this={kok} bind:clientHeight={yukseklik}>
  <!-- "X is typing" now lives in the room header (design D) · "X yazıyor" artık oda başlığında (tasarım D) -->
  {#if yazma.duzenle}
    <YanitOnizleme tur="duzenle" metin={yazma.duzenle.metin ?? ""} iptal={() => yazma.iptal()} />
  {:else if yazma.yanit}
    <YanitOnizleme tur="yanit" ad={yazma.yanit.gonderenAd} metin={yazma.yanit.metin ?? (yazma.yanit.tur === "cikartma" ? t("yanit.cikartma") : t("yanit.mesaj"))} iptal={() => yazma.iptal()} />
  {/if}
  {#if cevrimdisi}
    <div class="cevrimdisi" role="status"><Ikon ad="saat" boyut={14} />{t("yazma.cevrimdisi")}</div>
  {/if}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  {#if emojiAcik || ekAcik || bahisAcik}<div class="disari" onmousedown={(e) => e.preventDefault()} onclick={() => { panelKapat(); ekKapat(); bahisKapat(); }}></div>{/if}
  {#if !altta && !emojiAcik && !ekAcik && !bahisAcik}
    <AsagiIn {yeniSayi} {enAlta} />
  {/if}
  {#if bahisAcik}
    <div class="bahis acilir acik" id="bahis-listesi" role="listbox" aria-label={t("bahis.liste")} bind:this={bahisListe}>
      {#each bahisOnerileri as o, i (o.tur === "oda" ? "@room" : o.kullaniciId)}
        <button
          id="bahis-secenek-{i}"
          class="bahis-satir"
          class:secili={i === bahisSecili}
          type="button"
          role="option"
          aria-selected={i === bahisSecili}
          onmousedown={(e) => e.preventDefault()}
          onpointermove={(e) => { if (fareOynadi(e)) bahisSecili = i; }}
          onclick={() => bahisSec(o)}
        >
          {#if o.tur === "oda"}
            <span class="bahis-oda-simge" aria-hidden="true"><Ikon ad="zil" boyut={18} /></span>
            <span class="bahis-metin">
              <span class="bahis-ad">@room</span>
              <span class="bahis-alt">{t("bahis.odaAlt")}</span>
            </span>
          {:else}
            <Avatar harf={o.ad.charAt(0).toUpperCase() || "#"} mxc={o.avatarMxc} boyut={36} anahtar={o.kullaniciId} />
            <span class="bahis-metin">
              <span class="bahis-ad">{o.ad}</span>
              <span class="bahis-alt mono">{o.kullaniciId}</span>
            </span>
          {/if}
        </button>
      {/each}
    </div>
  {/if}
  <div class="satir" class:normal>
    <!-- Material You: tonal "+" · text pill with the emoji key at the thumb's side · send, which grows in when there is text. All 52px, bottom aligned. -->
    <!-- Material You: tonlu "+" · başparmak tarafında emoji tuşlu metin hapı · yazı varken büyüyerek gelen gönder. Hepsi 52px, alta hizalı. -->
    <button class="yan" class:acik={ekAcik} type="button" aria-expanded={ekAcik} aria-label={t("oda.ekle")} onmousedown={(e) => e.preventDefault()} onclick={() => { titret("tik"); ekAc(); }}><Ikon ad="artik" boyut={26} /></button>
    <div class="kutu">
      <input bind:this={dosyaGirdisi} type="file" hidden onchange={dosyaSecildi} />
      {#if dosyali}<EkTepsisi {tepsi} {ustveriSor} yineDeGonder={() => yolla(true)} />{/if}
      <textarea
        bind:this={kutu}
        bind:value={deger}
        oninput={degisti}
        onkeydown={tus}
        onkeyup={(e) => { if (e.key === "Escape") return; if (!(bahisAcik && (e.key === "ArrowUp" || e.key === "ArrowDown"))) bahisTetikGuncelle(); }}
        onclick={bahisTetikGuncelle}
        onpointerdown={() => { panelKapat(); ekKapat(); }}
        rows="1"
        placeholder={t("oda.yazi")}
        aria-label={sifreli ? t("oda.yaziSifreli") : t("oda.yazi")}
        aria-autocomplete="list"
        aria-controls={bahisAcik ? "bahis-listesi" : undefined}
        aria-activedescendant={bahisAcik ? `bahis-secenek-${bahisSecili}` : undefined}
      ></textarea>
      <!-- Vim's normal mode: a small label at the end of the field, with the keys pressed so far. The field itself stays as it always is; the big
           word that took the place of "Mesaj yaz" changed the whole bar at every Esc (user, 2026-12-26).
           Vim'in normal kipi: alanın sonunda küçük bir etiket, o ana dek basılan tuşlarla. Alanın kendisi hep olduğu gibi kalır; "Mesaj yaz"ın
           yerine geçen büyük sözcük her Esc'te bütün çubuğu değiştiriyordu (kullanıcı, 2026-12-26). -->
      {#if normal && !deger}
        <span class="kip" aria-hidden="true">
          {#if klavye.sayac || klavye.bekleyen}<kbd>{klavye.sayac}{klavye.bekleyen ? `${klavye.bekleyen}…` : ""}</kbd>{/if}
          {t("klavye.kipNormal")}
        </span>
      {/if}
      <!-- Its first drawing takes a moment, so it starts when the pointer arrives · İlk çizimi biraz sürer, bu yüzden işaretçi gelince başlar -->
      <button class="uc" class:acik={emojiAcik} type="button" onpointerenter={() => (panelKuruldu = true)} aria-pressed={emojiAcik} aria-label={t("emoji.baslik")} onmousedown={(e) => e.preventDefault()} onclick={() => { titret("tik"); panelAc(); }}><Ikon ad="emoji" boyut={26} /></button>
    </div>
    <span class="gonder-yer" class:acik={yazili || dosyali}>
      <button class="gonder" type="button" aria-label={t("oda.gonder")} disabled={!gonderilir} tabindex={gonderilir ? 0 : -1} onmousedown={(e) => e.preventDefault()} onclick={() => yolla()}><Ikon ad={yazma.duzenle ? "onay" : "gonder"} boyut={24} /></button>
    </span>
  </div>
  <!-- Shortcut hint sits under the composer, in flow (off by default) · Kısayol ipucu yazma alanının altında, akış içinde (varsayılan kapalı) -->
  {#if ipucuAcik && seciliOge}
    <KisayolIpucu oge={seciliOge} />
  {/if}
  <div class="ek acilir" class:acik={ekAcik} inert={!ekAcik} role="menu" aria-label={t("ek.baslik")}>
    <!-- Phone only (design 10), at the top of the card (user decision): the chat's own tools sit under the thumb instead of the top bar. Wider screens keep them in the
         top bar, so they are not repeated here.
         Yalnızca telefon (tasarım 10): sohbetin kendi araçları üst çubuk yerine başparmağın altında. Geniş ekranlarda üst çubukta
         durdukları için burada tekrarlanmaz. -->
    {#if !gezinme.genis && (sohbetteAra || odaAyarlari || kisiBilgisi)}
      <div class="acilir-bolum" role="presentation">{t("ek.buSohbet")}</div>
      {#if sohbetteAra}{@render ekSatiri("ara", t("mesajAra.odadaAra"), () => { ekKapat(); sohbetteAra?.(); })}{/if}
      {#if odaAyarlari}{@render ekSatiri("disli", t("alanYonet.odaAyarlari"), () => { ekKapat(); odaAyarlari?.(); })}{/if}
      {#if kisiBilgisi}{@render ekSatiri("kisi", t("ek.kisiBilgisi"), () => { ekKapat(); kisiBilgisi?.(); })}{/if}
      <div class="acilir-ayrac" role="separator"></div>
      <div class="acilir-bolum" role="presentation">{t("ek.ekle")}</div>
    {/if}
    {#each ekler as e (e)}
      {@render ekSatiri(e, t(`ek.${e}`), () => medyaAc(e))}
    {/each}
  </div>
  {#if panelKuruldu}
    <div class="emoji acilir agir" class:acik={emojiAcik} use:ortulu={!emojiAcik}>
      <TembelKatman ad="emojiPaneli" acik={emojiAcik} ekle={emojiEkle} sil={geriSil} odakGeri={() => kutu?.focus({ preventScroll: true })} {odaId} ozelEkle={ozelEmojiEkle} {cikartmaGonder} {gifGonder} />
    </div>
  {/if}
</div>

{#snippet ekSatiri(ikon: IkonAdi, ad: string, sec: () => void)}
  <!-- Not focusing it keeps the keyboard open · Odak almaması klavyeyi açık tutar -->
  <button class="acilir-satir" type="button" role="menuitem" data-dalga onmousedown={(o) => o.preventDefault()} onclick={sec}><Ikon ad={ikon} boyut={22} /><span>{ad}</span></button>
{/snippet}

{#if anketAcik}<AnketOlustur {odaId} onkapat={() => (anketAcik = false)} />{/if}
{#if kameraAcik}<TembelKatman ad="kamera" oncek={kameradanAl} onkapat={() => (kameraAcik = false)} />{/if}

<style>
  /* Floats over the messages, like the header card. Scales with --sohbet-olcek via font-size/em while popovers reset to 1rem. */
  /* Başlık kartı gibi mesajların üstünde yüzer. --sohbet-olcek ile font-size/em üzerinden ölçeklenir; açılır kartlar 1rem'de kalır. */
  .yazma { position: absolute; z-index: 2; left: 0; right: 0; bottom: 0; font-size: calc(1rem * var(--sohbet-olcek, 1)); padding-bottom: max(0px, calc(env(safe-area-inset-bottom) - var(--klavye-simdi, 0px))); pointer-events: none; }
  .yazma > :global(*) { pointer-events: auto; }
  .yazma > .satir, .yazma > :global(.inis), .yazma > :global(.ipucu) { pointer-events: none; }
  /* Messages fade out under the pill instead of being cut by a line · Mesajlar çizgiyle kesilmek yerine hapın altında solar */
  .yazma::before { content: ""; position: absolute; z-index: -1; inset: -16px 0 0; background: linear-gradient(transparent, var(--sohbet-zemin, var(--zemin)) 60%); pointer-events: none; }
  .cevrimdisi { display: flex; align-items: center; gap: 6px; min-height: 1.75em; padding: .25em 1rem 0; font-size: .75em; font-weight: 500; color: var(--bekliyor); }
  .satir { display: flex; align-items: flex-end; gap: .5em; padding: var(--alt-satir-pay) .75rem; }
  :global([data-yogunluk="kompakt"]) .satir { padding-inline: .5rem; }
  :global([data-yogunluk="kompakt"]) .yazma { --serit-yan: .5rem; }
  /* Landscape phone: the same centred column as the messages, and less air around the pill · Yatay telefon: mesajlarla aynı ortalı sütun, hapın çevresinde daha az boşluk */
  :global([data-sekil="yatay"]) .yazma { --serit-yan: 0; --yan: max(12px, env(safe-area-inset-left), env(safe-area-inset-right), calc((100% - var(--yatay-sutun)) / 2)); padding-left: var(--yan); padding-right: var(--yan); }
  :global([data-sekil="yatay"]) .satir { padding: .25em 0 .375em; }
  .yan, .gonder { pointer-events: auto; flex: none; width: var(--alt-satir); height: var(--alt-satir); border-radius: calc(1em * var(--kose-oran)); display: inline-flex; align-items: center; justify-content: center; }
  .yan { background: var(--ton); color: var(--ton-ustu); }
  /* Opaque tonal surface, no border: the shape itself is the field. · Opak tonlu yüzey, kenarlık yok: biçimin kendisi alandır. */
  .kutu { position: relative; pointer-events: auto; flex: 1; min-width: 0; min-height: var(--alt-satir); display: flex; flex-wrap: wrap; align-items: flex-end; border-radius: calc(1em * var(--kose-oran)); background: var(--yuzey-ust); }
  textarea {
    flex: 1; min-width: 0; min-height: 44px; resize: none; background: none; border: 0; outline: none;
    scrollbar-width: none; padding: .875em 0 .875em clamp(14px, 1.25em, 24px); line-height: 1.5em; font-size: 1em; color: var(--yazi);
  }
  textarea::placeholder { color: var(--yazi-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .normal textarea:not(:placeholder-shown) { opacity: .7; }
  .kip { flex: none; align-self: center; height: 1.5rem; padding: 0 .5rem; display: inline-flex; align-items: center; gap: .375rem; border-radius: var(--kose-0); background: color-mix(in srgb, var(--yazi) 9%, transparent); font-size: .6875rem; font-weight: 600; letter-spacing: .03em; color: var(--yazi-2); white-space: nowrap; pointer-events: none; }
  .kip kbd { font-family: var(--mono-tipi); font-weight: 700; letter-spacing: 0; color: var(--vurgu); }
  .uc { flex: none; width: clamp(44px, 3em, 56px); height: clamp(44px, 3.25em, 64px); border-radius: calc(.875em * var(--kose-oran)); display: inline-flex; align-items: center; justify-content: center; color: var(--yazi-2); }
  .uc.acik { color: var(--vurgu); }
  /* Send: container snaps width without per-frame layout reflow; only the button animates via transform + opacity. */
  /* Gönder: kapsayıcı kare başına düzen hesabı yapmadan yerini açar; yalnızca düğme transform + opacity ile canlanır. */
  .gonder-yer { pointer-events: auto; flex: none; width: 0; margin-left: -.5em; display: flex; justify-content: flex-end; overflow: hidden; border-radius: calc(1.125em * var(--kose-oran)); }
  .gonder-yer.acik { width: clamp(44px, 3.25em, 64px); margin-left: 0; }
  .gonder { border-radius: calc(1.125em * var(--kose-oran)); background: var(--vurgu); color: var(--vurgu-ustu); --odak-renk: currentColor; --odak-ic: -4px; transform: scale(.6); opacity: 0; transition: transform var(--sure-orta) var(--egri-ac), opacity var(--sure-hizli) linear; }
  .acik > .gonder { transform: none; opacity: 1; }
  .acik > .gonder:disabled { opacity: .38; }
  /* Popover cards above the bar; kept at 1rem so emoji/attach/mention cards never blow up when chat zoom is high. */
  /* Çubuğun üstündeki açılır kartlar; sohbet ölçeği yüksekken taşmasın diye 1rem'de tutulur. */
  .ek, .emoji, .bahis { --kart-yer: calc(var(--gorunen-yukseklik, 100vh) - var(--tepe-yer, 88px) - var(--yazma-yer, 72px) - 12px); font-size: 1rem; position: absolute; z-index: 4; bottom: 100%; box-sizing: border-box; }
  .bahis { left: .75rem; bottom: calc(100% + 4px); width: min(26rem, calc(100% - 1.5rem)); max-height: min(28rem, var(--kart-yer)); overflow-y: auto; overscroll-behavior: contain; padding: 6px; border-radius: var(--kose-3); display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; transform-origin: 1.5rem 100%; }
  .bahis-satir { width: 100%; min-width: 0; min-height: 48px; padding: 6px 10px; display: flex; align-items: center; gap: .625rem; text-align: left; border-radius: var(--kose-2); color: var(--yazi); }
  .bahis-satir:first-child { border-top-left-radius: var(--kose-3); border-top-right-radius: var(--kose-3); }
  .bahis-satir:last-child { border-bottom-left-radius: var(--kose-3); border-bottom-right-radius: var(--kose-3); }
  .bahis-satir.secili, .bahis-satir:active { background: var(--ton); color: var(--ton-ustu); }
  .bahis-oda-simge { flex: none; width: 2.25rem; height: 2.25rem; border-radius: var(--kose-1); display: inline-flex; align-items: center; justify-content: center; background: var(--ton); color: var(--ton-ustu); }
  .bahis-satir.secili .bahis-oda-simge, .bahis-satir:active .bahis-oda-simge { background: var(--vurgu); color: var(--vurgu-ustu); }
  .bahis-metin { flex: 1; min-width: 0; display: grid; gap: 1px; }
  .bahis-ad { font-size: .9375rem; font-weight: 600; line-height: 1.25; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bahis-alt { font-size: .75rem; line-height: 1.25; color: var(--yazi-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bahis-satir.secili .bahis-alt, .bahis-satir:active .bahis-alt { color: inherit; opacity: .82; }
  .ek { left: .75rem; width: max-content; min-width: 14rem; max-width: calc(100% - 1.5rem); max-height: var(--kart-yer); overflow-y: auto; padding: 6px; display: grid; grid-template-columns: minmax(0, 1fr); transform-origin: 1.6rem 100%; }
  .emoji { right: .75rem; width: min(26rem, calc(100% - 1.5rem)); height: min(30rem, var(--kart-yer)); border-radius: var(--kose-3); display: flex; flex-direction: column; overflow: hidden; transform-origin: calc(100% - 2rem) 100%; }
  /* Landscape phone: the cards stand over their buttons in the centred column; the "+" menu takes two columns, one would have to scroll.
     Yatay telefon: kartlar ortalı sütunda, düğmelerinin üstünde durur; "+" menüsü iki sütundur, tek sütun kaydırma isterdi. */
  :global([data-sekil="yatay"]) .ek, :global([data-sekil="yatay"]) .bahis { left: var(--yan); }
  :global([data-sekil="yatay"]) .emoji { right: var(--yan); }
  :global([data-sekil="yatay"]) .ek { grid-template-columns: repeat(2, minmax(12rem, 1fr)); max-width: calc(100% - 2 * var(--yan)); }
  :global([data-sekil="yatay"]) .ek > :is(.acilir-bolum, .acilir-ayrac) { grid-column: 1 / -1; }
  /* Outside tap closes; messages stay readable, nothing dims. · Dışa dokunma kapatır; mesajlar okunur kalır, hiçbir şey kararmaz. */
  .disari { position: fixed; inset: 0; z-index: -1; }
  .yan :global(svg) { transition: transform var(--sure-orta) var(--egri-ac); }
  .yan.acik :global(svg) { transform: rotate(45deg); }
</style>
