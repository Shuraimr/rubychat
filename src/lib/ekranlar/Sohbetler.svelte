<!--
  Chat list: title, folder tabs (Telegram style; hide / reorder with the sliders button) over a swipeable pager with one page per folder. On phones
  the bottom dock holds search, new chat and the profile; on wider shapes the search pill + hexagon stay at the bottom of this column.
  Sohbet listesi: başlık, klasör sekmeleri (Telegram tarzı; ayar düğmesiyle gizle / sırala) ve klasör başına bir sayfası olan kaydırılabilir sayfalayıcı.
  Telefonda arama, yeni sohbet ve profil alt dock'tadır; geniş şekillerde arama hapı + altıgen bu sütunun altında kalır.
  Searching on wide shapes happens in this same list: the folder strip travels down to the field, so where to look and what to type are in
  one place, and the rows narrow as you type. It finds chats and people; messages and commands belong to the launcher.
  Geniş şekillerde arama bu listenin kendisinde olur: klasör şeridi arama alanının yanına iner, nerede aranacağı ile ne yazılacağı tek
  yerdedir; satırlar yazdıkça azalır. Sohbet ve kişi bulur; mesajlar ve komutlar launcher'ın işidir.
-->
<script lang="ts">
  import { flushSync, onDestroy, onMount, tick, untrack } from "svelte";
  import { odaBildirimModuYaz, odaSabitle, odaSesiniAc, okunduIsaretle, okunmadiIsaretle } from "../api/komutlar";
  import BaglamMenusu, { type MenuEylemi } from "../bilesenler/BaglamMenusu.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import AltSayfa from "../bilesenler/AltSayfa.svelte";
  import Anahtar from "../bilesenler/Anahtar.svelte";
  import BosDurum from "../bilesenler/BosDurum.svelte";
  import EsitlemeSeridi from "../bilesenler/EsitlemeSeridi.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import Secici from "../bilesenler/Secici.svelte";
  import Zil from "../bilesenler/Zil.svelte";
  import KlasorSekmeleri, { type Sekme } from "../bilesenler/KlasorSekmeleri.svelte";
  import { tercihler } from "../durum/tercihler.svelte";
  import { kaydirarakGoster } from "../kaydir";
  import { klavye } from "../klavyeKisayol.svelte";
  import { hataBildir } from "../mesaj/eylemler";
  import Maskot from "../bilesenler/Maskot.svelte";
  import SohbetListesi from "../bilesenler/SohbetListesi.svelte";
  import Sayfalayici from "../bilesenler/Sayfalayici.svelte";
  import SohbetAramasi from "./SohbetAramasi.svelte";
  import YeniSayfalar from "../bilesenler/YeniSayfalar.svelte";
  import type { YeniSayfa } from "../bilesenler/YeniMenusu.svelte";
  import { eslesen, katla } from "../adEslesme";
  import { alanlar } from "../durum/alanlar.svelte";
  import { duzen } from "../durum/duzen.svelte";
  import { ayarDosyasi } from "../durum/ayarDosyasi.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { waapiOynat } from "../gecis";
  import { sureMs } from "../hareket";
  import { altKaydirma, kabuk } from "../durum/kabuk.svelte";
  import { istekler } from "../durum/istekler.svelte";
  import Avatar from "../bilesenler/Avatar.svelte";
  import Parcaciklar from "../bilesenler/Parcaciklar.svelte";
  import { sohbetRenk } from "../kisiRenk";
  import { odalar, type Siralama, type Suzgec } from "../durum/odalar.svelte";
  import { onYukle } from "../durum/onYukle.svelte";
  import { sohbetChipleri, type SekmeId } from "../durum/sohbetChipleri.svelte";
  import { t, type Anahtar as TrAnahtar } from "../i18n";
  import { bildirimIzni, bildirimIzniAc } from "../bildirim-sistem";
  import AlanGorunumu from "./AlanGorunumu.svelte";

  // Notification permission card (design 09). · Bildirim izni kartı (tasarım 09).
  let izinKarti = $state(false);
  onMount(() => {
    bildirimIzni().then((d) => (izinKarti = d === "verilmedi")).catch(() => {});
  });
  async function izinIste() {
    try {
      izinKarti = (await bildirimIzniAc()) === "verilmedi";
    } catch {
      izinKarti = false;
    }
  }

  /** In wide windows this list waits, drawn but unseen, while another section is open (App.svelte) · Geniş pencerede başka bölüm açıkken bu liste çizili ama görünmez bekler (App.svelte) */
  const bekliyor = $derived(gezinme.genis && gezinme.sekme !== "sohbetler");

  let yeniSayfa = $state<YeniSayfa | null>(null);
  /** Name typed in the search, for the "new chat" page · Aramada yazılan ad, "yeni sohbet" sayfası için */
  let yeniKisi = $state("");
  // Opened by the Vim ":yeni" command · Vim ":yeni" komutuyla açılır
  $effect(() => {
    if (!klavye.yeniSohbetBekleyen || bekliyor) return;
    klavye.yeniSohbetBekleyen = false;
    yeniSayfa = "kisi";
  });

  // Stable per-row callbacks (take room id) so unchanged SohbetSatiri rows keep identical props.
  // Satır başına sabit geri çağırmalar (oda kimliği alır): değişmeyen SohbetSatiri satırları aynı prop'ları korur.
  function odaSec(odaId: string) {
    const o = odalar.liste.find((x) => x.id === odaId);
    if (o?.davet) istekler.ac();
    else gezinme.odaAc(odaId);
  }

  // Long press (right click) on a row: pin, read / unread, mute · Satıra uzun bas (sağ tık): sabitle, okundu / okunmadı, sessiz
  let menu = $state<{ x: number; y: number; eylemler: MenuEylemi[] } | null>(null);
  function odaMenusu(odaId: string, x: number, y: number) {
    const o = odalar.liste.find((x) => x.id === odaId);
    if (!o || o.davet) return;
    const eylemler: MenuEylemi[] = [{ ikon: "sabitle", etiket: t(o.sabit ? "sohbetler.sabitKaldir" : "sohbetler.sabitle"), calistir: () => void odaSabitle(o.id, !o.sabit).catch(() => bildirim.goster(t("sohbetler.sabitHata"), 4000, { tur: "hata" })) }];
    if (o.okunmamis > 0) eylemler.push({ ikon: "onay", etiket: t("sohbetler.okundu"), calistir: () => void okunduIsaretle(o.id).catch(hataBildir) });
    else eylemler.push({ ikon: "okunmadi", etiket: t("liste.okunmadiYap"), calistir: () => okunmadiYap(o.id) });
    eylemler.push(
      o.sessiz
        ? { ikon: "zil", etiket: t("liste.sesiAc"), calistir: () => void odaSesiniAc(o.id).catch(hataBildir) }
        : { ikon: "zilKapali", etiket: t("liste.sessizeAl"), calistir: () => void odaBildirimModuYaz(o.id, "sessiz").catch(hataBildir) },
    );
    menu = { x, y, eylemler };
  }
  /** "I will come back to it": a room that stays open beside the list would read itself again at once, so it is closed. */
  /** "Buna döneceğim": listenin yanında açık kalan oda kendini hemen yeniden okundu yapardı; bu yüzden kapanır. */
  function okunmadiYap(odaId: string) {
    if (gezinme.acikOdaId === odaId) gezinme.odaKapat();
    void okunmadiIsaretle(odaId).catch(hataBildir);
  }

  /** Reports visible room ids to the preloader after scrolling settles (~250 ms debounce, passive scroll). */
  /** Kaydırma durulunca (~250 ms gecikme, pasif scroll) ekranda görünen oda kimliklerini ön yükleyiciye bildirir. */
  function gorunenIzle(node: HTMLElement, secenek: { aktif: boolean }) {
    let aktif = secenek.aktif;
    let zamanlayici: ReturnType<typeof setTimeout> | undefined;
    const bildir = () => {
      if (!aktif) return;
      const r = node.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const ustSinir = r.top + tepeYuk;
      const altSinir = r.bottom;
      const satirlar = node.querySelectorAll<HTMLElement>("[data-oda-id]");
      const idler: string[] = [];
      for (const s of satirlar) {
        const sr = s.getBoundingClientRect();
        if (sr.bottom <= ustSinir) continue;
        if (sr.top >= altSinir) break;
        const id = s.dataset.odaId;
        if (id) idler.push(id);
      }
      if (idler.length > 0) onYukle.gorunenler(idler);
    };
    const planla = () => {
      if (!aktif) return;
      clearTimeout(zamanlayici);
      zamanlayici = setTimeout(bildir, 250);
    };
    node.addEventListener("scroll", planla, { passive: true });
    return {
      update(yeni: { aktif: boolean }) {
        const degisti = !aktif && yeni.aktif;
        aktif = yeni.aktif;
        if (degisti) planla();
      },
      destroy() {
        clearTimeout(zamanlayici);
        node.removeEventListener("scroll", planla);
      },
    };
  }
  let cipDuzenle = $state(false);
  // What was opened over the list goes with it · Listenin üstünde açılmış olan da onunla gider
  $effect(() => {
    if (!bekliyor) return;
    menu = yeniSayfa = null;
    cipDuzenle = false;
  });
  const telefon = $derived(!gezinme.genis);

  /** The title row slides away while reading down; in landscape there is no such row · Aşağı okurken başlık satırı kayıp gider; yatayda öyle bir satır yok */
  const katGizli = $derived(telefon && !gezinme.yatay && kabuk.altGizli);

  // Skeleton only after 400 ms of waiting. · İskelet yalnızca 400 ms beklenince.
  let iskeletZamani = $state(false);
  onMount(() => {
    const z = setTimeout(() => (iskeletZamani = true), 400);
    return () => clearTimeout(z);
  });

  // ---- Folder tabs · Klasör sekmeleri ----
  const adlar: Record<SekmeId, TrAnahtar> = { tumu: "sohbetler.tumu", okunmamis: "sohbetler.okunmamis", kisiler: "sohbetler.kisiler", gruplar: "sohbetler.gruplar", davetler: "sohbetler.davetler", alanlar: "alanlar.baslik" };
  const sayiOf = (id: SekmeId) => (id === "okunmamis" ? odalar.okunmamisOda : id === "davetler" ? odalar.davetler.length : 0);

  let tepeYuk = $state(132);
  let ustYuk = $state(62);
  let secili = $state<string>("tumu");
  /** Fractional folder position while the finger swipes (drives the tab indicator) · Parmak kaydırırken kesirli klasör konumu (sekme göstergesini sürer) */
  let ilerleme = $state(0);
  /** True while the finger drags between folders: the tab strip then follows the finger 1:1 · Parmak klasörler arasında sürüklerken true: sekme şeridi o sırada parmağı birebir izler */
  let klasorKaydiriliyor = $state(false);

  // Spaces are tabs only on phones: the rail already reaches "Alanlar" on wide screens (no repeated destinations).
  // Alanlar yalnızca telefonda sekmedir: geniş ekranda ray "Alanlar"a zaten ulaştırır (hedefler tekrarlanmaz).
  const sekmeler = $derived.by<Sekme[]>(() => {
    const sonuc: Sekme[] = [];
    for (const id of sohbetChipleri.gorunur) {
      if (id === "davetler" && odalar.davetler.length === 0 && secili !== "davetler") continue;
      // "Alanlar" itself is a dock / rail destination; only the joined spaces become folders. · "Alanlar" zaten dock / ray hedefi; yalnızca katılınan alanlar klasör olur.
      if (id !== "alanlar") sonuc.push({ id, ad: t(adlar[id]), sayi: sayiOf(id) });
      if (id === "alanlar" && telefon && sohbetChipleri.alanSekmeleri) {
        for (const a of alanlar.ust) sonuc.push({ id: `alan:${a.id}`, ad: a.ad, acilir: true });
      }
    }
    return sonuc;
  });
  // A tab that disappeared (hidden, space left) falls back to "Tümü". · Kaybolan sekme "Tümü"ne düşer.
  $effect(() => {
    if (!sekmeler.some((s) => s.id === secili)) secili = "tumu";
  });
  // Filter tabs drive the room list filter. · Süzgeç sekmeleri oda listesi süzgecini sürer.
  $effect(() => {
    if (secili !== "alanlar" && !secili.startsWith("alan:")) odalar.suzgec = secili as Suzgec;
  });
  // Keep the top-level space list fresh (debounced). · Üst düzey alan listesini taze tut (bekletmeli).
  $effect(() => {
    const l = odalar.liste;
    const z = setTimeout(() => alanlar.listeDegisti(l), 250);
    return () => clearTimeout(z);
  });

  function sekmeSec(id: string) {
    secili = id;
    kabuk.altGizli = false;
  }

  // ---- Search in the list (wide shapes) · Listede arama (geniş şekiller) ----
  let araniyor = $state(false);
  let ara = $state("");
  /** Highlighted row: the chats first, then the two rows under them · Vurgulu satır: önce sohbetler, sonra altlarındaki iki satır */
  let araSira = $state(0);
  let araKatman = 0;
  let kok: HTMLDivElement | undefined = $state();
  let kolonYuk = $state(800);
  const araS = $derived(araniyor ? katla(ara.trim()) : "");
  const araSatir = $derived(araS ? eslesen(odalar.suz(secili as Suzgec), araS) : []);
  const araAdet = $derived(araS ? araSatir.length + 2 : 0);
  $effect(() => {
    void araS;
    void secili;
    araSira = 0;
    if (untrack(() => araniyor)) for (const l of kok?.querySelectorAll(".liste") ?? []) l.scrollTop = 0;
  });

  /** The strip leaves its place at the top, or returns: the rows glide to where they now belong instead of jumping · Şerit yukarıdaki yerini bırakır ya da döner: satırlar yeni yerine sıçramaz, kayar */
  function araDegis(yeni: boolean) {
    const listeler = [...(kok?.querySelectorAll<HTMLElement>(".liste") ?? [])].filter((l) => l.scrollTop < 1);
    flushSync(() => (araniyor = yeni));
    const fark = (tepeYuk - ustYuk) * (yeni ? 1 : -1);
    const sure = sureMs("--sure-yavas");
    if (sure > 0) for (const l of listeler) waapiOynat(l, [{ transform: `translate3d(0, ${fark}px, 0)` }, { transform: "none" }], { duration: sure, easing: "cubic-bezier(.2, 0, 0, 1)" }, "transform");
  }
  function araAc() {
    if (araniyor) return;
    kabuk.altGizli = false;
    araDegis(true);
    araKatman = gezinme.katmanAc(() => {
      araKatman = 0;
      ara = "";
      araDegis(false);
      kok?.querySelector<HTMLElement>(".arama-hapi input")?.blur();
    });
  }
  function araKapat() {
    if (araKatman) gezinme.katmanKapat(araKatman);
  }
  onDestroy(() => {
    if (araKatman) gezinme.katmanBirak(araKatman);
  });
  /** An empty search ends when the focus goes elsewhere; one with text waits · Boş arama, odak başka yere gidince biter; yazılı olan bekler */
  function araBirak(kesin: boolean) {
    if (!araniyor) return;
    if (kesin) return araKapat();
    setTimeout(() => {
      // A sheet opened from the tray or a row takes the focus only for a while: closing the search under it sent the tray up first (user, 2026-12-31)
      // Tepsiden ya da bir satırdan açılan sayfa odağı yalnızca bir süreliğine alır: aramayı altında kapatmak önce tepsiyi yukarı gönderiyordu (kullanıcı, 2026-12-31)
      if (ustteAcik) return;
      if (!ara.trim() && document.hasFocus() && !document.activeElement?.closest(".tepsi, .alt-cubuk")) araKapat();
    }, 0);
  }
  /** Something of this list's own lies over it · Bu listenin kendi açtığı bir şey üstünde duruyor */
  const ustteAcik = $derived(cipDuzenle || !!yeniSayfa || !!menu);
  // Back from it, the search goes on where it was · Ondan dönünce arama kaldığı yerden sürer
  let ustteydi = false;
  $effect(() => {
    const acik = ustteAcik;
    if (ustteydi && !acik && untrack(() => araniyor)) kok?.querySelector<HTMLElement>(".arama-hapi input")?.focus({ preventScroll: true });
    ustteydi = acik;
  });
  // The launcher takes over with the same text; two searches never stay open. The text is laid ready beforehand, as the launcher may
  // read it before anything here runs; once it is open, closing this search must not wipe it.
  // Launcher aynı metinle devralır; iki arama birden açık kalmaz. Metin önceden hazır durur, çünkü launcher onu buradaki hiçbir şey
  // çalışmadan okuyabilir; açıldıktan sonra bu aramanın kapanması onu silmemeli.
  $effect(() => {
    const s = araniyor ? ara.trim() : "";
    if (!untrack(() => klavye.palet)) klavye.paletSorgu = s;
  });
  $effect(() => {
    if (klavye.palet) untrack(araKapat);
  });
  $effect(() => {
    if (bekliyor || telefon) untrack(araKapat);
  });

  function araOdaAc(odaId: string) {
    araKapat();
    odaSec(odaId);
    void tick().then(() => setTimeout(() => document.querySelector<HTMLElement>(".yazma textarea")?.focus(), 50));
  }
  function kisiBul() {
    yeniKisi = ara.trim();
    araKapat();
    yeniSayfa = "kisi";
  }
  function araTus(e: KeyboardEvent) {
    const k = e.key.toLowerCase();
    const yon = k === "arrowdown" || (e.ctrlKey && (k === "j" || k === "n")) ? 1 : k === "arrowup" || (e.ctrlKey && (k === "k" || k === "p")) ? -1 : 0;
    if (e.key === "Escape") {
      if (ara) ara = "";
      else araKapat();
    } else if (yon && araAdet) {
      araSira = (araSira + yon + araAdet) % araAdet;
      void tick().then(() => {
        const satir = kok?.querySelector<HTMLElement>(".liste .secili");
        const kutu = satir?.closest<HTMLElement>(".liste");
        if (satir && kutu) kaydirarakGoster(kutu, satir);
      });
    } else if (e.key === "Enter" && !e.isComposing && araAdet) {
      if (araSira < araSatir.length) araOdaAc(araSatir[araSira].id);
      else if (araSira === araSatir.length) kisiBul();
      else klavye.palet = true;
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
  // On phones a space opened from here is shown by the Alanlar page: go there (only when it opens, so swiping back stays possible).
  // Telefonda buradan açılan alanı Alanlar sayfası gösterir: oraya git (yalnızca açılırken; geri kaydırmak mümkün kalsın).
  let oncekiAlan: string | null = null;
  $effect(() => {
    const id = alanlar.gecerli?.id ?? null;
    if (telefon && id && !oncekiAlan) gezinme.sekmeSec("alanlar");
    oncekiAlan = id;
  });

  const hata = $derived(odalar.esitleme.durum === "hata" && !odalar.ilkListeGeldi);
  const cevrimdisiBos = $derived(odalar.esitleme.durum === "cevrimdisi" && !odalar.ilkListeGeldi);

  // Sort options shared across all folders (shown at the top of the folder editor). · Tüm klasörler için ortak sıralama seçenekleri (klasör düzenleyicisinin üstünde gösterilir).
  const siralamalar = $derived<{ id: Siralama; ad: string }[]>([
    { id: "son", ad: t("liste.siraSon") },
    { id: "ad", ad: t("liste.siraAd") },
    { id: "okunmamis", ad: t("liste.siraOkunmamis") },
  ]);
  const siralamaAciklama = $derived(
    odalar.siralama === "ad"
      ? t("liste.siraAdAlt")
      : odalar.siralama === "okunmamis"
        ? t("liste.siraOkunmamisAlt")
        : t("liste.siraSonAlt"),
  );
</script>

<div class="sohbetler" class:telefonda={telefon} class:araniyor style:--tepsi-yuk="{tepeYuk - ustYuk}px" bind:this={kok} bind:clientHeight={kolonYuk}>
  <!-- The phone's home page is this list: they drift behind the rows, and stop under an open chat · Telefonun ana sayfası bu listedir: satırların arkasından süzülür, açık sohbetin altında dururlar -->
  {#if !gezinme.genis && !gezinme.acikOdaId && gezinme.sekme === "sohbetler"}<Parcaciklar p={ayarDosyasi.tema?.parcacik} oran={0.5} arkada soluk />{/if}
  <!-- Two storeys: the title row slides away while reading down (with the dock), the folder tray stays. Lists scroll under both. -->
  <!-- İki kat: başlık satırı aşağı okurken (dock ile birlikte) kayıp gider, klasör tepsisi kalır. Listeler ikisinin altına kayar. -->
  <!-- Landscape phone: one storey. The folders and the bell share a row, the big title goes (the dock says where you are). -->
  <!-- Yatay telefon: tek kat. Klasörler ile zil aynı satırdadır, büyük başlık kalkar (nerede olduğunu dock söyler). -->
  <div class="tepe" class:yuzen={telefon} class:tek-kat={gezinme.yatay} class:kompakt={katGizli} class:inik={araniyor} style:--ust-kay="{ustYuk}px" style:--inis="{kolonYuk - tepeYuk}px" bind:clientHeight={tepeYuk}>
    <div class="ust-sar" bind:clientHeight={ustYuk}>
      <header class="ust" inert={katGizli}>
        <span class="basliklar">
          <h1>{t("sohbetler.baslik")}</h1>
          {#if odalar.ilkListeGeldi}<span class="ozet">{#if odalar.okunmamisOda > 0}<b>{t("sohbetler.ozetYeni", { n: odalar.okunmamisOda })}</b>{" · "}{/if}{t("sohbetler.ozet", { n: odalar.suz("tumu").length })}</span>{/if}
        </span>
        <span class="ust-eylemler">
          <!-- Bell stays here only on phones; wide layouts keep it in the rail/strip. · Zil burada yalnızca telefonda durur; geniş düzenlerde rayda/şerittedir. -->
          {#if telefon}<Zil />{/if}
        </span>
      </header>
    </div>
    <div class="klasor-bolgesi">
      <!-- While searching, a press on the strip must not take the focus from the field. · Arama sürerken şeride basmak odağı alandan almamalı. -->
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="tepsi" onmousedown={(e) => { if (araniyor) e.preventDefault(); }}>
        <!-- Editing the folders lives at the end of the folder strip itself (it used to be a sliders icon in the title row, far from
             what it edits). Holding a tab opens the same editor.
             Klasörleri düzenlemek klasör şeridinin kendi sonunda (eskiden başlık satırında, düzenlediği şeyden uzakta bir ayar simgesiydi).
             Bir sekmeyi basılı tutmak da aynı düzenleyiciyi açar. -->
        <div class="tepsi-satir">
          <KlasorSekmeleri {sekmeler} {secili} {ilerleme} kayiyor={klasorKaydiriliyor} sec={sekmeSec} duzenle={() => (cipDuzenle = true)} />
          <button class="klasor-duzenle" aria-label={t("sohbetler.cipEkle")} title={t("sohbetler.cipEkle")} onclick={() => (cipDuzenle = true)}><Ikon ad="kalem" boyut={18} /></button>
        </div>
      </div>
    </div>
    {#if telefon}<div class="esitleme-sar"><EsitlemeSeridi /></div>{/if}
  </div>

  <!-- Folders. On phones a swipe over the list changes folders by default (main pages use the dock); toggling the setting off restores main-page swiping. -->
  <!-- Klasörler. Telefonda liste üstünde kaydırma varsayılan olarak klasör değiştirir (ana sayfalar dock'tan); ayar kapatılırsa ana sayfa kaydırması geri gelir. -->
  <Sayfalayici
    sayfalar={sekmeler.map((s) => s.id)}
    {secili}
    sec={sekmeSec}
    ilerle={(f) => (ilerleme = f)}
    kaydirmaDegis={(aktif) => (klasorKaydiriliyor = aktif)}
    kilitli={telefon && !sohbetChipleri.klasorKaydir}
    sinirli={telefon && sohbetChipleri.klasorKaydir}
  >
    {#snippet sayfa(id)}
      {@const alan = id.startsWith("alan:") ? alanlar.ust.find((a) => `alan:${a.id}` === id) : undefined}
      {@const satirlar = odalar.suz(id as Suzgec)}
        {@const aranan = !!araS && id === secili}
      <div class="sayfa" class:alan={!!alan} style="--tepe-yer:{telefon ? tepeYuk : 0}px;--ust-yer:{telefon ? ustYuk : 0}px">
        {#if alan}
          <AlanGorunumu adim={{ id: alan.id, ad: alan.ad }} gomulu />
        {:else}
          <div class="liste" class:araniyor use:altKaydirma use:gorunenIzle={{ aktif: id === secili }}>
            {#if izinKarti && !aranan}
              <div class="izin-karti">
                <span class="izin-simge"><Ikon ad="zil" boyut={20} /></span>
                <span class="izin-metin"><b>{t("bildirim.izinBaslik")}</b><small>{t("bildirim.izinAciklama")}</small></span>
                <button class="izin-ac" onclick={izinIste}>{t("bildirim.izinAc")}</button>
              </div>
            {/if}
            {#if odalar.davetler.length > 0 && id === "tumu" && !aranan}
              <button class="istek-karti" data-dalga onclick={() => istekler.ac()}>
                <span class="yuzler">{#each odalar.davetler.slice(0, 3) as d (d.id)}<Avatar harf={d.avatarHarf} mxc={d.avatarMxc} boyut={32} anahtar={sohbetRenk(d)} />{/each}</span>
                <span class="izin-metin"><b>{t("istek.baslik")}</b><small>{odalar.davetler.length === 1 ? t("istek.kartTek", { ad: odalar.davetler[0].ad }) : t("istek.kart", { n: odalar.davetler.length })}</small></span>
                <span class="rozet">{odalar.davetler.length}</span>
              </button>
            {/if}

            {#if hata}
              <BosDurum maskot="hata" baslik={t("sohbetler.yuklenemedi")} metin={t("sohbetler.yuklenemediAlt")} eylem={t("eylem.tekrarDene")} onEylem={() => void odalar.baslat()} />
            {:else if cevrimdisiBos}
              <BosDurum maskot="uyku" baslik={t("sohbetler.baglantiYok")} metin={t("sohbetler.baglantiYokAlt")} />
            {:else if !odalar.ilkListeGeldi}
              {#if iskeletZamani}
                <div class="iskelet-kap" aria-busy="true" aria-label={t("sohbetler.esitleniyor")}>
                  <div class="yukleniyor-maskot"><Maskot poz="yukleniyor" boyut={96} /><strong>{t("sohbetler.esitleniyorBaslik")}</strong><span>{t("sohbetler.esitleniyorAlt")}</span></div>
                  {#each [0, 1, 2, 3] as i (i)}
                    <div class="iskelet"><span class="i-avatar parilti"></span><span class="i-cizgiler"><span class="parilti" style:width="{58 + ((i * 17) % 30)}%"></span><span class="parilti" style:width="{74 - ((i * 13) % 30)}%"></span></span></div>
                  {/each}
                </div>
              {/if}
            {:else if satirlar.length === 0 && !aranan}
              <!-- An invite is not a chat yet: a newcomer who only has one is still welcomed. · Davet henüz sohbet değildir: yalnızca daveti olan yeni gelen de karşılanır. -->
              {#if odalar.liste.length === odalar.davetler.length}
                <BosDurum maskot="selam" baslik={t("sohbetler.bos")} metin={t("sohbetler.bosAlt")} eylem={t("sohbetler.yeniSohbet")} onEylem={() => (yeniSayfa = "kisi")} />
              {:else}
                <BosDurum maskot="arama" boyut={96} baslik={t("sohbetler.sonucYok")} />
              {/if}
            {:else}
              <!-- While searching the rows are only put out of sight: drawing them all again on closing the search was a hitch of 80 ms.
                   Aranırken satırlar yalnızca gözden kalkar: arama kapanınca hepsini baştan çizmek 80 ms'lik bir takılmaydı. -->
              <div class="satirlar" class:yok={aranan}><SohbetListesi {satirlar} seciliId={telefon ? null : gezinme.acikOdaId} sec={odaSec} uzun={odaMenusu} /></div>
            {/if}
            {#if aranan}
              {#if araSatir.length}
                <SohbetListesi satirlar={araSatir} seciliId={araSatir[araSira]?.id ?? null} sec={araOdaAc} uzun={odaMenusu} />
              {:else}
                <p class="ara-yok">{t("sohbetler.araYok", { ara: ara.trim() })}</p>
              {/if}
              <!-- What this search does not do itself is one step away, with the text already there. · Bu aramanın kendisinin yapmadığı bir adım ötede; metin hazır gider. -->
              <div class="ara-devam">
                <button type="button" class="ara-satir" class:secili={araSira === araSatir.length} data-dalga onmousedown={(e) => e.preventDefault()} onclick={kisiBul}>
                  <Ikon ad="kisiEkle" boyut={20} /><span>{t("sohbetler.araKisiBul", { ara: ara.trim() })}</span>
                </button>
                <button type="button" class="ara-satir" class:secili={araSira === araSatir.length + 1} data-dalga onmousedown={(e) => e.preventDefault()} onclick={() => (klavye.palet = true)}>
                  <Ikon ad="ara" boyut={20} /><span>{t("sohbetler.araHerYerde")}</span><kbd>Ctrl Space</kbd>
                </button>
              </div>
            {/if}
            <!-- Room for the bottom bar (dock on phones, search pill + "+" on wide desktop) · Alt çubuk için yer (telefonda dock, geniş masaüstünde arama hapı + "+") -->
            <div class="alt-bosluk" class:inik={araniyor}></div>
          </div>
        {/if}
      </div>
    {/snippet}
  </Sayfalayici>

  {#if !telefon}
    <SohbetAramasi tek={duzen.kompakt} bind:ham={ara} {araniyor} onara={araAc} onbirak={araBirak} ontus={araTus} onsec={(s) => (yeniSayfa = s)} />
  {/if}
</div>

{#if menu}<BaglamMenusu x={menu.x} y={menu.y} eylemler={menu.eylemler} onkapat={() => (menu = null)} />{/if}
<YeniSayfalar sayfa={yeniSayfa} kisi={yeniKisi} onkapat={() => { yeniSayfa = null; yeniKisi = ""; }} />

{#if cipDuzenle}
  <AltSayfa baslik={t("sohbetler.cipBaslik")} onkapat={() => (cipDuzenle = false)}>
    <section class="siralama-bolum" aria-labelledby="siralama-baslik">
      <h3 id="siralama-baslik" class="cip-baslik">{t("liste.siralama")}</h3>
      <Secici secenekler={siralamalar} deger={odalar.siralama} sec={(v) => odalar.siralamaYaz(v)} etiket={t("liste.siralama")} />
      <p class="cip-alt">{siralamaAciklama}</p>
    </section>
    <div class="cip-ayirici" aria-hidden="true"></div>
    <section class="klasor-duzen-bolum" aria-labelledby="klasorler-baslik">
      <h3 id="klasorler-baslik" class="cip-baslik">{t("liste.klasorler")}</h3>
      <p class="cip-alt">{t("sohbetler.cipAlt")}</p>
      <div class="cip-liste">
        {#each sohbetChipleri.sira as id, i (id)}
          <div class="cip-satir">
            <span class="cip-ad">{t(adlar[id])}</span>
            <button class="simge-dugme" aria-label={t("sohbetler.yukari")} disabled={i < 2} onclick={() => sohbetChipleri.tasi(id, -1)}><Ikon ad="yukari" boyut={20} /></button>
            <button class="simge-dugme" aria-label={t("sohbetler.asagi")} disabled={i === 0 || i === sohbetChipleri.sira.length - 1} onclick={() => sohbetChipleri.tasi(id, 1)}><Ikon ad="asagi" boyut={20} /></button>
            <Anahtar acik={!sohbetChipleri.gizli.includes(id)} degis={(v) => sohbetChipleri.goster(id, v)} etiket={t(adlar[id])} kilitli={id === "tumu"} />
          </div>
        {/each}
        <div class="cip-satir">
          <span class="cip-ad cip-metinli"><strong>{t("sohbetler.alanSekmeleri")}</strong><small>{t("sohbetler.alanSekmeleriAlt")}</small></span>
          <Anahtar acik={sohbetChipleri.alanSekmeleri} degis={(v) => sohbetChipleri.alanSekmeleriYaz(v)} etiket={t("sohbetler.alanSekmeleri")} />
        </div>
        {#if telefon}
          <div class="cip-satir">
            <span class="cip-ad cip-metinli"><strong>{t("sohbetler.klasorKaydir")}</strong><small>{t("gezinti.klasorKaydirAlt")}</small></span>
            <Anahtar acik={sohbetChipleri.klasorKaydir} degis={(v) => sohbetChipleri.klasorKaydirYaz(v)} etiket={t("sohbetler.klasorKaydir")} />
          </div>
        {/if}
      </div>
    </section>
  </AltSayfa>
{/if}

<style>
  .sohbetler { position: relative; isolation: isolate; flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .tepe { position: absolute; z-index: 3; top: 0; left: 0; right: 0; padding-top: env(safe-area-inset-top); transition: transform var(--sure-yavas) var(--egri-cikis); }
  .tepe.kompakt { transform: translate3d(0, -4rem, 0); }
  .kompakt .ust { opacity: 0; pointer-events: none; }
  /* Wide: the folder tray and the search field are cards of their own, with the launcher's edge and soft shadow; the rows slide a little way under them and
     are gone. They used to run on behind the title and the field, and neither card had an end to be seen (user, 2026-12-31).
     Geniş: klasör tepsisi ve arama alanı, launcher'ın kenarı ve yumuşak gölgesiyle kendi kartlarıdır; satırlar biraz altlarına kayıp biter. Eskiden başlığın
     ve alanın arkasında sürüyorlardı, iki kartın da nerede bittiği görünmüyordu (kullanıcı, 2026-12-31). */
  .sohbetler:not(.telefonda) { --alta: 14px; }
  /* Solid: a name shining through its edge is what blurred the end · Dolu: kenarından görünen ad, bitişi belirsizleştiren şeydi */
  .sohbetler:not(.telefonda) .tepsi { background: var(--yuzey-2); }
  .sohbetler:not(.telefonda) > .tepe { position: relative; flex: none; }
  .sohbetler:not(.telefonda) > :global(.sayfalayici) {
    margin-top: calc(-8px - var(--alta)); margin-bottom: calc(var(--alt-satir) + var(--alt-satir-pay) - var(--alta));
    -webkit-mask-image: linear-gradient(transparent 2px, #000 var(--alta), #000 calc(100% - var(--alta)), transparent calc(100% - 2px)); mask-image: linear-gradient(transparent 2px, #000 var(--alta), #000 calc(100% - var(--alta)), transparent calc(100% - 2px));
  }
  .sohbetler:not(.telefonda) :is(.liste, .sayfa.alan) { padding-top: calc(var(--alta) + 14px); scroll-padding-top: calc(var(--alta) + 14px); }
  .sohbetler:not(.telefonda) .alt-bosluk { height: calc(var(--alta) + .5rem); }
  /* Searching: the folder tray leaves its place and rests on the field, the rows take it · Aranırken: klasör tepsisi yerini bırakıp alanın üstünde durur, satırlar onun yerini alır */
  .sohbetler.araniyor:not(.telefonda) > .tepe { margin-bottom: calc(-1 * var(--tepsi-yuk)); }
  .sohbetler.araniyor:not(.telefonda) > :global(.sayfalayici) { margin-top: calc(-1 * var(--alta)); margin-bottom: calc(var(--alt-satir) + 2 * var(--alt-satir-pay) + var(--tepsi-yuk) - 8px - var(--alta)); }
  .ust { height: 4.25rem; display: flex; align-items: center; gap: 12px; padding: 0 .75rem 0 1rem; transition: opacity var(--sure-orta) var(--egri-cikis); }
  .basliklar { flex: 1; min-width: 0; display: grid; gap: 2px; }
  h1 { min-width: 0; font-family: var(--baslik-tipi); font-size: 1.625rem; line-height: 1.2; font-weight: 700; letter-spacing: -.01em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ozet { font-size: .8125rem; line-height: 1.35; color: var(--yazi-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Only what waits is in colour; the total stays quiet · Yalnızca bekleyen renkli; toplam sessiz kalır */
  .ozet b { color: var(--vurgu); font-weight: 600; }
  .tepsi-satir { display: flex; align-items: center; min-width: 0; }
  .tepsi-satir > :global(.sekme-kap) { flex: 1; min-width: 0; }
  /* A thin rule separates "edit" from the folders so it does not read as one more folder. · İnce bir çizgi "düzenle"yi klasörlerden ayırır; bir klasör daha gibi okunmasın. */
  .klasor-duzenle { position: relative; flex: none; width: 44px; height: 44px; margin: 4px 4px 4px 0; border-radius: var(--kose-2); display: inline-flex; align-items: center; justify-content: center; color: var(--yazi-2); }
  :global(:is([data-sekil="telefon"], [data-sekil="yatay"])) .klasor-duzenle { margin-block: 0; }
  .klasor-duzenle::before { content: ""; position: absolute; left: -2px; top: 12px; bottom: 12px; width: 1px; background: var(--kenar-ince); }
  .klasor-duzenle:active { background: var(--basili); }
  @media (hover: hover) { .klasor-duzenle:hover { color: var(--yazi); background: var(--uzerine); } }
  .ust-eylemler { flex: none; display: inline-flex; align-items: center; gap: 8px; }
  .klasor-bolgesi { position: relative; }
  .tepsi { margin: 0 12px 8px; overflow: hidden; border-radius: var(--kose-3); background: var(--panel-zemin); box-shadow: var(--golge-yuzen); transition: opacity var(--sure-orta) var(--egri-cikis), transform var(--sure-orta) var(--egri-ac); }
  /* Searching: the tray travels down and rests on the field · Aranırken: tepsi aşağı iner, arama alanının üstünde durur */
  .tepe:not(.yuzen) .tepsi { transition: transform var(--sure-yavas) var(--egri-ac); }
  .tepe.inik .tepsi { transform: translate3d(0, calc(var(--inis) - var(--alt-satir) - 2 * var(--alt-satir-pay) + 8px), 0); }
  .satirlar { display: contents; }
  .satirlar.yok { display: none; }
  .ara-yok { margin: 0; padding: 1.25rem 1rem .75rem; font-size: .875rem; color: var(--yazi-2); overflow-wrap: anywhere; }
  .ara-devam { margin: .25rem .75rem 0; padding-top: .25rem; border-top: 1px solid var(--kenar-ince); display: grid; }
  .ara-satir { min-height: 2.75rem; padding: .375rem .75rem; border-radius: var(--kose-2); display: flex; align-items: center; gap: .75rem; text-align: left; font-size: .875rem; color: var(--yazi-2); }
  .ara-satir > span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .ara-satir.secili { background: var(--ton); color: var(--ton-ustu); }
  @media (hover: hover) { .ara-satir:not(.secili):hover { background: var(--uzerine); color: var(--yazi); } }

  /* Phone floating translucent header + folder panels: detached from edges, one thin line, layered shadows, no blur. */
  /* Telefon yüzen yarı saydam başlık + klasör panelleri: kenarlardan ayrık, tek ince çizgi, katmanlı gölge, bulanıklık yok. */
  .tepe.yuzen {
    padding: calc(env(safe-area-inset-top) + 8px) 12px 6px;
    pointer-events: none;
  }
  .tepe.yuzen.kompakt { transform: translate3d(0, calc(-1 * var(--ust-kay, 3.875rem)), 0); }
  .tepe.yuzen .ust-sar { padding-bottom: 6px; }
  /* The title row is NOT a second card: two identical floating cards stacked on each other looked heavy and repetitive. It is a large
     title on the background, kept readable over scrolling rows by a fade (.tepe.yuzen::before); only the folder strip floats.
     Başlık satırı İKİNCİ bir kart DEĞİL: üst üste iki aynı yüzen kart ağır ve tekrarlı duruyordu. Zemin üstünde büyük bir başlık;
     altından kayan satırların üstünde bir geçişle (.tepe.yuzen::before) okunur kalır; yalnızca klasör şeridi yüzer. */
  .tepe.yuzen::before {
    content: "";
    position: absolute;
    z-index: -1;
    inset: 0 0 -10px;
    background: linear-gradient(var(--zemin) calc(env(safe-area-inset-top) + 3.75rem), color-mix(in srgb, var(--zemin) 82%, transparent) 78%, transparent);
    pointer-events: none;
    transition: opacity var(--sure-orta) var(--egri-cikis);
  }
  .tepe.yuzen.kompakt::before { opacity: 0; }
  .tepe.yuzen .ust {
    pointer-events: auto;
    height: auto;
    min-height: 3.5rem;
    padding: 0 0 0 .5rem;
  }
  .tepe.yuzen h1 { font-size: 1.75rem; }
  .tepe.yuzen .tepsi {
    pointer-events: auto;
    margin: 0;
    border-radius: var(--kose-3);
    background: var(--panel-zemin);
    /* One thin line; three stacked rims read as a thick grey frame · Tek ince çizgi; üst üste üç kenar kalın gri bir çerçeve gibi duruyordu */
    border: 1px solid var(--kenar-ince);
    box-shadow: var(--kat-1), var(--kat-2);
  }
  .esitleme-sar { pointer-events: auto; }

  /* Landscape phone: folders | bell on one row, and the sync strip under them. · Yatay telefon: klasörler | zil tek satırda, eşitleme şeridi altlarında. */
  .tepe.yuzen.tek-kat { display: flex; flex-wrap: wrap; align-items: center; padding: calc(env(safe-area-inset-top) + 6px) 12px 4px 0; column-gap: 4px; }
  .tepe.yuzen.tek-kat::before { background: linear-gradient(var(--zemin) 62%, color-mix(in srgb, var(--zemin) 82%, transparent) 80%, transparent); }
  .tek-kat .ust-sar { order: 1; flex: none; }
  .tepe.yuzen.tek-kat .ust-sar { padding-bottom: 0; }
  .tepe.yuzen.tek-kat .ust { min-height: 0; padding: 0; }
  .tek-kat .basliklar { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .tek-kat .klasor-bolgesi { flex: 1; min-width: 0; }
  .tek-kat .esitleme-sar { order: 2; flex: 0 0 100%; }

  .sayfa { flex: 1; min-height: 0; display: flex; flex-direction: column; container-type: inline-size; }
  .sayfa.alan { padding-top: var(--tepe-yer); }
  .izin-karti { margin: 0 .75rem .5rem; padding: .75rem .5rem .75rem 1rem; display: flex; align-items: center; gap: .75rem; background: var(--yuzey-2); border-radius: var(--kose-3); }
  .izin-simge { flex: none; width: 2.5rem; height: 2.5rem; border-radius: 50%; display: grid; place-items: center; background: var(--ton); color: var(--ton-ustu); }
  .izin-metin { flex: 1; min-width: 0; display: grid; gap: 2px; font-size: .875rem; }
  .izin-metin small { color: var(--yazi-2); font-size: .8125rem; }
  .izin-ac { flex: none; min-width: 3.5rem; min-height: 2.75rem; padding: 0 1rem; border-radius: var(--kose-2); background: var(--vurgu); color: var(--vurgu-ustu); --odak-renk: currentColor; --odak-ic: -4px; font-weight: 600; }
  .liste { contain: layout style; flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-top: var(--tepe-yer); scroll-padding: var(--tepe-yer) 0 var(--dock-yer, 96px); }
  /* The list's own class, not a new value for `--tepe-yer`: every row inherits that, and 128 of them were restyled at each opening (24 ms).
     `--tepe-yer`e yeni değer değil, listenin kendi sınıfı: o değer bütün satırlara geçer, her açılışta 128 satır yeniden stilleniyordu (24 ms). */
  .liste.araniyor { padding-top: var(--ust-yer); scroll-padding-top: var(--ust-yer); }
  /* Landscape phone: two columns, read like a page (newest top left, next to it the second). Cards and states span both. In rem, so
     that with large text one readable column stays one.
     Yatay telefon: iki sütun, sayfa gibi okunur (en yeni sol üstte, yanında ikinci). Kartlar ve durumlar ikisini de kaplar. rem ile;
     büyük yazıda okunur tek sütun tek kalsın. */
  @container (min-width: 32rem) {
    :global([data-sekil="yatay"]) .liste { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-content: start; column-gap: 4px; padding-right: 4px; }
    :global([data-sekil="yatay"]) .liste > :global(:not([data-oda-id])) { grid-column: 1 / -1; }
  }
  :global([data-yogunluk="kompakt"]) .ust { height: 3.75rem; padding: 0 .625rem 0 .75rem; }
  :global([data-yogunluk="kompakt"]) .tepe.yuzen .ust { height: auto; min-height: 3.25rem; padding: 0 0 0 .375rem; }
  :global([data-yogunluk="kompakt"]) .tepsi { margin: 0 10px 6px; }
  :global([data-yogunluk="kompakt"]) .tepe.yuzen .tepsi { margin: 0; }
  :global([data-yogunluk="kompakt"]) .iskelet { min-height: var(--liste-satir-boy); padding: 0 .75rem; }
  .alt-bosluk { flex: none; height: var(--dock-yer, calc(var(--alt-satir) + 2 * var(--alt-satir-pay) + .5rem)); }
  .alt-bosluk.inik { height: calc(var(--alt-satir) + 2 * var(--alt-satir-pay) + 5rem); }
  .istek-karti { width: calc(100% - 1.5rem); margin: 0 .75rem .5rem; min-height: 4rem; padding: .625rem 1rem; display: flex; align-items: center; gap: .75rem; text-align: left; background: var(--ton); color: var(--ton-ustu); border-radius: var(--kose-3); }
  .istek-karti small { color: inherit; opacity: .85; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .yuzler { display: flex; flex: none; }
  /* Each face keeps its own colour and its whole letter; a light ring tells it from its neighbour and from the card, whose tones are as dark. · Her yüz kendi rengini ve bütün harfini korur; açık bir halka onu komşusundan ve tonu kendisi kadar koyu olan karttan ayırır. */
  .yuzler > :global(*) { box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--ton-ustu) 32%, var(--ton)); }
  .yuzler > :global(* + *) { margin-left: -.375rem; }
  .yukleniyor-maskot { display: grid; justify-items: center; gap: 4px; padding: 1rem 1.5rem .5rem; text-align: center; font-size: .875rem; color: var(--yazi-2); }
  .yukleniyor-maskot strong { color: var(--yazi); font-size: 1rem; }
  .iskelet { min-height: 4.5rem; padding: 0 1rem; display: flex; align-items: center; gap: .75rem; }
  .i-avatar { width: 3rem; height: 3rem; border-radius: var(--kose-2); flex: none; }
  .i-cizgiler { flex: 1; display: grid; gap: .5rem; }
  .i-cizgiler span { height: .75rem; border-radius: var(--kose-0); }

  .siralama-bolum, .klasor-duzen-bolum { display: grid; gap: 8px; min-width: 0; }
  .cip-baslik { font-size: .8125rem; font-weight: 600; color: var(--yazi-2); letter-spacing: .01em; }
  .cip-ayirici { height: 1px; background: var(--kenar-ince); }
  .cip-alt { font-size: .875rem; color: var(--yazi-2); }
  .cip-liste { display: grid; }
  .cip-satir { display: flex; align-items: center; gap: 4px; min-height: 3.5rem; border-bottom: 1px solid var(--kenar-ince); }
  .cip-satir:last-child { border-bottom: 0; }
  .cip-ad { flex: 1; min-width: 0; font-size: .9375rem; font-weight: 500; }
  .cip-metinli { display: grid; padding: .5rem 0; }
  .cip-metinli strong { font-weight: 500; }
  .cip-metinli small { font-size: .8125rem; color: var(--yazi-2); font-weight: 400; }
</style>
