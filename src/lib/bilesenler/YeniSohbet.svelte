<!--
  "Yeni sohbet" sheet. Type a name, a username or a full Matrix id: the server's user directory is searched as you type
  (`kullanici_ara`), a full id (or "name" → @name:my-server) is offered as the first row, and with an empty field the people you
  already talk to are listed. A tap opens the person's profile in the same card (2026-12-17: it used to invite them at once): a picture that
  can be enlarged, name, id, and only then "Mesaj isteği gönder" (or "Sohbeti aç" when a DM exists). Backend: `kullanici_profili`, `dm_ac`.
  Shows inline validation and retryable error banners without losing the typed query.
  "Yeni sohbet" sayfası. Ad, kullanıcı adı ya da tam Matrix kimliği yaz: yazdıkça sunucunun kullanıcı dizini aranır
  (`kullanici_ara`), tam kimlik (ya da "ad" → @ad:benim-sunucum) ilk satırda önerilir; alan boşken zaten konuştuğun kişiler listelenir.
  Dokununca kişinin profili aynı kartta açılır (2026-12-17: eskiden kişiyi hemen davet ediyordu): büyütülebilen fotoğraf, ad, kimlik ve
  ancak ondan sonra "Mesaj isteği gönder" (DM varsa "Sohbeti aç"). Arka uç: `kullanici_profili`, `dm_ac`.
  Satır içi doğrulama ve yazılan sorguyu koruyan yeniden dene destekli hata şeritleri gösterir.
-->
<script lang="ts">
  import { onDestroy } from "svelte";
  import { dmAc, kullaniciAra, kullaniciProfili } from "../api/komutlar";
  import type { BulunanKisi, KisiProfili } from "../api/tipler";
  import { duzen } from "../durum/duzen.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { odalar } from "../durum/odalar.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { t } from "../i18n";
  import AltSayfa from "./AltSayfa.svelte";
  import Avatar from "./Avatar.svelte";
  import { hataCoz, zamanAsimli, type FormHata } from "./BosDurum.svelte";
  import Ikon from "./Ikon.svelte";
  import ProfilAvatar from "./ProfilAvatar.svelte";

  // `kisayol`: on wide screens there is no dock "Yeni" menu, so the sheet carries group and space creation. Discover lives on the side rail;
  // only the compact layout (room strip instead of the rail) keeps it here, so it is never in two places and never missing.
  // `kisayol`: geniş ekranda dock'taki "Yeni" menüsü yok; sayfa grup ve alan oluşturmayı taşır. Keşfet yan raydadır; yalnızca kompakt
  // düzen (ray yerine oda şeridi) onu burada tutar: hiçbir zaman iki yerde olmaz, hiçbir zaman da kaybolmaz.
  let {
    onkapat: ustKapat,
    kisayol,
    gomulu = false,
  }: {
    onkapat: () => void;
    kisayol?: (s: "kesfet" | "grup" | "alan") => void;
    /** Render only the form body without AltSayfa (used inside the desktop New menu card) · AltSayfa olmadan yalnızca form gövdesini çizer (masaüstü Yeni menüsü kartı içinde kullanılır) */
    gomulu?: boolean;
  } = $props();

  const kisayollar = $derived(
    (duzen.kompakt ? [["kesfet", "pusula"], ["grup", "sohbet"], ["alan", "izgara"]] : [["grup", "sohbet"], ["alan", "izgara"]]) as ["kesfet" | "grup" | "alan", "pusula" | "sohbet" | "izgara"][],
  );
  let sorgu = $state("");
  let sonuclar = $state<BulunanKisi[]>([]);
  let araniyor = $state(false);
  let aramaIskelet = $state(false);
  let aramaHata = $state<FormHata | null>(null);
  let aramaTetik = $state(0);
  let mesgul = $state<string | null>(null);
  let islemHata = $state<FormHata | null>(null);
  let sonHedef = $state<string | null>(null);
  let alanHata = $state<string | null>(null);

  // Set when the sheet closes (by us or by back / scrim): a late answer must not pull the person into a room afterwards.
  // Sayfa kapanınca (bizden ya da geri / perdeden) kurulur: geç gelen yanıt kişiyi sonradan bir odaya çekmemeli.
  let kapandi = false;
  const onkapat = () => {
    kapandi = true;
    ustKapat();
  };
  onDestroy(() => {
    kapandi = true;
  });

  const benimSunucum = $derived(oturum.ben?.kullaniciId.split(":").slice(1).join(":") ?? "");
  const kendimMi = $derived.by(() => {
    const s = sorgu.trim().toLowerCase();
    if (!s || !oturum.ben) return false;
    const kendiId = oturum.ben.kullaniciId.toLowerCase();
    const kendiAd = kendiId.replace(/^@/, "").split(":")[0];
    return s === kendiId || s === kendiAd || s === `@${kendiAd}`;
  });
  // A typed id, or a bare username on my own server. · Yazılan kimlik ya da kendi sunucumda düz kullanıcı adı.
  const dogrudan = $derived.by(() => {
    const s = sorgu.trim();
    let aday: string | null = null;
    if (/^@[^:\s]+:[^\s]+$/.test(s)) aday = s;
    else if (/^@?[a-z0-9._=\-/+]+$/i.test(s) && benimSunucum) aday = `@${s.replace(/^@/, "").toLowerCase()}:${benimSunucum}`;
    // Never offer a chat with yourself. · Kendinle sohbet asla önerilmez.
    if (aday && aday.toLowerCase() === oturum.ben?.kullaniciId.toLowerCase()) return null;
    return aday;
  });
  const sonKisiler = $derived(odalar.liste.filter((o) => o.dm && !o.davet).slice(0, 8));
  const listede = $derived(new Set(sonuclar.map((k) => k.kullaniciId.toLowerCase())));

  let tur = 0;
  $effect(() => {
    aramaTetik;
    const s = sorgu.trim();
    if (s.length < 2) {
      // Invalidates a search still on the network, or its late answer would refill the cleared box. · Ağdaki aramayı geçersiz kılar; yoksa geç yanıtı temizlenen kutuyu yeniden doldururdu.
      ++tur;
      sonuclar = [];
      araniyor = false;
      aramaIskelet = false;
      aramaHata = null;
      return;
    }
    araniyor = true;
    aramaIskelet = false;
    aramaHata = null;
    const bu = ++tur;
    const iskeletZ = setTimeout(() => {
      if (bu === tur && !kapandi && araniyor && sonuclar.length === 0) aramaIskelet = true;
    }, 400);
    const zamanlayici = setTimeout(async () => {
      try {
        const r = await zamanAsimli(kullaniciAra(s), 15_000);
        if (bu === tur && !kapandi) sonuclar = r.filter((k) => k.kullaniciId !== oturum.ben?.kullaniciId);
      } catch (err) {
        if (bu === tur && !kapandi) {
          sonuclar = [];
          aramaHata = hataCoz(err);
        }
      } finally {
        clearTimeout(iskeletZ);
        if (bu === tur && !kapandi) {
          araniyor = false;
          aramaIskelet = false;
        }
      }
    }, 300);
    return () => {
      clearTimeout(zamanlayici);
      clearTimeout(iskeletZ);
    };
  });

  // ---- Profile preview · Profil önizlemesi ----
  // What the search row already knew is shown at once; the server's answer fills in the rest (and whether a DM exists).
  // Arama satırının zaten bildiği hemen gösterilir; sunucunun cevabı gerisini (ve DM olup olmadığını) doldurur.
  let profil = $state<(KisiProfili & { yukleniyor: boolean }) | null>(null);
  let profilTur = 0;
  async function profilAc(kimlik: string, ad: string | null = null, avatarMxc: string | null = null) {
    if (kimlik.toLowerCase() === oturum.ben?.kullaniciId.toLowerCase()) {
      alanHata = t("ayarlar.hataKendin");
      return;
    }
    alanHata = null;
    islemHata = null;
    const bu = ++profilTur;
    profil = { kullaniciId: kimlik, ad, avatarMxc, dmOda: null, yukleniyor: true };
    try {
      const p = await zamanAsimli(kullaniciProfili(kimlik), 10_000);
      if (bu !== profilTur || kapandi || !profil) return;
      profil = { kullaniciId: p.kullaniciId, ad: p.ad ?? ad, avatarMxc: p.avatarMxc ?? avatarMxc, dmOda: p.dmOda, yukleniyor: false };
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

  async function baslat(kimlik: string) {
    if (mesgul) return;
    if (kimlik.toLowerCase() === oturum.ben?.kullaniciId.toLowerCase()) {
      alanHata = t("ayarlar.hataKendin");
      return;
    }
    mesgul = kimlik;
    sonHedef = kimlik;
    alanHata = null;
    islemHata = null;
    try {
      const id = await zamanAsimli(dmAc(kimlik));
      if (kapandi) return;
      onkapat();
      gezinme.odaAc(id);
    } catch (err) {
      if (kapandi) return;
      islemHata = hataCoz(err);
    } finally {
      mesgul = null;
    }
  }

  function odaAc(id: string) {
    onkapat();
    gezinme.odaAc(id);
  }

  function gonder(e: SubmitEvent) {
    e.preventDefault();
    const s = sorgu.trim();
    if (!s) {
      alanHata = t("ayarlar.hataKimlikBos");
      return;
    }
    if (kendimMi) {
      alanHata = t("ayarlar.hataKendin");
      return;
    }
    const ilk = dogrudan ?? sonuclar[0]?.kullaniciId;
    if (!ilk) {
      alanHata = t("yeniSohbet.gecersiz");
      return;
    }
    void profilAc(ilk, sonuclar.find((k) => k.kullaniciId === ilk)?.ad ?? null, sonuclar.find((k) => k.kullaniciId === ilk)?.avatarMxc ?? null);
  }
</script>

{#snippet profilGovde(p: KisiProfili & { yukleniyor: boolean })}
  {@const ad = p.ad ?? p.kullaniciId.replace(/^@/, "").split(":")[0]}
  <div class="profil">
    <div class="profil-ust">
      <ProfilAvatar harf={ad.charAt(0).toUpperCase() || "#"} mxc={p.avatarMxc} anahtar={p.kullaniciId} boyut={96} />
      <div class="profil-ad">
        <strong>{ad}</strong>
        <span>{p.kullaniciId}</span>
      </div>
    </div>
    {#if p.yukleniyor}
      <p class="aciklama" aria-live="polite"><span class="isk-satir parilti"></span><span class="sr">{t("profil.yukleniyor")}</span></p>
    {:else}
      <p class="aciklama">{t(p.dmOda ? "profil.varAciklama" : "profil.istekAciklama")}</p>
    {/if}
    {#if islemHata}
      <div class="alan-hata-kutu" role="alert">
        <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{islemHata.metin}</span></span>
      </div>
    {/if}
    <div class="profil-eylem">
      <button type="button" class="buton metin" onclick={profilKapat}>{t("eylem.iptal")}</button>
      {#if p.dmOda}
        <button type="button" class="buton birincil" onclick={() => odaAc(p.dmOda!)}>{t("profil.sohbetiAc")}</button>
      {:else}
        <button type="button" class="buton birincil" disabled={!!mesgul || p.yukleniyor} onclick={() => void baslat(p.kullaniciId)}>
          {#if mesgul === p.kullaniciId}<span class="yuklenme"></span>{/if}{t("profil.istekGonder")}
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
    <div class="alan">
      <label class="alan-kutu ara" class:hatali={!!alanHata}>
        <Ikon ad="ara" boyut={20} />
        <input
          bind:value={sorgu}
          placeholder={t("yeniSohbet.araYer")}
          aria-label={t("yeniSohbet.araYer")}
          autocapitalize="off"
          autocomplete="off"
          spellcheck="false"
          enterkeyhint="go"
          oninput={() => { alanHata = null; islemHata = null; }}
        />
        {#if araniyor}
          <span class="yuklenme"></span>
        {:else if sorgu}
          <button type="button" class="simge-dugme temizle" aria-label={t("eylem.temizle")} onclick={() => { sorgu = ""; alanHata = null; islemHata = null; }}>
            <Ikon ad="kapat" boyut={16} />
          </button>
        {/if}
      </label>
      {#if alanHata}
        <span class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} /><span>{alanHata}</span></span>
      {/if}
    </div>

    {#if islemHata}
      <div class="alan-hata-kutu" role="alert">
        <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{islemHata.metin}</span></span>
        {#if islemHata.tekrarlanabilir && sonHedef}
          <div class="alan-hata-eylem">
            <button type="button" class="buton metin" disabled={!!mesgul} onclick={() => sonHedef && void baslat(sonHedef)}>{t("eylem.yenidenDene")}</button>
          </div>
        {/if}
      </div>
    {/if}

    {#if aramaHata && !dogrudan}
      <div class="alan-hata-kutu" role="alert">
        <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{aramaHata.metin}</span></span>
        {#if aramaHata.tekrarlanabilir}
          <div class="alan-hata-eylem">
            <button type="button" class="buton metin" onclick={() => aramaTetik++}>{t("eylem.yenidenDene")}</button>
          </div>
        {/if}
      </div>
    {/if}

    {#if kisayol && !sorgu.trim()}
      <ul class="liste">
        {#each kisayollar as [id, ikon] (id)}
          <li><button class="satir" type="button" onclick={() => kisayol(id)}><span class="yer"><Ikon ad={ikon} boyut={22} /></span><span class="metin"><b>{t(`dock.${id}`)}</b></span></button></li>
        {/each}
      </ul>
    {/if}

    <ul class="liste">
      {#if kendimMi}
        <li class="bos">{t("ayarlar.hataKendin")}</li>
      {:else if dogrudan && !listede.has(dogrudan.toLowerCase())}
        <li>
          <button class="satir" type="button" disabled={!!mesgul} onclick={() => void profilAc(dogrudan!)}>
            <span class="yer"><Ikon ad="kisi" boyut={22} /></span>
            <span class="metin"><b>{dogrudan}</b><small>{t("yeniSohbet.dogrudan")}</small></span>
            {#if mesgul === dogrudan}<span class="yuklenme"></span>{/if}
          </button>
        </li>
      {/if}
      {#each sonuclar as k (k.kullaniciId)}
        <li>
          <button class="satir" type="button" disabled={!!mesgul} onclick={() => void profilAc(k.kullaniciId, k.ad, k.avatarMxc)}>
            <Avatar harf={(k.ad ?? k.kullaniciId.slice(1)).slice(0, 1).toUpperCase()} mxc={k.avatarMxc} boyut={40} />
            <span class="metin"><b>{k.ad ?? k.kullaniciId}</b>{#if k.ad}<small>{k.kullaniciId}</small>{/if}</span>
            {#if mesgul === k.kullaniciId}<span class="yuklenme"></span>{/if}
          </button>
        </li>
      {/each}
      {#if aramaIskelet && sonuclar.length === 0}
        {#each [0, 1, 2] as i (i)}
          <li class="iskelet-satir" aria-hidden="true">
            <span class="isk-av parilti"></span>
            <span class="isk-metin">
              <span class="isk-ad parilti" style:width="{46 + i * 14}%"></span>
              <span class="isk-alt parilti" style:width="{60 - i * 8}%"></span>
            </span>
          </li>
        {/each}
      {/if}
      {#if sorgu.trim().length >= 2 && !araniyor && !aramaHata && !kendimMi && sonuclar.length === 0 && !dogrudan}
        <li class="bos">{t("yeniSohbet.yok")}</li>
      {/if}
      {#if !sorgu.trim() && sonKisiler.length}
        <li class="baslik">{t("yeniSohbet.son")}</li>
        {#each sonKisiler as o (o.id)}
          <li>
            <button class="satir" type="button" onclick={() => odaAc(o.id)}>
              <Avatar harf={o.avatarHarf} mxc={o.avatarMxc} boyut={40} />
              <span class="metin"><b>{o.ad}</b></span>
            </button>
          </li>
        {/each}
      {/if}
    </ul>
    <p class="alt">{t("yeniSohbet.alt")}</p>
  </form>
  {/if}
{/snippet}

{#if gomulu}
  {@render govde()}
{:else}
  <AltSayfa baslik={t("yeniSohbet.baslik")} {onkapat}>
    {@render govde()}
  </AltSayfa>
{/if}

<style>
  .form { display: grid; gap: 12px; }
  .ara { display: flex; align-items: center; gap: 10px; padding: 0 4px 0 14px; color: var(--yazi-2); }
  .ara input { flex: 1; min-width: 0; height: 48px; background: none; border: 0; outline: none; color: var(--yazi); font-size: 1rem; }
  .temizle { color: var(--yazi-2); }
  .liste { list-style: none; margin: 0 -8px; padding: 0; display: grid; gap: 2px; }
  .satir {
    width: 100%; min-height: 56px; display: flex; align-items: center; gap: 12px; padding: 8px; border-radius: 16px; text-align: left; color: var(--yazi);
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) { .satir:not(:disabled):hover { background: var(--yuzey-2); } }
  .satir:focus-visible { background: var(--yuzey-2); }
  .satir:disabled { opacity: .55; }
  .yer { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: var(--ton); color: var(--ton-ustu); flex: none; }
  .metin { flex: 1; min-width: 0; display: grid; }
  .metin b, .metin small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .metin b { font-weight: 600; font-size: .9375rem; }
  .metin small { font-size: .8125rem; color: var(--yazi-2); }
  .baslik { padding: 12px 8px 4px; font-size: .8125rem; font-weight: 600; color: var(--yazi-2); }
  .bos { padding: 16px 8px; font-size: .875rem; color: var(--yazi-2); text-align: center; }
  .iskelet-satir { min-height: 56px; display: flex; align-items: center; gap: 12px; padding: 8px; }
  .isk-av { width: 40px; height: 40px; border-radius: 12px; flex: none; }
  .isk-metin { flex: 1; min-width: 0; display: grid; gap: 6px; }
  .isk-ad { height: 13px; border-radius: 6px; }
  .isk-alt { height: 11px; border-radius: 5px; }
  .alt { font-size: .8125rem; line-height: 1.45; color: var(--yazi-2); }
  .profil { display: grid; gap: 16px; }
  .profil-ust { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; }
  .profil-ad { flex: 1; min-width: 10rem; display: grid; gap: 2px; }
  .profil-ad strong { font-size: 1.25rem; font-weight: 600; overflow-wrap: anywhere; }
  .profil-ad span { font-size: .875rem; color: var(--yazi-2); overflow-wrap: anywhere; }
  .aciklama { margin: 0; font-size: .875rem; line-height: 1.45; color: var(--yazi-2); min-height: 2.6em; }
  .isk-satir { display: block; height: 12px; width: 80%; border-radius: 6px; margin-top: 4px; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  /* "İptal" goes back to the search (the card's own back arrow leads to the New menu). · "İptal" aramaya döner (kartın kendi geri oku Yeni menüsüne gider). */
  .profil-eylem { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
  .profil-eylem .buton { width: auto; flex: 0 1 auto; }
</style>
