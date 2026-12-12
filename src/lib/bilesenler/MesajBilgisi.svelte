<!--
  Message info sheet / anchored card (opened from the message context menu's "Bilgi" action):
  sender (avatar, name, Matrix id), full sent timestamp, latest edit timestamp when edited,
  readers with read times, encryption & sender device verification state, message kind,
  media details (file name, size, dimensions, duration, MIME), replied-to message and copyable event id.
  Mesaj bilgisi sayfası / açılır kartı (mesaj bağlam menüsündeki "Bilgi" satırından açılır):
  gönderen (avatar, ad, Matrix kimliği), tam gönderim zamanı, düzenlendiyse son düzenleme zamanı,
  okuyanlar ve okuma zamanları, şifreleme ve gönderen cihaz doğrulama durumu, mesaj türü,
  medya ayrıntıları (dosya adı, boyut, en×boy, süre, tür), yanıtlanan mesaj ve kopyalanabilir olay kimliği.
-->
<script lang="ts">
  import { olayBilgisi } from "../api/komutlar";
  import type { CihazDogrulama, OkuyanKisi, OlayBilgisi, ZamanOgesi } from "../api/tipler";
  import { mesajaGit } from "../arama-mesaj/atla";
  import { bildirim } from "../durum/bildirim.svelte";
  import { kullaniciKartiAc } from "../durum/kullaniciKarti.svelte";
  import { olayBilgisiOnbellekOku, olayBilgisiOnbellekYaz } from "../durum/odaAyarOnbellek";
  import { tercihler } from "../durum/tercihler.svelte";
  import { artanSinir } from "../ertele.svelte";
  import { t, yerel, type Anahtar } from "../i18n";
  import { panoyaYaz } from "../pano";
  import { gunEtiketi, saatYaz, sureYaz } from "../zaman-bicim";
  import AltSayfa from "./AltSayfa.svelte";
  import Avatar from "./Avatar.svelte";
  import Ikon, { type IkonAdi } from "./Ikon.svelte";

  let {
    oge,
    sonrakiOkuyanlar = [],
    odaId,
    odaSifreli = false,
    capa = null,
    onkapat,
  }: {
    oge: ZamanOgesi;
    /** Readers whose receipt moved on to a later message (they read this one too) · Okundu bilgisi sonraki bir mesaja geçmiş okuyanlar (bunu da okudular) */
    sonrakiOkuyanlar?: ZamanOgesi["okuyanlar"];
    odaId: string;
    odaSifreli?: boolean;
    /** Anchor rect (context menu coordinates on desktop) · Çapa dikdörtgeni (masaüstünde menü konumu) */
    capa?: DOMRect | null;
    onkapat: () => void;
  } = $props();

  let detay = $state<OlayBilgisi | null>(null);
  let yukleniyor = $state(false);
  let iskeletGoster = $state(false);

  $effect(() => {
    const id = oge.olayId;
    const oda = odaId;
    const onbellek = id ? olayBilgisiOnbellekOku(oda, id) : null;
    detay = onbellek;
    iskeletGoster = false;
    if (!id) {
      yukleniyor = false;
      return;
    }
    let gecerli = true;
    yukleniyor = !onbellek;
    let iskeletTimer: ReturnType<typeof setTimeout> | undefined;
    if (!onbellek) {
      iskeletTimer = setTimeout(() => {
        if (gecerli && yukleniyor) iskeletGoster = true;
      }, 400);
    }
    void olayBilgisi(oda, id)
      .then((sonuc) => {
        olayBilgisiOnbellekYaz(oda, id, sonuc);
        if (gecerli) detay = sonuc;
      })
      .catch(() => {
        /* Keep rendering from the timeline item already in memory · Bellekteki çizelge öğesiyle göstermeyi sürdür */
      })
      .finally(() => {
        clearTimeout(iskeletTimer);
        if (gecerli) {
          yukleniyor = false;
          iskeletGoster = false;
        }
      });
    return () => {
      gecerli = false;
      clearTimeout(iskeletTimer);
    };
  });

  const gonderen = $derived(detay?.gonderen || oge.gonderen);
  const gonderenAd = $derived(detay?.gonderenAd || oge.gonderenAd || gonderen);
  const gonderenAvatar = $derived(detay?.gonderenAvatarMxc ?? oge.gonderenAvatarMxc);
  const zamanMs = $derived(detay?.zaman || oge.zaman);
  const duzenlendi = $derived(detay?.duzenlendi ?? oge.duzenlendi);
  const sonDuzenlemeMs = $derived(detay?.sonDuzenlemeZamani ?? null);
  const olayId = $derived(detay?.olayId ?? oge.olayId ?? "");
  const yanit = $derived(detay?.yanit ?? oge.yanit);

  const mesajTuru = $derived(detay?.mesajTuru ?? oge.tur);
  const turAnahtari = $derived.by<Anahtar>(() => {
    const bilinen = ["metin", "resim", "video", "ses", "dosya", "cikartma", "anket", "silindi", "sifre_cozulemedi", "arama", "diger"];
    return (bilinen.includes(mesajTuru) ? `mesajBilgi.tur.${mesajTuru}` : "mesajBilgi.tur.diger") as Anahtar;
  });

  const cihazDogrulama = $derived.by<CihazDogrulama>(() => {
    if (detay) return detay.cihazDogrulama;
    if (oge.tur === "sifre_cozulemedi" || odaSifreli) return "bilinmiyor";
    return "sifresiz";
  });

  const sifreDurumu = $derived.by<{ ikon: IkonAdi; etiket: string; ton: "cozum" | "bekliyor" | "soluk" }>(() => {
    switch (cihazDogrulama) {
      case "dogrulandi":
        return { ikon: "kalkanOnay", etiket: t("mesajBilgi.sifreDogrulandi"), ton: "cozum" };
      case "dogrulanmadi":
        return { ikon: "uyari", etiket: t("mesajBilgi.sifreDogrulanmadi"), ton: "bekliyor" };
      case "bilinmiyor":
        return { ikon: "kilit", etiket: t("mesajBilgi.sifreBilinmiyor"), ton: "bekliyor" };
      default:
        return { ikon: "bilgi", etiket: t("mesajBilgi.sifresiz"), ton: "soluk" };
    }
  });

  // Media attributes: prefer backend detail, fall back to timeline media info.
  // Medya ayrıntıları: arka uç detayını yeğle, yoksa çizelge medya bilgisine düş.
  const dosyaAdi = $derived(detay?.dosyaAdi ?? oge.medya?.dosyaAdi ?? null);
  const boyut = $derived(detay?.boyut ?? oge.medya?.boyut ?? null);
  const genislik = $derived(detay?.genislik ?? oge.medya?.genislik ?? null);
  const yukseklik = $derived(detay?.yukseklik ?? oge.medya?.yukseklik ?? null);
  const sureMs = $derived(detay?.sureMs ?? oge.medya?.sureMs ?? null);
  const mime = $derived(detay?.mime ?? oge.medya?.mime ?? null);
  const medyaVar = $derived(Boolean(dosyaAdi || boyut !== null || (genislik && yukseklik) || sureMs !== null || mime));

  const okuyanlar = $derived.by<OkuyanKisi[]>(() => {
    const harita = new Map<string, OkuyanKisi>();
    for (const k of [...sonrakiOkuyanlar, ...oge.okuyanlar]) {
      if (k.id === gonderen || harita.has(k.id)) continue;
      harita.set(k.id, { id: k.id, ad: k.ad, avatarMxc: k.avatarMxc, zaman: k.zaman ?? null });
    }
    if (detay) {
      for (const k of detay.okuyanlar) {
        if (k.id === gonderen) continue;
        const mevcut = harita.get(k.id);
        harita.set(k.id, {
          id: k.id,
          ad: k.ad || mevcut?.ad || k.id,
          avatarMxc: k.avatarMxc ?? mevcut?.avatarMxc ?? null,
          zaman: k.zaman ?? mevcut?.zaman ?? null,
        });
      }
    }
    return [...harita.values()].sort((a, b) => (b.zaman ?? -1) - (a.zaman ?? -1) || a.ad.localeCompare(b.ad, yerel));
  });
  const okuyanSinir = artanSinir({ toplam: () => okuyanlar.length, ilk: 16, adim: 40, sure: "--sure-sayfa" });
  const gorunenOkuyanlar = $derived(okuyanlar.slice(0, okuyanSinir.deger));

  function tamZaman(ms: number): string {
    return new Date(ms).toLocaleString(yerel, {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: !tercihler.d.saat24,
    });
  }

  function okumaZamani(ms: number | null): string {
    if (!ms) return "";
    const d = new Date(ms);
    if (d.toDateString() === new Date().toDateString()) return saatYaz(ms);
    return `${gunEtiketi(ms)} ${saatYaz(ms)}`;
  }

  function boyutYaz(bayt: number): string {
    if (bayt < 1024) return `${bayt} B`;
    const kb = bayt / 1024;
    if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
    const mb = kb / 1024;
    if (mb < 1024) return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
    return `${(mb / 1024).toFixed(2)} GB`;
  }

  async function kimlikKopyala() {
    if (!olayId) return;
    try {
      await panoyaYaz(olayId);
      bildirim.goster(t("bildirim.kopyalandi"), 2500, { tur: "tamam" });
    } catch {
      bildirim.goster(t("bildirim.kopyalanamadi"), 3500, { tur: "hata" });
    }
  }

  function yanitaAtla() {
    if (!yanit?.olayId) return;
    const hedef = yanit.olayId;
    onkapat();
    void mesajaGit(odaId, hedef);
  }
</script>

<AltSayfa baslik={t("mesajBilgi.baslik")} {capa} {onkapat}>
  <div class="bolumler">
    <!-- Sender · Gönderen -->
    <section class="bolum">
      <h3>{t("mesajBilgi.gonderen")}</h3>
      <button
        type="button"
        class="kart gonderen-satir"
        data-dalga
        onclick={() => gonderen && kullaniciKartiAc(gonderen, odaId, gonderenAd, gonderenAvatar)}
      >
        <Avatar harf={gonderenAd.charAt(0).toUpperCase() || "#"} mxc={gonderenAvatar} boyut={44} anahtar={gonderen} />
        <span class="gonderen-metin">
          <strong>{gonderenAd}</strong>
          <span class="mono alt">{gonderen}</span>
        </span>
      </button>
    </section>

    <!-- Timestamps & type · Zamanlar ve tür -->
    <section class="bolum">
      <div class="kart satirlar">
        <div class="satir">
          <span class="etiket">{t("mesajBilgi.zaman")}</span>
          <span class="deger sayisal">{tamZaman(zamanMs)}</span>
        </div>
        {#if duzenlendi}
          <div class="satir">
            <span class="etiket">{t("mesajBilgi.duzenlendi")}</span>
            <span class="deger sayisal">
              {#if sonDuzenlemeMs}
                {tamZaman(sonDuzenlemeMs)}
              {:else if yukleniyor}
                {t("mesajBilgi.yukleniyor")}
              {:else}
                {t("mesajBilgi.duzenlendiBilinmiyor")}
              {/if}
            </span>
          </div>
        {/if}
        <div class="satir">
          <span class="etiket">{t("mesajBilgi.tur")}</span>
          <span class="deger">
            {t(turAnahtari)}{#if detay?.matrixTuru}<span class="mono kucuk-ek"> · {detay.matrixTuru}</span>{/if}
          </span>
        </div>
      </div>
    </section>

    <!-- Encryption · Şifreleme -->
    <section class="bolum">
      <h3>{t("mesajBilgi.sifreleme")}</h3>
      <div class="kart satirlar">
        <div class="sifre-satir {sifreDurumu.ton}">
          <span class="sifre-simge" aria-hidden="true"><Ikon ad={sifreDurumu.ikon} boyut={18} /></span>
          <span class="sifre-metin">{sifreDurumu.etiket}</span>
        </div>
        {#if detay?.cihazId}
          <div class="satir">
            <span class="etiket">{t("mesajBilgi.cihaz")}</span>
            <span class="deger mono">{detay.cihazId}</span>
          </div>
        {/if}
        {#if detay?.algoritma}
          <div class="satir">
            <span class="etiket">{t("mesajBilgi.algoritma")}</span>
            <span class="deger mono">{detay.algoritma}</span>
          </div>
        {/if}
      </div>
    </section>

    <!-- Media metadata · Medya ayrıntıları -->
    {#if medyaVar}
      <section class="bolum">
        <h3>{t("mesajBilgi.medya")}</h3>
        <div class="kart satirlar">
          {#if dosyaAdi}
            <div class="satir">
              <span class="etiket">{t("mesajBilgi.dosyaAdi")}</span>
              <span class="deger kir">{dosyaAdi}</span>
            </div>
          {/if}
          {#if boyut !== null}
            <div class="satir">
              <span class="etiket">{t("mesajBilgi.boyut")}</span>
              <span class="deger sayisal">{boyutYaz(boyut)}</span>
            </div>
          {/if}
          {#if genislik && yukseklik}
            <div class="satir">
              <span class="etiket">{t("mesajBilgi.olcu")}</span>
              <span class="deger sayisal">{genislik} × {yukseklik}</span>
            </div>
          {/if}
          {#if sureMs !== null}
            <div class="satir">
              <span class="etiket">{t("mesajBilgi.sure")}</span>
              <span class="deger sayisal">{sureYaz(Math.round(sureMs / 1000))}</span>
            </div>
          {/if}
          {#if mime}
            <div class="satir">
              <span class="etiket">{t("mesajBilgi.mime")}</span>
              <span class="deger mono kir">{mime}</span>
            </div>
          {/if}
        </div>
      </section>
    {/if}

    <!-- Replied-to message · Yanıtlanan mesaj -->
    {#if yanit}
      <section class="bolum">
        <h3>{t("mesajBilgi.yanit")}</h3>
        <button type="button" class="kart yanit-kutu" data-dalga onclick={yanitaAtla}>
          <span class="yanit-cizgi" aria-hidden="true"></span>
          <span class="yanit-icerik">
            <strong>{yanit.gonderenAd || yanit.gonderen || t("yanit.mesaj")}</strong>
            <span class="yanit-ozet">{yanit.metin || (yanit.yukleniyor ? t("yanit.yukleniyor") : t("yanit.mesaj"))}</span>
          </span>
          <Ikon ad="sagOk" boyut={18} />
        </button>
      </section>
    {/if}

    <!-- Readers + read times · Okuyanlar + okuma zamanları -->
    <section class="bolum">
      <h3>
        {t("mesajBilgi.okuyanlar")}{#if okuyanlar.length > 0}<span class="sayac">{okuyanlar.length}</span>{/if}
      </h3>
      <div class="kart okuyan-liste">
        {#if okuyanlar.length === 0}
          {#if yukleniyor}
            {#if iskeletGoster}
              <div class="okuyan-iskelet" aria-busy="true" aria-label={t("mesajBilgi.yukleniyor")}>
                <span class="ok-isk-av parilti"></span>
                <span class="ok-isk-ad parilti"></span>
              </div>
            {:else}
              <div class="okuyan-yer" aria-busy="true"></div>
            {/if}
          {:else}
            <p class="bos">{t("mesajBilgi.okuyanYok")}</p>
          {/if}
        {:else}
          {#each gorunenOkuyanlar as k (k.id)}
            {@const okuma = okumaZamani(k.zaman)}
            <button
              type="button"
              class="okuyan-satir"
              data-dalga
              onclick={() => kullaniciKartiAc(k.id, odaId, k.ad, k.avatarMxc)}
            >
              <Avatar harf={k.ad.charAt(0).toUpperCase() || "#"} mxc={k.avatarMxc} boyut={36} anahtar={k.id} />
              <span class="okuyan-ad">{k.ad}</span>
              {#if okuma}<span class="okuyan-saat">{okuma}</span>{/if}
            </button>
          {/each}
        {/if}
      </div>
    </section>

    <!-- Copyable event id · Kopyalanabilir olay kimliği -->
    {#if olayId}
      <section class="bolum">
        <h3>{t("mesajBilgi.olayKimligi")}</h3>
        <div class="kart kimlik-satir">
          <code class="olay-id">{olayId}</code>
          <button type="button" class="simge-dugme" aria-label={t("mesajBilgi.olayKopyala")} onclick={kimlikKopyala}>
            <Ikon ad="kopya" boyut={20} />
          </button>
        </div>
      </section>
    {/if}
  </div>
</AltSayfa>

<style>
  .bolumler { display: grid; gap: 14px; min-width: 0; }
  .bolum { display: grid; gap: 6px; min-width: 0; }
  h3 {
    margin: 0;
    padding: 0 4px;
    display: flex;
    align-items: center;
    gap: 6px;
    font-family: var(--yazi-tipi);
    font-size: .75rem;
    font-weight: 600;
    letter-spacing: .03em;
    text-transform: uppercase;
    color: var(--yazi-2);
  }
  .sayac {
    font-variant-numeric: tabular-nums;
    color: var(--yazi);
    background: var(--yuzey-2);
    border-radius: 10px;
    padding: 1px 7px;
    font-size: .75rem;
  }
  .kart {
    background: var(--yuzey-2);
    border: 1px solid var(--kenar-ince);
    border-radius: 16px;
    min-width: 0;
    overflow: hidden;
  }
  .gonderen-satir {
    width: 100%;
    min-height: 60px;
    padding: 8px 12px;
    display: flex;
    align-items: center;
    gap: 12px;
    text-align: left;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .gonderen-satir:hover, .yanit-kutu:hover, .okuyan-satir:hover { background: var(--yuzey-3); }
  }
  .gonderen-satir:active, .yanit-kutu:active, .okuyan-satir:active { background: var(--yuzey-3); }
  .gonderen-metin { flex: 1; min-width: 0; display: grid; gap: 2px; }
  .gonderen-metin strong { font-size: .9375rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .gonderen-metin .alt { font-size: .75rem; color: var(--yazi-2); overflow-wrap: anywhere; }

  .satirlar { display: grid; }
  .satir {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 4px 12px;
    padding: 10px 14px;
    border-top: 1px solid var(--kenar-ince);
    min-width: 0;
  }
  .satir:first-child { border-top: 0; }
  .etiket { font-size: .8125rem; color: var(--yazi-2); flex: none; }
  .deger { font-size: .875rem; font-weight: 500; color: var(--yazi); text-align: right; min-width: 0; }
  .deger.kir { overflow-wrap: anywhere; }
  .sayisal { font-variant-numeric: tabular-nums; }
  .mono { font-family: var(--mono-tipi); }
  .kucuk-ek { font-size: .75rem; font-weight: 400; color: var(--yazi-2); }

  .sifre-satir {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    font-size: .875rem;
    font-weight: 500;
  }
  .sifre-satir.cozum { color: var(--cozum); }
  .sifre-satir.bekliyor { color: var(--bekliyor); }
  .sifre-satir.soluk { color: var(--yazi-2); }
  .sifre-simge { flex: none; display: inline-flex; }
  .sifre-metin { min-width: 0; overflow-wrap: anywhere; }

  .yanit-kutu {
    width: 100%;
    min-height: 52px;
    padding: 10px 12px;
    display: flex;
    align-items: center;
    gap: 10px;
    text-align: left;
    color: var(--yazi-2);
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  .yanit-cizgi { width: 3px; align-self: stretch; border-radius: 2px; background: var(--vurgu); flex: none; }
  .yanit-icerik { flex: 1; min-width: 0; display: grid; gap: 2px; }
  .yanit-icerik strong { font-size: .8125rem; font-weight: 600; color: var(--vurgu); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .yanit-ozet { font-size: .875rem; color: var(--yazi); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .okuyan-liste { display: grid; }
  .okuyan-satir {
    content-visibility: auto;
    contain-intrinsic-size: auto 48px;
    width: 100%;
    min-height: 48px;
    padding: 6px 12px;
    display: flex;
    align-items: center;
    gap: 10px;
    text-align: left;
    border-top: 1px solid var(--kenar-ince);
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  .okuyan-satir:first-child { border-top: 0; }
  .okuyan-ad { flex: 1; min-width: 0; font-size: .875rem; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .okuyan-saat { flex: none; font-size: .75rem; color: var(--yazi-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .bos { margin: 0; padding: 12px 14px; font-size: .875rem; color: var(--yazi-2); }
  .okuyan-yer { min-height: 48px; }
  .okuyan-iskelet { min-height: 48px; padding: 6px 12px; display: flex; align-items: center; gap: 10px; }
  .ok-isk-av { width: 36px; height: 36px; border-radius: 10px; flex: none; }
  .ok-isk-ad { height: 12px; width: 45%; border-radius: 6px; }

  .kimlik-satir {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 4px 4px 12px;
  }
  .olay-id {
    flex: 1;
    min-width: 0;
    font-family: var(--mono-tipi);
    font-size: .75rem;
    line-height: 1.4;
    color: var(--yazi-2);
    overflow-wrap: anywhere;
    user-select: text;
    -webkit-user-select: text;
  }
</style>
