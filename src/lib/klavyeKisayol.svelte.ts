// Desktop Vim + modeless Ctrl keyboard shortcuts: one command table drives dispatch, hint strip, help sheet and settings.
// Ctrl+Space (room palette) and Ctrl+B (show / hide list) always work; the rest follow Ben › Klavye kısayolları.
// Normal-mode Vim keys never intercept text typed inside any input or composer; Esc leaves the composer into Normal mode.
// Masaüstü Vim + kipsiz Ctrl klavye kısayolları: tek komut tablosu çalıştırmayı, ipucu şeridini, yardım sayfasını ve ayarları sürer.
// Ctrl+Space (oda paleti) ve Ctrl+B (listeyi göster / gizle) hep çalışır; gerisi Ben › Klavye kısayolları'nı izler.
// Normal kip Vim tuşları yazma alanı veya girdilerdeki yazıyı asla yemez; Esc yazma alanından Normal kipe çıkar.
import { mount, tick, unmount, untrack } from "svelte";
import { odaBildirimModuYaz, odaSesiniAc } from "./api/komutlar";
import type { ZamanOgesi } from "./api/tipler";
import KlavyeDurum from "./bilesenler/KlavyeDurum.svelte";
import { kisayollar, komboUyar } from "./ayarDosyasi/kisayol.svelte";
import { bildirim } from "./durum/bildirim.svelte";
import { ayarlar } from "./durum/ayarlar.svelte";
import { duzen } from "./durum/duzen.svelte";
import { gezinme } from "./durum/gezinme.svelte";
import { dikkatIster, odalar } from "./durum/odalar.svelte";
import { oturum } from "./durum/oturum.svelte";
import { tercihler } from "./durum/tercihler.svelte";
import { hareketVar } from "./hareket";
import { t, type Anahtar } from "./i18n";
import { gercekOlay, hataBildir, iletilebilir } from "./mesaj/eylemler";
import { ORTULU } from "./ortulu";

/** What the open room offers to the keyboard · Açık odanın klavyeye sundukları */
export interface OdaKlavye {
  odaId: string;
  kutu: () => HTMLElement | undefined;
  seciliOge: () => ZamanOgesi | null;
  /** Event id currently in view, recorded before jumps for Ctrl+O · Şu an görünür olay kimliği, Ctrl+O için atlama öncesi kaydedilir */
  konum: () => string | null;
  enYeniId: () => string | null;
  /** Every loaded message, oldest first; only some of them are on the page · Yüklü bütün mesajlar, en eski başta; yalnızca bir kısmı sayfada */
  olayIdleri: () => string[];
  /** The first message of the "new messages" line · "Yeni mesajlar" çizgisinin ilk mesajı */
  ilkYeniId: () => string | null;
  aramaAcik: () => boolean;
  sabitleyebilir: () => boolean;
  /** Open in-room search; optional prefilled query and Vim mode flag · Oda içi aramayı aç; isteğe bağlı ön sorgu ve Vim kipi bayrağı */
  ara: (metin?: string, vim?: boolean) => void;
  aramaKapat: () => void;
  /** Step search matches (-1 = older / n, 1 = newer / N) and return active event id · Arama eşleşmelerinde adım at ve etkin olay kimliğini döndür */
  aramaAdim: (yon: -1 | 1) => string | null;
  enAlta: () => void;
  olayaAtla: (olayId: string) => void;
  menu: (oge: ZamanOgesi, x: number, y: number) => void;
  menuVar: (oge: ZamanOgesi) => boolean;
  yanitla: (oge: ZamanOgesi) => void;
  duzenle: (oge: ZamanOgesi) => void;
  sil: (oge: ZamanOgesi) => void;
  tepki: (oge: ZamanOgesi, x: number, y: number) => void;
  kopyala: (oge: ZamanOgesi) => void;
  sabitle: (oge: ZamanOgesi) => void;
  ilet: (oge: ZamanOgesi) => void;
  profil: (oge: ZamanOgesi) => void;
}

export type KomutBaglami = "genel" | "liste" | "mesaj";
export type KlavyeKipi = "normal" | "yazma" | "ara" | "komut";
export type YardimGrubu = "her" | "ayar" | "gezinme" | "mesajlar" | "sohbetler" | "komut";

export interface Komut {
  id: string;
  /** Display key combo (split on "+" for <kbd> chips) · Gösterim tuş bileşimi (<kbd> için "+" ile bölünür) */
  key: string;
  /** Concise Normal-mode Vim key shown in the hint strip when in Normal mode · Normal kipteyken ipucu şeridinde gösterilen kısa Vim tuşu */
  vimKey?: string;
  context: KomutBaglami;
  /** i18n label key for help and settings · Yardım ve ayarlar için i18n etiket anahtarı */
  etiket: Anahtar;
  /** Optional short label for the composer hint strip · Yazma alanı ipucu şeridi için isteğe bağlı kısa etiket */
  ipucuEtiket?: Anahtar;
  /** Active even when ctrlKisayol is off · ctrlKisayol kapalıyken de etkin */
  herZaman?: boolean;
  ctrl: boolean;
  shift: boolean;
  /** Lowercase e.key match · Küçük harfli e.key eşleşmesi */
  tus: string;
  /** Optional e.code match (e.g. Space) · İsteğe bağlı e.code eşleşmesi (örn. Space) */
  kod?: string;
  /** Ignore e.shiftKey when matching punctuation that needs Shift on some layouts (e.g. "/" on TR-Q) · Bazı düzenlerde Shift isteyen noktalama işaretlerinde (örn. TR-Q'da "/") e.shiftKey yok sayılır */
  shiftEsnek?: boolean;
  /** Whether a message command can run on this message · Mesaj komutunun bu mesajda çalışabilirliği */
  uygun?: (oge: ZamanOgesi, oda: OdaKlavye) => boolean;
  run: (tekrar?: boolean) => void;
}

export interface YardimOgesi {
  id: string;
  grup: YardimGrubu;
  /** Alternative key sequences, each split into individual <kbd> chips · Alternatif tuş dizileri, her biri ayrı <kbd> çiplerine bölünür */
  tuslar: readonly (readonly string[])[];
  etiket: Anahtar;
  /** Works even when Vim / keyboard shortcuts are turned off · Vim / klavye kısayolları kapalıyken de çalışır */
  herZaman?: boolean;
  /** Extra search terms (Turkish/English aliases) · Ek arama sözcükleri */
  anahtarlar?: string;
}

export interface SatirKomutu {
  ad: string;
  ek?: string;
  etiket: Anahtar;
  takma?: readonly string[];
}

const ZIYARET = "rubychat.sonOdalar";
const MAKS_ATLAMA = 20;
const MAKS_ATLAMA_ODA = 30;

function ziyaretOku(): string[] {
  try {
    const l = JSON.parse(localStorage.getItem(ZIYARET) ?? "[]") as unknown;
    return Array.isArray(l) ? l.filter((x): x is string => typeof x === "string").slice(0, 30) : [];
  } catch {
    return [];
  }
}

/** Per-room jump-origin stack (event ids) for Ctrl+O · Ctrl+O için oda başına atlama kökeni yığını (olay kimlikleri) */
const atlamaYigini = new Map<string, string[]>();
/** What Ctrl+O came back from, for Ctrl+I · Ctrl+O'nun geri döndüğü yerler, Ctrl+I için */
const ileriYigini = new Map<string, string[]>();

class Klavye {
  palet = $state(false);
  /** Text the launcher opens with; it takes it and empties this · Launcher'ın açılacağı metin; onu alır ve burayı boşaltır */
  paletSorgu = "";
  yardim = $state(false);
  /** Event id of the selected message (drives data-imlec and the hint strip) · Seçili mesajın olay kimliği (data-imlec ve ipucu şeridini sürer) */
  seciliId = $state<string | null>(null);
  oda = $state.raw<OdaKlavye | null>(null);
  /** Rooms in the order they were last opened · En son açılma sırasıyla odalar */
  ziyaret: string[] = ziyaretOku();

  /** Count prefix digits accumulated in Normal mode (e.g. "5") · Normal kipte biriken sayı öneki rakamları (örn. "5") */
  sayac = $state("");
  /** Pending two-key leader ("g", "d", "z") · Bekleyen iki tuşlu önek ("g", "d", "z") */
  bekleyen = $state<"" | "g" | "d" | "z">("");
  /** ":" mini command line state · ":" küçük komut satırı durumu */
  komutAcik = $state(false);
  komutMetin = $state("");

  /** Focus and overlay mirrors for reactive mode indicator · Reaktif kip göstergesi için odak ve katman yansıları */
  odakMetinde = $state(false);
  odakAramada = $state(false);
  katmanAcik = $state(false);
  aramaAcik = $state(false);
  aramaSira = $state(0);
  aramaToplam = $state(0);
  /** True while KisayolIpucu is mounted so KlavyeDurum avoids showing a duplicate badge · Çift rozet olmasın diye KisayolIpucu görünürken true */
  ipucuGorunur = $state(false);
  /** Consumed by Sohbetler to open YeniSohbet from ":yeni" · ":yeni" komutundan YeniSohbet açmak için Sohbetler tarafından tüketilir */
  yeniSohbetBekleyen = $state(false);
  /** Last in-room search query per room (for reopening on n/N) · Oda başına son arama sorgusu */
  sonArama = new Map<string, string>();

  kip = $derived.by<KlavyeKipi>(() => {
    if (this.komutAcik) return "komut";
    if (this.aramaAcik && this.odakAramada) return "ara";
    if (this.odakMetinde) return "yazma";
    return "normal";
  });

  bekleyenTemizle() {
    if (this.sayac) this.sayac = "";
    if (this.bekleyen) this.bekleyen = "";
  }

  komutAc() {
    this.bekleyenTemizle();
    this.komutMetin = "";
    this.komutAcik = true;
  }

  komutKapat() {
    if (!this.komutAcik) return;
    this.komutAcik = false;
    this.komutMetin = "";
  }

  secimBirak() {
    seciliSatirRef = null;
    if (this.seciliId !== null) this.seciliId = null;
  }
}
export const klavye = new Klavye();

/** Cached DOM element for the currently selected message row to avoid querySelectorAll on every j/k step.
 *  Her j/k adımında querySelectorAll yapmamak için seçili mesaj satırının önbellekli DOM başvurusu. */
let seciliSatirRef: HTMLElement | null = null;

// ---- Per-frame motion coalescing (smooth key repeat, at most one update per animation frame) ----
// ---- Kare başına hareket birleştirme (akıcı tuş tekrarı, animasyon karesi başına en çok bir güncelleme) ----
type HareketTuru = "mesaj" | "liste" | "panel" | "yarim" | "oda" | "arama";
let hareketKare = 0;
let kareKilidi = 0;
let bekleyenHareket: { tur: HareketTuru; adim: number; yazmaOdagiKoru: boolean } | null = null;

function hareketUygula(tur: HareketTuru, adim: number, yazmaOdagiKoru: boolean) {
  if (adim === 0) return;
  if (tur === "mesaj") imlecOynat(adim);
  else if (tur === "liste") listeOynat(adim);
  else if (tur === "panel") panelOynat(adim);
  else if (tur === "yarim") yarimSayfa(adim);
  else if (tur === "oda") odaDegistir(adim, yazmaOdagiKoru);
  else if (tur === "arama") aramaAdimla(adim < 0 ? -1 : 1, Math.abs(adim));
}

function hareketBosalt() {
  if (hareketKare) {
    cancelAnimationFrame(hareketKare);
    hareketKare = 0;
  }
  if (kareKilidi) {
    cancelAnimationFrame(kareKilidi);
    kareKilidi = 0;
  }
  const is = bekleyenHareket;
  bekleyenHareket = null;
  if (!is) return;
  hareketUygula(is.tur, is.adim, is.yazmaOdagiKoru);
}

function hareketIptal() {
  if (hareketKare) {
    cancelAnimationFrame(hareketKare);
    hareketKare = 0;
  }
  if (kareKilidi) {
    cancelAnimationFrame(kareKilidi);
    kareKilidi = 0;
  }
  bekleyenHareket = null;
  kaydirmaDurdur();
}

// ---- Gliding: keys add to one distance that is worked off frame by frame ----
// Held keys feed the same glide, so ten steps are one movement and not ten jumps. The distance is relative: rows drawn above meanwhile may move
// the view without disturbing it.
// ---- Süzülme: tuşlar, kare kare tüketilen tek bir mesafeye eklenir ----
// Basılı tutulan tuş aynı süzülmeyi besler; on adım on sıçrama değil tek harekettir. Mesafe görelidir: bu sırada yukarıda çizilen satırlar
// görünümü kaydırsa da onu bozmaz.
const SUZULME_MS = 55;
let suzulenKutu: HTMLElement | null = null;
let suzulmeKalan = 0;
let suzulmeKare = 0;
let suzulmeAn = 0;

function kaydirmaDurdur() {
  if (suzulmeKare) cancelAnimationFrame(suzulmeKare);
  suzulmeKare = 0;
  suzulmeKalan = 0;
}

function suzul(simdi: number) {
  suzulmeKare = 0;
  const kutu = suzulenKutu;
  if (!kutu?.isConnected) return kaydirmaDurdur();
  // The real time since the last frame: on a slow computer the view keeps up with the selection. · Son kareden beri geçen gerçek süre: yavaş bilgisayarda görünüm seçimin gerisinde kalmaz.
  const gecen = Math.max(4, simdi - suzulmeAn);
  suzulmeAn = simdi;
  // Whole pixels, at least one: WebKit keeps no fractions, smaller steps would never arrive. · Tam piksel, en az bir: WebKit küsurat tutmaz, daha küçük adım hiç varmazdı.
  const pay = Math.round(suzulmeKalan * (1 - Math.exp(-gecen / SUZULME_MS)));
  const adim = Math.abs(suzulmeKalan) <= 1 ? suzulmeKalan : pay || Math.sign(suzulmeKalan);
  const once = kutu.scrollTop;
  kutu.scrollTop = once + adim;
  // The end of the list: nothing left to glide over · Listenin sonu: süzülecek yer kalmadı
  if (Math.abs(kutu.scrollTop - once) < 0.5) return kaydirmaDurdur();
  suzulmeKalan -= adim;
  if (Math.abs(suzulmeKalan) < 0.5) return kaydirmaDurdur();
  suzulmeKare = requestAnimationFrame(suzul);
}

function kaydirmaEkle(kutu: HTMLElement, fark: number) {
  if (Math.abs(fark) < 0.5) return;
  if (suzulenKutu !== kutu) {
    kaydirmaDurdur();
    suzulenKutu = kutu;
  }
  if (!hareketVar()) {
    kutu.scrollTop += fark;
    return;
  }
  suzulmeKalan += fark;
  if (!suzulmeKare) {
    suzulmeAn = performance.now();
    suzulmeKare = requestAnimationFrame(suzul);
  }
}

/** How far the content still has to move: subtract it from a measured place to know where it will be.
 *  İçeriğin daha ne kadar kayacağı: ölçülen yerden çıkarınca varacağı yer bulunur. */
const kalanYol = (kutu: HTMLElement) => (suzulenKutu === kutu ? suzulmeKalan : 0);

function hareketPlanla(tur: HareketTuru, adim: number, tekrar: boolean, yazmaOdagiKoru = false) {
  // Flush an unrelated queued motion first so switching targets never drops steps.
  // Farklı türde kuyruktaki hareketi önce uygula; hedef değişince adım kaybolmasın.
  if (bekleyenHareket && (bekleyenHareket.tur !== tur || bekleyenHareket.yazmaOdagiKoru !== yazmaOdagiKoru)) {
    hareketBosalt();
  }
  // Key repeat or another step already ran in this frame: sum deltas and apply once on the next rAF.
  // Tuş tekrarında ya da bu karede zaten adım atıldıysa: adımları toplayıp sonraki karede tek seferde uygula.
  if (tekrar || kareKilidi || hareketKare) {
    if (bekleyenHareket) {
      bekleyenHareket.adim += adim;
    } else {
      bekleyenHareket = { tur, adim, yazmaOdagiKoru };
    }
    if (!hareketKare) {
      if (kareKilidi) {
        cancelAnimationFrame(kareKilidi);
        kareKilidi = 0;
      }
      hareketKare = requestAnimationFrame(hareketBosalt);
    }
    return;
  }
  // Fresh single tap: execute immediately (zero frame latency) and arm a 1-frame coalescing window.
  // Tekil ilk basış: hemen uygula (0 kare gecikme) ve 1 karelik birleştirme penceresi aç.
  hareketUygula(tur, adim, yazmaOdagiKoru);
  kareKilidi = requestAnimationFrame(() => {
    kareKilidi = 0;
  });
}

/** Records the current position of the open room before a jump (search result, reply quote, Ctrl+G, gg/G). · Atlamadan önce açık odanın geçerli konumunu kaydeder (arama sonucu, yanıt alıntısı, Ctrl+G, gg/G). */
export function konumKaydet(odaId: string, hedefOlayId?: string) {
  const oda = klavye.oda;
  if (!oda || oda.odaId !== odaId) return;
  const mevcut = oda.konum();
  if (!mevcut || (hedefOlayId && mevcut === hedefOlayId)) return;
  let yigin = atlamaYigini.get(odaId);
  if (!yigin) {
    if (atlamaYigini.size >= MAKS_ATLAMA_ODA) {
      const ilk = atlamaYigini.keys().next().value;
      if (ilk) atlamaYigini.delete(ilk);
    }
    yigin = [];
    atlamaYigini.set(odaId, yigin);
  }
  ileriYigini.delete(odaId);
  if (yigin.at(-1) === mevcut) return;
  yigin.push(mevcut);
  if (yigin.length > MAKS_ATLAMA) yigin.splice(0, yigin.length - MAKS_ATLAMA);
}

// ---- DOM helpers · DOM yardımcıları ----
// Check `[inert]` ancestry first (free) before forcing layout (`getClientRects`) or style (`getComputedStyle`).
// Düzen (`getClientRects`) ya da stil (`getComputedStyle`) okumadan önce ücretsiz `[inert]` ata kontrolü yap.
const gorunur = (e: Element) => !e.closest(ORTULU) && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
const metinAlani = (e: Element | null): e is HTMLElement =>
  !!e && (e.matches('textarea, [contenteditable="true"]') || (e instanceof HTMLInputElement && !["checkbox", "radio", "range", "color", "button", "file"].includes(e.type)));

const katla = (s: string) => s.toLocaleLowerCase("tr").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ı", "i");

/** Top-most open menu or dialog, if any · Varsa en üstteki açık menü ya da pencere */
function ustKatman(): HTMLElement | null {
  const adaylar = document.querySelectorAll<HTMLElement>('[role="menu"], [role="dialog"], [role="alertdialog"]');
  if (adaylar.length === 0) return null;
  for (let i = adaylar.length - 1; i >= 0; i--) {
    if (gorunur(adaylar[i])) return adaylar[i];
  }
  return null;
}

/** Page drawn over the room (room info, members) · Odanın üstüne çizilen sayfa (oda bilgisi, üyeler) */
function odaSayfasi(): HTMLElement | null {
  const adaylar = document.querySelectorAll<HTMLElement>(".oda .ekran");
  if (adaylar.length === 0) return null;
  for (let i = adaylar.length - 1; i >= 0; i--) {
    if (gorunur(adaylar[i])) return adaylar[i];
  }
  return null;
}

/** Open composer / quick-switcher popover card · Açık yazma alanı / hızlı geçiş açılır kartı */
const acilirAcik = () => !!document.querySelector(".acilir.acik:not([inert])");

function odakla(e: HTMLElement | null): boolean {
  if (!e) return false;
  e.focus({ preventScroll: true });
  // Instant scroll: smooth scrollIntoView queues overlapping animations during key repeat.
  // Anlık kaydırma: yumuşak scrollIntoView tuş tekrarında üst üste animasyon biriktirir.
  // scrollIntoView also moves boxes with overflow: hidden. For a row in a panel still sliding in from the side it dragged the whole room
  // along until the slide ended. Those boxes are not for scrolling: put them back before anything is painted.
  // scrollIntoView, overflow: hidden kutuları da kaydırır. Yandan daha kayarak gelen paneldeki satır için kayma bitene dek bütün odayı
  // sürüklüyordu. O kutular kaydırılmak için değildir: hiçbir şey boyanmadan yerlerine konur.
  const once: [HTMLElement, number, number][] = [];
  for (let k = e.parentElement; k; k = k.parentElement) once.push([k, k.scrollLeft, k.scrollTop]);
  e.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  for (const [k, sol, ust] of once) {
    if (k.scrollLeft === sol && k.scrollTop === ust) continue;
    const stil = getComputedStyle(k);
    if (stil.overflowX === "hidden") k.scrollLeft = sol;
    if (stil.overflowY === "hidden") k.scrollTop = ust;
  }
  return true;
}

function yazmaOdakla() {
  const alan = document.querySelector<HTMLElement>(".oda .yazma textarea") ?? document.querySelector<HTMLElement>('.oda .cubuk input[type="search"]');
  odakla(alan);
}

async function yazmayaGec() {
  if (duzen.cekmece) duzen.cekmeceKapat();
  if (!klavye.oda || odaSayfasi()) return;
  // In-room search replaces YazmaAlani while open: close it first so the textarea mounts. · Oda içi arama açıkken YazmaAlani'nın yerini alır: textarea takılsın diye önce kapat.
  if (klavye.oda.aramaAcik()) {
    klavye.oda.aramaKapat();
    await tick();
  }
  const alan = document.querySelector<HTMLElement>(".oda .yazma textarea");
  odakla(alan);
}

async function yazmaEylemi(yap: () => void) {
  if (klavye.oda?.aramaAcik()) {
    klavye.oda.aramaKapat();
    await tick();
  }
  yap();
}

const LISTE_SATIR_SECICI = "button.satir, .satir > button.govde:not([disabled])";

function listedeMi(): boolean {
  const odak = document.activeElement;
  if (!odak || odak === document.body || metinAlani(odak)) return false;
  // Walk ancestors directly instead of running document-wide querySelectorAll + getComputedStyle on every keydown.
  // Her tuş basımında tüm belgede querySelectorAll + getComputedStyle yerine doğrudan ata düğümleri yürüt.
  const kap = odak.closest<HTMLElement>(".liste-sutunu, .serit, .ekran:not([data-ortulu])");
  return !!kap && !kap.closest(".oda") && !kap.closest(ORTULU);
}

function listeSatiriMi(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el.closest(ORTULU) || el.closest(".oda")) return false;
  return el.matches(".serit button.oda, .liste button.satir, .liste .satir > button.govde:not([disabled])");
}

function aktifListeKapsayici(k: HTMLElement): HTMLElement[] {
  if (k.matches(".serit")) return [k];
  const kullanilan = (s: string) => [...k.querySelectorAll<HTMLElement>(s)].find((e) => !e.closest(ORTULU));
  const sayfalayici = kullanilan(".sayfalayici");
  if (!sayfalayici) {
    const l = kullanilan(".liste");
    return l ? [l] : [];
  }
  // Measure only the active non-inert pager leaf once instead of calling getBoundingClientRect on every chat row across all tabs.
  // Tüm sekmelerdeki yüzlerce sohbet satırında getBoundingClientRect çağırmak yerine yalnızca etkin sayfa yaprağını bir kez ölç.
  const kr = sayfalayici.getBoundingClientRect();
  const yapraklar = sayfalayici.querySelectorAll<HTMLElement>(":scope > .yaprak:not([inert])");
  for (const y of yapraklar) {
    const yr = y.getBoundingClientRect();
    const orta = (yr.left + yr.right) / 2;
    if (orta >= kr.left && orta <= kr.right) {
      const l = y.querySelector<HTMLElement>(".liste");
      if (l) return [l];
    }
  }
  return [];
}

function odaSatirlari(): HTMLElement[] {
  const sutun = [...document.querySelectorAll<HTMLElement>(".liste-sutunu, .ekran:not([data-ortulu])")].filter((e) => gorunur(e) && !e.closest(".oda"));
  const kapsayici = sutun.length > 0 ? sutun : [...document.querySelectorAll<HTMLElement>(".serit")].filter(gorunur);
  return kapsayici.flatMap((k) => {
    const listeler = aktifListeKapsayici(k);
    const secici = k.matches(".serit") ? "button.oda" : LISTE_SATIR_SECICI;
    return listeler.flatMap((l) => [...l.querySelectorAll<HTMLElement>(secici)]);
  });
}

function listeOdakla() {
  hareketIptal();
  klavye.secimBirak();
  klavye.bekleyenTemizle();
  duzen.listeGoster();
  if (gezinme.sekme === "ben") gezinme.sekmeSec("sohbetler");
  void tick().then(() => {
    requestAnimationFrame(() => {
      const l = odaSatirlari();
      if (l.length === 0 && gezinme.sekme !== "sohbetler") {
        gezinme.sekmeSec("sohbetler");
        void tick().then(() => {
          const s = odaSatirlari();
          odakla(s.find((e) => e.classList.contains("secili")) ?? s[0] ?? null);
        });
        return;
      }
      odakla(l.find((e) => e.classList.contains("secili")) ?? l[0] ?? null);
    });
  });
}

function listeOynat(adim: number) {
  const aktif = document.activeElement;
  // Fast path while already inside a list: stay in its own `.liste`/`.serit` container with zero layout measurements across tabs.
  // Zaten bir listenin içindeyken hızlı yol: diğer sekmeleri ölçmeden kendi `.liste`/`.serit` kapsayıcısında kal.
  if (aktif instanceof HTMLElement) {
    const kap = aktif.closest<HTMLElement>(".liste, .serit");
    if (kap && !kap.closest(ORTULU) && !kap.closest(".oda")) {
      const secici = kap.matches(".serit") ? "button.oda" : LISTE_SATIR_SECICI;
      const l = [...kap.querySelectorAll<HTMLElement>(secici)];
      const i = l.indexOf(aktif);
      if (i >= 0) {
        const hedefIdx = Math.min(l.length - 1, Math.max(0, i + adim));
        if (hedefIdx !== i) odakla(l[hedefIdx]);
        return;
      }
    }
  }
  const l = odaSatirlari();
  if (l.length === 0) return;
  const i = l.indexOf(aktif as HTMLElement);
  if (i < 0) {
    odakla(l.find((e) => e.classList.contains("secili")) ?? l[0]);
    return;
  }
  odakla(l[Math.min(l.length - 1, Math.max(0, i + adim))]);
}

function listeyiAc() {
  hareketBosalt();
  const odak = document.activeElement;
  if (!listeSatiriMi(odak)) return;
  odak.click();
  if (duzen.cekmece) duzen.cekmeceKapat();
  void tick().then(() => setTimeout(yazmaOdakla, 50));
}

function panelKapsami(): HTMLElement | null {
  const el = document.querySelector<HTMLElement>("[data-kisiler-paneli]");
  return el && gorunur(el) ? el : null;
}

function paneldeMi(): boolean {
  const odak = document.activeElement;
  if (!odak || odak === document.body) return false;
  const p = odak.closest<HTMLElement>("[data-kisiler-paneli]");
  return !!p && !p.closest(ORTULU);
}

function panelSatirlari(kapsam?: HTMLElement | null): HTMLElement[] {
  const p = kapsam ?? panelKapsami();
  if (!p) return [];
  return [...p.querySelectorAll<HTMLElement>("[data-kisi-satir]:not([disabled])")];
}

function panelOdakla() {
  hareketIptal();
  klavye.secimBirak();
  klavye.bekleyenTemizle();
  void tick().then(() => {
    requestAnimationFrame(() => {
      const satirlar = panelSatirlari();
      odakla(satirlar[0] ?? panelKapsami());
    });
  });
}

function panelOynat(adim: number) {
  const aktif = document.activeElement;
  const kap = aktif instanceof HTMLElement ? aktif.closest<HTMLElement>("[data-kisiler-paneli]") : null;
  const l = panelSatirlari(kap);
  if (l.length === 0) return;
  const i = l.indexOf(aktif as HTMLElement);
  if (i < 0) {
    odakla(adim < 0 ? l[l.length - 1] : l[0]);
    return;
  }
  const hedefIdx = Math.min(l.length - 1, Math.max(0, i + adim));
  if (hedefIdx !== i) odakla(l[hedefIdx]);
}

// ---- Moving about the whole window: h j k l step to the neighbour on that side, with Shift from one panel to the next ----
// ---- Bütün pencerede gezinme: h j k l o yandaki komşuya, Shift ile bir panelden ötekine geçer ----
type Yon = "h" | "j" | "k" | "l";
const YON_OKU: Record<Yon, string> = { h: "ArrowLeft", j: "ArrowDown", k: "ArrowUp", l: "ArrowRight" };
/** What can be stepped on. Text fields are left out: standing in one, j and k would be typed. · Üstüne gelinebilenler. Metin alanları dışarıda: içindeyken j ve k yazıya dönerdi. */
const DURAK_SECICI = 'button, a[href], summary, select, input, [tabindex="0"], [role="tab"], [role="radio"], [role="switch"], [role="option"]';

function duraklar(kap: HTMLElement): HTMLElement[] {
  return [...kap.querySelectorAll<HTMLElement>(DURAK_SECICI)].filter(
    (e: HTMLElement) => !(metinAlani as (x: Element) => boolean)(e) && !e.matches(":disabled, [aria-disabled='true'], [type='file']") && !e.closest("[inert], [aria-hidden='true']") && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getClientRects().length > 0,
  );
}

/** The nearest stop on that side: distance counts, being off the line counts more · O yandaki en yakın durak: uzaklık sayılır, hizadan sapmak daha çok */
function komsuDurak(kap: HTMLElement, aktif: HTMLElement, yon: Yon): HTMLElement | null {
  const a = aktif.getBoundingClientRect();
  const yatay = yon === "h" || yon === "l";
  const isaret = yon === "l" || yon === "j" ? 1 : -1;
  let enIyi: HTMLElement | null = null;
  let enAz = Infinity;
  for (const e of duraklar(kap)) {
    if (e === aktif || e.contains(aktif) || aktif.contains(e)) continue;
    const r = e.getBoundingClientRect();
    const ileri = yatay ? (r.left + r.right - a.left - a.right) / 2 : (r.top + r.bottom - a.top - a.bottom) / 2;
    if (ileri * isaret < 4) continue;
    // Sideways only within the same row · Yana yalnızca aynı satırda
    const ayri = yatay ? Math.max(0, r.top - a.bottom, a.top - r.bottom) : Math.max(0, r.left - a.right, a.left - r.right);
    if (yatay && ayri > 0) continue;
    const sapma = yatay ? Math.abs(r.top + r.bottom - a.top - a.bottom) / 2 : Math.abs(r.left - a.left);
    const puan = Math.abs(ileri) + ayri * 4 + sapma * 0.2;
    if (puan < enAz) {
      enAz = puan;
      enIyi = e;
    }
  }
  return enIyi;
}

type BolgeAdi = "serit" | "liste" | "sayfa" | "tepe" | "oda" | "kisiler";
interface Bolge {
  ad: BolgeAdi;
  el: HTMLElement;
}

/** The panels on screen from left to right; the room's header stands above its messages · Ekrandaki paneller soldan sağa; odanın başlığı mesajların üstünde durur */
function bolgeler(): Bolge[] {
  const bul = (ad: BolgeAdi, secici: string): Bolge[] => {
    const el = [...document.querySelectorAll<HTMLElement>(secici)].find((e) => !e.closest(ORTULU) && gorunur(e));
    return el ? [{ ad, el }] : [];
  };
  const sayfa = bul("sayfa", ".kabuk .ayar-paneli");
  const odaS = odaSayfasi();
  const orta: Bolge[] = sayfa.length ? sayfa : odaS ? [{ ad: "sayfa", el: odaS }] : klavye.oda ? bul("oda", ".oda .oda-govde") : bul("sayfa", ".kabuk .oda-sutunu");
  const cekmece = duzen.cekmece;
  return [...bul("serit", ".kabuk > .serit, .kabuk > .ray, .serit, .ray"), ...bul("liste", ".liste-sutunu"), ...(cekmece ? [] : orta), ...(cekmece || odaS || sayfa.length ? [] : bul("kisiler", "[data-kisiler-paneli]"))];
}

function simdikiBolge(b: Bolge[]): number {
  const odak = document.activeElement;
  const i = b.findIndex((x) => x.el.contains(odak));
  if (i >= 0) return i;
  return b.findIndex((x) => x.ad === "oda" || x.ad === "sayfa");
}

function bolgeyeGir(b: Bolge) {
  hareketIptal();
  if (b.ad === "oda") {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    // Say where you are at once · Nerede olduğun hemen görünsün
    if (!klavye.seciliId) hareketPlanla("mesaj", -1, false);
    return;
  }
  klavye.secimBirak();
  const d = duraklar(b.el);
  // A page is read from its top; in the rail and the lists you land on what is open · Sayfa baştan okunur; menüde ve listede açık olanın üstüne gelinir
  const secili = b.ad === "sayfa" ? undefined : d.find((e) => e.matches('.secili, .aktif, [aria-current="page"], [aria-current="true"]'));
  const satir = b.ad === "liste" ? d.find(listeSatiriMi) : b.ad === "kisiler" ? d.find((e) => e.matches("[data-kisi-satir]")) : undefined;
  odakla((b.ad === "liste" ? (d.find((e) => listeSatiriMi(e) && e.classList.contains("secili")) ?? satir) : satir) ?? secili ?? d[0] ?? null);
}

/** Shift + h / l: the panel on that side; Shift + k / j: the room's header, and back · Shift + h / l: o yandaki panel; Shift + k / j: odanın başlığı ve dönüşü */
function paneleGec(yon: Yon) {
  const b = bolgeler();
  const i = simdikiBolge(b);
  if (yon === "h" || yon === "l") {
    const hedef = i < 0 ? b[0] : b[i + (yon === "l" ? 1 : -1)];
    if (hedef) bolgeyeGir(hedef);
    return;
  }
  const oda = b.find((x) => x.ad === "oda");
  if (!oda || b[i] !== oda) return;
  const tepe = oda.el.querySelector<HTMLElement>(".tepe");
  if (yon === "k" && tepe) {
    klavye.secimBirak();
    odakla(duraklar(tepe)[0] ?? null);
  } else if (yon === "j") {
    if (tepe?.contains(document.activeElement)) bolgeyeGir(oda);
    else void yazmayaGec();
  }
}

/** The page is laid over the room: keys meant for messages rest · Odanın üstünde ayar sayfası var: mesaj tuşları dinlenir */
const ayarAcik = () => !!document.querySelector(".kabuk .ayar-paneli");

/** Settings (the app's own, or a room's page): the letters rest there and the same steps need Ctrl. A letter pressed by accident must not move
 *  the focus among switches (user, 2026-12-24).
 *  Ayarlar (uygulamanınki ya da bir odanın sayfası): harfler orada dinlenir, aynı adımlar Ctrl ister. Yanlışlıkla basılan bir harf odağı
 *  anahtarların arasında gezdirmemeli (kullanıcı, 2026-12-24). */
function ayarlarda(): boolean {
  if (ayarAcik()) return true;
  if (!odaSayfasi()) return false;
  const b = bolgeler();
  return b[simdikiBolge(b)]?.ad === "sayfa";
}

/** Ctrl keys on a settings page; true when the key is spent · Ayar sayfasındaki Ctrl tuşları; tuş harcandıysa true */
function ayarTusu(e: KeyboardEvent): boolean {
  if (e.shiftKey) return false;
  const tus = e.key.toLowerCase();
  if (tus in YON_OKU) {
    e.preventDefault();
    klavye.bekleyenTemizle();
    durakOynat(tus as Yon, 1);
    return true;
  }
  if (tus === "f") {
    e.preventDefault();
    const panel = durakBolgesi();
    if (!e.repeat && panel && !alanaGec(panel, true)) bolgeler().some((b) => b.el !== panel && b.ad !== "oda" && alanaGec(b.el, true));
    return true;
  }
  // The chat behind the page must not jump to its end · Sayfanın arkasındaki sohbet sonuna atlamamalı
  if (tus === "g") {
    e.preventDefault();
    return true;
  }
  return false;
}

/** The panel you stand in when it is not the messages or the chat list, which have their own motions; otherwise null.
 *  İçinde durduğun panel; mesajlar ve sohbet listesi kendi hareketlerini kullandığından onlarda null. */
function durakBolgesi(): HTMLElement | null {
  const b = bolgeler();
  const x = b[simdikiBolge(b)];
  if (!x || x.ad === "oda") return null;
  if (x.ad === "liste" && duraklar(x.el).some(listeSatiriMi)) return null;
  return x.el;
}

/** The box that scrolls around the focused stop, or the largest one in the panel · Odaktaki durağı kaydıran kutu, yoksa paneldeki en büyüğü */
function kaydiranKutu(kap: HTMLElement): HTMLElement | null {
  const kayar = (e: HTMLElement) => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY);
  const odak = document.activeElement;
  for (let e = odak instanceof HTMLElement && kap.contains(odak) ? odak : kap; e && e !== document.body; e = e.parentElement as HTMLElement) if (kayar(e)) return e;
  return [...kap.querySelectorAll<HTMLElement>("*")].filter(kayar).sort((a, b) => b.clientHeight - a.clientHeight)[0] ?? null;
}

/** One step down or up. Where only text follows, the page scrolls instead, so everything can be read without the mouse.
 *  Bir adım aşağı ya da yukarı. Önünde yalnızca yazı varsa sayfa kayar; böylece her şey faresiz okunur. */
function dikeyAdim(kap: HTMLElement, aktif: HTMLElement, yon: "j" | "k") {
  const hedef = komsuDurak(kap, aktif, yon);
  const kutu = kaydiranKutu(kap);
  if (!kutu) return void (hedef && odakla(hedef));
  const k = kutu.getBoundingClientRect();
  const ileri = yon === "j" ? 1 : -1;
  /** How far outside the view: > 0 ahead, < 0 left behind · Görünen yerin ne kadar dışında: > 0 ileride, < 0 geride */
  const dista = (e: HTMLElement) => {
    const y = e.getBoundingClientRect();
    if (!kutu.contains(e)) return 0;
    if (y.top > k.bottom) return (y.top - k.bottom) * ileri;
    return y.bottom < k.top ? (y.bottom - k.top) * ileri : 0;
  };
  const sinir = kutu.clientHeight * 0.3;
  if (dista(aktif) > 0) {
    if (dista(aktif) > sinir) kaydirmaEkle(kutu, 80 * ileri);
    else odakla(aktif);
    return;
  }
  if (hedef && dista(hedef) < 0) {
    // The view was scrolled away by hand: carry on from what is seen · Görünüm elle kaydırılmış: görünenden sürdür
    const gorulen = duraklar(kap).filter((e) => kutu.contains(e) && dista(e) === 0);
    if (gorulen.length) return void odakla(ileri > 0 ? gorulen[0] : gorulen[gorulen.length - 1]);
  }
  if (hedef && dista(hedef) <= sinir) odakla(hedef);
  else kaydirmaEkle(kutu, 80 * ileri);
}

/** Half a page in a panel: the stop about that far away, or just the scroll · Panelde yarım sayfa: o uzaklıktaki durak, yoksa yalnızca kaydırma */
function durakYarimSayfa(kap: HTMLElement, yon: number) {
  const kutu = kaydiranKutu(kap);
  const aktif = document.activeElement;
  if (!kutu) return durakUca(kap, yon > 0);
  const yol = kutu.clientHeight * 0.5 * Math.abs(yon);
  let e = aktif instanceof HTMLElement && kutu.contains(aktif) ? aktif : null;
  const bas = e?.getBoundingClientRect().top ?? 0;
  for (let i = 0; e && i < 60; i++) {
    const s = komsuDurak(kap, e, yon > 0 ? "j" : "k");
    if (!s || !kutu.contains(s) || Math.abs(s.getBoundingClientRect().top - bas) > yol) break;
    e = s;
  }
  if (e && e !== aktif) odakla(e);
  else kaydirmaEkle(kutu, yol * Math.sign(yon));
}

/** First or last stop of a panel, with its page at that end · Panelin ilk ya da son durağı; sayfası da o uca gider */
function durakUca(kap: HTMLElement, son: boolean, sira?: number | null) {
  const d = duraklar(kap);
  odakla((sira ? d[Math.min(d.length, sira) - 1] : son ? d[d.length - 1] : d[0]) ?? null);
  if (!sira) {
    const kutu = kaydiranKutu(kap);
    if (kutu) kutu.scrollTop = son ? kutu.scrollHeight : 0;
  }
}

/** The text field of a panel nearest to where you stand · Paneldeki, durduğun yere en yakın yazı alanı */
function alanaGec(kap: HTMLElement, yalnizArama = false): boolean {
  const alanlar = [...kap.querySelectorAll<HTMLElement>('input, textarea, [contenteditable="true"]')].filter(
    (e) => metinAlani(e) && gorunur(e) && !e.matches(":disabled, [readonly]") && (!yalnizArama || e.matches('[type="search"], [role="searchbox"], [role="combobox"]')),
  );
  const odak = document.activeElement;
  const y = odak && kap.contains(odak) ? odak.getBoundingClientRect().top : 0;
  const uzak = (e: HTMLElement) => Math.abs(e.getBoundingClientRect().top - y);
  return odakla(alanlar.sort((a, b) => uzak(a) - uzak(b))[0] ?? null);
}

/** h j k l where messages are not meant: true when the key was used · Mesajların kastedilmediği yerde h j k l: tuş kullanıldıysa true */
function durakOynat(yon: Yon, n: number): boolean {
  const b = bolgeler();
  const i = simdikiBolge(b);
  const bolge = b[i];
  const aktif = document.activeElement;
  if (!bolge || !(aktif instanceof HTMLElement)) return false;
  const yatay = yon === "h" || yon === "l";
  if (bolge.ad === "oda") {
    const tepe = aktif.closest<HTMLElement>(".oda .tepe");
    if (yatay && tepe) odakla(komsuDurak(tepe, aktif, yon));
    else if (yatay) paneleGec(yon);
    // j and k always mean the messages here, also after a click in the header · j ve k burada hep mesajlardır, başlıkta bir şeye tıklandıktan sonra da
    else {
      aktif.blur();
      return false;
    }
    return true;
  }
  if (!bolge.el.contains(aktif)) {
    if (yatay) paneleGec(yon);
    else bolgeyeGir(bolge);
    return true;
  }
  if (aktif instanceof HTMLInputElement && aktif.type === "range" && yatay) {
    if (yon === "l") aktif.stepUp(n);
    else aktif.stepDown(n);
    aktif.dispatchEvent(new Event("input", { bubbles: true }));
    aktif.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  // Rows of a list keep their own step (they know rows not drawn yet), unless it has nowhere to go · Liste satırları kendi adımını kullanır; gidecek yeri kalmadıysa buradan sürer
  if (!yatay && (bolge.ad === "kisiler" || (bolge.ad === "liste" && listeSatiriMi(aktif)))) {
    if (bolge.ad === "kisiler") panelOynat(yon === "j" ? n : -n);
    else listeOynat(yon === "j" ? n : -n);
    if (document.activeElement !== aktif) return true;
  }
  if (!yatay) {
    for (let k = 0; k < Math.min(n, 99); k++) dikeyAdim(bolge.el, (document.activeElement as HTMLElement | null) ?? aktif, yon);
    return true;
  }
  let e = aktif;
  for (let k = 0; k < n; k++) e = komsuDurak(bolge.el, e, yon) ?? e;
  if (e !== aktif) odakla(e);
  else paneleGec(yon);
  return true;
}

/** Menus and dialogs: the same letters as the arrow keys; what does not listen to arrows is stepped through · Menü ve pencereler: aynı harfler ok tuşu yerine; ok dinlemeyende duraklar gezilir */
function katmandaTus(e: KeyboardEvent, katman: HTMLElement) {
  if (DEGISKEN_TUSLAR.has(e.key)) return;
  const aktif = document.activeElement;
  // A card opened from the settings follows their rule: only Ctrl with h j k l · Ayarlardan açılan kart oranın kuralına uyar: yalnızca Ctrl ile h j k l
  const ayarda = ayarAcik() || !!odaSayfasi();
  if (e.ctrlKey !== ayarda || (ayarda && !(e.key.toLowerCase() in YON_OKU))) return;
  if (metinAlani(aktif)) return;
  // The same keys as everywhere else: o acts, gg / G go to the ends, / searches · Her yerdeki tuşların aynısı: o yapar, gg / G uçlara gider, / arar
  const onek = klavye.bekleyen;
  klavye.bekleyenTemizle();
  if (e.key === "g" && !e.repeat) {
    e.preventDefault();
    if (onek === "g") durakUca(katman, false);
    else klavye.bekleyen = "g";
    return;
  }
  if (e.key === "G") {
    e.preventDefault();
    return durakUca(katman, true);
  }
  if (e.key === "/" && alanaGec(katman, true)) return e.preventDefault();
  if (e.key === "o" && !e.repeat && aktif instanceof HTMLElement && katman.contains(aktif) && aktif.matches(DURAK_SECICI)) {
    e.preventDefault();
    return aktif.click();
  }
  if (e.shiftKey || !(e.key.toLowerCase() in YON_OKU)) return;
  e.preventDefault();
  const yon = e.key.toLowerCase() as Yon;
  const kaynak = aktif instanceof HTMLElement && aktif !== katman && katman.contains(aktif) ? aktif : null;
  const ok = new KeyboardEvent("keydown", { key: YON_OKU[yon], code: YON_OKU[yon], bubbles: true, cancelable: true, repeat: e.repeat });
  (kaynak ?? katman).dispatchEvent(ok);
  if (ok.defaultPrevented) return;
  // A card just opened starts below its title bar · Yeni açılan kart başlık çubuğunun altından başlar
  const ilk = duraklar(katman);
  const komsu = kaynak ? komsuDurak(katman, kaynak, yon) : (ilk.find((d) => !d.closest("header")) ?? ilk[0] ?? null);
  // Nothing further left: back to the card this one came from · Solda başka bir şey yok: bunun geldiği karta dön
  if (yon === "h" && !e.repeat && (!komsu || !kaynak || komsu.matches("[data-geri]"))) {
    const geri = katman.querySelector<HTMLElement>("[data-geri]");
    if (geri) return geri.click();
  }
  odakla(komsu);
}

function solaGec() {
  // The right People panel always closes before the left list opens: both sides open at once crowded the room (user, 2026-12-17).
  // From inside the panel, h steps one column (to the composer); from anywhere else the same press closes the panel and goes to the list.
  // Sol liste açılmadan önce sağdaki Kişiler paneli hep kapanır: iki yanın aynı anda açık olması odayı sıkıştırıyordu (kullanıcı, 2026-12-17).
  // Panelin içindeyken h bir sütun geçer (yazma alanına); başka her yerde aynı basış paneli kapatıp listeye gider.
  if (duzen.kisilerAcik) {
    const paneldeydi = paneldeMi();
    duzen.kisilerKapat();
    if (paneldeydi) {
      void yazmayaGec();
      return;
    }
  } else if (paneldeMi()) {
    void yazmayaGec();
    return;
  }
  listeOdakla();
}

function sagaGec() {
  if (listedeMi()) {
    void yazmayaGec();
    return;
  }
  if (paneldeMi()) {
    const satirlar = panelSatirlari();
    if (satirlar.length > 0 && !satirlar.includes(document.activeElement as HTMLElement)) odakla(satirlar[0]);
    return;
  }
  if (gezinme.genis && klavye.oda && !odaSayfasi()) {
    duzen.kisilerAc();
    panelOdakla();
    return;
  }
  void yazmayaGec();
}

function kisilerPaneliDegistir() {
  if (!gezinme.genis || !klavye.oda || odaSayfasi()) return;
  const paneldeydi = paneldeMi();
  duzen.kisilerDegistir();
  if (paneldeydi && !duzen.kisilerAcik) void yazmayaGec();
}

function odaDegistir(adim: number, yazmaOdagiKoru = true) {
  const l = odalar.suz("tumu");
  if (l.length === 0) return;
  // Preserve composer focus only when the user was already typing there; Normal-mode gt/gT/H/L stay in Normal mode.
  // Yalnızca kullanıcı zaten yazma alanındaysa odağı koru; Normal kipteki gt/gT/H/L Normal kipte kalır.
  const yazmadaydi = yazmaOdagiKoru && !!document.activeElement?.closest(".yazma");
  const i = l.findIndex((o) => o.id === gezinme.acikOdaId);
  const hedef = i < 0 ? 0 : (((i + adim) % l.length) + l.length) % l.length;
  gezinme.odaAc(l[hedef].id, true);
  if (yazmadaydi) void tick().then(() => setTimeout(yazmaOdakla, 50));
}

// ---- Message cursor & Vim motions · Mesaj imleci ve Vim hareketleri ----
const mesajSatirlari = () => [...(klavye.oda?.kutu()?.querySelectorAll<HTMLElement>(".satir[data-olay-id]") ?? [])];

function imlecSatiri(): HTMLElement | null {
  const id = klavye.seciliId;
  const kutu = klavye.oda?.kutu();
  if (!id || !kutu) {
    seciliSatirRef = null;
    return null;
  }
  if (seciliSatirRef && seciliSatirRef.isConnected && seciliSatirRef.dataset.olayId === id && kutu.contains(seciliSatirRef)) {
    return seciliSatirRef;
  }
  seciliSatirRef = kutu.querySelector<HTMLElement>(`.satir[data-olay-id="${CSS.escape(id)}"]`);
  return seciliSatirRef;
}

/** O(1) sibling step across message rows and `<section class="gun">` day boundaries without `querySelectorAll`.
 *  `querySelectorAll` olmadan mesaj satırları ve `<section class="gun">` gün sınırları boyunca O(1) kardeş adımı. */
function komsuMesajSatiri(el: HTMLElement, yon: 1 | -1): HTMLElement | null {
  let su: Element | null = yon > 0 ? el.nextElementSibling : el.previousElementSibling;
  let gun: Element | null = el.parentElement;
  while (true) {
    while (su) {
      if (su instanceof HTMLElement && su.classList.contains("satir") && su.dataset.olayId) {
        return su;
      }
      su = yon > 0 ? su.nextElementSibling : su.previousElementSibling;
    }
    if (!gun || !gun.classList.contains("gun")) return null;
    gun = yon > 0 ? gun.nextElementSibling : gun.previousElementSibling;
    while (gun && !gun.classList.contains("gun")) {
      gun = yon > 0 ? gun.nextElementSibling : gun.previousElementSibling;
    }
    if (!gun) return null;
    su = yon > 0 ? gun.firstElementChild : gun.lastElementChild;
  }
}

/** Reads `--tepe-yer` and `--yazma-yer` from `.oda`'s inline style (zero style recalc), falling back to getComputedStyle.
 *  `--tepe-yer` ve `--yazma-yer` değerlerini stil yeniden hesaplamadan `.oda` satır içi stilinden okur; yoksa getComputedStyle'a düşer. */
function kutuPaylari(kutu: HTMLElement): [number, number] {
  const odaEl = kutu.closest<HTMLElement>(".oda");
  const tStr = odaEl?.style.getPropertyValue("--tepe-yer");
  const aStr = odaEl?.style.getPropertyValue("--yazma-yer");
  if (tStr || aStr) {
    return [parseFloat(tStr || "") || 64, parseFloat(aStr || "") || 0];
  }
  const stil = getComputedStyle(kutu);
  return [parseFloat(stil.getPropertyValue("--tepe-yer")) || 64, parseFloat(stil.getPropertyValue("--yazma-yer")) || 0];
}

/** Binary search for the lowest row whose top sits above `altSinir` (avoids forcing layout on off-screen `content-visibility` rows).
 *  Üst kenarı `altSinir` üzerinde kalan en alttaki satırı ikili aramayla bulur (ekran dışı `content-visibility` satırlarında düzeni zorlamaz). */
function sonGorunurSatir(l: HTMLElement[], altSinir: number): number {
  let lo = 0;
  let hi = l.length - 1;
  let sonuc = l.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (l[mid].getBoundingClientRect().top < altSinir) {
      sonuc = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return sonuc;
}

/** Binary search for the row whose vertical midpoint is closest to `hedefY` (O(log N) layout reads instead of O(N)).
 *  Dikey orta noktası `hedefY`'ye en yakın satırı ikili aramayla bulur (O(N) yerine O(log N) düzen okuması). */
function ortayaEnYakinSatir(l: HTMLElement[], hedefY: number): HTMLElement {
  let lo = 0;
  let hi = l.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const r = l[mid].getBoundingClientRect();
    if ((r.top + r.bottom) / 2 < hedefY) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0) {
    const r1 = l[lo - 1].getBoundingClientRect();
    const r2 = l[lo].getBoundingClientRect();
    if (Math.abs((r1.top + r1.bottom) / 2 - hedefY) < Math.abs((r2.top + r2.bottom) / 2 - hedefY)) {
      return l[lo - 1];
    }
  }
  return l[lo];
}

/** The part of the box that header and composer leave free, with a little air so the next message is already in sight.
 *  Kutunun başlık ve yazma alanından kalan kısmı; sonraki mesaj şimdiden görünsün diye biraz payla. */
function gorunurBant(kutu: HTMLElement): { ust: number; alt: number } {
  const [tepe, altPay] = kutuPaylari(kutu);
  const kr = kutu.getBoundingClientRect();
  const ust = kr.top + tepe + 8;
  const alt = kr.bottom - altPay - 8;
  const pay = Math.min(72, Math.max(0, (alt - ust) * 0.12));
  return { ust: ust + pay, alt: alt - pay };
}

/** Brings a row into the free part; one taller than it shows the end one comes from · Satırı boş kısma getirir; oradan uzunu, gelinen uçtan gösterir */
function satiraKaydir(e: HTMLElement, kutuArg?: HTMLElement, yon: 1 | -1 = 1) {
  const kutu = kutuArg ?? klavye.oda?.kutu();
  if (!kutu) return;
  const { ust, alt } = gorunurBant(kutu);
  const kalan = kalanYol(kutu);
  const r = e.getBoundingClientRect();
  const rUst = r.top - kalan;
  const rAlt = r.bottom - kalan;
  if (r.height > alt - ust) kaydirmaEkle(kutu, yon > 0 ? rUst - ust : rAlt - alt);
  else if (rUst < ust) kaydirmaEkle(kutu, rUst - ust);
  else if (rAlt > alt) kaydirmaEkle(kutu, rAlt - alt);
}

/** A message longer than the screen is read before it is left: true when the step went into it · Ekrandan uzun mesaj geçilmeden önce okunur: adım onun içinde atıldıysa true */
function uzunIcinde(satir: HTMLElement, kutu: HTMLElement, yon: 1 | -1): boolean {
  const { ust, alt } = gorunurBant(kutu);
  const yer = alt - ust;
  const r = satir.getBoundingClientRect();
  if (r.height <= yer) return false;
  const kalan = kalanYol(kutu);
  const disarida = yon > 0 ? r.bottom - kalan - alt : ust - (r.top - kalan);
  // Out of sight altogether (scrolled away with the mouse): step as usual · Bütünüyle görünmez (fareyle uzaklaşılmış): her zamanki gibi adımla
  if (disarida < 4 || r.top - kalan > alt || r.bottom - kalan < ust) return false;
  kaydirmaEkle(kutu, Math.min(yer * 0.5, disarida) * yon);
  return true;
}

function imlecOynat(adim: number) {
  const oda = klavye.oda;
  if (!oda || odaSayfasi()) return;
  const kutu = oda.kutu();
  if (!kutu) return;
  const mevcut = imlecSatiri();
  let hedef: HTMLElement;
  if (mevcut) {
    // O(1) DOM walk from the selected row: zero querySelectorAll, zero array allocation, instant scroll on boundaries.
    // Seçili satırdan O(1) DOM yürüyüşü: querySelectorAll yok, dizi ayırma yok, sınırlarda anlık kaydırma.
    const yon: 1 | -1 = adim >= 0 ? 1 : -1;
    if (Math.abs(adim) === 1 && uzunIcinde(mevcut, kutu, yon)) return;
    let kalan = Math.abs(adim);
    let su = mevcut;
    let tasti = false;
    while (kalan > 0) {
      const sonraki = komsuMesajSatiri(su, yon);
      if (!sonraki) {
        tasti = true;
        break;
      }
      su = sonraki;
      kalan--;
    }
    hedef = su;
    if (tasti) {
      // At the edge of what is drawn: go on towards it so more gets drawn, but keep the selected row on screen.
      // Çizilenin sınırında: daha fazlası çizilsin diye o yana ilerle, ama seçili satır ekranda kalsın.
      if (yon > 0) kaydirmaEkle(kutu, kutu.scrollHeight - kutu.clientHeight - kutu.scrollTop - kalanYol(kutu));
      else {
        const pay = gorunurBant(kutu).alt - (su.getBoundingClientRect().bottom - kalanYol(kutu));
        if (pay > 0) kaydirmaEkle(kutu, -Math.min(240, pay));
      }
    } else {
      // Read layout and adjust scroll BEFORE mutating reactive `seciliId` so no read-after-write reflow occurs.
      // Okuma-sonrası-yazma yeniden düzenini önlemek için reaktif `seciliId` değişmeden ÖNCE kaydırmayı ayarla.
      satiraKaydir(hedef, kutu, yon);
    }
  } else {
    const l = mesajSatirlari();
    if (l.length === 0) return;
    // First press: lowest visible message above the composer (found via O(log N) binary search). · İlk basış: yazma alanının üstündeki en alttaki görünür mesaj (O(log N) ikili arama).
    const [, altPay] = kutuPaylari(kutu);
    const alt = kutu.getBoundingClientRect().bottom - (altPay || 76) - 8;
    const basIdx = sonGorunurSatir(l, alt);
    const kayma = adim > 1 ? adim - 1 : adim < -1 ? adim + 1 : 0;
    hedef = l[Math.min(l.length - 1, Math.max(0, basIdx + kayma))];
    satiraKaydir(hedef, kutu);
  }
  seciliSatirRef = hedef;
  const yeniId = hedef.dataset.olayId ?? null;
  if (klavye.seciliId !== yeniId) klavye.seciliId = yeniId;
}

function basaGit(hedefSira: number | null) {
  hareketIptal();
  const panel = durakBolgesi();
  if (panel) return durakUca(panel, false, hedefSira);
  if (listedeMi()) {
    const l = odaSatirlari();
    if (l.length === 0) return;
    const idx = hedefSira ? Math.min(l.length - 1, Math.max(0, hedefSira - 1)) : 0;
    odakla(l[idx]);
    return;
  }
  siradakiMesaj(hedefSira ?? 1);
}

/** The Nth loaded message · Yüklü N. mesaj */
function siradakiMesaj(sira: number) {
  const oda = klavye.oda;
  if (!oda || odaSayfasi()) return;
  const l = oda.olayIdleri();
  if (l.length === 0) return;
  konumKaydet(oda.odaId);
  const id = l[Math.min(l.length - 1, Math.max(0, sira - 1))];
  klavye.seciliId = id;
  oda.olayaAtla(id);
}

function sonaGit(hedefSira: number | null) {
  hareketIptal();
  const panel = durakBolgesi();
  if (panel) return durakUca(panel, true, hedefSira);
  if (listedeMi()) {
    const l = odaSatirlari();
    if (l.length === 0) return;
    const idx = hedefSira ? Math.min(l.length - 1, Math.max(0, hedefSira - 1)) : l.length - 1;
    odakla(l[idx]);
    return;
  }
  if (hedefSira) return siradakiMesaj(hedefSira);
  const oda = klavye.oda;
  if (!oda || odaSayfasi()) return;
  konumKaydet(oda.odaId, oda.enYeniId() ?? undefined);
  // First the way down: from an old place it brings the newest messages back · Önce iniş: eski bir yerden en yeni mesajları geri getirir
  oda.enAlta();
  klavye.seciliId = oda.enYeniId();
}

function yarimSayfa(yon: number) {
  const panel = durakBolgesi();
  if (panel) return durakYarimSayfa(panel, yon);
  if (listedeMi()) {
    const l = odaSatirlari();
    if (l.length === 0) return;
    const kapsayici = l[0].closest<HTMLElement>(".liste");
    if (kapsayici) kapsayici.scrollTop += Math.round(kapsayici.clientHeight * 0.5) * yon;
    listeOynat(yon * 5);
    return;
  }
  const oda = klavye.oda;
  if (!oda || odaSayfasi()) return;
  const kutu = oda.kutu();
  if (!kutu) return;
  const [tepe, altPay] = kutuPaylari(kutu);
  const alt = altPay || 76;
  const gorunurYuk = Math.max(120, kutu.clientHeight - tepe - alt);
  kaydirmaEkle(kutu, Math.round(gorunurYuk * 0.5) * yon);
  // Keep selection anchored to the row closest to the new viewport centre via O(log N) binary search.
  // Seçimi O(log N) ikili aramayla yeni görünür alanın ortasına en yakın satırda tut.
  const l = mesajSatirlari();
  if (l.length === 0) return;
  const kr = kutu.getBoundingClientRect();
  const orta = (kr.top + tepe + kr.bottom - alt) / 2;
  const enYakin = ortayaEnYakinSatir(l, orta + kalanYol(kutu));
  seciliSatirRef = enYakin;
  klavye.seciliId = enYakin.dataset.olayId ?? null;
}

function satiriHizala(yer: "orta" | "ust" | "alt") {
  hareketBosalt();
  const oda = klavye.oda;
  if (!oda || odaSayfasi()) return;
  const kutu = oda.kutu();
  if (!kutu) return;
  const [tepe, altPay] = kutuPaylari(kutu);
  const kr = kutu.getBoundingClientRect();
  let satir = imlecSatiri();
  if (!satir) {
    const l = mesajSatirlari();
    if (l.length === 0) return;
    satir = ortayaEnYakinSatir(l, (kr.top + kr.bottom) / 2);
    seciliSatirRef = satir;
    klavye.seciliId = satir.dataset.olayId ?? null;
  }
  const ust = kr.top + tepe + 8;
  const alt = kr.bottom - (altPay || 76) - 8;
  const r = satir.getBoundingClientRect();
  kaydirmaDurdur();
  if (yer === "orta") kaydirmaEkle(kutu, (r.top + r.bottom) / 2 - (ust + alt) / 2);
  else if (yer === "ust") kaydirmaEkle(kutu, r.top - ust);
  else kaydirmaEkle(kutu, r.bottom - alt);
}

function aramaAdimla(yon: -1 | 1, tekrar: number) {
  const oda = klavye.oda;
  if (!oda || odaSayfasi()) return;
  if (!oda.aramaAcik()) {
    const onceki = klavye.sonArama.get(oda.odaId);
    if (onceki) oda.ara(onceki, true);
    return;
  }
  let son: string | null = null;
  for (let i = 0; i < Math.min(tekrar, 100); i++) {
    son = oda.aramaAdim(yon);
  }
  if (son) klavye.seciliId = son;
}

function satirKonumu(): [number, number] {
  const s = imlecSatiri();
  if (!s) return [window.innerWidth / 2, window.innerHeight / 2];
  const r = (s.querySelector(".balon, .cikartma-kap, .kolon") ?? s).getBoundingClientRect();
  const x = Math.max(24, Math.min(r.left + 40, window.innerWidth - 40));
  const y = Math.max(72, Math.min(r.bottom, window.innerHeight - 120));
  return [x, y];
}

function menuOdakla() {
  setTimeout(() => {
    const m = ustKatman();
    const oge = m?.querySelector<HTMLElement>('[role="menuitem"], button:not([disabled])') ?? null;
    odakla(oge);
  }, 60);
}

function mesajEylemi(yap: (oge: ZamanOgesi, oda: OdaKlavye) => void) {
  hareketBosalt();
  const oda = klavye.oda;
  if (!oda || odaSayfasi() || listedeMi()) return;
  const oge = oda.seciliOge();
  if (!oge) return;
  yap(oge, oda);
}

/** Ctrl+O back, Ctrl+I forward again through the places jumped from · Atlanan yerlerde Ctrl+O geri, Ctrl+I yeniden ileri */
function atlamadaGez(yon: -1 | 1) {
  const oda = klavye.oda;
  if (!oda || odaSayfasi()) return;
  const kaynak = yon < 0 ? atlamaYigini : ileriYigini;
  const karsi = yon < 0 ? ileriYigini : atlamaYigini;
  const hedef = kaynak.get(oda.odaId)?.pop();
  if (!hedef) return;
  const mevcut = oda.konum();
  if (mevcut && mevcut !== hedef) karsi.set(oda.odaId, [...(karsi.get(oda.odaId) ?? []), mevcut].slice(-MAKS_ATLAMA));
  hareketIptal();
  klavye.seciliId = hedef;
  oda.olayaAtla(hedef);
}

/** J / K: the first message of the next or previous day · J / K: sonraki ya da önceki günün ilk mesajı */
function gunAtla(adim: number) {
  const oda = klavye.oda;
  const kutu = oda?.kutu();
  if (!oda || !kutu || odaSayfasi()) return;
  const gunler = [...kutu.querySelectorAll<HTMLElement>(".gun")].flatMap((g) => g.querySelector<HTMLElement>(".satir[data-olay-id]") ?? []);
  if (gunler.length === 0) return;
  const cizgi = gorunurBant(kutu).ust + kalanYol(kutu);
  const satir = imlecSatiri();
  const yer = satir ? satir.getBoundingClientRect().top : cizgi;
  const sonrakiler = gunler.findIndex((g) => g.getBoundingClientRect().top > yer + 2);
  const oncekiler = gunler.filter((g) => g.getBoundingClientRect().top < yer - 2).length - 1;
  if (adim > 0 && sonrakiler < 0) return sonaGit(null);
  const hedef = gunler[Math.min(gunler.length - 1, Math.max(0, adim > 0 ? sonrakiler + adim - 1 : oncekiler + adim + 1))];
  seciliSatirRef = hedef;
  klavye.seciliId = hedef.dataset.olayId ?? null;
  // Its date stands above it: leave room · Tarihi üstünde durur: yer bırak
  kaydirmaEkle(kutu, hedef.getBoundingClientRect().top - cizgi - 40);
}

function mesajaAtla(id: string | null | undefined) {
  const oda = klavye.oda;
  if (!oda || !id || odaSayfasi()) return;
  hareketIptal();
  konumKaydet(oda.odaId, id);
  klavye.seciliId = id;
  oda.olayaAtla(id);
}

/** Opens what the message holds: picture, file, link, poll · Mesajın taşıdığını açar: resim, dosya, bağlantı, anket */
function icerigiAc() {
  hareketBosalt();
  if (odaSayfasi()) return;
  imlecSatiri()?.querySelector<HTMLElement>(".balon :is(button, a[href]):not(.gonderen, .alinti, .tekrar, :disabled)")?.click();
}

/** The next chat that waits for me, looking onwards from the open one · Açık olandan ileriye doğru, beni bekleyen sonraki sohbet */
function okunmamisaGec() {
  const l = odalar.suz("tumu");
  const i = l.findIndex((o) => o.id === gezinme.acikOdaId);
  const hedef = [...l.slice(i + 1), ...l.slice(0, Math.max(0, i))].find(dikkatIster);
  if (hedef) gezinme.odaAc(hedef.id);
  else bildirim.goster(t("klavye.okunmamisYok"), 2000, { tur: "bilgi" });
}

function sayacAl(): number {
  const n = Math.max(1, parseInt(klavye.sayac, 10) || 1);
  klavye.bekleyenTemizle();
  return n;
}

// ---- ":" Command line table & dispatcher · ":" Komut satırı tablosu ve çalıştırıcı ----
export const KOMUT_SATIRI: readonly SatirKomutu[] = [
  { ad: "q", etiket: "klavye.vKomutQ", takma: ["quit", "kapat"] },
  { ad: "ayarlar", etiket: "klavye.vKomutAyarlar", takma: ["ayar", "settings", "set"] },
  { ad: "yeni", etiket: "klavye.vKomutYeni", takma: ["new"] },
  { ad: "ara", ek: " <metin>", etiket: "klavye.vKomutAra", takma: ["search", "bul"] },
  { ad: "sustur", etiket: "klavye.vKomutSustur", takma: ["mute", "sessiz"] },
  { ad: "tema", ek: " <koyu|acik|sistem>", etiket: "klavye.vKomutTema", takma: ["theme"] },
  { ad: "kisiler", etiket: "klavye.kKisiler", takma: ["people", "uyeler"] },
  { ad: "yardim", etiket: "klavye.vKomutYardim", takma: ["help", "h"] },
];

export function komutCalistir(ham: string) {
  const temiz = ham.trim().replace(/^:+/, "").trim();
  klavye.komutKapat();
  if (!temiz) return;
  const bosluk = temiz.search(/\s/);
  const ad = katla(bosluk < 0 ? temiz : temiz.slice(0, bosluk));
  const arg = bosluk < 0 ? "" : temiz.slice(bosluk + 1).trim();

  if (ad === "q" || ad === "quit" || ad === "kapat") {
    if (gezinme.benAlt) gezinme.genis ? gezinme.sekmeSec("sohbetler") : gezinme.benAltKapat();
    else if (gezinme.acikOdaId) gezinme.odaKapat();
    return;
  }
  if (ad === "ayarlar" || ad === "ayar" || ad === "settings" || ad === "set") {
    duzen.listeGoster();
    const alt = katla(arg);
    if (alt === "klavye" || alt === "keyboard") gezinme.benAltAc("klavye");
    else if (alt === "gorunum" || alt === "appearance") gezinme.benAltAc("gorunum");
    else if (alt === "sohbet" || alt === "chat") gezinme.benAltAc("sohbet");
    else if (alt === "bildirim" || alt === "bildirimler" || alt === "notifications") gezinme.benAltAc("bildirimler");
    else if (alt === "guvenlik" || alt === "security") gezinme.benAltAc("guvenlik");
    else if (alt === "hesap" || alt === "account") gezinme.benAltAc("hesap");
    else gezinme.sekmeSec("ben");
    return;
  }
  if (ad === "yeni" || ad === "new") {
    duzen.listeGoster();
    if (gezinme.sekme !== "sohbetler") gezinme.sekmeSec("sohbetler");
    klavye.yeniSohbetBekleyen = true;
    return;
  }
  if (ad === "ara" || ad === "search" || ad === "bul") {
    const oda = klavye.oda;
    if (!oda || odaSayfasi()) {
      bildirim.goster(t("klavye.komutOdaYok"), 2500, { tur: "bilgi" });
      return;
    }
    if (arg) klavye.sonArama.set(oda.odaId, arg);
    oda.ara(arg || undefined, true);
    return;
  }
  if (ad === "sustur" || ad === "mute" || ad === "sessiz") {
    const oda = odalar.liste.find((o) => o.id === gezinme.acikOdaId);
    if (!oda) {
      bildirim.goster(t("klavye.komutOdaYok"), 2500, { tur: "bilgi" });
      return;
    }
    const sessizdi = oda.sessiz;
    const is: Promise<unknown> = sessizdi ? odaSesiniAc(oda.id) : odaBildirimModuYaz(oda.id, "sessiz");
    void is.then(() => bildirim.goster(t(sessizdi ? "klavye.sesiAcildi" : "klavye.susturuldu"), 2500, { tur: "tamam" }), hataBildir);
    return;
  }
  if (ad === "tema" || ad === "theme") {
    const istenen = katla(arg);
    const tema = { koyu: "koyu", dark: "koyu", acik: "acik", light: "acik", sistem: "sistem", system: "sistem" }[istenen] as "koyu" | "acik" | "sistem" | undefined;
    if (tema) ayarlar.gorunumYaz("tema", tema);
    else gezinme.benAltAc("gorunum");
    return;
  }
  if (ad === "kisiler" || ad === "people" || ad === "uyeler") {
    kisilerPaneliDegistir();
    return;
  }
  if (ad === "yardim" || ad === "help" || ad === "h") {
    klavye.yardim = true;
    return;
  }
  if (ad === "oda" || ad === "o") {
    klavye.palet = true;
    return;
  }
  if (ad === "liste" || ad === "b") {
    duzen.degistir();
    return;
  }
  bildirim.goster(t("klavye.komutBilinmiyor", { k: ad }), 2500, { tur: "hata" });
}

// ---- Single source of truth: Ctrl command table (dispatch & hint strip) ----
// ---- Tek doğruluk kaynağı: Ctrl komut tablosu (çalıştırma ve ipucu şeridi) ----
export const KOMUTLAR: readonly Komut[] = [
  // Always active · Her zaman etkin
  {
    id: "palet",
    key: "Ctrl+Space",
    context: "genel",
    herZaman: true,
    etiket: "klavye.kPalet",
    ctrl: true,
    shift: false,
    tus: " ",
    kod: "Space",
    run: () => {
      // A modal dialog that must be finished stays on top. · Bitirilmesi gereken pencere üstte kalır.
      if (klavye.palet || !ustKatman()) {
        klavye.komutKapat();
        klavye.bekleyenTemizle();
        klavye.palet = !klavye.palet;
      }
    },
  },
  {
    id: "liste",
    key: "Ctrl+B",
    context: "genel",
    herZaman: true,
    etiket: "klavye.kListe",
    ctrl: true,
    shift: false,
    tus: "b",
    run: () => {
      if (!ustKatman()) duzen.degistir();
    },
  },
  {
    id: "kisilerPaneli",
    key: "Ctrl+Shift+L",
    context: "genel",
    herZaman: true,
    etiket: "klavye.kKisiler",
    ctrl: true,
    shift: true,
    tus: "l",
    run: () => {
      if (!ustKatman()) kisilerPaneliDegistir();
    },
  },

  // Global when on · Açıkken genel
  {
    id: "mesajSonraki",
    key: "Ctrl+J",
    context: "genel",
    etiket: "klavye.kMesajSonraki",
    ctrl: true,
    shift: false,
    tus: "j",
    run: (tekrar = false) => hareketPlanla(paneldeMi() ? "panel" : "mesaj", sayacAl(), tekrar),
  },
  {
    id: "mesajOnceki",
    key: "Ctrl+K",
    context: "genel",
    etiket: "klavye.kMesajOnceki",
    ctrl: true,
    shift: false,
    tus: "k",
    run: (tekrar = false) => hareketPlanla(paneldeMi() ? "panel" : "mesaj", -sayacAl(), tekrar),
  },
  {
    id: "yarimAsagi",
    key: "Ctrl+D",
    context: "genel",
    etiket: "klavye.vYarimSayfa",
    ctrl: true,
    shift: false,
    tus: "d",
    run: (tekrar = false) => hareketPlanla("yarim", sayacAl(), tekrar),
  },
  {
    id: "yarimYukari",
    key: "Ctrl+U",
    context: "genel",
    etiket: "klavye.vYarimSayfa",
    ctrl: true,
    shift: false,
    tus: "u",
    run: (tekrar = false) => hareketPlanla("yarim", -sayacAl(), tekrar),
  },
  {
    id: "listeye",
    key: "Ctrl+H",
    context: "genel",
    etiket: "klavye.kSolaGec",
    ctrl: true,
    shift: false,
    tus: "h",
    run: (tekrar = false) => {
      if (!tekrar) solaGec();
    },
  },
  {
    id: "odaya",
    key: "Ctrl+L",
    context: "genel",
    etiket: "klavye.kSagaGec",
    ctrl: true,
    shift: false,
    tus: "l",
    run: (tekrar = false) => {
      if (!tekrar) sagaGec();
    },
  },
  {
    id: "sonrakiOda",
    key: "Ctrl+Shift+J",
    context: "genel",
    etiket: "klavye.kSonrakiOda",
    ctrl: true,
    shift: true,
    tus: "j",
    run: (tekrar = false) => hareketPlanla("oda", sayacAl(), tekrar, true),
  },
  {
    id: "oncekiOda",
    key: "Ctrl+Shift+K",
    context: "genel",
    etiket: "klavye.kOncekiOda",
    ctrl: true,
    shift: true,
    tus: "k",
    run: (tekrar = false) => hareketPlanla("oda", -sayacAl(), tekrar, true),
  },
  {
    id: "ara",
    key: "Ctrl+F",
    context: "genel",
    etiket: "klavye.kAra",
    ctrl: true,
    shift: false,
    tus: "f",
    run: (tekrar = false) => {
      if (!tekrar && klavye.oda && !odaSayfasi()) klavye.oda.ara(undefined, false);
    },
  },
  {
    id: "enYeni",
    key: "Ctrl+G",
    context: "genel",
    etiket: "klavye.kEnYeni",
    ctrl: true,
    shift: false,
    tus: "g",
    run: (tekrar = false) => {
      if (tekrar) return;
      hareketIptal();
      const oda = klavye.oda;
      if (!oda || odaSayfasi()) return;
      konumKaydet(oda.odaId, oda.enYeniId() ?? undefined);
      klavye.secimBirak();
      oda.enAlta();
    },
  },
  {
    id: "geriDon",
    key: "Ctrl+O",
    context: "genel",
    etiket: "klavye.kGeriDon",
    ctrl: true,
    shift: false,
    tus: "o",
    run: (tekrar = false) => {
      if (!tekrar) {
        hareketIptal();
        atlamadaGez(-1);
      }
    },
  },
  {
    id: "ileriGit",
    key: "Ctrl+I",
    context: "genel",
    etiket: "klavye.kIleriGit",
    ctrl: true,
    shift: false,
    tus: "i",
    run: (tekrar = false) => {
      if (!tekrar) {
        hareketIptal();
        atlamadaGez(1);
      }
    },
  },
  {
    id: "yardim",
    key: "Ctrl+/",
    context: "genel",
    etiket: "klavye.kYardim",
    ctrl: true,
    shift: false,
    tus: "/",
    shiftEsnek: true,
    run: (tekrar = false) => {
      if (!tekrar) klavye.yardim = true;
    },
  },
  {
    id: "secimBirak",
    key: "Esc",
    context: "genel",
    etiket: "klavye.kEsc",
    ctrl: false,
    shift: false,
    tus: "escape",
    run: () => klavye.secimBirak(),
  },

  // List side · Oda listesi
  {
    id: "listeSonraki",
    key: "Ctrl+J",
    context: "liste",
    etiket: "klavye.kListeSonraki",
    ctrl: true,
    shift: false,
    tus: "j",
    run: (tekrar = false) => hareketPlanla("liste", sayacAl(), tekrar),
  },
  {
    id: "listeOnceki",
    key: "Ctrl+K",
    context: "liste",
    etiket: "klavye.kListeOnceki",
    ctrl: true,
    shift: false,
    tus: "k",
    run: (tekrar = false) => hareketPlanla("liste", -sayacAl(), tekrar),
  },
  {
    id: "listeAc",
    key: "Enter",
    context: "liste",
    etiket: "klavye.kListeAc",
    ctrl: false,
    shift: false,
    tus: "enter",
    run: listeyiAc,
  },

  // Selected message actions · Seçili mesaj eylemleri
  {
    id: "yanitla",
    key: "Ctrl+R",
    vimKey: "r",
    context: "mesaj",
    etiket: "klavye.kYanit",
    ctrl: true,
    shift: false,
    tus: "r",
    uygun: (o) => gercekOlay(o),
    run: () =>
      mesajEylemi((o, oda) => {
        if (!gercekOlay(o)) return;
        void yazmaEylemi(() => {
          klavye.secimBirak();
          oda.yanitla(o);
        });
      }),
  },
  {
    id: "tepki",
    key: "Ctrl+T",
    vimKey: "+",
    context: "mesaj",
    etiket: "klavye.kTepki",
    ipucuEtiket: "klavye.iTepki",
    ctrl: true,
    shift: false,
    tus: "t",
    uygun: (o) => gercekOlay(o),
    run: () =>
      mesajEylemi((o, oda) => {
        if (!gercekOlay(o)) return;
        const [x, y] = satirKonumu();
        oda.tepki(o, x, y);
      }),
  },
  {
    id: "kopyala",
    key: "Ctrl+Y",
    vimKey: "y",
    context: "mesaj",
    etiket: "klavye.kKopya",
    ctrl: true,
    shift: false,
    tus: "y",
    uygun: (o) => !!o.metin,
    run: () =>
      mesajEylemi((o, oda) => {
        if (o.metin) oda.kopyala(o);
      }),
  },
  {
    id: "duzenle",
    key: "Ctrl+E",
    vimKey: "e",
    context: "mesaj",
    etiket: "klavye.kDuzenle",
    ctrl: true,
    shift: false,
    tus: "e",
    uygun: (o) => o.duzenlenebilir,
    run: () =>
      mesajEylemi((o, oda) => {
        if (!o.duzenlenebilir) return;
        void yazmaEylemi(() => {
          klavye.secimBirak();
          oda.duzenle(o);
        });
      }),
  },
  {
    id: "sabitle",
    vimKey: "p",
    key: "Ctrl+S",
    context: "mesaj",
    etiket: "klavye.kSabitle",
    ipucuEtiket: "klavye.iSabitle",
    ctrl: true,
    shift: false,
    tus: "s",
    uygun: (o, oda) => gercekOlay(o) && oda.sabitleyebilir(),
    run: () =>
      mesajEylemi((o, oda) => {
        if (gercekOlay(o) && oda.sabitleyebilir()) oda.sabitle(o);
      }),
  },
  {
    id: "ilet",
    vimKey: "f",
    key: "Ctrl+Shift+F",
    context: "mesaj",
    etiket: "klavye.kIlet",
    ctrl: true,
    shift: true,
    tus: "f",
    uygun: (o) => gercekOlay(o) && iletilebilir(o),
    run: () =>
      mesajEylemi((o, oda) => {
        if (gercekOlay(o) && iletilebilir(o)) oda.ilet(o);
      }),
  },
  {
    id: "profil",
    vimKey: "P",
    key: "Ctrl+P",
    context: "mesaj",
    etiket: "klavye.kProfil",
    ipucuEtiket: "klavye.iProfil",
    ctrl: true,
    shift: false,
    tus: "p",
    uygun: (o) => !!o.gonderen,
    run: () =>
      mesajEylemi((o, oda) => {
        if (o.gonderen) oda.profil(o);
      }),
  },
  {
    id: "sil",
    key: "Ctrl+Shift+D",
    vimKey: "dd",
    context: "mesaj",
    etiket: "klavye.kSil",
    ctrl: true,
    shift: true,
    tus: "d",
    uygun: (o) => o.silinebilir,
    run: () =>
      mesajEylemi((o, oda) => {
        if (o.silinebilir) oda.sil(o);
      }),
  },
  {
    id: "menu",
    vimKey: "m",
    key: "Ctrl+Enter",
    context: "mesaj",
    etiket: "klavye.kMenu",
    ipucuEtiket: "klavye.iMenu",
    ctrl: true,
    shift: false,
    tus: "enter",
    // Short-circuit `gercekOlay(o)` first so KisayolIpucu does not rebuild the full context menu on every j/k step.
    // Önce `gercekOlay(o)` kontrolü yap; KisayolIpucu her j/k adımında bütün bağlam menüsünü yeniden kurmasın.
    uygun: (o, oda) => gercekOlay(o) || oda.menuVar(o),
    run: () =>
      mesajEylemi((o, oda) => {
        if (!gercekOlay(o) && !oda.menuVar(o)) return;
        const [x, y] = satirKonumu();
        oda.menu(o, x, y);
        menuOdakla();
      }),
  },
];

// ---- Grouped shortcut catalogue for "?" help & KlavyeAyarlari · "?" yardımı ve KlavyeAyarlari için gruplu kısayol kataloğu ----
export const YARDIM_GRUPLARI: readonly { id: YardimGrubu; ad: Anahtar }[] = [
  { id: "her", ad: "klavye.grupHer" },
  { id: "ayar", ad: "klavye.grupAyar" },
  { id: "gezinme", ad: "klavye.grupGezinme" },
  { id: "mesajlar", ad: "klavye.grupMesajlar" },
  { id: "sohbetler", ad: "klavye.grupSohbetler" },
  { id: "komut", ad: "klavye.grupKomut" },
];

export const YARDIM_OGELERI: readonly YardimOgesi[] = [
  // Where you read and choose · Okuyup seçtiğin yerler
  { id: "v-jk", grup: "her", tuslar: [["j"], ["k"], ["↓"], ["↑"]], etiket: "klavye.vHareket", anahtarlar: "asagi yukari down up next prev" },
  { id: "v-yan", grup: "her", tuslar: [["h"], ["l"]], etiket: "klavye.vYan", anahtarlar: "left right menu sol sag" },
  { id: "v-panel", grup: "her", tuslar: [["H"], ["L"]], etiket: "klavye.vPanel", anahtarlar: "shift panel focus odak" },
  { id: "v-yap", grup: "her", tuslar: [["Enter"], ["o"]], etiket: "klavye.vYap", anahtarlar: "sec space open ac" },
  { id: "v-ggg", grup: "her", tuslar: [["g", "g"], ["G"]], etiket: "klavye.vBasaSona", anahtarlar: "bas son top bottom oldest newest gg G home end" },
  { id: "v-yarim", grup: "her", tuslar: [["Ctrl", "D"], ["Ctrl", "U"]], etiket: "klavye.vYarimSayfa", anahtarlar: "half page scroll kaydir space" },
  { id: "v-ara", grup: "her", tuslar: [["/"]], etiket: "klavye.vAra", anahtarlar: "search find bul oda" },
  { id: "g-yazma", grup: "her", tuslar: [["i"]], etiket: "klavye.vYazma", anahtarlar: "insert composer focus gi a" },
  { id: "g-esc", grup: "her", tuslar: [["Esc"]], etiket: "klavye.vEsc", anahtarlar: "escape normal mode exit cancel" },
  { id: "v-sayac", grup: "her", tuslar: [["5", "j"]], etiket: "klavye.vSayac", anahtarlar: "sayi onek count repeat 5j 3k" },
  { id: "g-yardim", grup: "her", tuslar: [["?"], ["Ctrl", "/"]], etiket: "klavye.vYardim", anahtarlar: "help shortcuts" },

  // Settings: the same steps, with Ctrl · Ayarlar: aynı adımlar, Ctrl ile
  { id: "a-jk", grup: "ayar", tuslar: [["Ctrl", "J"], ["Ctrl", "K"]], etiket: "klavye.aHareket", anahtarlar: "asagi yukari down up next prev ayar settings" },
  { id: "a-yan", grup: "ayar", tuslar: [["Ctrl", "H"], ["Ctrl", "L"]], etiket: "klavye.aYan", anahtarlar: "left right panel ayar settings sol sag" },
  { id: "a-yap", grup: "ayar", tuslar: [["Enter"]], etiket: "klavye.aYap", anahtarlar: "toggle ayar anahtar switch on off ac kapat space" },

  // Moving in a chat · Sohbette gezinme
  { id: "v-ilkyeni", grup: "gezinme", tuslar: [["u"]], etiket: "klavye.vIlkYeni", anahtarlar: "unread okunmamis yeni" },
  { id: "v-enyeni", grup: "gezinme", tuslar: [["Ctrl", "G"]], etiket: "klavye.kEnYeni", anahtarlar: "bottom latest" },
  { id: "v-gun", grup: "gezinme", tuslar: [["g", "j"], ["g", "k"]], etiket: "klavye.vGun", anahtarlar: "day gun tarih" },
  { id: "v-alinti", grup: "gezinme", tuslar: [["g", "r"]], etiket: "klavye.vAlinti", anahtarlar: "reply quote yanit alinti" },
  { id: "v-nn", grup: "gezinme", tuslar: [["n"], ["N"]], etiket: "klavye.vAraAdim", anahtarlar: "next prev match eslesme" },
  { id: "v-geri", grup: "gezinme", tuslar: [["Ctrl", "O"], ["Ctrl", "I"]], etiket: "klavye.kGeriDon", anahtarlar: "jump back forward atla ileri" },
  { id: "v-zzzt", grup: "gezinme", tuslar: [["z", "z"], ["z", "t"]], etiket: "klavye.vHizala", anahtarlar: "center top ortala ust zz zt zb" },
  { id: "v-tepe", grup: "gezinme", tuslar: [["K"], ["J"]], etiket: "klavye.vTepe", anahtarlar: "header composer baslik yazma" },
  { id: "v-yazarken", grup: "gezinme", tuslar: [["Ctrl", "J"], ["Ctrl", "K"]], etiket: "klavye.vYazarken", anahtarlar: "typing yazarken mesaj sec" },

  // Mesajlar · Messages
  { id: "m-ac", grup: "mesajlar", tuslar: [["o"], ["Enter"]], etiket: "klavye.vIcerikAc", anahtarlar: "open image file link resim dosya baglanti" },
  { id: "m-yanit", grup: "mesajlar", tuslar: [["r"], ["Ctrl", "R"]], etiket: "klavye.kYanit", anahtarlar: "reply" },
  { id: "m-kopya", grup: "mesajlar", tuslar: [["y"], ["Ctrl", "Y"]], etiket: "klavye.vKopyala", anahtarlar: "yank copy pano clipboard" },
  { id: "m-duzenle", grup: "mesajlar", tuslar: [["e"], ["Ctrl", "E"]], etiket: "klavye.vDuzenle", anahtarlar: "edit" },
  { id: "m-sil", grup: "mesajlar", tuslar: [["d", "d"], ["Ctrl", "Shift", "D"]], etiket: "klavye.vSilOnay", anahtarlar: "delete remove onay dd" },
  { id: "m-tepki", grup: "mesajlar", tuslar: [["+"], ["Ctrl", "T"]], etiket: "klavye.kTepki", anahtarlar: "react emoji" },
  { id: "m-sabitle", grup: "mesajlar", tuslar: [["p"], ["Ctrl", "S"]], etiket: "klavye.kSabitle", anahtarlar: "pin" },
  { id: "m-ilet", grup: "mesajlar", tuslar: [["f"], ["Ctrl", "Shift", "F"]], etiket: "klavye.kIlet", anahtarlar: "forward" },
  { id: "m-profil", grup: "mesajlar", tuslar: [["P"], ["Ctrl", "P"]], etiket: "klavye.kProfil", anahtarlar: "sender profile user" },
  { id: "m-menu", grup: "mesajlar", tuslar: [["m"], ["Ctrl", "Enter"]], etiket: "klavye.kMenu", anahtarlar: "context actions" },

  // Sohbetler · Chats
  { id: "s-palet", grup: "sohbetler", herZaman: true, tuslar: [["Ctrl", "Space"]], etiket: "klavye.kPalet", anahtarlar: "palette quick switch oda" },
  { id: "s-liste", grup: "sohbetler", herZaman: true, tuslar: [["Ctrl", "B"]], etiket: "klavye.kListe", anahtarlar: "sidebar panel toggle" },
  { id: "s-kisiler", grup: "sohbetler", herZaman: true, tuslar: [["Ctrl", "Shift", "L"]], etiket: "klavye.kKisiler", anahtarlar: "people members panel kisiler uyeler" },
  { id: "s-sonraki", grup: "sohbetler", tuslar: [["g", "t"], ["Ctrl", "Shift", "J"]], etiket: "klavye.kSonrakiOda", anahtarlar: "next chat tab gt" },
  { id: "s-onceki", grup: "sohbetler", tuslar: [["g", "T"], ["Ctrl", "Shift", "K"]], etiket: "klavye.kOncekiOda", anahtarlar: "prev chat tab gT" },
  { id: "s-okunmamis", grup: "sohbetler", tuslar: [["g", "u"]], etiket: "klavye.vOkunmamis", anahtarlar: "unread next okunmamis" },
  { id: "s-odak", grup: "sohbetler", tuslar: [["Ctrl", "H"]], etiket: "klavye.kSolaGec", anahtarlar: "list focus room panel left" },
  { id: "s-saga", grup: "sohbetler", tuslar: [["Ctrl", "L"]], etiket: "klavye.kSagaGec", anahtarlar: "room people panel focus right kisiler" },

  // Komut satırı · Command line
  { id: "c-ac", grup: "komut", tuslar: [[":"]], etiket: "klavye.vKomutAc", anahtarlar: "command ex colon" },
  { id: "c-q", grup: "komut", tuslar: [[":q"]], etiket: "klavye.vKomutQ", anahtarlar: "close quit kapat" },
  { id: "c-ayar", grup: "komut", tuslar: [[":ayarlar"]], etiket: "klavye.vKomutAyarlar", anahtarlar: "settings preferences" },
  { id: "c-yeni", grup: "komut", tuslar: [[":yeni"]], etiket: "klavye.vKomutYeni", anahtarlar: "new chat sohbet" },
  { id: "c-ara", grup: "komut", tuslar: [[":ara metin"]], etiket: "klavye.vKomutAra", anahtarlar: "search query" },
  { id: "c-sustur", grup: "komut", tuslar: [[":sustur"]], etiket: "klavye.vKomutSustur", anahtarlar: "mute sessiz" },
  { id: "c-tema", grup: "komut", tuslar: [[":tema koyu"]], etiket: "klavye.vKomutTema", anahtarlar: "theme dark light acik" },
  { id: "c-kisiler", grup: "komut", tuslar: [[":kisiler"]], etiket: "klavye.kKisiler", anahtarlar: "people members" },
  { id: "c-yardim", grup: "komut", tuslar: [[":yardim"]], etiket: "klavye.vKomutYardim", anahtarlar: "help" },
];

/** Commands usable for a given selected message (drives the hint strip from the single table). · Seçili mesaj için kullanılabilir komutlar (ipucu şeridini tek tablodan sürer). */
export function mesajKomutlari(oge: ZamanOgesi): Komut[] {
  const oda = klavye.oda;
  if (!oda) return [];
  return KOMUTLAR.filter((k) => k.context === "mesaj" && (!k.uygun || k.uygun(oge, oda)));
}

function tusEslesir(k: Komut, e: KeyboardEvent): boolean {
  const ozel = kisayollar.tuslar[k.id];
  if (ozel) return komboUyar(ozel, e);
  // The person's own shortcut takes a key away from the command that had it · Kişinin kendi kısayolu, tuşu eski sahibinden alır
  if (e.altKey || kisayollar.ozelMi(e)) return false;
  if (e.ctrlKey !== k.ctrl) return false;
  if (!k.shiftEsnek && e.shiftKey !== k.shift) return false;
  if (k.kod && e.code === k.kod) return true;
  return e.key.toLowerCase() === k.tus;
}

function komutBul(e: KeyboardEvent, baglam: KomutBaglami, herZaman = false): Komut | undefined {
  return KOMUTLAR.find((k) => Boolean(k.herZaman) === herZaman && k.context === baglam && tusEslesir(k, e));
}

const DEGISKEN_TUSLAR = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "AltGraph", "Dead"]);

/** Handles Normal-mode Vim keys (never called while focus is in any text field). · Normal kip Vim tuşlarını işler (odak herhangi bir metin alanındayken asla çağrılmaz). */
function normalTus(e: KeyboardEvent, listede: boolean): boolean {
  if (DEGISKEN_TUSLAR.has(e.key)) return false;

  // Pending two-key sequences (g…, d…, z…) · Bekleyen iki tuşlu diziler (g…, d…, z…)
  if (klavye.bekleyen) {
    if (e.repeat) {
      e.preventDefault();
      return true;
    }
    const lider = klavye.bekleyen;
    const sayacStr = klavye.sayac;
    const n = Math.max(1, parseInt(sayacStr, 10) || 1);
    klavye.bekleyenTemizle();

    if (lider === "g") {
      if (e.key === "g") {
        e.preventDefault();
        basaGit(sayacStr ? n : null);
        return true;
      }
      if (e.key === "t") {
        e.preventDefault();
        odaDegistir(n, false);
        return true;
      }
      if (e.key === "T") {
        e.preventDefault();
        odaDegistir(-n, false);
        return true;
      }
      if (e.key === "i") {
        e.preventDefault();
        void yazmayaGec();
        return true;
      }
      if (e.key === "u") {
        e.preventDefault();
        okunmamisaGec();
        return true;
      }
      if (e.key === "r") {
        e.preventDefault();
        mesajEylemi((o) => mesajaAtla(o.yanit?.olayId));
        return true;
      }
      if (e.key === "j" || e.key === "k") {
        e.preventDefault();
        gunAtla(e.key === "j" ? n : -n);
        return true;
      }
      return true;
    }
    if (lider === "d") {
      if (e.key === "d") {
        e.preventDefault();
        mesajEylemi((o, oda) => {
          if (o.silinebilir) oda.sil(o);
        });
      }
      return true;
    }
    if (lider === "z") {
      if (e.key === "z") {
        e.preventDefault();
        satiriHizala("orta");
      } else if (e.key === "t") {
        e.preventDefault();
        satiriHizala("ust");
      } else if (e.key === "b") {
        e.preventDefault();
        satiriHizala("alt");
      }
      return true;
    }
  }

  // Count prefix digits (1-9 start, 0 continues) · Sayı öneki rakamları (1-9 başlatır, 0 sürdürür)
  if (/^[1-9]$/.test(e.key) || (e.key === "0" && klavye.sayac.length > 0)) {
    e.preventDefault();
    if (!e.repeat && klavye.sayac.length < 3) klavye.sayac += e.key;
    return true;
  }

  // Leader starters · İki tuşlu önek başlatıcıları
  if (e.key === "g" || e.key === "d" || e.key === "z") {
    e.preventDefault();
    if (!e.repeat) klavye.bekleyen = e.key;
    return true;
  }

  const sayacStr = klavye.sayac;
  const n = Math.max(1, parseInt(sayacStr, 10) || 1);

  // With a button focused, Enter, Space and the arrows belong to it. · Bir düğme odaktayken Enter, boşluk ve oklar onundur.
  const odakBos = !document.activeElement || document.activeElement === document.body;
  // Messages are meant when nothing else holds the focus in an open room · Açık odada odak başka yerde değilse mesajlar kastedilir
  const mesajda = !!klavye.oda && !odaSayfasi() && !ayarAcik() && odakBos;
  const eylem = (id: string) => {
    e.preventDefault();
    klavye.bekleyenTemizle();
    if (!e.repeat) KOMUTLAR.find((k) => k.id === id)?.run(false);
    return true;
  };

  // On another page the chat behind it must not react · Başka bir sayfadayken arkadaki sohbet kıpırdamamalı
  if ("unNmpPfyre+".includes(e.key) && (ayarAcik() || odaSayfasi())) {
    klavye.bekleyenTemizle();
    return false;
  }

  switch (e.key) {
    case "ArrowDown":
    case "ArrowUp":
      if (!listede && !paneldeMi() && !odakBos) return false;
      e.preventDefault();
      klavye.bekleyenTemizle();
      if (!mesajda && durakOynat(e.key === "ArrowDown" ? "j" : "k", n)) return true;
      hareketPlanla(paneldeMi() ? "panel" : listede ? "liste" : "mesaj", e.key === "ArrowDown" ? n : -n, e.repeat);
      return true;
    case "PageDown":
    case "PageUp":
      e.preventDefault();
      klavye.bekleyenTemizle();
      hareketPlanla("yarim", (e.key === "PageDown" ? 2 : -2) * n, e.repeat);
      return true;
    case " ":
      if (!odakBos) return false;
      e.preventDefault();
      klavye.bekleyenTemizle();
      hareketPlanla("yarim", e.shiftKey ? -n : n, e.repeat);
      return true;
    case "Home":
    case "End":
      e.preventDefault();
      klavye.bekleyenTemizle();
      if (!e.repeat) (e.key === "Home" ? basaGit : sonaGit)(null);
      return true;
    case "H":
    case "J":
    case "K":
    case "L":
      e.preventDefault();
      klavye.bekleyenTemizle();
      if (!e.repeat) paneleGec(e.key.toLowerCase() as Yon);
      return true;
    case "h":
    case "l":
      e.preventDefault();
      klavye.bekleyenTemizle();
      hareketBosalt();
      durakOynat(e.key, n);
      return true;
    case "u":
      e.preventDefault();
      klavye.bekleyenTemizle();
      if (!e.repeat && !listede) mesajaAtla(klavye.oda?.ilkYeniId());
      return true;
    case "Enter":
    case "o":
      if (e.key === "Enter" && !odakBos) return false;
      e.preventDefault();
      klavye.bekleyenTemizle();
      if (e.repeat) return true;
      if (listede && listeSatiriMi(document.activeElement)) listeyiAc();
      else if (!mesajda) (document.activeElement as HTMLElement | null)?.click();
      else icerigiAc();
      return true;
    case "p":
      return eylem("sabitle");
    case "f":
      return eylem("ilet");
    case "P":
      return eylem("profil");
    case "m":
      return eylem("menu");
    case "j":
      e.preventDefault();
      klavye.bekleyenTemizle();
      if (!mesajda && durakOynat("j", n)) return true;
      hareketPlanla("mesaj", n, e.repeat);
      return true;
    case "k":
      e.preventDefault();
      klavye.bekleyenTemizle();
      if (!mesajda && durakOynat("k", n)) return true;
      hareketPlanla("mesaj", -n, e.repeat);
      return true;
    case "G":
      e.preventDefault();
      if (e.repeat) return true;
      klavye.bekleyenTemizle();
      sonaGit(sayacStr ? n : null);
      return true;
    case "/": {
      e.preventDefault();
      if (e.repeat) return true;
      klavye.bekleyenTemizle();
      const panel = durakBolgesi();
      if (panel) alanaGec(panel, true) || bolgeler().some((b) => b.el !== panel && b.ad !== "oda" && alanaGec(b.el, true));
      else if (klavye.oda && !odaSayfasi()) {
        klavye.oda.ara(undefined, true);
      }
      return true;
    }
    case "n":
      e.preventDefault();
      klavye.bekleyenTemizle();
      hareketPlanla("arama", -n, e.repeat);
      return true;
    case "N":
      e.preventDefault();
      klavye.bekleyenTemizle();
      hareketPlanla("arama", n, e.repeat);
      return true;
    case ":":
      e.preventDefault();
      if (e.repeat) return true;
      klavye.komutAc();
      return true;
    case "?":
      e.preventDefault();
      if (e.repeat) return true;
      klavye.bekleyenTemizle();
      klavye.yardim = true;
      return true;
    case "i":
    case "a":
      e.preventDefault();
      if (e.repeat) return true;
      klavye.bekleyenTemizle();
      if (ayarAcik() || odaSayfasi()) {
        const kap = durakBolgesi();
        if (kap) alanaGec(kap);
      } else void yazmayaGec();
      return true;
    case "y":
      e.preventDefault();
      if (e.repeat) return true;
      klavye.bekleyenTemizle();
      mesajEylemi((o, oda) => {
        if (o.metin) oda.kopyala(o);
      });
      return true;
    case "r":
      e.preventDefault();
      if (e.repeat) return true;
      klavye.bekleyenTemizle();
      mesajEylemi((o, oda) => {
        if (!gercekOlay(o)) return;
        void yazmaEylemi(() => {
          klavye.secimBirak();
          oda.yanitla(o);
        });
      });
      return true;
    case "e":
      e.preventDefault();
      if (e.repeat) return true;
      klavye.bekleyenTemizle();
      mesajEylemi((o, oda) => {
        if (!o.duzenlenebilir) return;
        void yazmaEylemi(() => {
          klavye.secimBirak();
          oda.duzenle(o);
        });
      });
      return true;
    case "+":
      e.preventDefault();
      if (e.repeat) return true;
      klavye.bekleyenTemizle();
      mesajEylemi((o, oda) => {
        if (!gercekOlay(o)) return;
        const [x, y] = satirKonumu();
        oda.tepki(o, x, y);
      });
      return true;
    default:
      if (klavye.sayac) klavye.bekleyenTemizle();
      return false;
  }
}

function tus(e: KeyboardEvent) {
  if (!oturum.ben || e.defaultPrevented || e.isComposing) return;
  // Never intercept Alt / Meta / AltGr combos (e.g. Turkish layout @, [, ], {, }). · Alt / Meta / AltGr bileşimlerini asla yakalama (örn. Türkçe düzende @, [, ], {, }).
  // Alt only for shortcuts from the settings file. · Alt yalnızca ayar dosyasındaki kısayollar için.
  const ozel = kisayollar.ozelMi(e);
  if ((e.altKey && !ozel) || e.metaKey || e.getModifierState("AltGraph")) return;

  // 1. Always-active commands: Ctrl+Space and Ctrl+B. · Her zaman etkin komutlar: Ctrl+Space ve Ctrl+B.
  const her = komutBul(e, "genel", true);
  if (her) {
    if (ustKatman() && !(her.id === "palet" && klavye.palet)) return;
    e.preventDefault();
    if (!e.repeat) her.run(false);
    return;
  }

  // 2. Everything else requires the setting to be on. · Geri kalan her şey ayarın açık olmasını ister.
  if (!tercihler.d.ctrlKisayol) return;

  // 3. Command line owns its own typing; only Esc closes it here as a fallback. · Komut satırı kendi yazımını yönetir; burada yalnızca yedek Esc kapatır.
  if (klavye.komutAcik) {
    if (e.key === "Escape") {
      e.preventDefault();
      klavye.komutKapat();
    }
    return;
  }

  // 4. An open dialog / menu stays in charge; h j k l only stand in for its arrow keys. · Açık pencere / menü kendi işini yönetir; h j k l yalnızca onun ok tuşlarının yerine geçer.
  const katman = ustKatman();
  if (katman) return katmandaTus(e, katman);

  // 5. Esc: leave composer into Normal mode → cancel pending count/leader → close in-room search → clear selection → fall through to gezinme.
  //    Esc: yazma alanından Normal kipe çık → bekleyen sayı/öneki iptal et → oda içi aramayı kapat → seçimi bırak → gezinme'ye devret.
  if (e.key === "Escape" && !e.ctrlKey && !e.shiftKey) {
    hareketIptal();
    const aktif = document.activeElement;
    if (aktif instanceof HTMLElement && aktif.matches(".oda .yazma textarea") && !document.getElementById("bahis-listesi")) {
      e.preventDefault();
      aktif.blur();
      klavye.bekleyenTemizle();
      return;
    }
    // In a settings field too, Esc first ends the typing; the page closes with the next one · Ayarlardaki alanda da Esc önce yazmayı bitirir; sayfa bir sonrakinde kapanır
    if (metinAlani(aktif) && aktif.closest(".ayar-paneli, .oda .ekran")) {
      e.preventDefault();
      const kap = durakBolgesi();
      if (!kap || !odakla(komsuDurak(kap, aktif, "j") ?? komsuDurak(kap, aktif, "k"))) aktif.blur();
      return;
    }
    if (klavye.bekleyen || klavye.sayac) {
      e.preventDefault();
      klavye.bekleyenTemizle();
      return;
    }
    if (paneldeMi()) {
      const aktif = document.activeElement;
      if (aktif instanceof HTMLInputElement && aktif.value) return;
      e.preventDefault();
      duzen.kisilerKapat();
      void yazmayaGec();
      return;
    }
    if (klavye.oda?.aramaAcik() && !odaSayfasi()) {
      e.preventDefault();
      klavye.oda.aramaKapat();
      return;
    }
    if (klavye.seciliId && !odaSayfasi() && !duzen.cekmece && !acilirAcik() && !document.getElementById("bahis-listesi")) {
      e.preventDefault();
      klavye.secimBirak();
    }
    return;
  }

  // Keep @mention autocomplete in YazmaAlani in charge while it is open. · YazmaAlani'ndaki @bahsetme listesi açıkken önceliği onda tut.
  const bahisAcik = !!document.getElementById("bahis-listesi");
  const listede = listedeMi();

  // Settings: no letters without Ctrl; the named keys (arrows, Enter, Home…) stay · Ayarlar: Ctrl'süz harf yok; adlı tuşlar (oklar, Enter, Home…) kalır
  const ayarda = ayarlarda();
  if (ayarda && !ozel && !e.ctrlKey && e.key.length === 1 && e.key !== " ") return klavye.bekleyenTemizle();
  if (ayarda && !ozel && e.ctrlKey && ayarTusu(e)) return;

  // 6. List context (when list side has focus): Ctrl+J/K and Enter. · Liste bağlamı (liste tarafı odaktayken): Ctrl+J/K ve Enter.
  if (listede) {
    const k = komutBul(e, "liste");
    if (k) {
      if (k.id === "listeAc" && !listeSatiriMi(document.activeElement)) return;
      e.preventDefault();
      if (k.id === "listeAc" && e.repeat) return;
      k.run(e.repeat);
      return;
    }
  }

  // 7. Non-Ctrl keys: NEVER eat characters while focus is in any text field; in Normal mode run Vim motions/actions.
  //    Ctrl'siz tuşlar: odak herhangi bir metin alanındayken ASLA karakter yeme; Normal kipte Vim hareket/eylemlerini çalıştır.
  if (!e.ctrlKey && !ozel) {
    if (metinAlani(document.activeElement)) return;
    if (bahisAcik || acilirAcik()) return;
    normalTus(e, listede);
    return;
  }

  // 8. Modeless Ctrl shortcuts (work both in Normal mode and while typing in the composer). · Kipsiz Ctrl kısayolları (hem Normal kipte hem yazarken çalışır).
  const genel = komutBul(e, "genel");
  if (genel) {
    e.preventDefault();
    if (!bahisAcik) genel.run(e.repeat);
    return;
  }
  const mesaj = komutBul(e, "mesaj");
  if (mesaj) {
    // Prevent browser defaults (Print, Reload, Save, etc.) while the feature is on, even without a selection.
    // Özellik açıkken seçim olmasa da tarayıcı varsayılanlarını (Yazdır, Yenile, Kaydet vb.) engelle.
    e.preventDefault();
    if (!bahisAcik && !ayarda && !e.repeat) mesaj.run(false);
  }
}

export function klavyeBaslat(): () => void {
  const durumBilesen = mount(KlavyeDurum, { target: document.body });

  let kare = 0;
  const durumuYenile = () => {
    kare = 0;
    const el = document.activeElement;
    klavye.odakAramada = !!el?.closest(".oda .cubuk");
    klavye.odakMetinde = metinAlani(el);
    klavye.katmanAcik = !!ustKatman() || acilirAcik() || !!document.getElementById("bahis-listesi");
    if ((klavye.odakMetinde && !klavye.komutAcik) || klavye.katmanAcik) klavye.bekleyenTemizle();
  };
  const planla = () => {
    if (!kare) kare = requestAnimationFrame(durumuYenile);
  };
  const odakDegisti = () => {
    const el = document.activeElement;
    const aramada = !!el?.closest(".oda .cubuk");
    const metinde = metinAlani(el);
    if (klavye.odakAramada !== aramada) klavye.odakAramada = aramada;
    if (klavye.odakMetinde !== metinde) klavye.odakMetinde = metinde;
    if (metinde && !klavye.komutAcik) klavye.bekleyenTemizle();
    // Do not call planla() here: moving focus between chat-list rows via j/k does not open/close overlays,
    // and running ustKatman() on every focusin forced synchronous layout during key repeat.
    // Burada planla() çağırma: j/k ile sohbet satırları arasında odak taşımak katman açıp kapatmaz;
    // her focusin'de ustKatman() çalıştırmak tuş tekrarında eşzamanlı düzen okumasına yol açıyordu.
  };
  const odakCikti = () => queueMicrotask(odakDegisti);
  const tiklama = () => {
    kaydirmaDurdur();
    if (klavye.bekleyen || klavye.sayac) klavye.bekleyenTemizle();
    planla();
  };

  // Track overlay / popover changes so the mode pill hides behind menus and dialogs. · Kip hapı menü ve pencerelerin altında gizlensin diye katman değişimlerini izle.
  const katmanSecici = '[role="menu"], [role="dialog"], [role="alertdialog"], .acilir, #bahis-listesi';
  const ilgiliDugum = (d: Node) => {
    if (d.nodeType !== 1) return false;
    const el = d as Element;
    if (el.matches(katmanSecici)) return true;
    return el.childElementCount > 0 && el.querySelector(katmanSecici) !== null;
  };
  const gozlemci = new MutationObserver((kayitlar) => {
    for (let i = 0; i < kayitlar.length; i++) {
      const k = kayitlar[i];
      if (k.type === "attributes") {
        const el = k.target;
        if (el instanceof Element) {
          // Fast reject unrelated class toggles (e.g. `secili` during j/k) before running full selector matching.
          // j/k sırasında ilgisiz sınıf değişimlerini (`secili`) tam seçici eşlemesinden önce hızla ele.
          if (k.attributeName === "class") {
            if (el.classList.contains("acilir")) return planla();
          } else if (el.matches(katmanSecici)) {
            return planla();
          }
        }
        continue;
      }
      for (let j = 0; j < k.addedNodes.length; j++) {
        if (ilgiliDugum(k.addedNodes[j])) return planla();
      }
      for (let j = 0; j < k.removedNodes.length; j++) {
        if (ilgiliDugum(k.removedNodes[j])) return planla();
      }
    }
  });
  gozlemci.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "inert", "role"] });

  window.addEventListener("keydown", tus);
  window.addEventListener("focusin", odakDegisti, true);
  // A focused field that is taken out of the page sends no focusout: after each key, look where the focus really is.
  // Sayfadan çıkarılan odaklı alan focusout göndermez: her tuştan sonra odağın gerçekten nerede olduğuna bakılır.
  const tustanSonra = (e: KeyboardEvent) => {
    if (!e.repeat) requestAnimationFrame(odakDegisti);
  };
  window.addEventListener("keydown", tustanSonra, true);
  window.addEventListener("focusout", odakCikti, true);
  window.addEventListener("pointerdown", tiklama, true);
  // The wheel takes over from a glide · Tekerlek süzülmeyi devralır
  window.addEventListener("wheel", kaydirmaDurdur, { capture: true, passive: true });
  durumuYenile();

  const bitir = $effect.root(() => {
    $effect(() => {
      const id = gezinme.acikOdaId;
      // Untracked: reading the selection here would clear it the moment it is made. · İzlenmeden: seçimi burada okumak onu yapıldığı an silerdi.
      untrack(() => {
        hareketIptal();
        klavye.secimBirak();
        klavye.bekleyenTemizle();
      });
      if (!id) return;
      klavye.ziyaret = [id, ...klavye.ziyaret.filter((x) => x !== id)].slice(0, 30);
      try {
        localStorage.setItem(ZIYARET, JSON.stringify(klavye.ziyaret));
      } catch {
        /* storage blocked: kept for this run · depolama engelli: bu çalışma için tutulur */
      }
    });
    $effect(() => {
      if (!tercihler.d.ctrlKisayol) {
        hareketIptal();
        klavye.secimBirak();
        klavye.bekleyenTemizle();
        klavye.komutKapat();
      }
    });
  });
  return () => {
    hareketIptal();
    cancelAnimationFrame(kare);
    gozlemci.disconnect();
    window.removeEventListener("keydown", tus);
    window.removeEventListener("focusin", odakDegisti, true);
    window.removeEventListener("keydown", tustanSonra, true);
    window.removeEventListener("focusout", odakCikti, true);
    window.removeEventListener("pointerdown", tiklama, true);
    window.removeEventListener("wheel", kaydirmaDurdur, true);
    bitir();
    void unmount(durumBilesen);
  };
}
