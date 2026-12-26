<!--
  Full-screen media viewer (photos and videos).
  - Photos: thumbnail first then full resolution, two-finger pinch zoom around focal point, double-tap zoom (2.5× / reset),
    pan while zoomed (clamped to image bounds), horizontal swipe between items with velocity, vertical swipe down to close
    (follows finger and dismisses or snaps back based on velocity/distance), mouse wheel zoom, error + retry.
  - Videos: renders our unified <Oynatici kip="tam"> component, syncing viewer chrome visibility with its 3s auto-hide.
  - Top bar: back, sender name + time (+ index when multiple), zoom (with a mouse), share (Web Share files or in-app forward when available), download.
  - On a wide screen small pictures along the bottom lead straight to any other one; the next picture is fetched before it is asked for.
  - Layer rule: integrates with the app's single layer stack (katman.ts) for Android back / Escape; instant under reduced motion.
  Tam ekran medya görüntüleyici (fotoğraf ve videolar).
  - Fotoğraflar: önce küçük önizleme sonra tam çözünürlük, odak noktasında iki parmakla yakınlaştırma, çift dokunuşla 2.5× / sıfırlama,
    yakınken görsel sınırları içinde kaydırma, hız duyarlı yatay öğe geçişi, parmağı izleyen ve hıza/mesafeye göre kapatan ya da geri
    dönen aşağı kaydırma, fare tekeriyle yakınlaştırma, hata + tekrar dene.
  - Videolar: ortak <Oynatici kip="tam"> bileşenini kullanır; araç çubuğu görünürlüğünü 3 sn gizleme ile eşler.
  - Üst çubuk: geri, gönderen + zaman (+ çoklu öğede sıra), yakınlaştırma (fareyle), paylaş (destekleniyorsa dosya paylaşımı ya da uygulama içi ilet), indir.
  - Geniş ekranda alttaki küçük resimler doğrudan istenen resme götürür; sıradaki resim istenmeden önce getirilir.
  - Katman kuralı: Android geri / Escape için tek katman yığınına (katman.ts) bağlanır; azaltılmış harekette anında geçiş yapar.
-->
<script lang="ts" module>
  import type { ZamanOgesi as Oge } from "../api/tipler";

  /** The viewer draws message items; a single picture is dressed as one. · Görüntüleyici mesaj öğeleri çizer; tek resim onlardan biri gibi giydirilir. */
  function resimOgesi(r: { url: string; kucukUrl: string | null; ad: string }): Oge {
    return {
      id: r.url, gonderen: "", gonderenAd: r.ad, kendi: false, zaman: 0, tur: "resim", metin: null, durum: "gonderildi", gonderenAvatarMxc: null, arama: null,
      medya: { tur: "resim", kaynakId: r.url, kucukId: r.kucukUrl, genislik: null, yukseklik: null, sureMs: null, boyut: null, dosyaAdi: r.ad, mime: null, ilerleme: null },
      olayId: null, html: null, duzenlendi: false, tepkiler: [], yanit: null, okuyanlar: [], anket: null, silinebilir: false, sabit: false, duzenlenebilir: false, odaOlayi: null,
    };
  }
</script>

<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import type { ZamanOgesi } from "../api/tipler";
  import Ikon from "../bilesenler/Ikon.svelte";
  import IletSayfasi from "../bilesenler/IletSayfasi.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { zaman } from "../durum/zaman.svelte";
  import { hareketVar, sureMs as jetonMs } from "../hareket";
  import { t, yerel } from "../i18n";
  import { katmanAc } from "./katman";
  import Oynatici from "./Oynatici.svelte";
  import { dosyaPaylasilabilirMi, medyaDosyasiPaylas } from "./oynatici";
  import { calmaUrl } from "./calma.svelte";
  import { medyaUrl } from "./url";
  import { medyaDosyaIndir } from "./video";

  let {
    baslangicId,
    onkapat,
    liste: ozelListe,
    baslangicZamani = 0,
    resim,
  }: {
    baslangicId: string;
    onkapat: () => void;
    liste?: ZamanOgesi[];
    baslangicZamani?: number;
    /** A profile or room picture instead of messages: ready-made addresses, nothing to save or forward · Mesajlar yerine bir profil ya da oda resmi: hazır adresler, kaydetme ve iletme yok */
    resim?: { url: string; kucukUrl: string | null; ad: string };
  } = $props();

  const adres = (id: string) => (resim ? id : medyaUrl(id));

  // Snapshot of images / videos at open time so incoming messages never shift the index underneath.
  // Açılış anındaki resim / videoların kopyası: yeni mesaj gelince sıra görüntüleyicinin altında kaymaz.
  const liste: ZamanOgesi[] = untrack(() =>
    (resim ? [resimOgesi(resim)] : (ozelListe ?? zaman.ogeler)).filter((o) => o.medya && (o.medya.tur === "resim" || o.medya.tur === "video")),
  );
  const ilkId = untrack(() => baslangicId);
  let ilkVideoZaman = $state(untrack(() => baslangicZamani));

  let sira = $state(Math.max(0, liste.findIndex((o) => o.id === ilkId)));
  const oge = $derived(liste[sira]);
  const md = $derived(oge?.medya ?? null);
  const video = $derived(md?.tur === "video");
  const vektor = $derived(md?.mime === "image/svg+xml");

  let kok: HTMLDivElement;
  let sahne = $state<HTMLDivElement>();
  let araclarGorunur = $state(true);
  let kapaniyor = $state(false);
  let tamYuklendi = $state(false);
  let resimHatali = $state(false);
  let resimDeneme = $state(0);
  let yuklemeGoster = $state(false);
  let paylasiliyor = $state(false);
  let indirilenId = $state<string | null>(null);
  let iletAcik = $state(false);

  // ---- Gesture & velocity state · Hareket ve hız durumu ----
  let olcek = $state(1);
  let x = $state(0);
  let y = $state(0);
  let suruklemeY = $state(0);
  let yatayKayma = $state(0);
  let anim = $state(false);

  const isaretciler = new Map<number, { x: number; y: number }>();
  let yonKilit: "yatay" | "dikey" | null = null;
  let yakalandi = false;
  let baslangic = { mesafe: 0, olcek: 1, x: 0, y: 0, ox: 0, oy: 0, tx: 0, ty: 0, mx: 0, my: 0 };
  let ornekler: { x: number; y: number; t: number }[] = [];
  let hareket = 0;
  let sonDokunma = { t: 0, x: 0, y: 0 };
  let tekZamanlayici: ReturnType<typeof setTimeout> | undefined;
  let yukleZamanlayici: ReturnType<typeof setTimeout> | undefined;

  // ---- Fitting · Sığdırma ----
  let alanG = $state(0);
  let alanY = $state(0);
  let dogal = $state<{ g: number; y: number } | null>(null);
  const kutu = $derived.by(() => {
    const g = dogal?.g || md?.genislik || 0;
    const y = dogal?.y || md?.yukseklik || 0;
    if (!alanG || !alanY) return { g: 0, y: 0 };
    if (!g || !y) return { g: alanG, y: alanY };
    // Drawings scale freely; photos grow at most 2× beyond their native pixels. · Çizimler serbestçe, fotoğraflar en çok 2× büyür.
    const s = Math.min(alanG / g, alanY / y, vektor ? Infinity : 2);
    return { g: Math.round(g * s), y: Math.round(y * s) };
  });

  /** How much larger than its real pixels the fitted picture is; 1 = one picture pixel per screen pixel. · Sığdırılmış resim gerçek piksellerinin kaç katı; 1 = ekran pikseli başına bir resim pikseli. */
  const gercekKat = $derived(dogal && kutu.g ? (kutu.g * devicePixelRatio) / dogal.g : 1);
  /** Enough to see every pixel of a large photo · Büyük fotoğrafın her pikselini görmeye yeter */
  const enCokOlcek = $derived(vektor ? 8 : Math.max(5, 2 / gercekKat));

  // ---- The strip of small pictures · Küçük resim şeridi ----
  let pencereG = $state(0);
  let pencereY = $state(0);
  let altYuk = $state(0);
  const seritVar = $derived(liste.length > 1 && pencereG >= 768 && pencereY > 560);
  // Only those that fit, with the open one in the middle: a chat can hold hundreds. · Yalnızca sığanlar, açık olan ortada: bir sohbette yüzlercesi olabilir.
  const serit = $derived.by(() => {
    const n = Math.min(liste.length, 15, Math.floor((pencereG - 48) / 58));
    const bas = Math.min(Math.max(0, sira - (n >> 1)), liste.length - n);
    return liste.slice(bas, bas + n).map((o, i) => ({ o, i: bas + i }));
  });

  // Fetch the next picture in the direction of travel once this one is here, so the arrow shows it at once. · Bu resim gelince gidilen yöndeki sıradakini getir; ok tuşu onu hemen gösterir.
  let sonYon = 1;
  let onden: HTMLImageElement | null = null;
  $effect(() => {
    if (!tamYuklendi) return;
    const m = liste[sira + sonYon]?.medya;
    if (m?.tur !== "resim" || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    onden = new Image();
    onden.src = adres(m.kaynakId);
  });

  // 400 ms delay before showing a spinner for full images that have no thumbnail.
  // Küçük resmi olmayan tam görsellerde dönen gösterge için 400 ms gecikme.
  $effect(() => {
    clearTimeout(yukleZamanlayici);
    if (video || !md || tamYuklendi || resimHatali || md.kucukId) {
      yuklemeGoster = false;
      return;
    }
    yukleZamanlayici = setTimeout(() => {
      yuklemeGoster = true;
    }, 400);
    return () => clearTimeout(yukleZamanlayici);
  });

  function yuklendi(e: Event) {
    const i = e.currentTarget as HTMLImageElement;
    if (i.naturalWidth && i.naturalHeight) dogal = { g: i.naturalWidth, y: i.naturalHeight };
    else if (!md?.genislik) dogal = { g: 1, y: 1 };
    tamYuklendi = true;
    resimHatali = false;
  }

  function resimHata() {
    resimHatali = true;
    tamYuklendi = false;
  }

  function resmiTekrarDene() {
    resimHatali = false;
    tamYuklendi = false;
    resimDeneme++;
  }

  const sureMs = () => jetonMs("--sure-orta");

  // ---- History / back button · Geri tuşu ----
  let katman: ReturnType<typeof katmanAc> | undefined;
  onMount(() => {
    katman = katmanAc("medya", bitir);
    window.addEventListener("keydown", tus);
    // Move to <body> so a transformed ancestor (room transition) never breaks position: fixed.
    // Dönüşümlü üst öğe (oda geçişi) position: fixed'i bozmasın diye <body>'ye taşı.
    document.body.appendChild(kok);
    kok.focus();
    return () => {
      window.removeEventListener("keydown", tus);
      clearTimeout(tekZamanlayici);
      clearTimeout(yukleZamanlayici);
      kok.remove();
      katman?.birak();
    };
  });

  /** Fade out (instant under reduced motion), then notify parent. · Soldur (azaltılmış harekette anında), sonra üst bileşene bildir. */
  function bitir() {
    if (kapaniyor) return;
    kapaniyor = true;
    const ms = sureMs();
    if (ms <= 0) onkapat();
    else setTimeout(onkapat, ms);
  }

  function kapat() {
    if (!kapaniyor) katman?.kapat();
  }

  function tus(e: KeyboardEvent) {
    if (e.defaultPrevented || e.isComposing || iletAcik) return;
    if (e.key === "Escape") {
      if (document.fullscreenElement) return;
      e.preventDefault();
      kapat();
      return;
    }
    // Videos handle ← / → / Space / M / F directly inside <Oynatici>.
    // Videolar ← / → / Boşluk / M / F kısayollarını doğrudan <Oynatici> içinde işler.
    if (video) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      void git(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      void git(1);
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      olcekle(olcek * 1.25);
    } else if (e.key === "-") {
      e.preventDefault();
      olcekle(olcek / 1.25);
    } else if (e.key === "0") {
      e.preventDefault();
      sifirla(true);
    }
  }

  /** Zoom around the middle, from the keys and the top bar · Ortaya göre yakınlaştır; tuşlardan ve üst çubuktan */
  function olcekle(hedef: number) {
    const yeni = Math.min(enCokOlcek, Math.max(1, hedef));
    const s = sinirla(yeni, (x * yeni) / olcek, (y * yeni) / olcek);
    anim = true;
    olcek = yeni;
    x = s.x;
    y = s.y;
  }

  async function git(yon: number) {
    const yeni = sira + yon;
    if (yeni < 0 || yeni >= liste.length || yeni === sira) return;
    sonYon = yon < 0 ? -1 : 1;
    ilkVideoZaman = 0;
    sira = yeni;
    sifirla(false);
    tamYuklendi = false;
    resimHatali = false;
    resimDeneme = 0;
    dogal = null;
    araclarGorunur = true;
    await tick();
  }

  function sifirla(canlandir: boolean) {
    anim = canlandir;
    olcek = 1;
    x = 0;
    y = 0;
    suruklemeY = 0;
    yatayKayma = 0;
  }

  function sinirla(o: number, px: number, py: number) {
    // Clamp pan to the actual rendered image box so users never drag into empty space.
    // Kaydırmayı gerçek çizilen görsel kutusuna sınırla; kullanıcı boş alana sürüklemesin.
    const sahneG = sahne?.offsetWidth ?? alanG;
    const sahneY = sahne?.offsetHeight ?? alanY;
    const icerikG = kutu.g || sahneG;
    const icerikY = kutu.y || sahneY;
    const mx = Math.max(0, (icerikG * o - sahneG) / 2);
    const my = Math.max(0, (icerikY * o - sahneY) / 2);
    return { x: Math.min(mx, Math.max(-mx, px)), y: Math.min(my, Math.max(-my, py)) };
  }

  function ikiParmak() {
    const [a, b] = [...isaretciler.values()];
    return {
      mesafe: Math.hypot(a.x - b.x, a.y - b.y),
      mx: (a.x + b.x) / 2,
      my: (a.y + b.y) / 2,
    };
  }

  function ornekEkle(px: number, py: number) {
    const tNow = performance.now();
    ornekler.push({ x: px, y: py, t: tNow });
    while (ornekler.length > 2 && tNow - ornekler[0].t > 100) ornekler.shift();
  }

  function hizHesapla(): { vx: number; vy: number } {
    if (ornekler.length < 2) return { vx: 0, vy: 0 };
    const ilk = ornekler[0];
    const son = ornekler[ornekler.length - 1];
    const dt = Math.max(1, son.t - ilk.t);
    return { vx: (son.x - ilk.x) / dt, vy: (son.y - ilk.y) / dt };
  }

  function basildi(e: PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // Never hijack clicks/drags on interactive controls (seekbar, buttons, speed menu).
    // Etkileşimli denetimlerdeki (sarma çubuğu, düğme, hız menüsü) tıklama/sürüklemeleri alma.
    if (e.target instanceof Element && e.target.closest("button, [role='slider'], [role='menu'], [role='menuitemradio'], input")) {
      return;
    }
    if (video && e.pointerType === "mouse") return;
    // On touch videos, wait until a downward swipe starts before capturing so taps reach <Oynatici>.
    // Dokunmatik videolarda dokunuşlar <Oynatici>'ya ulaşsın diye yalnızca aşağı kaydırma başlayınca yakala.
    if (!video) {
      sahne?.setPointerCapture(e.pointerId);
      yakalandi = true;
    } else {
      yakalandi = false;
    }
    isaretciler.set(e.pointerId, { x: e.clientX, y: e.clientY });
    anim = false;
    if (isaretciler.size === 1) {
      hareket = 0;
      yonKilit = null;
      ornekler = [];
      ornekEkle(e.clientX, e.clientY);
      baslangic = { ...baslangic, ox: e.clientX, oy: e.clientY, tx: x, ty: y };
    } else if (isaretciler.size === 2 && !video) {
      const p = ikiParmak();
      baslangic = { ...baslangic, mesafe: p.mesafe, olcek, x, y, mx: p.mx, my: p.my };
      hareket = 99;
      yonKilit = null;
      suruklemeY = 0;
      yatayKayma = 0;
    }
  }

  function hareketEtti(e: PointerEvent) {
    const p = isaretciler.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX;
    p.y = e.clientY;
    if (isaretciler.size >= 2 && !video && sahne) {
      const ip = ikiParmak();
      const yeniOlcek = Math.min(enCokOlcek, Math.max(1, baslangic.olcek * (ip.mesafe / Math.max(1, baslangic.mesafe))));
      const r = sahne.getBoundingClientRect();
      const cx = baslangic.mx - (r.left + r.width / 2);
      const cy = baslangic.my - (r.top + r.height / 2);
      const k = yeniOlcek / baslangic.olcek;
      const nx = baslangic.x - cx * (k - 1) + (ip.mx - baslangic.mx);
      const ny = baslangic.y - cy * (k - 1) + (ip.my - baslangic.my);
      olcek = yeniOlcek;
      const s = sinirla(yeniOlcek, nx, ny);
      x = yeniOlcek === 1 ? 0 : s.x;
      y = yeniOlcek === 1 ? 0 : s.y;
      return;
    }

    const dx = e.clientX - baslangic.ox;
    const dy = e.clientY - baslangic.oy;
    hareket = Math.max(hareket, Math.hypot(dx, dy));
    ornekEkle(e.clientX, e.clientY);

    if (!video && olcek > 1.02) {
      const s = sinirla(olcek, baslangic.tx + dx, baslangic.ty + dy);
      x = s.x;
      y = s.y;
      return;
    }

    if (!yonKilit && Math.max(Math.abs(dx), Math.abs(dy)) > 10) {
      yonKilit = Math.abs(dy) >= Math.abs(dx) ? "dikey" : "yatay";
    }

    if (yonKilit === "dikey" && dy > 0) {
      if (video && !yakalandi) {
        try {
          sahne?.setPointerCapture(e.pointerId);
          yakalandi = true;
        } catch {
          /* pointer already ended · işaretçi zaten bitti */
        }
      }
      suruklemeY = dy;
      yatayKayma = 0;
    } else if (yonKilit === "yatay" && !video) {
      const kenarda = (dx > 0 && sira === 0) || (dx < 0 && sira === liste.length - 1);
      yatayKayma = kenarda ? dx * 0.32 : dx;
      suruklemeY = 0;
    }
  }

  function birakildi(e: PointerEvent) {
    if (!isaretciler.has(e.pointerId)) return;
    isaretciler.delete(e.pointerId);
    if (isaretciler.size === 1 && !video) {
      const [kalan] = [...isaretciler.values()];
      baslangic = { ...baslangic, ox: kalan.x, oy: kalan.y, tx: x, ty: y };
      return;
    }
    if (isaretciler.size > 0) return;

    const { vx, vy } = hizHesapla();
    const kilit = yonKilit;
    yonKilit = null;
    anim = true;
    if (olcek < 1.05) olcek = 1;

    // Swipe down to close: dismiss by distance OR downward flick velocity, else snap back.
    // Aşağı kaydırarak kapatma: mesafeye YA DA aşağı atış hızına göre kapatır, yoksa geri döner.
    if (kilit === "dikey" && (suruklemeY > 110 || (suruklemeY > 36 && vy > 0.45))) {
      if (hareketVar()) {
        suruklemeY = Math.max(suruklemeY + 140, window.innerHeight * 0.45);
      }
      kapat();
      return;
    }

    // Horizontal swipe to neighbour (distance or flick velocity). · Komşuya yatay kaydırma (mesafe ya da atış hızı).
    if (!video && kilit === "yatay" && olcek === 1) {
      const ileri = (yatayKayma < -70 || (yatayKayma < -24 && vx < -0.45)) && sira < liste.length - 1;
      const geri = (yatayKayma > 70 || (yatayKayma > 24 && vx > 0.45)) && sira > 0;
      if (ileri) {
        void git(1);
        return;
      }
      if (geri) {
        void git(-1);
        return;
      }
    }

    suruklemeY = 0;
    yatayKayma = 0;
    if (olcek === 1) {
      x = 0;
      y = 0;
    }
    if (!video && hareket < 10) dokunma(e);
  }

  /** Double tap zooms 2.5× around the tapped spot (or resets); single tap toggles chrome. */
  /** Çift dokunma dokunulan noktada 2.5× yakınlaştırır (ya da sıfırlar); tek dokunma araçları açıp kapatır. */
  function dokunma(e: PointerEvent) {
    const simdi = performance.now();
    const cift = simdi - sonDokunma.t < 280 && Math.hypot(e.clientX - sonDokunma.x, e.clientY - sonDokunma.y) < 44;
    sonDokunma = { t: simdi, x: e.clientX, y: e.clientY };
    clearTimeout(tekZamanlayici);
    // With a mouse a click beside the picture closes it. · Fareyle resmin yanına tıklamak kapatır.
    if (e.pointerType === "mouse" && sahne && olcek === 1) {
      const r = sahne.getBoundingClientRect();
      if (Math.abs(e.clientX - r.left - r.width / 2) > kutu.g / 2 || Math.abs(e.clientY - r.top - r.height / 2) > kutu.y / 2) return kapat();
    }
    if (cift && sahne) {
      sonDokunma.t = 0;
      if (olcek > 1.05) {
        sifirla(true);
      } else {
        const hedefOlcek = 2.5;
        const r = sahne.getBoundingClientRect();
        const ox = e.clientX - (r.left + r.width / 2);
        const oy = e.clientY - (r.top + r.height / 2);
        const s = sinirla(hedefOlcek, -ox * (hedefOlcek - 1), -oy * (hedefOlcek - 1));
        anim = true;
        olcek = hedefOlcek;
        x = s.x;
        y = s.y;
      }
      return;
    }
    tekZamanlayici = setTimeout(() => {
      araclarGorunur = !araclarGorunur;
    }, 260);
  }

  /** Desktop wheel / trackpad pinch zoom around the cursor. · Masaüstü teker / dokunmatik yüzey yakınlaştırması. */
  function teker(e: WheelEvent) {
    if (video || !sahne) return;
    e.preventDefault();
    const yeni = Math.min(enCokOlcek, Math.max(1, olcek * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025))));
    const r = sahne.getBoundingClientRect();
    const ox = e.clientX - (r.left + r.width / 2);
    const oy = e.clientY - (r.top + r.height / 2);
    const k = yeni / olcek;
    anim = false;
    const s = sinirla(yeni, x - ox * (k - 1), y - oy * (k - 1));
    olcek = yeni;
    x = yeni === 1 ? 0 : s.x;
    y = yeni === 1 ? 0 : s.y;
  }

  // ---- Download & share · İndir ve paylaş ----

  const osPaylasVar = $derived(md ? dosyaPaylasilabilirMi(md.mime) : false);
  const iletVar = $derived(Boolean(oge?.olayId && zaman.bilgi?.id));
  const paylasimTuru = $derived<"os" | "ilet" | null>(osPaylasVar ? "os" : iletVar ? "ilet" : null);
  const indiriliyor = $derived(Boolean(md && indirilenId === md.kaynakId));

  async function kaydet() {
    if (!md || indiriliyor) return;
    const hedefId = md.kaynakId;
    await medyaDosyaIndir(
      hedefId,
      (aktif) => {
        if (aktif) indirilenId = hedefId;
        else if (indirilenId === hedefId) indirilenId = null;
      },
      md.dosyaAdi,
    );
  }

  async function paylas() {
    if (!md || !oge || paylasiliyor) return;
    if (paylasimTuru === "os") {
      paylasiliyor = true;
      try {
        await medyaDosyasiPaylas(md.kaynakId, md.dosyaAdi, md.mime);
      } catch {
        bildirim.goster(t("medya.paylasilamadi"), 3500, { tur: "hata" });
      } finally {
        paylasiliyor = false;
      }
    } else if (paylasimTuru === "ilet") {
      iletAcik = true;
    }
  }

  const zamanYazi = $derived(
    oge && !resim ? new Date(oge.zaman).toLocaleString(yerel, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "",
  );
  const kapatOlcek = $derived(suruklemeY > 0 ? 1 - Math.min(0.18, suruklemeY / 1400) : 1);
  const sahneStil = $derived(
    `transform: translate3d(${x + yatayKayma}px, ${y + suruklemeY}px, 0) scale(${olcek * kapatOlcek});`,
  );
  const perdeOpaklik = $derived(kapaniyor ? 0 : 1 - Math.min(0.75, suruklemeY / 380));
  const yanOkGoster = $derived(liste.length > 1 && araclarGorunur && olcek <= 1.05 && suruklemeY === 0);
</script>

<svelte:window bind:innerWidth={pencereG} bind:innerHeight={pencereY} />

<div
  bind:this={kok}
  class="gor"
  class:kapaniyor
  class:tam-ekran={!araclarGorunur}
  role="dialog"
  aria-modal="true"
  aria-label={t("medya.gorsel")}
  tabindex="-1"
  style:--perde={perdeOpaklik}
  style:--alt="{altYuk}px"
>
  <div class="perde"></div>
  <div class="alan" bind:clientWidth={alanG} bind:clientHeight={alanY}></div>

  {#if oge && md}
    {#key oge.id}
      <div
        bind:this={sahne}
        class="sahne"
        class:anim
        class:video
        style={sahneStil}
        onpointerdown={basildi}
        onpointermove={hareketEtti}
        onpointerup={birakildi}
        onpointercancel={birakildi}
        onwheel={teker}
        role="presentation"
      >
        {#if md.tur === "resim"}
          {#if md.kucukId && !resimHatali}
            <img
              class="alt"
              src={adres(md.kucukId)}
              alt=""
              draggable="false"
              style:width="{kutu.g}px"
              style:height="{kutu.y}px"
            />
          {/if}
          {#if !resimHatali}
            {#key resimDeneme}
              <img
                class="tam"
                class:hazir={tamYuklendi}
                class:vektor
                src={adres(md.kaynakId)}
                alt={md.dosyaAdi}
                decoding="async"
                draggable="false"
                style:width="{kutu.g}px"
                style:height="{kutu.y}px"
                onload={yuklendi}
                onerror={resimHata}
              />
            {/key}
          {/if}
          {#if yuklemeGoster}
            <div class="yukle-kap" role="status" aria-label={t("medya.yukleniyor")}>
              <span class="yuklenme"></span>
            </div>
          {/if}
          {#if resimHatali}
            <div class="hata-kart" role="alert">
              <Ikon ad="uyari" boyut={28} />
              <p>{t("medya.resimHata")}</p>
              <button type="button" class="tekrar-dugme" onclick={resmiTekrarDene}>
                <Ikon ad="yenile" boyut={18} />
                <span>{t("medya.tekrarDene")}</span>
              </button>
            </div>
          {/if}
        {:else}
          <div class="video-alan">
            <Oynatici
              tur="video"
              kip="tam"
              src={calmaUrl(md.kaynakId)}
              poster={md.kucukId ? medyaUrl(md.kucukId) : null}
              dosyaAdi={md.dosyaAdi}
              sureBilgisi={md.sureMs ? md.sureMs / 1000 : null}
              anahtar={md.kaynakId}
              otoOynat={true}
              baslangicZamani={oge.id === ilkId ? ilkVideoZaman : 0}
              aciklama={oge.metin}
              onDenetimDegis={(g) => (araclarGorunur = g)}
            />
          </div>
        {/if}
      </div>
    {/key}
  {/if}

  <header class="ust arac" class:gizli={!araclarGorunur}>
    <button type="button" class="dugme" onclick={kapat} aria-label={t("medya.geri")} title={t("medya.geri")}>
      <Ikon ad="geri" />
    </button>
    <div class="baslik">
      <strong>{oge?.gonderenAd ?? ""}</strong>
      <span>{zamanYazi}{liste.length > 1 ? ` · ${sira + 1}/${liste.length}` : ""}</span>
    </div>
    {#if !video && !resimHatali}
      <div class="yakin" role="group" aria-label={t("medya.yakinlik")}>
        <button type="button" class="dugme" onclick={() => olcekle(olcek / 1.25)} disabled={olcek <= 1} aria-label={t("medya.uzaklas")} title={t("medya.uzaklas")}><Ikon ad="eksi" boyut={20} /></button>
        <button type="button" class="dugme oran" onclick={() => (olcek > 1 ? sifirla(true) : olcekle(1 / gercekKat))} title={t(olcek > 1 ? "medya.sigdir" : "medya.gercekBoyut")}>{Math.round(gercekKat * olcek * 100)}%</button>
        <button type="button" class="dugme" onclick={() => olcekle(olcek * 1.25)} disabled={olcek >= enCokOlcek} aria-label={t("medya.yaklas")} title={t("medya.yaklas")}><Ikon ad="artik" boyut={20} /></button>
      </div>
    {/if}
    {#if !resim}<div class="eylemler">
      {#if paylasimTuru}
        <button
          type="button"
          class="dugme"
          onclick={paylas}
          disabled={paylasiliyor}
          aria-label={paylasimTuru === "os" ? t("medya.paylas") : t("medya.ilet")}
          title={paylasimTuru === "os" ? t("medya.paylas") : t("medya.ilet")}
        >
          <Ikon ad={paylasimTuru === "os" ? "paylas" : "ilet"} boyut={22} />
        </button>
      {/if}
      <button
        type="button"
        class="dugme"
        onclick={kaydet}
        disabled={indiriliyor}
        aria-busy={indiriliyor}
        aria-label={indiriliyor ? t("medya.indiriliyor") : t("medya.indir")}
        title={indiriliyor ? t("medya.indiriliyor") : t("medya.indir")}
      >
        {#if indiriliyor}
          <span class="yuklenme dugme-yuklenme" aria-hidden="true"></span>
        {:else}
          <Ikon ad="indir" boyut={22} />
        {/if}
      </button>
    </div>{/if}
  </header>

  {#if yanOkGoster}
    {#if sira > 0}
      <button type="button" class="yan-ok sol" onclick={() => void git(-1)} aria-label={t("medya.onceki")} title={t("medya.onceki")}>
        <Ikon ad="geri" boyut={24} />
      </button>
    {/if}
    {#if sira < liste.length - 1}
      <button type="button" class="yan-ok sag" onclick={() => void git(1)} aria-label={t("medya.sonraki")} title={t("medya.sonraki")}>
        <Ikon ad="sagOk" boyut={24} />
      </button>
    {/if}
  {/if}

  {#if seritVar || (!video && oge?.metin)}
    <footer class="altlik arac" class:gizli={!araclarGorunur} bind:clientHeight={altYuk} data-alt-cubuk>
      {#if !video && oge?.metin}<p class="aciklama">{oge.metin}</p>{/if}
      {#if seritVar}
        <div class="serit">
          {#each serit as { o, i } (o.id)}
            <button type="button" class="kare" aria-current={i === sira} onclick={() => void git(i - sira)} aria-label={`${i + 1}/${liste.length}`}>
              {#if o.medya?.kucukId || o.medya?.tur === "resim"}<img src={adres(o.medya.kucukId ?? o.medya.kaynakId)} alt="" loading="lazy" decoding="async" draggable="false" />{/if}
              {#if o.medya?.tur === "video"}<Ikon ad="oynat" boyut={18} />{/if}
            </button>
          {/each}
        </div>
      {/if}
    </footer>
  {/if}

  {#if iletAcik && oge && zaman.bilgi?.id}
    <IletSayfasi {oge} odaId={zaman.bilgi.id} onkapat={() => (iletAcik = false)} />
  {/if}
</div>

<style>
  .gor {
    position: fixed;
    inset: 0;
    z-index: 200;
    color: var(--yazi);
    touch-action: none;
    outline: none;
    opacity: 1;
    transition: opacity var(--sure-orta) var(--egri-cikis);
  }
  .gor.kapaniyor {
    opacity: 0;
    transition-timing-function: var(--egri-giris);
  }
  .perde {
    position: absolute;
    inset: 0;
    background: var(--zemin);
    /* Solid at rest: at 0.96 the chat showed through as a ghost beside a tall picture. Dragging the picture away still reveals it.
       Dururken dolu: 0.96'da uzun resmin yanında sohbet hayalet gibi seçiliyordu. Resim aşağı çekilince yine açılır. */
    opacity: var(--perde, 1);
    transition: opacity var(--sure-hizli) var(--egri-cikis);
  }
  .sahne {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    touch-action: none;
  }
  /* A picture is centred in the free area it was measured for, not in the whole screen: centred there, a tall one slid 30px under the
     top bar. Zooming and panning use this box too, so they stay right.
     Resim bütün ekranda değil, ölçüldüğü boş alanda ortalanır: orada ortalanınca uzun resim üst çubuğun 30px altına giriyordu.
     Yakınlaştırma ve kaydırma da bu kutuyu kullanır, böylece doğru kalır. */
  .sahne:not(.video) {
    inset: calc(60px + env(safe-area-inset-top)) 0 max(var(--alt), env(safe-area-inset-bottom));
    transition: inset var(--sure-orta) var(--egri-cikis);
  }
  .gor.tam-ekran .sahne {
    inset: 0;
  }
  .sahne.anim {
    transition: transform var(--sure-orta) var(--egri-ac), inset var(--sure-orta) var(--egri-cikis);
  }
  .sahne.video {
    touch-action: pan-y;
  }
  /* Stays above the strip while the bars are hidden too: a video that grows and shrinks with every movement of the mouse is worse than a margin.
     Çubuklar gizliyken de şeridin üstünde kalır: farenin her oynayışında büyüyüp küçülen video, kenar boşluğundan kötüdür. */
  .video-alan {
    position: absolute;
    inset: 0 0 var(--alt);
  }
  /* Free area between the top bar (and optional caption bar) so fitted photos never overlap the chrome.
     Üst çubuk (ve varsa açıklama çubuğu) arasındaki boş alan; sığdırılan fotoğraflar araçlara hiç binmez. */
  .alan {
    position: absolute;
    inset: calc(60px + env(safe-area-inset-top)) 0 max(var(--alt), env(safe-area-inset-bottom));
    pointer-events: none;
  }
  .gor.tam-ekran .alan {
    inset: 0;
  }
  .sahne img {
    position: absolute;
    left: 50%;
    top: 50%;
    translate: -50% -50%;
    object-fit: contain;
    user-select: none;
    -webkit-user-drag: none;
    transition:
      width var(--sure-orta) var(--egri-cikis),
      height var(--sure-orta) var(--egri-cikis),
      opacity var(--sure-orta) var(--egri-cikis);
  }
  /* Keep dark-ink SVG drawings readable in dark themes using only theme variables.
     Koyu çizgili SVG çizimlerini yalnızca tema değişkenleriyle koyu temada okunur tut. */
  .tam.vektor {
    background: var(--yazi);
    border-radius: var(--kose-1);
  }
  :global([data-tema="acik"]) .tam.vektor {
    background: var(--yuzey-2);
  }
  @media (prefers-color-scheme: light) {
    :global(:root:not([data-tema="koyu"])) .tam.vektor {
      background: var(--yuzey-2);
    }
  }
  .tam {
    opacity: 0;
  }
  .tam.hazir {
    opacity: 1;
  }
  .yukle-kap {
    position: relative;
    z-index: 2;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: var(--yuzey-2);
    border: 1px solid var(--kenar-ince);
    display: grid;
    place-items: center;
    color: var(--yazi);
  }
  .hata-kart {
    position: relative;
    z-index: 2;
    max-width: 280px;
    padding: 20px;
    border-radius: var(--kose-3);
    background: var(--yuzey-2);
    border: 1px solid var(--kenar);
    color: var(--yazi);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    text-align: center;
  }
  .hata-kart p {
    margin: 0;
    color: var(--yazi-2);
    font-size: 0.9375rem;
  }
  .tekrar-dugme {
    min-height: 44px;
    padding: 0 16px;
    border-radius: var(--kose-2);
    background: var(--vurgu);
    color: var(--vurgu-ustu); --odak-renk: currentColor; --odak-ic: -4px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
  }

  .arac {
    position: absolute;
    left: 0;
    right: 0;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 8px;
    background: var(--panel-zemin);
    transition: opacity var(--sure-orta) var(--egri-cikis);
  }
  .arac.gizli {
    opacity: 0;
    pointer-events: none;
  }
  .ust {
    top: 0;
    padding: calc(8px + env(safe-area-inset-top)) calc(8px + var(--pay-sag)) 8px calc(8px + var(--pay-sol));
    border-bottom: 1px solid color-mix(in srgb, var(--kenar-ince) 60%, transparent);
  }
  .altlik {
    bottom: 0;
    flex-direction: column;
    padding: 10px calc(16px + var(--pay-sag)) calc(10px + env(safe-area-inset-bottom)) calc(16px + var(--pay-sol));
    border-top: 1px solid color-mix(in srgb, var(--kenar-ince) 60%, transparent);
  }
  .baslik {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    line-height: 1.25;
  }
  .baslik strong,
  .baslik span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .baslik span {
    font-size: 0.75rem;
    color: var(--yazi-2);
  }
  .serit {
    display: flex;
    justify-content: center;
    gap: 6px;
  }
  .kare {
    position: relative;
    flex: none;
    width: 52px;
    height: 52px;
    display: grid;
    place-items: center;
    overflow: hidden;
    border-radius: var(--kose-1);
    background: var(--yuzey-3);
    color: var(--yazi);
  }
  .kare img {
    grid-area: 1 / 1;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0.55;
    transition: opacity var(--sure-hizli) var(--egri-cikis);
  }
  .kare :global(svg) {
    grid-area: 1 / 1;
    z-index: 1;
  }
  .kare[aria-current="true"] {
    outline: 2px solid var(--vurgu);
    outline-offset: -2px;
  }
  .kare[aria-current="true"] img {
    opacity: 1;
  }
  /* Fingers pinch; the buttons are for a mouse. · Parmak çimdikler; düğmeler fare içindir. */
  .yakin {
    display: none;
    align-items: center;
  }
  .oran {
    min-width: 60px;
    font-size: 0.8125rem;
    font-variant-numeric: tabular-nums;
    color: var(--yazi-2);
  }
  @media (hover: hover) and (pointer: fine) and (min-width: 600px) {
    .yakin {
      display: flex;
    }
    .kare:hover img {
      opacity: 1;
    }
  }
  .aciklama {
    margin: 0;
    align-self: stretch;
    max-height: 4.5em;
    overflow: auto;
    overflow-wrap: anywhere;
    font-size: 0.9375rem;
    line-height: 1.4;
  }
  .eylemler {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: none;
  }
  .dugme {
    min-width: 44px;
    height: 44px;
    border-radius: var(--kose-2);
    color: var(--yazi);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 0 10px;
    white-space: nowrap;
    flex: none;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .dugme:hover:not(:disabled) {
      background: var(--yuzey-3);
    }
  }
  .dugme:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .dugme-yuklenme {
    width: 18px;
    height: 18px;
  }

  /* Side prev/next buttons on desktop / wide screens (touch phones swipe horizontally).
     Masaüstü / geniş ekranlarda yan ileri/geri okları (telefonlar yatay kaydırır). */
  .yan-ok {
    display: none;
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    z-index: 5;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: var(--panel-zemin);
    border: 1px solid var(--kenar);
    color: var(--yazi);
    box-shadow: var(--kat-2);
    place-items: center;
    transition: opacity var(--sure-hizli) var(--egri-cikis), background-color var(--sure-hizli) var(--egri-cikis);
  }
  .yan-ok.sol {
    left: calc(16px + var(--pay-sol));
  }
  .yan-ok.sag {
    right: calc(16px + var(--pay-sag));
  }
  @media (min-width: 600px), (hover: hover) and (pointer: fine) {
    .yan-ok {
      display: grid;
    }
    .yan-ok:hover {
      background: var(--yuzey-3);
    }
  }
</style>
