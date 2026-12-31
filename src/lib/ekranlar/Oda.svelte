<!--
  One open room: header (back, avatar, name, encryption chip, call button in 1:1 rooms), timeline and the composer.
  Timeline: grouped by day (sticky date chip) and by sender (5 min, Tek/İlk/Orta/Son corners), "Yeni mesajlar" divider, jump-to-bottom button with
  an unread count, load older on scroll to top, stick to bottom for new messages (also when the keyboard resizes the view), new messages rise in.
  Encryption is said ONCE (header chip, start of the conversation); messages carry only a small status icon. Long press / right click = context menu.
  Açık bir oda: başlık (geri, avatar, ad, şifreleme çipi, 1:1 odalarda arama düğmesi), zaman çizelgesi ve yazma alanı.
  Zaman çizelgesi: güne (yapışkan tarih hapı) ve gönderene (5 dk, Tek/İlk/Orta/Son köşeleri) göre gruplu, "Yeni mesajlar" ayırıcısı, sayılı en alta in düğmesi,
  üste kaydırınca eskileri yükler, yeni mesajda alta yapışır (klavye görünümü yeniden boyutlasa da), yeni mesajlar yükselerek gelir.
  Şifreleme BİR kez söylenir (başlık çipi, konuşmanın başı); mesajlarda yalnızca küçük durum simgesi var. Uzun basma / sağ tık = bağlam menüsü.
  Context menu (long press): a quick reaction bar on top, then only the actions that work for that message (Yanıtla, Düzenle, Kopyala, İlet, Sabitle,
  Sil), gated by ownership and the room's power levels. Nothing can leave this screen black: a load error, a 15 s timeout and any render error
  all end in the mascot error state (the whole screen sits inside a <svelte:boundary>).
  Bağlam menüsü (uzun basma): üstte hızlı tepki çubuğu, altında yalnızca o mesaj için çalışan eylemler (Yanıtla, Düzenle, Kopyala, İlet, Sabitle, Sil);
  sahiplik ve odanın yetki düzeylerine bağlı. Hiçbir şey bu ekranı siyah bırakamaz: yükleme hatası, 15 sn zaman aşımı ve her çizim hatası maskotlu hata
  durumuna varır (ekranın tamamı bir <svelte:boundary> içindedir).
-->
<script module lang="ts">
  /** When the last chat was opened (ms) · Son sohbetin açıldığı an (ms) */
  let sonAcilis = -Infinity;
</script>

<script lang="ts">
  import { kisayollar } from "../ayarDosyasi/kisayol.svelte";
  import { panoyaYaz } from "../pano";
  import { medyaKaydet } from "../api/komutlar";
  import { saatYaz } from "../zaman-bicim";
  import { egri, hareketVar, sureMs } from "../hareket";
  import { dikkatSayisi, odalar } from "../durum/odalar.svelte";
  import { onDestroy, onMount, untrack } from "svelte";
  import type { OkuyanKisi, ZamanOgesi } from "../api/tipler";
  import Avatar from "../bilesenler/Avatar.svelte";
  import { kisiRenk } from "../kisiRenk";
  import BosDurum from "../bilesenler/BosDurum.svelte";
  import TembelKatman from "../bilesenler/TembelKatman.svelte";
  import OdaIciArama from "../arama-mesaj/OdaIciArama.svelte";
  import { uzunBasma } from "../dokunma";
  import { gorunumStili, sohbetGorunumu } from "../durum/sohbetGorunum.svelte";
  import BaglamMenusu, { type MenuEylemi } from "../bilesenler/BaglamMenusu.svelte";
  import { hizliGecis } from "../durum/hizliGecis.svelte";
  import EsitlemeSeridi from "../bilesenler/EsitlemeSeridi.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import OdaAramasi from "../arama-mesaj/OdaAramasi.svelte";
  import MesajBalonu, { type Konum } from "../bilesenler/MesajBalonu.svelte";
  import OdaOlaySatiri from "../bilesenler/OdaOlaySatiri.svelte";
  import MedyaBekleyenler from "../medya/MedyaBekleyenler.svelte";
  import YazmaAlani from "../bilesenler/YazmaAlani.svelte";
  import YazmaKapali from "../bilesenler/YazmaKapali.svelte";
  import OkuyanListesi from "../bilesenler/OkuyanListesi.svelte";
  import KapiCubugu from "../bilesenler/KapiCubugu.svelte";
  import SabitCubugu from "../bilesenler/SabitCubugu.svelte";
  import KisilerPaneli from "../bilesenler/KisilerPaneli.svelte";
  import GonderilemediSayfasi from "../bilesenler/GonderilemediSayfasi.svelte";
  import SilOnay from "../bilesenler/SilOnay.svelte";
  import TepkiCubugu from "../bilesenler/TepkiCubugu.svelte";
  import TepkiKimler from "../bilesenler/TepkiKimler.svelte";
  import TepkiMenusu from "../bilesenler/TepkiMenusu.svelte";
  import VarlikRozeti from "../bilesenler/VarlikRozeti.svelte";
  import { mesajaGit } from "../arama-mesaj/atla";
  import { gercekOlay, iletilebilir, sil as mesajiSil, sabitle as mesajiSabitle, tepkiVer } from "../mesaj/eylemler";
  import { yazma } from "../durum/yazma.svelte";
  import type { Tepki } from "../api/tipler";
  import { arama } from "../durum/arama.svelte";
  import { ec } from "../arama-ec/ec.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { duzen } from "../durum/duzen.svelte";
  import { klavye, type OdaKlavye } from "../klavyeKisayol.svelte";
  import { kullaniciKartiAc } from "../durum/kullaniciKarti.svelte";
  import { ayarDosyasi } from "../durum/ayarDosyasi.svelte";
  import { ayarlar } from "../durum/ayarlar.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { istekler } from "../durum/istekler.svelte";
  import { uyeler } from "../durum/uyeler.svelte";
  import { varlik } from "../durum/varlik.svelte";
  import { yazanMetniKur } from "../durum/yazanlar.svelte";
  import { zaman } from "../durum/zaman.svelte";
  import { Cizelge, gercekMi } from "../durum/cizelge.svelte";
  import { t, type Anahtar } from "../i18n";
  import { gunEtiketi } from "../zaman-bicim";
  import { tercihler } from "../durum/tercihler.svelte";
  import OdaRengi from "../bilesenler/OdaRengi.svelte";
  import Parcaciklar from "../bilesenler/Parcaciklar.svelte";
  import SohbetZemini from "../bilesenler/SohbetZemini.svelte";
  import { harfRenkleri, resimRenkleri, type RenkCifti } from "../odaRenk";

  let { odaId }: { odaId: string } = $props();

  // A call running in this room that we are not in: the header's call button becomes a green "Katıl" (no separate strip above the app).
  // Bu odada süren ve içinde olmadığımız arama: başlıktaki arama düğmesi yeşil "Katıl" olur (uygulamanın üstünde ayrı şerit yok).
  const surenArama = $derived(!ec.etkin ? ec.aktifler[odaId] : undefined);
  const katilinabilir = $derived(!!surenArama && !surenArama.benIcinde);
  function aramayaKatil() {
    const o = odalar.liste.find((x) => x.id === odaId);
    if (o) ec.katil({ id: o.id, ad: o.ad, avatarHarf: o.avatarHarf, avatarMxc: o.avatarMxc, dm: o.dm, sesli: o.dm });
  }

  // This room's header, kept until the screen is gone: jumping straight to another room clears `zaman.bilgi` while this screen is still
  // drawn, and reading it then crashed the whole room. · Bu odanın başlığı, ekran gidene dek tutulur: doğrudan başka odaya geçmek,
  // bu ekran hâlâ çizilirken `zaman.bilgi`yi siler; o an okumak bütün odayı çökertiyordu.
  const buOda = untrack(() => odaId);
  /** Is there a composer? Not where only some may write, nor in a room that was replaced. · Yazma alanı var mı? Yalnızca bazılarının yazabildiği ya da yeri değiştirilen odada yok. */
  const yazilir = $derived(zaman.yazabilir && !zaman.yeniOda);
  let sonBilgi: typeof zaman.bilgi = null;
  const bilgi = $derived.by(() => {
    if (zaman.bilgi?.id === buOda) sonBilgi = zaman.bilgi;
    return sonBilgi;
  });

  // Open first, so the very first frame draws this room and not the one that was open before (the parent re-creates this component per room
  // with {#key}). · Önce aç; ilk kare önceden açık olan odayı değil bunu çizsin (üst bileşen {#key} ile her odada yeniden kurar).
  const bilet = zaman.biletAl();
  void zaman.ac(buOda, bilet);
  /** Which rows are drawn, where the view stays, when more is loaded · Hangi satırlar çizilir, görünüm nerede durur, ne zaman daha fazlası yüklenir */
  const cizelge = new Cizelge(buOda);

  // Fixed cycles with coprime lengths: the pattern looks irregular but is identical on every render (nothing flickers or shifts).
  // Uzunlukları aralarında asal sabit döngüler: desen düzensiz görünür ama her çizimde aynıdır (titreme ya da kayma olmaz).
  const ISKELET_TARAF = [0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 0, 1, 1];
  const ISKELET_GENISLIK = [58, 42, 66, 36, 52, 70, 46, 62, 34, 56, 48];
  const ISKELET_YUKSEKLIK = [2.75, 2.35, 3.5, 2.35, 2.75, 4.6, 2.35];
  /** Row `i` of the history skeleton: side, whether the left avatar shows (last of a left run), and size.
   *  Geçmiş iskeletinin `i`. satırı: taraf, sol avatarın görünüp görünmediği (sol dizinin sonuncusu) ve boyut. */
  function iskeletSatiri(i: number) {
    const sag = ISKELET_TARAF[i % ISKELET_TARAF.length] === 1;
    const sonrakiSag = ISKELET_TARAF[(i + 1) % ISKELET_TARAF.length] === 1;
    const oncekiAyni = i > 0 && ISKELET_TARAF[(i - 1) % ISKELET_TARAF.length] === (sag ? 1 : 0);
    return {
      sag,
      avatar: !sag && sonrakiSag,
      grup: oncekiAyni,
      g: ISKELET_GENISLIK[(i * 3) % ISKELET_GENISLIK.length],
      y: ISKELET_YUKSEKLIK[(i * 5) % ISKELET_YUKSEKLIK.length],
    };
  }
  const boslukVar = $derived(zaman.ogeler.some((o) => o.tur === "bosluk"));
  /** No message to show yet and more may come: the first page is on its way · Henüz gösterilecek mesaj yok ve gelebilir: ilk sayfa yolda */
  const ilkSayfaYolda = $derived(cizelge.gunler.length === 0 && (zaman.yukleniyor || (!zaman.basaUlasildi && !zaman.eskiHata && !cizelge.tukendi)));
  // Skeleton only after 400 ms of waiting (no flash on a quick open). · İskelet yalnızca 400 ms beklenince (hızlı açılışta yanıp sönme olmasın).
  let iskeletZamani = $state(false);
  $effect(() => {
    if (!ilkSayfaYolda) {
      iskeletZamani = false;
      return;
    }
    const z = setTimeout(() => (iskeletZamani = true), 400);
    return () => clearTimeout(z);
  });

  // Nothing to show may never last: no answer in 10 s → the room is opened once more by itself; still nothing after 20 s → say so, with a way
  // to try again. Whatever the cause, the placeholders do not stay for good.
  // Gösterilecek bir şeyin olmaması asla sürmemeli: 10 sn yanıt yoksa oda bir kez kendiliğinden yeniden açılır; 20 sn sonra hâlâ yoksa bunu söyle
  // ve yeniden deneme yolu ver. Sebebi ne olursa olsun yer tutucular temelli kalmaz.
  let zamanAsimi = $state(false);
  $effect(() => {
    if (!ilkSayfaYolda || zamanAsimi) return;
    const bir = setTimeout(() => zaman.yanitVerdi || void zaman.yeniden(buOda, bilet), 10_000);
    const iki = setTimeout(() => (zamanAsimi = true), 20_000);
    return () => {
      clearTimeout(bir);
      clearTimeout(iki);
    };
  });
  // It came after all · Sonunda geldi
  $effect(() => {
    if (!ilkSayfaYolda) zamanAsimi = false;
  });
  function yenidenAc() {
    zamanAsimi = false;
    void zaman.yeniden(buOda, bilet);
  }

  onDestroy(() => void zaman.kapat(bilet));

  async function gonder(metin: string, html: string | null, yanitOlayId: string | null, bahsedilenler: string[] = [], odaBahset = false) {
    // What I send goes to the end of the room: that is where the view goes too (cizelge.svelte.ts), also from an old place.
    // Yolladığım odanın sonuna gider: görünüm de oraya gider (cizelge.svelte.ts); eski bir yerdeyken de.
    if (zaman.odak !== null) cizelge.asagiIn();
    try {
      await zaman.gonder(metin, html, yanitOlayId, bahsedilenler, odaBahset);
    } catch (e) {
      bildirim.goster(t(`hata.${(e as { tur: string }).tur}` as Anahtar), 4000, { tur: "hata" });
    }
  }

  async function yenidenDene(ogeId: string) {
    try {
      await zaman.yenidenDene(ogeId);
    } catch {
      bildirim.goster(t("oda.yenidenDeneHata"), 4000, { tur: "hata" });
    }
  }

  async function vazgec(oge: ZamanOgesi) {
    try {
      await zaman.vazgec(oge.id);
    } catch {
      bildirim.goster(t("hata.diger"), 4000, { tur: "hata" });
    }
  }

  // Ask once per failed message; `sorulan` is not reactive on purpose. · Başarısız mesaj başına bir kez sor; `sorulan` bilerek reaktif değil.
  let basarisizHedef = $state<ZamanOgesi | null>(null);
  const sorulan = new Set<string>();
  $effect(() => {
    const b = zaman.ogeler.find((o) => o.kendi && o.durum === "hata" && !sorulan.has(o.id));
    if (!b || untrack(() => basarisizHedef)) return;
    sorulan.add(b.id);
    basarisizHedef = b;
  });

  // ---- Layers owned by the room: info, members, customize sheet, in-chat search · Odanın sahip olduğu katmanlar: bilgi, üyeler, özelleştir sayfası, sohbet içi arama ----
  let bilgiAcik = $state(false);
  let uyelerAcik = $state(false);
  let davetAcik = $state(false);
  let ozellestirAcik = $state(false);
  let aramaAcik = $state(false);
  let aramaVim = $state(false);
  let aramaApi: { adim: (yon: -1 | 1) => string | null; odakla: () => void; kapat: () => void } | null = null;
  let aramaDurum = $state({ sira: 0, toplam: 0 });
  /** Words of the CURRENT results and the events they matched: only those bubbles highlight (others keep their formatting).
   *  GÜNCEL sonuçların kelimeleri ve eşleştikleri olaylar: yalnızca o balonlar vurgulanır (diğerleri biçimini korur). */
  let aramaVurgu = $state.raw<{ sorgu: string; idler: Set<string> }>({ sorgu: "", idler: new Set() });
  let aktifOlay = $state<string | null>(null);
  let aramaSorgu = $state("");
  const gorunum = $derived(sohbetGorunumu.al(odaId));
  let fotolu = $state(false);
  // Colours of the room's picture, for the room's own button in the header only; the messages keep a plain ground.
  // Oda resminin renkleri, yalnızca üst çubuktaki oda butonu için; mesajların zemini sade kalır.
  let resimdenRenk = $state<{ mxc: string; renk: RenkCifti | null } | null>(null);
  const renkMxc = $derived(tercihler.d.odaRenkleri ? (bilgi?.avatarMxc ?? null) : null);
  $effect(() => {
    const mxc = renkMxc;
    if (!mxc) return;
    let gecerli = true;
    void resimRenkleri(mxc).then((renk) => gecerli && (resimdenRenk = { mxc, renk }));
    return () => (gecerli = false);
  });
  const odaRenkleri = $derived.by<RenkCifti | null>(() => {
    if (!bilgi || !tercihler.d.odaRenkleri || ayarDosyasi.tema?.tarz.odaRengi === false) return null;
    if (!renkMxc) return harfRenkleri(bilgi.karsiKullanici ?? bilgi.id);
    // Until the picture is read nothing is shown, so the colour never jumps. · Resim okunana dek bir şey gösterilmez; renk hiç zıplamaz.
    return resimdenRenk?.mxc === renkMxc ? resimdenRenk.renk : null;
  });

  // ---- Context menu: only actions that really work · Bağlam menüsü: yalnızca gerçekten çalışan eylemler ----
  let menu = $state<{ x: number; y: number; oge: ZamanOgesi } | null>(null);
  let hizliTepki = $state<{ x: number; y: number; oge: ZamanOgesi } | null>(null);
  // Sheets opened from the menu · Menüden açılan sayfalar
  let tepkiSecici = $state<{ oge: ZamanOgesi; capa: DOMRect | null } | null>(null);
  let tepkiKimlerHedef = $state<{ oge: ZamanOgesi; anahtar: string } | null>(null);
  let okuyanHedef = $state<{ oge: ZamanOgesi; capa: DOMRect | null } | null>(null);
  let bilgiHedef = $state<{ oge: ZamanOgesi; capa: DOMRect | null } | null>(null);
  // A Matrix read receipt sits only on the newest event a person has read, so whoever read a later message has read this one too.
  // Matrix'te okundu bilgisi yalnızca kişinin okuduğu en yeni olayda durur; sonraki bir mesajı okuyan bunu da okumuştur.
  function sonrakiOkuyanlar(oge: ZamanOgesi): ZamanOgesi["okuyanlar"] {
    const ogeler = zaman.ogeler;
    const i = ogeler.findIndex((o) => o.id === oge.id);
    if (i < 0) return [];
    const sonraki = ogeler.slice(i + 1);
    // Someone who wrote after it has read it as well; their read time is unknown, so none is shown.
    // Sonrasında yazan kişi de okumuştur; okuma saati bilinmediği için saat gösterilmez.
    const yazanlar = sonraki
      .filter((o) => !o.kendi && o.olayId && (o.metin !== null || o.medya !== null))
      .map((o) => ({ id: o.gonderen, ad: o.gonderenAd, avatarMxc: o.gonderenAvatarMxc, zaman: null }));
    return [...sonraki.flatMap((o) => o.okuyanlar ?? []), ...yazanlar];
  }
  let silHedef = $state<ZamanOgesi | null>(null);
  let sikayetHedef = $state<{ oge: ZamanOgesi; capa: DOMRect | null } | null>(null);
  let iletHedef = $state<ZamanOgesi | null>(null);

  /** Live readers already exclude the sender in `zaman.rs`; guard only if stale/mock data includes them. */
  /** Canlı okuyanlar `zaman.rs`'te göndereni zaten eler; yalnızca eski/örnek veride varsa süz. */
  function okuyanlarIcin(oge: ZamanOgesi): OkuyanKisi[] {
    return oge.okuyanlar.some((k) => k.id === oge.gonderen)
      ? oge.okuyanlar.filter((k) => k.id !== oge.gonderen)
      : oge.okuyanlar;
  }

  async function medyayiKaydet(oge: ZamanOgesi) {
    try {
      const ad = await medyaKaydet(oge.medya!.kaynakId);
      bildirim.goster(t("menu.kaydedildi", { ad }), 3500, { tur: "tamam" });
    } catch {
      bildirim.goster(t("hata.diger"), 4000, { tur: "hata" });
    }
  }
  /** One line that tells what the message is · Mesajın ne olduğunu söyleyen tek satır */
  const ozet = (o: ZamanOgesi) => o.metin || o.medya?.dosyaAdi || t("menu.mesaj");

  async function panoya(metin: string) {
    // navigator.clipboard can be missing/blocked in a webview: say so instead of failing silently. · navigator.clipboard webview'da olmayabilir/engellenebilir: sessizce başarısız olmak yerine söyle.
    try {
      await panoyaYaz(metin);
      bildirim.goster(t("bildirim.kopyalandi"), 4000, { tur: "tamam" });
    } catch {
      bildirim.goster(t("bildirim.kopyalanamadi"), 4000, { tur: "hata" });
    }
  }

  function eylemleriKur(oge: ZamanOgesi, konum: DOMRect | null = null): MenuEylemi[] {
    const liste: MenuEylemi[] = [];
    const gercek = gercekOlay(oge);
    const okuyanListe = okuyanlarIcin(oge);
    // `once`: three at most stand in the menu, the rest wait behind "Daha fazla". My own message is rather edited than forwarded.
    // `once`: menüde en çok üçü durur, gerisi "Daha fazla"nın ardında bekler. Kendi mesajım iletilmekten çok düzenlenir.
    const duzenlenir = oge.duzenlenebilir && yazilir;
    if (gercek && yazilir) liste.push({ ikon: "yanitla", etiket: t("menu.yanitla"), once: true, calistir: () => yazma.yanitla(oge) });
    if (oge.metin) liste.push({ ikon: "kopya", etiket: t("menu.kopyala"), once: true, calistir: () => void panoya(oge.metin!) });
    if (duzenlenir) liste.push({ ikon: "kalem", etiket: t("menu.duzenle"), once: true, calistir: () => yazma.duzenleBaslat(oge) });
    if (gercek && iletilebilir(oge)) liste.push({ ikon: "ilet", etiket: t("menu.ilet"), once: !duzenlenir, calistir: () => (iletHedef = oge) });
    if (gercek && zaman.sabitleyebilir) liste.push({ ikon: "sabitle", etiket: oge.sabit ? t("menu.sabitiKaldir") : t("menu.sabitle"), calistir: () => void mesajiSabitle(oge, !oge.sabit) });
    const adres = /https?:\/\/[^\s<>"]+/.exec(oge.metin ?? "")?.[0];
    if (adres) liste.push({ ikon: "atac", etiket: t("menu.adresKopyala"), calistir: () => void panoya(adres) });
    if (oge.medya && !oge.medya.ilerleme) liste.push({ ikon: "asagi", etiket: t("menu.kaydet"), once: !oge.metin, calistir: () => void medyayiKaydet(oge) });
    if (okuyanListe.length > 0) liste.push({ ikon: "tikCift", etiket: t("menu.gorenler", { n: okuyanListe.length }), calistir: () => (okuyanHedef = { oge, capa: konum }) });
    if (oge.olayId) liste.push({ ikon: "bilgi", etiket: t("mesajBilgi.menu"), calistir: () => (bilgiHedef = { oge, capa: konum }) });
    if (gercek) liste.push({ ikon: "dosya", etiket: t("menu.mesajBaglantisi"), calistir: () => void panoya(`https://matrix.to/#/${encodeURIComponent(odaId)}/${encodeURIComponent(oge.olayId!)}`) });
    if (oge.kendi && oge.durum === "hata") liste.push({ ikon: "yenile", etiket: t("eylem.yenidenDene"), once: true, calistir: () => void yenidenDene(oge.id) });
    if (oge.kendi && !oge.olayId && oge.durum !== "gonderildi") liste.push({ ikon: "cop", etiket: oge.durum === "hata" ? t("menu.sil") : t("gonderilemedi.iptal"), tehlike: true, once: true, calistir: () => void vazgec(oge) });
    if (gercek && !oge.kendi) liste.push({ ikon: "bayrak", etiket: t("sikayet.menu"), calistir: () => (sikayetHedef = { oge, capa: konum }) });
    if (oge.silinebilir) liste.push({ ikon: "cop", etiket: t("menu.sil"), tehlike: true, calistir: () => (silHedef = oge) });
    return liste;
  }
  const menuEylemleri = $derived(menu ? eylemleriKur(menu.oge, new DOMRect(menu.x, menu.y, 0, 0)) : []);
  const menuTepkiler = $derived(new Set(menu?.oge.tepkiler.filter((r) => r.benim).map((r) => r.anahtar) ?? []));
  const hizliTepkiTepkiler = $derived(new Set(hizliTepki?.oge.tepkiler.filter((r) => r.benim).map((r) => r.anahtar) ?? []));
  const seciliOge = $derived(klavye.seciliId ? zaman.ogeler.find((o) => o.olayId === klavye.seciliId) ?? null : null);

  function menuAc(x: number, y: number, oge: ZamanOgesi) {
    if (eylemleriKur(oge).length === 0 && !gercekOlay(oge)) return;
    menu = { x, y, oge };
  }

  /** Event id currently in view (selected row, else newest when at bottom, else centred visible row) for Ctrl+O. */
  /** Ctrl+O için şu an bakılan olay kimliği (seçili satır, yoksa en alttayken en yeni, yoksa ortadaki görünür satır). */
  function mevcutKonum(): string | null {
    if (klavye.seciliId) return klavye.seciliId;
    const kutu = untrack(() => cizelge.kutu);
    if (!kutu) return null;
    const satirlar = [...kutu.querySelectorAll<HTMLElement>(".satir[data-olay-id]")];
    if (satirlar.length === 0) return null;
    if (untrack(() => cizelge.altta)) return satirlar.at(-1)?.dataset.olayId ?? null;
    const kr = kutu.getBoundingClientRect();
    const orta = (kr.top + untrack(() => cizelge.tepe) + kr.bottom - untrack(() => cizelge.alt)) / 2;
    let enYakin: HTMLElement | null = null;
    let enAz = Infinity;
    for (const s of satirlar) {
      const r = s.getBoundingClientRect();
      const d = Math.abs((r.top + r.bottom) / 2 - orta);
      if (d < enAz) {
        enAz = d;
        enYakin = s;
      }
    }
    return enYakin?.dataset.olayId ?? null;
  }

  // Keyboard shortcuts act on the open room through this. · Klavye kısayolları açık odada bununla iş görür.
  $effect(() => {
    const k: OdaKlavye = {
      odaId: buOda,
      kutu: () => cizelge.kutu,
      seciliOge: () => seciliOge,
      konum: mevcutKonum,
      enYeniId: () => {
        for (let i = zaman.ogeler.length - 1; i >= 0; i--) {
          if (gercekMi(zaman.ogeler[i]) && zaman.ogeler[i].olayId) return zaman.ogeler[i].olayId;
        }
        return null;
      },
      olayIdleri: () => zaman.ogeler.flatMap((o) => (o.tur === "oda_olayi" ? [] : (o.olayId ?? []))),
      ilkYeniId: () => zaman.ogeler.find((o) => o.id === cizelge.yeniKilit)?.olayId ?? null,
      aramaAcik: () => aramaAcik,
      sabitleyebilir: () => zaman.sabitleyebilir,
      ara: (metin?: string, vim = false) => {
        aramaVim = vim;
        if (metin !== undefined) aramaSorgu = metin;
        if (aramaAcik) {
          if (metin === undefined) aramaApi?.odakla();
          else document.querySelector<HTMLInputElement>('.oda .cubuk input[type="search"]')?.blur();
        } else {
          aramaAcik = true;
        }
      },
      aramaKapat: () => {
        if (aramaApi) aramaApi.kapat();
        else aramaAcik = false;
      },
      aramaAdim: (yon) => aramaApi?.adim(yon) ?? null,
      enAlta: cizelge.asagiIn,
      olayaAtla: (olayId) => void mesajaGit(buOda, olayId, false),
      menu: (o, x, y) => menuAc(x, y, o),
      menuVar: (o) => gercekOlay(o) || eylemleriKur(o).length > 0,
      yanitla: (o) => {
        if (gercekOlay(o) && yazilir) yazma.yanitla(o);
      },
      duzenle: (o) => {
        if (o.duzenlenebilir && yazilir) yazma.duzenleBaslat(o);
      },
      sil: (o) => {
        if (o.silinebilir) silHedef = o;
      },
      tepki: (o, x, y) => {
        if (gercekOlay(o)) hizliTepki = { x, y, oge: o };
      },
      kopyala: (o) => {
        if (o.metin) void panoya(o.metin);
      },
      sabitle: (o) => {
        if (gercekOlay(o) && zaman.sabitleyebilir) void mesajiSabitle(o, !o.sabit);
      },
      ilet: (o) => {
        if (gercekOlay(o) && iletilebilir(o)) iletHedef = o;
      },
      profil: (o) => {
        if (o.gonderen) kullaniciKartiAc(o.gonderen, buOda, o.gonderenAd, o.gonderenAvatarMxc);
      },
    };
    klavye.oda = k;
    return () => {
      if (klavye.oda === k) klavye.oda = null;
    };
  });

  // Mirror in-room search state to the mode indicator and sync message selection while browsing matches in Normal mode.
  // Oda içi arama durumunu kip göstergesine yansıt ve Normal kipte eşleşmeleri gezerken mesaj seçimini eşle.
  $effect(() => {
    klavye.aramaAcik = aramaAcik;
    klavye.aramaSira = aramaAcik ? aramaDurum.sira : 0;
    klavye.aramaToplam = aramaAcik ? aramaDurum.toplam : 0;
    if (aramaAcik && aramaSorgu.trim()) klavye.sonArama.set(buOda, aramaSorgu.trim());
    if (aramaAcik && aktifOlay && !klavye.odakAramada) klavye.seciliId = aktifOlay;
    return () => {
      if (klavye.oda?.odaId === buOda) {
        klavye.aramaAcik = false;
        klavye.aramaSira = 0;
        klavye.aramaToplam = 0;
      }
    };
  });

  function tepkiKimleri(oge: ZamanOgesi, r: Tepki) {
    tepkiKimlerHedef = { oge, anahtar: r.anahtar };
  }

  // ---- 1:1 chats: double tick on my messages up to the one the other person has read (or replied after) ----
  // ---- 1:1 sohbetler: karşı kişinin okuduğu (veya ardından yanıt yazdığı) mesaja kadar benim mesajlarımda çift tik ----
  /** When the other person last showed up in the newest messages: everything in an old place is older · Karşı kişinin en yeni mesajlarda en son göründüğü an: eski bir yerdeki her şey daha eskidir */
  let sonIz = 0;
  const okunanlar = $derived.by(() => {
    const k = new Set<string>();
    if (!aranabilir) return k;
    if (zaman.odak !== null) {
      for (const o of zaman.ogeler) if (o.kendi && o.zaman < sonIz) k.add(o.id);
      return k;
    }
    let son = -1;
    for (let i = zaman.ogeler.length - 1; i >= 0; i--) {
      const o = zaman.ogeler[i];
      if ((gercekMi(o) && !o.kendi) || okuyanlarIcin(o).length > 0) {
        son = i;
        break;
      }
    }
    sonIz = son < 0 ? 0 : zaman.ogeler[son].zaman;
    for (let i = 0; i <= son; i++) if (zaman.ogeler[i].kendi) k.add(zaman.ogeler[i].id);
    return k;
  });

  // ---- Days and sender groups come ready from the list view (gunler.ts) · Günler ve gönderen grupları liste görünümünden hazır gelir (gunler.ts) ----
  const konumu = (s: { ilk: boolean; son: boolean }): Konum => (s.ilk && s.son ? "tek" : s.ilk ? "ilk" : s.son ? "son" : "orta");

  /** A direct chat. The backend decides: a group that has only two people so far is a group. · İkili sohbet. Kararı arka uç verir: şimdilik iki kişisi olan grup, gruptur. */
  const dmMi = $derived(bilgi ? bilgi.dm : !!odalar.liste.find((o) => o.id === buOda)?.dm);
  // In a chat of two everybody knows who wrote; a group names its senders, also while it is small. · İki kişilik sohbette kimin yazdığı bellidir; grup küçükken de gönderenin adını yazar.
  const grupOdasi = $derived(!!bilgi && !bilgi.dm);
  const aranabilir = $derived(!!bilgi && bilgi.dm && !!bilgi.karsiKullanici);

  // Face stack for the header People button: DM = other person; group = last 3 speakers (enriched/topped up from cached member list when loaded).
  // Başlıktaki Kişiler düğmesi yüz yığını: DM = karşıdaki; grup = son 3 konuşan (üye listesi yüklüyse ondan zenginleştirilir / tamamlanır).
  interface Yuz {
    id: string;
    harf: string;
    mxc: string | null;
  }
  const katilmisUyeler = $derived(uyeler.al(buOda).liste.filter((u) => u.uyelik === "join"));
  /** The faces stay as they were while an old place is shown · Eski bir yer gösterilirken yüzler olduğu gibi kalır */
  let sonYuzler: Yuz[] = [];
  const yuzYigini = $derived.by((): Yuz[] => {
    if (!bilgi) return [];
    if (zaman.odak !== null && sonYuzler.length > 0) return sonYuzler;
    if (aranabilir && bilgi.karsiKullanici) {
      return [{ id: bilgi.karsiKullanici, harf: bilgi.avatarHarf, mxc: bilgi.avatarMxc }];
    }
    const uyeHarita = new Map(katilmisUyeler.map((u) => [u.kullaniciId, u]));
    const sonuc: Yuz[] = [];
    const goruldu = new Set<string>();
    for (let i = zaman.ogeler.length - 1; i >= 0 && sonuc.length < 3; i--) {
      const o = zaman.ogeler[i];
      if (!o.gonderen || goruldu.has(o.gonderen)) continue;
      if (!gercekMi(o) && o.tur !== "arama") continue;
      goruldu.add(o.gonderen);
      const u = uyeHarita.get(o.gonderen);
      const ad = u?.ad ?? o.gonderenAd;
      sonuc.push({
        id: o.gonderen,
        harf: ad.charAt(0).toUpperCase() || "#",
        mxc: u?.avatarMxc ?? o.gonderenAvatarMxc,
      });
    }
    if (sonuc.length < 3 && katilmisUyeler.length > 0) {
      for (const u of katilmisUyeler) {
        if (sonuc.length >= 3) break;
        if (goruldu.has(u.kullaniciId)) continue;
        goruldu.add(u.kullaniciId);
        sonuc.push({ id: u.kullaniciId, harf: u.ad.charAt(0).toUpperCase() || "#", mxc: u.avatarMxc });
      }
    }
    sonYuzler = sonuc;
    return sonuc;
  });

  /** Known online member count for group rooms (0 when presence is off or not yet loaded). · Grup odalarında bilinen çevrimiçi üye sayısı (varlık kapalı ya da yüklenmediyse 0). */
  const cevrimiciSayi = $derived.by(() => {
    if (!bilgi || aranabilir) return 0;
    const idler = katilmisUyeler.length > 0 ? katilmisUyeler.map((u) => u.kullaniciId) : yuzYigini.map((y) => y.id);
    return varlik.cevrimiciSayisi(idler);
  });

  // In a direct chat the name stands right above, so the line says only "typing…". · Özel sohbette ad hemen üstte durur; satır yalnızca "yazıyor…" der.
  const yazanMetni = $derived(yazanMetniKur(zaman.yazanlar, dmMi));

  /** Call this room: a DM rings the other person, a group starts (or joins) a group call. · Bu odayı ara: DM karşı tarafı çaldırır, grup bir grup araması başlatır (ya da katılır). */
  function odayiAra() {
    if (bilgi) void arama.ara({ id: bilgi.id, ad: bilgi.ad, avatarHarf: bilgi.avatarHarf, avatarMxc: bilgi.avatarMxc });
  }

  /** Unread total across all other chats (excluding this open room), shown on the phone back button. · Açık oda dışındaki diğer sohbetlerdeki okunmamış toplamı (telefonda geri düğmesinde). */
  const digerOkunmamis = $derived(
    odalar.liste.reduce((n, o) => (o.id === buOda || o.davet || o.alan ? n : n + dikkatSayisi(o)), 0),
  );

  /** Pulses the badge (or icon) once when a flying top banner lands on this button. · Uçan üst şerit bu düğmeye inince rozeti (ya da simgeyi) bir kez nabızlandırır. */
  function zilNabiz(node: HTMLElement) {
    const inis = () => {
      if (!hareketVar()) return;
      const hedef = node.querySelector<HTMLElement>(".geri-nokta") ?? node.querySelector<HTMLElement>("svg") ?? node;
      const sure = sureMs("--sure-orta") || 200;
      hedef.style.willChange = "transform";
      const temizle = () => {
        if (hedef.style.willChange === "transform") hedef.style.removeProperty("will-change");
      };
      const a = hedef.animate(
        [
          { transform: "scale(1)" },
          { transform: "scale(1.25)", offset: 0.45 },
          { transform: "scale(1)" },
        ],
        { duration: sure, easing: egri("--egri-cikis") },
      );
      a.onfinish = temizle;
      a.oncancel = temizle;
    };
    node.addEventListener("zil-inis", inis);
    return {
      destroy() {
        node.removeEventListener("zil-inis", inis);
      },
    };
  }

  // Opened soon after the last chat: the person is flicking through, so no entrance plays · Önceki sohbetin hemen ardından açıldı: kişi hızla geziyor, giriş oynamaz
  const simdi = performance.now();
  const hizliGecildi = simdi - sonAcilis < 900;
  /** No chat stood here before: the bars come in from their edges instead of popping up · Öncesinde burada sohbet yoktu: çubuklar birden belirmez, kenarlarından gelir */
  const ilkSohbet = !document.querySelector(".kabuk .oda");
  sonAcilis = simdi;

  /** On a phone the page starts to slide with its header alone; the messages and the write box are built right after that first picture, while the slide
   *  goes on by itself. All at once, the finger waited for the whole of it (user, 2026-12-31).
   *  Telefonda sayfa yalnızca başlığıyla kaymaya başlar; mesajlarla yazma kutusu o ilk görüntünün hemen ardından, kayma kendi kendine sürerken kurulur.
   *  Hepsi birdenken parmak tamamını bekliyordu (kullanıcı, 2026-12-31). */
  let govdeKurulur = $state(gezinme.genis || !hareketVar());
  onMount(() => {
    if (govdeKurulur) return;
    const kur = () => (govdeKurulur = true);
    const k = requestAnimationFrame(() => setTimeout(kur));
    const z = setTimeout(kur, 200);
    return () => {
      cancelAnimationFrame(k);
      clearTimeout(z);
    };
  });
</script>

<div class="oda" data-hizli={hizliGecildi ? "" : undefined} data-ilk={ilkSohbet ? "" : undefined} data-oda-zemin={gorunum.zemin} class:fotolu class:hapli={fotolu || gorunum.zemin === "amoled"} class:itildi={bilgiAcik || uyelerAcik} style="{gorunumStili(gorunum)}--tepe-yer:{cizelge.tepe}px;--yazma-yer:{cizelge.alt}px">
<svelte:boundary onerror={(e) => console.error("oda çizimi başarısız", e)}>
  <div class="oda-govde">
  {#snippet panelDugmesi(sag: boolean, acik: boolean, ad: string, tus: string, degis: () => void)}
    <button class="simge-dugme" aria-label={ad} aria-pressed={acik} title="{ad} ({tus})" onclick={degis}>
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><g transform={sag ? "matrix(-1 0 0 1 24 0)" : undefined}><rect class="taraf" x="4" y="5" width="6" height="14" rx="1.500" /><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M10 4v16" /></g></svg>
    </button>
  {/snippet}
  <!-- Floating header: wide screens = single two-storey polished card (C); phone = three separated capsules over messages (B). -->
  {#snippet katilDugmesi(n: number, boyut: number, sayi = true)}
    <!-- 44px tap area, 36px green pill inside. · 44px dokunma alanı, içinde 36px yeşil hap. -->
    <button class="katil-dugme" aria-label={t("arama.ec.suruyor", { n })} title={t("arama.ec.suruyor", { n })} onclick={aramayaKatil}>
      <span class="katil-hap"><Ikon ad="telefon" {boyut} /><span class="katil-metin">{t("arama.ec.katil")}</span>{#if sayi}<span class="katil-sayi">{n}</span>{/if}</span>
    </button>
  {/snippet}
  <!-- Yüzen başlık: geniş ekran = tek iki katlı cilalı kart (C); telefon = mesajların üstünde üç ayrık kapsül (B). -->
  <div class="tepe" class:telefon={!gezinme.genis} data-oda-tepe bind:clientHeight={cizelge.tepe}>
    {#if gezinme.genis}
      <div class="kart">
        <header class="ust">
          <button class="simge-dugme geri kapa" aria-label={t("basla.don")} title={t("basla.don")} onclick={() => gezinme.odaKapat()}><Ikon ad="geri" boyut={20} /></button>
          <!-- Tap = room info, long press = customize sheet (both tactile) · Dokun = oda bilgisi, uzun bas = özelleştir sayfası (ikisi de dokunsal) -->
          {#if bilgi}
            <button class="kimlik" aria-label={t("oda.bilgiAc")} onclick={() => (bilgiAcik = true)} use:uzunBasma={{ ac: () => (ozellestirAcik = true) }}>
              {#if odaRenkleri}<OdaRengi renkler={odaRenkleri} />{/if}
              <Avatar harf={bilgi.avatarHarf} mxc={bilgi.avatarMxc} boyut={40} anahtar={bilgi.karsiKullanici ?? bilgi.id} />
              <span class="adlar">
                <span class="ad-satir"><span class="ad">{bilgi.ad}</span>{#if bilgi.sifreli}<span class="kilit" role="img" aria-label={t("oda.sifreli")}><Ikon ad="kilit" boyut={14} /></span>{/if}</span>
                {@render altSatir()}
              </span>
            </button>
          {:else}
            <!-- The header keeps its shape while the room opens. · Oda açılırken başlık biçimini korur. -->
            <div class="kimlik bekle" aria-hidden="true"><span class="b-yuz parilti"></span><span class="b-ad parilti"></span></div>
          {/if}
          <OdaAramasi {odaId} />
          <button class="simge-dugme" class:tonlu={aramaAcik} aria-label={t("mesajAra.odadaAra")} aria-pressed={aramaAcik} use:hizliGecis onclick={() => (aramaAcik = true)}><Ikon ad="ara" /></button>
          {#if katilinabilir && surenArama}
            {@render katilDugmesi(surenArama.katilimcilar.length, 18)}
          {:else if bilgi}
            <button class="simge-dugme" aria-label={t("oda.sesliAra")} onclick={odayiAra}><Ikon ad="telefon" /></button>
          {/if}
          <!-- What stands beside the chat, shown and hidden with one press each, as in an editor: the filled side is the one that is open (user, 2026-12-31).
               Sohbetin yanında duranlar, düzenleyicilerdeki gibi tek basışla gösterilir, gizlenir: dolu taraf açık olandır (kullanıcı, 2026-12-31). -->
          <span class="paneller">
            {@render panelDugmesi(false, duzen.listeAcik, t(duzen.listeAcik ? "paneller.listeGizle" : "paneller.listeGoster"), kisayollar.yazi("liste", "Ctrl+B"), () => duzen.degistir())}
            {#if bilgi}{@render panelDugmesi(true, duzen.kisilerAcik, t(duzen.kisilerAcik ? "baslik.kisilerKapat" : "baslik.kisilerAc"), kisayollar.yazi("kisilerPaneli", "Ctrl+Shift+L"), () => duzen.kisilerDegistir())}{/if}
          </span>
        </header>
        <KapiCubugu {odaId} />
        <SabitCubugu {odaId} idler={zaman.sabitler} />
      </div>
    {:else}
      <header class="kapsuller">
        <button
          class="simge-dugme geri kapsul"
          data-zil-hedef="geri"
          use:zilNabiz
          aria-label={digerOkunmamis > 0 ? t("oda.digerOkunmamis", { n: digerOkunmamis }) : t("oda.geri")}
          onclick={() => gezinme.odaKapat()}
        >
          <Ikon ad="geri" />
          <!-- A dot, not a number: a count beside "back" read as this room's own unread (design 10). The label still says how many.
               Sayı değil nokta: "geri"nin yanındaki sayı bu odanın okunmamışı gibi okunuyordu (tasarım 10). Etiket kaç tane olduğunu yine söyler. -->
          {#if digerOkunmamis > 0}<span class="geri-nokta" aria-hidden="true"></span>{/if}
        </button>

        {#if bilgi}
          {#if dmMi}
            <button class="kapsul kapsul-kimlik" aria-label={t("oda.bilgiAc")} onclick={() => (bilgiAcik = true)} use:uzunBasma={{ ac: () => (ozellestirAcik = true) }}>
              {#if odaRenkleri}<OdaRengi renkler={odaRenkleri} />{/if}
              <Avatar harf={bilgi.avatarHarf} mxc={bilgi.avatarMxc} boyut={32} anahtar={bilgi.karsiKullanici ?? bilgi.id} />
              <span class="adlar">
                <span class="ad-satir"><span class="ad">{bilgi.ad}</span>{#if bilgi.sifreli}<span class="kilit" role="img" aria-label={t("oda.sifreli")}><Ikon ad="kilit" boyut={13} /></span>{/if}</span>
                {@render altSatir()}
              </span>
            </button>
          {:else}
            <!-- Group room capsule: room identity on the left, compact stacked members trigger (up to 3 + count) on the right.
                 Grup oda kapsülü: solda oda kimliği, sağda en çok 3 küçük avatar + sayı gösteren üyeler düğmesi. -->
            <div class="kapsul kapsul-oda">
              <button type="button" class="kapsul-kimlik-ic" aria-label={t("oda.bilgiAc")} onclick={() => (bilgiAcik = true)} use:uzunBasma={{ ac: () => (ozellestirAcik = true) }}>
                {#if odaRenkleri}<OdaRengi renkler={odaRenkleri} />{/if}
                <Avatar harf={bilgi.avatarHarf} mxc={bilgi.avatarMxc} boyut={32} anahtar={bilgi.karsiKullanici ?? bilgi.id} />
                <span class="adlar">
                  <span class="ad-satir"><span class="ad">{bilgi.ad}</span>{#if bilgi.sifreli}<span class="kilit" role="img" aria-label={t("oda.sifreli")}><Ikon ad="kilit" boyut={13} /></span>{/if}</span>
                  {#if zaman.yazanlar.length > 0}
                    <span class="alt"><span class="alt-yaziyor" role="status">{yazanMetni}</span></span>
                  {:else}
                    {@render altSatir()}
                  {/if}
                </span>
              </button>
              <!-- Alone in the room a lone figure with "1" said nothing; inviting is what is left to do. · Odada tek başınayken "1" yazan tek figür bir şey söylemiyordu; yapılacak iş davettir. -->
              {#if bilgi.uyeSayisi > 1}
                <button type="button" class="kapsul-uyeler" aria-label={t("oda.uyelerAc", { n: bilgi.uyeSayisi })} onclick={() => (uyelerAcik = true)}>{@render yuzler(24)}</button>
              {:else if zaman.davetEdebilir}
                <button type="button" class="kapsul-uyeler" aria-label={t("uyeler.davetEt")} onclick={() => (davetAcik = true)}><Ikon ad="kisiEkle" boyut={20} /></button>
              {/if}
            </div>
          {/if}
        {:else}
          <div class="kapsul kapsul-kimlik bekle" aria-hidden="true"><span class="b-yuz kucuk parilti"></span><span class="b-ad parilti"></span></div>
        {/if}

        <!-- Design 10 (thumb layout): the top bar holds identity and the call only. Search in chat and room settings live in "+"
             (under the thumb), people in the room capsule; the call stays up here (used rarely, a stretch is fine) and turns into
             "Katıl" while one is running.
             Tasarım 10 (başparmak düzeni): üst çubukta yalnızca kimlik ve arama. Sohbette ara ve oda ayarları "+"da (başparmağın altında),
             kişiler oda kapsülünde; arama burada kalır (seyrek kullanılır, uzanmak sorun değil) ve sürerken "Katıl"a döner. -->
        {#if bilgi}
          <div class="kapsul kapsul-eylem">
            {#if katilinabilir && surenArama}
              {@render katilDugmesi(surenArama.katilimcilar.length, 18, false)}
            {:else}
              <button class="simge-dugme" aria-label={t("oda.sesliAra")} onclick={odayiAra}><Ikon ad="telefon" boyut={20} /></button>
            {/if}
          </div>
        {/if}
        <OdaAramasi {odaId} />
      </header>
      {#if zaman.sabitler.length > 0 || istekler.kapidakiler(odaId).length > 0}
        <div class="telefon-sabit"><KapiCubugu {odaId} /><SabitCubugu {odaId} idler={zaman.sabitler} /></div>
      {/if}
      <div class="telefon-esitle"><EsitlemeSeridi /></div>
    {/if}
  </div>

  <SohbetZemini g={gorunum} resimAnahtari={odaId} bind:fotolu />
  <!-- Like the pattern, only on the theme's own ground · Desen gibi, yalnızca temanın kendi zemininde -->
  {#if govdeKurulur && gorunum.zemin === "varsayilan" && !gorunum.resim}
    <Parcaciklar p={ayarDosyasi.tema?.parcacik} oran={gezinme.genis ? 1 : 0.6} soluk={ayarlar.mesajBicimi === "duz"} />
  {/if}
  <div class="zaman-sarmal">
    {#if govdeKurulur}<div class="zaman" class:tarihli={cizelge.tarihGorunur} bind:this={cizelge.kutu} onscroll={cizelge.kaydirildi}>
      <div class="sutun">
        {#if zaman.hata}
          <!-- A room that cannot be opened as a chat (a space) says so; everything else is a normal load error. · Sohbet olarak açılamayan oda (alan) bunu söyler; gerisi normal yükleme hatası. -->
          <BosDurum maskot="hata" baslik={t("oda.acilamadi")} metin={zaman.hata.tur === "oda_turu" ? t("hata.oda_turu") : t("oda.acilamadiAlt")} eylem={zaman.hata.tur === "oda_turu" ? undefined : t("oda.yeniden")} onEylem={yenidenAc} />
        {:else if zamanAsimi}
          <BosDurum maskot="hata" baslik={t("oda.acilamadi")} metin={t("oda.zamanAsimi")} eylem={t("oda.yeniden")} onEylem={yenidenAc} />
        {:else}
          {#if cizelge.gunler.length === 0 && !ilkSayfaYolda && !zaman.eskiHata}
            <p class="orta">{t("oda.bos")}</p>
            {@render davetDugmesi()}
          {:else if cizelge.gunler.length > 0 && cizelge.ustte && zaman.basaUlasildi && bilgi}
            <!-- Start of the conversation (design section 13) · Konuşmanın başı (tasarım bölüm 13) -->
            <div class="basi">
              <span class="basi-kutu"><Ikon ad="kilit" boyut={24} /></span>
              <strong>{t("oda.basinaGeldin")}</strong>
              {#if bilgi.sifreli}<span>{bilgi.dm ? t("oda.basiSifreliDm", { ad: bilgi.ad }) : t("oda.basiSifreliGrup")}</span>{/if}
              {@render davetDugmesi()}
            </div>
          {:else if cizelge.ustte && zaman.eskiHata && !boslukVar}
            {@render gelmedi("oda.eskiGelmedi")}
          {:else if cizelge.gunler.length > 0 || iskeletZamani}
            <!-- Message-shaped placeholders above the oldest drawn message, until the start of the room: real rows take their place and the view stays
                 still. They also stand in for a room whose first page is on its way.
                 Odanın başına dek, çizili en eski mesajın üstünde mesaj biçimli yer tutucular: gerçek satırlar yerlerini alır, görünüm kıpırdamaz.
                 İlk sayfası yolda olan odanın da yerini tutarlar. -->
            {@render yerTutucular(cizelge.iskeletSayisi)}
          {/if}

          {#each cizelge.gunler as gun (gun.id)}
            <section class="gun" class:asili={cizelge.asiliGun === gun.id} data-gun={gun.id}>
              {#if gun.zaman !== null}<div class="tarih"><span>{gunEtiketi(gun.zaman)}</span></div>{/if}
              {#each gun.satirlar as s (s.id)}
                {#if s.tur === "yeni"}
                  <div class="yeni" data-yeni><span>{t("oda.yeniMesajlar")}</span></div>
                {:else if s.tur === "bosluk"}
                  {#if zaman.eskiHata}{@render gelmedi("oda.aradakiGelmedi")}{:else}<div class="arada" role="status"><span>{t("oda.aradaki")}</span></div>{/if}
                {:else if s.oge.tur === "oda_olayi"}
                  <OdaOlaySatiri oge={s.oge} {odaId} />
                {:else}
                  <MesajBalonu oge={s.oge} konum={konumu(s)} gonderenGoster={grupOdasi} yeni={!!cizelge.yeniGelenler[s.oge.id]} vurgulu={menu?.oge.id === s.oge.id || hizliTepki?.oge.id === s.oge.id} secili={!!s.oge.olayId && klavye.seciliId === s.oge.olayId} eslesme={aramaAcik && !!aktifOlay && s.oge.olayId === aktifOlay} vurguSorgu={aramaAcik && s.oge.olayId && aramaVurgu.idler.has(s.oge.olayId) ? aramaVurgu.sorgu : ""} dm={aranabilir} okundu={okunanlar.has(s.oge.id)} yanitla={yazilir ? (o) => yazma.yanitla(o) : undefined} {tepkiKimleri} okuyanlarAc={(o, c) => (okuyanHedef = { oge: o, capa: c ?? null })} {yenidenDene} vazgec={(o) => void vazgec(o)} {menuAc} />
                {/if}
              {/each}
            </section>
          {/each}
          {#if !cizelge.sonda && cizelge.gunler.length > 0}{@render yerTutucular(10)}{/if}
          <!-- Media still being compressed (before the SDK's local echo takes over) · Hâlâ sıkıştırılan medya (SDK'nın yerel yankısı devralmadan önce) -->
          {#if cizelge.sonda}<MedyaBekleyenler {odaId} />{/if}
        {/if}
      </div>
    </div>{/if}
  </div>

  {#if !govdeKurulur}
    <!-- comes with the messages · mesajlarla birlikte gelir -->
  {:else if aramaAcik}
    <OdaIciArama
      {odaId}
      onkapat={() => { aramaAcik = false; aramaVim = false; }}
      bind:aktifOlay
      bind:sorgu={aramaSorgu}
      vimKipi={aramaVim}
      adimBagla={(a) => (aramaApi = a)}
      durumDegis={(d) => (aramaDurum = d)}
      vurguDegis={(v) => (aramaVurgu = v)}
      bind:yukseklik={cizelge.alt}
    />
  {:else if !yazilir}
    <YazmaKapali {odaId} tasindi={!!zaman.yeniOda} altta={cizelge.altta} yeniSayi={cizelge.yeniSayi} enAlta={cizelge.asagiIn} bind:yukseklik={cizelge.alt} />
  {:else}
    <YazmaAlani
      {odaId}
      sifreli={bilgi?.sifreli ?? false}
      sohbetteAra={() => (aramaAcik = true)}
      odaAyarlari={dmMi ? undefined : () => gezinme.odaAyarAc({ odaId })}
      kisiBilgisi={dmMi && bilgi?.karsiKullanici ? () => kullaniciKartiAc(bilgi.karsiKullanici!, buOda, bilgi.ad, bilgi.avatarMxc) : undefined}
      {gonder}
      altta={cizelge.altta}
      yeniSayi={cizelge.yeniSayi}
      enAlta={cizelge.asagiIn}
      {seciliOge}
      bind:yukseklik={cizelge.alt}
    />
  {/if}
  </div>

  {#if gezinme.genis && duzen.kisilerAcik}
    <KisilerPaneli {odaId} {bilgi} dm={aranabilir} kaplama={duzen.kisilerKaplama} onkapat={() => duzen.kisilerKapat()} />
  {/if}

  {#if bilgiAcik}
    <TembelKatman ad="odaBilgisi" {odaId} onkapat={() => (bilgiAcik = false)} uyelerAc={() => (uyelerAcik = true)} gorunumAc={() => (ozellestirAcik = true)} ara={() => { bilgiAcik = false; aramaAcik = true; }} />
  {/if}
  {#if uyelerAcik}<TembelKatman ad="uyeler" {odaId} onkapat={() => (uyelerAcik = false)} />{/if}
  {#if davetAcik}<TembelKatman ad="davetEt" {odaId} onkapat={() => (davetAcik = false)} />{/if}

  {#snippet failed(_hata, sifirla)}
    <!-- Last line of defence: a render error ends here, with a way back, instead of a black screen. · Son savunma hattı: çizim hatası siyah ekran yerine burada, geri dönüş yoluyla biter. -->
    <div class="oda-govde">
      <div class="tepe"><header class="ust">
        {#if !gezinme.genis}<button class="simge-dugme geri" aria-label={t("oda.geri")} onclick={() => gezinme.odaKapat()}><Ikon ad="geri" /></button>{/if}
      </header></div>
      <BosDurum maskot="hata" baslik={t("oda.acilamadi")} metin={t("oda.cizimHatasi")} eylem={t("oda.yeniden")} onEylem={sifirla} />
    </div>
  {/snippet}
</svelte:boundary>
</div>

<!-- Rows shaped like messages, always the same ones (nothing flickers) · Mesaj biçimli satırlar, hep aynıları (titreme olmaz) -->
{#snippet yerTutucular(adet: number)}
  <div class="gecmis-iskelet" role="status" aria-label={t("oda.eskiYukleniyor")}>
    {#each { length: adet } as _, i (i)}
      {@const r = iskeletSatiri(i)}
      <div class="iskelet" class:sag={r.sag} class:grup={r.grup}>
        {#if !r.sag}<span class="iskelet-av parilti" class:gizli={!r.avatar}></span>{/if}
        <span class="iskelet-balon parilti" style:width="{r.g}%" style:height="{r.y}em"></span>
      </div>
    {/each}
  </div>
{/snippet}

<!-- A page did not come · Bir sayfa gelmedi -->
{#snippet davetDugmesi()}
  <!-- A new room is empty because nobody is in it yet: that is the next thing to do. · Yeni oda, içinde henüz kimse olmadığı için boştur: sıradaki iş budur. -->
  {#if bilgi && !bilgi.dm && zaman.davetEdebilir}
    <button type="button" class="buton tonlu kucuk davet-dugme" onclick={() => (davetAcik = true)}><Ikon ad="kisiEkle" boyut={18} />{t("uyeler.davetEt")}</button>
  {/if}
{/snippet}

{#snippet gelmedi(metin: Anahtar)}
  <div class="arada" role="status"><span>{t(metin)}</span><button onclick={cizelge.eskiYeniden}>{t("eylem.yenidenDene")}</button></div>
{/snippet}

{#snippet altSatir()}
  {#if zaman.yazanlar.length > 0}
    <span class="alt"><span class="alt-yaziyor" role="status">{yazanMetni}</span></span>
  {:else if bilgi && aranabilir && bilgi.karsiKullanici}
    <span class="alt"><VarlikRozeti kullaniciId={bilgi.karsiKullanici} /></span>
  {:else if bilgi}
    <span class="alt">
      <span class="uye">{t("oda.uyeler", { n: bilgi.uyeSayisi })}</span>
      {#if cevrimiciSayi > 0}
        <span class="alt-ayrac" aria-hidden="true">·</span>
        <span class="cevrimici"><i class="cevrimici-nokta" aria-hidden="true"></i>{t("baslik.cevrimici", { n: cevrimiciSayi })}</span>
      {/if}
    </span>
  {/if}
{/snippet}

{#snippet yuzler(boyut: number)}
  {#if yuzYigini.length > 0}
    <span class="yuz-yigini" aria-hidden="true">
      {#each yuzYigini as y (y.id)}
        <span class="yuz-oge"><Avatar harf={y.harf} mxc={y.mxc} {boyut} yaricap={Math.round(boyut * 0.28)} anahtar={y.id} /></span>
      {/each}
    </span>
  {:else}
    <Ikon ad="kisi" boyut={18} />
  {/if}
{/snippet}

{#if ozellestirAcik}<TembelKatman ad="ozellestir" {odaId} onkapat={() => (ozellestirAcik = false)} />{/if}

{#snippet tepkiUst(kapat: () => void)}
  {#if menu}
    {@const hedef = menu.oge}
    {@const konum = new DOMRect(menu.x, menu.y, 0, 0)}
    <TepkiCubugu
      benim={menuTepkiler}
      sec={(e) => { void tepkiVer(hedef, e); kapat(); }}
      dahaFazla={() => {
        // Read the {@const} values BEFORE closing: they are lazy and `menu` is null afterwards (this threw, so the picker never opened).
        // {@const} değerlerini kapatmadan ÖNCE oku: tembeldirler ve sonra `menu` null olur (bu hata fırlatıyordu, seçici hiç açılmıyordu).
        const secici = { oge: hedef, capa: konum };
        kapat();
        tepkiSecici = secici;
      }}
    />
  {/if}
{/snippet}
{#if menu && (menuEylemleri.length > 0 || gercekOlay(menu.oge))}
  <BaglamMenusu x={menu.x} y={menu.y} eylemler={menuEylemleri} ust={gercekOlay(menu.oge) ? tepkiUst : undefined} tavan={(cizelge.kutu?.getBoundingClientRect().top ?? 0) + cizelge.tepe + 8} onkapat={() => (menu = null)} />
{/if}
{#if hizliTepki}
  {@const hedef = hizliTepki.oge}
  {@const konum = new DOMRect(hizliTepki.x, hizliTepki.y, 0, 0)}
  <TepkiMenusu
    x={hizliTepki.x}
    y={hizliTepki.y}
    benim={hizliTepkiTepkiler}
    sec={(e) => void tepkiVer(hedef, e)}
    dahaFazla={() => (tepkiSecici = { oge: hedef, capa: konum })}
    onkapat={() => (hizliTepki = null)}
  />
{/if}

{#if tepkiSecici}
  {@const hedef = tepkiSecici.oge}
  {@const benimTepkiler = new Set(hedef.tepkiler.filter((r) => r.benim).map((r) => r.anahtar))}
  <TembelKatman
    ad="emojiSayfasi"
    capa={tepkiSecici.capa}
    benim={benimTepkiler}
    ekle={(e) => { void tepkiVer(hedef, e); tepkiSecici = null; }}
    onkapat={() => (tepkiSecici = null)}
  />
{/if}
{#if tepkiKimlerHedef}
  <TepkiKimler tepkiler={tepkiKimlerHedef.oge.tepkiler} {odaId} baslangic={tepkiKimlerHedef.anahtar} onkapat={() => (tepkiKimlerHedef = null)} />
{/if}
{#if okuyanHedef}
  <OkuyanListesi
    kisiler={okuyanlarIcin(okuyanHedef.oge)}
    {odaId}
    capa={okuyanHedef.capa}
    onkapat={() => (okuyanHedef = null)}
  />
{/if}
{#if bilgiHedef}
  <TembelKatman
    ad="mesajBilgisi"
    oge={bilgiHedef.oge}
    sonrakiOkuyanlar={sonrakiOkuyanlar(bilgiHedef.oge)}
    {odaId}
    odaSifreli={bilgi?.sifreli ?? false}
    capa={bilgiHedef.capa}
    onkapat={() => (bilgiHedef = null)}
  />
{/if}
{#if sikayetHedef}
  <TembelKatman ad="sikayet" {odaId} oge={sikayetHedef.oge} sifreli={bilgi?.sifreli} capa={sikayetHedef.capa} onkapat={() => (sikayetHedef = null)} />
{/if}
{#if silHedef}
  {@const hedef = silHedef}
  <SilOnay baskasininki={!hedef.kendi} onay={() => void mesajiSil(hedef)} onkapat={() => (silHedef = null)} />
{/if}
{#if basarisizHedef}
  {@const b = basarisizHedef}
  <GonderilemediSayfasi oge={b} yeniden={() => void yenidenDene(b.id)} sil={() => void vazgec(b)} onkapat={() => (basarisizHedef = null)} />
{/if}
{#if iletHedef}<TembelKatman ad="ilet" oge={iletHedef} {odaId} onkapat={() => (iletHedef = null)} />{/if}

<style>
  /* The room moves aside under its info page (same parallax as list → room). · Oda, bilgi sayfasının altında kenara çekilir (liste → oda ile aynı paralaks). */
  /* Only the room itself moves (body + people panel). Sheets and dialogs opened from room info are also children of .oda; they are
     position: fixed, and pushing them left the sheet cut off and the scrim half covering the screen.
     Yalnızca odanın kendisi kayar (gövde + kişiler paneli). Oda bilgisinden açılan alt sayfalar ve pencereler de .oda'nın çocuğudur;
     position: fixed'dirler ve onları itmek alt sayfayı kesik, perdeyi ekranın yarısında bırakıyordu. */
  .oda > :global(:is(.oda-govde, [data-kisiler-paneli])) { transition: transform var(--sure-ekran) var(--egri-ac); }
  /* At a fractional screen scale the edge pixel of the covered chat showed beside the page over it · Kesirli ekran ölçeğinde örtülen sohbetin kenar pikseli üstündeki sayfanın yanından görünüyordu */
  .oda.itildi > :global(.oda-govde) { clip-path: inset(0 0 0 calc(25% + 2px)); }
  .oda.itildi > :global(:is(.oda-govde, [data-kisiler-paneli])) { transform: translate3d(-25%, 0, 0); }
  .oda { position: relative; overflow: hidden; flex: 1; min-height: 0; display: flex; flex-direction: row; min-width: 0; height: 100%; background: var(--sohbet-zemin, var(--zemin)); }
  .oda-govde { position: relative; overflow: hidden; flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; height: 100%; }
  /* Desktop / tablet header: flat bar docked flush to the top edge (no margin, radius or shadow), hairline bottom border,
     translucent `--panel-zemin` so messages scroll smoothly underneath. Phone keeps its three separated floating capsules. */
  /* Masaüstü / tablet başlığı: üst kenara yapışık düz çubuk (kenar boşluğu, yuvarlatma, gölge yok), altta 1px ince çizgi,
     mesajlar altından aksın diye `--panel-zemin`. Telefon üç ayrık yüzen kapsülünü korur. */
  .tepe { --panel-zemin: color-mix(in srgb, var(--yuzey-2) var(--tepe-oran), transparent); position: absolute; z-index: 3; top: 0; left: 0; right: 0; padding: 0; pointer-events: none; }
  .tepe.telefon { padding: calc(8px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right)) 0 calc(12px + env(safe-area-inset-left)); }
  .kart {
    pointer-events: auto;
    overflow: hidden;
    padding-top: env(safe-area-inset-top);
    border-radius: 0;
    box-shadow: none;
    background: var(--panel-zemin);
    border: 0;
    border-bottom: 1px solid var(--kenar-ince);
  }
  .kart :global(.cubuk) { width: 100%; }
  .ust { min-height: 60px; display: flex; align-items: center; gap: 4px; padding: 6px 12px 6px 10px; }
  .geri { position: relative; }
  /* A quiet arrow: the corners of the room card beside it, no filled disc
     Sessiz bir ok: yanındaki oda kartının köşeleri, dolu daire yok */
  .ust > .kapa { flex: none; width: 2.25rem; min-width: 2.25rem; height: 2.25rem; min-height: 2.25rem; border-radius: var(--kose-2); background: none; color: var(--yazi-2); }
  .ust > .kapa:global([data-basili]) { box-shadow: none; color: var(--vurgu); }
  @media (hover: hover) { .ust > .kapa:hover { background: none; color: var(--yazi); } }
  /* The room's colours are drawn inside this button only: it is their stacking context and it clips them. · Oda renkleri yalnızca bu butonun içine çizilir: yığın bağlamı odur ve taşanı o kırpar. */
  .kimlik, .kapsul-kimlik, .kapsul-kimlik-ic { position: relative; isolation: isolate; overflow: hidden; }
  .kimlik { flex: 1; min-width: 0; min-height: 44px; padding: 4px 10px 4px 6px; display: flex; align-items: center; gap: .625rem; text-align: left; border-radius: var(--kose-2); transition: background-color var(--sure-hizli) var(--egri-cikis); }
  @media (hover: hover) {
    .kimlik:hover { background: var(--uzerine); }
  }
  .kimlik:active { background: color-mix(in srgb, var(--yazi) 12%, transparent); }
  .adlar { flex: 1; min-width: 0; display: grid; }
  .ad-satir { display: flex; align-items: center; gap: 5px; min-width: 0; }
  .kilit { flex: none; display: inline-flex; color: var(--cozum); }
  .b-yuz { width: 40px; height: 40px; border-radius: var(--kose-1); flex: none; }
  .b-yuz.kucuk { width: 32px; height: 32px; border-radius: var(--kose-1); }
  .b-ad { width: 96px; max-width: 45%; height: 14px; border-radius: var(--kose-0); }
  .ad { font-weight: 600; font-size: .9375rem; line-height: 1.25; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .alt { display: flex; align-items: center; gap: 5px; min-width: 0; font-size: .75rem; line-height: 1.25; color: var(--yazi-2); white-space: nowrap; overflow: hidden; }
  .alt-yaziyor { color: var(--vurgu); font-weight: 500; overflow: hidden; text-overflow: ellipsis; }
  .uye { overflow: hidden; text-overflow: ellipsis; }
  .alt-ayrac { flex: none; opacity: .7; }
  .cevrimici { flex: none; display: inline-flex; align-items: center; gap: 4px; color: var(--cozum); font-weight: 500; }
  .cevrimici-nokta { width: 6px; height: 6px; border-radius: 50%; background: var(--cozum); flex: none; }

  /* Header People button (face stack + count) and thin divider · Başlıktaki Kişiler düğmesi (yüz yığını + sayı) ve ince ayraç */
  .yuz-yigini { display: inline-flex; align-items: center; }
  .yuz-oge { display: inline-flex; border-radius: var(--kose-1); border: 2px solid var(--yuz-kenar); }
  .yuz-oge + .yuz-oge { margin-left: -7px; }
  .paneller { flex: none; display: flex; margin-left: .25rem; padding-left: .25rem; border-left: 1px solid var(--kenar-ince); }
  .paneller svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .paneller .taraf { fill: currentColor; stroke: none; opacity: 0; transition: opacity var(--sure-orta) linear; }
  .paneller [aria-pressed="true"] .taraf { opacity: 1; }

  /* Phone B separated capsules over messages (no background gradient) · Telefon B mesajların üstünde üç ayrık kapsül (zemin geçişi yok) */
  .katil-dugme { flex: none; min-height: 44px; padding: 0 4px; display: inline-flex; align-items: center; }
  .katil-hap {
    display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 12px 0 10px; border-radius: var(--kose-2);
    background: var(--cozum); color: var(--zemin); font-weight: 600; font-size: .875rem; white-space: nowrap;
  }
  .katil-sayi { min-width: 20px; height: 20px; padding: 0 6px; box-sizing: border-box; border-radius: var(--kose-1); display: inline-flex; align-items: center; justify-content: center; font-size: .75rem; background: color-mix(in srgb, var(--zemin) 18%, transparent); }
  .katil-dugme:active .katil-hap { opacity: .85; }
  /* Narrow phones: icon only, so the room name keeps its place (the label stays for screen readers). · Dar telefon: yalnız simge, oda adı yerini korur (etiket ekran okuyucuda kalır). */
  @media (max-width: 360px) { .kapsuller .katil-metin { display: none; } .kapsuller .katil-hap { padding: 0 10px; } }
  .katil-dugme:focus-visible { outline: none; }
  .katil-dugme:focus-visible .katil-hap { outline: 2px solid currentColor; outline-offset: -4px; }
  .kapsuller { display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0; pointer-events: none; }
  .kapsul {
    pointer-events: auto;
    background: var(--panel-zemin);
    border: 1px solid var(--kenar-ince);
    border-radius: var(--kose-3);
    height: 48px;
    min-height: 48px;
  }
  .kapsul.geri { width: 48px; min-width: 48px; }
  .kapsul.geri { position: relative; }
  .geri-nokta { position: absolute; top: 9px; right: 8px; width: 10px; height: 10px; border-radius: 50%; background: var(--vurgu); box-shadow: 0 0 0 2px var(--yuzey-2); }
  /* The room capsule takes all the room between back and the call (design 10): a short name no longer leaves a hole on the right,
     and the whole width is one big tap target for room info.
     Oda kapsülü geri ile arama arasındaki bütün yeri alır (tasarım 10): kısa ad sağda boşluk bırakmaz, bütün genişlik oda bilgisi
     için tek büyük dokunma hedefidir. */
  .kapsul-kimlik {
    flex: 1 1 auto;
    min-width: 0;
    padding: 0 16px 0 7px;
    display: flex;
    align-items: center;
    gap: 10px;
    text-align: left;
    max-width: 100%;
  }
  .kapsul-kimlik:active { background: var(--panel-zemin-3); }
  /* Group phone capsule: identity button + hairline + compact stacked members button (fits 320px at 1.35x text scale). */
  /* Grup telefon kapsülü: kimlik düğmesi + ince ayraç + kompakt yüz yığınlı üyeler düğmesi (1.35x yazıda 320px'e sığar). */
  .kapsul-oda {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    overflow: hidden;
    max-width: 100%;
  }
  .kapsul-kimlik-ic {
    flex: 1 1 auto;
    min-width: 0;
    height: 100%;
    min-height: 44px;
    padding: 0 8px 0 7px;
    display: flex;
    align-items: center;
    gap: 8px;
    text-align: left;
    border-radius: var(--kose-3) 0 0 var(--kose-4);
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  .kapsul-kimlik-ic:active { background: var(--panel-zemin-3); }
  /* When the name does not fit, faces give way first (down to one), then the name shortens: the name is what tells the rooms apart.
     Faces that do not fit wrap onto a second line that is cut off.
     Ad sığmazsa önce yüzler yer açar (bire kadar), sonra ad kısalır: odaları ayıran şey addır. Sığmayan yüzler kesilen ikinci satıra iner. */
  .kapsul-uyeler {
    /* So much larger than the name's 1 that the name loses nothing at all: a few hundredths of a pixel were enough for "Kitap kulü…".
       Adın 1'inden öyle büyük ki ad hiçbir şey yitirmez: pikselin yüzde birkaçı bile "Kitap kulü…" için yetiyordu. */
    flex: 0 100000 auto;
    height: 100%;
    min-height: 44px;
    padding: 0 10px 0 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    color: var(--yazi);
    --yuz-kenar: var(--yuzey-2);
    border-radius: 0 var(--kose-4) var(--kose-4) 0;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  .kapsul-uyeler:active { background: var(--panel-zemin-3); --yuz-kenar: var(--yuzey-3); }
  .kapsul-uyeler .yuz-yigini { flex: 0 1 auto; flex-wrap: wrap; justify-content: flex-end; height: 27px; overflow: hidden; }
  .kapsul-uyeler .yuz-oge { border-radius: var(--kose-1); border-width: 1.5px; }
  .kapsul-uyeler .yuz-oge + .yuz-oge { margin-left: -6px; }
  .kapsul-uyeler :global(.avatar) {
    width: 24px !important;
    height: 24px !important;
    border-radius: var(--avatar-kose, var(--kose-0)) !important;
    font-size: 11px !important;
  }
  @media (max-width: 360px) {
    .tepe.telefon { padding-left: calc(8px + env(safe-area-inset-left)); padding-right: calc(8px + env(safe-area-inset-right)); }
    .kapsuller { gap: 6px; }
    .kapsul.geri { width: 44px; min-width: 44px; }
    .kapsul-kimlik-ic { gap: 6px; padding: 0 6px; }
    .kapsul-uyeler { padding: 0 8px 0 6px; gap: 3px; }
    .kapsul-uyeler .yuz-oge + .yuz-oge { margin-left: -7px; }
  }
  .kapsul-eylem { flex: none; display: inline-flex; align-items: center; padding: 0 2px; }
  .telefon-sabit {
    pointer-events: auto;
    margin-top: 6px;
    border-radius: var(--kose-2);
    background: var(--panel-zemin);
    border: 1px solid var(--kenar-ince);
    overflow: hidden;
  }
  .telefon-sabit > :global(.cubuk:first-child) { border-top: 0; }
  .telefon-esitle { pointer-events: auto; }
  .zaman-sarmal { contain: layout style; position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; }
  /* Desktop chat zoom (--sohbet-olcek) applies here via font-size so every em inside the timeline scales without zoom/transform.
     overflow-anchor is turned off on purpose: WebKitGTK does not implement it, so we run one explicit offsetTop anchor across all platforms. */
  /* Masaüstü sohbet ölçeği (--sohbet-olcek) burada font-size ile uygulanır; çizelgedeki tüm em değerleri zoom/transform olmadan ölçeklenir.
     overflow-anchor bilerek kapalıdır: WebKitGTK desteklemez, bu yüzden tüm platformlarda tek açık offsetTop çapamızı kullanırız. */
  .zaman { overflow-anchor: none; touch-action: pan-y; position: relative; z-index: 1; flex: 1; min-height: 0; overflow-y: auto; font-size: calc(1rem * var(--sohbet-olcek, 1)); padding: 0 var(--sohbet-yatay-dolgu, .75rem) calc(var(--yazma-yer) + 4px); scroll-padding-top: calc(var(--tepe-yer) + 8px); scroll-padding-bottom: calc(var(--yazma-yer) + 8px); overscroll-behavior: contain; }
  :global([data-yogunluk="kompakt"]) .ust { min-height: 54px; padding: 5px 10px 5px 8px; }
  /* The header's space is in here, not on the scrolling box: a sticky date would start below the box's own padding, in the middle of the messages. */
  /* Başlığın payı kayan kutuda değil burada: yapışkan tarih, kutunun kendi dolgusunun altından, mesajların ortasından başlardı. */
  .sutun { width: 100%; padding-top: calc(var(--tepe-yer) + 4px); }
  /* Landscape phone: header, messages and composer share one centred column (--yatay-sutun, tokens.css). The camera cut-out and the
     buttons of the phone sit in the side margins; both sides keep the wider of the two, so the column stays in the middle whichever way
     the phone is turned. The pinned message stands beside the room capsule: a second row would cost a quarter of the messages.
     Yatay telefon: başlık, mesajlar ve yazma alanı ortadaki tek sütunu paylaşır (--yatay-sutun, tokens.css). Kamera deliği ile telefonun
     tuşları yan boşluklardadır; iki yan da ikisinden genişini bırakır, telefon hangi yana çevrilirse çevrilsin sütun ortada kalır.
     Sabitlenen mesaj oda kapsülünün yanında durur: ikinci bir satır mesajların dörtte birini yerdi. */
  :global([data-sekil="yatay"]) .sutun { max-width: var(--yatay-sutun); margin: 0 auto; }
  :global([data-sekil="yatay"]) .zaman { padding-left: max(.75rem, env(safe-area-inset-left), env(safe-area-inset-right)); padding-right: max(.75rem, env(safe-area-inset-left), env(safe-area-inset-right)); }
  :global([data-sekil="yatay"]) .tepe.telefon {
    --yan: max(12px, env(safe-area-inset-left), env(safe-area-inset-right), calc((100% - var(--yatay-sutun)) / 2));
    display: flex; flex-wrap: wrap; align-items: flex-start; gap: 6px 8px;
    padding: calc(6px + env(safe-area-inset-top)) var(--yan) 0;
  }
  :global([data-sekil="yatay"]) .kapsuller { flex: 1 1 18rem; width: auto; }
  :global([data-sekil="yatay"]) .telefon-sabit { flex: 1 1 14rem; min-width: 0; margin-top: 0; border-radius: var(--kose-3); }
  :global([data-sekil="yatay"]) .telefon-esitle { flex: 0 0 100%; }
  :global([data-sekil="yatay"]) .telefon-esitle:empty { display: none; }
  .orta { text-align: center; font-size: .8125em; color: var(--yazi-2); padding: .75em; }
  .basi { display: grid; justify-items: center; gap: .375em; padding: 1.5em 1.5em .5em; text-align: center; font-size: .875em; color: var(--yazi-2); }
  .davet-dugme { justify-self: center; margin: .5em auto 0; }
  .basi strong { font-family: var(--baslik-tipi); font-size: 1.2em; color: var(--yazi); }
  .basi-kutu { width: 3em; height: 3em; border-radius: calc(.75em * var(--kose-oran)); display: inline-flex; align-items: center; justify-content: center; background: var(--ton); color: var(--ton-ustu); margin-bottom: .25em; }

  /* Sticky date chip: sticks to the top while its day scrolls by, bounded by its own <section>. */
  /* Yapışkan tarih hapı: günü kayarken üstte kalır, kendi <section>'ıyla sınırlıdır. */
  .tarih { position: sticky; top: calc(var(--tepe-yer) - 4px); z-index: 2; display: flex; justify-content: center; padding: .5em 0 .25em; pointer-events: none; }
  :global([data-yogunluk="kompakt"]) .tarih { padding: .25em 0 .125em; }
  /* A tone above the bubbles it floats over · Üstünde yüzdüğü balonlardan bir ton yukarıda */
  .tarih span { background: var(--yuzey-3); color: var(--yazi); font-size: .75em; font-weight: 600; padding: .25em .75em; border-radius: calc(.75em * var(--kose-oran)); box-shadow: var(--kat-1); transition: opacity var(--sure-orta) linear; }
  /* Off its own place it covers words: it stays only while the person scrolls · Kendi yerinin dışında kelimeleri örter: yalnızca kişi kaydırırken durur */
  .zaman:not(.tarihli) .asili .tarih span { opacity: 0; }

  .yeni { display: flex; align-items: center; gap: .75em; margin: .875em 0 .375em; color: var(--vurgu); font-size: .75em; font-weight: 600; }
  .yeni::before, .yeni::after { content: ""; flex: 1; height: 1px; background: var(--vurgu); opacity: .5; }

  /* Said where the messages are missing: between the old and the new ones, or above the oldest · Mesajların eksik olduğu yerde söylenir: eskilerle yenilerin arasında ya da en eskinin üstünde */
  .arada { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; column-gap: .25em; min-height: 44px; margin: .5em 0; font-size: .8125em; color: var(--yazi-2); text-align: center; }
  .arada button { min-height: 44px; padding: 0 .75em; border-radius: var(--kose-2); color: var(--vurgu); font-weight: 600; }
  .arada button:active { background: var(--yuzey-2); }

  /* Words with no bubble of their own (dates have one) stand on a pill where the ground is a photo, or black under a light theme.
     The composer's fade is made of the ground's colour: over a photo it was a band of fog, so there the messages pass behind the bar.
     Kendi balonu olmayan sözler (tarihin hapı var), zemin fotoğrafken ya da açık temada siyahken bir hap üstünde durur.
     Yazma çubuğunun solması zemin renginden yapılır: fotoğrafın üstünde sis şeridi oluyordu; orada mesajlar çubuğun arkasından geçer. */
  .hapli { --hap: color-mix(in srgb, var(--yuzey-1) 88%, transparent); }
  .hapli .yeni span, .hapli .arada, .hapli .orta, .hapli .basi, .hapli :global(:is(.sistem, .olay > .baslik)) { background: var(--hap); border-radius: calc(1em * var(--kose-oran)); }
  .hapli .yeni span { padding: .25em .75em; }
  .hapli .yeni::before, .hapli .yeni::after { opacity: 1; }
  .hapli :is(.arada, .orta, .basi), .hapli :global(.sistem) { width: fit-content; max-width: 100%; margin-inline: auto; }
  .hapli .arada { padding: 0 1em; }
  .hapli .orta { padding: .5em 1em; }
  .hapli .basi { margin-top: 1em; padding: 1.25em 1.5em; border-radius: calc(1.25em * var(--kose-oran)); }
  .hapli :global(.sistem) { padding: .375em .875em; color: var(--yazi); }
  .hapli :global(.olay > .baslik) { min-height: 0; margin-block: .5em .25em; padding: .375em .875em; color: var(--yazi); }
  .fotolu :global(:is(.yazma, .kapali, .arama)::before) { display: none; }

  .gecmis-iskelet { display: flex; flex-direction: column; gap: .5em; padding: .25em 0 .75em; }
  .iskelet { display: flex; align-items: flex-end; gap: .5em; margin-top: 10px; }
  .gecmis-iskelet .iskelet { margin-top: 0; }
  /* Same-side runs sit closer, like grouped messages; hidden avatar keeps the bubble column aligned · Aynı taraftaki dizi gruplanmış mesajlar gibi yakın durur; gizli avatar balon sütununu hizalı tutar */
  .gecmis-iskelet .iskelet.grup { margin-top: -.25em; }
  .iskelet-av.gizli { visibility: hidden; }
  .iskelet.sag { justify-content: flex-end; }
  .iskelet-av { width: var(--sohbet-avatar, 2em); height: var(--sohbet-avatar, 2em); border-radius: calc(var(--sohbet-avatar, 2em) * 0.25 * var(--kose-oran)); flex: none; }
  .iskelet span:not(.iskelet-av) { height: 40px; border-radius: var(--balon-r, calc(1.25em * var(--kose-oran))); }
  .iskelet-balon { max-width: min(74%, 28em); border-radius: var(--balon-r, calc(1.25em * var(--kose-oran))); }
  .iskelet:not(.sag) .iskelet-balon { border-bottom-left-radius: 4px; }
  .iskelet.sag .iskelet-balon { border-bottom-right-radius: 4px; background: color-mix(in srgb, var(--ton) 45%, var(--yuzey-2)); }
</style>
