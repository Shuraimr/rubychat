<!--
  Sheet / popover listing who has read up to a message, with each person's read time carried directly on the timeline item.
  Tapping a person opens their user card. Phone: bottom sheet; desktop: anchored popover beside the trigger.
  Bir mesaja kadar kimlerin okuduğunu, doğrudan zaman çizelgesi öğesinde taşınan okuma saatleriyle birlikte listeleyen sayfa.
  Bir kişiye dokunmak kullanıcı kartını açar. Telefon: alttan sayfa; masaüstü: düğmesinin yanında açılır kart.
-->
<script lang="ts">
  import type { OkuyanKisi } from "../api/tipler";
  import { kullaniciKartiAc } from "../durum/kullaniciKarti.svelte";
  import { artanSinir } from "../ertele.svelte";
  import { t, yerel } from "../i18n";
  import { gunEtiketi, saatYaz } from "../zaman-bicim";
  import AltSayfa from "./AltSayfa.svelte";
  import Avatar from "./Avatar.svelte";

  let {
    kisiler,
    odaId,
    capa = null,
    onkapat,
  }: {
    kisiler: OkuyanKisi[];
    odaId: string;
    capa?: DOMRect | null;
    onkapat: () => void;
  } = $props();

  // Deduplicate and sort newest read receipts first, then alphabetically by display name.
  // Yinelemeleri eler ve en son okuyanları önce, sonra ada göre alfabetik sıralar.
  const liste = $derived.by<OkuyanKisi[]>(() => {
    const harita = new Map<string, OkuyanKisi>();
    for (const k of kisiler) {
      harita.set(k.id, k);
    }
    return [...harita.values()].sort((a, b) => (b.zaman ?? -1) - (a.zaman ?? -1) || a.ad.localeCompare(b.ad, yerel));
  });
  const sinir = artanSinir({ toplam: () => liste.length, ilk: 18, adim: 40, sure: "--sure-sayfa" });
  const gorunen = $derived(liste.slice(0, sinir.deger));

  function okumaZamaniYaz(ms: number | null): string {
    if (!ms) return "";
    const d = new Date(ms);
    const simdi = new Date();
    if (d.toDateString() === simdi.toDateString()) return saatYaz(ms);
    return `${gunEtiketi(ms)} ${saatYaz(ms)}`;
  }
</script>

<AltSayfa baslik={t("okundu.baslik")} {capa} {onkapat}>
  {#if liste.length === 0}
    <p class="bos">{t("okundu.okuyanYok")}</p>
  {:else}
    <div class="liste">
      {#each gorunen as k (k.id)}
        {@const zamanMetni = okumaZamaniYaz(k.zaman)}
        <button type="button" class="kisi" data-dalga onclick={() => kullaniciKartiAc(k.id, odaId, k.ad, k.avatarMxc)}>
          <Avatar harf={k.ad.charAt(0).toUpperCase() || "#"} mxc={k.avatarMxc} boyut={40} anahtar={k.id} />
          <span class="ad">{k.ad}</span>
          {#if zamanMetni}<span class="saat">{zamanMetni}</span>{/if}
        </button>
      {/each}
    </div>
  {/if}
</AltSayfa>

<style>
  .liste { display: grid; gap: 2px; }
  .kisi {
    content-visibility: auto;
    contain-intrinsic-size: auto 52px;
    min-height: 52px;
    width: 100%;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 12px;
    text-align: left;
    border-radius: var(--kose-2);
    padding: 6px 8px;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .kisi:hover { background: var(--uzerine); }
  }
  .kisi:active { background: var(--basili); }
  .ad { flex: 1; min-width: 0; font-size: .9375rem; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .saat { flex: none; font-size: .75rem; color: var(--yazi-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .bos { margin: 0; padding: 12px 4px; font-size: .875rem; color: var(--yazi-2); text-align: center; }
</style>
