<!--
  Takes the open room to the search result that was tapped (`atlama.hedef`), as soon as the room has its first messages. No UI of its own: the
  search bar is OdaIciArama.svelte. Mount it once per open room.
  Dokunulan arama sonucuna (`atlama.hedef`), oda ilk mesajlarını alır almaz götürür. Kendi arayüzü yok: arama çubuğu OdaIciArama.svelte. Açık oda
  başına bir kez koy.
-->
<script lang="ts">
  import { zaman } from "../durum/zaman.svelte";
  import { mesajaGit } from "./atla";
  import { atlama } from "./durum.svelte";

  let { odaId }: { odaId: string } = $props();

  $effect(() => {
    const h = atlama.hedef;
    if (!h || h.odaId !== odaId || !zaman.bilgi || zaman.yukleniyor || zaman.onbellekten) return;
    atlama.hedef = null;
    void mesajaGit(odaId, h.olayId);
  });
</script>
