<!--
  "Mesajı şikâyet et": says who sees the report, takes a reason, and can block the writer in the same step. In an encrypted room the
  administrators cannot read the message, so the text says so and the reason carries the report.
  "Mesajı şikâyet et": şikâyeti kimin göreceğini söyler, nedeni alır ve yazanı aynı adımda engelleyebilir. Şifreli odada yöneticiler
  mesajı okuyamaz; metin bunu söyler, şikâyeti neden taşır.
-->
<script lang="ts">
  import { kullaniciEngelle, mesajSikayet } from "../api/komutlar";
  import type { ZamanOgesi } from "../api/tipler";
  import { bildirim } from "../durum/bildirim.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { zaman } from "../durum/zaman.svelte";
  import { t } from "../i18n";
  import { hataBildir } from "../mesaj/eylemler";
  import AltSayfa from "./AltSayfa.svelte";
  import Anahtar from "./Anahtar.svelte";

  let {
    odaId,
    oge,
    sifreli = false,
    capa = null,
    onkapat,
  }: { odaId: string; oge: ZamanOgesi; sifreli?: boolean; capa?: DOMRect | null; onkapat: () => void } = $props();

  let neden = $state("");
  let engelleDe = $state(false);
  let mesgul = $state(false);
  // The report went out but blocking failed: a second try must not report twice. · Şikâyet gitti ama engelleme olmadı: ikinci deneme iki kez şikâyet etmemeli.
  let gitti = false;
  const sunucu = $derived((oturum.ben?.kullaniciId ?? "").split(":").slice(1).join(":"));

  async function gonder() {
    if (mesgul || !oge.olayId) return;
    mesgul = true;
    try {
      if (!gitti) await mesajSikayet(odaId, oge.olayId, neden.trim() || null);
      gitti = true;
      if (engelleDe) {
        await kullaniciEngelle(oge.gonderen, true);
        zaman.kisiyiUnut(oge.gonderen);
      }
      bildirim.goster(t("sikayet.gonderildi"), 3000, { tur: "tamam" });
      onkapat();
    } catch (e) {
      hataBildir(e);
    } finally {
      mesgul = false;
    }
  }
</script>

<AltSayfa baslik={t("sikayet.baslik")} {capa} {onkapat}>
  <p class="metin">{t(sifreli ? "sikayet.altSifreli" : "sikayet.alt", { sunucu })}</p>
  <div class="alan">
    <label class="etiket" for="sikayet-neden">{t("sikayet.neden")}</label>
    <div class="alan-kutu"><textarea id="sikayet-neden" rows="3" maxlength="500" placeholder={t("sikayet.nedenYer")} bind:value={neden}></textarea></div>
  </div>
  <div class="satir">
    <span>{t("sikayet.engelleDe", { ad: oge.gonderenAd })}</span>
    <Anahtar acik={engelleDe} degis={(v) => (engelleDe = v)} etiket={t("sikayet.engelleDe", { ad: oge.gonderenAd })} />
  </div>
  <div class="form-eylem">
    <button class="buton cizgili" onclick={onkapat} disabled={mesgul}>{t("eylem.iptal")}</button>
    <button class="buton tehlike" onclick={gonder} disabled={mesgul}>{#if mesgul}<span class="yuklenme"></span>{/if}{t("sikayet.gonder")}</button>
  </div>
</AltSayfa>

<style>
  .metin { font-size: .9375rem; line-height: 1.45; color: var(--yazi-2); }
  .satir { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: .9375rem; }
  .satir span { min-width: 0; overflow-wrap: anywhere; }
</style>
