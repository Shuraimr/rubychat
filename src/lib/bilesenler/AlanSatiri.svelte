<!--
  One row of the space screens: a joined room / space opens when tapped; a room that is not joined shows its name, topic and member
  count with a "Katıl" button instead (design: same 72px-ish row as the chat list, so spaces feel like the rest of the app).
  When `uzun` is given (space admins), long-press / right-click — and an optional ⋮ button on wide screens — open the management menu.
  Alan ekranlarının bir satırı: katılınmış oda / alan dokununca açılır; katılınmamış oda adını, konusunu ve üye sayısını gösterir ve
  yerine "Katıl" düğmesi çıkar (tasarım: sohbet listesiyle aynı ~72px satır; alanlar uygulamanın gerisi gibi hissettirir).
  `uzun` verilirse (alan yöneticileri), uzun basma / sağ tık ve geniş ekranda isteğe bağlı ⋮ düğmesi yönetim menüsünü açar.
-->
<script lang="ts">
  import type { AlanOgesi } from "../api/tipler";
  import { uzunBasma } from "../dokunma";
  import { girilemez, GIRIS_METNI, odaEylemi } from "../durum/odayaGir.svelte";
  import { t } from "../i18n";
  import Avatar from "./Avatar.svelte";
  import Ikon from "./Ikon.svelte";

  let {
    oge,
    ac,
    katil,
    katiliyor = false,
    uzun,
    menuDugmesi = false,
    turGoster = true,
  }: {
    oge: AlanOgesi;
    /** Tap on the row · Satıra dokunma */
    ac: () => void;
    /** "Katıl" for a room that is not joined · Katılınmamış oda için "Katıl" */
    katil?: () => void;
    katiliyor?: boolean;
    /** Long-press / right-click / ⋮ handler (admins only) · Uzun basma / sağ tık / ⋮ işleyicisi (yalnızca yöneticiler) */
    uzun?: (x: number, y: number) => void;
    /** Show the visible ⋮ button (wide screens, admins only) · Görünür ⋮ düğmesini göster (geniş ekran, yalnızca yönetici) */
    menuDugmesi?: boolean;
    /** Mark spaces with a label. Off in the Spaces list, where every row is one · Alanları etiketle. Her satırın alan olduğu Alanlar listesinde kapalı */
    turGoster?: boolean;
  } = $props();

  const bilgi = $derived(
    [oge.alan && oge.altSayisi > 0 ? t("alanlar.odaSayisi", { n: oge.altSayisi }) : null, oge.uyeSayisi > 0 ? t("oda.uyeler", { n: oge.uyeSayisi }) : null]
      .filter(Boolean)
      .join(" · "),
  );
  const eylem = $derived(odaEylemi({ ...oge, odaId: oge.id, uye: oge.katildi }));
  // Not joined and not a space: the row itself does nothing (only "Katıl" does); sub-spaces can always be opened to look inside.
  // Katılınmamış ve alan değil: satırın kendisi bir şey yapmaz (yalnızca "Katıl" yapar); alt alanlar içine bakmak için hep açılabilir.
  const acilabilir = $derived(eylem === "ac" || oge.alan);

  function menuDugmesindenAc(e: MouseEvent) {
    e.stopPropagation();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    uzun?.(r.right, r.bottom);
  }
</script>

<div class="satir" class:acilabilir class:menulu={!!uzun && menuDugmesi} use:uzunBasma={{ ac: (x, y) => uzun?.(x, y), sure: 350, etkin: !!uzun }}>
  <button type="button" class="govde" data-dalga onclick={ac} disabled={!acilabilir} aria-label={oge.ad}>
    <Avatar harf={oge.avatarHarf} mxc={oge.avatarMxc} boyut={48} anahtar={oge.id} />
    <span class="orta">
      <span class="ust">
        <span class="ad">{oge.ad}</span>
        {#if oge.alan && turGoster}<span class="cip ton">{t("alanlar.alan")}</span>{/if}
      </span>
      {#if oge.konu}<span class="konu">{oge.konu}</span>{/if}
      {#if bilgi}<span class="bilgi">{bilgi}</span>{/if}
    </span>
    {#if acilabilir}<Ikon ad="sagOk" boyut={20} />{/if}
  </button>
  {#if katil && eylem !== "ac"}
    {#if girilemez(eylem)}
      <!-- Nothing to press: say why instead of showing a dead button. · Basılacak bir şey yok: ölü düğme yerine nedenini söyle. -->
      <span class="cip">{t(GIRIS_METNI[eylem])}</span>
    {:else}
      <button type="button" class="buton tonlu kucuk katil" onclick={katil} disabled={katiliyor}>
        {#if katiliyor}<span class="yuklenme"></span>{/if}
        {katiliyor ? t("alanlar.katiliyor") : t(GIRIS_METNI[eylem])}
      </button>
    {/if}
  {/if}
  {#if uzun && menuDugmesi}
    <button type="button" class="simge-dugme menu-dugme" aria-label={t("alanYonet.dahaFazla")} title={t("alanYonet.dahaFazla")} onclick={menuDugmesindenAc}>
      <Ikon ad="ucNokta" boyut={20} />
    </button>
  {/if}
</div>

<style>
  .satir { content-visibility: auto; contain-intrinsic-size: auto var(--liste-satir-boy, 4.5rem); contain: layout style; display: flex; align-items: center; gap: 4px; padding-right: 8px; }
  .satir.menulu { padding-right: 6px; }
  .govde {
    /* The same inset card as a chat row · Sohbet satırıyla aynı içerlek kart */
    margin-left: 8px; border-radius: 12px;
    flex: 1; min-width: 0; min-height: var(--liste-satir-boy, 4.5rem); padding: var(--liste-satir-py, .5rem) .5rem var(--liste-satir-py, .5rem) calc(var(--liste-satir-px, 1rem) - 8px); display: flex; align-items: center; gap: var(--liste-satir-ara, .75rem); text-align: left;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  .govde:focus-visible { outline-offset: -2px; }
  .govde:disabled { cursor: default; }
  @media (hover: hover) { .acilabilir .govde:hover { background: var(--uzerine-zemin); } }
  .acilabilir .govde:active { background: var(--yuzey-2); }
  .govde :global(svg) { color: var(--yazi-2); flex: none; }
  .orta { flex: 1; min-width: 0; display: grid; gap: 2px; }
  .ust { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .ad { font-weight: 600; font-size: 1rem; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  @container (max-width: 18rem) {
    .ad { white-space: normal; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  }
  .konu { font-size: .8125rem; line-height: 1.35; color: var(--yazi-2); display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .bilgi { font-size: .75rem; color: var(--yazi-2); }
  .katil { flex: none; min-width: 72px; }
  .menu-dugme { color: var(--yazi-2); }
</style>
