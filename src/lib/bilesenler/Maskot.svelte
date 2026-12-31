<!--
  The raccoon of empty, waiting and failed screens: the portrait of the scenery's own raccoon (RakunYuzu). The sticker-like pictures that stood here
  before did not go with the scenery (user, 2026-12-27 and 2026-12-31). `poz` picks what it does. Static on purpose: resting screens cost no frames.
  Boş, bekleyen ve hata veren ekranların rakunu: manzaradaki rakunun portresi (RakunYuzu). Burada eskiden duran çıkartma gibi resimler manzaraya
  uymuyordu (kullanıcı, 2026-12-27 ve 2026-12-31). `poz` ne yaptığını seçer. Bilerek durağan: dinlenen ekranlar kare harcamaz.
-->
<script lang="ts" module>
  export type MaskotPozu = "selam" | "arama" | "hata" | "uyku" | "kilit" | "yukleniyor";
</script>

<script lang="ts">
  import RakunYuzu from "./RakunYuzu.svelte";

  let { poz, boyut = 120 }: { poz: MaskotPozu; boyut?: number } = $props();
</script>

<RakunYuzu {poz} {boyut} />
