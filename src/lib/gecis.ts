// Screen transition for the room (and Ben sub-pages): the whole page slides in from the right edge, going back is the reverse (the page
// underneath moves 25% with it, see App). Duration and curve come from CSS tokens, so "reduced motion" (0ms) turns it off by itself.
// Oda (ve Ben alt sayfaları) için ekran geçişi: sayfanın tamamı sağ kenardan kayarak girer, geri dönüş tersidir (alttaki sayfa onunla %25
// kayar, bkz. App). Süre ve eğri CSS değişkenlerinden gelir; "azaltılmış hareket" (0ms) kendiliğinden kapatır.

import { egri as egriOku, sureMs } from "./hareket";

/** Set when a swipe already moved the page out: the closing transition must not play a second time. · Kaydırma sayfayı zaten çıkardıysa kurulur: kapanış geçişi ikinci kez oynamasın. */
let cikisAtla = false;
export function cikisiAtla() {
  cikisAtla = true;
  setTimeout(() => (cikisAtla = false), 100);
}

/**
 * Run a compositor-only WAAPI animation and promote `will-change` strictly for its lifetime so idle elements hold no GPU layers.
 * Yalnızca birleştiricide çalışan bir WAAPI animasyonu oynatır; `will-change` yalnızca animasyon süresince tutulur, boşta GPU katmanı bırakmaz.
 */
/**
 * The last animation started on each element. When a closing page is reopened mid-way (fast open/close clicks), Svelte keeps the same node
 * and plays the intro on it; the old outro is `fill: forwards`, so once the intro ended it took over again and left the page stuck
 * half off-screen. Every new animation therefore cancels the previous one on that node.
 * Her öğede başlatılan son animasyon. Kapanan bir sayfa yarı yolda yeniden açılınca (hızlı aç/kapa tıklamaları) Svelte aynı düğümü tutup
 * girişi onun üzerinde oynatır; eski çıkış `fill: forwards` olduğu için giriş bitince yeniden geçerli oluyor ve sayfayı ekranın yarı
 * dışında takılı bırakıyordu. Bu yüzden her yeni animasyon o düğümdeki öncekini iptal eder.
 */
const sonAnimasyon = new WeakMap<Element, Animation>();

export function waapiOynat(node: Element, kareler: Keyframe[], secenek: KeyframeAnimationOptions, ipucu: string) {
  const el = node as HTMLElement;
  sonAnimasyon.get(node)?.cancel();
  el.style.willChange = ipucu;
  // Only the latest animation may drop the hint: a cancelled one's event arrives after the new one has started.
  // İpucunu yalnızca en son animasyon kaldırabilir: iptal edilenin olayı yenisi başladıktan sonra gelir.
  const temizle = () => {
    if (sonAnimasyon.get(node) !== a) return;
    if (el.style.willChange === ipucu) el.style.removeProperty("will-change");
  };
  const a = node.animate(kareler, secenek);
  sonAnimasyon.set(node, a);
  a.onfinish = temizle;
  a.oncancel = temizle;
}

function kay(giris: boolean) {
  return (node: Element) => {
    const sure = !giris && cikisAtla ? 0 : sureMs("--sure-ekran");
    const egri = egriOku("--egri-ac");
    if (sure > 0) {
      const uzak = { transform: "translate3d(100%, 0, 0)" };
      const yakin = { transform: "translate3d(0, 0, 0)" };
      // transform only: no layout work, 60 fps · yalnızca transform: düzen hesabı yok, 60 fps
      waapiOynat(node, giris ? [uzak, yakin] : [yakin, uzak], { duration: sure, easing: egri, fill: giris ? "backwards" : "forwards" }, "transform");
    }
    // Tell Svelte how long to keep the node alive · Svelte'e düğümü ne kadar canlı tutacağını bildir
    return { duration: sure };
  };
}
export const kayGir = kay(true);
export const kayCik = kay(false);

/**
 * Bottom sheet: rises from the bottom (280ms, soft landing) and sinks again; the scrim fades 0 → 50%.
 * Alt sayfa: alttan çıkar (280ms, yumuşak iniş) ve geri iner; perde 0 → %50 solar.
 */
function sayfa(giris: boolean) {
  return (node: Element) => {
    const sure = sureMs("--sure-sayfa");
    const egri = egriOku(giris ? "--egri-sayfa" : "--egri-giris");
    if (sure > 0) {
      const asagi = { transform: "translate3d(0, 100%, 0)" };
      const yukari = { transform: "translate3d(0, 0, 0)" };
      waapiOynat(node, giris ? [asagi, yukari] : [yukari, asagi], { duration: giris ? sure : sure * 0.65, easing: egri, fill: giris ? "backwards" : "forwards" }, "transform");
    }
    return { duration: giris ? sure : sure * 0.65 };
  };
}
export const sayfaGir = sayfa(true);
export const sayfaCik = sayfa(false);

/** Plain fade with a token duration (scrims, dialogs) · Süresi değişkenden gelen düz solma (perdeler, pencereler) */
function sol(giris: boolean, sureAdi: string) {
  return (node: Element) => {
    const sure = sureMs(sureAdi);
    if (sure > 0) waapiOynat(node, giris ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], { duration: sure, easing: "linear", fill: giris ? "backwards" : "forwards" }, "opacity");
    return { duration: sure };
  };
}
export const perdeGir = sol(true, "--sure-orta");
export const perdeCik = sol(false, "--sure-cikis");

/** Snackbar: rises and grows from the bottom edge; closing fades. · Snackbar: alt kenardan yükselip büyür; kapanırken solar. */
export function bildirimGir(node: Element) {
  const sure = sureMs("--sure-bildirim") * 1.4;
  if (sure > 0) waapiOynat(node, [{ transform: "translate3d(0, 24px, 0) scale(.92)", opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: "none", opacity: 1 }], { duration: sure, easing: egriOku("--egri-vurgulu"), fill: "backwards" }, "transform, opacity");
  return { duration: sure };
}
export function bildirimCik(node: Element) {
  const sure = sureMs("--sure-bildirim-cik");
  if (sure > 0) waapiOynat(node, [{ opacity: 1 }, { opacity: 0 }], { duration: sure, easing: "linear", fill: "forwards" }, "opacity");
  return { duration: sure };
}

/** Banner tucked under the open room's header card: it must not slide down THROUGH that card (it used to start 130% higher, over
 *  the header), so it only fades in while dropping a few pixels into its place.
 *  Açık odanın başlık kartının altına yerleşen şerit: o kartın İÇİNDEN geçerek inmemeli (eskiden %130 yukarıdan, başlığın üstünden
 *  başlıyordu); bu yüzden yalnızca birkaç piksel inerek yerinde belirir. */
export function ustGirOdada(node: Element) {
  const sure = sureMs("--sure-orta");
  const solsun = camlar(node).length ? {} : { opacity: 0 };
  if (sure > 0) waapiOynat(node, [{ transform: "translate3d(0, -10px, 0)", ...solsun }, { transform: "none", ...(solsun.opacity === 0 && { opacity: 1 }) }], { duration: sure, easing: egriOku("--egri-ac"), fill: "backwards" }, "transform, opacity");
  return { duration: sure };
}

/** Switching the side rail section (Sohbetler / Alanlar / Keşfet / Ben): the new list rises a touch and fades in, so the change reads
 *  as one motion instead of a hard cut. Enter only: the old section is already gone, nothing is drawn twice.
 *  Yan ray bölümü değişimi (Sohbetler / Alanlar / Keşfet / Ben): yeni liste hafifçe yükselip belirir; değişim sert bir kesme yerine tek
 *  hareket gibi okunur. Yalnızca giriş: eski bölüm zaten gitmiştir, hiçbir şey iki kez çizilmez. */
// 0.01, not 0: fully transparent is a state WebKit passes on to everything inside, so a chat list of 140 rows was restyled for 25 ms at the very
// first frame of its own entrance; nobody can see the difference. · 0 değil 0.01: tam saydamlık, WebKit'in içerideki her şeye geçirdiği bir
// durumdur; 140 satırlık sohbet listesi, kendi girişinin ilk karesinde 25 ms yeniden stilleniyordu. Farkı göz göremez.
export function sekmeGir(node: Element) {
  const sure = sureMs("--sure-orta");
  if (sure > 0) waapiOynat(node, [{ transform: "translate3d(0, 8px, 0)", opacity: 0.01 }, { transform: "none", opacity: 1 }], { duration: sure, easing: egriOku("--egri-ac"), fill: "backwards" }, "transform, opacity");
  return { duration: sure };
}

/** In-app message banner: drops from behind the top edge with a soft spring and goes back up. · Uygulama içi mesaj şeridi: üst kenarın arkasından yumuşak yayla iner, yukarı geri çıkar. */
export function ustGir(node: Element) {
  const sure = sureMs("--sure-sayfa");
  if (sure > 0) waapiOynat(node, [{ transform: "translate3d(0, -130%, 0)" }, { transform: "none" }], { duration: sure, easing: egriOku("--egri-sayfa"), fill: "backwards" }, "transform");
  return { duration: sure };
}
export function ustCik(node: Element) {
  const sure = sureMs("--sure-orta") * 1.2;
  if (sure > 0) {
    // Starts where the finger left it; skip reading style when reduced motion zeroes duration. · Parmağın bıraktığı yerden başlar; azaltılmış harekette stil okumasını atlar.
    const bas = getComputedStyle(node).transform;
    waapiOynat(node, [{ transform: bas === "none" ? "translate3d(0, 0, 0)" : bas }, { transform: "translate3d(0, -130%, 0)", opacity: 0.4 }], { duration: sure, easing: egriOku("--egri-giris"), fill: "forwards" }, "transform, opacity");
  }
  return { duration: sure };
}

/**
 * Where a card comes from: a few pixels out of the button it stands beside. Anchored cards name that side in their transform-origin
 * ("left top": to the right of a rail button, "120px top": under a button); a menu at the finger has a plain point and just grows.
 * Kartın geldiği yön: yanında durduğu düğmeden birkaç piksel. Çapalı kartlar o yanı transform-origin'lerinde söyler ("left top": ray
 * düğmesinin sağında, "120px top": düğmenin altında); parmağın altındaki menünün düz bir noktası vardır, yalnızca büyür.
 */
function gelis(node: Element): string | null {
  const kok = (node as HTMLElement).style.transformOrigin;
  if (kok.startsWith("left")) return "-10px 0px";
  if (kok.includes("top")) return "0px -8px";
  if (kok.includes("bottom")) return "0px 8px";
  return null;
}

/**
 * The one motion of menus, cards beside a button and small dialogs: a short step out of the button, a slight growth and a fade; closing
 * is shorter and stays in place. `scale` / `translate` are separate properties on purpose: an element that is centred with its own
 * `transform` keeps it.
 * Menülerin, düğmenin yanında açılan kartların ve küçük pencerelerin tek hareketi: düğmeden kısa bir adım, hafif büyüme ve solma;
 * kapanış daha kısadır ve yerinde kalır. `scale` / `translate` bilerek ayrı özelliklerdir: kendi `transform`'uyla ortalanan öğe onu korur.
 */
function menu(giris: boolean) {
  return (node: Element) => {
    const sure = sureMs(giris ? "--sure-menu" : "--sure-cikis");
    if (sure > 0) {
      const yer = giris ? gelis(node) : null;
      const cam = camlar(node);
      const uzak = { scale: giris ? "0.94" : "0.98", ...(yer ? { translate: yer } : {}) };
      const yakin = { scale: "1", ...(yer ? { translate: "0px 0px" } : {}) };
      const easing = giris ? egriOku("--egri-ac") : "linear";
      const fill = giris ? "backwards" : "forwards";
      if (!cam.length) waapiOynat(node, giris ? [{ opacity: 0, ...uzak }, { opacity: 1, offset: 0.6 }, { opacity: 1, ...yakin }] : [{ opacity: 1, ...yakin }, { opacity: 0, ...uzak }], { duration: sure, easing, fill }, "transform, scale, translate, opacity");
      else {
        waapiOynat(node, giris ? [uzak, yakin] : [yakin, uzak], { duration: sure, easing, fill }, "transform, scale, translate");
        if (!giris) for (const c of cam) c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: sure, easing: "linear", fill: "forwards" });
      }
    }
    return { duration: sure };
  };
}
/**
 * The blurred surfaces of a card: itself or what stands right inside it. A blur sees nothing through a parent that is fading (or has a filter), so the page
 * behind showed sharp until the fade was over (user, 2026-12-31). Such a card therefore comes in solid, by movement alone, and on the way out each
 * surface fades itself.
 * Kartın bulanık yüzeyleri: kendisi ya da hemen içindekiler. Bulanıklık, solan (ya da süzgeci olan) bir üst öğenin ardını göremez; solma bitene dek arkası
 * net görünüyordu (kullanıcı, 2026-12-31). Bu yüzden böyle bir kart yalnızca hareketle, dolu gelir; giderken her yüzey kendisi solar.
 */
function camlar(node: Element): Element[] {
  if (!("bulanik" in document.documentElement.dataset)) return [];
  return [node, ...node.children, ...Array.from(node.children).flatMap((c) => [...c.children])].filter((e) => {
    const b = getComputedStyle(e).getPropertyValue("backdrop-filter") || getComputedStyle(e).getPropertyValue("-webkit-backdrop-filter");
    return !!b && b !== "none";
  });
}
/**
 * The launcher drops in from above like a drawer and springs into its place; it is solid almost at once, the motion is the movement and not a fade
 * (user, 2026-12-30: did not like the fade). Closing goes back up, in a third of the time.
 * Launcher yukarıdan çekmece gibi iner ve yayla yerine oturur; neredeyse hemen dolu görünür, hareket solma değil yer değiştirmedir
 * (kullanıcı, 2026-12-30: solmayı beğenmedi). Kapanış, sürenin üçte birinde yukarı döner.
 */
export function paletGir(node: Element) {
  const sure = sureMs("--sure-sayfa");
  const cam = camlar(node).length > 0;
  if (sure > 0)
    waapiOynat(
      node,
      cam ? [{ transform: "translate3d(0, -28px, 0)" }, { transform: "none" }] : [{ opacity: 0, transform: "translate3d(0, -28px, 0)" }, { opacity: 1, offset: 0.12 }, { opacity: 1, transform: "none" }],
      { duration: sure, easing: egriOku("--egri-yay-sakin"), fill: "backwards" },
      "transform, opacity",
    );
  return { duration: sure };
}
export function paletCik(node: Element) {
  const sure = sureMs("--sure-cikis");
  if (sure > 0) waapiOynat(node, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translate3d(0, -14px, 0)" }], { duration: sure, easing: egriOku("--egri-giris"), fill: "forwards" }, "transform, opacity");
  return { duration: sure };
}

export const menuGir = menu(true);
export const menuCik = menu(false);

/**
 * The list drawer of a narrow window: it steps out from under the strip and goes back the same way, faster. The same column also stands
 * in the page without being a drawer (no room open, Explore), and then it just leaves.
 * Dar penceredeki liste çekmecesi: şeridin altından çıkar, aynı yoldan daha hızlı geri girer. Aynı sütun çekmece olmadan da sayfada
 * durur (açık oda yokken, Keşfet'te); o zaman öylece gider.
 */
export function cekmeceGir(node: Element) {
  const sure = sureMs("--sure-orta");
  // With blur it only moves, see `camlar` · Bulanıklık varken yalnızca kayar, bkz. `camlar`
  const kareler = camlar(node).length ? [{ transform: "translate3d(-28px, 0, 0)" }, { transform: "none" }] : [{ transform: "translate3d(-28px, 0, 0)", opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: "none", opacity: 1 }];
  if (sure > 0) waapiOynat(node, kareler, { duration: sure, easing: egriOku("--egri-ac"), fill: "backwards" }, "transform, opacity");
  return { duration: sure };
}
export function cekmeceCik(node: Element) {
  const sure = node.classList.contains("cekmece") ? sureMs("--sure-cikis") : 0;
  if (sure > 0) waapiOynat(node, [{ transform: "none", opacity: 1 }, { transform: "translate3d(-20px, 0, 0)", opacity: 0 }], { duration: sure, easing: egriOku("--egri-giris"), fill: "forwards" }, "transform, opacity");
  return { duration: sure };
}

/** Splash → app: fades while growing a touch, as if walking through it · Açılış → uygulama: hafifçe büyüyerek solar, içinden geçer gibi */
export function acilisCik(node: Element) {
  const sure = sureMs("--sure-sayfa");
  if (sure > 0) waapiOynat(node, [{ opacity: 1, scale: "1" }, { opacity: 0, scale: "1.04" }], { duration: sure, easing: egriOku("--egri-cikis"), fill: "forwards" }, "transform, scale, opacity");
  return { duration: sure };
}

/**
 * The chat list folds away or comes back: the room is already as wide as it will be and glides from where it stood, so nothing jumps and nothing is
 * laid out twice.
 * Sohbet listesi kapanır ya da geri gelir: oda zaten son genişliğindedir, durduğu yerden süzülür; hiçbir şey sıçramaz, hiçbir şey iki kez yerleşmez.
 */
export function odaKaydir(node: Element, uzak: number) {
  const sure = sureMs("--sure-yavas");
  if (sure > 0) waapiOynat(node, [{ transform: `translate3d(${uzak}px, 0, 0)` }, { transform: "none" }], { duration: sure, easing: egriOku("--egri-vurgulu"), fill: "backwards" }, "transform");
}
