<!--
  Creating an account, led by the raccoon from the first question to the first chat. Two ways, chosen on the first step:
   - "Here, together": name, e-mail and password one by one. A server with its own form page (matrix.org) gets them filled into that page,
     so only the terms, the robot check and the e-mail code are left; other servers create the account right here.
   - "On the server's page": the page opens inside the app and hands the person back when it is done.
  The back end is src-tauri/src/matrix/kayit.rs; the page opens in a window (kayit_penceresi.rs) or a WebView dialog (KayitPenceresi.kt).
  Hesap açma; ilk sorudan ilk sohbete kadar rakun yol gösterir. İki yol var, ilk adımda seçilir:
   - "Burada, birlikte": ad, e-posta, şifre sırayla. Kaydı kendi sayfasında yapan sunucuda (matrix.org) bunlar o sayfaya yazılır; geriye
     şartlar, robot kontrolü ve e-posta kodu kalır. Öteki sunucular hesabı doğrudan burada açar.
   - "Sunucunun sayfasında": sayfa uygulamanın içinde açılır, bitince kişiyi geri verir.
  Arka uç src-tauri/src/matrix/kayit.rs; sayfa pencerede (kayit_penceresi.rs) ya da WebView'da (KayitPenceresi.kt) açılır.
-->
<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { giris, kayitAdiDolu, kayitFormuBaslat, kayitFormuDevam, kayitIptal, kayitPenceresiAc, kayitPenceresiKapat, kayitSayfasiBaslat, kayitSayfasiBitir, kayitYolu } from "../api/komutlar";
  import { kayitDondu, kayitKapandi } from "../api/olaylar";
  import type { Ben, KayitAdimi, KayitYolu } from "../api/tipler";
  import Ikon from "../bilesenler/Ikon.svelte";
  import type { MaskotPozu } from "../bilesenler/Maskot.svelte";
  import Rehber from "../bilesenler/Rehber.svelte";
  import { baglantiAc } from "../durum/baglantiOnay.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { sifreleme } from "../durum/sifreleme.svelte";
  import { t, type Anahtar } from "../i18n";
  import { adiDuzelt, adSorunu, doldurBetigi, epostaMi, kayitHatasi, sifreGucu, type KayitAdi } from "../kayit";
  import { panoyaYaz } from "../pano";

  let { sunucu: ilkSunucu, onkapat, ontarayici }: { sunucu: string; onkapat: () => void; ontarayici: (sunucu: string) => void } = $props();

  interface AndroidKopru {
    kayitAc(url: string, baslik: string, zemin: string, yazi: string, doldur: string): boolean;
    kayitKapat(): void;
  }
  const android = () => {
    const k = (window as unknown as { RubyBaglanti?: Partial<AndroidKopru> }).RubyBaglanti;
    return k?.kayitAc ? (k as AndroidKopru) : null;
  };

  // ---- What the person gives · Kişinin verdikleri ----
  // svelte-ignore state_referenced_locally (the screen is made anew each time · ekran her seferinde yeniden kurulur)
  let sunucu = $state(ilkSunucu);
  let sunucuAcik = $state(false);
  let sunucuYazi = $state("");
  let ad = $state("");
  let eposta = $state("");
  let sifre = $state("");
  let goster = $state(false);
  let davet = $state("");

  // ---- Where we are · Neredeyiz ----
  let adim = $state<KayitAdi>("yol");
  /** Everything is typed here; false = straight on the server's page · Her şey burada yazılır; false = doğrudan sunucunun sayfasında */
  let burada = $state(true);
  let yol = $state<KayitYolu | null>(null);
  let bakiliyor = $state(false);
  let alanHatasi = $state<Anahtar | null>(null);
  let hata = $state<{ metin: Anahtar; adim: KayitAdi | null } | null>(null);
  let mesgul = $state<"" | "hazirlaniyor" | "giriliyor">("");
  let sayfa = $state<"" | "acik" | "kapandi">("");
  let bekleyen = $state<KayitAdimi | null>(null);
  let ben = $state<Ben | null>(null);
  let dahaDegil = $state(false);
  let soruluyor = $state(false);
  let gitti = false;
  /** Raised by every new start and every step back: an answer to an older one is dropped · Her yeni başlatma ve geri adımda artar: eskisinin cevabı atılır */
  let tur = 0;

  const adimlar = $derived<KayitAdi[]>(!burada ? ["yol", "son"] : yol?.eposta === "yok" ? ["yol", "ad", "sifre", "son"] : ["yol", "ad", "eposta", "sifre", "son"]);
  const sira = $derived(adimlar.indexOf(adim));
  const guc = $derived(sifreGucu(sifre, ad));

  const rehber = $derived.by((): { poz: MaskotPozu; soz: string } => {
    if (ben) return { poz: "selam", soz: t("hesapAc.bittiBaslik") };
    if (hata) return { poz: "hata", soz: t(hata.metin) };
    if (adim === "ad") return { poz: "arama", soz: t("hesapAc.adSoru") };
    if (adim === "eposta") return { poz: "selam", soz: t(yol?.eposta === "istege_bagli" ? "hesapAc.epostaIstegeBagli" : "hesapAc.epostaSoru") };
    if (adim === "sifre") return { poz: "kilit", soz: t("hesapAc.sifreSoru") };
    if (adim === "son") {
      if (mesgul) return { poz: "yukleniyor", soz: t(`hesapAc.${mesgul}`) };
      if (bekleyen?.tur === "sartlar") return { poz: "arama", soz: t("hesapAc.sartlar") };
      if (bekleyen?.tur === "eposta") return { poz: "yukleniyor", soz: t("hesapAc.postaBekle", { eposta }) };
      if (bekleyen?.tur === "sayfa") return { poz: "selam", soz: t("hesapAc.robot") };
      return { poz: "selam", soz: t(burada ? "hesapAc.sonDolduBaslik" : "hesapAc.sonSayfaBaslik", { sunucu }) };
    }
    return { poz: "selam", soz: t("hesapAc.selam") };
  });

  const isler = $derived<Anahtar[]>([burada ? "hesapAc.is.kontrol" : "hesapAc.is.doldur", "hesapAc.is.kod", "hesapAc.is.izin"]);

  // ---- The server · Sunucu ----
  let bakis = 0;
  async function sunucuyaBak() {
    const bu = ++bakis;
    yol = null;
    hata = null;
    bakiliyor = true;
    try {
      const y = await kayitYolu(sunucu);
      if (bu === bakis) yol = y;
    } catch (e) {
      if (bu !== bakis) return;
      console.error(e);
      hata = { ...kayitHatasi(e), adim: "yol" };
    } finally {
      if (bu === bakis) bakiliyor = false;
    }
  }
  function sunucuYaz(e?: SubmitEvent) {
    e?.preventDefault();
    const yeni = sunucuYazi.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "").toLowerCase();
    sunucuAcik = false;
    if (yeni && yeni !== sunucu) {
      sunucu = yeni;
      davet = "";
      void sunucuyaBak();
    }
  }

  // ---- Steps · Adımlar ----
  let kok = $state<HTMLElement>();
  async function git(yeni: KayitAdi) {
    adim = yeni;
    alanHatasi = null;
    hata = null;
    await tick();
    kok?.querySelector<HTMLElement>("[data-ilk]")?.focus();
  }
  function basla(secilen: boolean) {
    if (secilen && yol?.davetKodu && !davet.trim()) return void (alanHatasi = "hesapAc.hata.davetGerek");
    burada = secilen;
    if (secilen) void git("ad");
    else {
      void git("son");
      void yolla();
    }
  }
  async function ileri(e?: SubmitEvent) {
    e?.preventDefault();
    if (soruluyor) return;
    if (adim === "ad") alanHatasi = adSorunu(ad);
    else if (adim === "eposta") alanHatasi = (!eposta.trim() && yol?.eposta === "istege_bagli") || epostaMi(eposta) ? null : "hesapAc.epostaHatali";
    else if (adim === "sifre") alanHatasi = guc === 0 ? "hesapAc.guc0" : null;
    if (alanHatasi) return;
    if (adim === "ad") {
      const sorulan = ad;
      soruluyor = true;
      // No answer in time is no reason to hold anyone up. · Cevabın gecikmesi kimseyi bekletmeye değmez.
      const dolu = await Promise.race([kayitAdiDolu(sunucu, sorulan).catch(() => false), new Promise<boolean>((r) => setTimeout(() => r(false), 4000))]);
      soruluyor = false;
      if (gitti || adim !== "ad" || sorulan !== ad) return;
      if (dolu) return void (alanHatasi = "hesapAc.hata.adAlinmis");
    }
    void git(adimlar[sira + 1]);
    // On a server without a page of its own the last step starts by itself. · Kendi sayfası olmayan sunucuda son adım kendiliğinden başlar.
    if (adim === "son" && yol?.tur === "form") void yolla();
  }
  /** One step back; from the first one, out. · Bir adım geri; ilkinden dışarı. */
  function geri() {
    if (ben) return bitir();
    if (adim === "yol") return onkapat();
    durdur();
    void git(adimlar[sira - 1] ?? "yol");
    katman = gezinme.katmanAc(geri);
  }
  function durdur() {
    tur += 1;
    mesgul = "";
    bekleyen = null;
    dahaDegil = false;
    void kayitIptal().catch(() => {});
    if (sayfa === "acik") sayfayiKapat();
    sayfa = "";
  }

  // ---- The page · Sayfa ----
  async function sayfayiAc(adres: string, doldur: string | null) {
    const a = android();
    if (a) {
      const stil = getComputedStyle(document.documentElement);
      // The native side answers false when the address is not a usable https one. · Yerel taraf adres kullanılabilir bir https değilse false döner.
      if (!a.kayitAc(adres, t("hesapAc.baslik"), stil.getPropertyValue("--yuzey-1").trim(), stil.getPropertyValue("--yazi").trim(), doldur ?? "")) throw new Error("kayitAc false");
    } else await kayitPenceresiAc(adres, `rubychat · ${t("hesapAc.baslik")}`, doldur);
    sayfa = "acik";
  }
  function sayfayiKapat() {
    sayfa = "";
    const a = android();
    if (a) a.kayitKapat();
    else void kayitPenceresiKapat().catch(() => {});
  }

  function dustu(bu: number, e: unknown) {
    if (gitti || bu !== tur || (e as { mesaj?: string }).mesaj === "iptal") return;
    // The account is on this device already: the app turns to it. · Hesap bu cihazda zaten var: uygulama ona döner.
    if (oturum.zatenEkli(e)) return sayfayiKapat();
    console.error(e);
    if (sayfa === "acik") sayfayiKapat();
    mesgul = "";
    bekleyen = null;
    hata = (e as Error).message === "kayitAc false" ? { metin: "hesapAc.hata.sayfa", adim: null } : kayitHatasi(e);
  }

  /** The last step: opens the page, or sends our form · Son adım: sayfayı açar ya da formumuzu yollar */
  async function yolla() {
    const bu = ++tur;
    hata = null;
    bekleyen = null;
    mesgul = "hazirlaniyor";
    try {
      if (yol?.tur === "form") {
        const y = await kayitFormuBaslat({ sunucu, kullanici: ad, sifre, eposta: eposta.trim() || null, davetKodu: davet.trim() || null });
        if (!gitti && bu === tur) await siradaki(bu, y);
        return;
      }
      const adres = await kayitSayfasiBaslat(sunucu);
      if (gitti || bu !== tur) return;
      await sayfayiAc(adres, burada ? doldurBetigi({ kullanici: ad, eposta: eposta.trim(), sifre }) : null);
      if (gitti || bu !== tur) return sayfayiKapat();
      mesgul = "";
    } catch (e) {
      dustu(bu, e);
    }
  }

  async function siradaki(bu: number, y: KayitAdimi) {
    mesgul = "";
    if (y.tur === "bitti") {
      mesgul = "giriliyor";
      const b = await giris({ sunucu, kullanici: y.kullanici, sifre });
      if (!gitti && bu === tur) girildi(b);
      return;
    }
    dahaDegil = y.tur === "eposta" && bekleyen?.tur === "eposta";
    bekleyen = y;
  }
  /** The step on the screen is done · Ekrandaki adım yapıldı */
  async function devam() {
    const bu = tur;
    mesgul = "hazirlaniyor";
    try {
      const y = await kayitFormuDevam();
      if (!gitti && bu === tur) await siradaki(bu, y);
    } catch (e) {
      dustu(bu, e);
    }
  }

  /** The page jumped back to us · Sayfa bize döndü */
  async function dondu(adres: string) {
    if (gitti || sayfa !== "acik") return;
    const bu = tur;
    sayfayiKapat();
    if (yol?.tur === "form") return void devam();
    mesgul = "giriliyor";
    try {
      const b = await kayitSayfasiBitir(adres);
      if (!gitti && bu === tur) girildi(b);
    } catch (e) {
      dustu(bu, e);
    }
  }
  function kapandi() {
    if (sayfa === "acik") sayfa = "kapandi";
  }

  function girildi(b: Ben) {
    mesgul = "";
    bekleyen = null;
    sifre = "";
    ben = b;
  }
  function bitir() {
    if (!ben) return;
    // Someone who signed in to an older account on the page still has another device to verify with.
    // Sayfada eski bir hesabına girenin doğrulayacak başka bir cihazı olabilir.
    sifreleme.girisSonrasiDogrula = true;
    oturum.girildi(ben);
  }
  async function adresiKopyala() {
    try {
      await panoyaYaz(ben?.kullaniciId ?? "");
      bildirim.goster(t("hesapAc.kopyalandi"), 2500, { tur: "tamam" });
    } catch {
      bildirim.goster(t("bildirim.kopyalanamadi"), 4000, { tur: "hata" });
    }
  }

  let katman = 0;
  const birak: (() => void)[] = [];
  const androidKapandi = () => kapandi();
  const androidDondu = (e: Event) => void dondu(String((e as CustomEvent<string>).detail ?? ""));
  onMount(() => {
    katman = gezinme.katmanAc(geri);
    window.addEventListener("rubychat-kayit-kapandi", androidKapandi);
    window.addEventListener("rubychat-kayit-dondu", androidDondu);
    for (const dinle of [kayitKapandi(kapandi), kayitDondu((a) => void dondu(a))]) void dinle.then((f) => (gitti ? f() : birak.push(f)));
    void sunucuyaBak();
  });
  onDestroy(() => {
    gitti = true;
    window.removeEventListener("rubychat-kayit-kapandi", androidKapandi);
    window.removeEventListener("rubychat-kayit-dondu", androidDondu);
    birak.forEach((f) => f());
    if (!ben) void kayitIptal().catch(() => {});
    if (sayfa === "acik") sayfayiKapat();
    gezinme.katmanBirak(katman);
  });
</script>

{#snippet kimlik(kim: string, nerede: string)}
  <!-- The two halves of an address, each with its meaning under it · Adresin iki yarısı, her birinin altında anlamı -->
  <div class="kimlik">
    <span class="parca sen"><b>@{kim}</b><small>{t("hesapAc.sen")}</small></span>
    <span class="parca ev"><b>:{nerede}</b><small>{t("hesapAc.ev")}</small></span>
  </div>
{/snippet}

<section class="kart" bind:this={kok}>
  {#if !ben}
    <header>
      <button class="simge-dugme" type="button" aria-label={t("kurulum.geri")} onclick={() => gezinme.katmanKapat(katman)}><Ikon ad="geri" /></button>
      <h1>{t("hesapAc.baslik")}</h1>
      {#if sira > 0 && burada}
        <span class="cubuk" role="img" aria-label={t("hesapAc.adim", { n: sira, toplam: adimlar.length - 1 })}>{#each adimlar.slice(1) as a, i (a)}<i class:dolu={i < sira}></i>{/each}</span>
      {/if}
    </header>
  {/if}

  <Rehber poz={rehber.poz} soz={rehber.soz} />

  {#if ben}
    <div class="adresim">
      <strong>{ben.kullaniciId}</strong>
      <p>{t("hesapAc.bittiAdres")}</p>
      <button class="buton tonlu kucuk" type="button" onclick={adresiKopyala}><Ikon ad="kopya" boyut={18} />{t("hesapAc.kopyala")}</button>
    </div>
    <p class="not ikonlu"><Ikon ad="anahtar" boyut={20} />{t("hesapAc.bittiAnahtar")}</p>
    <button class="buton birincil buyuk" type="button" data-ilk onclick={bitir}>{t("hesapAc.sohbetlere")}</button>
  {:else if hata && adim !== "yol"}
    <div class="sutun">
      {#if hata.adim}<button class="buton birincil buyuk" type="button" onclick={() => { durdur(); void git(hata?.adim ?? "yol"); }}>{t("hesapAc.duzelt")}</button>
      {:else}<button class="buton birincil buyuk" type="button" onclick={() => void yolla()}>{t("eylem.tekrarDene")}</button>{/if}
    </div>
  {:else if adim === "yol"}
    {@render kimlik(t("hesapAc.ornekAd"), sunucu)}
    {#if bakiliyor}
      <p class="not orta" role="status"><span class="yuklenme"></span>{t("hesapAc.sunucuBak")}</p>
    {:else if yol && yol.tur === "kapali"}
      <p class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} />{t("hesapAc.sunucuKapali", { sunucu })}</p>
    {:else if yol}
      {#if yol.davetKodu}
        <label class="alan"><span>{t("hesapAc.davet")}</span><input bind:value={davet} type="text" autocomplete="off" autocapitalize="off" spellcheck="false" oninput={() => (alanHatasi = null)} /></label>
        {#if alanHatasi}<p class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} />{t(alanHatasi)}</p>{:else}<p class="not">{t("hesapAc.davetNot")}</p>{/if}
      {/if}
      <div class="yollar">
        <button class="yol one" type="button" onclick={() => basla(true)}>
          <span class="simge"><Ikon ad="kalem" boyut={22} /></span>
          <span class="yazi"><strong>{t("hesapAc.yolBurada")}</strong><span>{t(yol.tur === "form" ? "hesapAc.yolBuradaFormAlt" : "hesapAc.yolBuradaAlt")}</span></span>
          <Ikon ad="sagOk" boyut={20} />
        </button>
        {#if yol.tur === "sayfa"}
          <button class="yol" type="button" onclick={() => basla(false)}>
            <span class="simge"><Ikon ad="pencere" boyut={22} /></span>
            <span class="yazi"><strong>{t("hesapAc.yolSayfa")}</strong><span>{t("hesapAc.yolSayfaAlt", { sunucu })}</span></span>
            <Ikon ad="sagOk" boyut={20} />
          </button>
        {/if}
      </div>
    {:else if hata}
      <button class="buton tonlu" type="button" onclick={() => void sunucuyaBak()}>{t("eylem.tekrarDene")}</button>
    {/if}

    {#if sunucuAcik}
      <form class="sunucu-form" onsubmit={sunucuYaz}>
        <label class="alan"><span>{t("giris.sunucu")}</span>
          <!-- svelte-ignore a11y_autofocus (opened by the person's own tap · kişinin kendi dokunuşuyla açılır) -->
          <input bind:value={sunucuYazi} type="text" inputmode="url" autocapitalize="off" autocomplete="url" spellcheck="false" autofocus /></label>
        <button class="buton tonlu kucuk" type="submit">{t("eylem.tamam")}</button>
      </form>
      <p class="not">{t("hesapAc.sunucuNot")}</p>
    {:else}
      <p class="sunucu-satir">{t("hesapAc.sunucuSatir", { sunucu })} · <button type="button" onclick={() => { sunucuYazi = sunucu; sunucuAcik = true; }}>{t("giris.degistir")}</button></p>
    {/if}
    {#if yol?.tur === "sayfa"}<button class="buton metin sar" type="button" onclick={() => ontarayici(sunucu)}>{t("hesapAc.yolTarayici")}</button>{/if}
  {:else if adim === "ad"}
    <form class="sutun" onsubmit={ileri}>
      <label class="alan" class:hatali={!!alanHatasi}><span>{t("giris.kullanici")}</span>
        <input data-ilk value={ad} oninput={(e) => { ad = adiDuzelt(e.currentTarget.value); e.currentTarget.value = ad; alanHatasi = null; }} type="text" autocomplete="username" autocapitalize="off" spellcheck="false" enterkeyhint="next" /></label>
      {#if alanHatasi}<p class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} />{t(alanHatasi)}</p>{/if}
      {@render kimlik(ad || "…", sunucu)}
      <p class="not">{t("hesapAc.adNot")}</p>
      <button class="buton birincil buyuk" type="submit" aria-busy={soruluyor}>{#if soruluyor}<span class="yuklenme"></span>{/if}{t("hesapAc.devam")}</button>
    </form>
  {:else if adim === "eposta"}
    <form class="sutun" onsubmit={ileri} novalidate>
      <label class="alan" class:hatali={!!alanHatasi}><span>{t("hesapAc.eposta")}</span>
        <input data-ilk bind:value={eposta} oninput={() => (alanHatasi = null)} type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" enterkeyhint="next" /></label>
      {#if alanHatasi}<p class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} />{t(alanHatasi)}</p>{:else}<p class="not">{t("hesapAc.epostaNot")}</p>{/if}
      <button class="buton birincil buyuk" type="submit">{t(yol?.eposta === "istege_bagli" && !eposta.trim() ? "hesapAc.epostasiz" : "hesapAc.devam")}</button>
    </form>
  {:else if adim === "sifre"}
    <form class="sutun" onsubmit={ileri}>
      <!-- The name again, unseen: a password manager saves the two together. · Ad yeniden, görünmeden: şifre yöneticisi ikisini birlikte kaydeder. -->
      <input class="gizli" type="text" autocomplete="username" value={ad} readonly tabindex="-1" aria-hidden="true" />
      <label class="alan" class:hatali={!!alanHatasi}><span>{t("giris.sifre")}</span>
        <input data-ilk bind:value={sifre} oninput={() => (alanHatasi = null)} type={goster ? "text" : "password"} autocomplete="new-password" enterkeyhint="done" />
        <button type="button" class="goster" onclick={() => (goster = !goster)}>{t(goster ? "giris.gizle" : "giris.goster")}</button></label>
      <div class="guc" data-guc={guc} role="status"><span aria-hidden="true">{#each [1, 2, 3] as n (n)}<i class:dolu={sifre.length > 0 && guc >= n}></i>{/each}</span>{t(`hesapAc.guc${guc}`)}</div>
      <p class="not">{t("hesapAc.sifreNot")}</p>
      <button class="buton birincil buyuk" type="submit" disabled={guc === 0}>{t("hesapAc.devam")}</button>
    </form>
  {:else if mesgul}
    <p class="not orta" role="status"><span class="yuklenme"></span>{t(`hesapAc.${mesgul}`)}</p>
  {:else if bekleyen?.tur === "sartlar"}
    <div class="sutun">
      {#each bekleyen.belgeler as b (b.adres)}<button class="buton cizgili" type="button" onclick={() => void baglantiAc(b.adres)}>{b.ad}<Ikon ad="disariAc" boyut={18} /></button>{/each}
      <button class="buton birincil buyuk" type="button" onclick={() => void devam()}>{t("hesapAc.kabul")}</button>
    </div>
  {:else if bekleyen?.tur === "eposta"}
    <div class="sutun">
      <p class="not">{t(dahaDegil ? "hesapAc.dahaDegil" : "hesapAc.postaYok")}</p>
      <button class="buton birincil buyuk" type="button" onclick={() => void devam()}>{t("hesapAc.dokundum")}</button>
    </div>
  {:else if bekleyen?.tur === "sayfa"}
    {@const adres = bekleyen.adres}
    <button class="buton birincil buyuk" type="button" onclick={() => void sayfayiAc(adres, null).catch((e) => dustu(tur, e))}>{t(sayfa ? "hesapAc.sayfayiYenidenAc" : "hesapAc.sayfayiAc")}</button>
  {:else}
    <ol class="isler">{#each isler as is (is)}<li>{t(is)}</li>{/each}</ol>
    {#if sayfa === "acik"}
      <p class="not orta" role="status"><span class="yuklenme"></span>{t("hesapAc.sayfaAcik")}</p>
      <button class="buton metin" type="button" onclick={() => void yolla()}>{t("hesapAc.sayfayiYenidenAc")}</button>
    {:else}
      {#if sayfa === "kapandi"}<p class="not" role="status">{t("hesapAc.sayfaKapandi")}</p>{/if}
      <button class="buton birincil buyuk" type="button" data-ilk onclick={() => void yolla()}>{t(sayfa === "kapandi" ? "hesapAc.sayfayiYenidenAc" : "hesapAc.sayfayiAc")}</button>
    {/if}
  {/if}
</section>

<style>
  .kart { width: 100%; max-width: 440px; display: flex; flex-direction: column; gap: 18px; }
  @media (min-width: 700px) { .kart { margin-block: auto; } }
  header { display: flex; align-items: center; gap: 4px; margin-left: -10px; min-height: 44px; }
  h1 { font-size: 1.25rem; font-weight: 600; flex: 1; min-width: 0; }
  .cubuk { display: flex; gap: 5px; flex: none; }
  .cubuk i { width: 22px; height: 5px; border-radius: 3px; background: var(--yuzey-3); }
  .cubuk i.dolu { background: var(--vurgu); }
  .sutun { display: flex; flex-direction: column; gap: 14px; }
  .buyuk { min-height: 56px; font-size: 1rem; }
  .sar { white-space: normal; text-align: center; }
  .not { font-size: .875rem; line-height: 1.45; color: var(--yazi-2); text-wrap: pretty; }
  .not.orta { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; }
  .not.ikonlu { display: flex; gap: 10px; align-items: flex-start; }
  .not.ikonlu :global(svg) { flex: none; margin-top: 1px; }

  .kimlik { display: flex; justify-content: center; align-items: flex-start; gap: 6px; min-width: 0; }
  .parca { display: grid; gap: 6px; justify-items: center; min-width: 0; text-align: center; }
  .parca b { font-size: 1.0625rem; font-weight: 600; padding: 6px 10px; border-radius: var(--kose-2); max-width: 100%; overflow-wrap: anywhere; }
  .parca small { font-size: .8125rem; line-height: 1.3; color: var(--yazi-2); text-wrap: balance; }
  .sen b { background: var(--ton); color: var(--ton-ustu); }
  .ev b { background: var(--yuzey-2); }

  .yollar { display: grid; gap: 10px; }
  .yol { display: flex; align-items: center; gap: 14px; width: 100%; padding: 14px 16px; border-radius: var(--kose-3); background: var(--yuzey-2); color: var(--yazi); text-align: left; transition: background-color var(--sure-hizli) linear; }
  .yol.one { background: var(--ton); color: var(--ton-ustu); }
  .yol > :global(svg) { flex: none; }
  .yol .simge { flex: none; display: inline-flex; }
  .yol .yazi { flex: 1; min-width: 0; display: grid; gap: 3px; }
  .yol strong { font-size: 1rem; font-weight: 600; }
  .yol .yazi span { font-size: .875rem; line-height: 1.4; opacity: .86; }
  @media (hover: hover) { .yol:hover { background: color-mix(in srgb, var(--yazi) 6%, var(--yuzey-2)); } .yol.one:hover { background: color-mix(in srgb, var(--ton-ustu) 8%, var(--ton)); } }
  .yol:active { opacity: .82; }

  .sunucu-satir { font-size: .875rem; color: var(--yazi-2); display: flex; align-items: center; justify-content: center; gap: 4px; flex-wrap: wrap; }
  .sunucu-satir button { min-height: 44px; padding: 0 6px; color: var(--yazi); font-weight: 600; }
  .sunucu-form { display: flex; align-items: flex-end; gap: 8px; }
  .sunucu-form .alan { flex: 1; min-width: 0; }

  .alan { position: relative; display: grid; gap: 6px; font-size: .875rem; font-weight: 600; }
  .alan input { width: 100%; height: 52px; padding: 0 16px; border-radius: var(--kose-3); border: 1px solid transparent; background: var(--yuzey-2); color: var(--yazi); font-size: 1rem; font-weight: 400; outline: none; }
  .alan input:focus { border-color: var(--vurgu); }
  .alan.hatali input { border-color: var(--hata); }
  .alan:has(.goster) input { padding-right: 84px; }
  .goster { position: absolute; right: 4px; bottom: 4px; min-height: 44px; padding: 0 12px; color: var(--vurgu); font-size: .875rem; font-weight: 600; }
  .gizli { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
  .guc { display: flex; align-items: center; gap: 10px; font-size: .875rem; color: var(--yazi-2); }
  .guc > span { display: flex; gap: 4px; }
  .guc i { width: 28px; height: 5px; border-radius: 3px; background: var(--yuzey-3); }
  .guc i.dolu { background: var(--cozum); }
  .guc[data-guc="1"] i.dolu { background: var(--hata); }

  .isler { margin: 0; padding: 0; list-style: none; display: grid; gap: 12px; counter-reset: is; }
  .isler li { counter-increment: is; display: flex; gap: 12px; align-items: flex-start; line-height: 1.45; }
  .isler li::before { content: counter(is); flex: none; width: 1.75rem; height: 1.75rem; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; background: var(--ton); color: var(--ton-ustu); font-weight: 600; font-size: .875rem; }
  .adresim { display: grid; gap: 8px; justify-items: start; padding: 16px; border-radius: var(--kose-3); background: var(--yuzey-2); }
  .adresim strong { font-size: 1.125rem; overflow-wrap: anywhere; -webkit-user-select: text; user-select: text; }
  .adresim p { font-size: .875rem; line-height: 1.45; color: var(--yazi-2); }
</style>
