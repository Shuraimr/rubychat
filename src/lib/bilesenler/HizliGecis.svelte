<!--
  Card of the held dock buttons (see durum/hizliGecis.svelte.ts). "Ara": the most recent chats in ONE column, the newest beside the finger
  (at the bottom when the card opens upwards), and, where the dock search exists and there is room, the last searches at the far end. "Profil": the settings opened most. The finger that opened it slides over the items and picks by lifting.
  Basılı tutulan dock düğmelerinin kartı (bkz. durum/hizliGecis.svelte.ts). "Ara": son sohbetler TEK sütunda, en yenisi parmağın dibinde
  (kart yukarı açılınca en altta); dock araması olan yerde, yer kalırsa, uzak uçta son aramalar. "Profil": en çok açılan ayarlar. Kartı açan parmak öğelerin üstünde kayar, kaldırınca seçer.
-->
<script lang="ts">
  import { untrack } from "svelte";
  import type { OdaOzeti } from "../api/tipler";
  import { gezinme, type BenAlt } from "../durum/gezinme.svelte";
  import { hizli } from "../durum/hizliGecis.svelte";
  import { kabuk } from "../durum/kabuk.svelte";
  import { odalar } from "../durum/odalar.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { sifreleme } from "../durum/sifreleme.svelte";
  import { sonAramalariOku } from "../durum/sonAramalar";
  import { sureMs } from "../hareket";
  import { t, type Anahtar } from "../i18n";
  import Avatar from "./Avatar.svelte";
  import { sohbetRenk } from "../kisiRenk";
  import Ikon, { type IkonAdi } from "./Ikon.svelte";
  import OkunmamisRozeti from "./OkunmamisRozeti.svelte";

  // Keep rows mounted only while open (and during the short close fade) so idle chat updates never re-render a hidden popup.
  // Satırları yalnızca açıkken (ve kısa kapanış solması boyunca) bağlı tut; gizli menü boşta güncellenmesin.
  let icerikGorunur = $state(false);
  let aramalar = $state<string[]>([]);
  // Taken once per opening: a message arriving meanwhile must not move the rows under the finger. Newest first by time alone, pinned or not.
  // Her açılışta bir kez alınır: o sırada gelen mesaj satırları parmağın altından kaydırmamalı. Sabitli olsun olmasın yalnızca zamana göre.
  let sohbetler = $state.raw<OdaOzeti[]>([]);
  function doldur() {
    if (hizli.tur !== "ara") return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const y = hizli.yer;
    // As many rows as fit without scrolling, because the finger that slides cannot scroll · Kaydırmadan sığan kadar satır; kayan parmak listeyi kaydıramaz
    const yer = (hizli.asagi && y.sol === null ? innerHeight - y.alt : y.sol === null ? y.ust : y.alt) - 24 - 16 - 2.25 * rem;
    const sigan = Math.max(1, Math.floor(yer / (3.25 * rem + 2)));
    sohbetler = odalar.liste
      .filter((o) => !o.davet && !o.alan && o.id !== gezinme.acikOdaId)
      .sort((a, b) => (b.sonZaman ?? 0) - (a.sonZaman ?? 0))
      .slice(0, Math.min(7, sigan));
    const kalan = Math.floor((yer - 2.25 * rem) / (3.25 * rem + 2)) - sohbetler.length;
    aramalar = kabuk.aramaAc && kalan > 0 ? sonAramalariOku().slice(0, Math.min(3, kalan)) : [];
  }
  $effect(() => {
    if (hizli.acik) {
      untrack(doldur);
      icerikGorunur = true;
      return;
    }
    if (!icerikGorunur) return;
    const ms = sureMs("--sure-cikis");
    if (ms <= 0) {
      icerikGorunur = false;
      return;
    }
    const z = setTimeout(() => (icerikGorunur = false), ms + 20);
    return () => clearTimeout(z);
  });

  // Upwards the newest is last, i.e. lowest and nearest · Yukarı açılınca en yeni sondadır; yani en altta ve en yakında
  const yukari = $derived(!hizli.asagi || hizli.yer.sol !== null);
  const dizi = $derived(yukari ? [...sohbetler].reverse() : sohbetler);
  const ad = $derived(oturum.profil?.ad ?? oturum.ben?.kullaniciId ?? "");
  const AYARLAR: { alt: BenAlt; ikon: IkonAdi; ad: Anahtar }[] = [
    { alt: "gorunum", ikon: "palet", ad: "gorunum.baslik" },
    { alt: "bildirimler", ikon: "zil", ad: "ayar.bildirimler" },
    { alt: "sohbet", ikon: "sohbet", ad: "ayar.sohbet" },
    { alt: "guvenlik", ikon: "kalkan", ad: "guvenlik.baslik" },
  ];
  const konum = $derived.by(() => {
    const y = hizli.yer;
    if (y.sol !== null) return hizli.tur === "ara" ? `left:${y.sol}px;bottom:max(12px, calc(100% - ${y.alt}px))` : `left:${y.sol}px;top:50%;translate:0 -50%`;
    // Never past the left edge · Sol kenarı asla aşmaz
    return `right:max(12px, min(${y.sag}px, calc(100vw - 12px - var(--en))));${hizli.asagi ? `top:${y.alt + 8}px` : `bottom:calc(100% - ${y.ust - 12}px)`}`;
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="perde" class:acik={hizli.acik} class:bekler={hizli.basili} onclick={() => hizli.kapat()}></div>
<div class="kart acilir {hizli.tur}" class:acik={hizli.acik} class:asagi={hizli.asagi} inert={!hizli.acik} data-hizli-kart role="menu" aria-label={t(hizli.tur === "profil" ? "profil.baslik" : "hizli.son")} style={konum}>
  {#if icerikGorunur && hizli.tur === "profil"}
    <button class="satir kimlik" class:secili={hizli.secili === "ayar:profil"} role="menuitem" data-hizli="ayar:profil" data-bas="yok" onclick={() => hizli.git("ayar:profil")}>
      <Avatar harf={ad.replace(/^@/, "").charAt(0).toUpperCase() || "#"} mxc={oturum.profil?.avatarMxc ?? null} boyut={44} />
      <span class="metin"><strong>{ad}</strong>{#if oturum.profil?.ad}<span>{oturum.ben?.kullaniciId}</span>{/if}</span>
    </button>
    {#each AYARLAR as a (a.alt)}
      <button class="satir" class:secili={hizli.secili === `ayar:${a.alt}`} role="menuitem" data-hizli="ayar:{a.alt}" data-bas="yok" onclick={() => hizli.git(`ayar:${a.alt}`)}>
        <Ikon ad={a.ikon} boyut={22} /><span class="ad">{t(a.ad)}</span>
        {#if a.alt === "guvenlik" && sifreleme.noktaVar}<span class="nokta" aria-hidden="true"></span>{/if}
      </button>
    {/each}
  {:else if icerikGorunur}
    {#snippet aramaSatirlari()}
      <p class="baslik">{t("sohbetler.sonAramalar")}</p>
      {#each aramalar as s (s)}
        <button class="satir" class:secili={hizli.secili === `ara:${s}`} role="menuitem" data-hizli="ara:{s}" data-bas="yok" onclick={() => hizli.git(`ara:${s}`)}><Ikon ad="saat" boyut={20} /><span class="ad">{s}</span></button>
      {/each}
    {/snippet}
    {#if yukari && aramalar.length > 0}{@render aramaSatirlari()}{/if}
    <p class="baslik">{t(sohbetler.length === 0 ? "hizli.bos" : "hizli.son")}</p>
    {#each dizi as o (o.id)}
      <button class="satir sohbet" class:secili={hizli.secili === `oda:${o.id}`} role="menuitem" data-hizli="oda:{o.id}" data-bas="yok" onclick={() => hizli.git(`oda:${o.id}`)}>
        <span class="resim"><Avatar harf={o.avatarHarf} mxc={o.avatarMxc} boyut={40} anahtar={sohbetRenk(o)} /><span class="sayi"><OkunmamisRozeti oda={o} /></span></span>
        <span class="ad">{o.ad}</span>
      </button>
    {/each}
    {#if !yukari && aramalar.length > 0}{@render aramaSatirlari()}{/if}
  {/if}
</div>

<style>
  .perde { position: fixed; inset: 0; z-index: 44; contain: layout style; background: color-mix(in srgb, var(--zemin) 50%, transparent); opacity: 0; visibility: hidden; transition: opacity var(--sure-cikis) linear, visibility 0s var(--sure-cikis); }
  .perde.acik { opacity: 1; visibility: visible; transition: opacity var(--sure-orta) linear; }
  .perde.bekler { pointer-events: none; }
  .kart { position: fixed; z-index: 45; width: var(--en); max-height: min(70vh, calc(var(--gorunen-yukseklik, 100vh) - 24px)); overflow-y: auto; scrollbar-width: none; padding: 8px; border-radius: 1rem; transform-origin: 85% 100%; display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; touch-action: none; }
  .kart.ara { --en: min(17rem, calc(100vw - 24px)); }
  .kart.profil { --en: min(16.5rem, calc(100vw - 24px)); }
  .kart.asagi { transform-origin: 85% 0; }
  .baslik { padding: .5rem .75rem .25rem; font-size: .8125rem; font-weight: 600; color: var(--yazi-2); }
  .satir { min-height: 3.25rem; padding: .375rem .875rem; display: flex; align-items: center; gap: .875rem; border-radius: .75rem; text-align: left; color: var(--yazi); }
  .satir :global(svg) { flex: none; color: var(--yazi-2); }
  .ad { flex: 1; min-width: 0; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kimlik { padding: .5rem; margin-bottom: 4px; }
  .metin { min-width: 0; display: grid; gap: 1px; }
  .metin > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .metin strong { font-weight: 600; }
  .metin span { font-size: .8125rem; color: var(--yazi-2); }
  .nokta { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--bekliyor); }
  .sohbet { padding-inline: .5rem .875rem; }
  .resim { position: relative; display: inline-flex; }
  .sayi { position: absolute; right: -6px; top: -5px; display: inline-flex; }
  .secili, .satir:active { background: var(--ton); color: var(--ton-ustu); }
  .secili :global(svg), .secili .metin span { color: var(--ton-ustu); }
  @media (hover: hover) { .satir:not(.secili):hover { background: var(--uzerine); } }
</style>
