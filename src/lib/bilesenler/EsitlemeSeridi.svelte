<!--
  The ONE place that says the connection is gone: over the whole window on wide screens (App.svelte), under the header on phones, where only
  one page is on screen. It used to stand in the list, in the room and over the write box at the same time. Calm on purpose: the page's own
  surface, the sleeping raccoon and what happens to the words in the meantime; only a stopped sync or a closed session is red and has a button.
  A drop shorter than a moment is never shown, and coming back is said once before it goes.
  Bağlantının gittiğini söyleyen TEK yer: geniş ekranda bütün pencerenin üstünde (App.svelte), ekranda tek sayfanın olduğu telefonda başlığın
  altında. Eskiden aynı anda listede, odada ve yazma kutusunun üstünde duruyordu. Bilerek sakin: sayfanın kendi yüzeyi, uyuyan rakun ve bu arada
  yazılanlara ne olacağı; yalnızca duran eşitleme ya da kapanan oturum kırmızıdır ve düğme taşır. Bir andan kısa kopma hiç gösterilmez,
  bağlantının döndüğü de gitmeden önce bir kez söylenir.
-->
<script lang="ts">
  import { untrack } from "svelte";
  import { odalar } from "../durum/odalar.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { t } from "../i18n";
  import { perdeCik, perdeGir } from "../gecis";
  import Ikon from "./Ikon.svelte";
  import Maskot from "./Maskot.svelte";

  let { genis = false }: { /** Across the top of a wide window · Geniş pencerenin üstünde, boydan boya */ genis?: boolean } = $props();

  type Hal = "yok" | "kopuk" | "baglaniyor" | "dondu" | "hata" | "kapali";
  // Without a list the empty page itself says it is offline; the normal start-up says nothing · Liste yokken çevrimdışı olduğunu boş sayfa söyler; olağan açılış bir şey söylemez
  const olan = $derived.by<Hal>(() => {
    const d = odalar.esitleme.durum;
    if (d === "oturum_kapali") return "kapali";
    if (!odalar.ilkListeGeldi) return "yok";
    return d === "hata" ? "hata" : d === "cevrimdisi" ? "kopuk" : d === "basliyor" ? "baglaniyor" : "yok";
  });
  let hal = $state<Hal>("yok");
  $effect(() => {
    const yeni = olan;
    const eski = untrack(() => hal);
    if (yeni === eski) return;
    if (yeni === "yok") {
      if (eski === "yok") return;
      hal = eski === "kapali" ? "yok" : "dondu";
      const z = setTimeout(() => (hal = "yok"), 1800);
      return () => clearTimeout(z);
    }
    if (yeni === "kapali" || yeni === "hata" || eski !== "yok") return void (hal = yeni);
    const z = setTimeout(() => (hal = yeni), 1500);
    return () => clearTimeout(z);
  });
  const SOZ = {
    kopuk: ["esitleme.kopuk", "esitleme.kopukAlt"], baglaniyor: ["esitleme.baglaniyor", "esitleme.kopukAlt"], dondu: ["esitleme.dondu", ""],
    hata: ["esitleme.durdu", ""], kapali: ["esitleme.oturumKapali", ""],
  } as const;
  const soz = $derived(hal === "yok" ? null : SOZ[hal]);
</script>

{#if soz}
  <div class="baglanti" class:genis class:kotu={hal === "hata" || hal === "kapali"} role="status" in:perdeGir out:perdeCik>
    <span class="yuz">
      {#if hal === "kopuk" || hal === "baglaniyor"}<Maskot poz="uyku" boyut={32} />{:else if hal === "kapali"}<Maskot poz="kilit" boyut={32} />{:else}<Ikon ad={hal === "dondu" ? "onay" : "uyari"} boyut={20} />{/if}
    </span>
    <span class="metin"><strong>{t(soz[0])}</strong>{#if soz[1]}<span>{t(soz[1])}</span>{/if}</span>
    {#if hal === "hata"}<button type="button" onclick={() => void odalar.baslat()}>{t("eylem.tekrarDene")}</button>{/if}
    {#if hal === "kapali"}<button type="button" disabled={oturum.mesgul} onclick={() => void oturum.cikis()}>{t("esitleme.yenidenGir")}</button>{/if}
  </div>
{/if}

<style>
  .baglanti {
    min-height: 48px; display: flex; align-items: center; gap: .625rem; margin-top: 6px; padding: 0 .25rem 0 .625rem; border-radius: var(--kose-3);
    background: var(--panel-zemin); -webkit-backdrop-filter: var(--bulanik, none); backdrop-filter: var(--bulanik, none); border: 1px solid var(--kenar-ince); color: var(--yazi); font-size: .875rem;
  }
  .yuz { flex: none; width: 32px; display: grid; place-items: center; color: var(--cozum); }
  .metin { flex: 1; min-width: 0; display: grid; line-height: 1.3; padding-block: .375rem; }
  strong { font-weight: 600; }
  .metin span { font-size: .8125rem; color: var(--yazi-2); }
  .kotu :is(.yuz, strong) { color: var(--hata); }
  button { flex: none; min-height: 44px; padding: 0 .75rem; border-radius: var(--kose-2); color: var(--vurgu); font-weight: 600; }
  @media (hover: hover) { button:hover { background: var(--uzerine); } }
  button:active { background: var(--basili); }
  /* One quiet line in the middle · Ortada sessiz tek satır */
  .genis { flex: none; min-height: 40px; justify-content: center; margin: 0; padding: 0 1rem; border: 0; border-bottom: 1px solid var(--kenar-ince); border-radius: 0; background: var(--yuzey-1); }
  .genis .metin { flex: 0 1 auto; display: flex; flex-wrap: wrap; align-items: baseline; column-gap: .625rem; }
  .genis button { min-height: 36px; }
</style>
