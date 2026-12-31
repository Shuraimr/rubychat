<!--
  Rounded-square avatar (sized in rem so it grows with the text size / Android font scale; the image request still uses px):
  Rounded-square avatar: the Matrix image (served by the Rust `medya` scheme) with an initial fallback while loading or on error.
  Yuvarlatılmış kare avatar: Matrix resmi (Rust `medya` şemasından gelir); yüklenirken ya da hatada baş harf yedeği.
-->
<script lang="ts">
  import { kisiRenk } from "../kisiRenk";
  import { avatarUrl } from "../medya";

  let {
    harf,
    boyut = 48,
    mxc = null,
    yaricap: ozelYaricap,
    anahtar = null,
  }: { harf: string; boyut?: number; mxc?: string | null; yaricap?: number; anahtar?: string | null } = $props();
  // Radius 12 at 48px, scaled for smaller sizes · 48px'te 12 yarıçap, küçüklerde orantılı
  const yaricap = $derived(ozelYaricap ?? Math.round(boyut / 4));
  // Stable gem colour when an id is given; omit for my own avatar so it stays on --ton/--ton-ustu · Kimlik verilince kararlı taş rengi; kendi avatarımda boş bırakılır, --ton/--ton-ustu kalır
  const renk = $derived(anahtar ? kisiRenk(anahtar) : null);
  const url = $derived(avatarUrl(mxc, boyut));
  let hatali = $state(false);
  // Shown once it is here: a picture on its way (or never coming) drew an empty frame over the letter · Gelince görünür: yoldaki ya da hiç gelmeyecek resim harfin üstüne boş çerçeve çiziyordu
  let geldi = $state(false);
  // A new image gets a fresh chance. · Yeni resim yeni bir şans alır.
  $effect(() => {
    url;
    hatali = false;
    geldi = false;
  });
</script>

<span
  class="avatar"
  style:width="{boyut / 16}rem"
  style:height="{boyut / 16}rem"
  style:border-radius="var(--avatar-kose, calc({yaricap / 16}rem * var(--kose-oran)))"
  style:font-size="{(boyut * 0.42) / 16}rem"
  style:background={renk ? `var(--kisi-${renk}-zemin)` : undefined}
  style:color={renk ? `var(--kisi-${renk}-yazi)` : undefined}
  aria-hidden="true"
>
  {harf}
  {#if url && !hatali}<img src={url} alt="" loading="lazy" draggable="false" class:geldi onload={() => (geldi = true)} onerror={() => (hatali = true)} />{/if}
</span>

<style>
  .avatar {
    flex: none;
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    background: var(--ton);
    color: var(--ton-ustu);
    font-weight: 600;
    font-family: var(--baslik-tipi);
  }
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; background: var(--yuzey-2); opacity: 0; }
  img.geldi { opacity: 1; }
</style>
