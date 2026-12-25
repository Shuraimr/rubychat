<!--
  In-app sign-up. OAuth (MAS) servers such as matrix.org only allow sign-up on their own account page, so the device login is started
  and its page opens inside the app (desktop: a window, src-tauri/src/kayit_penceresi.rs; Android: a WebView dialog, KayitPenceresi.kt),
  already turned to "create account". When the person allows rubychat there, this screen signs in by itself.
  Uygulama içi kayıt. matrix.org gibi OAuth (MAS) sunucuları kaydı yalnızca kendi hesap sayfasında açar; bu yüzden cihazla giriş
  başlatılır ve sayfası uygulamanın içinde açılır (masaüstü: pencere, src-tauri/src/kayit_penceresi.rs; Android: WebView penceresi,
  KayitPenceresi.kt), doğrudan "hesap oluştur"a çevrilmiş olarak. Kişi orada rubychat'e izin verince bu ekran kendiliğinden giriş yapar.
-->
<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { cihazGirisiBaslat, cihazGirisiBekle, cihazGirisiIptal, kayitPenceresiAc, kayitPenceresiKapat } from "../api/komutlar";
  import { kayitKapandi } from "../api/olaylar";
  import type { Hata } from "../api/tipler";
  import Ikon from "../bilesenler/Ikon.svelte";
  import Maskot from "../bilesenler/Maskot.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { sifreleme } from "../durum/sifreleme.svelte";
  import { t, type Anahtar } from "../i18n";

  let { sunucu, onkapat }: { sunucu: string; onkapat: () => void } = $props();

  interface AndroidKopru {
    kayitAc(url: string, baslik: string, zemin: string, yazi: string): boolean;
    kayitKapat(): void;
  }
  const android = () => {
    const k = (window as unknown as { RubyBaglanti?: Partial<AndroidKopru> }).RubyBaglanti;
    return k?.kayitAc ? (k as AndroidKopru) : null;
  };

  let adres = $state<string | null>(null);
  // Typed by hand on the opened page when the server gave no ready-made link (RFC 8628 `verification_uri_complete` is optional).
  // Sunucu hazır bağlantı vermediyse açılan sayfada elle yazılır (RFC 8628 `verification_uri_complete` isteğe bağlıdır).
  let elleKod = $state<string | null>(null);
  let acik = $state(false);
  let hata = $state<Anahtar | null>(null);
  let bitti = false;
  let tur = 0;

  function hataAnahtari(e: unknown): Anahtar {
    const h = e as Hata;
    if (h.mesaj?.includes("desteklenmiyor")) return "kayit.desteksiz";
    if (h.mesaj === "ret") return "telefonla.ret";
    if (h.mesaj === "sure") return "kayit.sure";
    return `hata.${h.tur ?? "diger"}` as Anahtar;
  }

  /** True when the page opened; false (and `hata` set) when it did not. · Sayfa açıldıysa true; açılmadıysa false (ve `hata` yazılır). */
  async function sayfayiAc(): Promise<boolean> {
    if (!adres) return false;
    try {
      const a = android();
      if (a) {
        const stil = getComputedStyle(document.documentElement);
        // The native side answers false when the address is not a usable https one. · Yerel taraf adres kullanılabilir bir https değilse false döner.
        if (!a.kayitAc(adres, t("kayit.baslik"), stil.getPropertyValue("--yuzey-1").trim(), stil.getPropertyValue("--yazi").trim())) throw new Error("kayitAc false");
      } else {
        await kayitPenceresiAc(adres, t("kayit.pencere"));
      }
      acik = true;
      return true;
    } catch (e) {
      console.error(e);
      hata = "kayit.acilamadi";
      return false;
    }
  }

  function sayfayiKapat() {
    acik = false;
    const a = android();
    if (a) a.kayitKapat();
    else void kayitPenceresiKapat().catch(() => {});
  }

  async function basla() {
    const bu = ++tur;
    adres = null;
    elleKod = null;
    hata = null;
    try {
      const k = await cihazGirisiBaslat(sunucu);
      if (bitti || bu !== tur) return;
      adres = k.adres;
      elleKod = k.kodYazilir ? k.kod : null;
      const acildi = await sayfayiAc();
      // Left (or restarted) while the window was opening: close what just opened. · Pencere açılırken çıkıldı (ya da yeniden başlatıldı): yeni açılanı kapat.
      if (bitti || bu !== tur) {
        if (bitti) sayfayiKapat();
        return;
      }
      if (!acildi) {
        // Nothing to wait for: stop polling the server. · Beklenecek bir şey yok: sunucuyu yoklamayı bırak.
        void cihazGirisiIptal().catch(() => {});
        return;
      }
      const ben = await cihazGirisiBekle();
      if (bitti || bu !== tur) return;
      bitti = true;
      sayfayiKapat();
      sifreleme.girisSonrasiDogrula = true;
      oturum.girildi(ben);
    } catch (e) {
      if (bitti || bu !== tur || (e as Hata).mesaj === "iptal") return;
      if (oturum.zatenEkli(e)) {
        bitti = true;
        return sayfayiKapat();
      }
      console.error(e);
      sayfayiKapat();
      hata = hataAnahtari(e);
    }
  }

  let katman = 0;
  let birak: (() => void) | null = null;
  const androidKapandi = () => (acik = false);
  onMount(() => {
    katman = gezinme.katmanAc(() => onkapat());
    window.addEventListener("rubychat-kayit-kapandi", androidKapandi);
    void kayitKapandi(() => (acik = false)).then((f) => (bitti ? f() : (birak = f)));
    void basla();
  });
  onDestroy(() => {
    window.removeEventListener("rubychat-kayit-kapandi", androidKapandi);
    birak?.();
    if (!bitti) {
      void cihazGirisiIptal().catch(() => {});
      sayfayiKapat();
    }
    bitti = true;
    gezinme.katmanBirak(katman);
  });
</script>

<section class="kart">
  <header><button class="simge-dugme" type="button" aria-label={t("telefonla.geri")} onclick={() => gezinme.katmanKapat(katman)}><Ikon ad="geri" /></button><h1>{t("kayit.baslik")}</h1></header>
  <div class="merkez">
    {#if hata}
      <Maskot poz="hata" boyut={140} />
      <p role="alert">{t(hata)}</p>
      {#if hata !== "kayit.desteksiz"}<button class="buton birincil buyuk" type="button" onclick={() => void basla()}>{t("eylem.tekrarDene")}</button>{/if}
    {:else}
      <Maskot poz={adres ? "selam" : "yukleniyor"} boyut={140} />
      <p class="durum" role="status">
        {#if !adres}<span class="yuklenme"></span>{t("kayit.hazirlaniyor")}{:else if acik}{t("kayit.acik")}{:else}{t("kayit.kapandi")}{/if}
      </p>
      {#if elleKod}<p class="kod" role="status">{t("kayit.kod")} <strong>{elleKod}</strong></p>{/if}
      <p class="alt">{t("kayit.sunucu", { sunucu })}</p>
      {#if adres && !acik}<button class="buton birincil buyuk" type="button" onclick={() => void sayfayiAc()}>{t("kayit.ac")}</button>{/if}
    {/if}
    <button class="buton metin" type="button" onclick={() => gezinme.katmanKapat(katman)}>{t("kayit.vazgec")}</button>
  </div>
</section>

<style>
  .kart { width: 100%; max-width: 420px; display: flex; flex-direction: column; gap: 14px; }
  @media (min-width: 700px) { .kart { margin-block: auto; } }
  header { display: flex; align-items: center; gap: 4px; margin-left: -10px; }
  h1 { font-size: 1.25rem; font-weight: 600; }
  .merkez { display: grid; justify-items: center; gap: 1rem; padding: 1.5rem 0; text-align: center; }
  .durum { display: flex; align-items: center; justify-content: center; gap: .5rem; font-size: 1rem; line-height: 1.45; max-width: 34ch; }
  .kod { font-size: .9375rem; line-height: 1.45; max-width: 34ch; }
  .kod strong { font-family: var(--mono-tipi); font-size: 1.25rem; letter-spacing: .12em; }
  .alt { font-size: .8125rem; line-height: 1.45; color: var(--yazi-2); max-width: 38ch; }
  .buyuk { width: 100%; height: 56px; border-radius: var(--kose-2); font-size: 1rem; }
</style>
