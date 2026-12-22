<!--
  "Bu mesaj silinsin mi?" confirm sheet. Deleting is not undoable, so it asks once: Vazgeç / Sil (red). The deletion itself is the
  parent's job (`onay`).
  "Bu mesaj silinsin mi?" onay sayfası. Silme geri alınamaz, bu yüzden bir kez sorar: Vazgeç / Sil (kırmızı). Silmenin kendisi üst bileşenin
  işidir (`onay`).
-->
<script lang="ts">
  import { gezinme } from "../durum/gezinme.svelte";
  import { t } from "../i18n";
  import AltSayfa from "./AltSayfa.svelte";
  import Ikon from "./Ikon.svelte";

  let {
    baskasininki = false,
    baslik,
    metin,
    uyari,
    eylem,
    tehlike = true,
    onay,
    onkapat,
  }: {
    baskasininki?: boolean;
    /** Optional override title (defaults to message deletion) · İsteğe bağlı özel başlık (varsayılan: mesaj silme) */
    baslik?: string;
    /** Optional override body text · İsteğe bağlı özel açıklama metni */
    metin?: string;
    /** What this would cost, said apart from the question · Bunun neye mal olacağı, sorudan ayrı söylenir */
    uyari?: string;
    /** Optional override confirm button label · İsteğe bağlı özel onay düğmesi etiketi */
    eylem?: string;
    /** Red destructive button (default true) vs primary accent button · Kırmızı yıkıcı düğme (varsayılan true) ya da birincil vurgu düğmesi */
    tehlike?: boolean;
    onay: () => void;
    onkapat: () => void;
  } = $props();
</script>

<AltSayfa baslik={baslik ?? t("sil.baslik")} {onkapat}>
  <p class="metin">{metin ?? (baskasininki ? t("sil.baskasi") : t("sil.alt"))}</p>
  {#if uyari}<p class="uyari"><Ikon ad="uyari" boyut={18} /><span>{uyari}</span></p>{/if}
  <div class="form-eylem">
    <button class="buton cizgili" onclick={onkapat}>{t("eylem.iptal")}</button>
    <button class="buton" class:tehlike class:birincil={!tehlike} onclick={() => { onay(); onkapat(); }}>{eylem ?? t("sil.sil")}</button>
  </div>
</AltSayfa>

<style>
  .metin { font-size: .9375rem; color: var(--yazi-2); }
  .uyari { display: flex; align-items: flex-start; gap: 8px; font-size: .9375rem; line-height: 1.45; }
  .uyari > :global(svg) { flex: none; margin-top: 2px; color: var(--bekliyor); }
</style>
