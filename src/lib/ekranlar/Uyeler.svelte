<!--
  Members screen (design 22/06): filter chips (Tümü / Yöneticiler / Davetli / Yasaklı), who asks to join, "Kişi davet et" (`DavetEt`), and the
  grouped member list (swipe left = Çıkar with confirmation / Yasakla where my power allows; an invitation can be taken back).
  Centered readable column on wide desktop screens; full-screen layer inside the room (Android back closes it).
  Üyeler ekranı (tasarım 22/06): süzgeç çipleri (Tümü / Yöneticiler / Davetli / Yasaklı), katılmak isteyenler, "Kişi davet et" (`DavetEt`) ve
  gruplu üye listesi (sola kaydır = onaylı Çıkar / Yasakla, yetkim izin veriyorsa; davet geri çekilebilir).
  Geniş masaüstü ekranlarda ortalı okunur sütun; oda içinde tam ekran katman (Android geri tuşu kapatır).
-->
<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { Uye } from "../api/tipler";
  import Baslik from "../bilesenler/Baslik.svelte";
  import BosDurum, { hataCoz, zamanAsimli } from "../bilesenler/BosDurum.svelte";
  import DavetEt from "../bilesenler/DavetEt.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import SilOnay from "../bilesenler/SilOnay.svelte";
  import UyeSatiri from "../bilesenler/UyeSatiri.svelte";
  import YasaklaPenceresi from "../bilesenler/YasaklaPenceresi.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { istekler } from "../durum/istekler.svelte";
  import { kullaniciKartiAc } from "../durum/kullaniciKarti.svelte";
  import { rolAdi, uyeler } from "../durum/uyeler.svelte";
  import { artanSinir } from "../ertele.svelte";
  import { kayCik, kayGir } from "../gecis";
  import { geriKaydir } from "../geriKaydir";
  import { t } from "../i18n";

  let { odaId, onkapat }: { odaId: string; onkapat: () => void } = $props();

  type Sekme = "tumu" | "yonetici" | "davetli" | "yasakli";
  let sekme = $state<Sekme>("tumu");
  let davetAcik = $state(false);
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
  const kapidakiler = $derived(istekler.kapidakiler(odaId));
  // The last invitation was answered or taken back: its tab is gone, so is the reason to stand on it. · Son davet yanıtlandı ya da geri çekildi: sekmesi kalktı, üstünde durmanın nedeni de.
  $effect(() => {
    if (sekme === "davetli" && davetliler.length === 0 && !d.yukleniyor) sekme = "tumu";
  });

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

<div class="ekran tus-ortu" in:kayGir|global out:kayCik|global onintrostart={(e) => (katman = gezinme.katmanTazele(katman, () => onkapat(), e))} use:geriKaydir={{ etkin: () => gezinme.katmanUstteMi(katman), geri: () => gezinme.katmanKapat(katman) }}>
  <Baslik baslik={t("uyeler.baslik")} sayi={katilmis.length} geri={() => gezinme.katmanKapat(katman)} {kenar} />
  <div class="hapler" role="group" aria-label={t("uyeler.baslik")}>
    <button type="button" class="hap" class:aktif={sekme === "tumu"} onclick={() => (sekme = "tumu")}>{t("uyeler.tumu")}</button>
    <button type="button" class="hap" class:aktif={sekme === "yonetici"} onclick={() => (sekme = "yonetici")}>{t("uyeler.yoneticiler")}{#if yoneticiler.length}<span class="sayi">{yoneticiler.length}</span>{/if}</button>
    {#if davetliler.length > 0}<button type="button" class="hap" class:aktif={sekme === "davetli"} onclick={() => (sekme = "davetli")}>{t("uyeler.davetli")}<span class="sayi">{davetliler.length}</span></button>{/if}
    {#if yasakSekmesi}<button type="button" class="hap" class:aktif={sekme === "yasakli"} onclick={() => (sekme = "yasakli")}>{t("uyeler.yasakli")}{#if yasaklilar.length}<span class="sayi">{yasaklilar.length}</span>{/if}</button>{/if}
  </div>

  <div class="ay-icerik" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    {#if sekme !== "yasakli" && (yetki?.davetEdebilir || kapidakiler.length > 0)}
      <section class="ay-bolum">
        <div class="ay-kart">
          {#if kapidakiler.length > 0}
            <button type="button" class="ay-satir dugme" data-dalga onclick={() => istekler.ac()}>
              <span class="ay-simge"><Ikon ad="kapi" boyut={20} /></span>
              <span class="ay-metin"><strong>{kapidakiler.length === 1 ? t("istek.kapidaTek", { ad: kapidakiler[0].ad }) : t("istek.bekleyenKisi", { n: kapidakiler.length })}</strong></span>
              <Ikon ad="sagOk" boyut={20} />
            </button>
          {/if}
          {#if yetki?.davetEdebilir}
            <button type="button" class="ay-satir dugme" data-dalga onclick={() => (davetAcik = true)}>
              <span class="ay-simge"><Ikon ad="kisiEkle" boyut={20} /></span>
              <span class="ay-metin"><strong>{t("uyeler.davetEt")}</strong></span>
              <Ikon ad="sagOk" boyut={20} />
            </button>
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
            {@const yasakli = u.uyelik === "ban" && uyeler.yasagiKaldirabilir(odaId, u)}
            {#if yasakli || uyeler.davetiCekebilir(odaId, u)}
              <UyeSatiri uye={u} sec={() => kullaniciKartiAc(u.kullaniciId, odaId, u.ad, u.avatarMxc)}>
                {#snippet sag()}
                  <button
                    type="button"
                    class="buton cizgili kucuk"
                    disabled={islemMesgul}
                    onclick={() => {
                      if (yasakli) void yap(() => uyeler.yasagiKaldir(odaId, u.kullaniciId), t("uyeler.yasagiKaldirildi"));
                      else void yap(() => uyeler.cikar(odaId, u.kullaniciId), t("davet.geriCekildi"));
                    }}
                  >{t(yasakli ? "uyeler.yasagiKaldir" : "istek.geriCek")}</button>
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

{#if davetAcik}<DavetEt {odaId} onkapat={() => (davetAcik = false)} />{/if}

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
  .hapler { flex: none; display: flex; gap: 8px; padding: 4px max(calc(1rem + var(--pay-sag)), calc((100% - 45rem) / 2)) 12px max(calc(1rem + var(--pay-sol)), calc((100% - 45rem) / 2)); overflow-x: auto; scrollbar-width: none; }
  .hapler::-webkit-scrollbar { display: none; }
  @container (min-width: 760px) {
    .hapler { padding-inline: max(1.5rem, calc((100% - 45rem) / 2)); }
  }
  .hap {
    flex: none; display: inline-flex; align-items: center; gap: 8px; min-height: 2.75rem; padding: 0 .875rem;
    border-radius: var(--kose-2); background: var(--yuzey-2); font-size: .875rem; font-weight: 500; white-space: nowrap;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) { .hap:not(.aktif):hover { background: var(--uzerine-2); } }
  .hap.aktif { background: color-mix(in srgb, var(--vurgu) 18%, var(--zemin)); color: var(--vurgu); font-weight: 600; }
  .sayi { color: var(--yazi-2); font-weight: 400; }
  .hap.aktif .sayi { color: inherit; }
</style>
