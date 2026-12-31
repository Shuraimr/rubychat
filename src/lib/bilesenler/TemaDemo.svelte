<!--
  A small rubychat wearing a theme that is not installed: the chat list, a conversation, or the empty page with the theme's scenery. Nothing in
  it can be pressed. It takes its values from styles/tokens.css like the app does (`.tema-demo`), with the theme's colours laid over them here only.
  Kurulu olmayan bir temayı giymiş küçük rubychat: sohbet listesi, bir konuşma ya da temanın manzarasıyla boş sayfa. İçindeki hiçbir şeye
  basılmaz. Değerlerini uygulama gibi styles/tokens.css'ten alır (`.tema-demo`); temanın renkleri yalnızca burada onların üstüne konur.
-->
<script lang="ts">
  import type { MagazaTemasi } from "../ayarDosyasi/sema";
  import { temaBolgeleri, temaStili } from "../durum/ayarlar.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { saat } from "../durum/saat.svelte";
  import { t } from "../i18n";
  import { vakit } from "../selam";
  import Ikon from "./Ikon.svelte";
  import Parcaciklar from "./Parcaciklar.svelte";
  import KartManzarasi from "./KartManzarasi.svelte";

  let { tema, bos }: { tema: MagazaTemasi; bos: boolean } = $props();

  const g = $derived(tema.gorunum);
  const odalar = $derived(t("temalar.odalar").split("\n").map((s) => s.split("|")));
  const adlar = $derived(t("temalar.yaziyor").split(" "));
  const ad = $derived(oturum.profil?.ad?.trim() || (oturum.ben?.kullaniciId ?? "").replace(/^@/, "").split(":")[0]);
  const duz = $derived(g.mesajBicimi === "duz");
</script>

{#snippet harf(ad: string, i: number)}<span class="harf avatar" style:background="var(--kisi-{(i % 6) + 1}-zemin)" style:color="var(--kisi-{(i % 6) + 1}-yazi)">{ad.charAt(0).toUpperCase()}</span>{/snippet}

<div class="tema-demo" class:acik={tema.acik} data-kose={g.kose} data-font={g.yaziTipi} data-avatar={tema.tema.tarz.avatar} data-cam={g.cam ? "" : undefined} data-bolge={temaBolgeleri(tema.tema)} style={temaStili(tema)} role="img" aria-label={t("temalar.onizleme", { ad: tema.ad })}>
  {#if tema.tema.renkler["--cubuk"]}<div class="cubuk"><Ikon ad="ara" boyut={16} /><i><Ikon ad="sohbet" boyut={16} /></i><Ikon ad="pusula" boyut={16} /><Ikon ad="zil" boyut={16} /></div>{/if}
  <div class="liste">
    <b class="baslik">{t("gezinme.sohbetler")}</b>
    {#each odalar as [oda, son, n], i (oda)}
      <div class="satir" class:acik-oda={!bos && i === 1}>
        {@render harf(oda, i)}
        <span class="metin"><b>{oda}</b><span class:vurgulu={son.endsWith("…")}>{son}</span></span>
        {#if n}<span class="sayi">{n}</span>{/if}
      </div>
    {/each}
  </div>
  {#if bos}
    <div class="bos">
      <KartManzarasi sayfa rakun sabit manzara={tema.tema.manzara} boy="46cqh" />
      <Parcaciklar p={tema.tema.parcacik} oran={0.5} arkada />
      <b class="sec">{t("oda.sec")}</b>
      <div class="yollar">
        <span><Ikon ad="kalem" boyut={14} />{t("basla.yeni")}</span><span><Ikon ad="ara" boyut={14} />{t("basla.ara")}</span>
        <span class="ek"><Ikon ad="pusula" boyut={14} />{t("ray.kesfet")}</span><span class="ek"><Ikon ad="klavye" boyut={14} />{t("basla.kisayol")}</span>
      </div>
      <div class="konusma"><b>{t(`selam.${vakit(saat.simdi)}`, { ad })}</b><span>{t(`selam.${vakit(saat.simdi)}1`)}</span></div>
    </div>
  {:else}
    <div class="sohbet" class:duz>
      <Parcaciklar p={tema.tema.parcacik} oran={0.5} soluk={duz} />
      <div class="ust">{@render harf(odalar[1][0], 1)}<span class="metin"><b>{odalar[1][0]}</b><span class="vurgulu">{t("temalar.yaziyor")}</span></span></div>
      <div class="akis">
        <div class="mesaj">{@render harf(adlar[0], 4)}<p><b>{adlar[0]}</b>{t("temalar.m1")}</p></div>
        <div class="mesaj ben">{#if duz}{@render harf(ad, 0)}{/if}<p>{#if duz}<b>{ad}</b>{/if}{t("temalar.m2")}</p></div>
        <div class="mesaj">{@render harf(adlar[2], 3)}<p><b>{adlar[2]}</b>{t("temalar.m3")}</p></div>
        <div class="mesaj ben">{#if duz}{@render harf(ad, 0)}{/if}<p>{#if duz}<b>{ad}</b>{/if}{tema.ad}</p></div>
        <div class="mesaj ardil"><p>{t("temalar.m4")}</p></div>
      </div>
      <div class="yaz"><span>{t("oda.yazi")}</span><i><Ikon ad="gonder" boyut={14} /></i></div>
    </div>
  {/if}
</div>

<style>
  .tema-demo {
    container: demo / size; display: flex; min-height: 0; overflow: hidden; border: 1px solid var(--kenar); border-radius: var(--kose-4);
    background: var(--zemin); color: var(--yazi); font-family: var(--yazi-tipi); font-size: .8125rem; line-height: 1.35; text-align: start; user-select: none;
  }
  .liste { flex: none; width: min(13rem, 38%); padding: .75rem .375rem; overflow: hidden; background: var(--liste-zemin, var(--zemin)); border-right: 1px solid var(--kenar-ince); }
  .cubuk { flex: none; width: 2.5rem; padding: .75rem 0; display: flex; flex-direction: column; align-items: center; gap: .875rem; background: var(--cubuk); color: var(--cubuk-yazi); }
  .cubuk i { padding: .375rem; margin: -.375rem; display: grid; border-radius: var(--kose-1); background: color-mix(in srgb, var(--cubuk-yazi) 20%, var(--cubuk)); }
  .baslik { display: block; padding: 0 .5rem .5rem; font-family: var(--baslik-tipi); font-size: 1.0625rem; }
  .satir { display: flex; align-items: center; gap: .5rem; padding: .5rem; border-radius: var(--kose-1); }
  .acik-oda { background: var(--yuzey-ust); }
  .harf { flex: none; width: 2rem; height: 2rem; display: grid; place-items: center; border-radius: var(--avatar-kose, var(--kose-1)); font-weight: 600; }
  .metin { flex: 1; min-width: 0; display: grid; }
  .metin > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  b { font-weight: 600; }
  .metin span { font-size: .6875rem; color: var(--yazi-2); }
  .metin .vurgulu { color: var(--vurgu); }
  .sayi { flex: none; min-width: 1.125rem; padding: 0 .3rem; border-radius: var(--kose-3); background: var(--vurgu); color: var(--vurgu-ustu); font-size: .6875rem; font-weight: 700; line-height: 1.125rem; text-align: center; }

  .sohbet { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .ust, .akis, .yaz { position: relative; }
  .ust { flex: none; display: flex; align-items: center; gap: .625rem; padding: .5rem .875rem; background: var(--yuzey-1); }
  .ust b { font-size: .875rem; }
  .akis { flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column; gap: .625rem; padding: .875rem; }
  .mesaj { display: flex; gap: .5rem; max-width: min(17rem, 88%); }
  .mesaj .harf { width: 1.75rem; height: 1.75rem; }
  .mesaj p { min-width: 0; padding: .4375rem .6875rem; border-radius: calc(.8rem * var(--kose-oran)); background: var(--gelen-dolgu); }
  .mesaj p b { display: block; font-size: .6875rem; color: var(--vurgu); }
  .ben { align-self: flex-end; }
  .ben p { background: var(--giden-dolgu); color: var(--giden-yazi, var(--yazi)); }
  .ardil { padding-left: 2.25rem; }
  .duz .mesaj { align-self: stretch; max-width: none; }
  .duz .mesaj p { padding: 0; background: none; color: var(--yazi); }
  .yaz { flex: none; display: flex; align-items: center; margin: 0 .875rem .875rem; padding: .375rem .375rem .375rem .875rem; border-radius: var(--kose-2); background: var(--yuzey-ust); color: var(--yazi-2); }
  .yaz span { flex: 1; }
  .yaz i { width: 1.75rem; height: 1.75rem; display: grid; place-items: center; border-radius: var(--kose-1); background: var(--vurgu); color: var(--vurgu-ustu); }

  .bos { position: relative; isolation: isolate; flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: .75rem; padding: 9cqh 1rem 0; }
  .sec { font-size: 1rem; }
  .yollar { width: min(20rem, 100%); display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; }
  .yollar span { display: flex; align-items: center; gap: .5rem; padding: .5rem .625rem; border-radius: var(--kose-1); background: var(--yuzey-2); font-size: .75rem; font-weight: 600; }
  .yollar :global(svg) { flex: none; color: var(--vurgu); }
  .konusma { position: absolute; bottom: calc(46cqh * .63 + .5rem); left: 30%; max-width: 62%; display: grid; padding: .5rem .75rem; border-radius: var(--kose-2) var(--kose-2) var(--kose-2) .25rem; background: var(--yuzey-2); }
  .konusma b { font-family: var(--baslik-tipi); }
  .konusma span { font-size: .6875rem; color: var(--yazi-2); }

  /* As narrow as a phone it shows what a phone shows: one page at a time · Telefon kadar darken telefonun gösterdiğini gösterir: bir seferde tek sayfa */
  @container demo (max-width: 27rem) { .liste, .cubuk { display: none; } }
  @container demo (max-height: 21rem) { .ek, .ardil { display: none; } }
  @container demo (max-height: 20rem) { .yollar { display: none; } }
</style>
