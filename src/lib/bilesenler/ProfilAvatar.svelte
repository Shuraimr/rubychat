<!--
  A profile or room picture that can be looked at: tap / click opens it in the full-screen photo viewer, like any photo in a chat.
  Without a picture it is the normal letter avatar and is not a button.
  Bakılabilen profil ya da oda resmi: dokununca / tıklayınca, sohbetteki her fotoğraf gibi tam ekran görüntüleyicide açılır.
  Resim yoksa normal harf avatarıdır ve düğme değildir.
-->
<script lang="ts">
  import { t } from "../i18n";
  import { gorselUrl } from "../medya";
  import Goruntuleyici from "../medya/Goruntuleyici.svelte";
  import Avatar from "./Avatar.svelte";

  let { harf, mxc, anahtar, ad = "", boyut = 72 }: { harf: string; mxc: string | null; anahtar?: string; ad?: string; boyut?: number } = $props();

  let acik = $state(false);
  // Whole, not cropped to a square, and as large as the backend gives. · Kareye kırpılmadan, bütün hâliyle ve arka ucun verdiği en büyük boyda.
  const url = $derived(gorselUrl(mxc, 512));
</script>

{#if url}
  <button type="button" class="profil-avatar" aria-label={t("profil.buyut")} onclick={() => (acik = true)}>
    <Avatar {harf} {mxc} {boyut} {anahtar} />
  </button>
  {#if acik}
    <Goruntuleyici baslangicId={url} resim={{ url, kucukUrl: null, ad }} onkapat={() => (acik = false)} />
  {/if}
{:else}
  <Avatar {harf} {mxc} {boyut} {anahtar} />
{/if}

<style>
  .profil-avatar { flex: none; display: block; padding: 0; border-radius: 16px; cursor: zoom-in; }
  .profil-avatar:focus-visible { outline: 2px solid var(--vurgu); outline-offset: 2px; }
</style>
