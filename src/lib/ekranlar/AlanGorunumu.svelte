<!--
  One space: its child rooms and sub-spaces from the server's `/hierarchy` (so rooms I have NOT joined are listed too, with name, topic and
  member count). Joined rooms open as normal chats, a room I am not in gets a "Katıl" button, a sub-space opens this same view one level deeper.
  Admins (`alanYetkim`) see create/add/invite actions, grouped sections (Featured / Rooms / Sub-spaces), and child context menus.
  The ← button / Android back goes up one level (see durum/alanlar.svelte.ts). Delayed tonal skeleton on load; mascot + retry on error.
  Bir alan: çocuk odaları ve alt alanları, sunucunun `/hierarchy`sinden (yani katılMADIĞIM odalar da ad, konu ve üye sayısıyla listelenir).
  Katılınmış odalar normal sohbet gibi açılır, içinde olmadığım odada "Katıl" düğmesi çıkar, alt alan bu aynı görünümü bir düzey derinde açar.
  Yöneticiler (`alanYetkim`) oluştur/ekle/davet eylemlerini, gruplanmış bölümleri (Öne çıkanlar / Odalar / Alt alanlar) ve çocuk menüsünü görür.
  ← düğmesi / Android geri tuşu bir düzey yukarı çıkar (bkz. durum/alanlar.svelte.ts). Yüklenirken gecikmeli iskelet; hatada maskot ve "Tekrar dene".
-->
<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { alanIcerigi, alandanCikar, alanOneCikar, alanYetkim, odaBaglantisi } from "../api/komutlar";
  import type { AlanIcerigi, AlanOgesi, AlanYetkim } from "../api/tipler";
  import Aciklama from "../bilesenler/Aciklama.svelte";
  import AlanaOdaEkle from "../bilesenler/AlanaOdaEkle.svelte";
  import AlanSatiri from "../bilesenler/AlanSatiri.svelte";
  import Avatar from "../bilesenler/Avatar.svelte";
  import BaglamMenusu, { type MenuEylemi } from "../bilesenler/BaglamMenusu.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import BosDurum, { hataCoz, zamanAsimli, type FormHata } from "../bilesenler/BosDurum.svelte";
  import TembelKatman from "../bilesenler/TembelKatman.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import OdaOlustur from "../bilesenler/OdaOlustur.svelte";
  import SilOnay from "../bilesenler/SilOnay.svelte";
  import { alanlar, type AlanAdimi } from "../durum/alanlar.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { alanYetkiOnbellekOku, alanYetkiOnbellekYaz } from "../durum/odaAyarOnbellek";
  import { odalar } from "../durum/odalar.svelte";
  import { girilemez, GIRIS_METNI, GIRIS_NEDENI, odaEylemi, odayaGir } from "../durum/odayaGir.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { artanSinir } from "../ertele.svelte";
  import { t } from "../i18n";
  import { panoyaYaz } from "../pano";

  /** gomulu = the root of a folder tab in the chat list: no header (the tabs already name it) · gomulu = sohbet listesindeki bir klasör sekmesinin kökü: başlık yok (sekmeler zaten adını söyler) */
  let { adim, gomulu = false }: { adim: AlanAdimi; gomulu?: boolean } = $props();

  const BOS_YETKI: AlanYetkim = { cocukYonetebilir: false, ayarDegistirebilir: false, davetEdebilir: false };

  // svelte-ignore state_referenced_locally (the screen is re-created per space)
  let icerik = $state<AlanIcerigi | null>(alanlar.icerikler.get(adim.id) ?? null);
  // Seed admin permissions from SWR cache so the toolbar does not pop in and shift the header after open.
  // Yönetici yetkisini SWR önbellekten başlat; araç çubuğu açılış sonrası belirip başlığı zıplatmasın.
  // svelte-ignore state_referenced_locally
  let yetki = $state<AlanYetkim>(alanYetkiOnbellekOku(adim.id) ?? { ...BOS_YETKI });
  // svelte-ignore state_referenced_locally
  let yukleniyor = $state(!icerik);
  let iskeletGoster = $state(false);
  let hata = $state<FormHata | null>(null);
  let kenar = $state(false);
  let kapandi = false;
  let iskeletTimer: ReturnType<typeof setTimeout> | undefined;

  let istek = 0;

  // Management modals & context menu state · Yönetim pencereleri ve bağlam menüsü durumu
  let olusturAcik = $state(false);
  let ekleAcik = $state(false);
  let davetAcik = $state(false);
  let menu = $state<{ oge: AlanOgesi; x: number; y: number } | null>(null);
  let cikarHedef = $state<AlanOgesi | null>(null);

  onDestroy(() => {
    kapandi = true;
    clearTimeout(iskeletTimer);
  });

  async function yukle() {
    const bu = ++istek;
    hata = null;
    clearTimeout(iskeletTimer);
    // Keep the old content while refreshing (a join or edit must not flash the whole screen). · Yenilerken eski içeriği tut (katılma ya da düzenleme ekranı yanıp söndürmesin).
    if (!icerik) {
      yukleniyor = true;
      iskeletGoster = false;
      iskeletTimer = setTimeout(() => {
        if (yukleniyor && !kapandi) iskeletGoster = true;
      }, 400);
    }
    const [icerikSonuc, yetkiSonuc] = await Promise.allSettled([zamanAsimli(alanIcerigi(adim.id)), alanYetkim(adim.id)]);
    clearTimeout(iskeletTimer);
    if (bu !== istek || kapandi) return;
    if (icerikSonuc.status === "fulfilled") {
      alanlar.icerikler.set(adim.id, icerikSonuc.value);
      icerik = icerikSonuc.value;
    } else {
      hata = hataCoz(icerikSonuc.reason);
    }
    if (yetkiSonuc.status === "fulfilled") {
      alanYetkiOnbellekYaz(adim.id, yetkiSonuc.value);
      yetki = yetkiSonuc.value;
    } else if (!alanYetkiOnbellekOku(adim.id)) {
      yetki = { ...BOS_YETKI };
    }
    yukleniyor = false;
    iskeletGoster = false;
  }

  // Load when the screen opens (it is re-created per space with {#key}). · Ekran açılınca yükle ({#key} ile her alan için yeniden kurulur).
  $effect(() => {
    adim.id;
    // untrack: loading reads AND writes `icerik`; tracked, it would reload the space forever. · untrack: yükleme `icerik`i hem okur hem yazar; izlenirse alan sonsuza dek yeniden yüklenirdi.
    untrack(() => void yukle());
  });

  const baslik = $derived(icerik?.alan?.ad ?? adim.ad);
  const katildi = $derived(icerik?.alan ? icerik.alan.katildi : odalar.alanlar.some((a) => a.id === adim.id));
  const ayarAcilabilir = $derived(yetki.ayarDegistirebilir || katildi);

  // Grouped children: Featured (suggested) / Rooms / Sub-spaces; empty groups are omitted · Gruplanmış çocuklar: Öne çıkanlar / Odalar / Alt alanlar; boş gruplar gizlenir
  const oneCikanlar = $derived((icerik?.cocuklar ?? []).filter((c) => c.onerilen));
  const odalarGrup = $derived((icerik?.cocuklar ?? []).filter((c) => !c.onerilen && !c.alan));
  const altAlanlar = $derived((icerik?.cocuklar ?? []).filter((c) => !c.onerilen && c.alan));
  const gruplar = $derived(
    [
      { id: "one", baslik: t("alanYonet.oneCikanlar"), ogeler: oneCikanlar },
      { id: "oda", baslik: t("alanYonet.odalar"), ogeler: odalarGrup },
      { id: "alt", baslik: t("alanYonet.altAlanlar"), ogeler: altAlanlar },
    ].filter((g) => g.ogeler.length > 0),
  );
  const toplamCocuk = $derived(icerik?.cocuklar.length ?? 0);
  const sinir = artanSinir({ toplam: () => toplamCocuk, ilk: 20, adim: 40, sure: "--sure-ekran" });
  const gorunenGruplar = $derived.by(() => {
    let kalan = sinir.deger;
    const sonuc: { id: string; baslik: string; ogeler: AlanOgesi[] }[] = [];
    for (const g of gruplar) {
      if (kalan <= 0) break;
      const dilim = g.ogeler.slice(0, kalan);
      sonuc.push({ id: g.id, baslik: g.baslik, ogeler: dilim });
      kalan -= dilim.length;
    }
    return sonuc;
  });

  function ac(c: AlanOgesi) {
    if (c.alan) alanlar.ac(c.id, c.ad);
    // Stay on the Alanlar tab so back returns to this space, not to the chat list. · Alanlar sekmesinde kal; geri bu alana döner, sohbet listesine değil.
    else if (eylemi(c) === "ac") gezinme.odaAc(c.id, true);
  }

  function alanAyarlariAc() {
    gezinme.odaAyarAc({
      odaId: adim.id,
      alanMi: true,
      degisti: () => void yukle(),
    });
  }

  const eylemi = (c: AlanOgesi) => odaEylemi({ ...c, odaId: c.id, uye: c.katildi });

  /** Joins and stays here: a space is where one picks several rooms. · Katılır ve burada kalır: alan, birkaç odanın seçildiği yerdir. */
  async function katil(c: AlanOgesi) {
    // The `via` servers come from the space's m.space.child event: they know where the room lives. · `via` sunucuları alanın m.space.child olayından gelir: odanın nerede olduğunu bilirler.
    const id = await odayaGir.gir({ kimlik: c.id, odaId: c.id, ad: c.ad, via: c.via, eylem: eylemi(c) });
    if (!id) return;
    bildirim.goster(t("alanlar.katildin", { ad: c.ad }), 3500, { tur: "tamam" });
    if (!kapandi) await yukle();
  }

  // ---- Child context menu actions (admins only) · Çocuk bağlam menüsü eylemleri (yalnızca yöneticiler) ----
  async function oneCikarDegis(c: AlanOgesi) {
    try {
      await zamanAsimli(alanOneCikar(adim.id, c.id, !c.onerilen));
      if (kapandi) return;
      bildirim.goster(t(!c.onerilen ? "alanYonet.oneCikarildi" : "alanYonet.oneCikarmaKaldirildi"), 2500, { tur: "tamam" });
      await yukle();
    } catch (e) {
      if (!kapandi) bildirim.goster(hataCoz(e).metin, 4500, { tur: "hata" });
    }
  }

  async function baglantiKopyala(c: AlanOgesi) {
    const sunucu = c.via[0] ?? (c.id.includes(":") ? c.id.slice(c.id.indexOf(":") + 1) : oturum.ben?.sunucu ?? "");
    const disaridan = `https://matrix.to/#/${encodeURIComponent(c.id)}${sunucu ? `?via=${encodeURIComponent(sunucu)}` : ""}`;
    try {
      // From inside, the room itself knows its address and its servers. · İçerideyken oda kendi adresini ve sunucularını bilir.
      await panoyaYaz(c.katildi ? await odaBaglantisi(c.id).catch(() => disaridan) : disaridan);
      bildirim.goster(t("alanYonet.baglantiKopyalandi"), 2500, { tur: "tamam" });
    } catch {
      bildirim.goster(t("bildirim.kopyalanamadi"), 4000, { tur: "hata" });
    }
  }

  async function cocuguCikar(c: AlanOgesi) {
    try {
      await zamanAsimli(alandanCikar(adim.id, c.id));
      if (kapandi) return;
      bildirim.goster(t("alanYonet.cikarildi"), 2500, { tur: "tamam" });
      await yukle();
      if (c.alan) void alanlar.ustYenile();
    } catch (e) {
      if (!kapandi) bildirim.goster(hataCoz(e).metin, 4500, { tur: "hata" });
    }
  }

  const menuEylemleri = $derived.by((): MenuEylemi[] => {
    const c = menu?.oge;
    if (!c) return [];
    const liste: MenuEylemi[] = [
      {
        ikon: "yildiz",
        etiket: c.onerilen ? t("alanYonet.oneCikarmayiKaldir") : t("alanYonet.oneCikar"),
        calistir: () => void oneCikarDegis(c),
      },
    ];
    if (c.katildi) {
      liste.push({
        ikon: "disli",
        etiket: c.alan ? t("alanYonet.alanAyarlari") : t("alanYonet.odaAyarlari"),
        calistir: () =>
          gezinme.odaAyarAc({
            odaId: c.id,
            alanId: adim.id,
            alanAd: baslik,
            alanMi: c.alan,
            degisti: () => void yukle(),
          }),
      });
    }
    liste.push(
      {
        ikon: "baglanti",
        etiket: t("alanYonet.baglantiyiKopyala"),
        calistir: () => void baglantiKopyala(c),
      },
      {
        ikon: "cop",
        etiket: t("alanYonet.alandanCikar"),
        tehlike: true,
        calistir: () => (cikarHedef = c),
      },
    );
    return liste;
  });

  // Joined / left rooms elsewhere change the list: refresh quietly. · Başka yerde katılınan / ayrılınan odalar listeyi değiştirir: sessizce yenile.
  let oncekiSayi = -1;
  $effect(() => {
    const n = odalar.liste.length;
    if (oncekiSayi >= 0 && n !== oncekiSayi) untrack(() => !yukleniyor && void yukle());
    oncekiSayi = n;
  });

  const eylemSatiriGorunur = $derived(((!gezinme.genis || gomulu) && (yetki.cocukYonetebilir || yetki.davetEdebilir)) || (gomulu && ayarAcilabilir));
</script>

<div class="alan-gorunumu">
  {#if !gomulu}
    <Baslik {baslik} geri={() => alanlar.geri()} {kenar}>
      {#snippet eylemler()}
        {#if gezinme.genis}
          <div class="baslik-butonlar">
            {#if yetki.cocukYonetebilir}
              <button type="button" class="baslik-eylem tonlu" onclick={() => (olusturAcik = true)} aria-label={t("alanYonet.odaOlustur")} title={t("alanYonet.odaOlustur")}>
                <Ikon ad="artik" boyut={20} /><span class="etiket">{t("alanYonet.odaOlustur")}</span>
              </button>
              <button type="button" class="baslik-eylem" onclick={() => (ekleAcik = true)} aria-label={t("alanYonet.odaEkle")} title={t("alanYonet.odaEkle")}>
                <Ikon ad="baglanti" boyut={20} /><span class="etiket">{t("alanYonet.odaEkle")}</span>
              </button>
            {/if}
            {#if yetki.davetEdebilir}
              <button type="button" class="baslik-eylem" onclick={() => (davetAcik = true)} aria-label={t("alanYonet.davetEt")} title={t("alanYonet.davetEt")}>
                <Ikon ad="kisiEkle" boyut={20} /><span class="etiket">{t("alanYonet.davetEt")}</span>
              </button>
            {/if}
            {#if ayarAcilabilir}
              <button type="button" class="baslik-eylem" onclick={alanAyarlariAc} aria-label={t("alanYonet.ayarlar")} title={t("alanYonet.ayarlar")}>
                <Ikon ad="disli" boyut={20} /><span class="etiket">{t("alanYonet.ayarlar")}</span>
              </button>
            {/if}
          </div>
        {:else if ayarAcilabilir}
          <button type="button" class="simge-dugme" onclick={alanAyarlariAc} aria-label={t("alanYonet.alanAyarlari")} title={t("alanYonet.alanAyarlari")}>
            <Ikon ad="disli" boyut={22} />
          </button>
        {/if}
      {/snippet}
    </Baslik>
  {/if}

  {#if eylemSatiriGorunur}
    <div class="eylem-satiri" role="toolbar" aria-label={baslik}>
      {#if yetki.cocukYonetebilir}
        <button type="button" class="eylem-cip tonlu" data-dalga onclick={() => (olusturAcik = true)}>
          <Ikon ad="artik" boyut={18} /><span>{t("alanYonet.odaOlustur")}</span>
        </button>
        <button type="button" class="eylem-cip" data-dalga onclick={() => (ekleAcik = true)}>
          <Ikon ad="baglanti" boyut={18} /><span>{t("alanYonet.odaEkle")}</span>
        </button>
      {/if}
      {#if yetki.davetEdebilir}
        <button type="button" class="eylem-cip" data-dalga onclick={() => (davetAcik = true)}>
          <Ikon ad="kisiEkle" boyut={18} /><span>{t("alanYonet.davetEt")}</span>
        </button>
      {/if}
      {#if gomulu && ayarAcilabilir}
        <button type="button" class="eylem-cip" data-dalga onclick={alanAyarlariAc}>
          <Ikon ad="disli" boyut={18} /><span>{t("alanYonet.ayarlar")}</span>
        </button>
      {/if}
    </div>
  {/if}

  {#if yukleniyor && !icerik}
    {#if iskeletGoster}
      <div class="ay-icerik" aria-busy="true" aria-label={t("alanlar.yukleniyor")}>
        <section class="ay-bolum">
          <div class="ay-kart">
            {#each [0, 1, 2, 3] as i (i)}
              <div class="ay-iskelet">
                <span class="ay-iskelet-daire parilti"></span>
                <span class="ay-iskelet-metin">
                  <span class="ay-iskelet-satir parilti" style:width="{45 + i * 12}%"></span>
                  <span class="ay-iskelet-satir kisa parilti"></span>
                </span>
              </div>
            {/each}
          </div>
        </section>
      </div>
    {/if}
  {:else if hata && !icerik}
    <BosDurum maskot="hata" baslik={t("alanlar.acilamadi")} metin={hata.metin} eylem={t("oda.yeniden")} onEylem={() => void yukle()} />
  {:else if icerik}
    <div class="liste" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
      <div class="liste-ic">
        {#if icerik.alan && eylemi(icerik.alan) !== "ac"}
          <!-- A space I only look at: joining it is one tap. · Yalnızca baktığım bir alan: katılmak tek dokunuş. -->
          {@const alan = icerik.alan}
          {@const eylem = eylemi(alan)}
          {@const neden = GIRIS_NEDENI[eylem]}
          <div class="onizleme-kart">
            {#if alan.konu?.trim()}<Aciklama metin={alan.konu} />{:else}<p>{t("alanlar.katilmadin")}</p>{/if}
            {#if neden}<p>{t(neden)}</p>{/if}
            {#if !girilemez(eylem)}
              <button type="button" class="buton birincil" onclick={() => void katil(alan)} disabled={!!odayaGir.suren[alan.id]}>
                {#if odayaGir.suren[alan.id]}<span class="yuklenme"></span>{/if}
                {odayaGir.suren[alan.id] ? t("alanlar.katiliyor") : t(GIRIS_METNI[eylem])}
              </button>
            {/if}
          </div>
        {:else if icerik.alan?.konu}
          <div class="konu"><Aciklama metin={icerik.alan.konu} satir={3} /></div>
        {/if}

        {#if gorunenGruplar.length > 0}
          {#each gorunenGruplar as g (g.id)}
            <h2 class="grup-baslik">{g.baslik}</h2>
            {#each g.ogeler as c (c.id)}
              <AlanSatiri
                oge={c}
                ac={() => ac(c)}
                katil={() => void katil(c)}
                katiliyor={!!odayaGir.suren[c.id]}
                uzun={yetki.cocukYonetebilir ? (x, y) => (menu = { oge: c, x, y }) : undefined}
                menuDugmesi={gezinme.genis}
              />
            {/each}
          {/each}
        {:else}
          <BosDurum maskot="selam" baslik={t("alanlar.altiBos")} metin={t("alanlar.altiBosAlt")} />
        {/if}
      </div>
    </div>
  {/if}
</div>

{#if olusturAcik}
  <OdaOlustur tur="grup" ust={{ id: adim.id, ad: baslik }} onolustu={() => void yukle()} onkapat={() => (olusturAcik = false)} />
{/if}

{#if ekleAcik}
  <AlanaOdaEkle alanId={adim.id} oneklendi={() => void yukle()} onkapat={() => (ekleAcik = false)} />
{/if}

{#if davetAcik}<TembelKatman ad="davetEt" odaId={adim.id} onkapat={() => (davetAcik = false)} />{/if}

{#if menu}
  {@const hedef = menu.oge}
  <BaglamMenusu x={menu.x} y={menu.y} eylemler={menuEylemleri} onkapat={() => (menu = null)}>
    {#snippet baslik()}
      <div class="menu-baslik">
        <Avatar harf={hedef.avatarHarf} mxc={hedef.avatarMxc} boyut={36} anahtar={hedef.id} />
        <span class="menu-kimlik">
          <strong>{hedef.ad}</strong>
          <small class="mono">{hedef.id}</small>
        </span>
      </div>
    {/snippet}
  </BaglamMenusu>
{/if}

{#if cikarHedef}
  {@const hedef = cikarHedef}
  <SilOnay
    baslik={t("alanYonet.cikarBaslik")}
    metin={t("alanYonet.cikarOnay")}
    eylem={t("alanYonet.alandanCikar")}
    onay={() => void cocuguCikar(hedef)}
    onkapat={() => (cikarHedef = null)}
  />
{/if}

<style>
  .alan-gorunumu { flex: 1; min-height: 0; display: flex; flex-direction: column; container-type: inline-size; }
  .liste { flex: 1; min-height: 0; overflow-y: auto; touch-action: pan-y; overscroll-behavior: contain; padding-bottom: calc(var(--dock-yer, 16px) + 8px); }
  .liste-ic { width: 100%; }
  @container (min-width: 760px) {
    .liste-ic { max-width: 45rem; margin: 0 auto; padding: 8px 1.5rem 0; }
  }
  /* Landscape phone: rooms in two columns under their full-width titles · Yatay telefon: odalar, tam genişlikteki başlıklarının altında iki sütun */
  @container (min-width: 32rem) {
    :global([data-sekil="yatay"]) .liste-ic { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-content: start; column-gap: 4px; max-width: none; padding: 0; }
    :global([data-sekil="yatay"]) .liste-ic > :is(.konu, .onizleme-kart, .grup-baslik), :global([data-sekil="yatay"]) .liste-ic > :global(.bos) { grid-column: 1 / -1; }
  }
  .konu { padding: 4px 16px 8px; }
  .onizleme-kart { margin: 4px 16px 8px; padding: 16px; border-radius: var(--kose-3); background: var(--yuzey-2); border: 1px solid var(--kenar-ince); display: grid; gap: 12px; }
  .onizleme-kart p { font-size: .875rem; color: var(--yazi-2); }

  /* Phone horizontal scrollable chip bar (44px target height) · Telefonda yatay kaydırılabilir çip sırası (44px yükseklik) */
  .eylem-satiri {
    flex: none; display: flex; align-items: center; gap: 8px; padding: 4px 16px 10px;
    overflow-x: auto; scrollbar-width: none;
  }
  .eylem-satiri::-webkit-scrollbar { display: none; }
  .eylem-cip {
    flex: none; min-height: 44px; padding: 0 14px; border-radius: var(--kose-2);
    display: inline-flex; align-items: center; gap: 8px;
    background: var(--yuzey-2); color: var(--yazi); font-size: .875rem; font-weight: 600; white-space: nowrap;
  }
  .eylem-cip.tonlu { background: var(--ton); color: var(--ton-ustu); }

  /* Wide-screen header action buttons: 44px icon buttons in narrow sidebar, labelled pills when container is wide · Geniş ekran başlık düğmeleri: dar sütunda 44px simge, geniş alanda etiketli */
  .baslik-butonlar { display: flex; align-items: center; gap: 4px; }
  .baslik-eylem {
    min-width: 44px; min-height: 44px; padding: 0 10px; border-radius: var(--kose-2);
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    color: var(--yazi); font-size: .8125rem; font-weight: 600; white-space: nowrap;
  }
  .baslik-eylem.tonlu { background: var(--ton); color: var(--ton-ustu); }
  @media (hover: hover) {
    .baslik-eylem:not(.tonlu):hover { background: var(--uzerine-2); }
  }
  .baslik-eylem .etiket { display: none; }
  @container (min-width: 560px) {
    .baslik-eylem { padding: 0 14px; background: var(--yuzey-2); }
    .baslik-eylem.tonlu { background: var(--ton); }
    .baslik-eylem .etiket { display: inline; }
  }

  .grup-baslik {
    font-family: var(--yazi-tipi); font-size: .875rem; font-weight: 600;
    color: var(--vurgu); padding: 14px 16px 4px;
  }

  .menu-baslik { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .menu-kimlik { flex: 1; min-width: 0; display: grid; gap: 1px; }
  .menu-kimlik strong { font-size: .9375rem; font-weight: 600; color: var(--yazi); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .menu-kimlik small { font-size: .75rem; color: var(--yazi-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

</style>
