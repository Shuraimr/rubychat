<!--
  The room address field: "#" and ":my-server" are fixed, only the middle is typed, and it says while typing whether the address is free.
  Used when a room is created and in its settings.
  Oda adresi alanı: "#" ve ":sunucum" sabittir, yalnızca ortası yazılır ve yazarken adresin boş olup olmadığını söyler. Oda oluştururken ve
  ayarlarında kullanılır.
-->
<script lang="ts" module>
  export type AdresDurumu = "bos" | "bakiliyor" | "bosta" | "dolu" | "bilinmiyor";
</script>

<script lang="ts">
  import { adresUygun } from "../api/komutlar";
  import { oturum } from "../durum/oturum.svelte";
  import { t } from "../i18n";
  import { adresYap } from "../odaAdresi";
  import { zamanAsimli } from "./BosDurum.svelte";
  import Ikon from "./Ikon.svelte";

  let {
    deger,
    degis,
    durum = $bindable("bos"),
    mevcut = "",
    dolunca,
    bosNot,
    kilitli = false,
    gonder,
    kopyala,
    etiketsiz = false,
  }: {
    /** The part before ":server" · ":sunucu"dan önceki parça */
    deger: string;
    degis: (yeni: string) => void;
    durum?: AdresDurumu;
    /** The address the room has now: free for this room, of course · Odanın şimdiki adresi: bu oda için elbette boş */
    mevcut?: string;
    /** Called when the address is taken; true = another one is on its way, say nothing yet · Adres doluyken çağrılır; true = yenisi geliyor, henüz bir şey deme */
    dolunca?: () => boolean;
    /** What an empty field means · Alanın boş olması ne demek */
    bosNot: string;
    kilitli?: boolean;
    /** Enter in the field · Alanda Enter */
    gonder?: () => void;
    /** Offered while the field shows the address the room really has · Alan odanın gerçek adresini gösterirken sunulur */
    kopyala?: () => void;
    /** The card around it is already called that · Çevresindeki kartın adı zaten bu */
    etiketsiz?: boolean;
  } = $props();

  const sunucu = $derived(oturum.ben?.kullaniciId.split(":").slice(1).join(":") ?? "");

  const kayitli = $derived(!!mevcut && deger === mevcut);

  $effect(() => {
    const a = adresYap(deger);
    if (!a || a === mevcut) {
      durum = "bos";
      return;
    }
    durum = "bakiliyor";
    let guncel = true;
    const z = setTimeout(async () => {
      let sonuc: AdresDurumu;
      try {
        sonuc = (await zamanAsimli(adresUygun(a), 10_000)) ? "bosta" : "dolu";
      } catch {
        // The answer comes with the request itself then. · O zaman yanıt isteğin kendisiyle gelir.
        sonuc = "bilinmiyor";
      }
      if (guncel && !(sonuc === "dolu" && dolunca?.())) durum = sonuc;
    }, 400);
    return () => {
      guncel = false;
      clearTimeout(z);
    };
  });

  function yazildi(e: Event & { currentTarget: HTMLInputElement }) {
    const el = e.currentTarget;
    const temiz = adresYap(el.value, true);
    // A dropped character leaves `deger` as it was, so the box is corrected here. · Atılan karakter `deger`i değiştirmez, kutu burada düzeltilir.
    if (el.value !== temiz) el.value = temiz;
    degis(temiz);
  }
</script>

<div class="alan">
  {#if !etiketsiz}<span class="alan-ust"><span class="etiket">{t("alanYonet.adres")}</span></span>{/if}
  <label class="alan-kutu" class:hatali={durum === "dolu"}>
    <span class="sabit" aria-hidden="true">#</span>
    <input
      value={deger}
      disabled={kilitli}
      aria-label={t("alanYonet.adres")}
      autocapitalize="off"
      autocomplete="off"
      spellcheck="false"
      oninput={yazildi}
      onblur={() => { const son = adresYap(deger); if (son !== deger) degis(son); }}
      onkeydown={(e) => {
        if (e.key !== "Enter" || !gonder) return;
        e.preventDefault();
        gonder();
      }}
    />
    <span class="sabit sunucu" aria-hidden="true">:{sunucu}</span>
    {#if kopyala && kayitli}
      <button type="button" class="simge-dugme kopya" aria-label={t("oda.adresKopyala")} title={t("oda.adresKopyala")} onclick={kopyala}><Ikon ad="kopya" boyut={18} /></button>
    {/if}
  </label>
  <span class="durum" class:tamam={durum === "bosta"} class:hata={durum === "dolu"} role="status">
    {#if durum === "bakiliyor"}
      {t("oda.adresBakiliyor")}
    {:else if durum === "bosta"}
      <Ikon ad="onay" boyut={16} />{t("oda.adresBosta")}
    {:else if durum === "dolu"}
      <Ikon ad="uyari" boyut={16} />{t("hata.adres_dolu")}
    {:else if !deger}
      {bosNot}
    {:else if kopyala && kayitli}
      {t("oda.adresVar")}
    {/if}
  </span>
</div>

<style>
  .sabit { flex: none; color: var(--yazi-2); font-size: 1rem; }
  .sunucu { flex: 0 1 auto; min-width: 2.5rem; max-width: 50%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .alan-kutu { gap: 2px; }
  .kopya { margin-left: auto; color: var(--yazi-2); }
  /* Its line is kept, so the form below does not jump while one types. · Satırı hep durur; yazarken alttaki form zıplamaz. */
  .durum { min-height: 1.25rem; display: flex; align-items: center; gap: 6px; font-size: .8125rem; line-height: 1.4; color: var(--yazi-2); }
  .durum.tamam { color: var(--cozum); }
  .durum.hata { color: var(--hata); }
</style>
