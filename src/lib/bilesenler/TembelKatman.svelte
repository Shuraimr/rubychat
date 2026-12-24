<!--
  A lazily loaded layer (src/lib/tembel.ts) that opens on top of the page: sheet, card, panel, viewer. Unlike Tembel.svelte it adds nothing of
  its own, no skeleton and no fade: the layer's own opening motion is the only one, so it looks as if it had always been there.
  `gerek`: for layers that stay mounted and open by themselves. They load when first needed or in the idle preload, whichever comes first.
  Sayfanın üstüne açılan, tembel yüklenen katman (src/lib/tembel.ts): alt sayfa, kart, panel, görüntüleyici. Tembel.svelte'ten farkı,
  kendinden iskelet ya da solma eklememesi: tek hareket katmanın kendi açılışıdır, hep oradaymış gibi görünür.
  `gerek`: takılı duran ve kendi açılan katmanlar için. İlk gerektiğinde ya da boştaki ön yüklemede, hangisi önceyse o zaman yüklenir.
-->
<script lang="ts" generics="A extends TembelAd">
  import type { Component } from "svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { t } from "../i18n";
  import { tembelHazir, tembelYukle, type TembelAd, type TembelOzellik } from "../tembel";

  let { ad, gerek = true, ...ozellikler }: { ad: A; gerek?: boolean } & TembelOzellik<A> = $props();

  $effect(() => {
    if (!gerek || tembelHazir(ad)) return;
    tembelYukle(ad).catch(() => {
      bildirim.goster(t("tembel.hata"), 4000, { tur: "hata" });
      // Closed again, so the next tap tries once more · Yeniden kapanır; sonraki dokunuş bir daha dener
      (ozellikler as { onkapat?: () => void }).onkapat?.();
    });
  });

  // Nothing between the caller's {#if} and the layer but this: a wrapping {#if} would swallow the layer's own opening and closing motion.
  // Çağıranın {#if}'i ile katman arasında yalnızca bu var: araya giren bir {#if} katmanın kendi açılış ve kapanış hareketini yutardı.
  const Katman = $derived(tembelHazir(ad)?.default as Component<Record<string, unknown>> | undefined);
</script>

<Katman {...ozellikler} />
