<!--
  Root: decides between loading, login and the main shell. The shell is chosen by the SHAPE of the screen (design section 15):
   - tablet  (width >= 768 and height > 500): 76px labelled rail | 360px list (380px from 1180px) | room, side by side
   - landscape phone (height <= 500, even if 844px wide): 72px labelled rail | ~300px list | room, side by side (swipe-right / back still closes the room)
   - portrait phone: three swipeable main pages + floating bottom dock (hidden inside a room)
  Kök: yükleniyor, giriş ve ana kabuk arasında karar verir. Kabuk ekranın ŞEKLİNE göre seçilir (tasarım bölüm 15):
   - tablet (genişlik >= 768 ve yükseklik > 500): 76px etiketli ray | 360px liste (1180px'ten sonra 380px) | oda, yan yana
   - yatay telefon (yükseklik <= 500, 844px geniş olsa bile): 72px etiketli ray | ~300px liste | oda, yan yana (sağa kaydırma / geri tuşu odayı kapatır)
   - dikey telefon: kaydırılabilir üç ana sayfa + yüzen alt dock (odada gizli)
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";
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
  import HizliGecis from "./lib/bilesenler/HizliGecis.svelte";
  import BaglantiOnay from "./lib/bilesenler/BaglantiOnay.svelte";
  import OdaKesfet from "./lib/bilesenler/OdaKesfet.svelte";
  import OdaOnizlemeSayfasi from "./lib/bilesenler/OdaOnizlemeSayfasi.svelte";
  import BosDurum, { hataCoz } from "./lib/bilesenler/BosDurum.svelte";
  import { matrisBaglanti, matrisBaglantiBaslat } from "./lib/durum/matrisBaglanti.svelte";
  import { kabuk } from "./lib/durum/kabuk.svelte";
  import { sohbetChipleri } from "./lib/durum/sohbetChipleri.svelte";
  import { paketler } from "./lib/emoji/paketler.svelte";
  import { tercihler } from "./lib/durum/tercihler.svelte";
  import AramaCubugu from "./lib/bilesenler/AramaCubugu.svelte";
  import EcCubuk from "./lib/arama-ec/EcCubuk.svelte";
  import EcKatilSeridi from "./lib/arama-ec/EcKatilSeridi.svelte";
  import EcKatman from "./lib/arama-ec/EcKatman.svelte";
  import UstBildirim from "./lib/bilesenler/UstBildirim.svelte";
  import Bildirim from "./lib/bilesenler/Bildirim.svelte";
  import BildirimPaneli from "./lib/bilesenler/BildirimPaneli.svelte";
  import GuncellemeSayfasi from "./lib/bilesenler/GuncellemeSayfasi.svelte";
  import KurulumRaporu from "./lib/bilesenler/KurulumRaporu.svelte";
  import SifrelemeKatmani from "./lib/bilesenler/SifrelemeKatmani.svelte";
  import AltDock from "./lib/bilesenler/AltDock.svelte";
  import Sayfalayici from "./lib/bilesenler/Sayfalayici.svelte";
  import SohbetAramasi from "./lib/ekranlar/SohbetAramasi.svelte";
  import { geriKaydir } from "./lib/geriKaydir";
  import OdaSeridi from "./lib/bilesenler/OdaSeridi.svelte";
  import Ikon from "./lib/bilesenler/Ikon.svelte";
  import { duzen } from "./lib/durum/duzen.svelte";
  import { klavye, klavyeBaslat } from "./lib/klavyeKisayol.svelte";
  import { cekmeceCik, cekmeceGir, perdeCik, perdeGir, sekmeGir } from "./lib/gecis";
  import Ray from "./lib/bilesenler/Ray.svelte";
  import Alanlar from "./lib/ekranlar/Alanlar.svelte";
  import Giris from "./lib/ekranlar/Giris.svelte";
  import Oda from "./lib/ekranlar/Oda.svelte";
  import Sohbetler from "./lib/ekranlar/Sohbetler.svelte";
  // Screens most sessions open rarely or late load on demand (src/lib/tembel.ts) and are preloaded once the app is idle.
  // Çoğu oturumun seyrek ya da geç açtığı ekranlar istenince yüklenir (src/lib/tembel.ts) ve uygulama boşalınca ön yüklenir.
  import Tembel from "./lib/bilesenler/Tembel.svelte";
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
  import { t } from "./lib/i18n";
  import { hataBildir } from "./lib/mesaj/eylemler";
  import { arkaPlanAyarla, bildirimSistemiBaslat } from "./lib/bildirim-sistem";
  import { ustBildirim } from "./lib/durum/ustBildirim.svelte";

  const ANA: Sekme[] = ["sohbetler", "alanlar", "ben"];
  let ekran: HTMLDivElement | undefined = $state();
  let dockYuk = $state(0);
  const dockGorunur = $derived(gezinme.sekil === "telefon" && !gezinme.acikOdaId && !gezinme.benAlt && !gezinme.odaAyar && !kabuk.aramaOdakta);
  // Selected directory room preview shown in the desktop room column while on the Explore tab.
  // Keşfet sekmesindeyken masaüstü oda sütununda gösterilen seçili dizin odası önizlemesi.
  let kesfetSecili = $state<{ oda: BulunanOda; sunucu: string } | null>(null);
  const kesfetAcik = $derived(gezinme.sekme === "kesfet");
  const doluListe = $derived(duzen.kompakt && !kesfetAcik && !gezinme.acikOdaId && !gezinme.odaAyar);
  // Holds the list mounted across the single render between wide→compact transition and duzen's effect settling.
  // Geniş→kompakt geçişiyle duzen etkisinin oturması arasındaki tek karede listeyi takılı tutar.
  let kompaktGecisTut = $state(false);
  const cekmeceAcik = $derived(duzen.kompakt && (duzen.cekmece || kompaktGecisTut) && !kesfetAcik && !doluListe);
  // Skip the scrim outro when leaving compact mode so it never dims the restored rail and list column.
  // Kompakt kipten çıkarken perde çıkış animasyonunu atla; geri gelen ray ve liste sütununu karartmasın.
  const cekmecePerdeCik = (n: Element) => (duzen.kompakt ? perdeCik(n) : { duration: 0 });
  // Not an `in:` transition: coming from Explore the column is already in the page and only becomes a drawer.
  // `in:` geçişi değil: Keşfet'ten gelirken sütun zaten sayfadadır, yalnızca çekmeceye dönüşür.
  let listeSutunu: HTMLElement | undefined = $state();
  $effect(() => {
    if (cekmeceAcik && listeSutunu) cekmeceGir(listeSutunu);
  });

  let oncekiKompaktPre = untrack(() => duzen.kompakt);
  let oncekiListeAcikPre = untrack(() => gezinme.genis && !duzen.kompakt && !duzen.listeGizli);
  $effect.pre(() => {
    const genis = gezinme.genis;
    const kompakt = duzen.kompakt;
    const dolu = doluListe;
    const listeAcik = genis && !kompakt && !duzen.listeGizli;
    // Wide → compact while a Ben sub-page (e.g. Appearance) is open in the left panel: keep the panel mounted as a drawer.
    // Sol panelde bir Ben alt sayfası (ör. Görünüm) açıkken geniş → kompakt geçişi: paneli çekmece olarak takılı tut.
    if (genis && !oncekiKompaktPre && kompakt && oncekiListeAcikPre && !kesfetAcik && !dolu && untrack(() => gezinme.benAlt)) {
      kompaktGecisTut = true;
    }
    oncekiKompaktPre = kompakt;
    oncekiListeAcikPre = listeAcik;
  });

  let oncekiGenis = untrack(() => gezinme.genis);
  let oncekiCekmece = untrack(() => cekmeceAcik);
  $effect(() => {
    const genis = gezinme.genis;
    const kompakt = duzen.kompakt;
    const cekmece = cekmeceAcik;
    const dolu = doluListe;
    const sekil = gezinme.sekil;
    const tut = kompaktGecisTut;

    untrack(() => {
      if (tut) {
        kompaktGecisTut = false;
        if (genis && kompakt && !kesfetAcik && !dolu && gezinme.benAlt) {
          duzen.cekmeceAc();
        }
      }

      // Closing the compact drawer while a Ben sub-page is open inside it must also release the hidden benAlt layer.
      // İçinde Ben alt sayfası açık olan kompakt çekmece kapanınca gizli benAlt katmanı da bırakılmalı.
      if (genis && kompakt && oncekiCekmece && !cekmece && !dolu && !kesfetAcik && gezinme.benAlt) {
        gezinme.benAltKapat();
      }

      // Wide desktop → phone / landscape phone: register the open room's back layer and align the portrait dock indicator.
      // Geniş masaüstü → telefon / yatay telefon: açık odanın geri katmanını kaydet ve dikey dock göstergesini hizala.
      if (oncekiGenis && !genis) {
        if (sekil === "telefon") {
          const i = ANA.indexOf(gezinme.sekme);
          if (i >= 0) kabuk.ilerleme = i;
        }
        if (gezinme.acikOdaId) {
          const odaId = gezinme.acikOdaId;
          const acikAyar = gezinme.odaAyar;
          gezinme.odaAc(odaId, true);
          if (acikAyar) gezinme.odaAyarAc(acikAyar);
        }
      }
    });

    oncekiGenis = genis;
    oncekiCekmece = cekmece;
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

  // Rare screens are fetched while idle after start, so even their first opening rarely shows a skeleton.
  // Seyrek ekranlar açılıştan sonra boştayken getirilir; ilk açılışlarında bile iskelet nadiren görünür.
  onMount(() => bostaOnYukle(["ben", "odaAyarlari", "arama", "odaPaleti", "klavyeYardim", "tur"], 2500));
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
  /** Finishes or skips the first-run tour and opens the setup report once automatically. · İlk kurulum turunu bitirir/geçer ve kurulum raporunu bir kez otomatik açar. */
  function ilkTurBitir() {
    tercihler.yaz("turGoruldu", true);
    if (!tercihler.d.raporGosterildi) {
      tercihler.yaz("raporGosterildi", true);
      kurulumRaporuAc();
    }
  }
</script>

{#if !oturum.hazir}
  <!-- Splash (fades over the app once it is drawn) only while the saved session is restored; cached rooms never wait behind it. · Açılış ekranı yalnızca kayıtlı oturum geri yüklenirken; önbellekteki odalar onun arkasında beklemez. -->
  <Acilis />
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
    <!-- While the phone dock is on screen the call bar is its upper storey, not a second bar. · Telefon dock'u görünürken arama çubuğu onun üst katıdır, ikinci bir çubuk değil. -->
    {#if !dockGorunur}<AramaCubugu /><EcCubuk />{/if}
    <EcKatilSeridi />
    {#if gezinme.genis}
      <div class="kabuk">
        {#if duzen.kompakt}
          <OdaSeridi />
          {#if cekmeceAcik}
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <div class="cekmece-perde" onclick={() => duzen.cekmeceKapat()} in:perdeGir out:cekmecePerdeCik></div>
          {/if}
        {:else if !duzen.listeGizli || kesfetAcik}
          <Ray />
        {/if}
        {#if duzen.kompakt ? kesfetAcik || cekmeceAcik || doluListe : !duzen.listeGizli || kesfetAcik}
          <section
            class="liste-sutunu"
            bind:this={listeSutunu}
            out:cekmeceCik
            class:cekmece={cekmeceAcik}
            class:sohbet-cekmece={cekmeceAcik && gezinme.sekme === "sohbetler"}
            class:dolu={doluListe}
            class:kesfet-sabit={duzen.kompakt && kesfetAcik}
            class:kesfet-genis={!duzen.kompakt && kesfetAcik}
          >
            {#if cekmeceAcik}
              <button
                type="button"
                class="cekmece-kapat"
                aria-label={t("palet.komutListeGizle")}
                title="{t("palet.komutListeGizle")} (Ctrl+B)"
                onclick={() => duzen.cekmeceKapat()}
              >
                <Ikon ad="yanPanel" boyut={20} />
              </button>
            {/if}
            <!-- One short enter motion per rail section change (gecis.ts sekmeGir) · Ray bölümü her değiştiğinde tek kısa giriş hareketi (gecis.ts sekmeGir) -->
            {#key gezinme.sekme}
              <div class="sekme-icerik" in:sekmeGir>
                {#if gezinme.sekme === "sohbetler"}
                  <Sohbetler />
                {:else if gezinme.sekme === "alanlar"}
                  <Alanlar />
                {:else if gezinme.sekme === "kesfet"}
                  <OdaKesfet gomulu seciliId={kesfetSecili?.oda.odaId ?? null} onsec={(oda, sunucu) => (kesfetSecili = { oda, sunucu })} />
                {:else}
                  <Tembel ad="ben">{#snippet iskelet()}<AyarIskeleti kartlar={[4, 4, 3]} />{/snippet}</Tembel>
                {/if}
              </div>
            {/key}
          </section>
        {/if}
        <section class="oda-sutunu" class:yok={doluListe}>
          {#if kesfetAcik && kesfetSecili}
            {#key kesfetSecili.oda.odaId}
              <OdaOnizlemeSayfasi
                gomulu
                oda={kesfetSecili.oda}
                mesgul={!!odayaGir.suren[kesfetSecili.oda.odaId]}
                onkatil={() => {
                  if (kesfetSecili) void bulunanaGir(kesfetSecili.oda, kesfetSecili.sunucu);
                }}
                onkapat={() => (kesfetSecili = null)}
              />
            {/key}
          {:else if gezinme.acikOdaId}
            {#key gezinme.acikOdaId}<Oda odaId={gezinme.acikOdaId} />{/key}
          {:else}
            <!-- Explore has its own invitation: there is no chat list on the left there · Keşfet'in kendi daveti var: orada solda sohbet listesi yok -->
            <div class="bos">
              <BosDurum maskot="selam" baslik={t(kesfetAcik ? "kesfet.sec" : "oda.sec")} metin={t(kesfetAcik ? "kesfet.secAlt" : "oda.secAlt")} />
            </div>
          {/if}
          {#if gezinme.odaAyar}
            {#key gezinme.odaAyar.odaId}<Tembel ad="odaAyarlari" hedef={gezinme.odaAyar}>{#snippet iskelet()}<AyarIskeleti />{/snippet}</Tembel>{/key}
          {/if}
          {#if arama.gorunur && arama.ekranAcik}<Tembel ad="arama" />{/if}
        </section>
      </div>
    {:else if gezinme.yatay}
      <!-- Landscape phone: labelled compact rail + ~300px list + room side by side; opening a room never hides the list, and swipe-right / back still closes it. -->
      <!-- Yatay telefon: etiketli kompakt ray + ~300px liste + oda yan yana; oda açılınca liste gizlenmez, sağa kaydırma ve geri tuşu odayı kapatır. -->
      <div class="telefon yatay">
        <Ray kompakt />
        <section class="liste-sutunu yatay-liste">
          {#if gezinme.sekme === "sohbetler"}
            <Sohbetler />
          {:else if gezinme.sekme === "alanlar"}
            <Alanlar />
          {:else if gezinme.sekme === "kesfet"}
            <OdaKesfet gomulu />
          {:else}
            <Tembel ad="ben">{#snippet iskelet()}<AyarIskeleti kartlar={[4, 4, 3]} />{/snippet}</Tembel>
          {/if}
        </section>
        <section class="oda-sutunu yatay-oda">
          <div class="bos" aria-hidden={!!gezinme.acikOdaId || undefined} inert={!!gezinme.acikOdaId}><BosDurum maskot="selam" boyut={84} baslik={t("oda.sec")} /></div>
          {#if gezinme.acikOdaId}
            <div class="yatay-oda-katman" in:kayGir out:kayCik use:geriKaydir={{ etkin: () => gezinme.ustKatmanMi("oda"), geri: () => gezinme.odaKapat() }}>
              {#key gezinme.acikOdaId}<Oda odaId={gezinme.acikOdaId} />{/key}
            </div>
          {/if}
          {#if gezinme.odaAyar}
            {#key gezinme.odaAyar.odaId}<Tembel ad="odaAyarlari" hedef={gezinme.odaAyar}>{#snippet iskelet()}<AyarIskeleti />{/snippet}</Tembel>{/key}
          {/if}
        </section>
      </div>
      {#if arama.gorunur && arama.ekranAcik}<Tembel ad="arama" />{/if}
    {:else}
      <!-- Portrait phone: the list stays underneath (moves 25% left); the room slides in over it from the right and a swipe to the right closes it. -->
      <!-- Dikey telefon: liste altta kalır (%25 sola kayar); oda üstüne sağdan girer, sağa kaydırınca kapanır. -->
      <div class="telefon">
        <div class="ekran dikey" class:itildi={!!gezinme.acikOdaId || !!gezinme.odaAyar} style:--dock-yer={dockYuk > 0 ? `${dockYuk + 12}px` : undefined} bind:this={ekran} inert={!!gezinme.acikOdaId || !!gezinme.odaAyar}>
          <!-- Portrait phone: when folder swiping is on (default), horizontal swipe belongs to folders and the dock switches main pages; when off, swiping switches main pages. -->
          <!-- Dikey telefon: klasör kaydırması açıkken (varsayılan) yatay kaydırma klasörlerindir ve ana sayfalar dock'tan geçilir; kapalıyken kaydırma ana sayfaları değiştirir. -->
          <Sayfalayici sayfalar={ANA} secili={gezinme.sekme} sec={(id) => { gezinme.sekmeSec(id as Sekme); kabuk.altGizli = false; titret(6); }} ilerle={(f) => (kabuk.ilerleme = f)} kilitli={sohbetChipleri.klasorKaydir || !!gezinme.benAlt || !!gezinme.odaAyar || kabuk.aramaOdakta || (gezinme.sekme === "alanlar" && alanlar.yigin.length > 0)}>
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
      </div>
      {#if arama.gorunur && arama.ekranAcik}<Tembel ad="arama" />{/if}
    {/if}
  </div>
{/if}

<!-- Encryption sheets (verification, recovery key, ...) float above everything else. · Şifreleme sayfaları (doğrulama, kurtarma anahtarı...) her şeyin üstünde durur. -->
{#if oturum.ben}<SifrelemeKatmani />{/if}
<!-- Element Call layer: outside .uygulama so it covers everything; stays mounted while minimised. · Element Call katmanı: her şeyi kaplasın diye .uygulama dışında; küçültülünce de takılı kalır. -->
{#if oturum.ben}<EcKatman />{/if}
<KullaniciKarti />
{#if oturum.ben}<IstekKatmani />{/if}
{#if oturum.ben && matrisBaglanti.onizleme}
  <OdaOnizlemeSayfasi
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
<BaglantiOnay />
{#if oturum.ben}<HizliGecis />{/if}
{#if oturum.ben && klavye.palet}<Tembel ad="odaPaleti" />{/if}
{#if klavye.yardim}<Tembel ad="klavyeYardim" />{/if}
{#if oturum.ben}<BildirimPaneli />{/if}
{#if oturum.ben}<UstBildirim />{/if}
{#if kurulum.turAcik}<Tembel ad="tur" tekrar onbitir={() => kurulum.turKapat()} />{/if}
<KurulumRaporu />
<GuncellemeSayfasi />
<Bildirim />

<style>
  .acilmadi { height: 100%; display: grid; place-content: center; padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom); }
  .uygulama { height: 100%; display: flex; flex-direction: column; min-height: 0; }
  .kabuk { --serit-en: max(76px, 4.75rem); position: relative; flex: 1; min-height: 0; display: flex; overflow: hidden; }
  .liste-sutunu { position: relative; width: 360px; flex: none; min-width: 0; min-height: 0; overflow: hidden; border-right: 1px solid var(--kenar-ince); background: var(--zemin); display: flex; flex-direction: column; }
  @media (min-width: 1180px) { .liste-sutunu { width: 380px; } }
  /* Compact: the list slides over the room beside the strip; without a room it takes the room's place. · Kompakt: liste şeridin yanında odanın üstüne gelir; oda yoksa onun yerini alır. */
  .liste-sutunu.cekmece { position: absolute; z-index: 5; top: 0; bottom: 0; left: var(--serit-en, 76px); width: min(380px, calc(100% - var(--serit-en, 76px) - 32px)); border: 1px solid color-mix(in srgb, var(--kenar) 65%, transparent); border-left: 0; border-radius: 0 1.25rem 1.25rem 0; box-shadow: var(--kat-2); }
  /* Drawer close button sits on the right side of the drawer header; leave space so header actions never collide. */
  /* Çekmece kapatma düğmesi çekmece başlığının sağında durur; başlık eylemleriyle çakışmaması için yer bırakılır. */
  .cekmece-kapat { position: absolute; z-index: 4; top: calc(env(safe-area-inset-top) + .75rem); right: .75rem; width: 44px; height: 44px; border-radius: 22px; display: inline-flex; align-items: center; justify-content: center; background: var(--yuzey-2); color: var(--yazi-2); }
  @media (hover: hover) { .cekmece-kapat:hover { background: var(--yuzey-3); color: var(--yazi); } }
  .cekmece-kapat:active { background: var(--yuzey-3); }
  .liste-sutunu.cekmece :global(header.ust), .liste-sutunu.cekmece :global(header.baslik) { padding-right: calc(.75rem + 44px + 8px); }
  :global([data-yogunluk="kompakt"]) .liste-sutunu.sohbet-cekmece > .cekmece-kapat { top: calc(env(safe-area-inset-top) + .5rem); }
  .liste-sutunu.dolu { flex: 1; width: auto; border-right: 0; }
  .sekme-icerik { flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; }
  /* Compact Explore: permanent 400px directory column beside the strip (never a drawer). · Kompakt Keşfet: şeridin yanında kalıcı 400px dizin sütunu (çekmece değil). */
  .liste-sutunu.kesfet-sabit { width: min(400px, 46vw); }
  /* Wide Explore: the directory is a card gallery, so it gets room for 3 columns; the room preview still opens on the right.
     Geniş Keşfet: dizin bir kart galerisi, bu yüzden 3 sütunluk yer alır; oda önizlemesi yine sağda açılır. */
  .liste-sutunu.kesfet-genis { width: clamp(380px, 44vw, 640px); }
  .cekmece-perde { position: absolute; z-index: 4; inset: 0; background: color-mix(in srgb, var(--zemin) 55%, transparent); }
  .oda-sutunu.yok { display: none; }
  .oda-sutunu { position: relative; flex: 1; min-width: 0; min-height: 0; overflow: hidden; display: flex; flex-direction: column; background: var(--zemin); }
  .telefon { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; min-width: 0; overflow: hidden; }
  /* Landscape phone: rail on the left, ~300px list and room side by side. · Yatay telefon: solda ray, ~300px liste ve oda yan yana. */
  .telefon.yatay { flex-direction: row; }
  .liste-sutunu.yatay-liste { width: min(300px, 42vw); }
  .yatay-oda { overflow: hidden; padding-right: env(safe-area-inset-right); }
  .yatay-oda-katman { touch-action: pan-y; position: absolute; inset: 0; padding-right: env(safe-area-inset-right); background: var(--zemin); display: flex; flex-direction: column; }
  /* No z-index on purpose: a stacking context here would trap the context menu's highlighted message under its own scrim. */
  /* Bilerek z-index yok: burada bir yığın bağlamı, bağlam menüsünün vurgulu mesajını kendi perdesinin altında hapseder. */
  .oda-katman { touch-action: pan-y; box-shadow: -8px 0 24px rgb(0 0 0 / .25); position: absolute; inset: 0; background: var(--zemin); display: flex; flex-direction: column; }
  .ekran { position: relative; flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; transition: transform var(--sure-ekran) var(--egri-ac); }
  .ekran[inert] :global(*) { animation-play-state: paused !important; }
  .ekran.itildi { transform: translate3d(-25%, 0, 0); }
  .ekran.dikey { --dock-yer: calc(96px + env(safe-area-inset-bottom)); }
  .bos { flex: 1; display: flex; align-items: center; justify-content: center; }
</style>
