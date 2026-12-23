<!--
  "Me": account card, grouped settings list (Account & security, App preferences, Info & support, Session), and the About rubychat card.
  Sub-pages slide over this screen as history layers (Android back / Escape closes them).
  Where a side rail exists (tablet, landscape phone) the rail already has a Görünüm shortcut, so the list does not repeat it.
  "Ben": hesap kartı, gruplu ayar listesi (Hesap ve güvenlik, Uygulama tercihleri, Bilgi ve destek, Oturum) ve rubychat hakkında kartı.
  Alt sayfalar bu ekranın üstüne history katmanı olarak kayar (Android geri tuşu / Escape kapatır).
  Yan ray olan yerde (tablet, yatay telefon) rayda zaten Görünüm kısayolu var; liste onu tekrar etmez.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { alanaKatil, uygulamaSurumu } from "../api/komutlar";
  import Anahtar from "../bilesenler/Anahtar.svelte";
  import Avatar from "../bilesenler/Avatar.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import { hataCoz } from "../bilesenler/BosDurum.svelte";
  import HesapListesi from "../bilesenler/HesapListesi.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import KartManzarasi from "../bilesenler/KartManzarasi.svelte";
  import Maskot from "../bilesenler/Maskot.svelte";
  import { alanlar } from "../durum/alanlar.svelte";
  import { arama } from "../durum/arama.svelte";
  import { ayarlar } from "../durum/ayarlar.svelte";
  import { baglantiAc } from "../durum/baglantiOnay.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { guncelleme } from "../durum/guncelleme.svelte";
  import { altKaydirma } from "../durum/kabuk.svelte";
  import { kurulum, kurulumRaporuAc } from "../durum/kurulum.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { RUBYCHAT_ALAN_AD, RUBYCHAT_ALAN_ID, rubychatUyeMi, rubychatVia } from "../durum/rubychatAlan";
  import { sifreleme } from "../durum/sifreleme.svelte";
  import { tercihler } from "../durum/tercihler.svelte";
  import { titret } from "../dokunma";
  import { matrisLinkAcikMi, matrisLinkAyariAc, matrisLinkAyariVar } from "../disAc";
  import { ALTLAR, altAd } from "../benAlt";
  import { geriKaydir } from "../geriKaydir";
  import { kayCik, kayGir } from "../gecis";
  import { t } from "../i18n";
  // Sub-pages load on first use (src/lib/tembel.ts); hovering / focusing a row starts it early, so the skeleton is rarely seen.
  // Alt sayfalar ilk kullanımda yüklenir (src/lib/tembel.ts); satıra fare gelmesi / odak erken başlatır, iskelet nadiren görünür.
  import AyarIskeleti from "../bilesenler/AyarIskeleti.svelte";
  import Tembel from "../bilesenler/Tembel.svelte";
  import { bostaOnYukle, tembelYukle, type TembelAd } from "../tembel";

  const gorunenAd = $derived(oturum.profil?.ad ?? null);
  let kenar = $state(false);
  let ana: HTMLDivElement | undefined = $state();
  /** the sub-page is still moving · alt sayfa hâlâ hareket ediyor */
  let yolda = $state(false);
  // Ensure a cancelled or 0ms transition never leaves the sub-page non-interactive. · İptal edilen ya da 0ms geçiş alt sayfayı tıklanamaz bırakmasın.
  $effect(() => {
    if (!gezinme.benAlt) yolda = false;
  });

  // Open immediately on the tap frame (no artificial delay before the slide-in starts). · Dokunuşla aynı karede aç (kayma geçişi öncesi yapay gecikme yok).
  // Pointer over / focus on a row: fetch its page now. · Satıra fare / odak gelince: sayfasını şimdi getir.
  function onYukleSatir(e: Event) {
    const ad = (e.target as Element | null)?.closest<HTMLElement>("[data-alt]")?.dataset.alt;
    if (ad) void tembelYukle(altAd(ad)).catch(() => {});
  }
  onMount(() => bostaOnYukle([...ALTLAR], 1500));

  function altAc(ad: Parameters<typeof gezinme.benAltAc>[0]) {
    titret("tik");
    gezinme.benAltAc(ad);
  }

  // Display name needs the network, so it is fetched separately and may arrive late.
  // Görünen ad ağ ister; ayrıca alınır ve geç gelebilir.
  $effect(() => {
    oturum.profilYenile();
  });

  const ad = $derived(gorunenAd ?? oturum.ben?.kullaniciId ?? "");
  const g = $derived(sifreleme.durum);
  const raySiz = $derived(!gezinme.genis);
  /** Side by side this is only the list of pages; the page itself is on the right (App.svelte) · Yan yana düzende burası yalnızca sayfaların listesidir; sayfa sağdadır (App.svelte) */
  const yan = $derived(gezinme.genis);
  const secili = $derived(yan ? (gezinme.benAlt ?? "profil") : null);
  // Desktop only: phones have no hardware shortcut keys. · Yalnızca masaüstü: telefonda donanım kısayol tuşları yok.
  const masaustu = window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches;
  const temaAdi = $derived(ayarlar.tema === "koyu" ? t("gorunum.koyu") : ayarlar.tema === "acik" ? t("gorunum.acik") : t("gorunum.sistem"));

  // One line tells the whole security story at a glance (design section 5). · Tek satır güvenlik durumunu bir bakışta söyler (tasarım bölüm 5).
  const guvenlikCipi = $derived.by(() => {
    if (!g || g.caprazImza === "bekliyor") return { ton: "notr", ad: t("durum.bekliyor") };
    if (!g.cihazDogrulandi) return { ton: "bekliyor", ad: t("durum.dogrulanmadi") };
    if (g.kurtarma === "kapali" || g.kurtarma === "eksik") return { ton: "bekliyor", ad: t("durum.gerekli") };
    return { ton: "tamam", ad: t("durum.dogrulandi") };
  });

  /** Always asked: logging back in is work. · Her zaman sorulur: yeniden giriş yapmak uğraştırır. */
  const cikisIste = () => sifreleme.ac("cikis");

  let yerSurum = $state("");
  const surum = $derived(guncelleme.mevcutSurum || yerSurum);
  const rubychatUye = $derived(rubychatUyeMi());
  let alanKatiliyor = $state(false);
  // Android 12+: row to open "Open by default" settings for matrix.to links · Android 12+: matrix.to bağlantıları için "Varsayılan olarak aç" satırı
  const matrisLinkVar = matrisLinkAyariVar();
  let matrisLinkAcik = $state(matrisLinkVar ? matrisLinkAcikMi() : false);
  $effect(() => {
    if (!matrisLinkVar) return;
    const bak = () => (matrisLinkAcik = matrisLinkAcikMi());
    document.addEventListener("visibilitychange", bak);
    return () => document.removeEventListener("visibilitychange", bak);
  });

  onMount(() => {
    if (!guncelleme.mevcutSurum) {
      void uygulamaSurumu().then((v) => (yerSurum = v)).catch(() => {});
    }
  });

  async function rubychatAlanAc() {
    if (rubychatUye) {
      gezinme.sekmeSec("alanlar");
      alanlar.ac(RUBYCHAT_ALAN_ID, RUBYCHAT_ALAN_AD);
      return;
    }
    if (alanKatiliyor) return;
    alanKatiliyor = true;
    try {
      const id = await alanaKatil(RUBYCHAT_ALAN_ID, rubychatVia(oturum.ben?.kullaniciId));
      gezinme.sekmeSec("alanlar");
      alanlar.ac(id, RUBYCHAT_ALAN_AD);
    } catch (e) {
      bildirim.goster(hataCoz(e).metin, 4500, { tur: "hata" });
    } finally {
      alanKatiliyor = false;
    }
  }
</script>

<div class="ben" class:yan>
  <div class="ana" class:itildi={!yan && !!gezinme.benAlt} inert={!yan && !!gezinme.benAlt} bind:this={ana}>
    <Baslik baslik={raySiz ? t("profil.baslik") : t("ben.ayarlar")} {kenar} />
    <!-- svelte-ignore a11y_no_static_element_interactions (pointer/focus only prefetch the row's page; the rows themselves are buttons) -->
    <div class="ay-icerik ay-iki ben-icerik" use:altKaydirma onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)} onpointerover={onYukleSatir} onfocusin={onYukleSatir}>
      <section class="ay-bolum ay-tam">
        <div class="ay-kart">
          <button type="button" class="ay-satir dugme kimlik" data-dalga data-alt="profil" aria-current={secili === "profil" ? "page" : undefined} onclick={() => altAc("profil")} aria-label={t("profil.baslik")}>
            <Avatar harf={ad.replace(/^@/, "").charAt(0).toUpperCase() || "#"} boyut={56} mxc={oturum.profil?.avatarMxc ?? null} />
            <span class="ay-metin"><strong class="ad">{gorunenAd ?? oturum.ben?.kullaniciId}</strong>{#if gorunenAd}<span>{oturum.ben?.kullaniciId}</span>{/if}</span>
            <Ikon ad="kalem" boyut={20} />
          </button>
        </div>
        <HesapListesi />
      </section>

      <!-- Right under the account, without a heading of its own: it reads as part of the list · Hesabın hemen altında ve başlıksız: listenin parçası gibi okunur -->
      <section class="ay-bolum ay-tam" aria-label={t("benHakkinda.bolum")}>
        <div class="ay-kart govde hakkinda-kart">
          <KartManzarasi />
          <div class="hakkinda-ust">
            <div class="hakkinda-maskot">
              <Maskot poz="selam" boyut={40} />
            </div>
            <div class="hakkinda-kimlik">
              <strong>{surum ? `rubychat ${surum}` : "rubychat"}</strong>
              <span>{t("benHakkinda.alt")}</span>
            </div>
          </div>
          <p class="hakkinda-metin">{t("benHakkinda.aciklama")}</p>
          <div class="hakkinda-dugmeler">
            <button class="buton tonlu" type="button" disabled={alanKatiliyor} onclick={() => void rubychatAlanAc()}>
              {#if alanKatiliyor}<span class="yuklenme"></span>{/if}
              {rubychatUye ? t("rubychatAlan.ac") : t("rubychatAlan.katil")}
            </button>
            <button class="buton cizgili" type="button" onclick={() => baglantiAc("https://github.com/Shuraimr/rubychat")}>
              {t("benHakkinda.github")}
            </button>
          </div>
          <button class="buton metin tur-tekrar" type="button" onclick={() => { titret("tik"); kurulum.turAc(); }}>
            {t("benHakkinda.turuIzle")}
          </button>
        </div>
      </section>

      <section class="ay-bolum">
        <h2>{t("ayarlar.bolumHesap")}</h2>
        <div class="ay-kart">
          <button type="button" class="ay-satir dugme" data-dalga data-alt="hesap" aria-current={secili === "hesap" ? "page" : undefined} onclick={() => altAc("hesap")}>
            <span class="ay-simge"><Ikon ad="anahtar" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("hesap.baslik")}</strong><span>{t("ben.hesapAlt")}</span></span>
            <Ikon ad="sagOk" boyut={20} />
          </button>
          <button type="button" class="ay-satir dugme" data-dalga data-alt="guvenlik" aria-current={secili === "guvenlik" ? "page" : undefined} onclick={() => altAc("guvenlik")}>
            <span class="ay-simge"><Ikon ad="kalkan" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("guvenlik.baslikAnahtarlar")}</strong><span class="durum {guvenlikCipi.ton}">{guvenlikCipi.ad}</span></span>
            <Ikon ad="sagOk" boyut={20} />
          </button>
          <button type="button" class="ay-satir dugme" data-dalga data-alt="gizlilik" aria-current={secili === "gizlilik" ? "page" : undefined} onclick={() => altAc("gizlilik")}>
            <span class="ay-simge"><Ikon ad="gozKapali" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("gizlilik.baslik")}</strong><span>{t("gizlilik.benAlt")}</span></span>
            <Ikon ad="sagOk" boyut={20} />
          </button>
        </div>
      </section>

      <section class="ay-bolum">
        <h2>{t("ayarlar.bolumTercihler")}</h2>
        <div class="ay-kart">
          <button type="button" class="ay-satir dugme" data-dalga data-alt="gorunum" aria-current={secili === "gorunum" ? "page" : undefined} onclick={() => altAc("gorunum")}>
            <span class="ay-simge"><Ikon ad="palet" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("gorunum.baslik")}</strong><span>{t("ben.gorunumAlt", { tema: temaAdi })}</span></span>
            <Ikon ad="sagOk" boyut={20} />
          </button>
          <button type="button" class="ay-satir dugme" data-dalga data-alt="sohbet" aria-current={secili === "sohbet" ? "page" : undefined} onclick={() => altAc("sohbet")}>
            <span class="ay-simge"><Ikon ad="sohbet" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("ayar.sohbet")}</strong><span>{t("ben.sohbetAlt")}</span></span>
            <Ikon ad="sagOk" boyut={20} />
          </button>
          <button type="button" class="ay-satir dugme" data-dalga data-alt="bildirimler" aria-current={secili === "bildirimler" ? "page" : undefined} onclick={() => altAc("bildirimler")}>
            <span class="ay-simge"><Ikon ad="zil" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("ayar.bildirimler")}</strong><span>{t("ben.bildirimAlt")}</span></span>
            <Ikon ad="sagOk" boyut={20} />
          </button>
          {#if masaustu}
            <button type="button" class="ay-satir dugme" data-dalga data-alt="klavye" aria-current={secili === "klavye" ? "page" : undefined} onclick={() => altAc("klavye")}>
              <span class="ay-simge"><Ikon ad="klavye" boyut={20} /></span>
              <span class="ay-metin"><strong>{t("klavye.kisayollar")}</strong><span>{tercihler.d.ctrlKisayol ? t("klavye.acik") : t("klavye.kapali")}</span></span>
              <Ikon ad="sagOk" boyut={20} />
            </button>
          {/if}
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="mikrofon" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("ben.gurultu")}</strong><span>{t("ben.gurultuAlt")}</span></span>
            <Anahtar acik={arama.gurultuAcik} degis={(v) => arama.gurultuAyarla(v)} etiket={t("ben.gurultu")} />
          </div>
          {#if matrisLinkVar}
            <button type="button" class="ay-satir dugme" data-dalga onclick={() => { titret("tik"); matrisLinkAyariAc(); }}>
              <span class="ay-simge"><Ikon ad="baglanti" boyut={20} /></span>
              <span class="ay-metin">
                <strong>{t("matrisBaglanti.ayarBaslik")}</strong>
                <span class="durum {matrisLinkAcik ? 'tamam' : 'notr'}">{matrisLinkAcik ? t("durum.acik") : t("durum.kapali")}</span>
              </span>
              <Ikon ad="sagOk" boyut={20} />
            </button>
          {/if}
        </div>
      </section>

      <section class="ay-bolum">
        <h2>{t("ayarlar.bolumSistem")}</h2>
        <div class="ay-kart">
          <button type="button" class="ay-satir dugme" data-dalga data-alt="guncellemeler" aria-current={secili === "guncellemeler" ? "page" : undefined} onclick={() => altAc("guncellemeler")}>
            <span class="ay-simge"><Ikon ad="indir" boyut={20} /></span>
            <span class="ay-metin">
              <strong>{t("ayar.guncellemeler")}</strong>
              <span class:durum={!!guncelleme.bilgi?.yeni} class:vurgu={!!guncelleme.bilgi?.yeni}>
                {guncelleme.bilgi?.yeni ? t("guncelleme.yeniVarKisa", { surum: guncelleme.bilgi.yeni.surum }) : (guncelleme.mevcutSurum || t("ben.guncellemelerAlt"))}
              </span>
            </span>
            <Ikon ad="sagOk" boyut={20} />
          </button>
          <button type="button" class="ay-satir dugme" data-dalga onclick={() => { titret("tik"); kurulumRaporuAc(); }}>
            <span class="ay-simge"><Ikon ad="kalkanOnay" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("kurulumRaporu.baslik")}</strong><span>{t("kurulumRaporu.benAlt")}</span></span>
            <Ikon ad="sagOk" boyut={20} />
          </button>
          <button type="button" class="ay-satir dugme" data-dalga data-alt="hakkinda" aria-current={secili === "hakkinda" ? "page" : undefined} onclick={() => altAc("hakkinda")}>
            <span class="ay-simge"><Ikon ad="bilgi" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("ayar.hakkinda")}</strong><span>{t("ben.hakkindaAlt")}</span></span>
            <Ikon ad="sagOk" boyut={20} />
          </button>
        </div>
      </section>

      <section class="ay-bolum ay-tam">
        <h2>{t("ayarlar.bolumOturum")}</h2>
        <div class="ay-kart">
          <button type="button" class="ay-satir dugme tehlike" data-dalga onclick={cikisIste} disabled={oturum.mesgul}>
            <span class="ay-simge"><Ikon ad="cikis" boyut={20} /></span>
            <span class="ay-metin"><strong>{oturum.mesgul ? t("ben.cikisYapiliyor") : t("ben.cikis")}</strong><span>{oturum.ben?.sunucu}</span></span>
          </button>
        </div>
      </section>
    </div>
  </div>

  <!-- Sub-pages slide in over this screen; they take no taps until they have arrived. · Alt sayfalar bu ekranın üstüne kayar; yerine oturana kadar dokunuş almaz. -->
  {#if gezinme.benAlt && !yan}
    <div class="alt-sayfa" class:yolda in:kayGir out:kayCik onintrostart={() => (yolda = true)} onintroend={() => (yolda = false)} onoutrostart={() => (yolda = true)} onoutroend={() => (yolda = false)} use:geriKaydir={{ etkin: () => raySiz && gezinme.ustKatmanMi("benAlt"), geri: () => gezinme.benAltKapat(), altta: () => ana }}>
      <Tembel ad={altAd(gezinme.benAlt)}>{#snippet iskelet()}<AyarIskeleti />{/snippet}</Tembel>
    </div>
  {/if}
</div>

<style>
  .ben { container-type: inline-size; position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
  .ana { flex: 1; min-height: 0; display: flex; flex-direction: column; transition: transform var(--sure-ekran) var(--egri-ac), opacity var(--sure-ekran) var(--egri-ac); }
  .ana.itildi { transform: translate3d(-25%, 0, 0); opacity: .4; }
  .alt-sayfa { position: absolute; inset: 0; z-index: 2; display: flex; flex-direction: column; background: var(--zemin); touch-action: pan-y; box-shadow: -8px 0 24px rgb(0 0 0 / .25); }
  .alt-sayfa.yolda { pointer-events: none; }
  .ben-icerik { padding-bottom: calc(1rem + var(--dock-yer, env(safe-area-inset-bottom))); }
  .kimlik { min-height: 5.5rem; }
  .ad { font-size: 1.125rem !important; font-weight: 600 !important; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .durum.tamam { color: var(--cozum) !important; }
  .durum.bekliyor { color: var(--bekliyor) !important; }
  .durum.vurgu { color: var(--vurgu) !important; }
  /* The name of a setting is always read in full; only the line under it is cut. · Ayarın adı hep bütün okunur; yalnızca altındaki satır kesilir. */
  .ay-metin > :global(span) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  /* Beside its pages the list is a plain menu: short rows, no tiles, no second lines (user, 2026-12-23: "closer to Discord").
     Sayfalarının yanında liste düz bir menüdür: kısa satırlar, karo yok, ikinci satır yok (kullanıcı, 2026-12-23: "Discord'a yakın"). */
  .yan .ben-icerik { gap: 1rem; padding: .25rem .625rem 1rem; }
  .yan .ay-bolum { gap: .25rem; }
  .yan .ay-bolum > h2 { padding: 0 .75rem; font-size: .75rem; color: var(--yazi-2); }
  .yan :global(.ay-kart:not(.govde) > .ay-satir) { min-height: 2.75rem; padding: .25rem .75rem; gap: .75rem; border-radius: .625rem; background: none; }
  .yan :global(.ay-kart:not(.govde) > .ay-satir > .ay-simge) { width: 1.5rem; height: 1.5rem; background: none; }
  .yan :global(.ay-kart:not(.govde) > .ay-satir > .ay-metin strong) { font-size: .9375rem; }
  .yan :global(.ay-kart:not(.govde) > .ay-satir:not(.kimlik) > .ay-metin > span:not(.bekliyor, .vurgu)), .yan :global(.ay-kart > .ay-satir > svg) { display: none; }
  .yan :global(.ay-kart:not(.govde) > .ay-satir > .avatar) { width: 2rem !important; height: 2rem !important; }
  .yan :global(.ay-kart > .ay-satir.kimlik) { min-height: 3.5rem; }
  .yan :global(.ay-kart > .ay-satir.kimlik > .avatar) { width: 2.5rem !important; height: 2.5rem !important; font-size: 1.05rem !important; }
  /* A white card under the pointer was louder than the chosen row; a faint tint that fades in is enough.
     İmlecin altındaki beyaz kart seçili satırdan daha çok bağırıyordu; belirerek gelen hafif bir ton yeter. */
  @media (hover: hover) { .yan :global(.ay-kart > button.ay-satir:not(:disabled, [aria-current="page"]):hover) { background: var(--uzerine-zemin); } }
  .yan :global(.ay-kart > .ay-satir[aria-current="page"]) { background: var(--ton); color: var(--ton-ustu); }
  .yan :global(.ay-satir[aria-current="page"] :is(.ay-simge, .ay-metin span)) { color: var(--ton-ustu) !important; }
  .yan :global(.ay-satir[aria-current="page"] > .avatar) { background: var(--vurgu); color: var(--vurgu-ustu); }
  .yan .hakkinda-metin { display: none; }
  .yan .hakkinda-dugmeler > :global(*) { flex-basis: 6rem; }
  .yan .hakkinda-kart { padding: 1.75rem .75rem .5rem; gap: .625rem; }

  /* Own layer for the drawing; the extra top space keeps the snow off the name · Çizim kendi katmanında; üstteki pay karı addan uzak tutar */
  .ay-kart.hakkinda-kart { position: relative; isolation: isolate; gap: .75rem; background: none; }
  .ben:not(.yan) .hakkinda-kart { padding-top: 2rem; }
  .ay-kart.hakkinda-kart { --cizgili-zemin: var(--yuzey-2); }
  .hakkinda-ust { display: flex; align-items: center; gap: .75rem; }
  .hakkinda-maskot {
    flex: none; width: 48px; height: 48px; border-radius: 12px; background: var(--yuzey-1);
    display: inline-flex; align-items: center; justify-content: center;
  }
  .hakkinda-kimlik { flex: 1; min-width: 0; display: grid; gap: 2px; }
  .hakkinda-kimlik strong { font-family: var(--baslik-tipi); font-size: 1rem; font-weight: 600; color: var(--yazi); }
  .hakkinda-kimlik span { font-size: .8125rem; color: var(--yazi-2); }
  .hakkinda-metin { font-size: .875rem; line-height: 1.45; color: var(--yazi-2); }
  .hakkinda-dugmeler { display: flex; flex-wrap: wrap; gap: .5rem; }
  .hakkinda-dugmeler > .buton { flex: 1 1 7.5rem; width: auto; min-height: 44px; }
  .tur-tekrar { min-height: 44px; }
</style>
