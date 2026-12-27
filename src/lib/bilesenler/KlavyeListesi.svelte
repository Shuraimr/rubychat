<!--
  Grouped, searchable shortcut list driven by YARDIM_GRUPLARI / YARDIM_OGELERI.
  Used by both KlavyeYardim (? / Ctrl+/) and KlavyeAyarlari, clearly marking shortcuts that remain active when Vim/Ctrl shortcuts are off.
  YARDIM_GRUPLARI / YARDIM_OGELERI ile sürülen gruplu, aranabilir kısayol listesi.
  Hem KlavyeYardim (? / Ctrl+/) hem KlavyeAyarlari kullanır; Vim/Ctrl kısayolları kapalıyken de çalışanları açıkça işaretler.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { tercihler } from "../durum/tercihler.svelte";
  import { t, type Anahtar } from "../i18n";
  import { YARDIM_GRUPLARI, YARDIM_OGELERI, type YardimGrubu, type YardimOgesi } from "../klavyeKisayol.svelte";
  import { kisayollar } from "../ayarDosyasi/kisayol.svelte";
  import { KISAYOLLAR } from "../ayarDosyasi/sema";
  import Ertele from "./Ertele.svelte";
  import Ikon from "./Ikon.svelte";

  let { otoOdak = false }: { otoOdak?: boolean } = $props();

  let sorgu = $state("");
  let seciliGrup = $state<"tumu" | YardimGrubu>("tumu");
  let alan: HTMLInputElement | undefined = $state();

  /** The person's own keys (settings file) in place of the usual ones · Alışılmış tuşların yerine kişinin kendi tuşları (ayar dosyası) */
  const kendi = $derived(new Map(Object.values(KISAYOLLAR).flatMap((k) => (kisayollar.tuslar[k.id] ? [[k.tus, kisayollar.tuslar[k.id].yazi.split("+")] as const] : []))));
  const tuslari = (o: YardimOgesi) => o.tuslar.map((d) => kendi.get(d.join("+")) ?? d);

  const katla = (s: string) => s.toLocaleLowerCase("tr").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ı", "i");

  onMount(() => {
    if (!otoOdak) return;
    // Focus after AltSayfa's own onMount focus so the user can type immediately after pressing "?". · "?" sonrası hemen yazılabilsin diye AltSayfa odağından sonra odakla.
    const kare = requestAnimationFrame(() => alan?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(kare);
  });

  const bolumler = $derived.by<{ id: YardimGrubu; ad: Anahtar; ogeler: YardimOgesi[] }[]>(() => {
    const aranan = katla(sorgu.trim());
    const sonuc: { id: YardimGrubu; ad: Anahtar; ogeler: YardimOgesi[] }[] = [];
    for (const g of YARDIM_GRUPLARI) {
      if (seciliGrup !== "tumu" && seciliGrup !== g.id) continue;
      const grupAdi = katla(t(g.ad));
      const ogeler = YARDIM_OGELERI.filter((o) => {
        if (o.grup !== g.id) return false;
        if (!aranan) return true;
        const etiket = katla(t(o.etiket));
        const tuslar = katla(tuslari(o).map((d) => d.join("+") + " " + d.join("")).join(" "));
        const ek = o.anahtarlar ? katla(o.anahtarlar) : "";
        const her = o.herZaman ? katla(t("klavye.herZamanRozet")) : "";
        return etiket.includes(aranan) || tuslar.includes(aranan) || grupAdi.includes(aranan) || ek.includes(aranan) || her.includes(aranan);
      });
      if (ogeler.length > 0) sonuc.push({ id: g.id, ad: g.ad, ogeler });
    }
    return sonuc;
  });
</script>

<div class="kap">
  <div class="ara-kutu">
    <Ikon ad="ara" boyut={18} />
    <input
      bind:this={alan}
      bind:value={sorgu}
      type="search"
      placeholder={t("klavye.araYer")}
      aria-label={t("klavye.araYer")}
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
    />
    {#if sorgu}
      <button type="button" class="temizle" aria-label={t("eylem.temizle")} onclick={() => { sorgu = ""; alan?.focus(); }}>
        <Ikon ad="kapat" boyut={16} />
      </button>
    {/if}
  </div>

  <div class="gruplar" role="tablist" aria-label={t("klavye.kisayollar")}>
    <button
      type="button"
      class="grup-hap"
      class:secili={seciliGrup === "tumu"}
      role="tab"
      aria-selected={seciliGrup === "tumu"}
      onclick={() => (seciliGrup = "tumu")}
    >
      {t("klavye.tumu")}
    </button>
    {#each YARDIM_GRUPLARI as g (g.id)}
      <button
        type="button"
        class="grup-hap"
        class:secili={seciliGrup === g.id}
        role="tab"
        aria-selected={seciliGrup === g.id}
        onclick={() => (seciliGrup = g.id)}
      >
        {t(g.ad)}
      </button>
    {/each}
  </div>

  <p class="durum-not" class:kapali={!tercihler.d.ctrlKisayol}>
    <Ikon ad="bilgi" boyut={16} />
    <span>{t(tercihler.d.ctrlKisayol ? "klavye.acikBilgi" : "klavye.kapaliUyari")}</span>
  </p>

  <!-- Mount the full shortcut table right after the sheet/page enter animation so frame 0 stays crisp. -->
  <!-- Tam kısayol tablosunu sayfa/pencere giriş animasyonunun hemen ardından bağla; 0. kare akıcı kalsın. -->
  <Ertele sure="--sure-orta" enFazlaMs={180}>
    {#snippet iskelet()}
      <div class="iskelet-liste" aria-hidden="true">
        {#each [0, 1, 2, 3, 4, 5] as i (i)}
          <div class="isk-satir">
            <span class="isk-tus parilti"></span>
            <span class="isk-ad parilti" style:width="{42 + (i % 3) * 14}%"></span>
          </div>
        {/each}
      </div>
    {/snippet}
    {#if bolumler.length === 0}
      <p class="bos">{t("klavye.araBos")}</p>
    {:else}
      <div class="liste">
        {#each bolumler as b (b.id)}
          <section>
            <h3>{t(b.ad)}</h3>
            <dl>
              {#each b.ogeler as o (o.id)}
                <div class="satir" class:pasif={!tercihler.d.ctrlKisayol && !o.herZaman}>
                  <!-- What it does first, the keys at the end; keys pressed together or in a row share one cap.
                       Önce ne yaptığı, sonda tuşları; birlikte ya da art arda basılanlar tek tuş kutusunda durur. -->
                  <dt>
                    <span class="aciklama">{t(o.etiket)}</span>
                    {#if o.herZaman}<span class="her-rozet">{t("klavye.herZamanRozet")}</span>{/if}
                  </dt>
                  <dd>
                    {#each tuslari(o) as dizi, di (di)}<kbd>{dizi.join(/^(Ctrl|Alt|Shift|Super)$/.test(dizi[0]) ? " + " : " ")}</kbd>{/each}
                  </dd>
                </div>
              {/each}
            </dl>
          </section>
        {/each}
      </div>
    {/if}
  </Ertele>
</div>

<style>
  .iskelet-liste { display: grid; gap: 6px; padding-top: 4px; }
  .isk-satir { min-height: 36px; display: flex; align-items: center; gap: 12px; }
  .isk-tus { width: 64px; height: 24px; border-radius: var(--kose-0); flex: none; }
  .isk-ad { height: 14px; border-radius: var(--kose-0); }
  .kap {
    display: grid;
    gap: .75rem;
  }

  .ara-kutu {
    min-height: 2.75rem;
    padding: 0 .75rem;
    border-radius: var(--kose-2);
    background: var(--yuzey-3);
    border: 1px solid transparent;
    display: flex;
    align-items: center;
    gap: .5rem;
    color: var(--yazi-2);
  }
  .ara-kutu:focus-within {
    border-color: var(--vurgu);
  }
  .ara-kutu input {
    flex: 1;
    min-width: 0;
    min-height: 2.5rem;
    background: none;
    border: 0;
    outline: none;
    color: var(--yazi);
    font-size: .9375rem;
  }
  .ara-kutu input::placeholder {
    color: var(--yazi-2);
  }
  .temizle {
    flex: none;
    width: 2rem;
    height: 2rem;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--yazi-2);
  }

  .gruplar {
    display: flex;
    flex-wrap: nowrap;
    gap: .375rem;
    overflow-x: auto;
    scrollbar-width: none;
    padding-bottom: 2px;
  }
  .grup-hap {
    flex: none;
    min-height: 2rem;
    padding: 0 .75rem;
    border-radius: var(--kose-2);
    background: var(--yuzey-3);
    color: var(--yazi-2);
    font-size: .8125rem;
    font-weight: 500;
  }
  @media (pointer: coarse) {
    .grup-hap { min-height: 2.75rem; padding: 0 1rem; }
  }
  .grup-hap.secili {
    background: var(--ton);
    color: var(--ton-ustu);
    font-weight: 600;
  }

  .durum-not {
    display: flex;
    align-items: flex-start;
    gap: .5rem;
    padding: 0 .25rem;
    color: var(--yazi-2);
    font-size: .8125rem;
    line-height: 1.4;
  }
  .durum-not.kapali {
    padding: .5rem .75rem;
    border-radius: var(--kose-2);
    background: color-mix(in srgb, var(--bekliyor) 14%, var(--yuzey-2));
    color: var(--yazi);
  }
  .durum-not :global(svg) {
    margin-top: 1px;
    color: var(--yazi-2);
  }
  .durum-not.kapali :global(svg) {
    color: var(--bekliyor);
  }

  .liste { display: grid; gap: 1.25rem; margin-top: .5rem; }
  section { display: grid; gap: .5rem; }
  h3 { font-size: .9375rem; font-weight: 600; color: var(--vurgu); padding: 0 .25rem; }
  dl { margin: 0; display: grid; gap: 2px; }
  .satir { display: flex; align-items: center; justify-content: space-between; gap: .375rem 1.5rem; min-height: 2.75rem; padding: .375rem .75rem; border-radius: .25rem; background: var(--yuzey-2); }
  .satir:first-child { border-top-left-radius: var(--kose-2); border-top-right-radius: var(--kose-2); }
  .satir:last-child { border-bottom-left-radius: var(--kose-2); border-bottom-right-radius: var(--kose-2); }
  dt { flex: 1 1 0; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: .25rem .5rem; font-size: .9375rem; line-height: 1.35; color: var(--yazi); }
  .aciklama { min-width: 0; }
  dd { margin: 0; flex: 0 1 auto; max-width: 52%; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .25rem .375rem; }
  /* Off: only the keys step back, the text stays readable · Kapalıyken yalnızca tuşlar geri çekilir, yazı okunur kalır */
  .pasif dt { color: var(--yazi-2); }
  .pasif kbd { opacity: .6; }
  .her-rozet { flex: none; padding: .125rem .4375rem; border-radius: var(--kose-0); background: color-mix(in srgb, var(--vurgu) 11%, transparent); color: var(--vurgu); font-size: .75rem; font-weight: 600; line-height: 1.3; }
  kbd {
    min-width: 1.75rem; padding: .1875rem .5rem; border: 1px solid var(--kenar); border-bottom-width: 2px; border-radius: var(--kose-0);
    background: var(--yuzey-1); color: var(--yazi); font-family: var(--yazi-tipi); font-size: .8125rem; font-weight: 500; line-height: 1.25; text-align: center; white-space: nowrap;
  }
  .bos {
    padding: 1.25rem .5rem;
    text-align: center;
    font-size: .875rem;
    color: var(--yazi-2);
  }
</style>
