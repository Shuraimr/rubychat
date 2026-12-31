<!--
  One message bubble (design section 6): others on the left (surface-2), own on the right (tone). Same sender within 5 min = a group:
  corners that join a neighbour are 4px (Tek / İlk / Orta / Son). Time + a 14px status icon sit at the bottom right and share the last
  text line when it fits. The normal state is never worded (no "gönderildi · şifreli"): only an icon, or the red "Yeniden dene" on failure.
  Media kinds are drawn by <MedyaIcerik> (owned by the media work); unknown kinds fall back to a plain line. Long press / right click
  opens the context menu (handled by the parent).
  Tek mesaj balonu (tasarım bölüm 6): başkalarınınki solda (yuzey-2), kendininki sağda (ton). 5 dk içinde aynı gönderen = grup: komşuya
  bağlanan köşeler 4px (Tek / İlk / Orta / Son). Saat + 14px durum simgesi sağ altta durur, sığarsa son metin satırını paylaşır.
  Normal durum asla yazıyla söylenmez ("gönderildi · şifreli" yok): yalnızca simge ya da başarısızlıkta kırmızı "Yeniden dene".
  Medya türlerini <MedyaIcerik> çizer (medya işine ait); bilinmeyen türler düz satıra düşer. Uzun basma / sağ tık bağlam menüsünü açar (üst bileşen işler).
-->
<script lang="ts" module>
  /** Position in a sender group · Gönderen grubundaki konum */
  export type Konum = "tek" | "ilk" | "orta" | "son";
</script>

<script lang="ts">
  import type { ZamanOgesi } from "../api/tipler";
  import MedyaIcerik from "../medya/MedyaIcerik.svelte";
  import { baglantilar, parcala } from "../baglanti/bul";
  import { kartGoster } from "../baglanti/onizleme";
  import { klipyBaglantisi } from "../gif/klipy";
  import { ayarlar } from "../durum/ayarlar.svelte";
  import { tercihler } from "../durum/tercihler.svelte";
  import { baglantiAc, baglantiBas } from "../durum/baglantiOnay.svelte";
  import BaglantiKarti from "./BaglantiKarti.svelte";
  import { uzunBasma } from "../dokunma";
  import { ciftDokun } from "../ciftDokun";
  import { kaydirYanit } from "../kaydirYanit";
  import { mesajaGit } from "../arama-mesaj/atla";
  import { katlamaDeseni } from "../arama-mesaj/vurgula";
  import { tepkiVer } from "../mesaj/eylemler";
  import type { Tepki } from "../api/tipler";
  import { kullaniciKartiAc } from "../durum/kullaniciKarti.svelte";
  import { sifreleme } from "../durum/sifreleme.svelte";
  import { zaman } from "../durum/zaman.svelte";
  import { t } from "../i18n";
  import { kisiRenk } from "../kisiRenk";
  import { saatYaz } from "../zaman-bicim";
  import AnketKarti from "./AnketKarti.svelte";
  import Avatar from "./Avatar.svelte";
  import BicimliMetin from "./BicimliMetin.svelte";
  import CikartmaGorsel from "./CikartmaGorsel.svelte";
  import DurumIkonu from "./DurumIkonu.svelte";
  import OkuyanAvatarlar from "./OkuyanAvatarlar.svelte";
  import TepkiSatiri from "./TepkiSatiri.svelte";
  import YanitAlintisi from "./YanitAlintisi.svelte";
  import Maskot from "./Maskot.svelte";
  import Ikon from "./Ikon.svelte";

  let {
    oge,
    konum,
    gonderenGoster = false,
    yeni = false,
    vurgulu = false,
    secili = false,
    yenidenDene,
    vazgec,
    menuAc,
    eslesme = false,
    vurguSorgu = "",
    dm = false,
    okundu = false,
    yanitla,
    tepkiKimleri,
    okuyanlarAc,
  }: {
    oge: ZamanOgesi;
    konum: Konum;
    /** Far above the newest messages: painting may be skipped while off screen · En yeni mesajların epey üstünde: ekran dışındayken boyanmayabilir */
    /** Show the sender name above the first bubble of a group (group rooms) · Grubun ilk balonunun üstünde gönderen adını göster (grup odaları) */
    gonderenGoster?: boolean;
    /** Arrived after the room was opened: plays the rise animation once · Oda açıldıktan sonra geldi: yükselme animasyonu bir kez oynar */
    yeni?: boolean;
    /** Its context menu is open: it stays above the dimmed scrim · Bağlam menüsü açık: kararan perdenin üstünde kalır */
    vurgulu?: boolean;
    /** Selected by keyboard shortcuts (data-imlec) · Klavye kısayollarıyla seçili (data-imlec) */
    secili?: boolean;
    yenidenDene: (ogeId: string) => void;
    /** Drop a message that could not be sent · Gönderilemeyen mesajdan vazgeç */
    vazgec: (oge: ZamanOgesi) => void;
    menuAc: (x: number, y: number, oge: ZamanOgesi) => void;
    /** The current in-chat search match: outlined · Sohbet içi aramanın şu anki eşleşmesi: çerçeveli */
    eslesme?: boolean;
    /** In-chat search text: its words are highlighted in the message · Sohbet içi arama metni: kelimeleri mesajda vurgulanır */
    vurguSorgu?: string;
    /** 1:1 chat: my messages show a double tick once read; group rooms show read avatars instead · 1:1 sohbet: mesajlarım okununca çift tik gösterir; grup odalarında onun yerine okundu avatarları çıkar */
    dm?: boolean;
    /** (DM) the other person has read up to this message · (DM) karşı kişi bu mesaja kadar okudu */
    okundu?: boolean;
    /** Swipe-right-to-reply fired · Sağa kaydırarak yanıtla çalıştı */
    /** Missing where nothing can be written · Yazılamayan odada yok */
    yanitla?: (oge: ZamanOgesi) => void;
    /** Long press on a reaction chip: who reacted · Tepki çipine uzun basma: kimler tepki verdi */
    tepkiKimleri: (oge: ZamanOgesi, tepki: Tepki) => void;
    /** Tap on the read avatars · Okundu avatarlarına dokunma */
    okuyanlarAc: (oge: ZamanOgesi, capa?: DOMRect) => void;
  } = $props();

  // Flat rows (Görünüm › Mesaj biçimi): mine stand where everybody's do, with picture and name at the top of the group · Düz satırlar (Görünüm › Mesaj biçimi): benimkiler de herkesinkinin yerinde durur; resim ve ad grubun başında
  const duz = $derived(ayarlar.mesajBicimi === "duz");
  const benim = $derived(oge.kendi && !duz);
  const ilkMi = $derived(konum === "tek" || konum === "ilk");
  const sonMu = $derived(konum === "tek" || konum === "son");
  // Match sender-name ink to the sender's avatar gem colour · Gönderen adı rengini gönderenin avatar taş rengiyle eşle
  const gonderenRenk = $derived(oge.gonderen ? `var(--kisi-${kisiRenk(oge.gonderen)}-isim)` : undefined);

  // Kinds the media work draws. A string set on purpose: the media agent will add "video"/"dosya" to ZamanTuru later.
  // Medya işinin çizdiği türler. Bilerek string kümesi: medya işi ileride ZamanTuru'na "video"/"dosya" ekleyecek.
  const MEDYA = new Set<string>(["resim", "video", "dosya"]);
  const METIN = new Set<string>(["metin", "diger"]);
  const medya = $derived(MEDYA.has(oge.tur));
  const metin = $derived(oge.tur === "diger" ? (oge.metin ?? t("oda.desteklenmeyen")) : (oge.metin ?? ""));
  // Anything that is not text, media, call or undecryptable (a future kind) shows a plain line instead of an empty bubble. · Metin, medya, arama ya da çözülemeyen dışındaki (gelecekteki) türler boş balon yerine düz satır gösterir.
  const bilinmeyen = $derived(!medya && !METIN.has(oge.tur) && !["sifre_cozulemedi", "arama", "silindi", "cikartma", "anket"].includes(oge.tur));

  // "Sesli arama · 3 dk" / "Cevapsız arama" / "Arama reddedildi"
  const aramaMetni = $derived.by(() => {
    const a = oge.arama;
    if (!a) return t("arama.satir.bilinmiyor");
    if (a.sonuc === "yapildi") {
      if (a.sureSn === null) return t("arama.satir.yapildi");
      const sure = a.sureSn >= 60 ? t("arama.dk", { n: Math.round(a.sureSn / 60) }) : t("arama.sn", { n: a.sureSn });
      return t("arama.satir.yapildiSure", { sure });
    }
    return t(`arama.satir.${a.sonuc}`);
  });

  // Split the text into plain / highlighted parts for the search words. · Metni arama kelimelerine göre düz / vurgulu parçalara böl.
  const parcalar = $derived.by(() => {
    const m = metin;
    const kelimeler = vurguSorgu.trim().split(/\s+/).filter((k) => k.length > 1).map(katlamaDeseni);
    const re = kelimeler.length ? new RegExp(`(${kelimeler.join("|")})`, "gi") : null;
    const sonuc: { m: string; v: boolean; url: string | null }[] = [];
    for (const p of parcala(m)) {
      if (p.url || !re) sonuc.push({ m: p.m, v: false, url: p.url });
      else for (const [i, x] of p.m.split(re).entries()) if (x) sonuc.push({ m: x, v: i % 2 === 1, url: null });
    }
    return sonuc;
  });
  // Rich cards for the first two links of a text message (network parts are gated inside the card) · Metin mesajındaki ilk iki bağlantı için zengin kartlar (ağ kısımları kartın içinde sınırlanır)
  const kartlar = $derived(oge.tur === "metin" && kartGoster() ? baglantilar(oge.metin) : []);
  const odaId = $derived(zaman.bilgi?.id);
  // A bare KLIPY link is drawn as a muted, looping picture (respects the link-preview privacy settings: off = plain link; encrypted rooms need "önizle")
  // Yalın bir KLIPY bağlantısı sessiz, döngülü resim olarak çizilir (bağlantı önizleme gizlilik ayarlarına uyar: kapalı = düz bağlantı; şifreli odalar "önizle" ister)
  const gifUrl = $derived(oge.tur === "metin" && tercihler.d.baglantiOnizleme === "hepsi" && (!zaman.bilgi?.sifreli || tercihler.d.sifreliOnizle) ? klipyBaglantisi(oge.metin) : null);

  // A message can be replied to when it is a real, delivered event (not deleted / undecryptable / a system line). · Gerçek, ulaşmış bir olay yanıtlanabilir (silinmiş / çözülemeyen / sistem satırı değil).
  const yanitlanabilir = $derived(!!oge.olayId && oge.durum === "gonderildi" && !["silindi", "sifre_cozulemedi", "arama", "tarih_ayirici", "okunmamis_ayirici"].includes(oge.tur));
  const cikartma = $derived(oge.tur === "cikartma");
  const yanitAlintisiVar = $derived(!!oge.yanit && !["silindi", "sifre_cozulemedi"].includes(oge.tur));
  // Show read receipts in both group rooms and DMs; never list the message sender as a reader of their own message.
  // Hem grup odalarında hem kişisel sohbetlerde okuyanları göster; göndereni asla kendi mesajının okuyanında gösterme.
  const okuyanlar = $derived(
    oge.okuyanlar.some((k) => k.id === oge.gonderen)
      ? oge.okuyanlar.filter((k) => k.id !== oge.gonderen)
      : oge.okuyanlar,
  );

  // Double tap = ❤️ (adds only; taking it back is a tap on the reaction chip, so an accidental third tap removes nothing).
  // Çift dokunma = ❤️ (yalnızca ekler; geri almak tepki çipine dokunmaktır, yanlışlıkla üçüncü dokunuş bir şey silmez).
  let kalp = $state(0);
  function kalpBirak() {
    kalp++;
    if (!oge.tepkiler.some((r) => r.anahtar === "❤️" && r.benim)) void tepkiVer(oge, "❤️");
  }
</script>

<!-- The words of a message, also when they stand under a picture · Bir mesajın sözleri; bir resmin altında durduklarında da -->
{#snippet yazi()}
  <!-- In-chat search highlights work on the plain text, so a formatted message shows its HTML only while no search is active. · Sohbet içi arama vurgusu düz metinde çalışır; biçimli mesaj HTML'ini yalnızca arama etkin değilken gösterir. -->
  {#if oge.html && !vurguSorgu.trim()}<BicimliMetin html={oge.html} {odaId} />{:else}{#each parcalar as p, i (i)}{#if p.url}{@const adres = p.url}<button class="baglanti-metin" use:baglantiBas={adres} onclick={() => baglantiAc(adres)}>{p.m}</button>{:else if p.v}<mark>{p.m}</mark>{:else}{p.m}{/if}{/each}{/if}
{/snippet}
{#snippet saatSatiri(sinif: string)}
  <span class={sinif}>{#if oge.duzenlendi}<span class="duzenlendi">{t("mesaj.duzenlendi")}</span>{/if}<span class="an">{saatYaz(oge.zaman)}</span>{#if oge.kendi}<DurumIkonu durum={oge.durum} okundu={dm && okundu} />{/if}</span>
{/snippet}

{#snippet gonderenAd()}
  {#if ilkMi && (duz || (!oge.kendi && gonderenGoster))}<span class="gonderen-satir"><button class="gonderen" style:color={gonderenRenk} onclick={() => kullaniciKartiAc(oge.gonderen, odaId, oge.gonderenAd, oge.gonderenAvatarMxc)}>{oge.gonderenAd}</button>{#if duz}<span class="gonderen-saat">{saatYaz(oge.zaman)}</span>{/if}</span>{/if}
{/snippet}

{#if oge.tur === "arama"}
  <div class="sistem" class:cevapsiz={oge.arama?.sonuc === "cevapsiz"}>
    <Ikon ad="telefon" boyut={14} /><span>{aramaMetni}</span><span class="saat">{saatYaz(oge.zaman)}</span>
  </div>
{:else}
  <!-- data-olay-id: the jump logic (search result, reply quote, pinned bar) finds the row through it · data-olay-id: atlama mantığı (arama sonucu, yanıt alıntısı, sabit çubuğu) satırı bununla bulur -->
  <div
    class="satir {konum}"
    class:kendi={benim}
    class:duz
    class:yeni
    class:vurgulu
    data-olay-id={oge.olayId ?? undefined}
    data-imlec={secili || vurgulu ? "" : undefined}
    use:kaydirYanit={{ ac: () => yanitla?.(oge), etkin: yanitlanabilir && !!yanitla }}
    use:ciftDokun={{ ac: kalpBirak, etkin: yanitlanabilir }}
  >
    <span class="yanit-ipucu" aria-hidden="true"><Ikon ad="yanitla" boyut={20} /></span>
    {#if !benim}
      <span class="avatar-yer"></span>
    {/if}
    <div class="kolon">
      {#if kalp}{#key kalp}<span class="kalp" aria-hidden="true"><svg viewBox="0 0 24 24" width="56" height="56"><path fill="currentColor" d="M12 21s-8.5-5.2-8.5-11.4A4.9 4.9 0 0 1 12 6.6a4.9 4.9 0 0 1 8.5 3C20.500 15.800 12 21 12 21Z"/></svg></span>{/key}{/if}
      <!-- The bubble with what is fastened to its lower corners: the sender's picture on one side, the readers on the other. Neither takes a line
           of its own, so reactions under the bubble or somebody reading never move them or the chat. -->
      <!-- Balon ve alt köşelerine tutturulanlar: bir yanda gönderenin resmi, öbür yanda okuyanlar. İkisi de kendi satırını açmaz; balonun altındaki
           tepkiler ya da birinin okuması ne onları ne sohbeti oynatır. -->
      <div class="balon-yuva">
      {#if !benim && (duz ? ilkMi : sonMu)}<span class="avatar-yer asili"><button class="avatar-dugme kucuk-hedef" aria-label={oge.gonderenAd} onclick={() => kullaniciKartiAc(oge.gonderen, odaId, oge.gonderenAd, oge.gonderenAvatarMxc)}><Avatar harf={oge.gonderenAd.charAt(0).toUpperCase() || "#"} mxc={oge.gonderenAvatarMxc} boyut={32} anahtar={oge.gonderen} /></button></span>{/if}
      {#if cikartma}
        <!-- A sticker has no bubble: just the image with a small time chip -->
        <!-- Çıkartmanın balonu yok: yalnızca resim ve küçük bir saat çipi -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="cikartma-kap" use:uzunBasma={{ ac: (x, y) => menuAc(x, y, oge) }}>
          {@render gonderenAd()}
          {#if oge.yanit}<div class="cikartma-yanit"><YanitAlintisi yanit={oge.yanit} git={(id) => odaId && void mesajaGit(odaId, id)} /></div>{/if}
          <CikartmaGorsel {oge} />
          {@render saatSatiri("cikartma-saat")}
        </div>
      {:else}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class="balon {konum}"
          class:kendi={benim}
          class:sifre-yok={oge.tur === "sifre_cozulemedi"}
          class:medyali={medya}
          class:eslesme
          use:uzunBasma={{ ac: (x, y) => menuAc(x, y, oge) }}
        >
          {@render gonderenAd()}

          {#if yanitAlintisiVar && oge.yanit}<YanitAlintisi yanit={oge.yanit} git={(id) => odaId && void mesajaGit(odaId, id)} />{/if}

          {#if oge.tur === "sifre_cozulemedi"}
            <!-- Undecryptable (design: yellow card) · Çözülemiyor (tasarım: sarı kart) -->
            <div class="sifre-baslik"><Ikon ad="kilit" boyut={16} />{t("oda.sifreCozulemediBaslik")}</div>
            <div class="metin soluk">{t("oda.sifreCozulemedi")}</div>
            <!-- This device could unlock itself with the recovery key · Bu cihaz kurtarma anahtarıyla kendi kilidini açabilir -->
            {#if sifreleme.durum?.kurtarma === "eksik"}
              <button class="baglanti" onclick={() => sifreleme.ac("kurtarma-gir")}>{t("oda.anahtarGir")}</button>
            {/if}
          {:else if oge.tur === "silindi"}
            <!-- Deleted: the row stays so the conversation still makes sense -->
            <!-- Silinmiş: konuşma anlamlı kalsın diye satır durur -->
            <div class="metin soluk silindi"><Ikon ad="cop" boyut={14} />{t("mesaj.silindi")}{@render saatSatiri("meta")}</div>
          {:else if oge.tur === "anket"}
            <AnketKarti {oge} />
            {@render saatSatiri("meta alt-satir")}
          {:else if medya}
            <MedyaIcerik {oge} aciklama={yazi} />
            {@render saatSatiri("meta alt-satir")}
          {:else if gifUrl}
            <div class="gif-kart">
              {#if /\.(mp4|webm)$/i.test(gifUrl)}
                <!-- svelte-ignore a11y_media_has_caption -->
                <video src={gifUrl} autoplay muted loop playsinline preload="metadata"></video>
              {:else}
                <img src={gifUrl} alt="GIF" loading="lazy" draggable="false" />
              {/if}
              <span class="klipy">KLIPY</span>
            </div>
            {@render saatSatiri("meta alt-satir")}
          {:else if bilinmeyen}
            <div class="metin soluk">{t("oda.desteklenmeyen")}</div>
          {:else}
            <div class="metin" class:soluk={oge.tur === "diger"}>
              {@render yazi()}
              {@render saatSatiri("meta")}
            </div>
            {#each kartlar as k (k.url)}<BaglantiKarti b={k} sifreli={zaman.bilgi?.sifreli ?? false} />{/each}
          {/if}

          {#if oge.durum === "hata" && oge.kendi}
            <div class="basarisiz">
            <button class="tekrar" onclick={() => yenidenDene(oge.id)}><Maskot poz="hata" boyut={28} /><span class="kirmizi">{t("oda.gonderilemedi")}</span><span class="nokta-ayrac">·</span><span class="eylem">{t("eylem.yenidenDene")}</span></button>
            <button class="tekrar sil" onclick={() => vazgec(oge)}><Ikon ad="cop" boyut={16} />{t("sil.sil")}</button>
            </div>
          {/if}
        </div>
      {/if}
      {#if okuyanlar.length > 0}
        <OkuyanAvatarlar kisiler={okuyanlar} kendi={benim} ac={(capa) => okuyanlarAc(oge, capa)} />
      {/if}
      </div>

      {#if oge.tepkiler.length > 0}
        <TepkiSatiri tepkiler={oge.tepkiler} tikla={(k) => void tepkiVer(oge, k)} uzun={(r) => tepkiKimleri(oge, r)} />
      {/if}
    </div>
  </div>
{/if}

<style>
  .sistem {
    display: flex; align-items: center; justify-content: center; gap: .375em; margin: .625em 0 .125em;
    font-size: .75em; color: var(--yazi-2);
  }
  .sistem.cevapsiz { color: var(--hata); }
  .sistem .saat { opacity: .75; }

  .satir { contain: layout style; position: relative; display: flex; align-items: flex-end; gap: .5em; margin-top: var(--grup-aralik, .5em); }
  /* The column holds the bubble and what hangs under it (reactions). It also moves with the swipe-to-reply drag.
     Sütun balonu ve altında asılı olanları (tepkiler) taşır. Yanıt için kaydırma sürüklemesiyle de kayar. */
  .kolon { position: relative; display: flex; flex-direction: column; align-items: flex-start; min-width: 0; max-width: min(78%, 100% - var(--sohbet-avatar, 2em) - 3rem, 35em); transform: translate3d(var(--kay-x, 0px), 0, 0); transition: transform var(--sure-ekran) var(--egri-ac); }
  :global([data-yogunluk="kompakt"]) .kolon { max-width: min(84%, 100% - var(--sohbet-avatar, 2em) - 3rem, 40em); }
  .satir.kendi .kolon { align-items: flex-end; }
  .satir:global(.kayiyor) .kolon { transition: none; }
  .yanit-ipucu { position: absolute; right: 6px; top: 50%; margin-top: -12px; width: 24px; height: 24px; display: inline-flex; align-items: center; justify-content: center; border-radius: var(--kose-2); color: var(--vurgu); background: var(--yuzey-3); opacity: var(--kay-o, 0); pointer-events: none; }
  .satir.orta, .satir.son { margin-top: var(--balon-aralik, 2px); }
  .satir.kendi { justify-content: flex-end; }
  .avatar-yer { width: var(--sohbet-avatar, 2em); flex: none; }
  .balon-yuva { position: relative; max-width: 100%; min-width: 0; }
  .avatar-yer.asili { position: absolute; bottom: 0; right: calc(100% + .5em); }
  /* Sized from the slot (%), not in em: the avatar has its own smaller letter size, so em drew it at 84% of the design size. */
  /* Ölçü yuvadan (%) gelir, em'den değil: avatarın kendi harf boyu daha küçük olduğundan em onu tasarımın %84'ünde çiziyordu. */
  .avatar-yer :global(.avatar) {
    display: flex;
    width: 100% !important;
    height: auto !important;
    aspect-ratio: 1;
    /* The same curve as the bubble beside it: three quarters of its corner · Yanındaki balonla aynı kavis: onun köşesinin dörtte üçü */
    border-radius: var(--avatar-kose, calc(31.25% * var(--kose-oran))) !important;
    font-size: calc(var(--sohbet-avatar, 2em) * 0.42) !important;
  }
  .avatar-dugme { display: block; width: 100%; border-radius: calc(31.25% * var(--kose-oran)); }
  .satir.vurgulu { position: relative; z-index: 32; }

  /* Rise: only newly arriving messages animate; short, smooth transform + opacity. */
  /* Yükselme: yalnızca yeni gelen mesajlar canlanır; kısa ve akıcı transform + opacity. */
  .satir.yeni { animation: yuksel var(--sure-orta) var(--egri-ac); }
  .satir.yeni.kendi { animation-name: yuksel-kendi; animation-duration: var(--sure-ekran); animation-timing-function: var(--egri-ac); }
  @keyframes yuksel { from { transform: translate3d(0, 10px, 0) scale(.98); opacity: 0; } }
  @keyframes yuksel-kendi { from { transform: translate3d(0, 18px, 0) scale(.94); opacity: 0; transform-origin: 100% 100%; } }

  .balon {
    --balon-bg: var(--gelen-dolgu);
    position: relative; display: flow-root; max-width: 100%; min-width: 0; padding: var(--balon-dolgu, .5em .75em); border-radius: var(--balon-r, calc(1em * var(--kose-oran)));
    background: var(--balon-bg); color: var(--yazi);
  }
  /* No shadow: it stopped where the tail begins and drew a grey line around every message; the fill alone sets a bubble apart.
     Gölge yok: kuyruğun başladığı yerde kesiliyor ve her mesajın çevresine gri bir çizgi çekiyordu; balonu ayırmaya dolgusu yeter. */
  /* TAIL (Telegram style): the last bubble of a group (and a lone one) gets a small curved tail at its bottom outer corner. It is a
     masked square filled with the bubble colour, so it follows every theme, and lies over the bubble's round corner so they join.
     KUYRUK (Telegram tarzı): grubun son balonu (ve tek balon) alt dış köşesinde küçük kıvrımlı bir kuyruk alır. Balon rengiyle dolu maskeli
     bir karedir, her temayı izler ve balonun yuvarlak köşesinin üstüne oturur, böylece birleşirler. */
  .balon.tek:not(.medyali)::after, .balon.son:not(.medyali)::after {
    content: ""; position: absolute; bottom: 0; width: 1.25em; height: 1.25em; background: var(--balon-bg); pointer-events: none;
    left: -.375em; -webkit-mask: var(--kuyruk-sol) no-repeat center / 100% 100%; mask: var(--kuyruk-sol) no-repeat center / 100% 100%;
  }
  .balon.kendi.tek:not(.medyali)::after, .balon.kendi.son:not(.medyali)::after { left: auto; right: -.375em; -webkit-mask-image: var(--kuyruk-sag); mask-image: var(--kuyruk-sag); }
  /* The picture's corners run parallel to the bubble's, whatever its density or corner setting: the bubble's radius less the frame around it.
     Resmin köşeleri, yoğunluk ve köşe ayarı ne olursa olsun balonunkine paraleldir: balonun yarıçapından çevresindeki çerçeve kadar az. */
  .balon.medyali { padding: 4px; --medya-kose: calc(var(--balon-r, 1em * var(--kose-oran)) - 4px); --medya-bag: calc(.375em * var(--kose-oran) - 4px); }
  .balon.medyali:is(.orta, .son):not(.kendi) { --medya-sol: var(--medya-bag); }
  .balon.medyali.kendi:is(.orta, .son) { --medya-sag: var(--medya-bag); }
  /* The picture reaches the edge, words do not: they start where they start in a text bubble · Görsel kenara dek uzanır, yazı uzanmaz: metin balonundaki yerinden başlar */
  .balon.medyali > .gonderen-satir { margin-inline: .25em; }
  .balon.medyali :global(.aciklama) { padding-inline: .5em; }
  .gif-kart { position: relative; border-radius: calc(.75em * var(--kose-oran)); overflow: hidden; max-width: min(100%, 16em); }
  .gif-kart img, .gif-kart video { display: block; width: 100%; height: auto; }
  .klipy { position: absolute; left: .375rem; bottom: .375rem; padding: .0625rem .375rem; border-radius: var(--kose-0); font-size: .625rem; font-weight: 700; letter-spacing: .04em; background: rgb(0 0 0 / .55); color: #fff; }
  /* Corners that join a neighbouring bubble are .375em. Others: left side, own: right side. */
  /* Komşu balona bağlanan köşeler .375em. Başkalarınınki: sol taraf, kendininki: sağ taraf. */
  .balon.ilk { border-bottom-left-radius: calc(.375em * var(--kose-oran)); }
  .balon.orta { border-top-left-radius: calc(.375em * var(--kose-oran)); border-bottom-left-radius: calc(.375em * var(--kose-oran)); }
  .balon.son { border-top-left-radius: calc(.375em * var(--kose-oran)); }
  .balon.kendi { --balon-bg: var(--giden-bg, var(--giden-dolgu)); color: var(--giden-yazi, var(--yazi)); }
  .balon.kendi.ilk { border-bottom-left-radius: var(--balon-r, calc(1em * var(--kose-oran))); border-bottom-right-radius: calc(.375em * var(--kose-oran)); }
  .balon.kendi.orta { border-top-left-radius: var(--balon-r, calc(1em * var(--kose-oran))); border-bottom-left-radius: var(--balon-r, calc(1em * var(--kose-oran))); border-top-right-radius: calc(.375em * var(--kose-oran)); border-bottom-right-radius: calc(.375em * var(--kose-oran)); }
  .balon.kendi.son { border-top-left-radius: var(--balon-r, calc(1em * var(--kose-oran))); border-top-right-radius: calc(.375em * var(--kose-oran)); }
  /* Flat: no fill, no tail, the whole width; the fill comes back as the band of the selected row. The time stands beside the name; in the rows
     below it, it waits for the pointer so the words have a clean right edge.
     Düz: dolgu yok, kuyruk yok, bütün genişlik; dolgu, seçili satırın bandı olarak geri gelir. Saat adın yanındadır; altındaki satırlarda imleci
     bekler, sözlerin sağ kenarı temiz kalsın. */
  .satir.duz { align-items: flex-start; margin-top: calc(var(--grup-aralik, .5em) * 1.15); }
  .satir.duz:is(.orta, .son) { margin-top: 0; }
  .duz .kolon, :global([data-yogunluk="kompakt"]) .duz .kolon { flex: 1; max-width: min(100% - var(--sohbet-avatar, 2em) - 3rem, 56em); }
  .duz .balon-yuva { width: 100%; }
  .duz .avatar-yer.asili { top: .1875em; bottom: auto; right: 100%; }
  .duz .balon { --balon-bg: transparent; color: var(--yazi); width: 100%; padding: .125em .5em; border-radius: var(--kose-1); }
  .duz .balon.medyali { padding: .125em .5em; --medya-kose: calc(.625em * var(--kose-oran)); --medya-sol: var(--medya-kose); }
  .duz .balon.medyali > .gonderen-satir { margin-inline: 0; }
  .duz .balon.medyali :global(.aciklama) { padding-inline: 0; }
  .duz .balon:is(.tek, .son)::after { content: none; }
  .duz .cikartma-kap { padding-inline: .5em; }
  .duz :global(.tepkiler) { margin: .125em 0 .25em .5em; }
  .gonderen-saat { flex: none; font-size: .6875em; color: var(--yazi-2); font-variant-numeric: tabular-nums; }
  .duz:is(.tek, .ilk) .meta .an { display: none; }
  .duz .meta.alt-satir { justify-content: flex-start; margin-inline: 0; }
  @media (hover: hover) { .duz:is(.orta, .son):not(:hover, [data-imlec]) .meta .an { opacity: 0; } }
  /* No pointer to ask with: the time at the head of the group is enough · Soracak imleç yok: grubun başındaki saat yeter */
  @media (hover: none) { .duz:is(.orta, .son) .meta .an { display: none; } }
  .balon.sifre-yok { --balon-bg: color-mix(in srgb, var(--bekliyor) 14%, var(--yuzey-1)); border: 1px solid color-mix(in srgb, var(--bekliyor) 30%, transparent); }

  /* Who is speaking is read before what is said, so the name is as large as the words and heavier · Kimin konuştuğu ne dendiğinden önce okunur; ad yazı kadar büyük ve daha kalın */
  .gonderen-satir { display: flex; align-items: baseline; gap: .5em; min-width: 0; }
  .gonderen { display: block; width: fit-content; min-width: 0; max-width: 100%; min-height: 1.5em; margin: -.1em -.25em 0; padding: 0 .25em; border-radius: calc(.375em * var(--kose-oran)); font-size: .9375em; font-weight: 700; color: var(--vurgu); text-align: left; }
  /* In-chat search: the current match is outlined, search words highlighted · Sohbet içi arama: şu anki eşleşme çerçeveli, aranan kelimeler vurgulu */
  .balon.eslesme { outline: 2px solid var(--vurgu); outline-offset: 1px; }
  mark { background: var(--isaret); color: var(--isaret-ustu); border-radius: calc(.25em * var(--kose-oran)); padding: 1px 0; }
  /* Text: on phones it is NOT selectable (long press opens the menu); with a mouse it is. Long words/links wrap. */
  /* Metin: telefonda seçilemez (uzun basma menüyü açar); fare ile seçilebilir. Uzun kelime/bağlantılar satır kırar. */
  .metin { font-size: calc(.9375em * var(--sohbet-yazi, 1)); line-height: var(--sohbet-satir-yukseklik, 1.45); white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; }
  @media (hover: hover) and (pointer: fine) { .metin { -webkit-user-select: text; user-select: text; } }
  .metin.soluk { color: var(--yazi-2); font-style: italic; }
  .balon.kendi .metin.soluk { color: inherit; opacity: .8; }
  .sifre-baslik { display: flex; align-items: center; gap: 6px; font-size: .875em; font-weight: 600; color: var(--bekliyor); }
  .sifre-yok .metin { font-size: .8125em; font-style: normal; }

  /* Time + status: floats to the right so it shares the last text line when there is room, else drops below. */
  /* Saat + durum: sağa yüzer; yer varsa son metin satırını paylaşır, yoksa alta düşer. */
  .meta { float: right; display: inline-flex; align-items: center; gap: .3em; margin: .5em 0 -.15em .85em; font-size: .6875em; line-height: 1; color: inherit; opacity: .78; font-style: normal; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .meta.alt-satir { float: none; display: flex; justify-content: flex-end; margin: .35em .7em .4em; }
  .duzenlendi { font-style: italic; }
  .silindi { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .silindi .meta { margin-left: auto; }
  /* Sticker: no bubble; a small chip with the time sits over its corner · Çıkartma: balon yok; saat küçük bir çipte köşesinde durur */
  .cikartma-kap { position: relative; max-width: 100%; }
  .cikartma-yanit { max-width: 16em; margin-bottom: 4px; padding: .375em .5em; border-radius: calc(.75em * var(--kose-oran)); background: var(--yuzey-1); box-shadow: var(--kat-1); }
  .cikartma-kap .gonderen { margin: 0 -.25em 2px; }
  .cikartma-kap :global(.cikartma-saat) { position: absolute; right: 6px; bottom: 6px; display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px; border-radius: var(--kose-1); font-size: .6875em; line-height: 1.2; color: var(--yazi); background: color-mix(in srgb, var(--zemin) 72%, transparent); }

  .baglanti-metin { display: inline; padding: 0; text-align: left; color: inherit; text-decoration: underline; text-underline-offset: 2px; font: inherit; overflow-wrap: anywhere; -webkit-user-select: text; user-select: text; }
  .baglanti { display: block; min-height: 44px; margin-top: 4px; padding: 0; color: var(--vurgu); font-size: .8125em; font-weight: 600; text-align: left; }
  .tekrar {
    display: flex; align-items: center; gap: 6px; min-height: 44px; margin: 0 -6px -6px auto; padding: 0 8px; border-radius: var(--kose-2);
    font-size: .75em; font-weight: 600; clear: both;
  }
  .basarisiz { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0 12px; clear: both; }
  .tekrar.sil { margin-left: 0; color: var(--hata); }
  .tekrar:active { background: var(--basili); }
  .kirmizi { color: var(--hata); }
  .nokta-ayrac { opacity: .6; }
  .eylem { color: var(--vurgu); }
  /* Double-tap heart: pure transform + opacity (no filter drop-shadow); hidden in reduced motion. */
  /* Çift dokunma kalbi: yalnızca transform + opacity (filter drop-shadow yok); azaltılmış harekette gizli. */
  .kalp { position: absolute; z-index: 3; left: 50%; top: 50%; margin: -28px 0 0 -28px; color: var(--hata); pointer-events: none; opacity: 0; animation: kalp calc(720ms * var(--hareket)) var(--egri-cikis); }
  @media (prefers-reduced-motion: reduce) { .kalp { display: none; animation: none; } }
  :global([data-az-animasyon]) .kalp { display: none; animation: none; }
  @keyframes kalp {
    0% { opacity: 0; transform: scale(.25) rotate(-10deg); }
    20% { opacity: 1; transform: scale(1.2) rotate(-5deg); }
    36% { transform: scale(.96) rotate(-3deg); }
    50%, 72% { opacity: 1; transform: scale(1) rotate(-3deg); }
    100% { opacity: 0; transform: translate3d(0, -40px, 0) scale(.82); }
  }
</style>
