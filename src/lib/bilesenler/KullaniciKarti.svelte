<!--
  The user card (design 22/07), mounted ONCE in App.svelte and opened from anywhere with `kullaniciKartiAc(kullaniciId, odaId?)`:
  avatar, display name, copyable mxid, Mesaj (open / create the DM) · Bahset (adds @name to the room's draft). With a room context and
  power there, "Bu odada" lists what I may do to them here: role (Yönetici 100 / Moderatör 50 / Üye 0 / Özel…, folded until asked for),
  Sustur, Odadan çıkar, Yasakla. The last row, apart from those, blocks the person for my whole account.
  What cannot be taken back, or is felt by the other person, asks first: a role as high as my own, removing, banning, blocking.
  Buttons the user may not use are HIDDEN, not disabled. Verification state and shared rooms are not shown: the backend has no command for them yet.
  Kullanıcı kartı (tasarım 22/07), App.svelte'te BİR kez bağlanır ve her yerden `kullaniciKartiAc(kullaniciId, odaId?)` ile açılır:
  avatar, görünen ad, kopyalanabilir mxid, Mesaj (DM'i aç / kur) · Bahset (odanın taslağına @ad ekler). Oda bağlamı ve orada yetkim varsa
  "Bu odada" bölümü ona burada ne yapabileceğimi sıralar: yetki (Yönetici 100 / Moderatör 50 / Üye 0 / Özel…; istenene dek katlı),
  Sustur, Odadan çıkar, Yasakla. Onlardan ayrı duran son satır kişiyi bütün hesabım için engeller.
  Geri alınamayan ya da karşıdakinin hissedeceği şey önce sorulur: benimkine eşit yetki, çıkarma, yasaklama, engelleme.
  Kullanıcının kullanamayacağı düğmeler devre dışı değil GİZLİ. Doğrulama durumu ve ortak odalar gösterilmez: arka uçta henüz komut yok.
-->
<script lang="ts">
  import { panoyaYaz } from "../pano";
  import { dmAc, kullaniciEngelle, kullaniciProfili } from "../api/komutlar";
  import { arama } from "../durum/arama.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { kullaniciKarti } from "../durum/kullaniciKarti.svelte";
  import { odalar } from "../durum/odalar.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { rolAdi, uyeler } from "../durum/uyeler.svelte";
  import { zaman } from "../durum/zaman.svelte";
  import { animasyonSonrasi } from "../ertele.svelte";
  import { hareketVar } from "../hareket";
  import { kisiRenk } from "../kisiRenk";
  import { t } from "../i18n";
  import { hataBildir } from "../mesaj/eylemler";
  import AltSayfa from "./AltSayfa.svelte";
  import Ikon, { type IkonAdi } from "./Ikon.svelte";
  import ProfilAvatar from "./ProfilAvatar.svelte";
  import SilOnay from "./SilOnay.svelte";
  import YasaklaPenceresi from "./YasaklaPenceresi.svelte";

  const hedef = $derived(kullaniciKarti.hedef);
  const odaId = $derived(hedef?.odaId);
  const uye = $derived(hedef && odaId ? uyeler.uye(odaId, hedef.kullaniciId) : undefined);
  const yetki = $derived(odaId ? uyeler.al(odaId).yetki : null);
  const ben = $derived(hedef?.kullaniciId === oturum.ben?.kullaniciId);
  const ad = $derived(uye?.ad ?? hedef?.ad ?? (hedef?.kullaniciId ?? "").replace(/^@/, "").split(":")[0]);
  const avatarMxc = $derived(uye?.avatarMxc ?? hedef?.avatarMxc ?? null);

  // Whether a DM already exists decides the button: "Mesaj" opens it, "İstek gönder" invites (it used to invite without saying so).
  // DM'in zaten olup olmadığı düğmeyi belirler: "Mesaj" onu açar, "İstek gönder" davet eder (eskiden söylemeden davet ediyordu).
  let dmOda = $state<string | null | undefined>(undefined);
  let davetli = $state(false);
  $effect(() => {
    const kimlik = hedef?.kullaniciId;
    dmOda = undefined;
    davetli = false;
    engellendi = false;
    soru = null;
    yetkiAcik = ozelAcik = false;
    if (!kimlik) return;
    let gecerli = true;
    kullaniciProfili(kimlik)
      .then((p) => {
        if (!gecerli) return;
        dmOda = p.dmOda;
        davetli = !!p.davetOda;
        engellendi = p.engellendi;
      })
      .catch(() => gecerli && (dmOda = null));
    return () => (gecerli = false);
  });

  let engellendi = $state(false);
  async function engelle(deger: boolean) {
    const kimlik = hedef?.kullaniciId;
    if (!kimlik || mesgul) return;
    mesgul = true;
    try {
      await kullaniciEngelle(kimlik, deger);
      if (deger) zaman.kisiyiUnut(kimlik);
      engellendi = deger;
      bildirim.goster(t(deger ? "engel.engellendi" : "engel.kaldirildi"), 3000, { tur: "tamam" });
    } catch (e) {
      hataBildir(e);
    } finally {
      mesgul = false;
    }
  }

  let yasakAcik = $state(false);
  let yetkiAcik = $state(false);
  let ozelAcik = $state(false);
  let ozelDeger = $state<number | null>(null);
  let mesgul = $state(false);
  /** The question that stands open · Açık duran soru */
  let soru = $state<{ tur: "cikar" | "engelle" } | { tur: "yetki"; guc: number } | null>(null);
  // Defer late-arriving moderation controls until the sheet's enter slide finishes so the phone bottom sheet never changes height mid-flight.
  // Geç gelen yönetim denetimlerini sayfa açılış kayması bitene kadar beklet; telefonda alt sayfa yüksekliği animasyon ortasında zıplamasın.
  let yonetimHazir = $state(true);

  // Load members + my permissions when a room context is given (cached per room). · Oda bağlamı varsa üyeleri + yetkilerimi yükle (oda başına önbellekli).
  $effect(() => {
    const h = hedef;
    const id = odaId;
    if (!h) {
      yonetimHazir = true;
      return;
    }
    if (!id) {
      yonetimHazir = true;
      return;
    }
    const mevcut = uyeler.al(id);
    const onbellekte = Boolean(mevcut.yetki && uyeler.uye(id, h.kullaniciId));
    if (!mevcut.yetki && !mevcut.yukleniyor) void uyeler.yukle(id);
    if (onbellekte || !hareketVar()) {
      yonetimHazir = true;
      return;
    }
    yonetimHazir = false;
    return animasyonSonrasi(() => (yonetimHazir = true), { sure: gezinme.genis ? "--sure-orta" : "--sure-sayfa" });
  });

  function kapat() {
    kullaniciKarti.hedef = null;
    yasakAcik = false;
    soru = null;
  }

  async function kopyala() {
    try {
      await panoyaYaz(hedef?.kullaniciId ?? "");
      bildirim.goster(t("kart.kopyalandi"), 2500, { tur: "tamam" });
    } catch {
      bildirim.goster(t("bildirim.kopyalanamadi"), 4000, { tur: "hata" });
    }
  }

  async function mesajGonder() {
    if (!hedef || mesgul) return;
    mesgul = true;
    try {
      const id = dmOda ?? (await dmAc(hedef.kullaniciId));
      kapat();
      gezinme.odaAc(id);
    } catch (e) {
      bildirim.goster(t("yasakla.hata", { mesaj: (e as { mesaj?: string }).mesaj ?? "" }), 5000, { tur: "hata" });
    } finally {
      mesgul = false;
    }
  }

  function bahset() {
    if (!hedef || !odaId) return;
    odalar.taslakBahisEkle(odaId, hedef.kullaniciId, ad);
    const id = odaId;
    kapat();
    gezinme.odaAc(id);
  }

  /** Run a moderation call; show the server's reason when it refuses. · Bir yönetim çağrısı yap; sunucu reddederse nedenini göster. */
  async function yap(f: () => Promise<unknown>) {
    mesgul = true;
    try {
      await f();
      bildirim.goster(t("kart.yapildi"), 2000, { tur: "tamam" });
    } catch (e) {
      bildirim.goster(t("yasakla.hata", { mesaj: (e as { mesaj?: string }).mesaj ?? "" }), 5000, { tur: "hata" });
    } finally {
      mesgul = false;
    }
  }

  const gucler = $derived(
    [
      { guc: 100, ad: t("kart.yonetici") },
      { guc: 50, ad: t("kart.moderator") },
      { guc: 0, ad: t("kart.uye") },
    ].filter((g) => !yetki || g.guc <= yetki.guc),
  );
  const susturulmus = $derived(!!uye && !!odaId && uyeler.susturulmus(odaId, uye));
  const ozelMi = $derived(!!uye && !susturulmus && ![100, 50, 0].includes(uye.guc));
  const rolMetni = $derived(
    !uye ? "" : susturulmus ? t("uyeler.susturulmus") : ozelMi ? String(uye.guc) : t(`kart.${rolAdi(uye.guc)}`),
  );
  const ozelGecerli = $derived(typeof ozelDeger === "number" && Number.isFinite(ozelDeger) && Math.round(ozelDeger) <= (yetki?.guc ?? 0));

  /** Somebody as powerful as me is out of my reach from then on: the server lets nobody lower an equal. So that one is asked first.
   *  Benim kadar yetkili biri artık elimden çıkar: sunucu kimseye dengini indirtmez. O yüzden bu bir kez sorulur. */
  function yetkiSec(guc: number) {
    if (!odaId || !hedef || !uye || mesgul || guc === uye.guc) return;
    if (guc >= (yetki?.guc ?? 0)) soru = { tur: "yetki", guc };
    else void yetkiVer(guc);
  }
  async function yetkiVer(guc: number) {
    const [oda, kimlik] = [odaId, hedef?.kullaniciId];
    if (!oda || !kimlik) return;
    await yap(() => uyeler.guc(oda, kimlik, guc));
    yetkiAcik = ozelAcik = false;
  }
  function sustur() {
    const [oda, kimlik] = [odaId, hedef?.kullaniciId];
    if (oda && kimlik) void yap(() => uyeler.sustur(oda, kimlik, !susturulmus));
  }
  /** Out of the room, or an invitation taken back · Odadan dışarı ya da geri alınan davet */
  function cikar() {
    const [oda, kimlik] = [odaId, hedef?.kullaniciId];
    if (!oda || !kimlik) return;
    void yap(async () => {
      await uyeler.cikar(oda, kimlik);
      kapat();
    });
  }
  /** What I may do to this person in this room; without any of it the section is not there · Bu odada bu kişiye yapabileceklerim; hiçbiri yoksa bölüm de yok */
  const izin = $derived.by(() => {
    if (!odaId || !uye || ben || !yonetimHazir) return null;
    const i = {
      yetki: uyeler.gucDegistirebilir(odaId, uye),
      sustur: uyeler.susturabilir(odaId, uye),
      cikar: uyeler.atabilir(odaId, uye),
      geriCek: uyeler.davetiCekebilir(odaId, uye),
      yasakla: uyeler.yasaklayabilir(odaId, uye),
      yasagiKaldir: uyeler.yasagiKaldirabilir(odaId, uye),
    };
    return Object.values(i).some(Boolean) ? i : null;
  });
</script>

{#if hedef}
  <AltSayfa baslik={t("profil.baslik")} onkapat={kapat}>
    <section class="kimlik" aria-label={ad} style:--kisi="var(--kisi-{kisiRenk(hedef.kullaniciId)}-zemin)">
      <!-- The whole card wears a little of the person's colour; a wave barely apart from it passes behind the picture -->
      <!-- Kartın bütünü kişinin renginden biraz alır; resmin arkasından, güçlükle seçilen bir dalga geçer -->
      <svg class="dalga" viewBox="0 0 400 160" preserveAspectRatio="none" aria-hidden="true"><path d="M0 62c52-34 104-34 160-6s104 30 152 4 66-22 88-16v116H0z" /><path d="M0 104c66-26 118-14 172 2s116 10 160-10 50-12 68-8v72H0z" /></svg>
      <div class="ust">
        <ProfilAvatar harf={ad.charAt(0).toUpperCase() || "#"} mxc={avatarMxc} {ad} boyut={72} anahtar={hedef.kullaniciId} />
      <div class="adlar">
        <strong>{ad}</strong>
        <button class="mxid kucuk-hedef" onclick={kopyala} aria-label={t("kart.kimlikKopyala")}>{hedef.kullaniciId}<Ikon ad="kopya" boyut={14} /></button>
        {#if uye && uye.uyelik !== "join"}<span class="cip {uye.uyelik === "ban" ? 'hata' : 'bekliyor'}">{uye.uyelik === "ban" ? t("kart.yasakli") : t("kart.davetli")}</span>{/if}
        {#if engellendi}<span class="cip hata">{t("engel.engellendi")}</span>{/if}
      </div>
      </div>
      {#if !ben && (!engellendi || dmOda)}
        <div class="eylemler">
          <button class="buton tonlu" onclick={mesajGonder} disabled={mesgul || dmOda === undefined} data-dalga><Ikon ad="sohbet" boyut={20} />{t(dmOda !== null ? "kart.mesaj" : davetli ? "profil.davetiKabulEt" : "kart.istek")}</button>
          {#if odaId && !engellendi}<button class="buton cizgili" onclick={bahset} data-dalga><Ikon ad="kisi" boyut={20} />{t("kart.bahset")}</button>{/if}
        </div>
      {/if}
    </section>

    {#if izin && odaId && uye}
      <section class="bolum" aria-labelledby="kart-oda">
        <h3 id="kart-oda">{t("kart.buOdada")}</h3>
        <div class="ay-kart satirlar">
          {#if izin.yetki}
            <button type="button" class="ay-satir" aria-expanded={yetkiAcik} data-dalga onclick={() => (yetkiAcik = !yetkiAcik)}>
              <span class="ay-simge" aria-hidden="true"><Ikon ad="kalkan" boyut={20} /></span>
              <span class="ay-metin"><strong>{t("kart.yetki")}</strong></span>
              <span class="deger">{rolMetni}</span>
              <Ikon ad="asagiOk" boyut={18} />
            </button>
            {#if yetkiAcik}
              <div class="roller" role="radiogroup" aria-label={t("kart.yetki")}>
                {#each gucler as g (g.guc)}
                  {@render rol(g.ad, g.guc, uye.guc === g.guc, () => yetkiSec(g.guc))}
                {/each}
                {@render rol(t("kart.ozel"), ozelMi ? uye.guc : null, ozelMi, () => { ozelAcik = !ozelAcik; ozelDeger = uye.guc; })}
                {#if ozelAcik}
                  <form class="ozel" onsubmit={(e) => { e.preventDefault(); if (ozelGecerli) yetkiSec(Math.round(ozelDeger!)); }}>
                    <span class="alan-kutu"><input type="number" inputmode="numeric" bind:value={ozelDeger} max={yetki?.guc} aria-label={t("kart.ozelAlan")} /></span>
                    <button class="buton tonlu" disabled={mesgul || !ozelGecerli}>{t("kart.uygula")}</button>
                  </form>
                {/if}
              </div>
            {/if}
          {/if}
          {#if izin.sustur}
            <button type="button" class="ay-satir" disabled={mesgul} data-dalga onclick={sustur}>
              <span class="ay-simge" aria-hidden="true"><Ikon ad={susturulmus ? "sohbet" : "sesYok"} boyut={20} /></span>
              <span class="ay-metin"><strong>{t(susturulmus ? "kart.sessizden" : "kart.sessize")}</strong><span>{t(susturulmus ? "kart.sessizdenAlt" : "kart.sessizeAlt")}</span></span>
            </button>
          {/if}
          {#if izin.cikar}{@render satir("cikis", t("kart.cikar"), () => (soru = { tur: "cikar" }), true)}{/if}
          {#if izin.geriCek}{@render satir("kapat", t("kart.davetiGeriCek"), cikar)}{/if}
          {#if izin.yasakla}{@render satir("engel", t("kart.yasakla"), () => (yasakAcik = true), true)}{/if}
          {#if izin.yasagiKaldir}{@render satir("onay", t("kart.yasagiKaldir"), () => void yap(() => uyeler.yasagiKaldir(odaId, hedef.kullaniciId)))}{/if}
        </div>
      </section>
    {/if}

    {#if !ben}
      <div class="ay-kart satirlar">
        {#if engellendi}{@render satir("onay", t("engel.kaldir"), () => void engelle(false))}
        {:else}{@render satir("gozKapali", t("engel.engelle"), () => (soru = { tur: "engelle" }), true)}{/if}
      </div>
    {/if}
  </AltSayfa>

  {#if yasakAcik && odaId}
    <YasaklaPenceresi {odaId} kullaniciId={hedef.kullaniciId} {ad} {avatarMxc} onkapat={() => (yasakAcik = false)} onbitti={kapat} />
  {/if}
  {#if soru?.tur === "cikar"}
    <SilOnay baslik={t("ayarlar.uyeCikarBaslik", { ad })} metin={t("ayarlar.uyeCikarOnay")} eylem={t("uyeler.cikar")} onay={cikar} onkapat={() => (soru = null)} />
  {:else if soru?.tur === "engelle"}
    <SilOnay baslik={t("engel.sor", { ad })} metin={t("engel.sorAlt")} eylem={t("engel.engelle")} onay={() => void engelle(true)} onkapat={() => (soru = null)} />
  {:else if soru?.tur === "yetki"}
    {@const guc = soru.guc}
    <SilOnay baslik={t("kart.esitSor", { ad })} metin={t("kart.esitAlt")} eylem={t("kart.esitVer")} tehlike={false} onay={() => void yetkiVer(guc)} onkapat={() => (soru = null)} />
  {/if}
{/if}

{#snippet satir(ikon: IkonAdi, metin: string, calistir: () => void, tehlike = false)}
  <button type="button" class="ay-satir" class:tehlike disabled={mesgul} data-dalga onclick={calistir}>
    <span class="ay-simge" aria-hidden="true"><Ikon ad={ikon} boyut={20} /></span>
    <span class="ay-metin"><strong>{metin}</strong></span>
  </button>
{/snippet}

{#snippet rol(metin: string, guc: number | null, secili: boolean, calistir: () => void)}
  <button type="button" class="ay-satir ay-radyo rol" class:secili role="radio" aria-checked={secili} disabled={mesgul} data-dalga onclick={calistir}>
    <span class="ay-radyo-daire" aria-hidden="true"><span class="ay-radyo-nokta"></span></span>
    <span class="ay-metin"><strong>{metin}</strong></span>
    {#if guc !== null}<span class="deger">{guc}</span>{/if}
  </button>
{/snippet}

<style>
  .kimlik { position: relative; isolation: isolate; display: grid; gap: 1rem; border-radius: var(--kose-3); overflow: hidden; padding: 1rem; background: color-mix(in srgb, var(--kisi) 34%, var(--yuzey-2)); }
  .dalga { position: absolute; z-index: -1; inset: 0; width: 100%; height: 100%; }
  .dalga path { fill: color-mix(in srgb, var(--kisi) 30%, transparent); }
  .ust { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; min-width: 0; }
  .adlar { flex: 1 1 9rem; display: grid; gap: .25rem; min-width: 0; justify-items: start; }
  .adlar strong { font-family: var(--baslik-tipi); font-size: 1.25rem; line-height: 1.3; overflow-wrap: anywhere; }
  .mxid { display: inline-flex; align-items: center; gap: 6px; border-radius: var(--kose-0); font-family: var(--mono-tipi); font-size: .8125rem; color: var(--yazi-2); max-width: 100%; overflow-wrap: anywhere; text-align: left; }
  /* Side by side while the labels fit, one under the other in large text · Etiketler sığdıkça yan yana, büyük yazıda alt alta */
  .eylemler { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr)); gap: 8px; --cizgili-zemin: var(--yuzey-2); }
  .bolum { display: grid; gap: 8px; }
  h3 { font-family: var(--yazi-tipi); font-size: .8125rem; font-weight: 600; color: var(--yazi-2); padding: 0 4px; }
  /* A menu about one person, not a settings page: lower rows · Ayar sayfası değil, tek kişiye ait menü: daha alçak satırlar */
  .satirlar .ay-satir { min-height: 3.5rem; padding-block: .5rem; }
  .ay-satir[aria-expanded] > :global(svg) { margin-left: -.5rem; transition: transform var(--sure-hizli) var(--egri-cikis); }
  .ay-satir[aria-expanded="true"] > :global(svg) { transform: rotate(180deg); }
  .roller { padding: 4px 0 8px; }
  .satirlar .rol { min-height: 2.75rem; align-items: center; padding: .25rem 1rem .25rem 1.625rem; gap: 1.625rem; }
  .rol .ay-radyo-daire { margin-top: 0; }
  .ozel { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px; padding: 8px 1rem 4px 4.5rem; }
  .ozel .buton { width: auto; min-height: 3.25rem; }
</style>
