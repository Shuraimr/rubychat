<!--
  Members screen (design 22/06): filter chips (Tümü / Yöneticiler / Davetli / Yasaklı), an invite card with inline validation & retry,
  and grouped member list (swipe left = Çıkar with confirmation / Yasakla where my power allows).
  Centered readable column on wide desktop screens; full-screen layer inside the room (Android back closes it).
  Üyeler ekranı (tasarım 22/06): süzgeç çipleri (Tümü / Yöneticiler / Davetli / Yasaklı), satır içi doğrulama ve yeniden dene destekli
  davet kartı ve gruplu üye listesi (sola kaydır = onaylı Çıkar / Yasakla, yetkim izin veriyorsa).
  Geniş masaüstü ekranlarda ortalı okunur sütun; oda içinde tam ekran katman (Android geri tuşu kapatır).
-->
<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { Uye } from "../api/tipler";
  import Baslik from "../bilesenler/Baslik.svelte";
  import BosDurum, { hataCoz, zamanAsimli, type FormHata } from "../bilesenler/BosDurum.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import SilOnay from "../bilesenler/SilOnay.svelte";
  import UyeSatiri from "../bilesenler/UyeSatiri.svelte";
  import YasaklaPenceresi from "../bilesenler/YasaklaPenceresi.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { kullaniciKartiAc } from "../durum/kullaniciKarti.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { rolAdi, uyeler } from "../durum/uyeler.svelte";
  import { artanSinir } from "../ertele.svelte";
  import { kayCik, kayGir } from "../gecis";
  import { geriKaydir } from "../geriKaydir";
  import { t } from "../i18n";

  let { odaId, onkapat }: { odaId: string; onkapat: () => void } = $props();

  type Sekme = "tumu" | "yonetici" | "davetli" | "yasakli";
  let sekme = $state<Sekme>("tumu");
  let davetAcik = $state(false);
  let davetKimlik = $state("");
  let davetHata = $state<FormHata | null>(null);
  let mesgul = $state(false);
  let islemMesgul = $state(false);
  let cikarHedef = $state<Uye | null>(null);
  let yasaklanacak = $state<Uye | null>(null);
  let kenar = $state(false);
  let katman = 0;
  let kapandi = false;

  onMount(() => {
    katman = gezinme.katmanAc(() => onkapat());
    void uyeler.yukle(odaId);
  });
  onDestroy(() => {
    kapandi = true;
    gezinme.katmanBirak(katman);
  });

  const d = $derived(uyeler.al(odaId));
  const yetki = $derived(d.yetki);
  const katilmis = $derived(d.liste.filter((u) => u.uyelik === "join").sort((a, b) => b.guc - a.guc || a.ad.localeCompare(b.ad, "tr")));
  const davetliler = $derived(d.liste.filter((u) => u.uyelik === "invite"));
  const yasaklilar = $derived(d.liste.filter((u) => u.uyelik === "ban"));
  const yoneticiler = $derived(katilmis.filter((u) => rolAdi(u.guc) !== "uye"));
  const gorunen = $derived(sekme === "tumu" ? katilmis : sekme === "yonetici" ? yoneticiler : sekme === "davetli" ? davetliler : yasaklilar);
  const sinir = artanSinir({ toplam: () => gorunen.length, ilk: 20, adim: 40, sure: "--sure-ekran" });
  const gorunenDilim = $derived(gorunen.slice(0, sinir.deger));
  const yasakSekmesi = $derived(yasaklilar.length > 0 || !!yetki?.yasaklayabilir);

  // Skeleton only after 400 ms of waiting so cached/local rooms never flash shimmer rows.
  // Hızlı yerel okumalarda parıltı yanıp sönmesin diye iskeleti yalnızca 400 ms sonra göster.
  let iskeletZamani = $state(false);
  $effect(() => {
    if (!(d.yukleniyor && d.liste.length === 0)) {
      iskeletZamani = false;
      return;
    }
    const z = setTimeout(() => (iskeletZamani = true), 400);
    return () => clearTimeout(z);
  });

  async function davetGonder() {
    if (mesgul) return;
    const k = davetKimlik.trim();
    if (!k) {
      davetHata = { metin: t("ayarlar.hataKimlikBos"), tekrarlanabilir: false };
      return;
    }
    if (!/^@[^:\s]+:[^\s]+$/.test(k)) {
      davetHata = { metin: t("uyeler.davetGecersiz"), tekrarlanabilir: false };
      return;
    }
    if (k.toLowerCase() === oturum.ben?.kullaniciId.toLowerCase()) {
      davetHata = { metin: t("ayarlar.hataKendinDavet"), tekrarlanabilir: false };
      return;
    }
    mesgul = true;
    davetHata = null;
    try {
      await zamanAsimli(uyeler.davet(odaId, k));
      if (kapandi) return;
      bildirim.goster(t("uyeler.davetGonderildi"), 2500, { tur: "tamam" });
      davetKimlik = "";
      davetAcik = false;
    } catch (err) {
      if (!kapandi) davetHata = hataCoz(err);
    } finally {
      mesgul = false;
    }
  }

  function davetEt(e: SubmitEvent) {
    e.preventDefault();
    void davetGonder();
  }

  async function yap(f: () => Promise<unknown>, tamam: string) {
    if (islemMesgul) return;
    islemMesgul = true;
    try {
      await zamanAsimli(f());
      if (!kapandi) bildirim.goster(tamam, 2500, { tur: "tamam" });
    } catch (err) {
      if (!kapandi) bildirim.goster(hataCoz(err).metin, 5000, { tur: "hata" });
    } finally {
      islemMesgul = false;
    }
  }
</script>

<div class="ekran" in:kayGir|global out:kayCik|global use:geriKaydir={{ etkin: () => gezinme.katmanUstteMi(katman), geri: () => gezinme.katmanKapat(katman) }}>
  <Baslik baslik="{t('uyeler.baslik')} {katilmis.length || ''}" geri={() => gezinme.katmanKapat(katman)} {kenar} />
  <div class="hapler" role="group" aria-label={t("uyeler.baslik")}>
    <button type="button" class="hap" class:aktif={sekme === "tumu"} onclick={() => (sekme = "tumu")}>{t("uyeler.tumu")}</button>
    <button type="button" class="hap" class:aktif={sekme === "yonetici"} onclick={() => (sekme = "yonetici")}>{t("uyeler.yoneticiler")}{#if yoneticiler.length}<span class="sayi">{yoneticiler.length}</span>{/if}</button>
    {#if davetliler.length > 0}<button type="button" class="hap" class:aktif={sekme === "davetli"} onclick={() => (sekme = "davetli")}>{t("uyeler.davetli")}<span class="sayi">{davetliler.length}</span></button>{/if}
    {#if yasakSekmesi}<button type="button" class="hap" class:aktif={sekme === "yasakli"} onclick={() => (sekme = "yasakli")}>{t("uyeler.yasakli")}{#if yasaklilar.length}<span class="sayi">{yasaklilar.length}</span>{/if}</button>{/if}
  </div>

  <div class="ay-icerik" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    {#if yetki?.davetEdebilir && sekme !== "yasakli"}
      <section class="ay-bolum">
        <div class="ay-kart">
          <button type="button" class="ay-satir dugme" data-dalga onclick={() => { davetAcik = !davetAcik; davetHata = null; }}>
            <span class="ay-simge" style:--r="var(--tas-safir)"><Ikon ad="kisiEkle" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("uyeler.davetEt")}</strong></span>
            <Ikon ad={davetAcik ? "kapat" : "artik"} boyut={20} />
          </button>
          {#if davetAcik}
            <form class="davet-govde" onsubmit={davetEt} novalidate>
              <div class="davet-satir">
                <span class="alan-kutu davet-girdi" class:hatali={!!davetHata}>
                  <input
                    bind:value={davetKimlik}
                    disabled={mesgul}
                    placeholder={t("uyeler.davetYer")}
                    aria-label={t("uyeler.davetEt")}
                    autocapitalize="off"
                    autocomplete="off"
                    spellcheck="false"
                    oninput={() => (davetHata = null)}
                  />
                </span>
                <button class="buton birincil kucuk" type="submit" disabled={mesgul}>
                  {#if mesgul}<span class="yuklenme"></span>{/if}{t("uyeler.davetGonder")}
                </button>
              </div>
              {#if davetHata}
                <div class="alan-hata-kutu" role="alert">
                  <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{davetHata.metin}</span></span>
                  {#if davetHata.tekrarlanabilir}
                    <div class="alan-hata-eylem">
                      <button type="button" class="buton metin" disabled={mesgul} onclick={() => void davetGonder()}>{t("eylem.yenidenDene")}</button>
                    </div>
                  {/if}
                </div>
              {/if}
            </form>
          {/if}
        </div>
      </section>
    {/if}

    {#if d.hata && d.liste.length === 0}
      <BosDurum maskot="hata" baslik={t("uyeler.hata")} metin={t("uyeler.hataAlt")} eylem={t("eylem.tekrarDene")} onEylem={() => void uyeler.yukle(odaId)} />
    {:else if d.yukleniyor && d.liste.length === 0}
      {#if iskeletZamani}
        <section class="ay-bolum" aria-busy="true" aria-label={t("ayarlar.yukleniyor")}>
          <div class="ay-kart">
            {#each [0, 1, 2, 3, 4] as i (i)}
              <div class="ay-iskelet">
                <span class="ay-iskelet-daire parilti"></span>
                <span class="ay-iskelet-metin">
                  <span class="ay-iskelet-satir parilti" style:width="{42 + i * 9}%"></span>
                  <span class="ay-iskelet-satir kisa parilti"></span>
                </span>
              </div>
            {/each}
          </div>
        </section>
      {/if}
    {:else if gorunen.length === 0}
      {#if sekme === "yasakli"}
        <BosDurum maskot="kilit" baslik={t("uyeler.yasakBosBaslik")} metin={t("uyeler.yasakBosAlt")} />
      {:else}
        <BosDurum maskot="arama" boyut={96} baslik={t("uyeler.bosBaslik")} />
      {/if}
    {:else}
      <section class="ay-bolum">
        <div class="ay-kart">
          {#each gorunenDilim as u (u.kullaniciId)}
            {#if sekme === "yasakli"}
              <UyeSatiri uye={u} sec={() => kullaniciKartiAc(u.kullaniciId, odaId, u.ad, u.avatarMxc)}>
                {#snippet sag()}
                  <button
                    type="button"
                    class="buton cizgili kucuk"
                    disabled={islemMesgul}
                    onclick={(e) => { e.stopPropagation(); void yap(() => uyeler.yasagiKaldir(odaId, u.kullaniciId), t("uyeler.yasagiKaldirildi")); }}
                  >{t("uyeler.yasagiKaldir")}</button>
                {/snippet}
              </UyeSatiri>
            {:else}
              <UyeSatiri
                uye={u}
                susturulmus={uyeler.susturulmus(odaId, u)}
                sec={() => kullaniciKartiAc(u.kullaniciId, odaId, u.ad, u.avatarMxc)}
                cikarabilir={uyeler.atabilir(odaId, u)}
                yasaklayabilir={uyeler.yasaklayabilir(odaId, u)}
                cikar={() => (cikarHedef = u)}
                yasakla={() => (yasaklanacak = u)}
              />
            {/if}
          {/each}
        </div>
      </section>
    {/if}
  </div>
</div>

{#if cikarHedef}
  {@const hedef = cikarHedef}
  <SilOnay
    baslik={t("ayarlar.uyeCikarBaslik", { ad: hedef.ad })}
    metin={t("ayarlar.uyeCikarOnay")}
    eylem={t("uyeler.cikar")}
    onay={() => void yap(() => uyeler.cikar(odaId, hedef.kullaniciId), t("uyeler.cikarildi"))}
    onkapat={() => (cikarHedef = null)}
  />
{/if}

{#if yasaklanacak}
  <YasaklaPenceresi {odaId} kullaniciId={yasaklanacak.kullaniciId} ad={yasaklanacak.ad} avatarMxc={yasaklanacak.avatarMxc} onkapat={() => (yasaklanacak = null)} />
{/if}

<style>
  .ekran { container-type: inline-size; touch-action: pan-y; position: absolute; inset: 0; z-index: 20; display: flex; flex-direction: column; background: var(--zemin); }
  .hapler { flex: none; display: flex; gap: 8px; padding: 4px 1rem 12px; overflow-x: auto; scrollbar-width: none; }
  .hapler::-webkit-scrollbar { display: none; }
  @container (min-width: 760px) {
    .hapler { padding-inline: max(1.5rem, calc((100% - 45rem) / 2)); }
  }
  .hap {
    flex: none; display: inline-flex; align-items: center; gap: 8px; min-height: 2.75rem; padding: 0 .875rem;
    border-radius: 1.375rem; background: var(--yuzey-2); font-size: .875rem; font-weight: 500; white-space: nowrap;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) { .hap:not(.aktif):hover { background: var(--yuzey-3); } }
  .hap.aktif { background: color-mix(in srgb, var(--vurgu) 18%, var(--zemin)); color: var(--vurgu); font-weight: 600; }
  .sayi { color: var(--yazi-2); font-weight: 400; }
  .hap.aktif .sayi { color: inherit; }
  .davet-govde { display: grid; gap: 10px; padding: 12px 14px; }
  .davet-satir { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .davet-girdi { flex: 1 1 11rem; min-height: 48px; background: var(--yuzey-1); }
</style>
