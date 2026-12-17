<!--
  A profile picture that can be looked at: tap / click grows it in place to the full width of its card (and back). It stays inside the
  card instead of opening a viewer on top, so nothing covers anything and the card's own close / back still work.
  Without a picture it is the normal letter avatar and is not a button.
  Bakılabilen profil fotoğrafı: dokununca / tıklayınca yerinde kartının tam genişliğine büyür (ve geri döner). Üstte bir görüntüleyici
  açmak yerine kartın içinde kalır; böylece hiçbir şey bir şeyi örtmez, kartın kendi kapat / geri düğmeleri çalışmaya devam eder.
  Fotoğraf yoksa normal harf avatarıdır ve düğme değildir.
-->
<script lang="ts">
  import { t } from "../i18n";
  import { avatarUrl } from "../medya";
  import Avatar from "./Avatar.svelte";

  let { harf, mxc, anahtar, boyut = 72 }: { harf: string; mxc: string | null; anahtar?: string; boyut?: number } = $props();

  let buyuk = $state(false);
  // The largest thumbnail the backend makes (512 px); the small avatar's own request stays tiny. · Arka ucun yaptığı en büyük küçük resim (512 px); küçük avatarın kendi isteği küçük kalır.
  const buyukUrl = $derived(avatarUrl(mxc, 256));
</script>

{#if mxc && buyukUrl}
  <button type="button" class="profil-avatar" class:buyuk aria-expanded={buyuk} aria-label={t(buyuk ? "profil.kucult" : "profil.buyut")} onclick={() => (buyuk = !buyuk)}>
    {#if buyuk}
      <img src={buyukUrl} alt="" decoding="async" />
    {:else}
      <Avatar {harf} {mxc} {boyut} {anahtar} />
    {/if}
  </button>
{:else}
  <Avatar {harf} {mxc} {boyut} {anahtar} />
{/if}

<style>
  .profil-avatar { flex: none; display: block; padding: 0; border-radius: 16px; cursor: zoom-in; }
  .profil-avatar.buyuk { width: 100%; cursor: zoom-out; }
  .profil-avatar:focus-visible { outline: 2px solid var(--vurgu); outline-offset: 2px; }
  /* Square like the avatar, grows from the same corner radius; one short fade so it does not pop. */
  /* Avatar gibi kare, aynı köşe yarıçapından büyür; birden belirmesin diye tek kısa solma. */
  img { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 16px; background: var(--yuzey-2); animation: belir var(--sure-orta) var(--egri-ac) both; }
  @keyframes belir { from { opacity: 0; transform: scale(.96); } }
</style>
