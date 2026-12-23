<!--
  "Join by address": an address, a room id or a pasted link. It does not join blindly: the room is shown first (name, members, whether it is
  open), and the button there does what the room allows. An address nobody has is said here, next to what was typed.
  "Adresle katıl": adres, oda kimliği ya da yapıştırılan bağlantı. Körlemesine katılmaz: önce oda gösterilir (ad, üye sayısı, açık mı) ve oradaki
  düğme odanın izin verdiğini yapar. Kimsenin olmayan adres burada, yazılanın yanında söylenir.
-->
<script lang="ts">
  import { onDestroy } from "svelte";
  import { baglantiAc, icindeBul, matrisBaglanti } from "../durum/matrisBaglanti.svelte";
  import { icerideAc } from "../durum/odayaGir.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { t } from "../i18n";
  import { matrisBaglantiCoz } from "../matrisBaglanti";
  import { adresCoz } from "../odaAdresi";
  import AltSayfa from "./AltSayfa.svelte";
  import Ikon from "./Ikon.svelte";

  let { onkapat, gomulu = false }: { onkapat: () => void; gomulu?: boolean } = $props();

  let deger = $state("");
  let hata = $state<string | null>(null);
  let bakiliyor = $state(false);
  // Closed while it was looking: nothing opens afterwards. Not asked of `bakiliyor`: during a teardown Svelte still gives the value from before
  // the update that closed this. · Bakarken kapatılmış: sonradan hiçbir şey açılmaz. `bakiliyor`a sorulmaz: kaldırma sırasında Svelte hâlâ, burayı
  // kapatan güncellemeden önceki değeri verir.
  let suruyor = false;
  onDestroy(() => {
    if (suruyor) matrisBaglanti.kapat();
  });

  async function goster(e: SubmitEvent) {
    e.preventDefault();
    if (bakiliyor) return;
    const d = deger.trim();
    if (!d) return void (hata = t("ayarlar.hataAdresBos"));
    const baglanti = matrisBaglantiCoz(d);
    if (baglanti?.tur === "kullanici") {
      onkapat();
      return void baglantiAc(d);
    }
    const hedef = baglanti ?? adresCoz(d, oturum.ben?.kullaniciId.split(":").slice(1).join(":") ?? "");
    if (!hedef) return void (hata = t("dock.adresGecersiz"));
    const iceride = icindeBul(hedef.kimlik);
    if (iceride) {
      onkapat();
      return icerideAc(iceride.id, iceride.ad, iceride.alan, baglanti?.olay);
    }
    hata = null;
    bakiliyor = suruyor = true;
    const yanit = await matrisBaglanti.ara(hedef.kimlik, hedef.via, baglanti?.olay);
    bakiliyor = suruyor = false;
    if (!yanit) return;
    if ("hata" in yanit) return void (hata = yanit.hata);
    onkapat();
    yanit.ac();
  }
</script>

{#snippet govde()}
  <form class="form" onsubmit={goster} novalidate>
    <label class="alan">
      <span class="etiket">{t("dock.katilAlt")}</span>
      <span class="alan-kutu" class:hatali={!!hata}>
        <input bind:value={deger} placeholder={t("dock.adresYer")} autocapitalize="off" autocomplete="off" spellcheck="false" enterkeyhint="go" disabled={bakiliyor} oninput={() => (hata = null)} />
      </span>
      {#if hata}<span class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} /><span>{hata}</span></span>{/if}
    </label>
    <button class="buton birincil" type="submit" disabled={bakiliyor}>{#if bakiliyor}<span class="yuklenme"></span>{/if}{t("giris.odayiGoster")}</button>
  </form>
{/snippet}

{#if gomulu}
  {@render govde()}
{:else}
  <AltSayfa baslik={t("yeniMenu.adresleKatil")} {onkapat}>{@render govde()}</AltSayfa>
{/if}

<style>
  .form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
</style>
