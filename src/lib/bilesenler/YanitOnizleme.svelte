<!--
  The strip above the composer while replying ("<ad> kişisine yanıt") or editing ("Mesajı düzenle"): a short preview of the message and a ✕
  that cancels the mode. Pure presentation: the composer owns the state (durum/yazma.svelte.ts).
  Yanıtlarken ("<ad> kişisine yanıt") ya da düzenlerken ("Mesajı düzenle") yazma alanının üstündeki şerit: mesajın kısa önizlemesi ve kipi
  iptal eden ✕. Saf sunum: durum yazma alanında (durum/yazma.svelte.ts).
-->
<script lang="ts">
  import { t } from "../i18n";
  import Ikon from "./Ikon.svelte";

  let { tur, ad = "", metin, iptal }: { tur: "yanit" | "duzenle"; ad?: string; metin: string; iptal: () => void } = $props();
</script>

<div class="serit">
  <span class="cubuk" aria-hidden="true"></span>
  <span class="ikon" aria-hidden="true"><Ikon ad={tur === "yanit" ? "yanitla" : "kalem"} boyut={18} /></span>
  <span class="govde">
    <span class="baslik">{tur === "yanit" ? t("yanit.kisiye", { ad }) : t("duzenle.baslik")}</span>
    <span class="metin">{metin}</span>
  </span>
  <button class="simge-dugme" onclick={iptal} aria-label={t("eylem.iptal")}><Ikon ad="kapat" boyut={20} /></button>
</div>

<style>
  /* A surface of its own: the composer floats, so without one the messages behind show through the words (user, 2026-12-30).
     Kendi yüzeyi var: yazma alanı yüzer; yüzey olmayınca arkadaki mesajlar sözlerin içinden görünüyordu (kullanıcı, 2026-12-30). */
  .serit { display: flex; align-items: center; gap: .5em; margin: 0 var(--serit-yan, .75rem); padding: 0 .125rem 0 .75em; min-height: 3em; border-radius: calc(1em * var(--kose-oran)); background: var(--yuzey-ust); box-shadow: var(--kat-1); animation: serit-gel var(--sure-orta) var(--egri-ac); }
  @keyframes serit-gel { from { opacity: 0; transform: translate3d(0, 8px, 0); } }
  .cubuk { width: 3px; align-self: stretch; margin: 9px 0; border-radius: 2px; background: var(--vurgu); flex: none; }
  .ikon { color: var(--vurgu); flex: none; display: inline-flex; }
  .govde { flex: 1; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); padding-block: .3em; }
  .baslik { font-size: .75em; line-height: 1.35; font-weight: 600; color: var(--vurgu); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .metin { font-size: .875em; line-height: 1.35; color: var(--yazi-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
