<!--
  Root: decides between loading, login and the main shell. The shell is chosen by the SHAPE of the screen (design section 15):
   - tablet  (width >= 768 and height > 500): 76px labelled rail | 360px list (380px from 1180px) | room, side by side
   - phone: main pages + floating dock, a room covers everything. Portrait and landscape (height <= 500, below 1024px wide) are ONE tree:
     only the dock's side, column counts and margins differ (CSS reads <html data-sekil>), so turning the phone rebuilds nothing
  Kök: yükleniyor, giriş ve ana kabuk arasında karar verir. Kabuk ekranın ŞEKLİNE göre seçilir (tasarım bölüm 15):
   - tablet (genişlik >= 768 ve yükseklik > 500): 76px etiketli ray | 360px liste (1180px'ten sonra 380px) | oda, yan yana
   - telefon: ana sayfalar + yüzen dock, oda her şeyi kaplar. Dikey ve yatay (yükseklik <= 500, 1024px'ten dar) TEK ağaçtır: yalnızca dock'un
     yeri, sütun sayısı ve boşluklar değişir (CSS <html data-sekil>'i okur), böylece telefonu çevirmek hiçbir şeyi yeniden kurmaz
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { kisayollar } from "./lib/ayarDosyasi/kisayol.svelte";
  import { gizlilikAyarla, uygulamadanCik } from "./lib/api/komutlar";
  import type { BulunanOda } from "./lib/api/tipler";
  import { masaustuUygulama, masaustuWindows } from "./lib/pano";
  import { altYeriOlc } from "./lib/alt-yer";
  import { kayCik, kayGir } from "./lib/gecis";
  import { klavyeyiIzle } from "./lib/klavye";
  import { dokunmaBaslat, titret } from "./lib/dokunma";
  import { fareGezinmeBaslat } from "./lib/fareGezinme";
  import { capaBaslat } from "./lib/capa";
  import Acilis from "./lib/bilesenler/Acilis.svelte";
  import KullaniciKarti from "./lib/bilesenler/KullaniciKarti.svelte";
  import IstekKatmani from "./lib/bilesenler/IstekKatmani.svelte";
  import Istekler from "./lib/ekranlar/Istekler.svelte";
  import HizliGecis from "./lib/bilesenler/HizliGecis.svelte";
  import BaglantiOnay from "./lib/bilesenler/BaglantiOnay.svelte";
  import Baslangic from "./lib/bilesenler/Baslangic.svelte";
  import BosDurum, { hataCoz } from "./lib/bilesenler/BosDurum.svelte";
  import KartManzarasi from "./lib/bilesenler/KartManzarasi.svelte";
  import { matrisBaglanti, matrisBaglantiBaslat } from "./lib/durum/matrisBaglanti.svelte";
  import { kabuk } from "./lib/durum/kabuk.svelte";
  import { paketler } from "./lib/emoji/paketler.svelte";
  import { tercihler } from "./lib/durum/tercihler.svelte";
  import AramaCubugu from "./lib/bilesenler/AramaCubugu.svelte";
  import EsitlemeSeridi from "./lib/bilesenler/EsitlemeSeridi.svelte";
  import { temaGalerisi } from "./lib/durum/temaGalerisi.svelte";
  import PencereZemini from "./lib/bilesenler/PencereZemini.svelte";
  import EcCubuk from "./lib/arama-ec/EcCubuk.svelte";
  import EcKatilSeridi from "./lib/arama-ec/EcKatilSeridi.svelte";
  import EcKatman from "./lib/arama-ec/EcKatman.svelte";
  import UstBildirim from "./lib/bilesenler/UstBildirim.svelte";
  import Bildirim from "./lib/bilesenler/Bildirim.svelte";
  import BildirimPaneli from "./lib/bilesenler/BildirimPaneli.svelte";
  import BirakmaAlani from "./lib/bilesenler/BirakmaAlani.svelte";
  import { dosyaBakisi } from "./lib/dosyabak/durum.svelte";
  import { gonderEkrani } from "./lib/durum/gonderEkrani.svelte";
  import AltDock from "./lib/bilesenler/AltDock.svelte";
  import Sayfalayici from "./lib/bilesenler/Sayfalayici.svelte";
  import SohbetAramasi from "./lib/ekranlar/SohbetAramasi.svelte";
  import { geriKaydir } from "./lib/geriKaydir";
  import OdaSeridi from "./lib/bilesenler/OdaSeridi.svelte";
  import Ikon from "./lib/bilesenler/Ikon.svelte";
  import { duzen } from "./lib/durum/duzen.svelte";
  import { klavye, klavyeBaslat } from "./lib/klavyeKisayol.svelte";
  import { cekmeceCik, cekmeceGir, odaKaydir, perdeCik, perdeGir, sekmeGir, menuCik, menuGir } from "./lib/gecis";
  import { ortulu } from "./lib/ortulu";
  import Ray from "./lib/bilesenler/Ray.svelte";
  import Alanlar from "./lib/ekranlar/Alanlar.svelte";
  import Giris from "./lib/ekranlar/Giris.svelte";
  import Oda from "./lib/ekranlar/Oda.svelte";
  import Sohbetler from "./lib/ekranlar/Sohbetler.svelte";
  // Screens most sessions open rarely or late load on demand (src/lib/tembel.ts) and are preloaded once the app is idle.
  // Çoğu oturumun seyrek ya da geç açtığı ekranlar istenince yüklenir (src/lib/tembel.ts) ve uygulama boşalınca ön yüklenir.
  import Tembel from "./lib/bilesenler/Tembel.svelte";
  import TembelKatman from "./lib/bilesenler/TembelKatman.svelte";
  import AyarIskeleti from "./lib/bilesenler/AyarIskeleti.svelte";
  import { bostaOnYukle } from "./lib/tembel";
  import { alanlar } from "./lib/durum/alanlar.svelte";
  import { arama } from "./lib/durum/arama.svelte";
  import { ayarlar } from "./lib/durum/ayarlar.svelte";
  import { bildirim } from "./lib/durum/bildirim.svelte";
  import { bildirimMerkezi } from "./lib/durum/bildirimMerkezi.svelte";
  import { gezinme, type Sekme } from "./lib/durum/gezinme.svelte";
  import { guncelleme } from "./lib/durum/guncelleme.svelte";
  import { istekler } from "./lib/durum/istekler.svelte";
  import { bulunanaGir, odayaGir } from "./lib/durum/odayaGir.svelte";
  import { kurulum, kurulumRaporuAc } from "./lib/durum/kurulum.svelte";
  import { odalar } from "./lib/durum/odalar.svelte";
  import { oturum } from "./lib/durum/oturum.svelte";
  import { sifreleme } from "./lib/durum/sifreleme.svelte";
  import { onYukle } from "./lib/durum/onYukle.svelte";
  import { zamanHazir } from "./lib/api/olaylar";
  import { zaman } from "./lib/durum/zaman.svelte";
  import { altAd } from "./lib/benAlt";
  import { t } from "./lib/i18n";
  import { hataBildir } from "./lib/mesaj/eylemler";
  import { arkaPlanAyarla, bildirimSistemiBaslat } from "./lib/bildirim-sistem";
  import { ustBildirim } from "./lib/durum/ustBildirim.svelte";

  const ANA: Sekme[] = ["sohbetler", "alanlar", "ben"];
  let ekran: HTMLDivElement | undefined = $state();
  let dockYuk = $state(0);
  const dockGorunur = $derived(!gezinme.genis && !gezinme.acikOdaId && !gezinme.benAlt && !gezinme.odaAyar && !kabuk.aramaOdakta);
  // Selected directory room preview shown in the desktop room column while on the Explore tab.
  // Keşfet sekmesindeyken masaüstü oda sütununda gösterilen seçili dizin odası önizlemesi.
  let kesfetSecili = $state<{ oda: BulunanOda; sunucu: string; dizin: readonly BulunanOda[] } | null>(null);
  const kesfetAcik = $derived(gezinme.sekme === "kesfet");
  // Settings, side by side: the list of pages stays on the left and the chosen page fills the right (user, 2026-12-23).
  // Ayarlar, yan yana: sayfaların listesi solda kalır, seçilen sayfa sağı doldurur (kullanıcı, 2026-12-23).
  const ayarAcik = $derived(gezinme.genis && gezinme.sekme === "ben");
  // The settings cover the room's half, so a full-size call there shrinks to its bar first. · Ayarlar oda yarısını örter; oradaki tam boy arama önce çubuğuna küçülür.
  $effect(() => {
    if (ayarAcik) untrack(() => arama.ekranAcik && arama.ekranKapat());
  });
  /** Explore and the settings keep their column in every wide layout · Keşfet ve ayarlar sütununu her geniş düzende korur */
  const sabitSutun = $derived(kesfetAcik || ayarAcik);
  const kesfetTam = $derived(kesfetAcik && gezinme.genis && tercihler.d.kesfetTam);
  // The room opened by itself beside the list must not pop up over the gallery when that is enlarged · Listenin yanında kendiliğinden açılan oda, galeri büyütülünce üstüne fırlamamalı
  // `pre`: before the page is drawn, or the card would flash in and out · `pre`: sayfa çizilmeden önce; yoksa kart bir an görünüp kaybolur
  $effect.pre(() => {
    if (kesfetTam) untrack(() => (kesfetSecili = null));
  });
  /** Not the room itself: going to a similar room must not open a second layer · Odanın kendisi değil: benzer odaya geçmek ikinci katman açmamalı */
  /** The room picked in Explore, previewed where the chat stands · Keşfet'te seçilen oda, sohbetin durduğu yerde önizlenir */
  const kesfetYanda = $derived(kesfetAcik && !!kesfetSecili && !kesfetTam);
  const kesfetKartAcik = $derived(kesfetTam && !!kesfetSecili);
  // Over the full-screen gallery the chosen room is a layer of its own: Esc and back close it first.
  // Tam ekran galerinin üstünde seçilen oda ayrı bir katmandır: Esc ve geri önce onu kapatır.
  $effect(() => {
    if (!kesfetKartAcik) return;
    const k = untrack(() => gezinme.katmanAc(() => void (kesfetSecili = null)));
    return () => gezinme.katmanBirak(k);
  });
  /** Moves the focus into the card and gives it back to the chosen room afterwards · Odağı karta taşır, sonra seçilen odaya geri verir */
  function odakla(el: HTMLElement) {
    const once = document.activeElement as HTMLElement | null;
    el.focus({ preventScroll: true });
    return { destroy: () => once?.isConnected && once.focus({ preventScroll: true }) };
  }
  /** The chat list stays drawn under the other sections, wherever it has its own column · Sohbet listesi, kendi sütunu olan düzende öteki bölümlerin altında çizili kalır */
  const listeBekler = $derived(!duzen.kompakt && !duzen.listeGizli);
  /** Coming back, the waiting list makes the same small entrance as a new section · Geri dönünce bekleyen liste, yeni bir bölümle aynı küçük girişi yapar */
  function bekle(el: HTMLElement, ortuk: boolean) {
    const o = ortulu(el, ortuk);
    return { ...o, update: (yeni: boolean) => (o.update(yeni), yeni || sekmeGir(el), undefined) };
  }
  const doluListe = $derived(duzen.kompakt && !sabitSutun && !gezinme.acikOdaId && !gezinme.odaAyar);
  /** Too narrow for the list and the welcome beside it: the list alone · Liste ile yanındaki karşılamaya dar gelen pencere: yalnız liste */
  const yalnizListe = $derived(doluListe && duzen.cokDar);
  const cekmeceAcik = $derived(duzen.kompakt && duzen.cekmece && !sabitSutun && !doluListe);
  const listeSutunuVar = $derived(duzen.kompakt ? sabitSutun || cekmeceAcik || doluListe : !duzen.listeGizli || sabitSutun);
  /** Wherever the list has a column or a card, the requests are shown IN it and take the list's place. As a second card on top, the two never had
      quite the same edge and the list looked out from behind (user, 2026-12-26).
      Listenin sütunu ya da kartı neredeyse istekler ONUN İÇİNDE, listenin yerine gösterilir. Üstte ikinci bir kartken ikisinin kenarı hiç tam
      tutmuyor, liste arkadan görünüyordu (kullanıcı, 2026-12-26). */
  const istekListede = $derived(istekler.acik && listeSutunuVar && !kesfetTam);
  // One at a time: a list that opens beside requests standing on their own replaces them, and one that goes takes its requests along.
  // Aynı anda tek biri: kendi başına duran isteklerin yanında açılan liste onların yerini alır, giden liste içindeki istekleri de götürür.
  // `pre`: otherwise the other card would be drawn for one frame · `pre`: yoksa öteki kart bir karelik çizilirdi
  let listeVardi = untrack(() => listeSutunuVar);
  $effect.pre(() => {
    const var_ = listeSutunuVar;
    if (var_ !== listeVardi) untrack(() => istekler.acik && istekler.kapat());
    listeVardi = var_;
  });
  // Whatever else is opened from the rail or the launcher takes the gallery's place · Raydan ya da launcher'dan açılan başka her şey galerinin yerini alır
  let galeriYeri = "";
  $effect(() => {
    const yer = `${gezinme.sekme} ${gezinme.acikOdaId} ${gezinme.benAlt} ${gezinme.odaAyar?.odaId}`;
    const acik = temaGalerisi.acik;
    if (acik && galeriYeri && galeriYeri !== yer) untrack(() => temaGalerisi.kapat());
    galeriYeri = acik ? yer : "";
  });
  // Skip the scrim outro when leaving compact mode so it never dims the restored rail and list column.
  // Kompakt kipten çıkarken perde çıkış animasyonunu atla; geri gelen ray ve liste sütununu karartmasın.
  const cekmecePerdeCik = (n: Element) => (duzen.kompakt ? perdeCik(n) : { duration: 0 });
  // Not an `in:` transition: coming from Explore the column is already in the page and only becomes a drawer.
  // `in:` geçişi değil: Keşfet'ten gelirken sütun zaten sayfadadır, yalnızca çekmeceye dönüşür.
  let listeSutunu: HTMLElement | undefined = $state();
  $effect(() => {
    if (cekmeceAcik && listeSutunu) cekmeceGir(listeSutunu);
  });
  // The hidden list comes back with the same small move · Gizlenen liste aynı küçük hareketle geri gelir
  let listeGizliydi = untrack(() => duzen.listeGizli);
  let listeEn = 0;
  let odaSutunu: HTMLElement | undefined = $state();
  $effect(() => {
    const gizli = duzen.listeGizli;
    if (listeGizliydi !== gizli && gezinme.genis && !duzen.kompakt && gezinme.acikOdaId && odaSutunu) {
      if (listeSutunu) cekmeceGir(listeSutunu);
      odaKaydir(odaSutunu, (gizli ? 1 : -1) * (listeSutunu?.offsetWidth || listeEn));
    }
    if (listeSutunu) listeEn = listeSutunu.offsetWidth;
    listeGizliydi = gizli;
  });

  let oncekiGenis = untrack(() => gezinme.genis);
  $effect(() => {
    const genis = gezinme.genis;
    untrack(() => {
      // Wide desktop → phone: register the open room's back layer and align the dock indicator.
      // Geniş masaüstü → telefon: açık odanın geri katmanını kaydet ve dock göstergesini hizala.
      if (oncekiGenis && !genis) {
        const i = ANA.indexOf(gezinme.sekme);
        if (i >= 0) kabuk.ilerleme = i;
        if (gezinme.acikOdaId) {
          const odaId = gezinme.acikOdaId;
          const acikAyar = gezinme.odaAyar;
          gezinme.odaAc(odaId, true);
          if (acikAyar) gezinme.odaAyarAc(acikAyar);
        }
      }
    });

    oncekiGenis = genis;
  });

  // A tapped notification. An invitation has no conversation yet, so the requests open instead. After a cold start the room list may
  // still be on its way: the room is opened at once and corrected when the list says it is an invitation.
  // Dokunulan bildirim. Davetin henüz sohbeti yoktur, onun yerine istekler açılır. Soğuk açılışta oda listesi hâlâ yolda olabilir: oda
  // hemen açılır, liste bunun bir davet olduğunu söyleyince düzeltilir.
  let listeBekleyenOda = $state<string | null>(null);
  function bildirimdenAc(id: string) {
    const o = odalar.liste.find((x) => x.id === id);
    if (o?.davet) return istekler.ac();
    gezinme.odaAc(id);
    listeBekleyenOda = o ? null : id;
  }
  $effect(() => {
    const id = listeBekleyenOda;
    const o = id ? odalar.liste.find((x) => x.id === id) : undefined;
    if (!o) return;
    untrack(() => {
      listeBekleyenOda = null;
      if (!o.davet || gezinme.acikOdaId !== o.id) return;
      gezinme.odaKapat();
      istekler.ac();
    });
  });

  // What the start does not need is fetched while idle after it, most used first, so even a first opening rarely waits.
  // Açılışın ihtiyaç duymadıkları sonra, boştayken getirilir, en çok kullanılan önce; ilk açılış bile nadiren bekler.
  onMount(() =>
    bostaOnYukle(
      [
        "emojiPaneli", "emojiSayfasi", "goruntuleyici", "odaBilgisi", "kesfet", "odaOnizleme", "ben", "medyaAkisi", "yerelArama", "mesajBilgisi", "ilet", "uyeler",
        "odaAyarlari", "arama", "odaPaleti", "sifreleme", "guncelleme", "kurulumRaporu", "davetEt", "ozellestir", "sikayet", "kamera", "klavyeYardim", "tur",
      ],
      2500,
    ),
  );
  onMount(() => {
    // Register keyboard shortcuts before gezinme so Esc drops message selection before closing a room on narrow viewports.
    // Klavye kısayollarını gezinme'den önce kaydet; dar ekranda Esc odayı kapatmadan önce mesaj seçimini bıraksın.
    const birak = [altYeriOlc(), klavyeyiIzle(), dokunmaBaslat(), capaBaslat(), klavyeBaslat(), matrisBaglantiBaslat(), fareGezinmeBaslat()];
    // Desktop: Ctrl+Q quits for real, since the close button only hides the window while it runs in the background.
    // Masaüstü: Ctrl+Q gerçekten çıkar; arka planda çalışırken kapatma düğmesi pencereyi yalnızca gizler.
    if (masaustuUygulama) {
      const cik = (e: KeyboardEvent) => {
        const tek = e.ctrlKey && !e.altKey && !e.shiftKey;
        const tus = e.key.toLowerCase();
        if (tek && tus === "q") {
          e.preventDefault();
          void uygulamadanCik().catch(() => {});
        } else if (masaustuWindows && ((tek && ["r", "p", "u", "g", "j"].includes(tus)) || ["F3", "F5", "F7"].includes(e.key))) {
          // WebView2 brings the browser's own keys along: reload, print, find next. They mean nothing in an app.
          // WebView2 tarayıcının kendi tuşlarını da getirir: yenile, yazdır, sonrakini bul. Uygulamada bir anlamları yok.
          e.preventDefault();
        }
      };
      window.addEventListener("keydown", cik);
      birak.push(() => window.removeEventListener("keydown", cik));
    }
    // Desktop: Ctrl+= / Ctrl+- / Ctrl+0 scale only the chat area, without zooming the rest of the app.
    // Masaüstü: Ctrl+= / Ctrl+- / Ctrl+0 uygulamanın geri kalanını büyütmeden yalnızca sohbet alanını ölçekler.
    if (window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches) {
      const sohbetOlcekle = (e: KeyboardEvent) => {
        if (e.defaultPrevented || !oturum.ben || !(e.ctrlKey || e.metaKey) || e.altKey) return;
        let degisti = false;
        if (e.key === "=" || e.key === "+" || e.code === "Equal" || e.code === "NumpadAdd") {
          e.preventDefault();
          ayarlar.sohbetOlcekAdim(1);
          degisti = true;
        } else if (e.key === "-" || e.key === "_" || e.code === "Minus" || e.code === "NumpadSubtract") {
          e.preventDefault();
          ayarlar.sohbetOlcekAdim(-1);
          degisti = true;
        } else if (!e.shiftKey && (e.key === "0" || e.code === "Digit0" || e.code === "Numpad0")) {
          e.preventDefault();
          ayarlar.sohbetOlcekSifirla();
          degisti = true;
        }
        if (degisti) bildirim.goster(t("gorunum.sohbetBoyutuBildirim", { yuzde: Math.round(ayarlar.sohbetOlcek * 100) }), 1400);
      };
      window.addEventListener("keydown", sohbetOlcekle);
      birak.push(() => window.removeEventListener("keydown", sohbetOlcekle));
    }
    gezinme.baslat();
    oturum.baslat();
    return () => birak.forEach((f) => f());
  });

  // Keep the likely next rooms warm (see onYukle). · Sıradaki muhtemel odaları sıcak tut (bkz. onYukle).
  $effect(() => {
    if (!oturum.ben) return;
    const birak = untrack(() => onYukle.baslat());
    const abone = zamanHazir((g) => zaman.hazirla(g));
    return () => {
      birak();
      void abone.then((f) => f());
    };
  });
  $effect(() => {
    onYukle.guncelle(odalar.liste, odalar.ilkListeGeldi && odalar.esitleme.durum === "calisiyor");
  });

  // Drain any Matrix link that arrived before login or initial sync finished · Giriş ya da ilk eşitleme bitmeden gelen Matrix bağlantısını işle
  $effect(() => {
    if (matrisBaglanti.hazir && matrisBaglanti.bekleyen) {
      untrack(() => matrisBaglanti.bekleyeniIsle());
    }
  });

  // Mirror pending incoming invitations into the notification center without duplicating them.
  // Bekleyen gelen davetleri yinelemeden bildirim merkezine yansıt.
  $effect(() => {
    if (!oturum.ben || !istekler.yuklendi) return;
    const gelen = istekler.veri.gelen;
    untrack(() => bildirimMerkezi.davetleriEsle(gelen));
  });

  // A chat read anywhere (here, in the list, on another device) is read in the bell too. · Nerede okunursa okunsun (burada, listede, başka cihazda) sohbet zilde de okunur.
  $effect(() => {
    const liste = odalar.liste;
    if (!oturum.ben || !odalar.ilkListeGeldi || odalar.onbellekten) return;
    untrack(() => bildirimMerkezi.sohbetleriEsle(liste));
  });
  $effect(() => {
    const id = gezinme.acikOdaId;
    if (id) untrack(() => bildirimMerkezi.sohbetOkundu(id));
  });

  // Start/stop room-list tracking with the login state. · Oda listesi izlemesini giriş durumuna göre başlat/durdur.
  $effect(() => {
    if (oturum.ben) {
      // An account is already signed in (e.g. upgraded from an older build): mark the first-run tour as seen.
      // Zaten giriş yapılmış bir hesap var (ör. eski sürümden yükseltme): ilk kurulum turunu görüldü say.
      if (!untrack(() => tercihler.d.turGoruldu)) untrack(() => tercihler.yaz("turGoruldu", true));
      odalar.baslat(oturum.ben.kullaniciId);
      untrack(() => oturum.profilYenile());
      arama.baslat(oturum.ben.kullaniciId);
      // untrack: starting listeners must not make this effect depend on the encryption state. · untrack: dinleyici başlatmak bu etkiyi şifreleme durumuna bağımlı yapmasın.
      const cihazId = oturum.ben.cihazId;
      untrack(() => void sifreleme.baslat(cihazId));
      // System + in-app notifications live as long as the session. · Sistem + uygulama içi bildirimler oturum boyunca yaşar.
      untrack(() => arkaPlanAyarla(tercihler.d.arkaPlan));
      // Re-apply privacy settings once a session is active so offline presence is sent to the server when enabled.
      // Oturum etkinleşince gizlilik ayarlarını yinele; açıksa sunucuya çevrimdışı durumu gönderilsin.
      untrack(() =>
        void gizlilikAyarla({
          gizliOkundu: tercihler.d.gizlilikGizliOkundu,
          yaziyorKapat: tercihler.d.gizlilikYaziyorKapat,
          cevrimiciGizle: tercihler.d.gizlilikCevrimiciGizle,
        }).catch(() => {}),
      );
      const guncellemeBirak = untrack(() => guncelleme.otomatikBaslat());
      let birak: (() => void) | null = null;
      let bitti = false;
      untrack(() =>
        bildirimSistemiBaslat({
          odaAc: bildirimdenAc,
          uygulamaIci: (b) => {
            // In-app banner follows Ayarlar › Bildirimler (on/off, preview, vibration). · Uygulama içi şerit Ayarlar › Bildirimler'i izler (aç/kapa, önizleme, titreşim).
            if (!tercihler.d.bildirimAcik) return;
            if (tercihler.d.bildirimTitresim) titret("dokunus");
            if (b.istek) {
              // Somebody waits at the door of a room: that lives in İstekler, not among the messages. · Biri bir odanın kapısında bekliyor: yeri mesajlar değil İstekler.
              void istekler.yenile();
              ustBildirim.goster(b);
              return;
            }
            bildirimMerkezi.sohbetEkle({
              bahsetme: b.bahsetme,
              baslik: b.gonderenAd || b.odaAd,
              baglam: b.odaAd,
              metin: tercihler.d.bildirimOnizleme ? b.metin : "",
              odaId: b.odaId,
              avatarMxc: b.avatarMxc,
              harf: (b.odaAd || b.gonderenAd).charAt(0).toUpperCase() || "#",
            });
            ustBildirim.goster(tercihler.d.bildirimOnizleme ? b : { ...b, metin: "" });
          },
        })
          .then((f) => (bitti ? f() : (birak = f)))
          .catch((e) => console.error(e)),
      );
      return () => {
        bitti = true;
        birak?.();
        guncellemeBirak();
        arkaPlanAyarla(false);
        ustBildirim.kapat();
      };
    } else {
      sifreleme.durdur();
      odalar.durdur();
      arama.durdur();
      gezinme.sifirla();
      alanlar.sifirla();
      kesfetSecili = null;
      matrisBaglanti.kapat();
      zaman.bellekSil();
      onYukle.sil();
      kabuk.sifirla();
      // Only wipe persisted notifications once session restore settled (not during the pre-restore splash, nor when it merely failed).
      // Kalıcı bildirimleri yalnızca oturum geri yükleme bittikten sonra sil (açılış öncesi ya da yalnızca başarısız olduğunda değil).
      if (oturum.hazir && !oturum.acilmadi) bildirimMerkezi.temizle();
      // The next account must not see this one's emoji and sticker packs. · Sonraki hesap bunun emoji ve çıkartma paketlerini görmemeli.
      paketler.temizle();
    }
  });
  // The first time in: once the list is there and no sheet is asking for anything, the raccoon shows the menus.
  // İlk giriş: liste gelip hiçbir pencere bir şey sormuyorken rakun menüleri gösterir.
  $effect(() => {
    if (!oturum.ben || !tercihler.d.gezdir || kurulum.turAcik || kurulum.acik || sifreleme.katman || guncelleme.sayfaAcik) return;
    const z = setTimeout(() => kurulum.turAc(), 1800);
    return () => clearTimeout(z);
  });
  /** Ends the first run. The setup report comes up by itself only when it has something to put right; an all-clear page would stand between
   *  the person and signing up. · İlk açılışı bitirir. Kurulum raporu yalnızca düzeltilecek bir şey varsa kendiliğinden gelir; "her şey
   *  yolunda" sayfası kişiyle hesap açma arasına girerdi. */
  function ilkTurBitir() {
    tercihler.yaz("turGoruldu", true);
    tercihler.yaz("gezdir", true);
    if (!tercihler.d.raporGosterildi) {
      tercihler.yaz("raporGosterildi", true);
      void kurulum.calistir().then(() => {
        if (kurulum.satirlar.some((s) => s.durum !== "tamam")) kurulumRaporuAc();
      });
    }
  }
</script>

{#if !oturum.hazir}
  <!-- Splash (fades over the app once it is drawn) only while a session is restored that nothing is remembered of. With a remembered account the list follows
       within the same moment, before anything is drawn: the splash and its scenery were built only to fade away over it, and the phone had to draw both in one
       frame (117 GPU programs, 0.9 s; measured 2026-12-31). index.html's own splash stands until then.
       Açılış ekranı yalnızca hakkında hiçbir şey hatırlanmayan oturum geri yüklenirken. Hatırlanan hesapta liste aynı anda, daha hiçbir şey çizilmeden gelir:
       açılış ekranı ve manzarası yalnızca onun üstünde solmak için kuruluyor, telefon ikisini tek karede çiziyordu (117 ekran kartı programı, 0,9 sn; ölçüldü,
       2026-12-31). O ana dek index.html'in kendi açılışı durur. -->
  {#if !oturum.hatirlanan}<Acilis />{/if}
{:else if !oturum.ben && oturum.acilmadi}
  <main class="acilmadi">
    <BosDurum
      maskot="hata"
      baslik={t("oturum.acilamadi")}
      metin={t("oturum.acilamadiAlt", { neden: hataCoz(oturum.acilmadi).metin })}
      eylem={oturum.mesgul ? t("oturum.deneniyor") : t("eylem.tekrarDene")}
      onEylem={() => void oturum.yenidenAc()}
      ikincil={t("oturum.yenidenGir")}
      onIkincil={() => (oturum.acilmadi = null)}
    />
  </main>
{:else if !oturum.ben && !tercihler.d.turGoruldu}
  <Tembel ad="tur" onbitir={ilkTurBitir} />
{:else if !oturum.ben}
  <Giris />
{:else}
  <div class="uygulama">
    <!-- While the phone dock lies at the bottom the call bar is its upper storey, not a second bar; the upright dock of a landscape phone is too narrow for it. -->
    <!-- Telefon dock'u altta yatarken arama çubuğu onun üst katıdır, ikinci bir çubuk değil; yatay telefonun dik dock'u bunun için fazla dar. -->
    {#if !dockGorunur || gezinme.yatay}<AramaCubugu /><EcCubuk />{/if}
    <EcKatilSeridi />
    {#if gezinme.genis}
      <EsitlemeSeridi genis />
      <div class="kabuk">
        <PencereZemini />
        {#if duzen.kompakt}
          <OdaSeridi />
          {#if cekmeceAcik}
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <div class="cekmece-perde" onclick={() => duzen.cekmeceKapat()} in:perdeGir out:cekmecePerdeCik></div>
          {/if}
        {:else}
          <Ray />
        {/if}
        <!-- Only while there is no list to show them in · Yalnızca içinde gösterilecekleri liste yokken -->
        {#if istekler.acik && !istekListede}<section class="istek-yer" class:serbest={duzen.kompakt}><div><Istekler onkapat={() => (istekler.acik = false)} /></div></section>{/if}
        {#if listeSutunuVar}
          <section
            class="liste-sutunu"
            bind:this={listeSutunu}
            out:cekmeceCik
            class:cekmece={cekmeceAcik}
            class:sohbet-cekmece={cekmeceAcik && gezinme.sekme === "sohbetler"}
            class:dolu={kesfetTam || yalnizListe}
            class:kesfet-sabit={duzen.kompakt && kesfetAcik && !kesfetTam}
            class:kesfet-genis={!duzen.kompakt && kesfetAcik && !kesfetTam}
            class:ayar-sutunu={ayarAcik}
            class:liste-altta={listeBekler && gezinme.sekme !== "sohbetler"}
          >
            {#if cekmeceAcik}
              <button
                type="button"
                class="cekmece-kapat"
                aria-label={t("palet.komutListeGizle")}
                title="{t("palet.komutListeGizle")} ({kisayollar.yazi("liste", "Ctrl+B")})"
                onclick={() => duzen.cekmeceKapat()}
              >
                <Ikon ad="yanPanel" boyut={20} />
              </button>
            {/if}
            <!-- One short enter motion per rail section change (gecis.ts sekmeGir). The chat list is not thrown away meanwhile: drawing its
                 hundred-odd rows again on every return was a visible hitch, and its folder and place were lost.
                 Ray bölümü her değiştiğinde tek kısa giriş hareketi (gecis.ts sekmeGir). Sohbet listesi bu arada atılmaz: her dönüşte yüzü aşkın
                 satırı baştan çizmek gözle görülen bir takılmaydı, üstelik açık klasör ve kaydırma yeri kayboluyordu. -->
            {#if gezinme.sekme === "sohbetler" || listeBekler}
              <div class="sekme-icerik" class:kalici={listeBekler} use:bekle={gezinme.sekme !== "sohbetler" || istekListede} in:sekmeGir><Sohbetler /></div>
            {/if}
            {#if gezinme.sekme === "alanlar"}
              <div class="sekme-icerik" in:sekmeGir><Alanlar /></div>
            {:else if gezinme.sekme === "kesfet"}
              <div class="sekme-icerik" in:sekmeGir>
                <TembelKatman ad="kesfet" gomulu seciliId={kesfetSecili?.oda.odaId ?? null} onsec={(oda, sunucu, dizin) => (kesfetSecili = { oda, sunucu, dizin })} />
              </div>
            {:else if gezinme.sekme === "ben"}
              <div class="sekme-icerik" in:sekmeGir><Tembel ad="ben">{#snippet iskelet()}<AyarIskeleti kartlar={[4, 4, 3]} />{/snippet}</Tembel></div>
            {/if}
            {#if istekListede}<div class="istek-icinde"><Istekler listede onkapat={() => (istekler.acik = false)} /></div>{/if}
          </section>
        {/if}
        <section class="oda-sutunu" bind:this={odaSutunu} class:yok={kesfetTam || yalnizListe}>
          {#if gezinme.acikOdaId}
            <!-- Under the settings and Explore's preview the room keeps its place and a half-written message, but takes no focus; built again on every return it
                 cost 46 ms. · Ayarların ve Keşfet önizlemesinin altında oda yerini ve yarım mesajı korur ama odak almaz; her dönüşte yeniden kurulması 46 ms'ydi. -->
            <div class="oda-yuva" use:ortulu={ayarAcik || kesfetYanda}>{#key gezinme.acikOdaId}<Oda odaId={gezinme.acikOdaId} />{/key}</div>
          {:else if !sabitSutun}
            <Baslangic />
          {:else if !ayarAcik && !kesfetYanda}
            <!-- Explore has its own invitation: there is no chat list on the left there · Keşfet'in kendi daveti var: orada solda sohbet listesi yok -->
            <div class="bos">
              {#if tercihler.d.surumManzarasi}<KartManzarasi sayfa rakun />{/if}
              <BosDurum maskot={tercihler.d.surumManzarasi ? undefined : "selam"} baslik={t("kesfet.sec")} metin={t("kesfet.secAlt")} />
            </div>
          {/if}
          {#if kesfetYanda && kesfetSecili}
            <div class="ayar-paneli">{#key kesfetSecili.oda.odaId}{@render kesfetOnizleme(kesfetSecili)}{/key}</div>
          {/if}
          {#if gezinme.odaAyar}
            {#key gezinme.odaAyar.odaId}<Tembel ad="odaAyarlari" hedef={gezinme.odaAyar}>{#snippet iskelet()}<AyarIskeleti />{/snippet}</Tembel>{/key}
          {/if}
          {#if ayarAcik}
            {@const sayfa = altAd(gezinme.benAlt ?? "profil")}
            <div class="ayar-paneli">{#key sayfa}<div class="sekme-icerik" in:sekmeGir><Tembel ad={sayfa}>{#snippet iskelet()}<AyarIskeleti />{/snippet}</Tembel></div>{/key}</div>
          {/if}
          {#if arama.gorunur && arama.ekranAcik}<Tembel ad="arama" />{/if}
        </section>
        <!-- Beside the rail, over the list and the room, which keep their place underneath · Rayın yanında, listenin ve odanın üstünde; ikisi altta yerini korur -->
        {#if temaGalerisi.acik}<section class="galeri-yer" in:sekmeGir><Tembel ad="temalar" /></section>{/if}
        {#if kesfetTam && kesfetSecili}
          <!-- Full-screen Explore: the room is a card over the dimmed gallery, which keeps its columns and its place · Tam ekran Keşfet: oda, kararan galerinin üstünde bir karttır; galeri sütunlarını ve yerini korur -->
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
          <div class="kesfet-perde" onclick={() => (kesfetSecili = null)} in:perdeGir out:perdeCik></div>
          <div class="kesfet-kart" role="dialog" aria-label={kesfetSecili.oda.ad ?? t("ray.kesfet")} tabindex="-1" use:odakla in:menuGir out:menuCik>{@render kesfetOnizleme(kesfetSecili)}</div>
        {/if}
      </div>
    {:else}
      <!-- Phone: the list stays underneath (moves 25% left); the room slides in over it from the right and a swipe to the right closes it.
           Upright and on its side it is this one tree, so turning the phone rebuilds nothing (gezinme.svelte.ts, Sekil). -->
      <!-- Telefon: liste altta kalır (%25 sola kayar); oda üstüne sağdan girer, sağa kaydırınca kapanır.
           Dik de yan da bu tek ağaçtır; telefonu çevirmek hiçbir şeyi yeniden kurmaz (gezinme.svelte.ts, Sekil). -->
      <div class="telefon">
        <div class="ekran" class:dikey={!gezinme.yatay} class:yatay={gezinme.yatay} class:itildi={!!gezinme.acikOdaId || !!gezinme.odaAyar} style:--dock-yer={dockYuk > 0 && !gezinme.yatay ? `${dockYuk + 12}px` : undefined} bind:this={ekran} use:ortulu={!!gezinme.acikOdaId || !!gezinme.odaAyar}>
          <!-- One line from the first folder to Profil: with folder swiping on (default) the list goes through its folders first and then on to the main pages; off, straight to them. -->
          <!-- İlk klasörden Profil'e tek çizgi: klasör kaydırması açıkken (varsayılan) liste önce klasörlerini gezer, sonra ana sayfalara geçer; kapalıyken doğrudan onlara. -->
          <Sayfalayici bind:this={kabuk.sayfalar} sinirli sayfalar={ANA} secili={gezinme.sekme} sec={(id) => { gezinme.sekmeSec(id as Sekme); kabuk.altGizli = false; titret(6); }} ilerle={(f) => (kabuk.ilerleme = f)} kilitli={!!gezinme.benAlt || !!gezinme.odaAyar || kabuk.aramaOdakta || (gezinme.sekme === "alanlar" && alanlar.yigin.length > 0)}>
            {#snippet sayfa(id)}
              {#if id === "sohbetler"}<Sohbetler />{:else if id === "alanlar"}<Alanlar />{:else}<Tembel ad="ben">{#snippet iskelet()}<AyarIskeleti kartlar={[4, 4, 3]} />{/snippet}</Tembel>{/if}
            {/snippet}
          </Sayfalayici>
          <SohbetAramasi dock />
          <AltDock gizli={!dockGorunur} onboyut={(h) => (dockYuk = h)} />
        </div>
        {#if gezinme.acikOdaId}
          <div class="oda-katman" in:kayGir out:kayCik use:geriKaydir={{ etkin: () => gezinme.ustKatmanMi("oda"), geri: () => gezinme.odaKapat(), altta: () => ekran }}>
            {#key gezinme.acikOdaId}<Oda odaId={gezinme.acikOdaId} />{/key}
          </div>
        {/if}
        {#if gezinme.odaAyar}
          {#key gezinme.odaAyar.odaId}<Tembel ad="odaAyarlari" hedef={gezinme.odaAyar}>{#snippet iskelet()}<AyarIskeleti />{/snippet}</Tembel>{/key}
        {/if}
        {#if temaGalerisi.acik}<section class="galeri-yer" in:kayGir out:kayCik use:geriKaydir={{ etkin: () => !temaGalerisi.ilk, geri: () => temaGalerisi.kapat(), altta: () => ekran }}><Tembel ad="temalar" /></section>{/if}
      </div>
      {#if arama.gorunur && arama.ekranAcik}<Tembel ad="arama" />{/if}
    {/if}
  </div>
{/if}

<!-- Encryption sheets (verification, recovery key, ...) float above everything else. · Şifreleme sayfaları (doğrulama, kurtarma anahtarı...) her şeyin üstünde durur. -->
{#if oturum.ben}<TembelKatman ad="sifreleme" gerek={!!sifreleme.katman} />{/if}
<!-- Element Call layer: outside .uygulama so it covers everything; stays mounted while minimised. · Element Call katmanı: her şeyi kaplasın diye .uygulama dışında; küçültülünce de takılı kalır. -->
{#if oturum.ben}<EcKatman />{/if}
<KullaniciKarti />
{#if oturum.ben}<IstekKatmani />{/if}
{#if oturum.ben && matrisBaglanti.onizleme}
  <TembelKatman
    ad="odaOnizleme"
    oda={matrisBaglanti.onizleme.oda}
    kimlik={matrisBaglanti.onizleme.kimlik}
    yukleniyor={matrisBaglanti.onizleme.yukleniyor}
    sorun={matrisBaglanti.onizleme.sorun}
    onyeniden={() => matrisBaglanti.yeniden()}
    mesgul={!!odayaGir.suren[matrisBaglanti.girisKimligi]}
    onkatil={() => matrisBaglanti.katil()}
    onkapat={() => matrisBaglanti.kapat()}
  />
{/if}
<!-- Beside the chat, not in it: turning the phone or resizing the window rebuilds the chat. · Sohbetin içinde değil yanında: telefonu döndürmek ya da pencereyi boyutlandırmak sohbeti yeniden kurar. -->
{#if oturum.ben && gonderEkrani.duzenlenen}<TembelKatman ad="medyaAkisi" />{/if}
<!-- Signed out too: a file dropped on the page would open in place of the app. · Giriş yapılmamışken de: sayfaya bırakılan dosya uygulamanın yerine açılırdı. -->
<BirakmaAlani />
{#if oturum.ben && dosyaBakisi.kaynak}{#key dosyaBakisi.kaynak}<TembelKatman ad="dosyaBakisi" kaynak={dosyaBakisi.kaynak} />{/key}{/if}
<BaglantiOnay />
{#if oturum.ben}<HizliGecis />{/if}
{#if oturum.ben && klavye.palet}<Tembel ad="odaPaleti" />{/if}
{#if klavye.yardim}<Tembel ad="klavyeYardim" />{/if}
{#if oturum.ben}<BildirimPaneli />{/if}
{#if oturum.ben}<UstBildirim />{/if}
{#if kurulum.turAcik && oturum.ben}<Tembel ad="gezdirme" onbitir={() => { tercihler.yaz("gezdir", false); kurulum.turKapat(); }} />{/if}
<TembelKatman ad="kurulumRaporu" gerek={kurulum.acik} />
<TembelKatman ad="guncelleme" gerek={guncelleme.sayfaAcik} />
<Bildirim />

{#snippet kesfetOnizleme(k: { oda: BulunanOda; sunucu: string; dizin: readonly BulunanOda[] })}
  <TembelKatman
    ad="odaOnizleme"
    gomulu
    oda={k.oda}
    dizin={k.dizin}
    onsec={(oda) => (kesfetSecili = { ...k, oda })}
    mesgul={!!odayaGir.suren[k.oda.odaId]}
    onkatil={() => {
      void bulunanaGir(k.oda, k.sunucu);
    }}
    onkapat={kesfetTam ? () => (kesfetSecili = null) : undefined}
  />
{/snippet}

<style>
  .acilmadi { height: 100%; display: grid; place-content: center; padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom); }
  .uygulama { height: 100%; display: flex; flex-direction: column; min-height: 0; }
  /* Layers of a wide window, all measured against each other: room 0–15 · room pages (info, members, settings) and the app settings 20–22 ·
     list drawer 23–24 · strip and its "new" menu 25–26 · requests 27 · context menus 28 · sheets 30. Menus and sheets are drawn outside this
     window (UstKat.svelte), so no column can keep them under another one.
     Geniş pencerenin katmanları, hepsi birbirine göre: oda 0–15 · oda sayfaları (bilgi, üyeler, ayarlar) ve uygulama ayarları 20–22 ·
     liste çekmecesi 23–24 · şerit ve "yeni" menüsü 25–26 · istekler 27 · bağlam menüleri 28 · alt sayfalar 30. Menüler ve alt sayfalar bu
     pencerenin dışında çizilir (UstKat.svelte); hiçbir sütun onları ötekinin altında tutamaz. */
  .kabuk { --serit-en: max(76px, 4.75rem); position: relative; flex: 1; min-height: 0; display: flex; overflow: hidden; }
  .liste-sutunu { --liste-en: 360px; position: relative; width: var(--liste-en); flex: none; min-width: 0; min-height: 0; overflow: hidden; border-right: 1px solid var(--kenar-ince); background: var(--zemin); display: flex; flex-direction: column; }
  @media (min-width: 1180px) { .liste-sutunu { --liste-en: 380px; } }
  /* Compact: the list slides over the room beside the strip; without a room it takes the room's place. · Kompakt: liste şeridin yanında odanın üstüne gelir; oda yoksa onun yerini alır. */
  .liste-sutunu.cekmece { position: absolute; z-index: 24; top: 0; bottom: 0; left: var(--serit-en, 76px); width: min(380px, calc(100% - var(--serit-en, 76px) - 32px)); border: 1px solid color-mix(in srgb, var(--kenar) 65%, transparent); border-left: 0; border-radius: 0 var(--kose-4) var(--kose-4) 0; box-shadow: var(--kat-2); }
  /* Drawer close button sits on the right side of the drawer header; leave space so header actions never collide. */
  /* Çekmece kapatma düğmesi çekmece başlığının sağında durur; başlık eylemleriyle çakışmaması için yer bırakılır. */
  .cekmece-kapat { position: absolute; z-index: 4; top: calc(env(safe-area-inset-top) + .75rem); right: .75rem; width: 44px; height: 44px; border-radius: var(--kose-2); display: inline-flex; align-items: center; justify-content: center; background: var(--yuzey-2); color: var(--yazi-2); }
  @media (hover: hover) { .cekmece-kapat:hover { background: var(--uzerine-2); color: var(--yazi); } }
  .cekmece-kapat:active { background: var(--yuzey-3); }
  .liste-sutunu.cekmece :global(header.ust), .liste-sutunu.cekmece :global(header.baslik) { padding-right: calc(.75rem + 44px + 8px); }
  :global([data-yogunluk="kompakt"]) .liste-sutunu.sohbet-cekmece > .cekmece-kapat { top: calc(env(safe-area-inset-top) + .5rem); }
  /* Takes no room of its own: whatever stands beside the rail stays where it is underneath · Kendi yeri yoktur: rayın yanında ne varsa altında yerinde kalır */
  .istek-yer { position: relative; z-index: 27; flex: none; width: 0; margin-right: calc(-1 * var(--panel-ara, 0px)); }
  .istek-yer > div { position: absolute; inset: 0 auto 0 0; width: 360px; overflow: hidden; border-radius: var(--istek-kose, 0); }
  .istek-yer.serbest > div { --istek-kose: 0 var(--kose-4) var(--kose-4) 0; box-shadow: var(--kat-2); }
  @media (min-width: 1180px) { .istek-yer > div { width: 380px; } }
  .istek-icinde { position: absolute; z-index: 5; inset: 0; background: var(--zemin); }
  .liste-sutunu.dolu { flex: 1; width: auto; border-right: 0; }
  .sekme-icerik { position: relative; z-index: 1; flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; }
  /* The chat list has the same place and width seen or unseen, so leaving and returning measures nothing again · Sohbet listesi görünürken de beklerken de aynı yerde ve genişliktedir; gitmek de dönmek de hiçbir şeyi yeniden ölçtürmez */
  .sekme-icerik.kalici { position: absolute; z-index: 0; inset: 0 auto 0 0; width: calc(var(--liste-en) - var(--liste-cizgi, 1px)); }
  /* A plain sheet over the waiting list: hiding the list itself (opacity 0, visibility) makes WebKit restyle its every row · Bekleyen listenin üstüne düz bir örtü: listenin kendisini gizlemek (opacity 0, visibility) WebKit'e bütün satırlarını yeniden stillendirir */
  .liste-altta::after { content: ""; position: absolute; inset: 0; background: var(--zemin); }
  /* Compact Explore: permanent 400px directory column beside the strip (never a drawer). · Kompakt Keşfet: şeridin yanında kalıcı 400px dizin sütunu (çekmece değil). */
  .liste-sutunu.kesfet-sabit { width: min(400px, 46vw); }
  /* Wide Explore: the directory is a card gallery, so it gets room for 3 columns; the room preview still opens on the right.
     Geniş Keşfet: dizin bir kart galerisi, bu yüzden 3 sütunluk yer alır; oda önizlemesi yine sağda açılır. */
  .liste-sutunu.kesfet-genis { width: clamp(380px, 44vw, 640px); }
  /* Settings: the names of the pages need no more than this · Ayarlar: sayfa adlarına bu kadarı yeter */
  .liste-sutunu.ayar-sutunu { width: clamp(15rem, 28vw, 19rem); }
  .oda-yuva { display: contents; }
  .galeri-yer { position: absolute; z-index: 28; inset: 0 0 0 var(--serit-en); display: flex; flex-direction: column; overflow: hidden; background: var(--zemin); }
  .telefon > .galeri-yer { left: 0; box-shadow: var(--kat-sayfa); touch-action: pan-y; }
  .ayar-paneli { position: absolute; inset: 0; z-index: 22; display: flex; flex-direction: column; background: var(--zemin); }
  /* The list beside it is the way back · Geri dönüş yolu yanındaki listedir */
  .ayar-paneli :global(.baslik > .geri) { display: none; }
  .cekmece-perde { position: absolute; z-index: 23; inset: 0; background: var(--perde-renk); }
  .oda-sutunu.yok { display: none; }
  .oda-sutunu { position: relative; flex: 1; min-width: 0; min-height: 0; overflow: hidden; display: flex; flex-direction: column; background: var(--zemin); }
  .kesfet-perde { position: absolute; z-index: 1; inset: 0 0 0 var(--serit-en); background: rgb(0 0 0 / var(--perde-koyu, .28)); -webkit-backdrop-filter: var(--perde-bulanik, none); backdrop-filter: var(--perde-bulanik, none); }
  /* As tall as what it holds; anchored by its top, so late messages only lengthen it downwards · İçindeki kadar uzun; üstünden sabit, geç gelen mesajlar onu yalnızca aşağı uzatır */
  .kesfet-kart {
    position: absolute; z-index: 2; top: min(12%, 7rem); left: var(--serit-en); right: 0; margin-inline: auto; width: min(32rem, calc(100% - var(--serit-en) - 2rem)); max-height: calc(100% - 2 * min(12%, 7rem));
    display: flex; flex-direction: column; overflow: hidden; outline: none; background: var(--yuzey-1); transform-origin: center top;
    border: 1px solid color-mix(in srgb, var(--kenar) 65%, transparent); border-radius: var(--kose-3); box-shadow: var(--kat-2);
  }
  .telefon { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; min-width: 0; overflow: hidden; }
  /* No z-index on purpose: a stacking context here would trap the context menu's highlighted message under its own scrim. */
  /* Bilerek z-index yok: burada bir yığın bağlamı, bağlam menüsünün vurgulu mesajını kendi perdesinin altında hapseder. */
  .oda-katman { touch-action: pan-y; box-shadow: var(--kat-sayfa); position: absolute; inset: 0; background: var(--zemin); display: flex; flex-direction: column; }
  .ekran { position: relative; flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; transition: transform var(--sure-ekran) var(--egri-ac); }
  /* Set aside with `use:ortulu`, not `inert`: that restyled every row, 24 ms before a chat could even start to slide in. One plain sheet over the
     page takes the taps while the chat is still on its way. · `inert` ile değil `use:ortulu` ile kenara alınır: o her satırı yeniden
     stillendiriyordu, sohbet daha kaymaya başlamadan 24 ms. Sohbet yoldayken dokunuşları sayfanın üstündeki tek düz örtü alır. */
  /* `isolate`: the sheet stays under the chat even when nothing is shifted (reduced motion) · `isolate`: hiçbir şey kaymasa da (az hareket) örtü sohbetin altında kalır */
  .ekran:global([data-ortulu]) { isolation: isolate; }
  .ekran:global([data-ortulu])::after { content: ""; position: absolute; inset: 0; z-index: 99; }
  .ekran:global([data-ortulu]) :global(.yuklenme) { animation-play-state: paused; }
  .ekran.itildi { transform: translate3d(-25%, 0, 0); }
  .ekran.dikey { --dock-yer: calc(96px + env(safe-area-inset-bottom)); }
  /* Landscape phone: the dock stands on the left edge, so the pages keep that side free instead of the bottom. px like the dock itself.
     Yatay telefon: dock sol kenarda dikilir; sayfalar alttan değil o yandan yer bırakır. Dock'un kendisi gibi px. */
  .ekran.yatay { --dock-yer: calc(12px + env(safe-area-inset-bottom)); padding: 0 env(safe-area-inset-right) 0 calc(80px + env(safe-area-inset-left)); --pay-sol: 0px; --pay-sag: 0px; }
  .bos { position: relative; isolation: isolate; flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; padding-bottom: clamp(5rem, 20vh, 11rem); }
</style>
