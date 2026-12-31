<!--
  "İstekler": what waits for an answer. A panel with the raccoon says how much there is, then one card per invitation (who invites, what the
  room is, decline / accept), the people waiting at the door of my rooms, and the requests I sent. Empty: my own address to share and what lands
  here. A page on a phone; in a wide window it only covers the chat list, the open chat stays. Drawn in Figma, "04 · Telefon", section H.
  "İstekler": yanıt bekleyenler. Rakunlu pano ne kadar olduğunu söyler; altında davet başına bir kart (kim çağırıyor, oda nedir, reddet / kabul),
  odalarımın kapısında bekleyenler ve gönderdiğim istekler. Boşken: paylaşılacak kendi adresim ve buraya nelerin düştüğü. Telefonda bir sayfa;
  geniş pencerede yalnızca sohbet listesinin üstünü örter, açık sohbet yerinde kalır. Figma'da "04 · Telefon", bölüm H.
-->
<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import Avatar from "../bilesenler/Avatar.svelte";
  import { sohbetRenk } from "../kisiRenk";
  import Baslik from "../bilesenler/Baslik.svelte";
  import Ikon, { type IkonAdi } from "../bilesenler/Ikon.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { istekler } from "../durum/istekler.svelte";
  import { icerideAc } from "../durum/odayaGir.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { titret } from "../dokunma";
  import { geriKaydir } from "../geriKaydir";
  import { cekmeceCik, cekmeceGir, kayCik, kayGir, sekmeGir } from "../gecis";
  import { t, type Anahtar } from "../i18n";
  import { hataBildir } from "../mesaj/eylemler";
  import { panoyaYaz } from "../pano";
  import type { IstekOdasi, KisiBilgisi } from "../api/tipler";

  /** `listede`: inside the list's own column, in the list's place · `listede`: listenin kendi sütununun içinde, onun yerinde */
  let { onkapat, listede = false }: { onkapat: () => void; listede?: boolean } = $props();
  let katman = 0;
  let kenar = $state(false);
  onMount(() => {
    katman = gezinme.katmanAc(() => onkapat());
    const kapat = () => gezinme.katmanKapat(katman);
    istekler.kapat = kapat;
    return () => {
      if (istekler.kapat === kapat) istekler.kapat = () => (istekler.acik = false);
    };
  });
  onDestroy(() => gezinme.katmanBirak(katman));

  const giris = (n: Element) => (listede ? sekmeGir(n) : gezinme.genis ? cekmeceGir(n) : kayGir(n));
  const cikis = (n: Element) => (listede ? { duration: 0 } : gezinme.genis ? cekmeceCik(n) : kayCik(n));
  // Another section was chosen in the rail: that is what the person wants to see there now. · Rayda başka bölüm seçildi: kişi artık orada onu görmek istiyor.
  const ilkSekme = gezinme.sekme;
  $effect(() => {
    if (gezinme.genis && gezinme.sekme !== ilkSekme) gezinme.katmanKapat(katman);
  });

  const v = $derived(istekler.veri);
  const bos = $derived(v.gelen.length + v.giden.length + v.odalar.length === 0);
  const kisiler = $derived(istekler.bekleyen - v.gelen.length);
  const sayili = (n: number, tek: Anahtar, cok: Anahtar) => (n === 1 ? t(tek) : t(cok, { n }));
  // My own requests wait for someone else, so they are counted only when nothing waits for me · Kendi isteklerim başkasını bekler; yalnızca beni bekleyen yokken sayılır
  const ozet = $derived(istekler.bekleyen ? sayili(istekler.bekleyen, "istek.ozetTek", "istek.ozet") : sayili(v.giden.length, "istek.ozetGidenTek", "istek.ozetGiden"));
  const ozetAlt = $derived([v.gelen.length ? sayili(v.gelen.length, "istek.ozetDavetTek", "istek.ozetDavet") : "", kisiler ? sayili(kisiler, "istek.ozetKapidaTek", "istek.ozetKapida") : ""].filter(Boolean).join(" · "));
  const TURLER: [IkonAdi, Anahtar, Anahtar][] = [
    ["kisiEkle", "istek.gelen", "istek.gelenAlt"],
    ["kisi", "istek.kapidakiler", "istek.kapidakilerAlt"],
    ["saat", "istek.gonderdiklerin", "istek.gonderdiklerinAlt"],
  ];
  const kimlik = $derived(oturum.ben?.kullaniciId ?? "");
  const adresiKopyala = () => panoyaYaz(kimlik).then(() => bildirim.goster(t("hesapAc.kopyalandi"), 2500, { tur: "tamam" }), () => bildirim.goster(t("bildirim.kopyalanamadi")));

  const ilkYukleme = $derived(!istekler.yuklendi && istekler.yukleniyor && bos);
  let iskeletGoster = $state(false);
  $effect(() => {
    if (!ilkYukleme) {
      iskeletGoster = false;
      return;
    }
    const z = setTimeout(() => (iskeletGoster = true), 400);
    return () => clearTimeout(z);
  });

  const tanim = (o: IstekOdasi, eden: KisiBilgisi | null) =>
    [t(o.dm ? "istek.turDm" : o.alan ? "istek.turAlan" : "istek.turGrup"), o.uyeSayisi > 1 && !o.dm ? t("oda.uyeler", { n: o.uyeSayisi }) : "", eden && (o.dm ? eden.id : t("istek.cagiriyor", { ad: eden.ad }))].filter(Boolean).join(" · ");

  async function dene(f: () => Promise<void>, tamam?: string) {
    titret("tik");
    try {
      await f();
      if (tamam) bildirim.goster(tamam, 2500, { tur: "tamam" });
      return true;
    } catch (e) {
      hataBildir(e);
      return false;
    }
  }
  async function katil(o: IstekOdasi) {
    if (!(await dene(() => istekler.kabul(o.id)))) return;
    gezinme.katmanKapat(katman);
    // After the layer is gone, open what was joined. · Katman gidince katılınanı aç.
    setTimeout(() => icerideAc(o.id, o.ad, o.alan), 60);
  }
</script>

{#snippet rakun(ad: "duz" | "kucuk")}<img src="{import.meta.env.BASE_URL}marka/{ad}.svg" alt="" width="190" height="190" draggable="false" />{/snippet}

<div class="ekran tus-ortu" class:cekmece={gezinme.genis} class:listede in:giris|global out:cikis|global onintrostart={(e) => (katman = gezinme.katmanTazele(katman, () => onkapat(), e))} use:geriKaydir={{ etkin: () => !gezinme.genis && gezinme.katmanUstteMi(katman), geri: () => gezinme.katmanKapat(katman) }}>
  <Baslik baslik={t("istek.baslik")} geri={() => gezinme.katmanKapat(katman)} {kenar} />
  <div class="icerik" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    {#if ilkYukleme}
      {#if iskeletGoster}
        <section aria-busy="true" aria-label={t("ayarlar.yukleniyor")}>
          {#each [0, 1] as i (i)}
            <div class="davet">
              <div class="ust">
                <span class="isk-av parilti"></span>
                <span class="isk-metin">
                  <span class="isk-ad parilti" style:width="{52 + i * 16}%"></span>
                  <span class="isk-alt parilti"></span>
                </span>
              </div>
              <div class="form-eylem">
                <span class="isk-dugme parilti"></span>
                <span class="isk-dugme parilti"></span>
              </div>
            </div>
          {/each}
        </section>
      {/if}
    {:else if bos}
      <div class="pano buyuk"><h2>{t("istek.bos")}</h2>{@render rakun("duz")}</div>
      {#if kimlik}
        <div class="adresin">
          <span class="yazi"><strong>{kimlik}</strong><span>{t("istek.adresin")}</span></span>
          <button type="button" class="simge-dugme tonlu" aria-label={t("oda.adresKopyala")} title={t("oda.adresKopyala")} onclick={adresiKopyala}><Ikon ad="kopya" boyut={22} /></button>
        </div>
      {/if}
      <section>
        <h3>{t("istek.neler")}</h3>
        <div class="ay-kart">
          {#each TURLER as [ikon, ad, alt] (ad)}
            <div class="ay-satir"><span class="ay-simge"><Ikon ad={ikon} boyut={22} /></span><span class="ay-metin"><strong>{t(ad)}</strong><span>{t(alt)}</span></span></div>
          {/each}
        </div>
      </section>
    {:else}
      <div class="pano"><h2>{ozet}</h2>{#if ozetAlt}<p>{ozetAlt}</p>{/if}{@render rakun("kucuk")}</div>
    {/if}

    {#if v.gelen.length > 0}
      <section>
        <h3>{t("istek.gelen")}</h3>
        {#each v.gelen as { oda, davetEden } (oda.id)}
          <article class="davet">
            <div class="ust">
              <Avatar harf={oda.avatarHarf} mxc={oda.avatarMxc} boyut={52} anahtar={sohbetRenk(oda)} />
              <div class="metin">
                <strong>{oda.ad}</strong>
                <span title={davetEden?.id}>{tanim(oda, davetEden)}</span>
              </div>
            </div>
            {#if oda.konu && oda.konu.trim() !== oda.ad.trim()}<p class="konu">{oda.konu}</p>{/if}
            <div class="form-eylem">
              <button class="buton tonlu kucuk" disabled={!!istekler.suren[oda.id]} onclick={() => void dene(() => istekler.reddet(oda.id), t("istek.reddedildi"))}>{t("istek.reddet")}</button>
              <button class="buton birincil kucuk" disabled={!!istekler.suren[oda.id]} onclick={() => void katil(oda)}>{#if istekler.suren[oda.id]}<span class="yuklenme"></span>{/if}{t("giris.kabul")}</button>
            </div>
          </article>
        {/each}
      </section>
    {/if}

    {#each v.odalar as o (o.oda.id)}
      <section>
        <h3>{t("istek.kapida", { ad: o.oda.ad })}</h3>
        <div class="ay-kart">
          {#each o.kisiler as k (k.id)}
            <div class="ay-satir">
              <Avatar harf={k.ad.charAt(0).toUpperCase()} mxc={k.avatarMxc} boyut={44} anahtar={k.id} />
              <div class="ay-yan">
                <span class="ay-metin kisi"><strong class="tek">{k.ad}</strong><span class="tek">{k.id}</span></span>
                <span class="yanit">
                  <button class="simge-dugme" aria-label={t("istek.reddet")} disabled={!!istekler.suren[o.oda.id + k.id]} onclick={() => void dene(() => istekler.yanitla(o.oda.id, k.id, false), t("istek.geriCevrildi"))}><Ikon ad="kapat" boyut={22} /></button>
                  <button class="simge-dugme vurgulu" aria-label={t("istek.iceriAl")} disabled={!!istekler.suren[o.oda.id + k.id]} onclick={() => void dene(() => istekler.yanitla(o.oda.id, k.id, true), t("istek.iceriAlindi"))}><Ikon ad="onay" boyut={22} /></button>
                </span>
              </div>
            </div>
          {/each}
        </div>
      </section>
    {/each}

    {#if v.giden.length > 0}
      <section>
        <h3>{t("istek.giden")}</h3>
        <div class="ay-kart">
          {#each v.giden as o (o.id)}
            <div class="ay-satir">
              <Avatar harf={o.avatarHarf} mxc={o.avatarMxc} boyut={44} anahtar={sohbetRenk(o)} />
              <div class="ay-yan">
                <span class="ay-metin kisi"><strong class="tek">{o.ad}</strong><span class="bekliyor"><Ikon ad="saat" boyut={14} />{t("istek.bekliyor")}</span></span>
                <button class="geri-cek" disabled={!!istekler.suren[o.id]} onclick={() => void dene(() => istekler.reddet(o.id), t("istek.geriCekildi"))}>{t("istek.geriCek")}</button>
              </div>
            </div>
          {/each}
        </div>
      </section>
    {/if}
  </div>
</div>

<style>
  .ekran { position: fixed; inset: 0; z-index: 27; display: flex; flex-direction: column; background: var(--zemin); touch-action: pan-y; }
  .ekran.cekmece { position: absolute; inset: 0; border-right: 1px solid var(--kenar-ince); }
  .ekran.listede { border-right: 0; }
  .icerik { container-type: inline-size; flex: 1; min-height: 0; overflow-y: auto; touch-action: pan-y; overscroll-behavior: contain; padding: 4px calc(16px + var(--pay-sag)) calc(24px + env(safe-area-inset-bottom)) calc(16px + var(--pay-sol)); display: grid; grid-template-columns: minmax(0, 40rem); justify-content: center; grid-auto-rows: max-content; align-content: start; gap: 20px; }
  section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
  h3 { min-width: 0; padding: 0 4px; font-family: var(--yazi-tipi); font-size: .875rem; font-weight: 600; color: var(--vurgu); overflow-wrap: anywhere; }
  /* The raccoon looks over the panel's lower edge, so the panel cuts the picture; the words keep clear of it · Rakun panonun alt kenarından bakar, resmi pano keser; yazı ona değmez */
  .pano { position: relative; overflow: hidden; min-height: 5.75rem; display: grid; align-content: center; gap: 2px; padding: 1rem 8.5rem 1rem 1.25rem; border-radius: var(--kose-4); background: var(--ton); color: var(--ton-ustu); }
  .pano h2 { font-family: var(--baslik-tipi); font-size: 1.25rem; font-weight: 700; line-height: 1.3; }
  .pano p { font-size: .875rem; line-height: 1.4; }
  .pano img { position: absolute; right: .875rem; bottom: -1.625rem; width: 6.5rem; height: auto; }
  .pano.buyuk { min-height: 13.25rem; align-content: start; padding: 1.25rem; }
  .buyuk h2 { max-width: 9.5rem; font-size: 1.75rem; line-height: 1.22; }
  .buyuk img { right: -.4375rem; bottom: -1rem; width: 11.875rem; }
  :root[data-sekil="yatay"] .pano.buyuk { min-height: 9rem; }
  :root[data-sekil="yatay"] .buyuk img { width: 8.5rem; }
  /* A 320px phone or the narrow chat list: a smaller raccoon leaves the words their room · 320px telefon ya da dar sohbet listesi: küçülen rakun yazıya yer bırakır */
  @container (max-width: 19rem) {
    .pano:not(.buyuk) { padding-right: 6.25rem; }
    .pano:not(.buyuk) img { right: .5rem; bottom: -1.25rem; width: 5rem; }
    .pano.buyuk { min-height: 11.5rem; }
    .buyuk img { width: 8.75rem; bottom: -.75rem; }
  }
  .adresin { display: flex; align-items: center; gap: 12px; padding: 14px 12px 14px 16px; border-radius: var(--kose-3); background: var(--yuzey-2); }
  .yazi { flex: 1; min-width: 0; display: grid; gap: 4px; font-size: .875rem; line-height: 1.4; color: var(--yazi-2); }
  .yazi strong { font-size: .9375rem; font-weight: 600; color: var(--yazi); overflow-wrap: anywhere; user-select: text; }
  .ay-simge { border-radius: var(--kose-1); }
  .tek { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .davet { padding: 14px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; border-radius: var(--kose-3); background: var(--yuzey-2); }
  .ust { display: flex; align-items: center; gap: 14px; }
  .metin { min-width: 0; display: grid; gap: 2px; }
  .metin strong { font-size: 1.0625rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .metin span { font-size: .875rem; line-height: 1.4; color: var(--yazi-2); overflow-wrap: anywhere; }
  .davet .buton { flex-basis: 6rem; }
  .konu { font-size: .875rem; color: var(--yazi-2); display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  /* The two answers stay together; on a narrow screen they go under the name instead of eating it.
     İki yanıt bir arada kalır; dar ekranda adı yemek yerine altına iner. */
  .ay-yan > .ay-metin.kisi { flex-basis: 7rem; }
  .yanit { display: inline-flex; gap: 8px; }
  .geri-cek:disabled { opacity: .38; }
  .bekliyor { display: inline-flex; align-items: center; gap: 4px; color: var(--bekliyor) !important; }
  .geri-cek { flex: none; min-height: 44px; padding: 0 16px; border-radius: var(--kose-2); background: var(--yuzey-3); font-size: .875rem; font-weight: 600; white-space: nowrap; }
  .isk-av { width: 52px; height: 52px; border-radius: var(--kose-3); flex: none; }
  .isk-metin { flex: 1; min-width: 0; display: grid; gap: 8px; }
  .isk-ad { height: 14px; border-radius: var(--kose-0); }
  .isk-alt { height: 11px; width: 42%; border-radius: var(--kose-0); }
  .isk-dugme { flex: 1 1 7.5rem; height: 44px; border-radius: var(--kose-2); }
</style>
