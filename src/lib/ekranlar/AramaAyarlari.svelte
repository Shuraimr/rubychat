<!--
  Ben › Arama: the user's own launcher; shown only with a keyboard or a mouse (durum/donanim.svelte.ts). At first only one switch; turned on, it unfolds the filter buttons, the
  order of the results and how many chats come first, with a small live drawing of the launcher on top that shows what each change does.
  The pencil in the launcher's filter strip and its "Arama ayarları" command come here too: one place, not two.
  Ben › Arama: kullanıcının kendi launcher'ı; yalnızca klavye ya da fareyle görünür (durum/donanim.svelte.ts). Başta tek anahtar; açılınca süzgeç düğmeleri, sonuçların sırası ve başta
  kaç sohbet geleceği görünür, üstte de her değişikliğin ne yaptığını gösteren küçük canlı bir launcher çizimi durur.
  Launcher'daki süzgeç şeridinin kalemi ve "Arama ayarları" komutu da buraya gelir: iki değil tek yer.
-->
<script lang="ts">
  import { ILK_SAYILAR, type Bolum, type Suzgec } from "../aramaDuzeni";
  import Anahtar from "../bilesenler/Anahtar.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import Secici from "../bilesenler/Secici.svelte";
  import { aramaDuzeni } from "../durum/aramaDuzeni.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { t, type Anahtar as Metin } from "../i18n";

  let kenar = $state(false);

  const adlar: Record<Suzgec | Bolum, Metin> = {
    tumu: "sohbetler.tumu", okunmamis: "sohbetler.okunmamis", kisiler: "sohbetler.kisiler", gruplar: "sohbetler.gruplar", alanlar: "alanlar.baslik",
    mesajlar: "mesajAra.baslik", komutlar: "palet.komutlar", sohbetler: "sohbetler.bolumSohbetler", sonlar: "sohbetler.sonAramalar",
  };
  // The phone's search has no commands. · Telefondaki aramada komut yok.
  const burada = (x: string) => gezinme.genis || x !== "komutlar";
  const listeler = $derived([
    { tur: "suzgec" as const, baslik: "aramaDuzeni.suzgec" as const, alt: "aramaDuzeni.suzgecAlt" as const, sira: aramaDuzeni.suzgecler.filter(burada) as (Suzgec | Bolum)[] },
    { tur: "bolum" as const, baslik: "aramaDuzeni.bolum" as const, alt: "aramaDuzeni.bolumAlt" as const, sira: aramaDuzeni.bolumler.filter(burada) as (Suzgec | Bolum)[] },
  ]);
  const gorunen = $derived(listeler.map((l) => l.sira.filter((id) => !aramaDuzeni.gizliMi(l.tur, id))));
  const sayilar = ILK_SAYILAR.map((n) => ({ id: String(n), ad: String(n) }));
</script>

<div class="ay-sayfa">
  <Baslik baslik={t("aramaDuzeni.baslik")} geri={() => gezinme.benAltKapat()} {kenar} />
  <div class="ay-icerik ay-iki" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    <section class="ay-bolum ay-tam">
      <div class="ay-kart">
        <div class="ay-satir">
          <span class="ay-simge"><Ikon ad="ara" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("aramaDuzeni.ac")}</strong><span>{t("aramaDuzeni.acAlt")}</span></span>
          <Anahtar acik={aramaDuzeni.acik} degis={(v) => aramaDuzeni.acikYaz(v)} etiket={t("aramaDuzeni.ac")} />
        </div>
      </div>
      {#if gezinme.genis}<p class="ay-not">{t("aramaDuzeni.ikiYer")}</p>{/if}
    </section>

    {#if aramaDuzeni.acik}
      <div class="ornek ay-tam" aria-hidden="true">
        <div class="ornek-alan"><Ikon ad="ara" boyut={16} />{t("palet.yer")}</div>
        {#if gorunen[0].length > 1}
          <div class="ornek-serit">{#each gorunen[0] as id (id)}<span class:secili={id === "tumu"}>{t(adlar[id])}</span>{/each}</div>
        {/if}
        <div class="ornek-bolumler">
          {#each gorunen[1] as id (id)}
            <div><strong>{t(adlar[id])}</strong>{#each { length: id === "sohbetler" ? (gezinme.genis ? 4 : Math.min(aramaDuzeni.ilk, 6)) : 2 } as _, i (i)}<i style:width="{72 - ((i * 23) % 40)}%"></i>{/each}</div>
          {/each}
        </div>
      </div>

      {#each listeler as l (l.tur)}
        <section class="ay-bolum">
          <h2>{t(l.baslik)}</h2>
          <div class="ay-kart">
            {#each l.sira as id, i (id)}
              {@const sabit = id === "tumu"}
              <div class="duzen-satir">
                <span class="duzen-ad" class:soluk={aramaDuzeni.gizliMi(l.tur, id)}>{t(adlar[id])}</span>
                {#if !sabit}
                  <button type="button" class="simge-dugme" aria-label="{t(adlar[id])}: {t("sohbetler.yukari")}" disabled={i === 0 || l.sira[i - 1] === "tumu"} onclick={() => aramaDuzeni.tasi(l.tur, id, -1, l.sira)}><Ikon ad="yukari" boyut={20} /></button>
                  <button type="button" class="simge-dugme" aria-label="{t(adlar[id])}: {t("sohbetler.asagi")}" disabled={i === l.sira.length - 1} onclick={() => aramaDuzeni.tasi(l.tur, id, 1, l.sira)}><Ikon ad="asagi" boyut={20} /></button>
                {/if}
                <Anahtar acik={!aramaDuzeni.gizliMi(l.tur, id)} degis={(v) => aramaDuzeni.goster(l.tur, id, v)} etiket={t(adlar[id])} kilitli={sabit} />
              </div>
            {/each}
          </div>
          <p class="ay-not">{t(l.alt)}</p>
          <!-- The wide window's launcher lists every chat · Geniş pencerenin launcher'ı bütün sohbetleri listeler -->
          {#if l.tur === "bolum" && !gezinme.genis}
            <h2 class="ikinci">{t("aramaDuzeni.ilk")}</h2>
            <div class="ay-kart"><div class="ay-secici"><Secici secenekler={sayilar} deger={String(aramaDuzeni.ilk)} sec={(n) => aramaDuzeni.ilkYaz(Number(n))} etiket={t("aramaDuzeni.ilk")} /></div></div>
            <p class="ay-not">{t("aramaDuzeni.ilkAlt")}</p>
          {/if}
        </section>
      {/each}
      {#if aramaDuzeni.degisik}<button type="button" class="buton tonlu kucuk don ay-tam" onclick={() => aramaDuzeni.sifirla()}>{t("aramaDuzeni.sifirla")}</button>{/if}
    {/if}
  </div>
</div>

<style>
  .duzen-satir { display: flex; align-items: center; gap: 4px; min-height: 3.5rem; padding: 0 1rem; }
  .duzen-ad { flex: 1; min-width: 0; font-weight: 500; overflow-wrap: anywhere; }
  .duzen-ad.soluk { color: var(--yazi-2); }
  .ikinci { margin-top: .625rem; }
  .don { justify-self: start; }
  /* Not a control: a drawing in the page's own ink · Denetim değil: sayfanın kendi mürekkebiyle bir çizim */
  .ornek { border: 1px solid var(--kenar-ince); border-radius: var(--kose-3); background: var(--yuzey-1); font-size: .75rem; color: var(--yazi-2); overflow: hidden; }
  .ornek-alan { display: flex; align-items: center; gap: .5rem; padding: .625rem 1rem; border-bottom: 1px solid var(--kenar-ince); }
  .ornek-serit { display: flex; flex-wrap: wrap; gap: .25rem; padding: .375rem .75rem; border-bottom: 1px solid var(--kenar-ince); }
  .ornek-serit span { padding: .25rem .625rem; border-radius: var(--kose-1); }
  .ornek-serit .secili { background: var(--ton); color: var(--ton-ustu); }
  .ornek-bolumler { display: grid; grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr)); gap: .75rem 1.25rem; padding: .75rem 1rem 1rem; }
  .ornek-bolumler div { display: grid; gap: .375rem; align-content: start; }
  .ornek-bolumler strong { font-weight: 600; color: var(--vurgu); }
  .ornek-bolumler i { height: .5rem; border-radius: var(--kose-0); background: var(--yuzey-3); }
</style>
