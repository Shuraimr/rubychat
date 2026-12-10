<!--
  Unified custom video and audio player styled with rubychat's design tokens (replaces browser <video controls> / <audio controls>).
  Used in message bubbles (kip="satirici"), the full-screen viewer (kip="tam"), and the composer preview (kip="onizleme").
  - Video: play/pause, buffered seek bar (tap + drag + preview timestamp), elapsed/total time, mute, 0.5–2× speed, fullscreen,
    PiP when supported, double-tap ±10s, single-tap toggle controls (3s auto-hide only while playing), desktop Space/←/→/M/F shortcuts.
  - Audio / voice notes: compact player in the same visual language (play/pause, interactive waveform bar, time, speed, optional download).
  - Performance: inline videos stay as a lightweight poster until played; off-screen videos pause and release decoder memory.
  Tasarım değişkenlerimizle çizilmiş tek video ve ses oynatıcısı (tarayıcının hazır denetimlerinin yerini alır).
  Mesaj balonlarında (kip="satirici"), tam ekran görüntüleyicide (kip="tam") ve gönderim önizlemesinde (kip="onizleme") kullanılır.
  - Video: oynat/duraklat, arabellekli sarma çubuğu (dokun + sürükle + önizleme zamanı), geçen/toplam süre, sessiz, 0.5–2× hız, tam ekran,
    destekleniyorsa PiP, telefonda çift dokunuşla ±10 sn, tek dokunuşla denetimleri aç/kapat (oynatılırken 3 sn sonra gizlenir), masaüstünde
    Boşluk/←/→/M/F kısayolları.
  - Ses / sesli mesaj: aynı dilde küçük oynatıcı (oynat/duraklat, etkileşimli dalga çubuğu, süre, hız, isteğe bağlı indirme).
  - Performans: satır içi videolar oynatılana dek hafif poster olarak kalır; görünmeyen video durur ve çözücü belleğini bırakır.
-->
<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from "svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import { titret } from "../dokunma";
  import { t } from "../i18n";
  import {
    aktifOynaticiBildir,
    aktifOynaticiBirak,
    arabellekOrani,
    dalgaCubuklari,
    hizYaz,
    medyaBellegiBirak,
    OYNATMA_HIZLARI,
    oynatmaSuresi,
    pipDestegiVar,
    sonrakiHiz,
    tamEkranDestegiVar,
  } from "./oynatici";

  let {
    tur = "video",
    kip = "satirici",
    src,
    poster = null,
    dosyaAdi = "",
    sureBilgisi = null,
    anahtar = "",
    otoOynat = false,
    baslangicZamani = 0,
    zorlaSessiz = false,
    basla = 0,
    bitis = null,
    aciklama = null,
    onTamEkran,
    onDenetimDegis,
    onZaman,
    onIndir,
  }: {
    tur?: "video" | "ses";
    kip?: "satirici" | "tam" | "onizleme";
    src: string;
    poster?: string | null;
    dosyaAdi?: string;
    sureBilgisi?: number | null;
    anahtar?: string;
    otoOynat?: boolean;
    baslangicZamani?: number;
    zorlaSessiz?: boolean;
    basla?: number;
    bitis?: number | null;
    aciklama?: string | null;
    onTamEkran?: (gecerliZaman: number) => void;
    onDenetimDegis?: (gorunur: boolean) => void;
    onZaman?: (zaman: number) => void;
    onIndir?: () => void;
  } = $props();

  let kok = $state<HTMLDivElement>();
  let videoEl = $state<HTMLVideoElement>();
  let sesEl = $state<HTMLAudioElement>();
  let cubukEl = $state<HTMLDivElement>();

  // Inline items stay lazy until tapped so a room full of videos allocates zero decoders until needed.
  // Satır içi öğeler dokunulana dek pasif kalır; videoyla dolu bir oda gerekmedikçe çözücü ayırmaz.
  let etkin = $state(untrack(() => kip !== "satirici" || otoOynat));
  let denemeSayaci = $state(0);
  let posterHatali = $state(false);

  // Playback state · Oynatma durumu
  let oynuyor = $state(false);
  let bitti = $state(false);
  let gecerliZaman = $state(untrack(() => Math.max(0, baslangicZamani || basla || 0)));
  let medyaSuresi = $state(0);
  let arabellek = $state(0);
  let sessiz = $state(untrack(() => zorlaSessiz));
  let hiz = $state(1);
  let yukleniyor = $state(false);
  let yukleniyorGoster = $state(false);
  let hatali = $state(false);
  let tamEkranda = $state(false);
  let pipte = $state(false);
  let hizMenusuAcik = $state(false);

  // Controls visibility & seek preview · Denetim görünürlüğü ve sarma önizlemesi
  let denetimlerAcik = $state(true);
  let surukleniyor = $state(false);
  let suruklemeOran = $state(0);
  let gezinmeOran = $state<number | null>(null);

  // Double-tap / keyboard seek feedback · Çift dokunuş / klavye atlama geri bildirimi
  let atlama = $state<{ yon: "geri" | "ileri"; sn: number; sayac: number } | null>(null);

  // Saved position across off-screen memory release · Ekran dışı bellek bırakma boyunca saklanan konum
  let bekleyenZaman: number | null = untrack(() => (baslangicZamani > 0 ? baslangicZamani : null));
  let bekleyenOynat = untrack(() => otoOynat);

  let gizleZamanlayici: ReturnType<typeof setTimeout> | undefined;
  let yukleZamanlayici: ReturnType<typeof setTimeout> | undefined;
  let atlamaZamanlayici: ReturnType<typeof setTimeout> | undefined;
  let tekTikZamanlayici: ReturnType<typeof setTimeout> | undefined;
  let sonDokunma = { t: 0, x: 0, y: 0, yon: "" as "" | "geri" | "ileri" };
  let baslangicNokta: { x: number; y: number } | null = null;

  const medyaEl = $derived<HTMLMediaElement | undefined>(tur === "video" ? videoEl : sesEl);
  const sinirBasla = $derived(Math.max(0, basla || 0));
  const sinirBitis = $derived(bitis !== null && bitis > sinirBasla ? bitis : null);
  const toplamSure = $derived(medyaSuresi > 0 ? medyaSuresi : (sureBilgisi && sureBilgisi > 0 ? sureBilgisi : 0));
  const aralikBas = $derived(kip === "onizleme" ? sinirBasla : 0);
  const aralikSon = $derived(kip === "onizleme" && sinirBitis !== null ? Math.min(sinirBitis, toplamSure || sinirBitis) : toplamSure);
  const gorunenSure = $derived(Math.max(0, aralikSon - aralikBas));
  const gorunenZaman = $derived(surukleniyor ? aralikBas + suruklemeOran * gorunenSure : gecerliZaman);
  const ilerlemeOrani = $derived(
    surukleniyor
      ? suruklemeOran
      : gorunenSure > 0
        ? Math.max(0, Math.min(1, (gecerliZaman - aralikBas) / gorunenSure))
        : 0,
  );
  const onizlemeOran = $derived(surukleniyor ? suruklemeOran : gezinmeOran);
  const onizlemeZaman = $derived(onizlemeOran !== null ? aralikBas + onizlemeOran * gorunenSure : 0);

  const denetimlerGorunur = $derived(
    tur === "ses" || denetimlerAcik || !oynuyor || yukleniyorGoster || hatali || surukleniyor || hizMenusuAcik,
  );
  const pipVar = $derived(tur === "video" && kip === "tam" && pipDestegiVar(videoEl));
  const tamEkranVar = $derived(tur === "video" && (kip === "satirici" ? Boolean(onTamEkran) : kip === "tam" && tamEkranDestegiVar()));
  const cubuklar = $derived(tur === "ses" ? dalgaCubuklari(anahtar || src || dosyaAdi || "ses", 28) : []);

  /** Exposed for composer trim handles to seek the preview frame directly. */
  /** Gönderim kesme tutacaklarının önizleme karesini doğrudan sarması için dışa açılır. */
  export function sar(sn: number) {
    const hedef = Math.max(0, Math.min(toplamSure || Infinity, sn));
    gecerliZaman = hedef;
    if (medyaEl && Number.isFinite(hedef)) {
      try {
        medyaEl.currentTime = hedef;
      } catch {
        bekleyenZaman = hedef;
      }
    } else {
      bekleyenZaman = hedef;
    }
  }

  export function duraklat() {
    medyaEl?.pause();
  }

  function koordinatDuraklat() {
    if (medyaEl && !medyaEl.paused) medyaEl.pause();
  }

  // Keep forced mute in sync with MedyaAkisi's mute toggle. · Zorunlu sessiz durumunu MedyaAkisi düğmesiyle eşle.
  $effect(() => {
    if (kip === "onizleme") sessiz = zorlaSessiz;
  });

  // Apply mute & speed directly to the active media element whenever they change.
  // Sessiz ve hız değerlerini değiştikçe etkin medya öğesine uygula.
  $effect(() => {
    const el = medyaEl;
    if (!el) return;
    el.muted = sessiz;
    el.playbackRate = hiz;
  });

  // Track Picture-in-Picture state via DOM listeners (avoids non-standard JSX event attribute types).
  // Resim içinde resim durumunu DOM dinleyicileriyle izle (standart dışı JSX olay tiplerinden kaçınır).
  $effect(() => {
    const el = videoEl;
    if (!el) {
      pipte = false;
      return;
    }
    const gir = () => (pipte = true);
    const cik = () => (pipte = false);
    el.addEventListener("enterpictureinpicture", gir);
    el.addEventListener("leavepictureinpicture", cik);
    return () => {
      el.removeEventListener("enterpictureinpicture", gir);
      el.removeEventListener("leavepictureinpicture", cik);
    };
  });

  // Notify parent viewer whenever control visibility changes so header/footer fade together.
  // Üst başlıkla birlikte solması için denetim görünürlüğü değiştikçe üst bileşene bildir.
  $effect(() => {
    onDenetimDegis?.(denetimlerGorunur);
  });

  // 400 ms delay before showing the loading indicator (avoids flashing on fast local cache).
  // Hızlı yerel önbellekte yanıp sönmeyi önlemek için yükleme göstergesini 400 ms geciktir.
  $effect(() => {
    clearTimeout(yukleZamanlayici);
    if (!yukleniyor || hatali) {
      yukleniyorGoster = false;
      return;
    }
    yukleZamanlayici = setTimeout(() => {
      yukleniyorGoster = true;
    }, 400);
    return () => clearTimeout(yukleZamanlayici);
  });

  // 3-second auto-hide timer: runs ONLY while playing and no menu/scrubbing is active.
  // 3 saniyelik kendiliğinden gizleme: YALNIZCA oynatılırken ve menü/sarma yokken çalışır.
  function zamanlayiciYenile() {
    clearTimeout(gizleZamanlayici);
    if (tur !== "video" || !oynuyor || !denetimlerAcik || surukleniyor || hizMenusuAcik || hatali || yukleniyor) return;
    gizleZamanlayici = setTimeout(() => {
      denetimlerAcik = false;
    }, 3000);
  }

  $effect(() => {
    void oynuyor;
    void denetimlerAcik;
    void surukleniyor;
    void hizMenusuAcik;
    void hatali;
    void yukleniyor;
    zamanlayiciYenile();
    return () => clearTimeout(gizleZamanlayici);
  });

  // Reset error & media state when the source changes (e.g. switching items).
  // Kaynak değiştiğinde (ör. öğeler arasında geçerken) hata ve oynatma durumunu sıfırla.
  let oncekiSrc = untrack(() => src);
  $effect(() => {
    if (src === oncekiSrc) return;
    oncekiSrc = src;
    hatali = false;
    posterHatali = false;
    oynuyor = false;
    bitti = false;
    arabellek = 0;
    medyaSuresi = 0;
    gecerliZaman = Math.max(0, baslangicZamani || basla || 0);
    bekleyenZaman = baslangicZamani > 0 ? baslangicZamani : null;
    bekleyenOynat = otoOynat;
    hizMenusuAcik = false;
    denetimlerAcik = true;
  });

  // Off-screen pause + decoder memory release for inline videos, plus page-visibility pause.
  // Satır içi videolar için ekran dışında duraklatma + çözücü belleğini bırakma ve sekme gizlenince duraklatma.
  onMount(() => {
    const gorunurlukDegisti = () => {
      if (document.visibilityState === "hidden" && tur === "video" && !pipte && videoEl && !videoEl.paused) {
        videoEl.pause();
      }
    };
    const tamEkranDegisti = () => {
      tamEkranda = Boolean(kok && document.fullscreenElement === kok);
    };
    document.addEventListener("visibilitychange", gorunurlukDegisti);
    document.addEventListener("fullscreenchange", tamEkranDegisti);

    let duraklatGozcu: IntersectionObserver | undefined;
    let bellekGozcu: IntersectionObserver | undefined;
    if (tur === "video" && kip === "satirici" && kok && typeof IntersectionObserver !== "undefined") {
      // Pause immediately when scrolled out of view. · Görünümden çıkınca hemen duraklat.
      duraklatGozcu = new IntersectionObserver(
        (girdiler) => {
          if (!girdiler[0]?.isIntersecting && !pipte && !tamEkranda && videoEl && !videoEl.paused) {
            videoEl.pause();
          }
        },
        { threshold: 0.1 },
      );
      duraklatGozcu.observe(kok);

      // Release decoder memory once comfortably off-screen so long chat rooms stay lean.
      // Uzun sohbet odaları hafif kalsın diye ekrandan epey uzaklaşınca çözücü belleğini bırak.
      bellekGozcu = new IntersectionObserver(
        (girdiler) => {
          if (!girdiler[0]?.isIntersecting && etkin && !pipte && !tamEkranda) {
            bekleyenZaman = gecerliZaman > 0.2 ? gecerliZaman : null;
            bekleyenOynat = false;
            oynuyor = false;
            yukleniyor = false;
            aktifOynaticiBirak(koordinatDuraklat);
            medyaBellegiBirak(videoEl);
            etkin = false;
          }
        },
        { rootMargin: "240px 0px", threshold: 0 },
      );
      bellekGozcu.observe(kok);
    }

    return () => {
      document.removeEventListener("visibilitychange", gorunurlukDegisti);
      document.removeEventListener("fullscreenchange", tamEkranDegisti);
      duraklatGozcu?.disconnect();
      bellekGozcu?.disconnect();
    };
  });

  onDestroy(() => {
    clearTimeout(gizleZamanlayici);
    clearTimeout(yukleZamanlayici);
    clearTimeout(atlamaZamanlayici);
    clearTimeout(tekTikZamanlayici);
    aktifOynaticiBirak(koordinatDuraklat);
    if (pipte && document.pictureInPictureElement === videoEl) {
      void document.exitPictureInPicture().catch(() => {});
    }
    medyaBellegiBirak(videoEl);
    medyaBellegiBirak(sesEl);
  });

  // ---- Playback actions · Oynatma eylemleri ----

  async function oynatBaslat() {
    if (hatali) {
      tekrarDene();
      return;
    }
    if (!etkin) {
      etkin = true;
      bekleyenOynat = true;
      yukleniyor = true;
      await tick();
    }
    const el = medyaEl;
    if (!el) return;
    if (bitti || (kip === "onizleme" && sinirBitis !== null && el.currentTime >= sinirBitis - 0.05)) {
      el.currentTime = aralikBas;
      gecerliZaman = aralikBas;
      bitti = false;
    } else if (kip === "onizleme" && el.currentTime < sinirBasla) {
      el.currentTime = sinirBasla;
      gecerliZaman = sinirBasla;
    }
    aktifOynaticiBildir(koordinatDuraklat);
    denetimlerAcik = true;
    try {
      await el.play();
      bekleyenOynat = false;
    } catch {
      // Autoplay or interrupted play: stay calm in paused state without showing a fatal error.
      // Otomatik oynatma engeli ya da yarıda kesilme: ölümcül hata göstermeden duraklatılmış kal.
      oynuyor = false;
      yukleniyor = false;
      bekleyenOynat = false;
    }
  }

  function oynatDuraklat() {
    if (oynuyor && medyaEl) {
      medyaEl.pause();
      denetimlerAcik = true;
    } else {
      void oynatBaslat();
    }
  }

  function tekrarDene() {
    hatali = false;
    yukleniyor = true;
    bitti = false;
    bekleyenOynat = true;
    denemeSayaci++;
  }

  function zamanaGit(sn: number) {
    const maks = aralikSon > 0 ? aralikSon : toplamSure;
    const hedef = Math.max(aralikBas, maks > 0 ? Math.min(maks, sn) : Math.max(0, sn));
    gecerliZaman = hedef;
    bitti = false;
    onZaman?.(hedef);
    if (medyaEl && Number.isFinite(hedef)) {
      try {
        medyaEl.currentTime = hedef;
      } catch {
        bekleyenZaman = hedef;
      }
    } else {
      bekleyenZaman = hedef;
    }
  }

  function saniyeAtla(fark: number, bildirimGoster = true) {
    const yeni = gecerliZaman + fark;
    zamanaGit(yeni);
    if (!bildirimGoster) return;
    const yon = fark < 0 ? "geri" : "ileri";
    const onceki = atlama && atlama.yon === yon ? atlama.sn : 0;
    const toplam = onceki + Math.abs(Math.round(fark));
    atlama = { yon, sn: toplam, sayac: (atlama?.sayac ?? 0) + 1 };
    clearTimeout(atlamaZamanlayici);
    atlamaZamanlayici = setTimeout(() => {
      atlama = null;
    }, 650);
  }

  function sessizDegistir() {
    sessiz = !sessiz;
    denetimlerAcik = true;
    zamanlayiciYenile();
  }

  function hizAyarla(yeni: number) {
    hiz = yeni;
    hizMenusuAcik = false;
    denetimlerAcik = true;
    zamanlayiciYenile();
  }

  function hizDugmesiTik() {
    if (tur === "video" && kip === "tam") {
      hizMenusuAcik = !hizMenusuAcik;
      denetimlerAcik = true;
    } else {
      hizAyarla(sonrakiHiz(hiz));
      titret("tik");
    }
  }

  async function tamEkranDegistir() {
    if (kip === "satirici") {
      const an = gecerliZaman;
      medyaEl?.pause();
      onTamEkran?.(an);
      return;
    }
    if (!kok || !tamEkranDestegiVar()) return;
    try {
      if (document.fullscreenElement === kok) await document.exitFullscreen();
      else await kok.requestFullscreen();
    } catch {
      /* ignore fullscreen rejection · tam ekran reddini yoksay */
    }
    denetimlerAcik = true;
    zamanlayiciYenile();
  }

  async function pipDegistir() {
    if (!videoEl || !pipDestegiVar(videoEl)) return;
    try {
      if (document.pictureInPictureElement === videoEl) await document.exitPictureInPicture();
      else await videoEl.requestPictureInPicture();
    } catch {
      /* ignore PiP rejection · PiP reddini yoksay */
    }
    denetimlerAcik = true;
    zamanlayiciYenile();
  }

  // ---- Media DOM events · Medya DOM olayları ----

  function ustveriGeldi(e: Event) {
    const el = e.currentTarget as HTMLMediaElement;
    if (Number.isFinite(el.duration) && el.duration > 0) medyaSuresi = el.duration;
    arabellek = arabellekOrani(el, medyaSuresi || toplamSure);
    el.muted = sessiz;
    el.playbackRate = hiz;
    if (bekleyenZaman !== null && bekleyenZaman > 0) {
      try {
        el.currentTime = Math.min(bekleyenZaman, medyaSuresi || bekleyenZaman);
        gecerliZaman = el.currentTime;
      } catch {
        /* wait for canplay · canplay'i bekle */
      }
      bekleyenZaman = null;
    }
    if (bekleyenOynat) {
      bekleyenOynat = false;
      void oynatBaslat();
    }
  }

  function hazirGeldi(e: Event) {
    const el = e.currentTarget as HTMLMediaElement;
    yukleniyor = false;
    hatali = false;
    arabellek = arabellekOrani(el, medyaSuresi || toplamSure);
  }

  function zamanIlerledi(e: Event) {
    const el = e.currentTarget as HTMLMediaElement;
    if (!surukleniyor) gecerliZaman = el.currentTime;
    onZaman?.(el.currentTime);
    arabellek = arabellekOrani(el, medyaSuresi || toplamSure);
    if (kip === "onizleme" && sinirBitis !== null && el.currentTime >= sinirBitis) {
      el.pause();
      el.currentTime = sinirBasla;
      gecerliZaman = sinirBasla;
    }
  }

  function arabellekGuncelle(e: Event) {
    const el = e.currentTarget as HTMLMediaElement;
    arabellek = arabellekOrani(el, medyaSuresi || toplamSure);
  }

  function oynamaBasladi() {
    oynuyor = true;
    bitti = false;
    yukleniyor = false;
    hatali = false;
    aktifOynaticiBildir(koordinatDuraklat);
  }

  function oynamaDurdu() {
    oynuyor = false;
    yukleniyor = false;
    aktifOynaticiBirak(koordinatDuraklat);
  }

  function oynamaBitti() {
    oynuyor = false;
    bitti = true;
    yukleniyor = false;
    denetimlerAcik = true;
    aktifOynaticiBirak(koordinatDuraklat);
  }

  function medyaHata() {
    // Ignore spurious error right after releasing src intentionally. · Kaynak bilerek bırakıldığında çıkan hatayı yoksay.
    if (!etkin) return;
    oynuyor = false;
    yukleniyor = false;
    hatali = true;
    denetimlerAcik = true;
    aktifOynaticiBirak(koordinatDuraklat);
  }

  // ---- Seek bar / waveform pointer interaction · Sarma çubuğu / dalga işaretçi etkileşimi ----

  function konumOrani(clientX: number): number {
    if (!cubukEl) return 0;
    const r = cubukEl.getBoundingClientRect();
    if (r.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width));
  }

  function cubukBasla(e: PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    hizMenusuAcik = false;
    surukleniyor = true;
    suruklemeOran = konumOrani(e.clientX);
    denetimlerAcik = true;
    if (!etkin) {
      etkin = true;
      bekleyenZaman = aralikBas + suruklemeOran * gorunenSure;
    } else if (gorunenSure > 0) {
      zamanaGit(aralikBas + suruklemeOran * gorunenSure);
    }
  }

  function cubukHareket(e: PointerEvent) {
    if (surukleniyor) {
      e.stopPropagation();
      suruklemeOran = konumOrani(e.clientX);
      if (gorunenSure > 0) zamanaGit(aralikBas + suruklemeOran * gorunenSure);
    } else if (e.pointerType === "mouse" && gorunenSure > 0) {
      gezinmeOran = konumOrani(e.clientX);
    }
  }

  function cubukBirak(e: PointerEvent) {
    if (!surukleniyor) return;
    e.stopPropagation();
    suruklemeOran = konumOrani(e.clientX);
    if (gorunenSure > 0) zamanaGit(aralikBas + suruklemeOran * gorunenSure);
    surukleniyor = false;
    zamanlayiciYenile();
  }

  function cubukCik() {
    gezinmeOran = null;
  }

  function cubukTus(e: KeyboardEvent) {
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      saniyeAtla(-5, tur === "video");
    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      saniyeAtla(5, tur === "video");
    } else if (e.key === "Home") {
      e.preventDefault();
      e.stopPropagation();
      zamanaGit(aralikBas);
    } else if (e.key === "End" && aralikSon > 0) {
      e.preventDefault();
      e.stopPropagation();
      zamanaGit(aralikSon);
    }
  }

  // ---- Video surface tap & double-tap ±10s · Video yüzeyi dokunma ve çift dokunuş ±10 sn ----

  function yuzeyBas(e: PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    baslangicNokta = { x: e.clientX, y: e.clientY };
  }

  function yuzeyBirak(e: PointerEvent) {
    if (!baslangicNokta) return;
    const mesafe = Math.hypot(e.clientX - baslangicNokta.x, e.clientY - baslangicNokta.y);
    baslangicNokta = null;
    if (mesafe > 12) return;

    if (hizMenusuAcik) {
      hizMenusuAcik = false;
      return;
    }

    if (e.pointerType === "mouse") {
      // Desktop: click plays/pauses; double-click toggles fullscreen. · Masaüstü: tık oynat/duraklat; çift tık tam ekran.
      const simdi = performance.now();
      const cift = simdi - sonDokunma.t < 280 && Math.hypot(e.clientX - sonDokunma.x, e.clientY - sonDokunma.y) < 28;
      sonDokunma = { t: simdi, x: e.clientX, y: e.clientY, yon: "" };
      if (cift && tamEkranVar) {
        sonDokunma.t = 0;
        clearTimeout(tekTikZamanlayici);
        void tamEkranDegistir();
        return;
      }
      clearTimeout(tekTikZamanlayici);
      tekTikZamanlayici = setTimeout(() => {
        oynatDuraklat();
      }, tamEkranVar ? 180 : 0);
      return;
    }

    // Touch / pen: double-tap left/right = ±10s; single tap toggles controls.
    // Dokunmatik / kalem: sol/sağ yarıya çift dokunuş = ±10 sn; tek dokunuş denetimleri açıp kapatır.
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const yon: "geri" | "ileri" = e.clientX - r.left < r.width / 2 ? "geri" : "ileri";
    const simdi = performance.now();
    const cift =
      etkin &&
      simdi - sonDokunma.t < 300 &&
      sonDokunma.yon === yon &&
      Math.hypot(e.clientX - sonDokunma.x, e.clientY - sonDokunma.y) < 72;
    sonDokunma = { t: simdi, x: e.clientX, y: e.clientY, yon };
    clearTimeout(tekTikZamanlayici);

    if (cift) {
      saniyeAtla(yon === "geri" ? -10 : 10, true);
      titret("tik");
      return;
    }

    if (!etkin) {
      void oynatBaslat();
      return;
    }

    tekTikZamanlayici = setTimeout(() => {
      denetimlerAcik = !denetimlerAcik;
      if (denetimlerAcik) zamanlayiciYenile();
    }, 240);
  }

  function fareHareket(e: PointerEvent) {
    if (e.pointerType !== "mouse" || tur !== "video") return;
    if (!denetimlerAcik) denetimlerAcik = true;
    zamanlayiciYenile();
  }

  // ---- Desktop keyboard shortcuts (Space / ← / → / M / F) · Masaüstü klavye kısayolları ----

  function klavye(e: KeyboardEvent) {
    if (tur !== "video" || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    // Only capture globally in full viewer mode; inline players respond when focused.
    // Tam ekranda küresel olarak yakala; satır içi oynatıcı yalnızca odaklıyken yanıt verir.
    const hedef = e.target as HTMLElement | null;
    if (kip !== "tam" && (!kok || !kok.contains(hedef))) return;
    if (hedef?.closest("input, textarea, select, [contenteditable='true']")) return;

    const tus = e.key;
    if (tus === " " || e.code === "Space") {
      if (hedef?.closest("button, [role='menuitemradio']")) return;
      e.preventDefault();
      e.stopPropagation();
      oynatDuraklat();
      return;
    }
    if (tus === "ArrowLeft") {
      e.preventDefault();
      e.stopPropagation();
      denetimlerAcik = true;
      saniyeAtla(-5, true);
      zamanlayiciYenile();
      return;
    }
    if (tus === "ArrowRight") {
      e.preventDefault();
      e.stopPropagation();
      denetimlerAcik = true;
      saniyeAtla(5, true);
      zamanlayiciYenile();
      return;
    }
    if (tus === "m" || tus === "M") {
      e.preventDefault();
      e.stopPropagation();
      sessizDegistir();
      return;
    }
    if ((tus === "f" || tus === "F") && tamEkranVar) {
      e.preventDefault();
      e.stopPropagation();
      void tamEkranDegistir();
    }
  }
</script>

<svelte:window onkeydown={klavye} />

{#if tur === "ses"}
  <!-- ===== Audio / voice note player · Ses / sesli mesaj oynatıcısı ===== -->
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="ses-kart" class:onizleme={kip === "onizleme"} onclick={(e) => e.stopPropagation()}>
    {#if etkin}
      {#key `${src}:${denemeSayaci}`}
        <audio
          bind:this={sesEl}
          {src}
          preload="metadata"
          onloadedmetadata={ustveriGeldi}
          onloadeddata={hazirGeldi}
          oncanplay={hazirGeldi}
          ontimeupdate={zamanIlerledi}
          onprogress={arabellekGuncelle}
          onwaiting={() => (yukleniyor = true)}
          onstalled={() => (yukleniyor = true)}
          onplay={oynamaBasladi}
          onpause={oynamaDurdu}
          onended={oynamaBitti}
          onerror={medyaHata}
        ></audio>
      {/key}
    {/if}

    <button
      type="button"
      class="ses-oynat"
      onclick={oynatDuraklat}
      aria-label={hatali ? t("medya.tekrarDene") : oynuyor ? t("medya.duraklat") : t("medya.oynat")}
    >
      {#if yukleniyorGoster}
        <span class="yuklenme"></span>
      {:else if hatali}
        <Ikon ad="yenile" boyut={20} />
      {:else}
        <Ikon ad={oynuyor ? "duraklat" : "oynat"} boyut={20} />
      {/if}
    </button>

    <div class="ses-orta">
      {#if hatali}
        <div class="ses-hata">
          <Ikon ad="uyari" boyut={16} />
          <span>{t("medya.sesHata")}</span>
        </div>
      {:else}
        <div
          bind:this={cubukEl}
          class="dalga"
          role="slider"
          tabindex="0"
          aria-label={t("medya.sesCubugu")}
          aria-valuemin={0}
          aria-valuemax={Math.round(gorunenSure)}
          aria-valuenow={Math.round(gorunenZaman - aralikBas)}
          aria-valuetext={oynatmaSuresi(gorunenZaman - aralikBas)}
          onpointerdown={cubukBasla}
          onpointermove={cubukHareket}
          onpointerup={cubukBirak}
          onpointercancel={cubukBirak}
          onkeydown={cubukTus}
        >
          {#each cubuklar as boy, i (i)}
            {@const oran = (i + 0.5) / cubuklar.length}
            <span
              class="dalga-cubuk"
              class:calindi={oran <= ilerlemeOrani}
              class:tampon={oran > ilerlemeOrani && oran <= arabellek}
              style:height="{Math.round(boy * 100)}%"
            ></span>
          {/each}
        </div>
        <div class="ses-alt">
          <span class="zaman">
            {oynatmaSuresi(gorunenZaman - aralikBas)}{#if gorunenSure > 0} / {oynatmaSuresi(gorunenSure)}{/if}
          </span>
          {#if dosyaAdi && !oynuyor && gecerliZaman === 0}
            <span class="ses-ad">{dosyaAdi}</span>
          {/if}
        </div>
      {/if}
    </div>

    {#if !hatali}
      <button
        type="button"
        class="hiz-hap"
        class:aktif={hiz !== 1}
        onclick={hizDugmesiTik}
        aria-label={t("medya.hizSec", { hiz: hizYaz(hiz) })}
      >
        <span>{hizYaz(hiz)}</span>
      </button>
    {/if}

    {#if onIndir}
      <button type="button" class="ses-ek" onclick={onIndir} aria-label={t("medya.indir")}>
        <Ikon ad="indir" boyut={18} />
      </button>
    {/if}
  </div>
{:else}
  <!-- ===== Video player (inline bubble, full-screen viewer, or composer preview) · Video oynatıcısı ===== -->
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <!-- Focusable so the desktop shortcuts (space, arrows, M, F) reach the player. · Masaüstü kısayolları (boşluk, oklar, M, F) oynatıcıya ulaşsın diye odaklanabilir. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    bind:this={kok}
    class="video-oynatici"
    class:tam={kip === "tam"}
    class:satirici={kip === "satirici"}
    class:onizleme={kip === "onizleme"}
    class:tam-ekranda={tamEkranda}
    role="region"
    aria-label={dosyaAdi || t("medya.sarmaCubugu")}
    tabindex={kip === "satirici" ? 0 : -1}
    onpointermove={fareHareket}
    onclick={(e) => e.stopPropagation()}
  >
    {#if etkin}
      {#key `${src}:${denemeSayaci}`}
        <!-- svelte-ignore a11y_media_has_caption -->
        <video
          bind:this={videoEl}
          class="medya"
          {src}
          poster={poster && !posterHatali ? poster : undefined}
          playsinline
          preload={kip === "satirici" ? "auto" : "metadata"}
          onloadedmetadata={ustveriGeldi}
          onloadeddata={hazirGeldi}
          oncanplay={hazirGeldi}
          ontimeupdate={zamanIlerledi}
          onprogress={arabellekGuncelle}
          onwaiting={() => (yukleniyor = true)}
          onstalled={() => (yukleniyor = true)}
          onplay={oynamaBasladi}
          onpause={oynamaDurdu}
          onended={oynamaBitti}
          onerror={medyaHata}
        ></video>
      {/key}
    {:else}
      <!-- Lightweight poster before first play (zero video decoders in RAM) · İlk oynatmaya dek hafif poster -->
      <div class="poster-kap">
        {#if poster && !posterHatali}
          <img
            src={poster}
            alt={dosyaAdi}
            draggable="false"
            onerror={() => (posterHatali = true)}
          />
        {:else}
          <span class="poster-yedek" aria-hidden="true"><Ikon ad="galeri" boyut={28} /></span>
        {/if}
      </div>
    {/if}

    <!-- Gesture surface: tap to toggle controls (touch) or play/pause (mouse), double-tap ±10s -->
    <!-- Hareket yüzeyi: dokunmatikte tek dokunuş denetimleri aç/kapat (farede oynat/duraklat), çift dokunuş ±10 sn -->
    <div
      class="yuzey"
      role="presentation"
      onpointerdown={yuzeyBas}
      onpointerup={yuzeyBirak}
      onpointercancel={() => (baslangicNokta = null)}
    ></div>

    <!-- Double-tap / keyboard seek feedback pill · Çift dokunuş / klavye atlama geri bildirimi -->
    {#if atlama}
      {#key atlama.sayac}
        <div class="atlama" class:geri={atlama.yon === "geri"} class:ileri={atlama.yon === "ileri"} aria-live="polite">
          <Ikon ad={atlama.yon === "geri" ? "geriOn" : "ileriOn"} boyut={22} />
          <span>{t(atlama.yon === "geri" ? "medya.geriAtla" : "medya.ileriAtla", { sn: atlama.sn })}</span>
        </div>
      {/key}
    {/if}

    <!-- Error state with working retry · Çalışan tekrar dene düğmeli hata hâli -->
    {#if hatali}
      <div class="durum-katman" role="alert">
        <div class="hata-kart">
          <Ikon ad="uyari" boyut={26} />
          <p>{t("medya.videoHata")}</p>
          <button type="button" class="tekrar-dugme" onclick={tekrarDene}>
            <Ikon ad="yenile" boyut={18} />
            <span>{t("medya.tekrarDene")}</span>
          </button>
        </div>
      </div>
    {:else if yukleniyorGoster}
      <div class="durum-katman" role="status" aria-label={t("medya.yukleniyor")}>
        <span class="merkez-kap"><span class="yuklenme"></span></span>
      </div>
    {:else if !oynuyor}
      <button
        type="button"
        class="merkez-oynat"
        onclick={oynatDuraklat}
        aria-label={bitti ? t("medya.tekrarOynat") : t("medya.oynat")}
      >
        <Ikon ad={bitti ? "yenile" : "oynat"} boyut={kip === "tam" ? 30 : 26} />
      </button>
    {/if}

    <!-- Idle inline badges (duration + quick open fullscreen) before playback starts -->
    <!-- Oynatma başlamadan önce boşta satır içi rozetler (süre + hızlı tam ekran) -->
    {#if !etkin && kip === "satirici"}
      {#if gorunenSure > 0}
        <span class="pasif-sure">{oynatmaSuresi(gorunenSure)}</span>
      {/if}
      {#if tamEkranVar}
        <button type="button" class="pasif-tam" onclick={tamEkranDegistir} aria-label={t("medya.tamEkran")}>
          <Ikon ad="tamEkran" boyut={18} />
        </button>
      {/if}
    {:else if !hatali}
      <!-- Custom controls bar (fades out after 3s while playing) · Özel denetim çubuğu (oynatılırken 3 sn sonra solar) -->
      <div class="denetimler" class:gizli={!denetimlerGorunur}>
        {#if aciklama && kip === "tam"}
          <p class="video-aciklama">{aciklama}</p>
        {/if}

        <!-- Elapsed / total time sits above the seek bar on compact inline bubbles so buttons never crowd -->
        <!-- Düğmeler sıkışmasın diye küçük satır içi balonlarda geçen/toplam süre sarma çubuğunun üstünde durur -->
        {#if kip === "satirici"}
          <div class="satirici-zaman">
            <span class="zaman">{oynatmaSuresi(gorunenZaman - aralikBas)}</span>
            {#if gorunenSure > 0}<span class="zaman">{oynatmaSuresi(gorunenSure)}</span>{/if}
          </div>
        {/if}

        <!-- Seek bar with buffer track, played track, thumb and preview timestamp -->
        <!-- Arabellek izi, oynatılan iz, tutacak ve önizleme zamanlı sarma çubuğu -->
        <div
          bind:this={cubukEl}
          class="sarma"
          class:aktif={surukleniyor}
          role="slider"
          tabindex="0"
          aria-label={t("medya.sarmaCubugu")}
          aria-valuemin={0}
          aria-valuemax={Math.round(gorunenSure)}
          aria-valuenow={Math.round(gorunenZaman - aralikBas)}
          aria-valuetext={oynatmaSuresi(gorunenZaman - aralikBas)}
          onpointerdown={cubukBasla}
          onpointermove={cubukHareket}
          onpointerup={cubukBirak}
          onpointercancel={cubukBirak}
          onpointerleave={cubukCik}
          onkeydown={cubukTus}
        >
          {#if onizlemeOran !== null && gorunenSure > 0}
            <span class="onizleme-zaman" style:left="clamp(26px, {onizlemeOran * 100}%, calc(100% - 26px))">
              {oynatmaSuresi(onizlemeZaman - aralikBas)}
            </span>
          {/if}
          <span class="iz">
            <span class="arabellek" style:transform="scaleX({arabellek})"></span>
            <span class="dolgu" style:transform="scaleX({ilerlemeOrani})"></span>
          </span>
          <span class="tutac" style:left="{ilerlemeOrani * 100}%"></span>
        </div>

        <div class="alt-satir">
          <div class="sol">
            <button
              type="button"
              class="dugme"
              onclick={oynatDuraklat}
              aria-label={oynuyor ? t("medya.duraklat") : bitti ? t("medya.tekrarOynat") : t("medya.oynat")}
            >
              <Ikon ad={oynuyor ? "duraklat" : bitti ? "yenile" : "oynat"} boyut={20} />
            </button>

            {#if kip !== "onizleme"}
              <button
                type="button"
                class="dugme"
                onclick={sessizDegistir}
                aria-pressed={sessiz}
                aria-label={sessiz ? t("medya.sesAc") : t("medya.sesKapat")}
              >
                <Ikon ad={sessiz ? "sesYok" : "hoparlor"} boyut={20} />
              </button>
            {/if}

            {#if kip !== "satirici"}
              <span class="zaman">
                {oynatmaSuresi(gorunenZaman - aralikBas)}{#if gorunenSure > 0} / {oynatmaSuresi(gorunenSure)}{/if}
              </span>
            {/if}
          </div>

          <div class="sag">
            <div class="hiz-kutu">
              <button
                type="button"
                class="dugme hiz-dugme"
                class:aktif={hiz !== 1}
                onclick={hizDugmesiTik}
                aria-haspopup={kip === "tam" ? "menu" : undefined}
                aria-expanded={kip === "tam" ? hizMenusuAcik : undefined}
                aria-label={t("medya.hizSec", { hiz: hizYaz(hiz) })}
              >
                <span>{hizYaz(hiz)}</span>
              </button>

              {#if hizMenusuAcik && kip === "tam"}
                <div class="hiz-menu" role="menu" aria-label={t("medya.hiz")}>
                  {#each OYNATMA_HIZLARI as h (h)}
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={Math.abs(hiz - h) < 0.01}
                      class="hiz-secenek"
                      class:secili={Math.abs(hiz - h) < 0.01}
                      onclick={() => hizAyarla(h)}
                    >
                      <span>{hizYaz(h)}</span>
                      {#if Math.abs(hiz - h) < 0.01}<Ikon ad="onay" boyut={16} />{/if}
                    </button>
                  {/each}
                </div>
              {/if}
            </div>

            {#if pipVar}
              <button
                type="button"
                class="dugme"
                class:aktif={pipte}
                onclick={pipDegistir}
                aria-pressed={pipte}
                aria-label={pipte ? t("medya.pipCik") : t("medya.pip")}
              >
                <Ikon ad="resimIcindeResim" boyut={20} />
              </button>
            {/if}

            {#if tamEkranVar}
              <button
                type="button"
                class="dugme"
                onclick={tamEkranDegistir}
                aria-label={tamEkranda ? t("medya.tamEkranCik") : t("medya.tamEkran")}
              >
                <Ikon ad={tamEkranda ? "tamEkranCik" : "tamEkran"} boyut={20} />
              </button>
            {/if}
          </div>
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  /* ---- Video player · Video oynatıcısı ---- */
  .video-oynatici {
    position: relative;
    width: 100%;
    height: 100%;
    min-width: 0;
    overflow: hidden;
    background: var(--yuzey-1);
    color: var(--yazi);
    user-select: none;
    outline: none;
  }
  .video-oynatici.satirici {
    border-radius: 12px;
  }
  .video-oynatici.onizleme {
    border-radius: 12px;
    max-width: 100%;
    max-height: 100%;
  }
  .video-oynatici.tam,
  .video-oynatici.tam-ekranda {
    background: var(--zemin);
    border-radius: 0;
  }
  .video-oynatici:focus-visible {
    outline: 2px solid var(--vurgu);
    outline-offset: -2px;
  }

  .medya,
  .poster-kap {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .medya {
    object-fit: contain;
    display: block;
    background: var(--zemin);
  }
  .poster-kap {
    display: grid;
    place-items: center;
    background: var(--yuzey-3);
  }
  .poster-kap img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .poster-yedek {
    color: var(--yazi-2);
    display: grid;
    place-items: center;
  }

  .yuzey {
    position: absolute;
    inset: 0;
    z-index: 1;
    touch-action: manipulation;
  }

  /* Center play / loading / error overlays · Merkez oynat / yükleniyor / hata katmanları */
  .merkez-oynat {
    position: absolute;
    z-index: 2;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 56px;
    height: 56px;
    border-radius: 50%;
    border: 1px solid var(--kenar);
    background: color-mix(in srgb, var(--zemin) 82%, transparent);
    color: var(--yazi);
    box-shadow: var(--kat-2);
    display: grid;
    place-items: center;
    transition: opacity var(--sure-hizli) var(--egri-cikis), transform var(--sure-hizli) var(--egri-cikis);
  }
  .merkez-kap {
    width: 56px;
    height: 56px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--zemin) 82%, transparent);
    color: var(--yazi);
    display: grid;
    place-items: center;
  }

  .durum-katman {
    position: absolute;
    inset: 0;
    z-index: 3;
    display: grid;
    place-items: center;
    padding: 16px;
    background: color-mix(in srgb, var(--zemin) 56%, transparent);
  }
  .hata-kart {
    max-width: 260px;
    padding: 16px;
    border-radius: 16px;
    background: var(--yuzey-2);
    border: 1px solid var(--kenar);
    color: var(--yazi);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    text-align: center;
    font-size: 0.875rem;
  }
  .hata-kart p {
    margin: 0;
    color: var(--yazi-2);
  }
  .tekrar-dugme {
    min-height: 44px;
    padding: 0 16px;
    border-radius: 12px;
    background: var(--vurgu);
    color: var(--vurgu-ustu);
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
  }

  /* Double-tap / keyboard seek feedback · Çift dokunuş / klavye atlama geri bildirimi */
  .atlama {
    position: absolute;
    z-index: 3;
    top: 50%;
    transform: translateY(-50%);
    padding: 10px 14px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--zemin) 84%, transparent);
    color: var(--yazi);
    border: 1px solid var(--kenar-ince);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 0.875rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    pointer-events: none;
    animation: atla-gorun var(--sure-orta) var(--egri-ac);
  }
  .atlama.geri {
    left: 16px;
  }
  .atlama.ileri {
    right: 16px;
  }
  @keyframes atla-gorun {
    from {
      opacity: 0;
      transform: translateY(-50%) scale(0.9);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .atlama {
      animation: none;
    }
  }
  :global([data-az-animasyon]) .atlama {
    animation: none;
  }

  /* Idle poster badges · Boşta poster rozetleri */
  .pasif-sure {
    position: absolute;
    z-index: 2;
    left: 8px;
    bottom: 8px;
    padding: 2px 8px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--zemin) 82%, transparent);
    color: var(--yazi);
    font-size: 0.75rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
  }
  .pasif-tam {
    position: absolute;
    z-index: 2;
    right: 4px;
    bottom: 4px;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: color-mix(in srgb, var(--zemin) 78%, transparent);
    color: var(--yazi);
    display: grid;
    place-items: center;
  }

  /* Bottom controls chrome · Alt denetim çubuğu */
  .denetimler {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 4;
    padding: 6px 8px 6px;
    background: color-mix(in srgb, var(--zemin) 84%, transparent);
    border-top: 1px solid color-mix(in srgb, var(--kenar) 45%, transparent);
    display: flex;
    flex-direction: column;
    gap: 2px;
    opacity: 1;
    transition: opacity var(--sure-orta) var(--egri-cikis);
  }
  .video-oynatici.tam .denetimler,
  .video-oynatici.tam-ekranda .denetimler {
    padding: 8px 12px calc(10px + env(safe-area-inset-bottom));
  }
  .denetimler.gizli {
    opacity: 0;
    pointer-events: none;
  }
  .video-aciklama {
    margin: 0 4px 4px;
    font-size: 0.875rem;
    line-height: 1.35;
    max-height: 4.2em;
    overflow: auto;
    overflow-wrap: anywhere;
    color: var(--yazi);
  }
  .satirici-zaman {
    display: flex;
    justify-content: space-between;
    padding: 0 4px;
    margin-bottom: -10px;
    pointer-events: none;
  }

  /* Seek bar (44px touch target around a crisp 4px track) · Sarma çubuğu (4px çizgi çevresinde 44px dokunma alanı) */
  .sarma {
    position: relative;
    height: 44px;
    margin: 0 4px;
    display: flex;
    align-items: center;
    touch-action: none;
    cursor: pointer;
  }
  .sarma:focus-visible {
    outline: 2px solid var(--vurgu);
    outline-offset: -4px;
    border-radius: 8px;
  }
  .iz {
    position: relative;
    width: 100%;
    height: 4px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--yazi) 22%, transparent);
    overflow: hidden;
  }
  .sarma.aktif .iz {
    height: 6px;
  }
  .arabellek,
  .dolgu {
    position: absolute;
    inset: 0;
    transform-origin: left center;
    border-radius: 999px;
  }
  .arabellek {
    background: color-mix(in srgb, var(--yazi) 42%, transparent);
  }
  .dolgu {
    background: var(--vurgu);
  }
  .tutac {
    position: absolute;
    top: 50%;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--vurgu);
    border: 2px solid var(--zemin);
    transform: translate(-50%, -50%);
    pointer-events: none;
    transition: transform var(--sure-hizli) var(--egri-cikis);
  }
  .sarma.aktif .tutac {
    transform: translate(-50%, -50%) scale(1.2);
  }
  .onizleme-zaman {
    position: absolute;
    bottom: calc(100% - 4px);
    transform: translateX(-50%);
    padding: 3px 8px;
    border-radius: 8px;
    background: var(--yuzey-3);
    color: var(--yazi);
    border: 1px solid var(--kenar);
    box-shadow: var(--kat-1);
    font-size: 0.75rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    pointer-events: none;
  }

  .alt-satir {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    min-width: 0;
    margin-top: -6px;
  }
  .sol,
  .sag {
    display: flex;
    align-items: center;
    gap: 2px;
    min-width: 0;
  }
  .dugme {
    min-width: 44px;
    height: 44px;
    padding: 0 8px;
    border-radius: 12px;
    color: var(--yazi);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    white-space: nowrap;
    flex: none;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .dugme:hover {
      background: color-mix(in srgb, var(--yazi) 12%, transparent);
    }
  }
  .dugme.aktif {
    background: var(--ton);
    color: var(--ton-ustu);
  }
  .hiz-dugme {
    font-size: 0.8125rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .zaman {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--yazi-2);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .video-oynatici .zaman {
    color: var(--yazi);
  }

  /* Speed popover anchored above the speed button · Hız düğmesinin üstüne demirli açılır menü */
  .hiz-kutu {
    position: relative;
    flex: none;
  }
  .hiz-menu {
    position: absolute;
    right: 0;
    bottom: calc(100% + 8px);
    min-width: 112px;
    padding: 6px;
    border-radius: 14px;
    background: var(--yuzey-3);
    border: 1px solid var(--kenar);
    box-shadow: var(--kat-2);
    display: grid;
    gap: 2px;
    z-index: 6;
  }
  .hiz-secenek {
    min-height: 44px;
    padding: 0 12px;
    border-radius: 10px;
    color: var(--yazi);
    font-size: 0.875rem;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    white-space: nowrap;
  }
  .hiz-secenek.secili {
    background: var(--ton);
    color: var(--ton-ustu);
    font-weight: 600;
  }
  @media (hover: hover) {
    .hiz-secenek:not(.secili):hover {
      background: var(--yuzey-2);
    }
  }

  /* ---- Audio / voice message player · Ses / sesli mesaj oynatıcısı ---- */
  .ses-kart {
    display: flex;
    align-items: center;
    gap: 8px;
    width: min(296px, 100%);
    max-width: 100%;
    min-width: 0;
    padding: 4px;
    border-radius: 14px;
    color: var(--yazi);
  }
  .ses-kart.onizleme {
    width: min(340px, 100%);
    padding: 12px;
    background: var(--yuzey-2);
    border: 1px solid var(--kenar-ince);
  }
  .ses-oynat {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--vurgu);
    color: var(--vurgu-ustu);
    display: grid;
    place-items: center;
  }
  .ses-orta {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2px;
  }
  .dalga {
    height: 44px;
    margin: -6px 0 -8px;
    padding: 8px 0;
    display: flex;
    align-items: center;
    gap: 2px;
    touch-action: none;
    cursor: pointer;
  }
  .dalga:focus-visible {
    outline: 2px solid var(--vurgu);
    outline-offset: 0;
    border-radius: 6px;
  }
  .dalga-cubuk {
    flex: 1 1 0;
    min-width: 2px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--yazi) 26%, transparent);
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  .dalga-cubuk.tampon {
    background: color-mix(in srgb, var(--yazi) 44%, transparent);
  }
  .dalga-cubuk.calindi {
    background: var(--vurgu);
  }
  .ses-alt {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .ses-ad {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.75rem;
    color: var(--yazi-2);
  }
  .ses-hata {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--hata);
    font-size: 0.8125rem;
  }
  .hiz-hap {
    flex: none;
    min-width: 44px;
    height: 44px;
    padding: 0 6px;
    border-radius: 12px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--yazi);
    font-size: 0.75rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .hiz-hap span {
    padding: 4px 7px;
    border-radius: 999px;
    background: var(--yuzey-3);
  }
  .hiz-hap.aktif span {
    background: var(--ton);
    color: var(--ton-ustu);
  }
  .ses-ek {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    color: var(--yazi-2);
    display: grid;
    place-items: center;
  }
  @media (hover: hover) {
    .ses-ek:hover {
      background: var(--yuzey-3);
      color: var(--yazi);
    }
  }
</style>
