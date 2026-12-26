<!--
  Shared settings screen for both rooms and spaces (full-screen sub-screen on phones, room-column overlay on wide screens).
  Uses the exact same Material settings building blocks as Ben sub-pages (.ay-icerik, .ay-bolum, .ay-kart, .ay-satir, .ay-simge, .ay-radyo),
  delayed tonal skeleton loading, confirmed destructive actions, and inline error recovery that preserves typed drafts.
  Oda ve alan için ORTAK ayarlar ekranı (telefonda tam ekran alt ekran, geniş ekranda oda sütunu katmanı).
  Ben alt sayfalarıyla birebir aynı Material ayar yapı taşlarını (.ay-icerik, .ay-bolum, .ay-kart, .ay-satir, .ay-simge, .ay-radyo),
  gecikmeli tonlu iskelet yüklemeyi, onaylı tehlikeli eylemleri ve yazılan taslakları koruyan satır içi hata kurtarmayı kullanır.
-->
<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { alanYetkim, odaAyarlari, odaAyarlariniYaz, odaAvatarAyarla, odaAvatarKaldir, odaAyril } from "../api/komutlar";
  import type { AlanYetkim, GecmisKurali, Hata, Katilim, OdaAyarlari as OdaAyarBilgisi, OdaAyarYazimi } from "../api/tipler";
  import AdresAlani, { type AdresDurumu } from "../bilesenler/AdresAlani.svelte";
  import Anahtar from "../bilesenler/Anahtar.svelte";
  import AyrilOnay from "../bilesenler/AyrilOnay.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import BosDurum, { hataCoz, zamanAsimli, type FormHata } from "../bilesenler/BosDurum.svelte";
  import Ertele from "../bilesenler/Ertele.svelte";
  import Ikon, { type IkonAdi } from "../bilesenler/Ikon.svelte";
  import AltSayfa from "../bilesenler/AltSayfa.svelte";
  import KareKirp from "../bilesenler/KareKirp.svelte";
  import OdaOlustur from "../bilesenler/OdaOlustur.svelte";
  import RadyoListe from "../bilesenler/RadyoListe.svelte";
  import ProfilAvatar from "../bilesenler/ProfilAvatar.svelte";
  import SilOnay from "../bilesenler/SilOnay.svelte";
  import { alanlar } from "../durum/alanlar.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme, type OdaAyarHedefi } from "../durum/gezinme.svelte";
  import {
    alanYetkiOnbellekOku,
    alanYetkiOnbellekYaz,
    odaAyarOnbellekOku,
    odaAyarOnbellekYaz,
  } from "../durum/odaAyarOnbellek";
  import { odalar } from "../durum/odalar.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { zaman } from "../durum/zaman.svelte";
  import { kayCik, kayGir } from "../gecis";
  import { sureMs } from "../hareket";
  import { geriKaydir } from "../geriKaydir";
  import { t } from "../i18n";
  import { dosyaYukle } from "../medya/isleme";
  import { adresYap, adresYerel } from "../odaAdresi";
  import { panoyaYaz } from "../pano";
  import Uyeler from "./Uyeler.svelte";

  type YazilabilirKatilim = Exclude<Katilim, "diger">;
  type YazilabilirGecmis = Exclude<GecmisKurali, "diger">;

  const MAKS_AD = 255;
  const MAKS_KONU = 500;

  let { hedef }: { hedef: OdaAyarHedefi } = $props();

  const ilkOnbellek = untrack(() => odaAyarOnbellekOku(hedef.odaId));
  const ilkYetki = untrack(() => alanYetkiOnbellekOku(hedef.odaId));

  let ayar = $state<OdaAyarBilgisi | null>(ilkOnbellek);
  let alanYetki = $state<AlanYetkim | null>(ilkYetki);
  let yukleniyor = $state(!ilkOnbellek);
  let iskeletGoster = $state(false);
  let yuklemeHata = $state<FormHata | null>(null);
  let kenar = $state(false);
  let kapandi = false;
  let iskeletTimer: ReturnType<typeof setTimeout> | undefined;

  // Local editable drafts (never wiped on error or background SWR refresh while dirty) · Yerel düzenleme taslakları (hatada veya arka plan yenilemesinde silinmez)
  let adDeger = $state(ilkOnbellek?.ad ?? "");
  let konuDeger = $state(ilkOnbellek?.konu ?? "");
  let adDokunuldu = false;
  let konuDokunuldu = false;
  let adHata = $state<FormHata | null>(null);
  let konuHata = $state<FormHata | null>(null);
  let adresDeger = $state(adresYerel(ilkOnbellek?.adres ?? ""));
  let adresDokunuldu = false;
  let adresDurumu = $state<AdresDurumu>("bos");
  let adresHata = $state<FormHata | null>(null);
  let avatarHata = $state<FormHata | null>(null);
  let sonKirp = $state<{ blob: Blob; mime: string } | null>(null);

  // Per-row saving flags so only the edited control is disabled during its request · Satır başına kayıt bayrağı: yalnızca düzenlenen denetim kilitlenir
  let kaydedilen = $state({
    avatar: false,
    ad: false,
    konu: false,
    adres: false,
    denetimler: false,
    sifrele: false,
    ayril: false,
  });

  // Sub-layers & confirmation dialogs · Alt katmanlar ve onay pencereleri
  let kirpDosya = $state<Blob | null>(null);
  let avatarKaldirOnay = $state(false);
  let sifreOnay = $state(false);
  let ayrilOnay = $state(false);
  let kaydetOnay = $state(false);
  let birakOnay = $state(false);
  let uyelerAcik = $state(false);
  let altAlanAcik = $state(false);

  onDestroy(() => {
    kapandi = true;
    gezinme.odaAyarBirak = null;
    clearTimeout(iskeletTimer);
  });

  let istek = 0;
  async function yukle() {
    const bu = ++istek;
    yukleniyor = true;
    iskeletGoster = false;
    yuklemeHata = null;
    clearTimeout(iskeletTimer);
    if (!ayar) {
      iskeletTimer = setTimeout(() => {
        if (yukleniyor && !kapandi) iskeletGoster = true;
      }, 400);
    }
    try {
      const sonuc = await zamanAsimli(odaAyarlari(hedef.odaId));
      odaAyarOnbellekYaz(hedef.odaId, sonuc);
      if (bu !== istek || kapandi) return;
      ayar = sonuc;
      if (!adDokunuldu) adDeger = sonuc.ad;
      if (!konuDokunuldu) konuDeger = sonuc.konu;
      if (!adresDokunuldu) adresDeger = adresYerel(sonuc.adres ?? "");
      adHata = null;
      konuHata = null;
      if (sonuc.alan) {
        try {
          const y = await alanYetkim(hedef.odaId);
          alanYetkiOnbellekYaz(hedef.odaId, y);
          if (bu === istek && !kapandi) alanYetki = y;
        } catch {
          if (bu === istek && !kapandi && !alanYetki) alanYetki = null;
        }
      }
    } catch (e) {
      if (bu === istek && !kapandi) yuklemeHata = hataCoz(e);
    } finally {
      clearTimeout(iskeletTimer);
      if (bu === istek && !kapandi) {
        yukleniyor = false;
        iskeletGoster = false;
      }
    }
  }

  $effect(() => {
    hedef.odaId;
    untrack(() => void yukle());
  });

  const baslik = $derived((ayar?.alan ?? hedef.alanMi) ? t("alanYonet.alanAyarlari") : t("alanYonet.odaAyarlari"));
  const harf = $derived((ayar?.ad || hedef.odaId).replace(/^[!#]/, "").charAt(0).toUpperCase() || "#");
  const adDegisti = $derived(!!ayar && adDeger.trim() !== ayar.ad.trim());
  const konuDegisti = $derived(!!ayar && konuDeger.trim() !== ayar.konu.trim());
  // Addresses are made on my own server; one that lives elsewhere can only be copied from here. · Adres kendi sunucumda açılır; başka yerde duran buradan yalnızca kopyalanır.
  const sunucum = $derived(oturum.ben?.kullaniciId.split(":").slice(1).join(":") ?? "");
  const adresYazilir = $derived(!!ayar?.adresDegistirebilir && (!ayar.adres || ayar.adres.endsWith(`:${sunucum}`)));
  const adresDegisti = $derived(!!ayar && adresYap(adresDeger) !== adresYerel(ayar.adres ?? ""));

  /** Space id used for the "Space members" join rule (never offered on a space's own settings) · "Alan üyeleri" kuralı için alan kimliği (alanın kendi ayarında hiç sunulmaz) */
  const hedefKatilimAlani = $derived(ayar && !ayar.alan ? (ayar.katilimAlani ?? hedef.alanId ?? null) : null);
  const hedefKatilimAlanAdi = $derived.by(() => {
    if (!hedefKatilimAlani) return null;
    if (hedef.alanId === hedefKatilimAlani && hedef.alanAd) return hedef.alanAd;
    return odalar.alanlar.find((a) => a.id === hedefKatilimAlani)?.ad ?? alanlar.ust.find((a) => a.id === hedefKatilimAlani)?.ad ?? null;
  });

  // From closed to open, in the same order as when creating a room. Older room versions do not know every rule; a rule that is set already
  // stays in sight. · Kapalıdan açığa, oda oluştururken görülen sırayla. Eski oda sürümleri her kuralı bilmez; konmuş olan kural görünür kalır.
  const katilimSecenekleri: { id: YazilabilirKatilim; baslik: string; alt: string }[] = $derived.by(() => {
    const liste: { id: YazilabilirKatilim; baslik: string; alt: string }[] = [
      { id: "davet", baslik: t("alanYonet.yalnizcaDavetle"), alt: t("alanYonet.yalnizcaDavetleAlt") },
    ];
    if (ayar?.istekOlur || ayar?.katilim === "istek") liste.push({ id: "istek", baslik: t("alanYonet.katilmaIstegiyle"), alt: t("alanYonet.katilmaIstegiyleAlt") });
    if (hedefKatilimAlani && (ayar?.alanOlur || ayar?.katilim === "alan")) {
      liste.push({
        id: "alan",
        baslik: t("alanYonet.alanUyeleri"),
        alt: hedefKatilimAlanAdi ? t("alanYonet.alanUyeleriAlt", { alan: hedefKatilimAlanAdi }) : t("alanYonet.alanUyeleriAltGenel"),
      });
    }
    liste.push({ id: "acik", baslik: t("alanYonet.herkeseAcik"), alt: t("alanYonet.herkeseAcikAlt") });
    return liste;
  });
  // What outsiders would read of an encrypted room is unreadable to them, so "Everyone" is not offered there. · Şifreli odada dışarıdakinin okuyacağı şey okunmaz; orada "Herkes" sunulmaz.
  const gecmisSecenekleri = $derived(
    (
      [
        { id: "herkes", baslik: t("oda.gecmisHerkes"), alt: t("oda.gecmisHerkesAlt") },
        { id: "uyeler", baslik: t("oda.gecmisUyeler"), alt: t("oda.gecmisUyelerAlt") },
        { id: "davet", baslik: t("oda.gecmisDavet"), alt: t("oda.gecmisDavetAlt") },
        { id: "katilim", baslik: t("oda.gecmisKatilim"), alt: t("oda.gecmisKatilimAlt") },
      ] satisfies { id: YazilabilirGecmis; baslik: string; alt: string }[]
    ).filter((s) => s.id !== "herkes" || !ayar?.sifreli || ayar.gecmis === "herkes"),
  );
  type Denetimler = Pick<OdaAyarBilgisi, "katilim" | "katilimAlani" | "istekDe" | "gecmis" | "dizinde" | "duyuru" | "aramalar" | "uyeDavet">;
  let taslak = $state<Partial<Denetimler>>({});
  /** What the screen shows: the room's settings with the draft on top · Ekranın gösterdiği: odanın ayarları, üstünde taslak */
  const gor = $derived(ayar ? { ...ayar, ...taslak } : null);
  const dizinSorulur = $derived(!!ayar && !!gor && ayar.katilimDegistirebilir && (gor.dizinde || gor.katilim === "acik" || gor.katilim === "istek"));
  const duyuruSorulur = $derived(!!ayar && !ayar.alan && ayar.gucDegistirebilir);
  const sifreSorulur = $derived(!!ayar && !ayar.alan && !ayar.sifreli && ayar.sifrelemeAcabilir);

  const katilimEtiketi = (k: Katilim): string => {
    if (k === "acik") return t("alanYonet.herkeseAcik");
    if (k === "alan") return t("alanYonet.alanUyeleri");
    if (k === "istek") return t("alanYonet.katilmaIstegiyle");
    if (k === "davet") return t("alanYonet.yalnizcaDavetle");
    return t("alanYonet.katilimDiger");
  };

  /** Keep the currently open room header / OdaBilgisi in sync when name, avatar or encryption changes · Ad, avatar ya da şifreleme değişince açık oda başlığını ve OdaBilgisi'ni güncel tut */
  function acikOdayiGuncelle(parca: Partial<{ ad: string; avatarHarf: string; avatarMxc: string | null; sifreli: boolean }>) {
    if (zaman.bilgi && zaman.bilgi.id === hedef.odaId) {
      zaman.bilgi = { ...zaman.bilgi, ...parca };
    }
  }

  function onbellekEsle() {
    if (ayar) odaAyarOnbellekYaz(hedef.odaId, { ...ayar });
  }

  // ---- Avatar (same pick → crop → temp upload flow as ProfilDuzenle.svelte) · Avatar (ProfilDuzenle.svelte ile aynı akış) ----
  function avatarSec(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    (e.currentTarget as HTMLInputElement).value = "";
    if (f) {
      avatarHata = null;
      kirpDosya = f;
    }
  }

  async function avatarYukle(blob: Blob, _g: number, _y: number, mime: string) {
    kirpDosya = null;
    if (!ayar || kaydedilen.avatar) return;
    sonKirp = { blob, mime };
    kaydedilen.avatar = true;
    avatarHata = null;
    try {
      const id = await zamanAsimli(dosyaYukle(blob, mime.includes("webp") ? "webp" : "jpg"));
      const mxc = await zamanAsimli(odaAvatarAyarla(hedef.odaId, id, mime));
      if (kapandi || !ayar) return;
      sonKirp = null;
      ayar.avatarMxc = mxc;
      onbellekEsle();
      acikOdayiGuncelle({ avatarMxc: mxc });
      bildirim.goster(t("profil.avatarKaydedildi"), 3000, { tur: "tamam" });
      hedef.degisti?.();
    } catch (e) {
      if (!kapandi) avatarHata = hataCoz(e);
    } finally {
      kaydedilen.avatar = false;
    }
  }

  async function avatarKaldir() {
    if (!ayar || kaydedilen.avatar) return;
    const eski = ayar.avatarMxc;
    kaydedilen.avatar = true;
    avatarHata = null;
    try {
      await zamanAsimli(odaAvatarKaldir(hedef.odaId));
      if (kapandi || !ayar) return;
      ayar.avatarMxc = null;
      onbellekEsle();
      acikOdayiGuncelle({ avatarMxc: null });
      bildirim.goster(t("ayarlar.avatarKaldirildi"), 3000, { tur: "tamam" });
      hedef.degisti?.();
    } catch (e) {
      if (!kapandi && ayar) {
        ayar.avatarMxc = eski;
        avatarHata = hataCoz(e);
      }
    } finally {
      kaydedilen.avatar = false;
    }
  }

  // ---- Text fields: validate inline, preserve draft on failure, offer Retry & Undo · Metin alanları: satır içi doğrula, hatada taslağı koru ----
  async function adKaydet() {
    if (!ayar || !ayar.adDegistirebilir || kaydedilen.ad) return;
    const yeni = adDeger.trim();
    if (!yeni) {
      adHata = { metin: t("dock.adBos"), tekrarlanabilir: false };
      return;
    }
    if (yeni.length > MAKS_AD) {
      adHata = { metin: t("ayarlar.hataAdUzun", { n: MAKS_AD }), tekrarlanabilir: false };
      return;
    }
    if (yeni === ayar.ad.trim()) {
      adDeger = ayar.ad;
      adHata = null;
      return;
    }
    kaydedilen.ad = true;
    adHata = null;
    try {
      await zamanAsimli(odaAyarlariniYaz(hedef.odaId, { ad: yeni }));
      if (kapandi || !ayar) return;
      ayar.ad = yeni;
      adDeger = yeni;
      adDokunuldu = false;
      onbellekEsle();
      acikOdayiGuncelle({ ad: yeni, avatarHarf: yeni.charAt(0).toUpperCase() || "#" });
      bildirim.goster(t("ayarlar.degisiklikKaydedildi"), 2500, { tur: "tamam" });
      hedef.degisti?.();
    } catch (e) {
      if (!kapandi) adHata = hataCoz(e);
    } finally {
      kaydedilen.ad = false;
    }
  }

  async function konuKaydet() {
    if (!ayar || !ayar.konuDegistirebilir || kaydedilen.konu) return;
    const yeni = konuDeger.trim();
    if (yeni.length > MAKS_KONU) {
      konuHata = { metin: t("ayarlar.hataKonuUzun", { n: MAKS_KONU }), tekrarlanabilir: false };
      return;
    }
    if (yeni === ayar.konu.trim()) {
      konuDeger = ayar.konu;
      konuHata = null;
      return;
    }
    kaydedilen.konu = true;
    konuHata = null;
    try {
      await zamanAsimli(odaAyarlariniYaz(hedef.odaId, { konu: yeni }));
      if (kapandi || !ayar) return;
      ayar.konu = yeni;
      konuDeger = yeni;
      konuDokunuldu = false;
      onbellekEsle();
      bildirim.goster(t("ayarlar.degisiklikKaydedildi"), 2500, { tur: "tamam" });
      hedef.degisti?.();
    } catch (e) {
      if (!kapandi) konuHata = hataCoz(e);
    } finally {
      kaydedilen.konu = false;
    }
  }

  async function adresKaydet() {
    if (!ayar || kaydedilen.adres || !adresDegisti || adresDurumu === "dolu") return;
    const yerel = adresYap(adresDeger);
    const yeni = yerel ? `#${yerel}:${sunucum}` : "";
    kaydedilen.adres = true;
    adresHata = null;
    try {
      await zamanAsimli(odaAyarlariniYaz(hedef.odaId, { adres: yeni }), 30_000);
      if (kapandi || !ayar) return;
      ayar.adres = yeni || null;
      adresDeger = yerel;
      adresDokunuldu = false;
      onbellekEsle();
      bildirim.goster(t(yeni ? "oda.adresKaydedildi" : "oda.adresKaldirildi"), 2500, { tur: "tamam" });
      hedef.degisti?.();
    } catch (e) {
      if (kapandi) return;
      // Taken in the meantime: the field itself says so. · Bu arada alınmış: bunu alanın kendisi söyler.
      if ((e as Partial<Hata>)?.tur === "adres_dolu") adresDurumu = "dolu";
      else adresHata = hataCoz(e);
    } finally {
      kaydedilen.adres = false;
    }
  }

  // ---- Who may enter, read and do what: chosen first, saved together · Kim girer, okur, ne yapar: önce seçilir, birlikte kaydedilir ----
  // These change the room for everybody, so a tap only drafts them; saving shows what will change and asks once.
  // Bunlar odayı herkes için değiştirir; dokunmak yalnızca taslağa yazar, kaydetmek neyin değişeceğini gösterip bir kez sorar.
  let denetimHata = $state<string | null>(null);
  const degisti = (k: keyof Denetimler) => !!ayar && !!gor && gor[k] !== ayar[k];

  function sec(parca: Partial<Denetimler>) {
    taslak = { ...taslak, ...parca };
    denetimHata = null;
  }
  function katilimSec(secilen: YazilabilirKatilim) {
    if (!ayar || !gor || gor.katilim === secilen) return;
    // Back to what it was: everything that came with the change goes too. · Eski hâline dönünce değişiklikle birlikte gelenler de gider.
    if (secilen === ayar.katilim) return sec({ katilim: ayar.katilim, katilimAlani: ayar.katilimAlani, istekDe: ayar.istekDe, dizinde: ayar.dizinde });
    // A room nobody can enter from Explore leaves Explore too. · Keşfet'ten girilemeyen oda Keşfet'ten de çıkar.
    sec({
      katilim: secilen,
      katilimAlani: secilen === "alan" ? hedefKatilimAlani : null,
      istekDe: false,
      dizinde: gor.dizinde && (secilen === "acik" || secilen === "istek"),
    });
  }

  const acikKapali = (a: boolean) => t(a ? "oda.acik" : "oda.kapali");
  const gecmisEtiketi = (g: GecmisKurali) => gecmisSecenekleri.find((s) => s.id === g)?.baslik ?? t("alanYonet.katilimDiger");
  const degisenler = $derived.by(() => {
    if (!ayar || !gor) return [];
    const l: { ad: string; eski: string; yeni: string }[] = [];
    if (degisti("katilim")) l.push({ ad: t("alanYonet.kimKatilabilir"), eski: katilimEtiketi(ayar.katilim), yeni: katilimEtiketi(gor.katilim) });
    if (degisti("gecmis")) l.push({ ad: t("oda.gecmis"), eski: gecmisEtiketi(ayar.gecmis), yeni: gecmisEtiketi(gor.gecmis) });
    for (const [k, ad] of [
      ["istekDe", t("oda.istekDe")],
      ["dizinde", t("alanYonet.kesfetteListele")],
      ["duyuru", t("alanYonet.duyuruOdasi")],
      ["aramalar", t("oda.aramalar")],
      ["uyeDavet", t("oda.uyeDavet")],
    ] as const)
      if (degisti(k)) l.push({ ad, eski: acikKapali(ayar[k]), yeni: acikKapali(gor[k]) });
    return l;
  });
  const disariAcilir = $derived((degisti("katilim") && gor?.katilim === "acik") || (degisti("gecmis") && gor?.gecmis === "herkes"));

  async function denetimleriKaydet() {
    if (!ayar || !gor || kaydedilen.denetimler || degisenler.length === 0) return;
    const y: OdaAyarYazimi = {};
    if (degisti("katilim") || degisti("istekDe")) {
      y.katilim = gor.katilim as YazilabilirKatilim;
      y.katilimAlani = gor.katilimAlani ?? undefined;
      y.istekDe = gor.istekDe;
      if (gor.dizinde) y.dizinde = true;
    }
    if (degisti("dizinde")) y.dizinde = gor.dizinde;
    if (degisti("gecmis")) y.gecmis = gor.gecmis as YazilabilirGecmis;
    if (degisti("duyuru")) y.duyuru = gor.duyuru;
    if (degisti("aramalar")) y.aramalar = gor.aramalar;
    if (degisti("uyeDavet")) y.uyeDavet = gor.uyeDavet;
    const yazilan = { ...taslak };
    kaydedilen.denetimler = true;
    denetimHata = null;
    try {
      await zamanAsimli(odaAyarlariniYaz(hedef.odaId, y), 40_000);
      if (kapandi || !ayar) return;
      Object.assign(ayar, yazilan);
      taslak = {};
      onbellekEsle();
      bildirim.goster(t("ayarlar.degisiklikKaydedildi"), 2500, { tur: "tamam" });
      hedef.degisti?.();
    } catch (e) {
      if (kapandi) return;
      denetimHata = hataCoz(e).metin;
      // Some of them may have been accepted: ask the room, the draft keeps the rest. · Bir kısmı kabul edilmiş olabilir: odaya sor, kalanı taslakta durur.
      void yukle();
    } finally {
      kaydedilen.denetimler = false;
    }
  }

  const cubuk = (n: HTMLElement) => {
    const boy = n.offsetHeight;
    return { duration: sureMs("--sure-orta"), css: (o: number) => `margin-bottom: ${(o - 1) * boy}px; opacity: ${o}` };
  };

  function geri() {
    if (degisenler.length > 0) birakOnay = true;
    else gezinme.odaAyarKapat();
  }
  gezinme.odaAyarBirak = () => {
    if (degisenler.length === 0) return true;
    birakOnay = true;
    return false;
  };

  /** Shows the change right away and puts it back when the server refuses. · Değişikliği hemen gösterir, sunucu reddederse geri alır. */
  async function hemenYaz(satir: "sifrele", gosterilen: Partial<OdaAyarBilgisi>, yazilan: OdaAyarYazimi): Promise<boolean> {
    if (!ayar || kaydedilen[satir]) return false;
    const eski = Object.fromEntries(Object.keys(gosterilen).map((k) => [k, ayar![k as keyof OdaAyarBilgisi]]));
    Object.assign(ayar, gosterilen);
    kaydedilen[satir] = true;
    try {
      await zamanAsimli(odaAyarlariniYaz(hedef.odaId, yazilan));
      if (!kapandi) {
        onbellekEsle();
        hedef.degisti?.();
      }
      return true;
    } catch (e) {
      if (ayar) Object.assign(ayar, eski);
      if (!kapandi) bildirim.goster(hataCoz(e).metin, 4500, { tur: "hata" });
      return false;
    } finally {
      kaydedilen[satir] = false;
    }
  }

  async function sifrelemeyiAc() {
    if (!(await hemenYaz("sifrele", { sifreli: true }, { sifrele: true })) || kapandi) return;
    acikOdayiGuncelle({ sifreli: true });
    bildirim.goster(t("alanYonet.sifrelemeAcildi"), 3000, { tur: "tamam" });
  }

  async function adresKopyala(deger: string) {
    try {
      await panoyaYaz(deger);
      bildirim.goster(t("bildirim.kopyalandi"), 2500, { tur: "tamam" });
    } catch {
      bildirim.goster(t("bildirim.kopyalanamadi"), 4000, { tur: "hata" });
    }
  }

  async function alandanAyril() {
    if (kaydedilen.ayril) return;
    kaydedilen.ayril = true;
    try {
      await zamanAsimli(odaAyril(hedef.odaId));
      if (kapandi) return;
      bildirim.goster(t("alanYonet.alandanAyrildin"), 3000, { tur: "tamam" });
      gezinme.odaAyarKapat();
      alanlar.kapatId(hedef.odaId);
      void alanlar.ustYenile();
    } catch (e) {
      if (!kapandi) bildirim.goster(hataCoz(e).metin, 4500, { tur: "hata" });
    } finally {
      kaydedilen.ayril = false;
    }
  }
</script>

<div
  class="ekran tus-ortu"
  in:kayGir|global
  out:kayCik|global
  use:geriKaydir={{ etkin: () => !gezinme.genis && gezinme.ustKatmanMi("odaAyar") && !uyelerAcik, geri }}
>
  <Baslik {baslik} {geri} {kenar} />

  <div class="ay-icerik ay-iki" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    {#if yukleniyor && !ayar}
      {#if iskeletGoster}
        <section class="ay-bolum ay-tam" aria-busy="true" aria-label={t("alanYonet.yukleniyor")}>
          <div class="ay-kart">
            {#each [0, 1, 2, 3] as i (i)}
              <div class="ay-iskelet">
                <span class="ay-iskelet-daire parilti"></span>
                <span class="ay-iskelet-metin">
                  <span class="ay-iskelet-satir parilti" style:width="{48 + i * 11}%"></span>
                  <span class="ay-iskelet-satir kisa parilti"></span>
                </span>
              </div>
            {/each}
          </div>
        </section>
      {/if}
    {:else if yuklemeHata && !ayar}
      <BosDurum maskot="hata" baslik={t("alanYonet.ayarlarYuklenemedi")} metin={yuklemeHata.metin} eylem={t("eylem.tekrarDene")} onEylem={() => void yukle()} />
    {:else if ayar && gor}
      <!-- Avatar + identity card · Avatar + kimlik kartı -->
      <section class="ay-bolum ay-tam">
        <h2>{t("ayarlar.bolumKimlik")}</h2>
        <div class="ay-kart govde kimlik-kart">
          <div class="avatar-bolum">
            <ProfilAvatar {harf} mxc={ayar.avatarMxc} ad={ayar.ad} boyut={72} anahtar={hedef.odaId} />
            {#if ayar.avatarDegistirebilir}
              <div class="avatar-eylemler">
                <label class="buton tonlu kucuk dosya" class:kilitli={kaydedilen.avatar}>
                  {#if kaydedilen.avatar}<span class="yuklenme"></span>{:else}<Ikon ad="galeri" boyut={18} />{/if}
                  {t("alanYonet.resmiDegistir")}
                  <input type="file" accept="image/*" onchange={avatarSec} disabled={kaydedilen.avatar} />
                </label>
                {#if ayar.avatarMxc}
                  <button type="button" class="buton cizgili kucuk kirmizi" onclick={() => (avatarKaldirOnay = true)} disabled={kaydedilen.avatar}>
                    {t("alanYonet.kaldir")}
                  </button>
                {/if}
              </div>
            {/if}
          </div>

          {#if avatarHata}
            <div class="alan-hata-kutu" role="alert">
              <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{avatarHata.metin}</span></span>
              {#if avatarHata.tekrarlanabilir && sonKirp}
                <div class="alan-hata-eylem">
                  <button type="button" class="buton metin" disabled={kaydedilen.avatar} onclick={() => sonKirp && void avatarYukle(sonKirp.blob, 512, 512, sonKirp.mime)}>
                    {t("eylem.yenidenDene")}
                  </button>
                </div>
              {/if}
            </div>
          {/if}

          <div class="alan">
            <span class="alan-ust">
              <span class="etiket">{t("alanYonet.ad")}</span>
              {#if ayar.adDegistirebilir && adDeger.trim().length > 200}
                <span class="alan-sayac" class:sinir={adDeger.trim().length > MAKS_AD}>{adDeger.trim().length}/{MAKS_AD}</span>
              {/if}
            </span>
            {#if ayar.adDegistirebilir}
              <div class="girdi-satir">
                <span class="alan-kutu girdi-kutu" class:hatali={!!adHata}>
                  <input
                    type="text"
                    bind:value={adDeger}
                    disabled={kaydedilen.ad}
                    aria-label={t("alanYonet.ad")}
                    oninput={() => { adDokunuldu = true; adHata = null; }}
                    onblur={() => { if (adDegisti && !adHata) void adKaydet(); }}
                    onkeydown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void adKaydet();
                      }
                    }}
                  />
                  {#if kaydedilen.ad}<span class="yuklenme"></span>{/if}
                </span>
                {#if adDegisti}
                  <button type="button" class="buton birincil kucuk" disabled={kaydedilen.ad} onclick={() => void adKaydet()}>{t("ayarlar.odaAdiKaydet")}</button>
                {/if}
              </div>
              {#if adHata}
                <div class="alan-hata-kutu" role="alert">
                  <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{adHata.metin}</span></span>
                  <div class="alan-hata-eylem">
                    {#if adHata.tekrarlanabilir}
                      <button type="button" class="buton metin" disabled={kaydedilen.ad} onclick={() => void adKaydet()}>{t("eylem.yenidenDene")}</button>
                    {/if}
                    <button type="button" class="buton metin" onmousedown={(e) => e.preventDefault()} onclick={() => { if (ayar) adDeger = ayar.ad; adHata = null; }}>{t("ayarlar.hataGeriAl")}</button>
                  </div>
                </div>
              {/if}
            {:else}
              <p class="salt">{ayar.ad}</p>
            {/if}
          </div>

          <div class="alan">
            <span class="alan-ust">
              <span class="etiket">{t("alanYonet.konu")}</span>
              {#if ayar.konuDegistirebilir && konuDeger.trim().length > 400}
                <span class="alan-sayac" class:sinir={konuDeger.trim().length > MAKS_KONU}>{konuDeger.trim().length}/{MAKS_KONU}</span>
              {/if}
            </span>
            {#if ayar.konuDegistirebilir}
              <div class="girdi-satir">
                <span class="alan-kutu girdi-kutu" class:hatali={!!konuHata}>
                  <textarea
                    rows="2"
                    bind:value={konuDeger}
                    placeholder={t("alanYonet.konuYok")}
                    disabled={kaydedilen.konu}
                    aria-label={t("alanYonet.konu")}
                    oninput={() => { konuDokunuldu = true; konuHata = null; }}
                    onblur={() => { if (konuDegisti && !konuHata) void konuKaydet(); }}
                    onkeydown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void konuKaydet();
                      }
                    }}
                  ></textarea>
                  {#if kaydedilen.konu}<span class="yuklenme"></span>{/if}
                </span>
                {#if konuDegisti}
                  <button type="button" class="buton birincil kucuk" disabled={kaydedilen.konu} onclick={() => void konuKaydet()}>{t("ayarlar.odaAdiKaydet")}</button>
                {/if}
              </div>
              {#if konuHata}
                <div class="alan-hata-kutu" role="alert">
                  <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{konuHata.metin}</span></span>
                  <div class="alan-hata-eylem">
                    {#if konuHata.tekrarlanabilir}
                      <button type="button" class="buton metin" disabled={kaydedilen.konu} onclick={() => void konuKaydet()}>{t("eylem.yenidenDene")}</button>
                    {/if}
                    <button type="button" class="buton metin" onmousedown={(e) => e.preventDefault()} onclick={() => { if (ayar) konuDeger = ayar.konu; konuHata = null; }}>{t("ayarlar.hataGeriAl")}</button>
                  </div>
                </div>
              {/if}
            {:else}
              <p class="salt" class:soluk={!ayar.konu}>{ayar.konu || t("alanYonet.konuYok")}</p>
            {/if}
          </div>

          {#if adresYazilir}
            <div class="alan">
              <AdresAlani
                deger={adresDeger}
                degis={(v) => { adresDeger = v; adresDokunuldu = true; adresHata = null; }}
                bind:durum={adresDurumu}
                mevcut={adresYerel(ayar.adres ?? "")}
                bosNot={t("oda.adresYok")}
                kilitli={kaydedilen.adres}
                gonder={() => void adresKaydet()}
                kopyala={() => ayar?.adres && void adresKopyala(ayar.adres)}
              />
              {#if adresDegisti || kaydedilen.adres}
                <button type="button" class="buton birincil kucuk adres-kaydet" disabled={kaydedilen.adres || adresDurumu === "dolu" || adresDurumu === "bakiliyor"} onclick={() => void adresKaydet()}>
                  {#if kaydedilen.adres}<span class="yuklenme"></span>{/if}{t("ayarlar.odaAdiKaydet")}
                </button>
              {/if}
              {#if adresHata}<p class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} /><span>{adresHata.metin}</span></p>{/if}
            </div>
          {/if}
        </div>

        <!-- Read only: one row to copy it from · Salt okunur: kopyalamak için tek satır -->
        {#if ayar.adres && !adresYazilir}
          <div class="ay-kart">
            <button type="button" class="ay-satir dugme" data-dalga onclick={() => ayar?.adres && void adresKopyala(ayar.adres)}>
              <span class="ay-simge"><Ikon ad="baglanti" boyut={20} /></span>
              <span class="ay-metin">
                <strong>{t("alanYonet.adres")}</strong>
                <span class="mono">{ayar.adres}</span>
              </span>
              <Ikon ad="kopya" boyut={18} />
            </button>
          </div>
        {/if}
      </section>

      <!-- Defer lower settings cards until the slide-in finishes so frame 0 renders only the top identity card. -->
      <!-- Alt ayar kartlarını kayma geçişi bitene kadar ertele; 0. kare yalnızca üst kimlik kartını çizer. -->
      <Ertele sure="--sure-ekran" enFazlaMs={220}>
        {#snippet iskelet()}
          <section class="ay-bolum" aria-hidden="true">
            <div class="ay-kart">
              {#each [0, 1, 2] as i (i)}
                <div class="ay-iskelet">
                  <span class="ay-iskelet-daire parilti"></span>
                  <span class="ay-iskelet-metin">
                    <span class="ay-iskelet-satir parilti" style:width="{50 + i * 12}%"></span>
                    <span class="ay-iskelet-satir kisa parilti"></span>
                  </span>
                </div>
              {/each}
            </div>
          </section>
        {/snippet}

        <!-- Who can join · Kim katılabilir -->
        <section class="ay-bolum">
          <h2 id="ayar-katilim-baslik">{t("alanYonet.kimKatilabilir")}</h2>
          {#if ayar.katilimDegistirebilir}
            <RadyoListe secenekler={katilimSecenekleri} deger={gor.katilim} sec={katilimSec} etiketId="ayar-katilim-baslik" kilitli={kaydedilen.denetimler} />
            {#if gor.katilim === "alan" && ayar.istekDeOlur}
              <div class="ay-kart">
                {@render anahtarSatiri("kapi", t("oda.istekDe"), t("oda.istekDeAlt"), gor.istekDe, (istekDe) => sec({ istekDe }), kaydedilen.denetimler)}
              </div>
            {/if}
          {:else}
            {@render salt("kisi", katilimEtiketi(ayar.katilim))}
          {/if}
        </section>

        <!-- Who reads what was written before they came · Gelmeden önce yazılanları kim okur -->
        {#if !ayar.alan}
          <section class="ay-bolum">
            <h2 id="ayar-gecmis-baslik">{t("oda.gecmis")}</h2>
            {#if ayar.gecmisDegistirebilir}
              <RadyoListe secenekler={gecmisSecenekleri} deger={gor.gecmis} sec={(gecmis) => sec({ gecmis })} etiketId="ayar-gecmis-baslik" kilitli={kaydedilen.denetimler} />
            {:else}
              {@render salt("saat", gecmisSecenekleri.find((s) => s.id === ayar?.gecmis)?.baslik ?? t("alanYonet.katilimDiger"))}
            {/if}
          </section>
        {/if}

        <!-- What I may not change is not shown as a dead switch. · Değiştiremediğim şey ölü anahtar olarak gösterilmez. -->
        {#if dizinSorulur || duyuruSorulur || sifreSorulur}
          <section class="ay-bolum">
            <h2>{t("ayarlar.bolumErisim")}</h2>
            <div class="ay-kart">
              {#if dizinSorulur}
                {@render anahtarSatiri("pusula", t("alanYonet.kesfetteListele"), t("alanYonet.kesfetteListeleAlt"), gor.dizinde, (dizinde) => sec({ dizinde }), kaydedilen.denetimler)}
              {/if}
              {#if duyuruSorulur}
                {@render anahtarSatiri("zil", t("alanYonet.duyuruOdasi"), t("alanYonet.duyuruOdasiAlt"), gor.duyuru, (duyuru) => sec({ duyuru }), kaydedilen.denetimler)}
              {/if}
              {#if sifreSorulur}
                <button type="button" class="ay-satir dugme" data-dalga disabled={kaydedilen.sifrele} onclick={() => (sifreOnay = true)}>
                  <span class="ay-simge"><Ikon ad="kilit" boyut={20} /></span>
                  <span class="ay-metin">
                    <strong>{t("alanYonet.sifrelemeyiAc")}</strong>
                    <span>{t("alanYonet.sifrelemeyiAcAlt")}</span>
                  </span>
                  {#if kaydedilen.sifrele}<span class="yuklenme"></span>{:else}<Ikon ad="sagOk" boyut={20} />{/if}
                </button>
              {/if}
            </div>
          </section>
        {/if}

        {#if ayar.gucDegistirebilir}
          <section class="ay-bolum">
            <h2>{t("oda.uyeYetkileri")}</h2>
            <div class="ay-kart">
              {#if !ayar.alan}
                {@render anahtarSatiri("telefon", t("oda.aramalar"), t("oda.aramalarAlt"), gor.aramalar, (aramalar) => sec({ aramalar }), kaydedilen.denetimler)}
              {/if}
              {@render anahtarSatiri("kisiEkle", t("oda.uyeDavet"), t("oda.uyeDavetAlt"), gor.uyeDavet, (uyeDavet) => sec({ uyeDavet }), kaydedilen.denetimler)}
            </div>
          </section>
        {/if}

        <!-- Space-only management & leave rows · Yalnızca alan ayarlarındaki yönetim ve ayrılma satırları -->
        {#if ayar.alan}
          <section class="ay-bolum">
            <h2>{t("ayarlar.bolumYonetim")}</h2>
            <div class="ay-kart">
              <button type="button" class="ay-satir dugme" data-dalga onclick={() => (uyelerAcik = true)}>
                <span class="ay-simge"><Ikon ad="kisi" boyut={20} /></span>
                <span class="ay-metin"><strong>{t("alanYonet.uyelerYetkiler")}</strong></span>
                <Ikon ad="sagOk" boyut={20} />
              </button>
              {#if alanYetki?.cocukYonetebilir}
                <button type="button" class="ay-satir dugme" data-dalga onclick={() => (altAlanAcik = true)}>
                  <span class="ay-simge"><Ikon ad="izgara" boyut={20} /></span>
                  <span class="ay-metin"><strong>{t("alanYonet.altAlanOlustur")}</strong></span>
                  <Ikon ad="sagOk" boyut={20} />
                </button>
              {/if}
            </div>
          </section>

          <section class="ay-bolum ay-tam">
            <h2>{t("ayarlar.bolumTehlike")}</h2>
            <div class="ay-kart">
              <button type="button" class="ay-satir dugme tehlike" data-dalga disabled={kaydedilen.ayril} onclick={() => (ayrilOnay = true)}>
                <span class="ay-simge"><Ikon ad="cikis" boyut={20} /></span>
                <span class="ay-metin"><strong>{t("alanYonet.alandanAyril")}</strong></span>
                {#if kaydedilen.ayril}<span class="yuklenme"></span>{/if}
              </button>
            </div>
          </section>
        {/if}
      </Ertele>
    {/if}
  </div>

  {#if degisenler.length > 0}
    <div class="kaydet-cubugu" data-alt-cubuk transition:cubuk>
      {#if denetimHata}<p class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} /><span>{denetimHata}</span></p>{/if}
      <div class="kaydet-satir">
        <span class="kaydet-metin" role="status">{t("oda.kaydedilmemis", { n: degisenler.length })}</span>
        <button type="button" class="buton metin cubuk-dugme" disabled={kaydedilen.denetimler} onclick={() => { taslak = {}; denetimHata = null; }}>{t("oda.geriAl")}</button>
        <button type="button" class="buton birincil cubuk-dugme" disabled={kaydedilen.denetimler} onclick={() => (kaydetOnay = true)}>
          {#if kaydedilen.denetimler}<span class="yuklenme"></span>{/if}{t("eylem.kaydet")}
        </button>
      </div>
    </div>
  {/if}

  {#if uyelerAcik}
    <Uyeler odaId={hedef.odaId} onkapat={() => (uyelerAcik = false)} />
  {/if}
</div>

{#if kirpDosya}
  <KareKirp dosya={kirpDosya} cikti={512} onbitti={avatarYukle} onkapat={() => (kirpDosya = null)} />
{/if}

{#if avatarKaldirOnay}
  <SilOnay
    baslik={t("ayarlar.avatarKaldirBaslik")}
    metin={t("ayarlar.odaAvatarKaldirOnay")}
    eylem={t("alanYonet.kaldir")}
    onay={() => void avatarKaldir()}
    onkapat={() => (avatarKaldirOnay = false)}
  />
{/if}

{#if altAlanAcik && ayar}
  <OdaOlustur
    tur="alan"
    ust={{ id: hedef.odaId, ad: ayar.ad }}
    onolustu={() => {
      hedef.degisti?.();
      gezinme.odaAyarKapat();
    }}
    onkapat={() => (altAlanAcik = false)}
  />
{/if}

{#if kaydetOnay}
  <AltSayfa baslik={t("oda.degisiklikOnay")} onkapat={() => (kaydetOnay = false)}>
    <p class="onay-metin">{t("oda.degisiklikAlt")}</p>
    <ul class="degisenler">
      {#each degisenler as d (d.ad)}
        <li><strong>{d.ad}</strong><span>{d.eski} → <b>{d.yeni}</b></span></li>
      {/each}
    </ul>
    {#if disariAcilir}<p class="alan-hata"><Ikon ad="uyari" boyut={16} /><span>{t("oda.disariAcilir")}</span></p>{/if}
    {#snippet altlik()}
      <div class="onay-dugmeler">
        <button type="button" class="buton cizgili" onclick={() => (kaydetOnay = false)}>{t("eylem.iptal")}</button>
        <button type="button" class="buton birincil" onclick={() => { kaydetOnay = false; void denetimleriKaydet(); }}>{t("oda.onayla")}</button>
      </div>
    {/snippet}
  </AltSayfa>
{/if}

{#if birakOnay}
  <SilOnay
    baslik={t("oda.birak")}
    metin={t("oda.birakAlt")}
    eylem={t("oda.birakEylem")}
    onay={() => { taslak = {}; gezinme.odaAyarKapat(); }}
    onkapat={() => (birakOnay = false)}
  />
{/if}

{#if sifreOnay}
  <SilOnay
    baslik={t("alanYonet.sifrelemeyiAc")}
    metin={t("alanYonet.sifrelemeOnay")}
    eylem={t("alanYonet.sifrelemeAcEylem")}
    tehlike={false}
    onay={() => void sifrelemeyiAc()}
    onkapat={() => (sifreOnay = false)}
  />
{/if}

{#if ayrilOnay}<AyrilOnay odaId={hedef.odaId} alan onay={() => void alandanAyril()} onkapat={() => (ayrilOnay = false)} />{/if}

{#snippet salt(ikon: IkonAdi, metin: string)}
  <div class="ay-kart">
    <div class="ay-satir">
      <span class="ay-simge"><Ikon ad={ikon} boyut={20} /></span>
      <span class="ay-metin"><strong>{metin}</strong></span>
    </div>
  </div>
{/snippet}

{#snippet anahtarSatiri(ikon: IkonAdi, baslik: string, alt: string, acik: boolean, degis: (acik: boolean) => void, kilitli: boolean)}
  <div class="ay-satir">
    <span class="ay-simge"><Ikon ad={ikon} boyut={20} /></span>
    <span class="ay-metin">
      <strong>{baslik}</strong>
      <span>{alt}</span>
    </span>
    <Anahtar {acik} {degis} etiket={baslik} {kilitli} />
  </div>
{/snippet}

<style>
  .ekran { container-type: inline-size; touch-action: pan-y; position: absolute; inset: 0; z-index: 22; display: flex; flex-direction: column; background: var(--zemin); }
  .kimlik-kart { gap: 1rem; }
  .avatar-bolum { display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; }
  .avatar-eylemler { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; }
  .dosya { cursor: pointer; position: relative; }
  .dosya.kilitli { opacity: .5; pointer-events: none; }
  .dosya input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; }
  .girdi-satir { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; min-width: 0; }
  /* Save goes under a long text: beside it, the text would wrap anew the moment the button appears · Kaydet uzun yazının altına iner: yanında dursa düğme belirince yazı yeniden kırılırdı */
  .girdi-satir:has(textarea) { flex-direction: column; align-items: stretch; }
  .girdi-satir:has(textarea) > .girdi-kutu { flex: none; }
  .girdi-satir:has(textarea) > .buton { align-self: flex-end; }
  .girdi-kutu { flex: 1 1 12rem; }
  .salt { font-size: 1rem; line-height: 1.45; color: var(--yazi); padding: 4px 0; white-space: pre-wrap; }
  .salt.soluk { color: var(--yazi-2); }
  .adres-kaydet { justify-self: start; }
  .kaydet-cubugu { position: relative; z-index: 1; flex: none; display: grid; gap: .5rem; padding: .75rem 1rem calc(.75rem + env(safe-area-inset-bottom)); background: var(--yuzey-1); border-top: 1px solid var(--kenar-ince); }
  .kaydet-satir { display: flex; align-items: center; gap: .5rem; width: 100%; max-width: 60rem; margin: 0 auto; }
  .kaydet-metin { flex: 1; min-width: 0; font-size: .9375rem; }
  .cubuk-dugme { flex: none; width: auto; min-width: 0; padding-inline: 1.25rem; }
  .onay-metin { font-size: .9375rem; color: var(--yazi-2); }
  .degisenler { list-style: none; margin: 0; padding: 0; display: grid; gap: .75rem; }
  .degisenler li { display: grid; gap: 2px; }
  .degisenler span { font-size: .875rem; color: var(--yazi-2); overflow-wrap: anywhere; }
  .degisenler b { color: var(--yazi); font-weight: 600; }
  .onay-dugmeler { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; }
  .mono { font-family: var(--mono-tipi); overflow-wrap: anywhere; }
</style>
