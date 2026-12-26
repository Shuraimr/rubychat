<!--
  "İstekler": one card per invitation (who invites, what the room is, decline / accept), the people waiting at the door of my rooms,
  and the requests I sent. Empty = the waving mascot. A page on a phone; in a wide window it only covers the chat list, the open chat stays.
  "İstekler": davet başına bir kart (kim çağırıyor, oda nedir, reddet / katıl), odalarımın kapısında bekleyenler ve gönderdiğim istekler.
  Boşsa el sallayan maskot. Telefonda bir sayfa; geniş pencerede yalnızca sohbet listesinin üstünü örter, açık sohbet yerinde kalır.
-->
<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import Avatar from "../bilesenler/Avatar.svelte";
  import { sohbetRenk } from "../kisiRenk";
  import Baslik from "../bilesenler/Baslik.svelte";
  import BosDurum from "../bilesenler/BosDurum.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { istekler } from "../durum/istekler.svelte";
  import { icerideAc } from "../durum/odayaGir.svelte";
  import { titret } from "../dokunma";
  import { geriKaydir } from "../geriKaydir";
  import { cekmeceCik, cekmeceGir, kayCik, kayGir, sekmeGir } from "../gecis";
  import { t } from "../i18n";
  import { hataBildir } from "../mesaj/eylemler";
  import type { IstekOdasi } from "../api/tipler";

  /** `listede`: inside the list's own column, in the list's place · `listede`: listenin kendi sütununun içinde, onun yerinde */
  let { onkapat, listede = false }: { onkapat: () => void; listede?: boolean } = $props();
  let katman = 0;
  let kenar = $state(false);
  onMount(() => {
    katman = gezinme.katmanAc(() => onkapat());
    const kapat = () => gezinme.katmanKapat(katman);
    istekler.kapat = kapat;
    return () => {
      if (istekler.kapat === kapat) istekler.kapat = () => (istekler.acik = false);
    };
  });
  onDestroy(() => gezinme.katmanBirak(katman));

  const giris = (n: Element) => (listede ? sekmeGir(n) : gezinme.genis ? cekmeceGir(n) : kayGir(n));
  const cikis = (n: Element) => (listede ? { duration: 0 } : gezinme.genis ? cekmeceCik(n) : kayCik(n));
  // Another section was chosen in the rail: that is what the person wants to see there now. · Rayda başka bölüm seçildi: kişi artık orada onu görmek istiyor.
  const ilkSekme = gezinme.sekme;
  $effect(() => {
    if (gezinme.genis && gezinme.sekme !== ilkSekme) gezinme.katmanKapat(katman);
  });

  const v = $derived(istekler.veri);
  const bos = $derived(v.gelen.length + v.giden.length + v.odalar.length === 0);
  const ilkYukleme = $derived(!istekler.yuklendi && istekler.yukleniyor && bos);
  let iskeletGoster = $state(false);
  $effect(() => {
    if (!ilkYukleme) {
      iskeletGoster = false;
      return;
    }
    const z = setTimeout(() => (iskeletGoster = true), 400);
    return () => clearTimeout(z);
  });

  async function dene(f: () => Promise<void>, tamam?: string) {
    titret("tik");
    try {
      await f();
      if (tamam) bildirim.goster(tamam, 2500, { tur: "tamam" });
      return true;
    } catch (e) {
      hataBildir(e);
      return false;
    }
  }
  async function katil(o: IstekOdasi) {
    if (!(await dene(() => istekler.kabul(o.id)))) return;
    gezinme.katmanKapat(katman);
    // After the layer is gone, open what was joined. · Katman gidince katılınanı aç.
    setTimeout(() => icerideAc(o.id, o.ad, o.alan), 60);
  }
</script>

<div class="ekran tus-ortu" class:cekmece={gezinme.genis} class:listede in:giris|global out:cikis|global onintrostart={(e) => (katman = gezinme.katmanTazele(katman, () => onkapat(), e))} use:geriKaydir={{ etkin: () => !gezinme.genis && gezinme.katmanUstteMi(katman), geri: () => gezinme.katmanKapat(katman) }}>
  <Baslik baslik={t("istek.baslik")} geri={() => gezinme.katmanKapat(katman)} {kenar} />
  <div class="icerik" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    {#if ilkYukleme}
      {#if iskeletGoster}
        <section aria-busy="true" aria-label={t("ayarlar.yukleniyor")}>
          {#each [0, 1] as i (i)}
            <div class="davet iskelet-davet">
              <div class="ust">
                <span class="isk-av parilti"></span>
                <span class="isk-metin">
                  <span class="isk-ad parilti" style:width="{52 + i * 16}%"></span>
                  <span class="isk-alt parilti"></span>
                </span>
              </div>
              <div class="form-eylem">
                <span class="isk-dugme parilti"></span>
                <span class="isk-dugme parilti"></span>
              </div>
            </div>
          {/each}
        </section>
      {/if}
    {:else if bos}
      <BosDurum maskot="selam" baslik={t("istek.bos")} metin={t("istek.bosAlt")} />
    {/if}

    {#if v.gelen.length > 0}
      <section>
        <h2>{t("istek.gelen")}<span class="rozet">{v.gelen.length}</span></h2>
        {#each v.gelen as { oda, davetEden } (oda.id)}
          <article class="davet">
            <div class="ust">
              <Avatar harf={oda.avatarHarf} mxc={oda.avatarMxc} boyut={48} anahtar={sohbetRenk(oda)} />
              <div class="metin">
                <strong>{oda.ad}</strong>
                <span>{[t(oda.dm ? "istek.turDm" : oda.alan ? "istek.turAlan" : "istek.turGrup"), oda.uyeSayisi > 1 && !oda.dm ? t("oda.uyeler", { n: oda.uyeSayisi }) : null].filter(Boolean).join(" · ")}</span>
                {#if oda.dm && davetEden}<span class="tek">{davetEden.id}</span>{/if}
              </div>
            </div>
            {#if oda.konu && oda.konu.trim() !== oda.ad.trim()}<p class="konu">{oda.konu}</p>{/if}
            <!-- In a direct chat the card already shows the person who invites. · Kişisel sohbette kart zaten çağıran kişiyi gösteriyor. -->
            {#if davetEden && !oda.dm}
              <div class="eden">
                <Avatar harf={davetEden.ad.charAt(0).toUpperCase()} mxc={davetEden.avatarMxc} boyut={24} anahtar={davetEden.id} />
                <span><b>{davetEden.ad}</b><small>{davetEden.id}</small></span>
              </div>
            {/if}
            <div class="form-eylem">
              <button class="buton tonlu" disabled={!!istekler.suren[oda.id]} onclick={() => void dene(() => istekler.reddet(oda.id), t("istek.reddedildi"))}>{t("istek.reddet")}</button>
              <button class="buton birincil" disabled={!!istekler.suren[oda.id]} onclick={() => void katil(oda)}>{#if istekler.suren[oda.id]}<span class="yuklenme"></span>{/if}{t("giris.kabul")}</button>
            </div>
          </article>
        {/each}
      </section>
    {/if}

    {#each v.odalar as o (o.oda.id)}
      <section>
        <h2>{t("istek.kapida", { ad: o.oda.ad })}<span class="rozet">{o.kisiler.length}</span></h2>
        <div class="ay-kart">
          {#each o.kisiler as k (k.id)}
            <div class="ay-satir">
              <Avatar harf={k.ad.charAt(0).toUpperCase()} mxc={k.avatarMxc} boyut={44} anahtar={k.id} />
              <div class="ay-yan">
                <span class="ay-metin kisi"><strong class="tek">{k.ad}</strong><span class="tek">{k.id}</span></span>
                <span class="yanit">
                  <button class="yuvarlak" aria-label={t("istek.reddet")} disabled={!!istekler.suren[o.oda.id + k.id]} onclick={() => void dene(() => istekler.yanitla(o.oda.id, k.id, false), t("istek.geriCevrildi"))}><Ikon ad="kapat" boyut={22} /></button>
                  <button class="yuvarlak evet" aria-label={t("istek.iceriAl")} disabled={!!istekler.suren[o.oda.id + k.id]} onclick={() => void dene(() => istekler.yanitla(o.oda.id, k.id, true), t("istek.iceriAlindi"))}><Ikon ad="onay" boyut={22} /></button>
                </span>
              </div>
            </div>
          {/each}
        </div>
      </section>
    {/each}

    {#if v.giden.length > 0}
      <section>
        <h2>{t("istek.giden")}</h2>
        <div class="ay-kart">
          {#each v.giden as o (o.id)}
            <div class="ay-satir">
              <Avatar harf={o.avatarHarf} mxc={o.avatarMxc} boyut={44} anahtar={sohbetRenk(o)} />
              <div class="ay-yan">
                <span class="ay-metin kisi"><strong class="tek">{o.ad}</strong><span class="bekliyor"><Ikon ad="saat" boyut={14} />{t("istek.bekliyor")}</span></span>
                <button class="geri-cek" disabled={!!istekler.suren[o.id]} onclick={() => void dene(() => istekler.reddet(o.id), t("istek.geriCekildi"))}>{t("istek.geriCek")}</button>
              </div>
            </div>
          {/each}
        </div>
      </section>
    {/if}
  </div>
</div>

<style>
  .ekran { position: fixed; inset: 0; z-index: 27; display: flex; flex-direction: column; background: var(--zemin); touch-action: pan-y; }
  .ekran.cekmece { position: absolute; inset: 0; border-right: 1px solid var(--kenar-ince); }
  .ekran.listede { border-right: 0; }
  .icerik { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 4px calc(16px + var(--pay-sag)) calc(24px + env(safe-area-inset-bottom)) calc(16px + var(--pay-sol)); display: grid; grid-template-columns: minmax(0, 40rem); justify-content: center; grid-auto-rows: max-content; align-content: start; gap: 20px; }
  section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
  h2 { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 0 4px; font-family: var(--yazi-tipi); font-size: .875rem; font-weight: 600; color: var(--vurgu); }
  .tek { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .davet { padding: 16px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; border-radius: var(--kose-3); background: var(--yuzey-2); }
  .ust { display: flex; align-items: center; gap: 14px; }
  .metin { min-width: 0; display: grid; }
  .metin strong { font-size: 1.0625rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .metin span { font-size: .8125rem; color: var(--yazi-2); }
  .konu { font-size: .875rem; color: var(--yazi-2); display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .eden { display: flex; align-items: center; gap: 8px; }
  .eden span { min-width: 0; display: flex; align-items: baseline; gap: 8px; font-size: .875rem; }
  .eden b, .eden small { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
  .eden b { flex: none; max-width: 60%; }
  .eden small { color: var(--yazi-2); font-size: .75rem; }
  /* The two answers stay together; on a narrow screen they go under the name instead of eating it.
     İki yanıt bir arada kalır; dar ekranda adı yemek yerine altına iner. */
  .ay-yan > .ay-metin.kisi { flex-basis: 7rem; }
  .yanit { display: inline-flex; gap: 8px; }
  .yuvarlak { flex: none; width: 44px; height: 44px; border-radius: var(--kose-2); display: inline-flex; align-items: center; justify-content: center; background: var(--yuzey-3); color: var(--yazi-2); }
  .yuvarlak.evet { background: var(--vurgu); color: var(--vurgu-ustu); --odak-renk: currentColor; --odak-ic: -4px; }
  .yuvarlak:disabled, .geri-cek:disabled { opacity: .38; }
  .bekliyor { display: inline-flex; align-items: center; gap: 4px; color: var(--bekliyor) !important; }
  .geri-cek { flex: none; min-height: 44px; padding: 0 16px; border-radius: var(--kose-2); background: var(--yuzey-3); font-size: .875rem; font-weight: 600; white-space: nowrap; }
  .iskelet-davet { gap: 14px; }
  .isk-av { width: 48px; height: 48px; border-radius: var(--kose-3); flex: none; }
  .isk-metin { flex: 1; min-width: 0; display: grid; gap: 8px; }
  .isk-ad { height: 14px; border-radius: var(--kose-0); }
  .isk-alt { height: 11px; width: 42%; border-radius: var(--kose-0); }
  .isk-dugme { flex: 1 1 7.5rem; height: 48px; border-radius: var(--kose-2); }
</style>
