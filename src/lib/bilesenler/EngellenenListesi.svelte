<!--
  Ben › Gizlilik › "Engellenenler": everybody this account blocked, with a way back. Names come from the server, so the list says when it
  could not be loaded instead of looking empty.
  Ben › Gizlilik › "Engellenenler": bu hesabın engellediği herkes ve geri dönüş yolu. Adlar sunucudan gelir; liste alınamazsa boş
  görünmek yerine bunu söyler.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { engellenenleriAl, kullaniciEngelle } from "../api/komutlar";
  import type { KisiBilgisi } from "../api/tipler";
  import { bildirim } from "../durum/bildirim.svelte";
  import { kullaniciKarti } from "../durum/kullaniciKarti.svelte";
  import { t } from "../i18n";
  import { hataBildir } from "../mesaj/eylemler";
  import Avatar from "./Avatar.svelte";
  import Ikon from "./Ikon.svelte";

  let kisiler = $state<KisiBilgisi[] | null>(null);
  let hata = $state(false);
  let bekletti = $state(false);
  let suren = $state<string | null>(null);

  async function yukle() {
    hata = false;
    // The skeleton only when the server is slow · İskelet yalnızca sunucu yavaşsa
    const z = setTimeout(() => (bekletti = true), 400);
    try {
      kisiler = await engellenenleriAl();
    } catch {
      hata = true;
    } finally {
      clearTimeout(z);
      bekletti = false;
    }
  }
  onMount(() => void yukle());

  async function kaldir(k: KisiBilgisi) {
    if (suren) return;
    suren = k.id;
    try {
      await kullaniciEngelle(k.id, false);
      kisiler = (kisiler ?? []).filter((x) => x.id !== k.id);
      bildirim.goster(t("engel.kaldirildi"), 3000, { tur: "tamam" });
    } catch (e) {
      hataBildir(e);
    } finally {
      suren = null;
    }
  }

  // Unblocked in the profile card opened from here: read the list again. · Buradan açılan profil kartında engel kalktıysa listeyi yeniden oku.
  let kartAcikti = false;
  $effect(() => {
    const acik = !!kullaniciKarti.hedef;
    if (kartAcikti && !acik) void yukle();
    kartAcikti = acik;
  });
</script>

<section class="ay-bolum">
  <h2>{t("engel.baslik")}</h2>
  <div class="ay-kart">
    {#if kisiler}
      {#each kisiler as k (k.id)}
        <div class="ay-satir">
          <button class="kisi" onclick={() => (kullaniciKarti.hedef = { kullaniciId: k.id, ad: k.ad, avatarMxc: k.avatarMxc })}>
            <Avatar harf={k.ad.charAt(0).toUpperCase() || "#"} mxc={k.avatarMxc} boyut={40} anahtar={k.id} />
            <span class="metin"><strong>{k.ad}</strong><small>{k.id}</small></span>
          </button>
          <button class="kaldir" disabled={suren === k.id} onclick={() => void kaldir(k)}>{t("engel.kaldir")}</button>
        </div>
      {:else}
        <div class="ay-satir">
          <span class="ay-simge"><Ikon ad="engel" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("engel.bos")}</strong><span>{t("engel.bosAlt")}</span></span>
        </div>
      {/each}
    {:else if hata}
      <div class="ay-satir">
        <span class="ay-simge"><Ikon ad="bulutYok" boyut={20} /></span>
        <span class="ay-metin"><strong>{t("engel.yuklenemedi")}</strong></span>
        <button class="kaldir" onclick={() => void yukle()}>{t("eylem.yenidenDene")}</button>
      </div>
    {:else}
      <div class="ay-satir bekler" aria-busy="true" aria-label={t("ayarlar.yukleniyor")}>
        {#if bekletti}<span class="isk-av parilti"></span><span class="isk-metin parilti"></span>{/if}
      </div>
    {/if}
  </div>
</section>

<style>
  .kisi { flex: 1; min-width: 0; min-height: 44px; margin: 0 -.375rem; padding: 0 .375rem; border-radius: var(--kose-2); display: flex; align-items: center; gap: 12px; text-align: left; }
  .metin { flex: 1; min-width: 0; display: grid; gap: .125rem; }
  .metin strong { font-size: 1rem; font-weight: 500; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .metin small { font-size: .8125rem; line-height: 1.35; color: var(--yazi-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kaldir { flex: none; min-height: 44px; margin: 0 -.375rem; padding: 0 .625rem; border-radius: var(--kose-2); font-size: .875rem; font-weight: 600; color: var(--vurgu); white-space: nowrap; }
  .kaldir:disabled { opacity: .5; }
  .bekler { min-height: 60px; }
  .isk-av { flex: none; width: 40px; height: 40px; border-radius: var(--kose-1); }
  .isk-metin { width: 45%; height: 14px; border-radius: var(--kose-0); }
</style>
