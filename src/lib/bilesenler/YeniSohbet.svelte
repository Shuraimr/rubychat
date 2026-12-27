<!--
  "Yeni sohbet" sheet. Type a name, a username or a full Matrix id (`KisiAra`); with an empty field the people you already talk to are listed.
  A tap opens the person's profile in the same card (2026-12-17: it used to invite them at once): a picture that can be enlarged, name, id, and
  only then "Mesaj isteği gönder" (or "Sohbeti aç" when a DM exists, "Daveti kabul et" when they already wrote to me).
  "Yeni sohbet" sayfası. Ad, kullanıcı adı ya da tam Matrix kimliği yaz (`KisiAra`); alan boşken zaten konuştuğun kişiler listelenir.
  Dokununca kişinin profili aynı kartta açılır (2026-12-17: eskiden kişiyi hemen davet ediyordu): büyütülebilen fotoğraf, ad, kimlik ve ancak
  ondan sonra "Mesaj isteği gönder" (DM varsa "Sohbeti aç", bana zaten yazmışsa "Daveti kabul et").
-->
<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { dmAc, kullaniciEngelle, kullaniciProfili } from "../api/komutlar";
  import type { BulunanKisi, KisiProfili } from "../api/tipler";
  import { gezinme } from "../durum/gezinme.svelte";
  import { KisiArama, kimlikAdi, konustuklarim } from "../durum/kisiArama.svelte";
  import { odalar } from "../durum/odalar.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { t } from "../i18n";
  import AltSayfa from "./AltSayfa.svelte";
  import { hataCoz, zamanAsimli } from "./BosDurum.svelte";
  import Ikon from "./Ikon.svelte";
  import KisiAra from "./KisiAra.svelte";
  import ProfilAvatar from "./ProfilAvatar.svelte";

  let {
    onkapat,
    gomulu = false,
    ara = "",
  }: {
    onkapat: () => void;
    /** Render only the form body without AltSayfa (used inside the desktop New menu card) · AltSayfa olmadan yalnızca form gövdesini çizer (masaüstü Yeni menüsü kartı içinde kullanılır) */
    gomulu?: boolean;
    /** Name to start with · Başlangıçta aranacak ad */
    ara?: string;
  } = $props();

  const arama = new KisiArama();
  if (untrack(() => ara)) arama.sorgu = untrack(() => ara);
  let mesgul = $state(false);
  let islemHata = $state<string | null>(null);
  let alanHata = $state<string | null>(null);

  // A late answer must not pull the person into a room after the sheet is gone. · Sayfa gittikten sonra gelen yanıt kişiyi bir odaya çekmemeli.
  let kapandi = false;
  onDestroy(() => {
    kapandi = true;
  });

  // ---- Profile preview · Profil önizlemesi ----
  // What the search row already knew is shown at once; the server's answer fills in the rest (and whether a DM exists).
  // Arama satırının zaten bildiği hemen gösterilir; sunucunun cevabı gerisini (ve DM olup olmadığını) doldurur.
  let profil = $state<(KisiProfili & { yukleniyor: boolean }) | null>(null);
  let profilTur = 0;
  async function profilAc(k: BulunanKisi) {
    if (k.kullaniciId.toLowerCase() === oturum.ben?.kullaniciId.toLowerCase()) return void (alanHata = t("ayarlar.hataKendin"));
    alanHata = null;
    islemHata = null;
    const bu = ++profilTur;
    profil = { ...k, dmOda: null, davetOda: null, engellendi: false, yukleniyor: true };
    try {
      const p = await zamanAsimli(kullaniciProfili(k.kullaniciId), 10_000);
      if (bu === profilTur) profil = { ...p, ad: p.ad ?? k.ad, avatarMxc: p.avatarMxc ?? k.avatarMxc, yukleniyor: false };
    } catch {
      // Still usable: the request button works without the profile. · Yine kullanılabilir: istek düğmesi profil olmadan da çalışır.
      if (bu === profilTur && profil) profil = { ...profil, yukleniyor: false };
    }
  }
  function profilKapat() {
    profilTur++;
    profil = null;
    islemHata = null;
  }

  async function yap(is: () => Promise<void>) {
    if (mesgul) return;
    mesgul = true;
    islemHata = null;
    try {
      await is();
    } catch (e) {
      islemHata = hataCoz(e).metin;
    } finally {
      mesgul = false;
    }
  }

  /** `dm_ac` finds the chat we have, enters the one they invited me to, or opens a new one. · `dm_ac` var olan sohbeti bulur, davet ettikleri sohbete girer ya da yenisini açar. */
  const baslat = (kimlik: string) =>
    yap(async () => {
      const id = await zamanAsimli(dmAc(kimlik), 30_000);
      if (!kapandi) odaAc(id);
    });

  /** Writing to somebody I blocked: lift the block first, the rest of the preview stays. · Engellediğim birine yazmak: önce engeli kaldır, önizlemenin gerisi kalır. */
  const engeliKaldir = (kimlik: string) =>
    yap(async () => {
      await kullaniciEngelle(kimlik, false);
      if (profil?.kullaniciId === kimlik) profil = { ...profil, engellendi: false };
    });

  function sohbeteGit(k: BulunanKisi) {
    const oda = odalar.liste.find((o) => o.dm && !o.davet && o.dmKisi === k.kullaniciId);
    if (oda) odaAc(oda.id);
  }
  function odaAc(id: string) {
    onkapat();
    gezinme.odaAc(id);
  }

  function gonder(e: SubmitEvent) {
    e.preventDefault();
    if (!arama.sorgu.trim()) return void (alanHata = t("ayarlar.hataKimlikBos"));
    if (arama.kendim) return void (alanHata = t("ayarlar.hataKendin"));
    const kimlik = arama.dogrudan?.toLowerCase();
    const bulunan = kimlik ? arama.sonuclar.find((k) => k.kullaniciId.toLowerCase() === kimlik) : arama.sonuclar[0];
    if (bulunan) return void profilAc(bulunan);
    if (arama.dogrudan) return void profilAc({ kullaniciId: arama.dogrudan, ad: null, avatarMxc: null });
    // Still searching: the list is about to answer. · Hâlâ aranıyor: liste birazdan yanıtlayacak.
    if (!arama.araniyor) alanHata = t("yeniSohbet.gecersiz");
  }
</script>

{#snippet profilGovde(p: KisiProfili & { yukleniyor: boolean })}
  {@const ad = p.ad ?? kimlikAdi(p.kullaniciId)}
  <div class="profil">
    <div class="profil-ust">
      <ProfilAvatar harf={ad.charAt(0).toUpperCase() || "#"} mxc={p.avatarMxc} {ad} anahtar={p.kullaniciId} boyut={96} />
      <div class="profil-ad">
        <strong>{ad}</strong>
        <span>{p.kullaniciId}</span>
      </div>
    </div>
    {#if p.yukleniyor}
      <p class="aciklama" aria-live="polite"><span class="isk-satir parilti"></span><span class="sr">{t("profil.yukleniyor")}</span></p>
    {:else}
      <p class="aciklama">{t(p.engellendi ? "engel.onceKaldir" : p.dmOda ? "profil.varAciklama" : p.davetOda ? "profil.davetAciklama" : "profil.istekAciklama")}</p>
    {/if}
    {#if islemHata}
      <div class="alan-hata-kutu" role="alert">
        <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{islemHata}</span></span>
      </div>
    {/if}
    <div class="profil-eylem">
      <button type="button" class="buton metin" onclick={profilKapat}>{t("eylem.iptal")}</button>
      {#if p.engellendi}
        <button type="button" class="buton birincil" disabled={mesgul} onclick={() => void engeliKaldir(p.kullaniciId)}>
          {#if mesgul}<span class="yuklenme"></span>{/if}{t("engel.kaldir")}
        </button>
      {:else if p.dmOda}
        <button type="button" class="buton birincil" onclick={() => odaAc(p.dmOda!)}>{t("profil.sohbetiAc")}</button>
      {:else}
        <button type="button" class="buton birincil" disabled={mesgul || p.yukleniyor} onclick={() => void baslat(p.kullaniciId)}>
          {#if mesgul}<span class="yuklenme"></span>{/if}{t(p.davetOda ? "profil.davetiKabulEt" : "profil.istekGonder")}
        </button>
      {/if}
    </div>
  </div>
{/snippet}

{#snippet govde()}
  {#if profil}
    {@render profilGovde(profil)}
  {:else}
    <form class="form" onsubmit={gonder} novalidate>
      <KisiAra {arama} sec={(k) => void profilAc(k)} hata={alanHata} yazildi={() => (alanHata = null)} oneriler={konustuklarim().slice(0, 8)} oneriBaslik={t("yeniSohbet.son")} oneriSec={sohbeteGit} />
      <p class="alt">{t("yeniSohbet.alt")}</p>
    </form>
  {/if}
{/snippet}

{#if gomulu}
  {@render govde()}
{:else}
  <AltSayfa baslik={t("yeniSohbet.baslik")} {onkapat}>{@render govde()}</AltSayfa>
{/if}

<style>
  .form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .alt { font-size: .8125rem; line-height: 1.45; color: var(--yazi-2); }
  .profil { display: grid; gap: 16px; }
  .profil-ust { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; }
  .profil-ad { flex: 1; min-width: 10rem; display: grid; gap: 2px; }
  .profil-ad strong { font-size: 1.25rem; font-weight: 600; overflow-wrap: anywhere; }
  .profil-ad span { font-size: .875rem; color: var(--yazi-2); overflow-wrap: anywhere; }
  .aciklama { margin: 0; font-size: .875rem; line-height: 1.45; color: var(--yazi-2); min-height: 2.6em; }
  .isk-satir { display: block; height: 12px; width: 80%; border-radius: var(--kose-0); margin-top: 4px; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  /* "İptal" goes back to the search (the card's own back arrow leads to the New menu). · "İptal" aramaya döner (kartın kendi geri oku Yeni menüsüne gider). */
  .profil-eylem { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
  .profil-eylem .buton { width: auto; flex: 0 1 auto; }
</style>
