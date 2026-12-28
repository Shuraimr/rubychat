<!--
  Unified custom video and audio player styled with rubychat's design tokens (replaces browser <video controls> / <audio controls>).
  Used in message bubbles (kip="satirici"), the full-screen viewer (kip="tam"), and the composer preview (kip="onizleme").
  - Video: play/pause, buffered seek bar (tap + drag + preview timestamp), elapsed/total time, session-remembered volume & mute
    (inline expanding desktop slider on hover/focus/wheel, mute button on phones), 0.5–2× speed, download (direct or in ⋮ when narrow),
    fullscreen, PiP when supported, double-tap/double-click ±10s with accumulation, single-tap toggle controls (3s auto-hide only while
    playing), focused desktop keyboard shortcuts (←/→ ∓5s, J/L ∓10s, K/Space play/pause, M mute, F fullscreen).
  - Audio / voice notes: compact player in the same visual language (play/pause, interactive waveform bar, time, speed, optional download).
  - Performance: inline videos stay as a lightweight poster until played; off-screen videos pause and release decoder memory.
  Tasarım değişkenlerimizle çizilmiş tek video ve ses oynatıcısı (tarayıcının hazır denetimlerinin yerini alır).
  Mesaj balonlarında (kip="satirici"), tam ekran görüntüleyicide (kip="tam") ve gönderim önizlemesinde (kip="onizleme") kullanılır.
  - Video: oynat/duraklat, arabellekli sarma çubuğu (dokun + sürükle + önizleme zamanı), geçen/toplam süre, oturumda hatırlanan ses düzeyi
    ve sessiz (masaüstünde çubuk içinde genişleyen kaydırıcı, telefonda sessiz düğmesi), 0.5–2× hız, indir (dar ekranda ⋮ içinde),
    tam ekran, destekleniyorsa PiP, biriken çift dokunuş/çift tık ±10 sn, tek dokunuş denetimleri aç/kapat (oynatılırken 3 sn sonra gizlenir),
    odaklı masaüstü klavye kısayolları (←/→ ∓5 sn, J/L ∓10 sn, K/Boşluk oynat/duraklat, M sessiz, F tam ekran).
  - Ses / sesli mesaj: aynı dilde küçük oynatıcı (oynat/duraklat, etkileşimli dalga çubuğu, süre, hız, isteğe bağlı indirme).
  - Performans: satır içi videolar oynatılana dek hafif poster olarak kalır; görünmeyen video durur ve çözücü belleğini bırakır.
-->
<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from "svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import { titret } from "../dokunma";
  import { t } from "../i18n";
  import { medyaOynatilamadi } from "../api/komutlar";
  import {
    BLOB_DENEME,
    aktifOynaticiBildir,
    aktifOynaticiBirak,
    arabellekOrani,
    dalgaCubuklari,
    hizYaz,
    medyaBellegiBirak,
    oturumSesDuzeyiYaz,
    oturumSesiAl,
    oturumSesiDinle,
    oturumSessizYaz,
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
    kapla = false,
    indiriliyor = false,
    onTamEkran,
    onDenetimDegis,
    onZaman,
    onIndir,
    onBoyut,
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
    /** Mild cover crop (upper-center bias) for inline videos; tam/onizleme always stay contain. · Satır içi videolarda hafif cover kırpması (üst-orta odak); tam/onizleme hep contain kalır. */
    kapla?: boolean;
    /** True while an external download request for this media is running. · Bu medya için indirme sürerken true. */
    indiriliyor?: boolean;
    onTamEkran?: (gecerliZaman: number) => void;
    onDenetimDegis?: (gorunur: boolean) => void;
    onZaman?: (zaman: number) => void;
    onIndir?: () => void;
    /** Reports natural media dimensions (metadata or poster load) so inline bubbles can size once without jumping. · Satır içi balon zıplamadan bir kez boyutlansın diye doğal ölçüleri (üstveri veya poster) bildirir. */
    onBoyut?: (genislik: number, yukseklik: number) => void;
  } = $props();

  let kok = $state<HTMLDivElement>();
  let videoEl = $state<HTMLVideoElement>();
  let sesEl = $state<HTMLAudioElement>();
  let cubukEl = $state<HTMLDivElement>();
  let sesCubukEl = $state<HTMLDivElement>();

  // Measured box dimensions keep the center button clear of the bottom bar and collapse extra buttons into ⋮ when narrow.
  // Ölçülen kutu boyutları orta düğmeyi alt çubuktan uzak tutar ve dar genişlikte ek düğmeleri ⋮ içine toplar.
  let kokGenislik = $state(0);
  // Only an opened player has buttons to fit. Measuring every video of a room that opens forced one layout each.
  // Yalnızca açılmış oynatıcının sığdıracak düğmesi vardır. Açılan odadaki her videoyu ölçmek, her biri için ayrı yerleşim zorluyordu.
  $effect(() => {
    const el = kok;
    if (!el || !etkin) return;
    const g = new ResizeObserver(() => (kokGenislik = el.clientWidth));
    g.observe(el);
    return () => g.disconnect();
  });
  let denetimYuk = $state(0);

  // Inline items stay lazy until tapped so a room full of videos allocates zero decoders until needed.
  // Satır içi öğeler dokunulana dek pasif kalır; videoyla dolu bir oda gerekmedikçe çözücü ayırmaz.
  let etkin = $state(untrack(() => kip !== "satirici" || otoOynat));
  let denemeSayaci = $state(0);
  let blobDenemesi = 0;
  let posterHatali = $state(false);

  // Playback state · Oynatma durumu
  let oynuyor = $state(false);
  // True while play() is pending before the first `play` event so the center play button never lingers or flashes during start.
  // İlk `play` olayından önce play() beklerken true; böylece orta oynat düğmesi başlangıçta kalmaz ya da yanıp sönmez.
  let baslatiliyor = $state(untrack(() => otoOynat));
  let bitti = $state(false);
  let gecerliZaman = $state(untrack(() => Math.max(0, baslangicZamani || basla || 0)));
  let medyaSuresi = $state(0);
  let arabellek = $state(0);

  // Session-remembered volume & mute (composer preview obeys its own `zorlaSessiz` toggle instead).
  // Oturumda hatırlanan ses düzeyi ve sessiz durumu (gönderim önizlemesi kendi `zorlaSessiz` düğmesini izler).
  const ilkSes = untrack(() => oturumSesiAl());
  let sesDuzeyi = $state(ilkSes.duzey);
  let sessiz = $state(untrack(() => (kip === "onizleme" ? zorlaSessiz : ilkSes.sessiz)));
  let sesSurukleniyor = $state(false);
  let sesEtkilesimli = $state(false);

  let hiz = $state(1);
  let yukleniyor = $state(false);
  let yukleniyorGoster = $state(false);
  let hatali = $state(false);
  // It plays, but only the sound: no decoder here for its picture (H.265 on a plain Fedora), and WebKit reports no error for that.
  // Oynuyor ama yalnızca sesi: görüntüsünün çözücüsü burada yok (yalın Fedora'da H.265) ve WebKit bunun için hata bildirmez.
  let goruntuYok = $state(false);
  let tamEkranda = $state(false);
  let pipte = $state(false);
  let hizMenusuAcik = $state(false);
  let ekMenusuAcik = $state(false);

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
  let sonDokunma = { t: 0, x: 0, y: 0, bolge: "" as "" | "geri" | "orta" | "ileri" };
  let baslangicNokta: { x: number; y: number } | null = null;
  let boyutBildirildi = false;

  const medyaEl = $derived<HTMLMediaElement | undefined>(tur === "video" ? videoEl : sesEl);
  const etkinSessiz = $derived(kip === "onizleme" ? zorlaSessiz : sessiz || sesDuzeyi <= 0);
  const sesYuzde = $derived(etkinSessiz ? 0 : Math.round(sesDuzeyi * 100));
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
    tur === "ses" ||
      denetimlerAcik ||
      !oynuyor ||
      yukleniyorGoster ||
      hatali ||
      goruntuYok ||
      surukleniyor ||
      sesSurukleniyor ||
      sesEtkilesimli ||
      hizMenusuAcik ||
      ekMenusuAcik,
  );
  const pipVar = $derived(tur === "video" && kip === "tam" && pipDestegiVar(videoEl));
  const tamEkranVar = $derived(tur === "video" && (kip === "satirici" ? Boolean(onTamEkran) : kip === "tam" && tamEkranDestegiVar()));
  // Collapse speed + download into a ⋮ overflow menu on narrow inline bubbles (e.g. vertical videos) so controls never crowd.
  // Dar satır içi balonlarda (ör. dikey videolarda) denetimler sıkışmasın diye hız + indirmeyi ⋮ taşma menüsüne topla.
  const dar = $derived(tur === "video" && kip === "satirici" && kokGenislik > 0 && kokGenislik < 320);
  const satiriciIndirVar = $derived(tur === "video" && kip === "satirici" && Boolean(onIndir));
  const cubuklar = $derived(tur === "ses" ? dalgaCubuklari(anahtar || src || dosyaAdi || "ses", 28) : []);

  // Safe area for the center play/replay button so it sits centered above the bottom bar and below the viewer top bar.
  // Orta oynat/tekrar oynat düğmesinin güvenli alanı: alt çubuğun üstünde, görüntüleyici üst çubuğunun altında ortalanır.
  const altKapYuk = $derived(!etkin && kip === "satirici" ? 0 : denetimlerGorunur ? denetimYuk : 0);
  const ustKapYuk = $derived(kip === "tam" && denetimlerGorunur ? 56 : 0);
  const merkezOynatGoster = $derived(!hatali && !yukleniyorGoster && !oynuyor && !baslatiliyor);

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

  function odakVer() {
    kok?.focus({ preventScroll: true });
  }

  function sesDurumunuUygula(el: HTMLMediaElement) {
    if (tur === "video") {
      // Apply volume before muted so unmuting from 0 never triggers a synchronous volumechange with stale 0 volume.
      // 0'dan sesi açarken eski 0 değeriyle eşzamanlı volumechange tetiklenmesin diye önce volume, sonra muted yazılır.
      if (Number.isFinite(sesDuzeyi)) el.volume = Math.max(0, Math.min(1, sesDuzeyi));
      el.muted = etkinSessiz;
    }
    el.playbackRate = hiz;
  }

  // Subscribe to session-wide audio changes so inline players stay in sync with the full-screen viewer.
  // Oturum geneli ses değişikliklerini dinle; satır içi oynatıcılar tam ekran görüntüleyiciyle eşli kalsın.
  $effect(() => {
    if (tur !== "video" || kip === "onizleme") return;
    const guncelle = () => {
      const s = oturumSesiAl();
      sesDuzeyi = s.duzey;
      sessiz = s.sessiz;
    };
    guncelle();
    return oturumSesiDinle(guncelle);
  });

  // Keep forced mute in sync with MedyaAkisi's mute toggle in composer preview only.
  // Yalnızca gönderim önizlemesinde zorunlu sessiz durumunu MedyaAkisi düğmesiyle eşle.
  $effect(() => {
    if (kip === "onizleme") sessiz = zorlaSessiz;
  });

  // Apply mute, volume & speed directly to the active media element whenever they change.
  // Sessiz, ses düzeyi ve hız değerlerini değiştikçe etkin medya öğesine uygula.
  $effect(() => {
    const el = medyaEl;
    if (!el) return;
    sesDurumunuUygula(el);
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

  // 3-second auto-hide timer: runs ONLY while playing and no menu/scrubbing/volume interaction is active.
  // 3 saniyelik kendiliğinden gizleme: YALNIZCA oynatılırken ve menü/sarma/ses etkileşimi yokken çalışır.
  function zamanlayiciYenile() {
    clearTimeout(gizleZamanlayici);
    if (
      tur !== "video" ||
      !oynuyor ||
      !denetimlerAcik ||
      surukleniyor ||
      sesSurukleniyor ||
      sesEtkilesimli ||
      hizMenusuAcik ||
      ekMenusuAcik ||
      hatali ||
      yukleniyor
    ) {
      return;
    }
    gizleZamanlayici = setTimeout(() => {
      denetimlerAcik = false;
    }, 3000);
  }

  $effect(() => {
    void oynuyor;
    void denetimlerAcik;
    void surukleniyor;
    void sesSurukleniyor;
    void sesEtkilesimli;
    void hizMenusuAcik;
    void ekMenusuAcik;
    void hatali;
    void yukleniyor;
    zamanlayiciYenile();
    return () => clearTimeout(gizleZamanlayici);
  });

  // Close overflow menu automatically if the player widens past the narrow breakpoint.
  // Oynatıcı dar eşiği geçip genişlerse taşma menüsünü kendiliğinden kapat.
  $effect(() => {
    if (!dar && ekMenusuAcik) ekMenusuAcik = false;
  });

  // Reset error & media state when the source changes (e.g. switching items).
  // Kaynak değiştiğinde (ör. öğeler arasında geçerken) hata ve oynatma durumunu sıfırla.
  let oncekiSrc = untrack(() => src);
  $effect(() => {
    if (src === oncekiSrc) return;
    oncekiSrc = src;
    blobDenemesi = 0;
    hatali = false;
    posterHatali = false;
    oynuyor = false;
    baslatiliyor = otoOynat;
    bitti = false;
    arabellek = 0;
    medyaSuresi = 0;
    boyutBildirildi = false;
    gecerliZaman = Math.max(0, baslangicZamani || basla || 0);
    bekleyenZaman = baslangicZamani > 0 ? baslangicZamani : null;
    bekleyenOynat = otoOynat;
    hizMenusuAcik = false;
    ekMenusuAcik = false;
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
            baslatiliyor = false;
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
    baslatiliyor = true;
    if (!etkin) {
      etkin = true;
      bekleyenOynat = true;
      yukleniyor = true;
      await tick();
    }
    const el = medyaEl;
    if (!el) {
      baslatiliyor = false;
      return;
    }
    sesDurumunuUygula(el);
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
      // Already replaced by a new try (medyaHata). · Yerini yeni bir deneme aldı (medyaHata).
      if (medyaEl !== el) return;
      // Autoplay or interrupted play: stay calm in paused state without showing a fatal error.
      // Otomatik oynatma engeli ya da yarıda kesilme: ölümcül hata göstermeden duraklatılmış kal.
      oynuyor = false;
      baslatiliyor = false;
      yukleniyor = false;
      bekleyenOynat = false;
    }
  }

  function oynatDuraklat() {
    if ((oynuyor || baslatiliyor) && medyaEl) {
      baslatiliyor = false;
      bekleyenOynat = false;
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
    baslatiliyor = true;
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
    }, 700);
  }

  function sessizDegistir() {
    if (kip === "onizleme") return;
    oturumSessizYaz(!etkinSessiz);
    denetimlerAcik = true;
    zamanlayiciYenile();
  }

  function sesDuzeyiAyarla(yeni: number) {
    if (kip === "onizleme") return;
    oturumSesDuzeyiYaz(yeni);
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
    ekMenusuAcik = false;
    if (tur === "video" && kip === "tam") {
      hizMenusuAcik = !hizMenusuAcik;
      denetimlerAcik = true;
    } else {
      hizAyarla(sonrakiHiz(hiz));
      titret("tik");
    }
  }

  async function tamEkranDegistir() {
    hizMenusuAcik = false;
    ekMenusuAcik = false;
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

  function indirTik(e?: Event) {
    e?.stopPropagation();
    if (!onIndir || indiriliyor) return;
    ekMenusuAcik = false;
    denetimlerAcik = true;
    zamanlayiciYenile();
    onIndir();
  }

  // ---- Media DOM events · Medya DOM olayları ----

  function posterYuklendi(e: Event) {
    if (boyutBildirildi || !onBoyut) return;
    const img = e.currentTarget as HTMLImageElement;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      boyutBildirildi = true;
      onBoyut(img.naturalWidth, img.naturalHeight);
    }
  }

  function ustveriGeldi(e: Event) {
    const el = e.currentTarget as HTMLMediaElement;
    if (Number.isFinite(el.duration) && el.duration > 0) medyaSuresi = el.duration;
    if (tur === "video" && !boyutBildirildi && onBoyut && videoEl && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
      boyutBildirildi = true;
      onBoyut(videoEl.videoWidth, videoEl.videoHeight);
    }
    arabellek = arabellekOrani(el, medyaSuresi || toplamSure);
    sesDurumunuUygula(el);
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

  function sesOlayi(e: Event) {
    if (tur !== "video" || kip === "onizleme") return;
    const el = e.currentTarget as HTMLMediaElement;
    // Sync back external mute/volume changes (e.g. PiP or OS media controls) without feedback loops.
    // Dış sessiz/ses düzeyi değişimlerini (ör. PiP ya da sistem denetimleri) geri besleme döngüsü kurmadan eşle.
    if (Math.abs(el.volume - sesDuzeyi) > 0.015) {
      oturumSesDuzeyiYaz(el.volume);
    }
    if (el.muted !== sessiz) {
      oturumSessizYaz(el.muted);
    }
  }

  function hazirGeldi(e: Event) {
    const el = e.currentTarget as HTMLMediaElement;
    yukleniyor = false;
    hatali = false;
    arabellek = arabellekOrani(el, medyaSuresi || toplamSure);
  }

  function bekliyor(e: Event) {
    const el = e.currentTarget as HTMLMediaElement;
    // "stalled" also comes for a paused file that has all it needs, and nothing would ever take the ring away again.
    // "stalled" duraklatılmış, gerekeni almış dosya için de gelir; o zaman halkayı bir daha hiçbir şey kaldırmazdı.
    if (!el.paused && el.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) yukleniyor = true;
  }

  function zamanIlerledi(e: Event) {
    const el = e.currentTarget as HTMLMediaElement;
    if (!surukleniyor) gecerliZaman = el.currentTime;
    onZaman?.(el.currentTime);
    goruntuYok = el instanceof HTMLVideoElement && el.videoWidth === 0 && el.currentTime > 0.3;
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
    baslatiliyor = false;
    bitti = false;
    yukleniyor = false;
    hatali = false;
    aktifOynaticiBildir(koordinatDuraklat);
  }

  function oynamaDurdu() {
    oynuyor = false;
    baslatiliyor = false;
    yukleniyor = false;
    aktifOynaticiBirak(koordinatDuraklat);
  }

  function oynamaBitti() {
    oynuyor = false;
    baslatiliyor = false;
    bitti = true;
    yukleniyor = false;
    denetimlerAcik = true;
    aktifOynaticiBirak(koordinatDuraklat);
  }

  function medyaHata() {
    // Ignore spurious error right after releasing src intentionally. · Kaynak bilerek bırakıldığında çıkan hatayı yoksay.
    if (!etkin) return;
    if (src.startsWith("blob:") && blobDenemesi < BLOB_DENEME) {
      blobDenemesi++;
      bekleyenOynat ||= oynuyor || baslatiliyor;
      if (gecerliZaman > 0.2) bekleyenZaman = gecerliZaman;
      denemeSayaci++;
      return;
    }
    void medyaOynatilamadi(medyaEl?.error?.code ?? 0).catch(() => {});
    oynuyor = false;
    baslatiliyor = false;
    yukleniyor = false;
    hatali = true;
    denetimlerAcik = true;
    aktifOynaticiBirak(koordinatDuraklat);
  }

  // ---- Volume slider interaction (desktop) · Ses kaydırıcısı etkileşimi (masaüstü) ----

  function sesOrani(clientX: number): number {
    if (!sesCubukEl) return sesDuzeyi;
    const r = sesCubukEl.getBoundingClientRect();
    if (r.width <= 0) return sesDuzeyi;
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width));
  }

  function sesCubukBasla(e: PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    sesSurukleniyor = true;
    sesDuzeyiAyarla(sesOrani(e.clientX));
  }

  function sesCubukHareket(e: PointerEvent) {
    if (!sesSurukleniyor) return;
    e.stopPropagation();
    sesDuzeyiAyarla(sesOrani(e.clientX));
  }

  function sesCubukBirak(e: PointerEvent) {
    if (!sesSurukleniyor) return;
    e.stopPropagation();
    sesDuzeyiAyarla(sesOrani(e.clientX));
    sesSurukleniyor = false;
    zamanlayiciYenile();
  }

  function sesCubukTus(e: KeyboardEvent) {
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      sesDuzeyiAyarla((etkinSessiz ? 0 : sesDuzeyi) - 0.05);
    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      sesDuzeyiAyarla((etkinSessiz ? 0 : sesDuzeyi) + 0.05);
    } else if (e.key === "Home") {
      e.preventDefault();
      e.stopPropagation();
      sesDuzeyiAyarla(0);
    } else if (e.key === "End") {
      e.preventDefault();
      e.stopPropagation();
      sesDuzeyiAyarla(1);
    }
  }

  function sesTeker(e: WheelEvent) {
    if (kip === "onizleme") return;
    e.preventDefault();
    e.stopPropagation();
    const adim = e.deltaY < 0 ? 0.05 : -0.05;
    sesDuzeyiAyarla((etkinSessiz ? 0 : sesDuzeyi) + adim);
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
    ekMenusuAcik = false;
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

    if (hizMenusuAcik || ekMenusuAcik) {
      hizMenusuAcik = false;
      ekMenusuAcik = false;
      return;
    }

    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const xOran = r.width > 0 ? (e.clientX - r.left) / r.width : 0.5;
    const simdi = performance.now();

    if (e.pointerType === "mouse") {
      odakVer();
      if (!etkin) {
        void oynatBaslat();
        return;
      }
      // Desktop: outer thirds double-click = ±10s (accumulates); middle third double-click = fullscreen; single click = play/pause.
      // Masaüstü: kenar üçte birlerde çift tık = ±10 sn (birikir); ortadaki üçte birde çift tık = tam ekran; tek tık = oynat/duraklat.
      const bolge: "geri" | "orta" | "ileri" = xOran < 1 / 3 ? "geri" : xOran > 2 / 3 ? "ileri" : "orta";
      const seriAtlama = bolge !== "orta" && atlama !== null && atlama.yon === bolge;
      const cift =
        simdi - sonDokunma.t < 280 &&
        sonDokunma.bolge === bolge &&
        Math.hypot(e.clientX - sonDokunma.x, e.clientY - sonDokunma.y) < 48;
      sonDokunma = { t: simdi, x: e.clientX, y: e.clientY, bolge };
      clearTimeout(tekTikZamanlayici);

      if (seriAtlama || (cift && bolge !== "orta")) {
        saniyeAtla(bolge === "geri" ? -10 : 10, true);
        return;
      }
      if (cift && bolge === "orta" && tamEkranVar) {
        sonDokunma.t = 0;
        void tamEkranDegistir();
        return;
      }
      tekTikZamanlayici = setTimeout(() => {
        oynatDuraklat();
      }, 250);
      return;
    }

    // Touch / pen: left/right half double-tap = ±10s (accumulates on rapid taps); single tap toggles controls after 250 ms.
    // Dokunmatik / kalem: sol/sağ yarıya çift dokunuş = ±10 sn (art arda dokununca birikir); tek dokunuş 250 ms sonra denetimleri açıp kapatır.
    if (!etkin) {
      void oynatBaslat();
      return;
    }

    const yon: "geri" | "ileri" = xOran < 0.5 ? "geri" : "ileri";
    const seriAtlama = atlama !== null && atlama.yon === yon;
    const cift =
      simdi - sonDokunma.t < 280 &&
      sonDokunma.bolge === yon &&
      Math.hypot(e.clientX - sonDokunma.x, e.clientY - sonDokunma.y) < 84;
    sonDokunma = { t: simdi, x: e.clientX, y: e.clientY, bolge: yon };
    clearTimeout(tekTikZamanlayici);

    if (seriAtlama || cift) {
      saniyeAtla(yon === "geri" ? -10 : 10, true);
      titret("tik");
      return;
    }

    tekTikZamanlayici = setTimeout(() => {
      // While paused, controls stay visible and the center play button starts playback, so a background tap only toggles while playing.
      // Duraklatılmışken denetimler açık kalır ve orta düğme başlatır; bu yüzden tek dokunuş yalnızca oynarken denetimleri açıp kapatır.
      if (!oynuyor) return;
      denetimlerAcik = !denetimlerAcik;
      if (denetimlerAcik) zamanlayiciYenile();
    }, 250);
  }

  function merkezOynatTik(e: MouseEvent) {
    e.stopPropagation();
    clearTimeout(tekTikZamanlayici);
    if (e.detail > 0 && kip === "satirici") odakVer();
    oynatDuraklat();
  }

  function fareHareket(e: PointerEvent) {
    if (e.pointerType !== "mouse" || tur !== "video") return;
    if (!denetimlerAcik) denetimlerAcik = true;
    zamanlayiciYenile();
  }

  // ---- Desktop keyboard shortcuts (←/→ ∓5s, J/L ∓10s, K/Space play/pause, M mute, F fullscreen) ----
  // Handled on the player element first so stopPropagation consumes keys BEFORE the app's window-level Vim listener sees them.
  // Önce oynatıcı öğesinde yakalanır; böylece stopPropagation tuşları uygulamanın window düzeyindeki Vim dinleyicisinden önce tüketir.

  function klavyeIsle(e: KeyboardEvent) {
    if (tur !== "video" || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const hedef = e.target as HTMLElement | null;
    if (hedef?.closest("input, textarea, select, [contenteditable='true']")) return;

    const tus = e.key;
    if (tus === "Escape" && (hizMenusuAcik || ekMenusuAcik)) {
      e.preventDefault();
      e.stopPropagation();
      hizMenusuAcik = false;
      ekMenusuAcik = false;
      return;
    }
    if (tus === " " || e.code === "Space") {
      if (hedef?.closest("button, [role='menuitemradio'], [role='menuitem']")) return;
      e.preventDefault();
      e.stopPropagation();
      oynatDuraklat();
      return;
    }
    if (tus === "k" || tus === "K") {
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
    if (tus === "j" || tus === "J") {
      e.preventDefault();
      e.stopPropagation();
      denetimlerAcik = true;
      saniyeAtla(-10, true);
      zamanlayiciYenile();
      return;
    }
    if (tus === "l" || tus === "L") {
      e.preventDefault();
      e.stopPropagation();
      denetimlerAcik = true;
      saniyeAtla(10, true);
      zamanlayiciYenile();
      return;
    }
    if ((tus === "m" || tus === "M") && kip !== "onizleme") {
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

  function tamPencereKlavye(e: KeyboardEvent) {
    if (kip !== "tam" || tur !== "video") return;
    // Ignore when focus is inside a separate modal dialog (e.g. Forward sheet) above the viewer.
    // Görüntüleyicinin üstünde başka bir pencere (ör. İlet sayfası) odaklıysa tuşlara dokunma.
    const hedef = e.target as HTMLElement | null;
    const diyalog = hedef?.closest("[role='dialog']");
    if (diyalog && kok && !diyalog.contains(kok)) return;
    klavyeIsle(e);
  }
</script>

<svelte:window onkeydown={tamPencereKlavye} />

{#if tur === "ses"}
  <!-- ===== Audio / voice note player · Ses / sesli mesaj oynatıcısı ===== -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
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
          onwaiting={bekliyor}
          onstalled={bekliyor}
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
            {oynatmaSuresi(gorunenZaman - aralikBas)}{#if gorunenSure > 0}{" / "}{oynatmaSuresi(gorunenSure)}{/if}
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
      <button
        type="button"
        class="ses-ek"
        disabled={indiriliyor}
        aria-busy={indiriliyor}
        onclick={indirTik}
        aria-label={indiriliyor ? t("medya.indiriliyor") : t("medya.indir")}
        title={indiriliyor ? t("medya.indiriliyor") : t("medya.indir")}
      >
        {#if indiriliyor}
          <span class="yuklenme dugme-yuklenme" aria-hidden="true"></span>
        {:else}
          <Ikon ad="indir" boyut={18} />
        {/if}
      </button>
    {/if}
  </div>
{:else}
  <!-- ===== Video player (inline bubble, full-screen viewer, or composer preview) · Video oynatıcısı ===== -->
  <!-- Focusable so desktop shortcuts (←/→, J/L, K/Space, M, F) stay scoped to the focused player and never clash with Vim. -->
  <!-- Masaüstü kısayolları (←/→, J/L, K/Boşluk, M, F) odaklı oynatıcıda kalıp Vim ile çakışmasın diye odaklanabilir. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    bind:this={kok}
    class="video-oynatici"
    class:tam={kip === "tam"}
    class:satirici={kip === "satirici"}
    class:onizleme={kip === "onizleme"}
    class:tam-ekranda={tamEkranda}
    role="region"
    aria-label={dosyaAdi || t("medya.sarmaCubugu")}
    tabindex={kip === "tam" ? -1 : 0}
    onpointermove={fareHareket}
    onkeydown={klavyeIsle}
    onclick={(e) => e.stopPropagation()}
  >
    <div class="medya-cerceve">
      {#if etkin}
        {#key `${src}:${denemeSayaci}`}
          <!-- svelte-ignore a11y_media_has_caption -->
          <video
            bind:this={videoEl}
            class="medya"
            class:kapla={kapla && kip === "satirici"}
            {src}
            poster={poster && !posterHatali ? poster : undefined}
            playsinline
            preload={kip === "satirici" ? "auto" : "metadata"}
            onloadedmetadata={ustveriGeldi}
            onloadeddata={hazirGeldi}
            oncanplay={hazirGeldi}
            onvolumechange={sesOlayi}
            ontimeupdate={zamanIlerledi}
            onprogress={arabellekGuncelle}
            onwaiting={bekliyor}
            onstalled={bekliyor}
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
              loading="lazy"
              decoding="async"
              class:kapla={kapla && kip === "satirici"}
              draggable="false"
              onload={posterYuklendi}
              onerror={() => (posterHatali = true)}
            />
          {:else}
            <span class="poster-yedek" aria-hidden="true"><Ikon ad="galeri" boyut={28} /></span>
          {/if}
        </div>
      {/if}

      <!-- Gesture surface: touch double-tap left/right ±10s, single tap toggles controls; mouse outer thirds ±10s, center fullscreen, single click play/pause -->
      <!-- Hareket yüzeyi: dokunmatikte sol/sağ çift dokunuş ±10 sn, tek dokunuş denetimler; farede kenarlar ±10 sn, orta tam ekran, tek tık oynat/duraklat -->
      <div
        class="yuzey"
        role="presentation"
        onpointerdown={yuzeyBas}
        onpointerup={yuzeyBirak}
        onpointercancel={() => (baslangicNokta = null)}
      ></div>

      <!-- Double-tap / keyboard seek feedback dome on the matching half · İlgili yarıda çift dokunuş / klavye atlama geri bildirimi -->
      {#if atlama}
        {#key atlama.sayac}
          <div
            class="atlama-yari"
            class:geri={atlama.yon === "geri"}
            class:ileri={atlama.yon === "ileri"}
            style:top="{ustKapYuk}px"
            style:bottom="{altKapYuk}px"
            aria-live="polite"
          >
            <span class="atlama-icerik">
              <Ikon ad={atlama.yon === "geri" ? "geriOn" : "ileriOn"} boyut={22} />
              <span>{t(atlama.yon === "geri" ? "medya.geriAtla" : "medya.ileriAtla", { sn: atlama.sn })}</span>
            </span>
          </div>
        {/key}
      {/if}
    </div>

    <!-- Center overlays: mutually exclusive error, 400ms spinner, or paused/ended/idle play button (never shown while playing) -->
    <!-- Orta katmanlar: hata, 400 ms sonrası döner gösterge veya duraklatılmış/bitmiş/ilk kare oynat düğmesi (oynarken asla görünmez) -->
    {#if hatali}
      <div class="durum-katman" role="alert">
        <div class="hata-kart">
          <Ikon ad="uyari" boyut={26} />
          <p>{t("medya.videoHata")}</p>
          <div class="hata-dugmeler">
            <button type="button" class="tekrar-dugme" onclick={tekrarDene}>
              <Ikon ad="yenile" boyut={18} />
              <span>{t("medya.tekrarDene")}</span>
            </button>
            {#if onIndir}
              <button type="button" class="hata-indir" onclick={indirTik} disabled={indiriliyor} aria-label={t("medya.indir")} title={t("medya.indir")}>
                <Ikon ad="indir" boyut={20} />
              </button>
            {/if}
          </div>
        </div>
      </div>
    {:else if yukleniyorGoster}
      <div class="orta-alan" style:top="{ustKapYuk}px" style:bottom="{altKapYuk}px" role="status" aria-label={t("medya.yukleniyor")}>
        <span class="merkez-kap"><span class="yuklenme"></span></span>
      </div>
    {:else if merkezOynatGoster}
      <div class="orta-alan" style:top="{ustKapYuk}px" style:bottom="{altKapYuk}px">
        <button
          type="button"
          class="merkez-oynat"
          class:oynat-ikon={!bitti}
          onpointerdown={(e) => e.stopPropagation()}
          onclick={merkezOynatTik}
          aria-label={bitti ? t("medya.tekrarOynat") : t("medya.oynat")}
        >
          <Ikon ad={bitti ? "yenile" : "oynat"} boyut={kip === "tam" ? 30 : 26} />
        </button>
      </div>
    {/if}

    <!-- Idle inline badges (duration + quick open fullscreen) before playback starts -->
    <!-- Oynatma başlamadan önce boşta satır içi rozetler (süre + hızlı tam ekran) -->
    {#if !etkin && kip === "satirici"}
      {#if gorunenSure > 0}
        <span class="pasif-sure">{oynatmaSuresi(gorunenSure)}</span>
      {/if}
      {#if tamEkranVar}
        <button
          type="button"
          class="pasif-tam"
          onpointerdown={(e) => e.stopPropagation()}
          onclick={tamEkranDegistir}
          aria-label={t("medya.tamEkran")}
          title={t("medya.tamEkran")}
        >
          <Ikon ad="tamEkran" boyut={18} />
        </button>
      {/if}
    {:else if !hatali}
      <!-- Custom controls bar (fades out after 3s while playing) · Özel denetim çubuğu (oynatılırken 3 sn sonra solar) -->
      <div class="denetimler" class:gizli={!denetimlerGorunur} bind:clientHeight={denetimYuk}>
        {#if goruntuYok}
          <p class="goruntu-yok" role="status">{t("medya.goruntuYok")}</p>
        {/if}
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
              title={oynuyor ? t("medya.duraklat") : bitti ? t("medya.tekrarOynat") : t("medya.oynat")}
            >
              <Ikon ad={oynuyor ? "duraklat" : bitti ? "yenile" : "oynat"} boyut={20} />
            </button>

            <!-- Time sits before the speaker in full/preview modes so the inline volume slider expands into open space without shifting time. -->
            <!-- Tam ve önizleme kiplerinde süre hoparlörden önce durur; böylece yatay ses kaydırıcısı boş alana açılır, süreyi itmez. -->
            {#if kip !== "satirici"}
              <span class="zaman">
                {oynatmaSuresi(gorunenZaman - aralikBas)}{#if gorunenSure > 0}{" / "}{oynatmaSuresi(gorunenSure)}{/if}
              </span>
            {/if}

            {#if kip !== "onizleme"}
              <div role="presentation"
                class="ses-grup"
                class:surukleniyor={sesSurukleniyor}
                onpointerenter={() => (sesEtkilesimli = true)}
                onpointerleave={() => (sesEtkilesimli = false)}
                onfocusin={() => (sesEtkilesimli = true)}
                onfocusout={(e) => {
                  const sonraki = e.relatedTarget as Node | null;
                  if (!sonraki || !(e.currentTarget as HTMLElement).contains(sonraki)) sesEtkilesimli = false;
                }}
                onwheel={sesTeker}
              >
                <button
                  type="button"
                  class="dugme"
                  onclick={sessizDegistir}
                  aria-pressed={etkinSessiz}
                  aria-label={etkinSessiz ? t("medya.sesAc") : t("medya.sesKapat")}
                  title={etkinSessiz ? t("medya.sesAc") : t("medya.sesKapat")}
                >
                  <Ikon ad={etkinSessiz ? "sesYok" : "hoparlor"} boyut={20} />
                </button>

                <div class="ses-kaydirici-kap">
                  <div
                    bind:this={sesCubukEl}
                    class="ses-kaydirici"
                    role="slider"
                    tabindex="0"
                    aria-label={t("medya.sesDuzeyi")}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={sesYuzde}
                    aria-valuetext={`${sesYuzde}%`}
                    onpointerdown={sesCubukBasla}
                    onpointermove={sesCubukHareket}
                    onpointerup={sesCubukBirak}
                    onpointercancel={sesCubukBirak}
                    onkeydown={sesCubukTus}
                  >
                    <span class="ses-iz">
                      <span class="ses-dolgu" style:transform="scaleX({sesYuzde / 100})"></span>
                    </span>
                    <span class="ses-tutac" style:left="{sesYuzde}%"></span>
                  </div>
                </div>
              </div>
            {/if}
          </div>

          <div class="sag">
            {#if dar}
              <div class="menu-kutu">
                <button
                  type="button"
                  class="dugme"
                  class:aktif={ekMenusuAcik}
                  onclick={() => {
                    ekMenusuAcik = !ekMenusuAcik;
                    denetimlerAcik = true;
                  }}
                  aria-haspopup="menu"
                  aria-expanded={ekMenusuAcik}
                  aria-label={t("medya.dahaFazla")}
                  title={t("medya.dahaFazla")}
                >
                  <Ikon ad="ucNokta" boyut={20} />
                </button>

                {#if ekMenusuAcik}
                  <div class="acilir-menu" role="menu" aria-label={t("medya.dahaFazla")}>
                    <button
                      type="button"
                      role="menuitem"
                      class="menu-satir"
                      onclick={() => {
                        hizAyarla(sonrakiHiz(hiz));
                        titret("tik");
                      }}
                    >
                      <span>{t("medya.hiz")}</span>
                      <span class="menu-deger">{hizYaz(hiz)}</span>
                    </button>
                    {#if satiriciIndirVar}
                      <button
                        type="button"
                        role="menuitem"
                        class="menu-satir"
                        disabled={indiriliyor}
                        onclick={indirTik}
                      >
                        <span>{indiriliyor ? t("medya.indiriliyor") : t("medya.indir")}</span>
                        {#if indiriliyor}
                          <span class="yuklenme dugme-yuklenme" aria-hidden="true"></span>
                        {:else}
                          <Ikon ad="indir" boyut={18} />
                        {/if}
                      </button>
                    {/if}
                  </div>
                {/if}
              </div>
            {:else}
              <div class="menu-kutu">
                <button
                  type="button"
                  class="dugme hiz-dugme"
                  class:aktif={hiz !== 1}
                  onclick={hizDugmesiTik}
                  aria-haspopup={kip === "tam" ? "menu" : undefined}
                  aria-expanded={kip === "tam" ? hizMenusuAcik : undefined}
                  aria-label={t("medya.hizSec", { hiz: hizYaz(hiz) })}
                  title={t("medya.hizSec", { hiz: hizYaz(hiz) })}
                >
                  <span>{hizYaz(hiz)}</span>
                </button>

                {#if hizMenusuAcik && kip === "tam"}
                  <div class="acilir-menu" role="menu" aria-label={t("medya.hiz")}>
                    {#each OYNATMA_HIZLARI as h (h)}
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={Math.abs(hiz - h) < 0.01}
                        class="menu-satir"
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

              {#if satiriciIndirVar}
                <button
                  type="button"
                  class="dugme"
                  disabled={indiriliyor}
                  aria-busy={indiriliyor}
                  onclick={indirTik}
                  aria-label={indiriliyor ? t("medya.indiriliyor") : t("medya.indir")}
                  title={indiriliyor ? t("medya.indiriliyor") : t("medya.indir")}
                >
                  {#if indiriliyor}
                    <span class="yuklenme dugme-yuklenme" aria-hidden="true"></span>
                  {:else}
                    <Ikon ad="indir" boyut={20} />
                  {/if}
                </button>
              {/if}
            {/if}

            {#if pipVar}
              <button
                type="button"
                class="dugme"
                class:aktif={pipte}
                onclick={pipDegistir}
                aria-pressed={pipte}
                aria-label={pipte ? t("medya.pipCik") : t("medya.pip")}
                title={pipte ? t("medya.pipCik") : t("medya.pip")}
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
                title={tamEkranda ? t("medya.tamEkranCik") : t("medya.tamEkran")}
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
    background: var(--yuzey-1);
    color: var(--yazi);
    user-select: none;
    outline: none;
  }
  .medya-cerceve {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    overflow: hidden;
  }
  .video-oynatici.satirici {
    border-radius: var(--medya-r, var(--kose-2));
  }
  .video-oynatici.onizleme {
    border-radius: var(--kose-2);
    max-width: 100%;
    max-height: 100%;
  }
  .video-oynatici.tam,
  .video-oynatici.tam-ekranda {
    background: var(--zemin);
    border-radius: 0;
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
  .medya.kapla {
    object-fit: cover;
    object-position: center 30%;
  }
  .poster-kap {
    display: grid;
    place-items: center;
    background: var(--yuzey-3);
  }
  .poster-kap img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }
  .poster-kap img.kapla {
    object-fit: cover;
    object-position: center 30%;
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

  /* Center play / loading safe area (never overlaps top header or bottom controls) */
  /* Orta oynat / yükleniyor güvenli alanı (üst başlık veya alt denetimlerle asla çakışmaz) */
  .orta-alan {
    position: absolute;
    left: 0;
    right: 0;
    z-index: 2;
    display: grid;
    place-items: center;
    pointer-events: none;
  }
  .merkez-oynat {
    pointer-events: auto;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    border: 1px solid var(--kenar);
    background: var(--panel-zemin);
    color: var(--yazi);
    box-shadow: var(--kat-2);
    display: grid;
    place-items: center;
    cursor: pointer;
    transition: opacity var(--sure-hizli) var(--egri-cikis), transform var(--sure-hizli) var(--egri-cikis);
  }
  /* Optical centering for the right-pointing play triangle inside a circular button. */
  /* Yuvarlak düğme içindeki sağa bakan oynat üçgeni için görsel ortalama. */
  .merkez-oynat.oynat-ikon :global(svg) {
    transform: translateX(1.5px);
  }
  @media (hover: hover) {
    .merkez-oynat:hover {
      background: var(--panel-zemin-3);
    }
  }
  .merkez-kap {
    width: 52px;
    height: 52px;
    border-radius: 50%;
    border: 1px solid var(--kenar-ince);
    background: var(--panel-zemin);
    color: var(--yazi);
    box-shadow: var(--kat-1);
    display: grid;
    place-items: center;
  }

  .durum-katman {
    position: absolute;
    inset: 0;
    z-index: 3;
    border-radius: inherit;
    display: grid;
    place-items: center;
    padding: 16px;
    background: color-mix(in srgb, var(--zemin) 56%, transparent);
  }
  .hata-kart {
    max-width: 260px;
    padding: 16px;
    border-radius: var(--kose-3);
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
    border-radius: var(--kose-2);
    background: var(--vurgu);
    color: var(--vurgu-ustu); --odak-renk: currentColor; --odak-ic: -4px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
  }
  .hata-dugmeler {
    display: flex;
    justify-content: center;
    gap: 8px;
  }
  .hata-indir {
    width: 44px;
    height: 44px;
    border-radius: var(--kose-2);
    border: 1px solid var(--kenar);
    color: var(--yazi);
    display: grid;
    place-items: center;
  }

  /* Double-tap / keyboard seek feedback dome on the matching side · İlgili yarıda çift dokunuş / klavye atlama geri bildirimi */
  .atlama-yari {
    position: absolute;
    z-index: 3;
    width: 44%;
    min-width: 96px;
    display: grid;
    place-items: center;
    background: var(--panel-zemin);
    color: var(--yazi);
    pointer-events: none;
    animation: atla-gorun var(--sure-orta) var(--egri-ac);
  }
  .atlama-yari.geri {
    left: 0;
    border-radius: 0 50% 50% 0;
  }
  .atlama-yari.ileri {
    right: 0;
    border-radius: 50% 0 0 50%;
  }
  .atlama-icerik {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 8px 12px;
    font-size: 0.875rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  @keyframes atla-gorun {
    from {
      opacity: 0;
      transform: scale(0.92);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .atlama-yari {
      animation: none;
    }
  }
  :global([data-az-animasyon]) .atlama-yari {
    animation: none;
  }

  /* Idle poster badges · Boşta poster rozetleri */
  .pasif-sure {
    position: absolute;
    z-index: 2;
    left: 8px;
    bottom: 8px;
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--panel-zemin);
    border: 1px solid var(--kenar-ince);
    color: var(--yazi);
    box-shadow: var(--kat-1);
    font-size: 0.75rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
  }
  .pasif-tam {
    position: absolute;
    z-index: 2;
    right: 6px;
    bottom: 6px;
    width: 44px;
    height: 44px;
    border-radius: var(--kose-2);
    background: var(--panel-zemin);
    border: 1px solid var(--kenar-ince);
    color: var(--yazi);
    box-shadow: var(--kat-1);
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  @media (hover: hover) {
    .pasif-tam:hover {
      background: var(--panel-zemin-3);
    }
  }

  /* Bottom controls chrome · Alt denetim çubuğu */
  .denetimler {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 4;
    padding: 6px 8px 6px;
    border-radius: 0 0 var(--kose-2) var(--kose-2);
    background: var(--panel-zemin);
    border-top: 1px solid var(--kenar-ince);
    display: flex;
    flex-direction: column;
    gap: 2px;
    opacity: 1;
    transition: opacity var(--sure-orta) var(--egri-cikis);
  }
  .video-oynatici.tam .denetimler,
  .video-oynatici.tam-ekranda .denetimler {
    border-radius: 0;
    padding: 8px 12px calc(10px + env(safe-area-inset-bottom));
  }
  .denetimler.gizli {
    opacity: 0;
    pointer-events: none;
  }
  .goruntu-yok {
    margin: 2px 4px 4px;
    font-size: 0.8125rem;
    line-height: 1.35;
    color: var(--yazi);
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
  .sarma:focus-visible { border-radius: var(--kose-1); }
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
    border-radius: var(--kose-1);
    background: var(--panel-zemin-3);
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
  .sol {
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    gap: 2px;
    min-width: 0;
  }
  .sag {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: 2px;
    min-width: 0;
  }

  /* Inline desktop volume slider: expands inside the bar on hover/focus without pushing or overlapping other controls. */
  /* Masaüstü yatay ses kaydırıcısı: üzerine gelince/odaklanınca çubuk içinde genişler, diğer öğeleri itmez/örtmez. */
  .ses-grup {
    flex: 0 1 auto;
    min-width: 0;
    display: inline-flex;
    align-items: center;
  }
  .ses-kaydirici-kap {
    display: none;
  }
  @media (hover: hover) {
    .ses-kaydirici-kap {
      display: flex;
      align-items: center;
      flex: 0 1 0px;
      width: 0;
      max-width: 76px;
      opacity: 0;
      overflow: hidden;
      pointer-events: none;
      transition:
        flex-basis var(--sure-hizli) var(--egri-cikis),
        width var(--sure-hizli) var(--egri-cikis),
        opacity var(--sure-hizli) var(--egri-cikis);
    }
    .ses-grup:hover .ses-kaydirici-kap,
    .ses-grup:focus-within .ses-kaydirici-kap,
    .ses-grup.surukleniyor .ses-kaydirici-kap {
      flex-basis: 76px;
      width: 76px;
      opacity: 1;
      pointer-events: auto;
    }
  }
  .ses-kaydirici {
    position: relative;
    width: 100%;
    min-width: 44px;
    height: 44px;
    margin: 0 6px 0 4px;
    display: flex;
    align-items: center;
    touch-action: none;
    cursor: pointer;
  }
  .ses-kaydirici:focus-visible { border-radius: var(--kose-1); }
  .ses-iz {
    position: relative;
    width: 100%;
    height: 4px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--yazi) 24%, transparent);
    overflow: hidden;
  }
  .ses-dolgu {
    position: absolute;
    inset: 0;
    transform-origin: left center;
    border-radius: 999px;
    background: var(--vurgu);
  }
  .ses-tutac {
    position: absolute;
    top: 50%;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--vurgu);
    border: 2px solid var(--zemin);
    transform: translate(-50%, -50%);
    pointer-events: none;
  }

  .dugme {
    min-width: 44px;
    height: 44px;
    padding: 0 8px;
    border-radius: var(--kose-2);
    color: var(--yazi);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    white-space: nowrap;
    flex: none;
    cursor: pointer;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .dugme:hover:not(:disabled) {
      background: color-mix(in srgb, var(--yazi) 12%, transparent);
    }
  }
  .dugme:disabled {
    opacity: 0.55;
    cursor: default;
  }
  .dugme.aktif {
    background: var(--ton);
    color: var(--ton-ustu);
  }
  .dugme-yuklenme {
    width: 18px;
    height: 18px;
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
  .video-oynatici .sol .zaman {
    flex: 0 1 auto;
    padding: 0 4px;
  }

  /* Speed / overflow menu anchored above its button · Düğmesinin üstüne demirli hız / taşma menüsü */
  .menu-kutu {
    position: relative;
    flex: none;
  }
  .acilir-menu {
    position: absolute;
    right: 0;
    bottom: calc(100% + 8px);
    min-width: 148px;
    padding: 6px;
    border-radius: var(--kose-2);
    background: var(--panel-zemin-3);
    border: 1px solid var(--kenar);
    box-shadow: var(--kat-2);
    display: grid;
    gap: 2px;
    z-index: 6;
  }
  .menu-satir {
    min-height: 44px;
    padding: 0 12px;
    border-radius: var(--kose-1);
    color: var(--yazi);
    font-size: 0.875rem;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    white-space: nowrap;
    cursor: pointer;
  }
  .menu-satir:disabled {
    opacity: 0.6;
    cursor: default;
  }
  .menu-satir.secili {
    background: var(--ton);
    color: var(--ton-ustu);
    font-weight: 600;
  }
  .menu-deger {
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--yazi-2);
  }
  @media (hover: hover) {
    .menu-satir:not(.secili):not(:disabled):hover {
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
    border-radius: var(--kose-2);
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
    color: var(--vurgu-ustu); --odak-renk: currentColor; --odak-ic: -4px;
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
  .dalga:focus-visible { border-radius: var(--kose-0); }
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
    border-radius: var(--kose-2);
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
    border-radius: var(--kose-2);
    color: var(--yazi-2);
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .ses-ek:disabled {
    opacity: 0.55;
    cursor: default;
  }
  @media (hover: hover) {
    .ses-ek:hover:not(:disabled) {
      background: var(--yuzey-3);
      color: var(--yazi);
    }
  }
</style>
