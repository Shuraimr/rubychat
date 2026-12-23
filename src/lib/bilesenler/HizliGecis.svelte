<!--
  Card of the held dock buttons (see durum/hizliGecis.svelte.ts). "Ara": the faces of the pinned or most recent chats and, where the dock
  search exists, the last searches. "Profil": the settings opened most. The finger that opened it slides over the items and picks by lifting.
  Basılı tutulan dock düğmelerinin kartı (bkz. durum/hizliGecis.svelte.ts). "Ara": sabitli ya da en yeni sohbetlerin yüzleri ve dock araması
  olan yerde son aramalar. "Profil": en çok açılan ayarlar. Kartı açan parmak öğelerin üstünde kayar, kaldırınca seçer.
-->
<script lang="ts">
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
  $effect(() => {
    if (hizli.acik) {
      aramalar = kabuk.aramaAc ? sonAramalariOku().slice(0, 3) : [];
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

  const sohbetler = $derived(icerikGorunur && hizli.tur === "ara" ? odalar.hizli : []);
  const sabitVar = $derived(sohbetler.some((o) => o.sabit));
  const ad = $derived(oturum.profil?.ad ?? oturum.ben?.kullaniciId ?? "");
  const AYARLAR: { alt: BenAlt; ikon: IkonAdi; ad: Anahtar }[] = [
    { alt: "gorunum", ikon: "palet", ad: "gorunum.baslik" },
    { alt: "bildirimler", ikon: "zil", ad: "ayar.bildirimler" },
    { alt: "sohbet", ikon: "sohbet", ad: "ayar.sohbet" },
    { alt: "guvenlik", ikon: "kalkan", ad: "guvenlik.baslik" },
  ];
  const konum = $derived.by(() => {
    const y = hizli.yer;
    if (y.sol !== null) return `left:${y.sol}px;top:50%;translate:0 -50%`;
    // Never past the left edge · Sol kenarı asla aşmaz
    return `right:max(12px, min(${y.sag}px, calc(100vw - 12px - var(--en))));${hizli.asagi ? `top:${y.alt + 8}px` : `bottom:calc(100% - ${y.ust - 12}px)`}`;
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="perde" class:acik={hizli.acik} class:bekler={hizli.basili} onclick={() => hizli.kapat()}></div>
<div class="kart acilir {hizli.tur}" class:acik={hizli.acik} class:asagi={hizli.asagi} inert={!hizli.acik} role="menu" aria-label={t(hizli.tur === "profil" ? "profil.baslik" : "hizli.baslik")} style={konum}>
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
    {#if aramalar.length > 0}
      <p class="baslik">{t("sohbetler.sonAramalar")}</p>
      {#each aramalar as s (s)}
        <button class="satir" class:secili={hizli.secili === `ara:${s}`} role="menuitem" data-hizli="ara:{s}" data-bas="yok" onclick={() => hizli.git(`ara:${s}`)}><Ikon ad="saat" boyut={20} /><span class="ad">{s}</span></button>
      {/each}
    {/if}
    <p class="baslik">{t(sohbetler.length === 0 ? "hizli.bos" : sabitVar ? "hizli.baslik" : "hizli.son")}</p>
    <div class="yuzler">
      {#each sohbetler as o (o.id)}
        <button class="yuz" class:secili={hizli.secili === `oda:${o.id}`} class:burada={gezinme.acikOdaId === o.id} role="menuitem" data-hizli="oda:{o.id}" data-bas="yok" onclick={() => hizli.git(`oda:${o.id}`)}>
          <span class="resim"><Avatar harf={o.avatarHarf} mxc={o.avatarMxc} boyut={52} anahtar={sohbetRenk(o)} /><span class="sayi"><OkunmamisRozeti oda={o} /></span></span>
          <span class="yuz-ad">{o.ad}</span>
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .perde { position: fixed; inset: 0; z-index: 44; contain: layout style; background: color-mix(in srgb, var(--zemin) 50%, transparent); opacity: 0; visibility: hidden; transition: opacity var(--sure-cikis) linear, visibility 0s var(--sure-cikis); }
  .perde.acik { opacity: 1; visibility: visible; transition: opacity var(--sure-orta) linear; }
  .perde.bekler { pointer-events: none; }
  .kart { position: fixed; z-index: 45; width: var(--en); max-height: min(70vh, calc(var(--gorunen-yukseklik, 100vh) - 24px)); overflow-y: auto; scrollbar-width: none; padding: 8px; border-radius: 1.75rem; transform-origin: 85% 100%; display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; touch-action: none; }
  .kart.ara { --en: min(22rem, calc(100vw - 24px)); }
  .kart.profil { --en: min(16.5rem, calc(100vw - 24px)); }
  .kart.asagi { transform-origin: 85% 0; }
  .baslik { padding: .5rem .75rem .25rem; font-size: .8125rem; font-weight: 600; color: var(--yazi-2); }
  .satir { min-height: 3.25rem; padding: .375rem .875rem; display: flex; align-items: center; gap: .875rem; border-radius: 1.25rem; text-align: left; color: var(--yazi); }
  .satir :global(svg) { flex: none; color: var(--yazi-2); }
  .ad { flex: 1; min-width: 0; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kimlik { padding: .5rem; margin-bottom: 4px; }
  .metin { min-width: 0; display: grid; gap: 1px; }
  .metin > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .metin strong { font-weight: 600; }
  .metin span { font-size: .8125rem; color: var(--yazi-2); }
  .nokta { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--bekliyor); }
  .yuzler { display: grid; grid-template-columns: repeat(auto-fill, minmax(4.5rem, 1fr)); gap: 2px; }
  .yuz { min-width: 0; padding: .5rem .25rem; display: grid; justify-items: center; gap: .375rem; border-radius: 1.25rem; color: var(--yazi); }
  .resim { position: relative; display: inline-flex; }
  .sayi { position: absolute; right: -6px; top: -5px; display: inline-flex; }
  .yuz-ad { max-width: 100%; font-size: .75rem; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .burada .yuz-ad { color: var(--vurgu); }
  .secili, .satir:active, .yuz:active { background: var(--ton); color: var(--ton-ustu); }
  .secili :global(svg), .secili .metin span, .secili .yuz-ad { color: var(--ton-ustu); }
  @media (hover: hover) { :is(.satir, .yuz):not(.secili):hover { background: var(--yuzey-3); } }
</style>
