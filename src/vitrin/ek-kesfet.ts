// Showcase ("vitrin") directory dataset for Task G (Explore showcase):
// 34+ rooms & 7 spaces on the default homeserver (with pagination), plus server-specific directories for
// matrix.org, gnome.org, kde.org, mozilla.org, fedora.im, an empty-directory test server (`bos.example`),
// and an error test server (`hata.example`).
// Wire into `src/vitrin/kur.ts`:
//   1. After `vitrinVerisiOlustur()`: `ekKesfetVeriHazirla(veri);`
//   2. Replace `case "odalari_kesfet":` with `return ekKesfetSorgula(veri, arg);`
//   3. In `alana_katil` and `baglanti_onizle`, look up rooms with `ekKesfetOdaBul(veri, kimlik)`.
//
// Görev G (Keşfet vitrini) için vitrin dizin veri kümesi:
// Varsayılan sunucuda 34+ oda ve 7 alan (sayfalamalı), ayrıca matrix.org, gnome.org, kde.org, mozilla.org, fedora.im,
// boş dizin deneme sunucusu (`bos.example`) ve hata deneme sunucusu (`hata.example`).
// `src/vitrin/kur.ts` içine bağlanır.

import type { AlanOgesi, BulunanOda, Hata, KesifSayfasi, OnizlemeMesaji } from "../lib/api/tipler";
import { RUBYCHAT_ALAN_AD, RUBYCHAT_ALAN_ID } from "../lib/durum/rubychatAlan";
import { dil } from "../lib/i18n";
import { normMetin, sunucuTemizle } from "../lib/kesfet";
import type { VitrinVerisi } from "./veri";

const SAYFA_BOYUTU = 28;

function ingilizceMi(): boolean {
  if (typeof location !== "undefined") {
    const p = new URLSearchParams(location.search).get("dil");
    if (p === "en") return true;
    if (p === "tr") return false;
  }
  return dil === "en";
}

interface OdaTaslagi {
  kod: string;
  takma?: string;
  adTr: string;
  adEn: string;
  konuTr: string | null;
  konuEn: string | null;
  uye: number;
  avatar?: boolean;
  kapi?: boolean;
  alan?: boolean;
  katildi?: boolean;
  altSayisi?: number;
}

function taslakKur(sunucu: string, t: OdaTaslagi, en: boolean): BulunanOda {
  return {
    odaId: `!kesfet-${sunucu}-${t.kod}:${sunucu}`,
    adres: t.takma === undefined ? `#${t.kod}:${sunucu}` : t.takma ? `#${t.takma}:${sunucu}` : null,
    ad: en ? t.adEn : t.adTr,
    konu: en ? t.konuEn : t.konuTr,
    avatarMxc: t.avatar ? `mxc://${sunucu}/vitrin-${t.kod}` : null,
    uyeSayisi: t.uye,
    katilim: t.kapi ? "kapi" : "acik",
    bekleyen: null,
    alan: Boolean(t.alan),
    uye: Boolean(t.katildi),
  };
}

/** 34 rooms + 7 spaces on the user's own homeserver covering all 11 topics, short/long/null topics, avatars, open & knock rooms. */
/** Kullanıcının kendi sunucusunda 11 konuyu da kapsayan 34 oda + 7 alan; kısa/uzun/boş konular, avatarlar, açık ve kapı çal odaları. */
const YEREL_TASLAKLAR: readonly OdaTaslagi[] = [
  // Spaces (7) · Alanlar (7)
  {
    kod: "ozgur-yazilim",
    takma: "ozgur-yazilim",
    adTr: "Özgür Yazılım Alanı",
    adEn: "FOSS Community Space",
    konuTr: "Topluluk projeleri, açık kaynak yazılımlar, Linux çalışma grupları ve yerel geliştirici buluşmaları için ana çatı alan.",
    konuEn: "Community projects, open-source software, Linux working groups and local developer meetups under one space.",
    uye: 1420,
    avatar: true,
    alan: true,
    altSayisi: 11,
  },
  {
    kod: "linux-tr-alan",
    adTr: "Linux Masaüstü Alanı",
    adEn: "Linux Desktop Space",
    konuTr: "Wayland, GNOME, KDE Plasma, Flatpak ve dağıtım odalarını bir araya getiren topluluk alanı.",
    konuEn: "Community space bringing together Wayland, GNOME, KDE Plasma, Flatpak and distro rooms.",
    uye: 980,
    avatar: true,
    alan: true,
    altSayisi: 8,
  },
  {
    kod: "tasarim-alan",
    adTr: "Açık Tasarım Atölyesi",
    adEn: "Open Design Studio",
    konuTr: "Tipografi, arayüz tasarımı, simge setleri, illüstrasyon ve Blender odaları.",
    konuEn: "Typography, UI design, icon sets, illustration and Blender rooms.",
    uye: 640,
    avatar: false,
    alan: true,
    altSayisi: 6,
  },
  {
    kod: "oyun-alan",
    adTr: "Bağımsız Oyun Alanı",
    adEn: "Indie Gaming Space",
    konuTr: "Linux'ta oyun, Godot geliştirme, retro konsollar ve haftalık masa oyunu akşamları.",
    konuEn: "Gaming on Linux, Godot development, retro consoles and weekly tabletop nights.",
    uye: 530,
    avatar: true,
    alan: true,
    altSayisi: 7,
  },
  {
    kod: "bilim-alan",
    adTr: "Bilim ve Donanım",
    adEn: "Science & Hardware",
    konuTr: "Fizik, astronomi, elektronik devreler, robotik ve açık araştırma notları.",
    konuEn: "Physics, astronomy, electronics, robotics and open research notes.",
    uye: 415,
    avatar: false,
    alan: true,
    altSayisi: 5,
  },
  {
    kod: "kultur-alan",
    adTr: "Kültür, Kitap ve Müzik",
    adEn: "Culture, Books & Music",
    konuTr: "Okuma kulüpleri, plak koleksiyonu, konser takvimi ve sinema tartışmaları.",
    konuEn: "Reading circles, vinyl collecting, concert calendars and cinema discussions.",
    uye: 365,
    avatar: true,
    alan: true,
    altSayisi: 5,
  },
  {
    kod: "sehirler-alan",
    adTr: "Yerel Buluşmalar",
    adEn: "Local Meetups",
    konuTr: "İstanbul, Ankara, İzmir ve diğer şehirlerdeki yüz yüze kahve ve yürüyüş buluşmaları.",
    konuEn: "In-person coffee and walking meetups across Istanbul, Ankara, Izmir and more cities.",
    uye: 290,
    avatar: false,
    alan: true,
    altSayisi: 4,
  },

  // Rooms (34) · Odalar (34)
  {
    kod: "rust-tr",
    adTr: "Rust Türkiye",
    adEn: "Rust Lounge",
    konuTr: "Sistem programlama, async Rust, Tauri, crate incelemeleri ve bellek güvenliği üzerine günlük sohbetler ve kod paylaşımları.",
    konuEn: "Systems programming, async Rust, Tauri, crate reviews and memory safety chats with daily code snippets.",
    uye: 1285,
    avatar: true,
  },
  {
    kod: "wayland-linux",
    adTr: "Linux ve Wayland",
    adEn: "Linux & Wayland",
    konuTr: "Masaüstü Linux, Flatpak paketleme, PipeWire ses yönlendirme ve kesirli ölçekleme notları.",
    konuEn: "Desktop Linux, Flatpak packaging, PipeWire audio routing and fractional scaling notes.",
    uye: 940,
    avatar: true,
    katildi: true,
  },
  {
    kod: "svelte-ui",
    adTr: "Svelte ve Arayüz",
    adEn: "Svelte & UI Craft",
    konuTr: "Svelte 5 rune'ları, CSS container query'ler, erişilebilirlik ve hızlı web arayüzleri.",
    konuEn: "Svelte 5 runes, CSS container queries, accessibility and fast web interfaces.",
    uye: 812,
    avatar: true,
  },
  {
    kod: "matrix-tr",
    adTr: "Matrix ve Federasyon",
    adEn: "Matrix & Federation",
    konuTr: "Sunucu kurulumu (Synapse, Tuwunel), uçtan uca şifreleme, köprüler ve Matrix 2.0 kayan eşitleme.",
    konuEn: "Homeserver hosting (Synapse, Tuwunel), E2EE, bridges and Matrix 2.0 sliding sync.",
    uye: 745,
    avatar: false,
  },
  {
    kod: "fotograf-analog",
    adTr: "Fotoğrafçılık ve Analog",
    adEn: "Analog & Street Photo",
    konuTr: "35mm film, karanlık oda banyosu, sokak fotoğrafçılığı ve darktable ile RAW işleme ipuçları; her pazar kare paylaşımı.",
    konuEn: "35mm film, darkroom developing, street photography and darktable RAW editing tips; Sunday photo threads.",
    uye: 678,
    avatar: true,
  },
  {
    kod: "muzik-plak",
    adTr: "Müzik ve Plak",
    adEn: "Music & Vinyl",
    konuTr: "Albüm önerileri, caz ve rock baskıları, kulaklık incelemeleri ve konser notları.",
    konuEn: "Album picks, jazz and rock pressings, headphone reviews and concert notes.",
    uye: 590,
    avatar: false,
  },
  {
    kod: "steam-linux-oyun",
    adTr: "Linux'ta Oyun ve Proton",
    adEn: "Linux Gaming & Proton",
    konuTr: "Steam Deck, Proton ayarları, indie oyun önerileri ve hafta sonu eşli oyun geceleri.",
    konuEn: "Steam Deck, Proton tweaks, indie recommendations and weekend co-op nights.",
    uye: 542,
    avatar: true,
  },
  {
    kod: "ozgur-tasarim",
    adTr: "Özgür Tasarım",
    adEn: "Open Design",
    konuTr: "Tipografi, simge çizimi, renk kontrastı ve açık kaynak ürünler için tasarım sistemleri. Katılmak için kısa not bırak.",
    konuEn: "Typography, icon craft, colour contrast and design systems for open-source products. Leave a short note to join.",
    uye: 486,
    avatar: true,
    kapi: true,
  },
  {
    kod: "kitap-edebiyat",
    adTr: "Kitap ve Edebiyat",
    adEn: "Books & Literature",
    konuTr: "Aylık ortak okuma, roman ve öykü önerileri, bilimkurgu klasikleri ve kütüphane sohbetleri.",
    konuEn: "Monthly shared reads, novel and short-story picks, sci-fi classics and library talk.",
    uye: 452,
    avatar: false,
    katildi: true,
  },
  {
    kod: "istanbul-bulusma",
    adTr: "İstanbul Topluluğu",
    adEn: "Istanbul Local",
    konuTr: "Kadıköy, Beşiktaş ve çevresinde teknoloji, kahve ve kültür buluşmaları.",
    konuEn: "Tech, coffee and culture meetups around Kadikoy, Besiktas and across Istanbul.",
    uye: 428,
    avatar: true,
  },
  {
    kod: "astronomi-uzay",
    adTr: "Astronomi ve Uzay",
    adEn: "Astronomy & Space",
    konuTr: "Teleskop gözlemleri, gökyüzü takvimi, astrofizik haberleri ve gece fotoğrafı.",
    konuEn: "Telescope observations, sky calendars, astrophysics news and night-sky shots.",
    uye: 394,
    avatar: true,
  },
  {
    kod: "bisiklet-doga",
    adTr: "Bisiklet ve Doğa",
    adEn: "Cycling & Trails",
    konuTr: "Hafta sonu sahil sürüşleri, uzun tur rotaları, bakım ipuçları ve kamp ekipmanı.",
    konuEn: "Weekend coastal rides, touring routes, bike maintenance and camping gear.",
    uye: 361,
    avatar: false,
  },
  {
    kod: "python-yapay-zeka",
    adTr: "Python ve Veri Bilimi",
    adEn: "Python & Data Science",
    konuTr: "Python paketleri, yerel yapay zeka modelleri, veri görselleştirme ve otomasyon betikleri.",
    konuEn: "Python packages, local AI models, data visualisation and automation scripts.",
    uye: 348,
    avatar: false,
  },
  {
    kod: "arch-nixos",
    adTr: "Arch ve NixOS",
    adEn: "Arch & NixOS",
    konuTr: "Tekrarlanabilir sistem yapılandırmaları, dotfiles, Hyprland ve minimal Linux kurulumları.",
    konuEn: "Reproducible system configs, dotfiles, Hyprland and minimal Linux setups.",
    uye: 325,
    avatar: true,
  },
  {
    kod: "godot-oyun",
    adTr: "Godot Oyun Geliştirme",
    adEn: "Godot Game Dev",
    konuTr: "GDScript, piksel sanat, oyun mekaniği prototipleri ve 48 saatlik game jam duyuruları.",
    konuEn: "GDScript, pixel art, gameplay prototypes and 48-hour game jam announcements.",
    uye: 304,
    avatar: false,
  },
  {
    kod: "ingilizce-pratik",
    adTr: "Dil Pratiği ve Çeviri",
    adEn: "Language Exchange",
    konuTr: "Türkçe, İngilizce, Almanca ve Japonca günlük pratik; açık kaynak yazılım yerelleştirme (l10n) yardımlaşması.",
    konuEn: "Daily practice in Turkish, English, German and Japanese, plus open-source localisation (l10n) help.",
    uye: 289,
    avatar: false,
  },
  {
    kod: "donanim-elektronik",
    adTr: "Donanım ve Elektronik",
    adEn: "Electronics & Hardware",
    konuTr: "Lehimleme, PCB tasarımı, mikrodenetleyici projeleri, Raspberry Pi ve ev laboratuvarı.",
    konuEn: "Soldering, PCB design, microcontroller builds, Raspberry Pi and homelab setups.",
    uye: 274,
    avatar: true,
  },
  {
    kod: "blender-3d",
    adTr: "Blender ve 3D Sanat",
    adEn: "Blender & 3D Art",
    konuTr: "Modelleme, gölgelendirme, animasyon ve düşük poligon sahneler.",
    konuEn: "Modelling, shading, animation and low-poly scenes.",
    uye: 256,
    avatar: false,
  },
  {
    kod: "synth-produksiyon",
    adTr: "Sentez ve Ses Prodüksiyonu",
    adEn: "Synths & Audio Production",
    konuTr: "Modüler sentezleyiciler, Linux'ta DAW kurulumu, kayıt teknikleri ve ev stüdyosu.",
    konuEn: "Modular synths, Linux DAW workflows, recording tips and home studios.",
    uye: 238,
    avatar: false,
  },
  {
    kod: "ankara-yerel",
    adTr: "Ankara Buluşmaları",
    adEn: "Ankara Local",
    konuTr: "Kızılay, Bahçeli ve ODTÜ çevresinde açık kaynak ve kitap sohbetleri.",
    konuEn: "Open-source and book meetups around Kizilay, Bahceli and METU.",
    uye: 221,
    avatar: false,
  },
  {
    kod: "satranc-masa",
    adTr: "Satranç ve Masa Oyunları",
    adEn: "Chess & Board Games",
    konuTr: "Lichess turnuvaları, açılış analizleri ve strateji kutu oyunları.",
    konuEn: "Lichess tournaments, opening analysis and strategy board games.",
    uye: 205,
    avatar: true,
  },
  {
    kod: "sinema-film",
    adTr: "Sinema ve Kısa Film",
    adEn: "Cinema & Filmmaking",
    konuTr: "Bağımsız sinema, yönetmen incelemeleri, kurgu yazılımları ve festival önerileri.",
    konuEn: "Independent cinema, director retrospectives, video editing and festival picks.",
    uye: 194,
    avatar: false,
  },
  {
    kod: "kosu-yuruyus",
    adTr: "Koşu ve Doğa Yürüyüşü",
    adEn: "Running & Hiking",
    konuTr: "Sabah koşuları, Likya Yolu ve hafta sonu trekking rotaları.",
    konuEn: "Morning runs, Lycian Way notes and weekend hiking trails.",
    uye: 182,
    avatar: false,
  },
  {
    kod: "matematik-mantik",
    adTr: "Matematik ve Mantık",
    adEn: "Mathematics & Logic",
    konuTr: "Doğrusal cebir, olasılık, tip teorisi ve haftalık bulmaca soruları.",
    konuEn: "Linear algebra, probability, type theory and weekly puzzle threads.",
    uye: 169,
    avatar: false,
  },
  {
    kod: "izmir-kordon",
    adTr: "İzmir Yerel",
    adEn: "Izmir Local",
    konuTr: "Alsancak ve Bostanlı tarafında etkinlikler, kahve ve bisiklet turları.",
    konuEn: "Events, coffee and cycling rides around Alsancak and Bostanli.",
    uye: 158,
    avatar: false,
  },
  {
    kod: "japonca-ogren",
    adTr: "Japonca Öğrenenler",
    adEn: "Japanese Learners",
    konuTr: "Kanji çalışma yöntemleri, manga okuma kulübü ve JLPT hazırlığı.",
    konuEn: "Kanji study methods, manga reading club and JLPT prep.",
    uye: 147,
    avatar: true,
  },
  {
    kod: "krita-cizim",
    adTr: "Krita ve Dijital Çizim",
    adEn: "Krita & Digital Drawing",
    konuTr: "Fırça paketleri, eskiz paylaşımları, çizgi roman panelleri ve geri bildirim.",
    konuEn: "Brush packs, sketch sharing, comic panels and friendly critique.",
    uye: 136,
    avatar: false,
  },
  {
    kod: "selfhost-ev",
    adTr: "Kendi Sunucun (Self-Host)",
    adEn: "Self-Hosting & Homelab",
    konuTr: "Yedekleme, ters vekil, WireGuard, düşük güç tüketimli ev sunucuları ve güvenlik.",
    konuEn: "Backups, reverse proxies, WireGuard, low-power home servers and security.",
    uye: 129,
    avatar: false,
  },
  {
    kod: "siir-deneme",
    adTr: "Şiir ve Deneme",
    adEn: "Poetry & Essays",
    konuTr: null,
    konuEn: null,
    uye: 118,
    avatar: false,
  },
  {
    kod: "felsefe-tarih",
    adTr: "Bilim Tarihi ve Felsefe",
    adEn: "History of Science",
    konuTr: "Bilim felsefesi, kaynak okumaları ve sakin tartışmalar. Onaylı katılım.",
    konuEn: "Philosophy of science, primary texts and calm discussions. Knock to join.",
    uye: 109,
    avatar: false,
    kapi: true,
  },
  {
    kod: "gitar-akustik",
    adTr: "Gitar ve Akustik",
    adEn: "Acoustic & Guitar",
    konuTr: "Akorlar, parmak tekniği, kayıt ekipmanı ve haftalık kısa kayıtlar.",
    konuEn: "Chords, fingerstyle, recording gear and weekly short clips.",
    uye: 96,
    avatar: false,
  },
  {
    kod: "dagcilik-kamp",
    adTr: "Kamp ve Dağcılık",
    adEn: "Camping & Climbing",
    konuTr: "Hafif çadırlar, dört mevsim uyku tulumları ve rota güvenliği.",
    konuEn: "Ultralight tents, four-season gear and route safety.",
    uye: 88,
    avatar: false,
  },
  {
    kod: "tipografi-font",
    adTr: "Tipografi ve Yazı Tipleri",
    adEn: "Typography & Fonts",
    konuTr: "Açık kaynak yazı tipleri, okunabilirlik ve satır aralığı detayları.",
    konuEn: "Open-source typefaces, legibility and line-height craft.",
    uye: 79,
    avatar: false,
  },
  {
    kod: "acik-sohbet",
    adTr: "Sakin Kahve Molası",
    adEn: "Quiet Coffee Break",
    konuTr: null,
    konuEn: null,
    uye: 64,
    avatar: false,
  },
];

const DIGER_SUNUCULAR: Record<string, readonly OdaTaslagi[]> = {
  "matrix.org": [
    { kod: "matrix", adTr: "Matrix HQ", adEn: "Matrix HQ", konuTr: "Matrix protokolü, istemciler ve genel topluluk sohbeti.", konuEn: "General Matrix protocol, clients and community discussion.", uye: 48200, avatar: true },
    { kod: "matrix-space", adTr: "Matrix Community", adEn: "Matrix Community", konuTr: "Resmi ve topluluk Matrix odalarını toplayan ana alan.", konuEn: "Main space gathering official and community Matrix rooms.", uye: 22400, avatar: true, alan: true, altSayisi: 18 },
    { kod: "rust", adTr: "Rust Programming", adEn: "Rust Programming", konuTr: "Rust programlama dili, Cargo ve ekosistem soruları.", konuEn: "Rust programming language, Cargo and ecosystem help.", uye: 16850, avatar: true },
    { kod: "linux-general", adTr: "Linux", adEn: "Linux", konuTr: "Tüm Linux dağıtımları, çekirdek ve masaüstü yardımlaşması.", konuEn: "All Linux distros, kernel and desktop help.", uye: 14300, avatar: true },
    { kod: "selfhosted", adTr: "Self-Hosted", adEn: "Self-Hosted", konuTr: "Kendi sunucusunda barındırılan özgür yazılımlar ve ağ kurulumu.", konuEn: "Self-hosted free software, Docker and networking.", uye: 9420, avatar: false },
    { kod: "linux-gaming", adTr: "Linux Gaming", adEn: "Linux Gaming", konuTr: "Proton, Wine, Vulkan ve Linux üzerinde oyun performansı.", konuEn: "Proton, Wine, Vulkan and gaming on Linux.", uye: 7840, avatar: true },
    { kod: "photography", adTr: "Photography", adEn: "Photography", konuTr: "Dijital ve analog fotoğrafçılık, lensler ve açık kaynak düzenleme.", konuEn: "Digital and film photography, lenses and open-source editing.", uye: 5210, avatar: true },
    { kod: "music", adTr: "Music Discovery", adEn: "Music Discovery", konuTr: "Tür fark etmeksizin albüm ve sanatçı önerileri.", konuEn: "Album and artist recommendations across every genre.", uye: 4680, avatar: false },
    { kod: "books", adTr: "Books & Reading", adEn: "Books & Reading", konuTr: "Şu an ne okuyorsun? Roman, kurgu dışı ve bilimkurgu.", konuEn: "What are you reading? Fiction, non-fiction and sci-fi.", uye: 3920, avatar: false },
    { kod: "science", adTr: "Science & Physics", adEn: "Science & Physics", konuTr: "Fizik, biyoloji, astronomi ve güncel makale tartışmaları.", konuEn: "Physics, biology, astronomy and paper discussions.", uye: 3540, avatar: false },
    { kod: "foss-art", adTr: "FOSS Art & Design", adEn: "FOSS Art & Design", konuTr: "Blender, Krita, Inkscape ve GIMP ile sanat ve tasarım.", konuEn: "Art and design with Blender, Krita, Inkscape and GIMP.", uye: 3180, avatar: true },
    { kod: "languages", adTr: "Language Learning", adEn: "Language Learning", konuTr: "Yabancı dil öğrenenler için kaynak ve pratik odası.", konuEn: "Resources and practice for language learners.", uye: 2760, avatar: false },
    { kod: "foss-space", adTr: "Open Source Hub", adEn: "Open Source Hub", konuTr: "Özgür yazılım projeleri ve geliştirici odaları.", konuEn: "Free software projects and developer rooms.", uye: 6150, avatar: true, alan: true, altSayisi: 14 },
    { kod: "privacy-space", adTr: "Privacy & Security", adEn: "Privacy & Security", konuTr: "Uçtan uca şifreleme, gizlilik araçları ve güvenlik haberleri.", konuEn: "End-to-end encryption, privacy tools and security news.", uye: 5890, avatar: false, alan: true, altSayisi: 9 },
  ],
  "gnome.org": [
    { kod: "gnome-space", adTr: "GNOME Community", adEn: "GNOME Community", konuTr: "GNOME masaüstü, çekirdek uygulamalar ve tasarım odaları.", konuEn: "GNOME desktop, core apps and design rooms.", uye: 4200, avatar: true, alan: true, altSayisi: 16 },
    { kod: "gnome", adTr: "GNOME General", adEn: "GNOME General", konuTr: "GNOME masaüstü ortamı üzerine genel sohbet ve duyurular.", konuEn: "General discussion and announcements for GNOME desktop.", uye: 3120, avatar: true },
    { kod: "gtk", adTr: "GTK & Libadwaita", adEn: "GTK & Libadwaita", konuTr: "GTK 4, Libadwaita bileşenleri ve Rust/C bağlantıları.", konuEn: "GTK 4, Libadwaita widgets and Rust/C bindings.", uye: 2480, avatar: true },
    { kod: "design", adTr: "GNOME Design", adEn: "GNOME Design", konuTr: "İnsan arayüzü ilkeleri, simgeler ve uygulama tasarım incelemeleri.", konuEn: "HIG, icon craft and application design reviews.", uye: 1640, avatar: false },
    { kod: "shell", adTr: "GNOME Shell & Mutter", adEn: "GNOME Shell & Mutter", konuTr: "Wayland birleştirici, pencere yönetimi ve performans.", konuEn: "Wayland compositor, window management and performance.", uye: 1490, avatar: false },
    { kod: "l10n", adTr: "GNOME Translation", adEn: "GNOME Translation", konuTr: "GNOME çeviri ekipleri ve yerelleştirme eşgüdümü.", konuEn: "GNOME translation teams and localisation coordination.", uye: 890, avatar: false },
    { kod: "apps-space", adTr: "GNOME Circle", adEn: "GNOME Circle", konuTr: "GNOME ekosistemi için bağımsız GTK uygulamaları alanı.", konuEn: "Independent GTK apps in the GNOME ecosystem.", uye: 1850, avatar: true, alan: true, altSayisi: 12 },
  ],
  "kde.org": [
    { kod: "kde-space", adTr: "KDE Community", adEn: "KDE Community", konuTr: "KDE Plasma, uygulamalar ve geliştirici çalışma alanları.", konuEn: "KDE Plasma, apps and contributor spaces.", uye: 5100, avatar: true, alan: true, altSayisi: 20 },
    { kod: "plasma", adTr: "KDE Plasma", adEn: "KDE Plasma", konuTr: "Plasma masaüstü, KWin Wayland ve kullanıcı yardımı.", konuEn: "Plasma desktop, KWin Wayland and user help.", uye: 3680, avatar: true },
    { kod: "krita", adTr: "Krita Painting", adEn: "Krita Painting", konuTr: "Krita ile dijital resim, illüstrasyon ve animasyon.", konuEn: "Digital painting, illustration and animation with Krita.", uye: 2140, avatar: true },
    { kod: "kdenlive", adTr: "Kdenlive Video", adEn: "Kdenlive Video", konuTr: "Açık kaynak video kurgu, sinema ve efekt sohbetleri.", konuEn: "Open-source video editing, cinema and effects.", uye: 1520, avatar: false },
    { kod: "kde-dev", adTr: "KDE Development", adEn: "KDE Development", konuTr: "Qt, Kirigami ve KDE Frameworks geliştirici odası.", konuEn: "Qt, Kirigami and KDE Frameworks development.", uye: 1310, avatar: false },
    { kod: "kde-i18n", adTr: "KDE Localization", adEn: "KDE Localization", konuTr: "KDE yazılım ve belge çevirileri.", konuEn: "KDE software and documentation translations.", uye: 740, avatar: false },
  ],
  "mozilla.org": [
    { kod: "mozilla-space", adTr: "Mozilla Community", adEn: "Mozilla Community", konuTr: "Firefox, Thunderbird, MDN ve açık web topluluk odaları.", konuEn: "Firefox, Thunderbird, MDN and open-web community rooms.", uye: 4800, avatar: true, alan: true, altSayisi: 15 },
    { kod: "firefox", adTr: "Firefox Nightly", adEn: "Firefox Nightly", konuTr: "Yeni Firefox özellikleri, hata ayıklama ve tarayıcı testi.", konuEn: "New Firefox features, bug triage and browser testing.", uye: 3250, avatar: true },
    { kod: "rust-gecko", adTr: "Rust & Gecko", adEn: "Rust & Gecko", konuTr: "Gecko motorunda Rust, WebAssembly ve tarayıcı güvenliği.", konuEn: "Rust in Gecko, WebAssembly and browser security.", uye: 1920, avatar: false },
    { kod: "mdn", adTr: "MDN Web Docs", adEn: "MDN Web Docs", konuTr: "Web standartları, CSS, HTML ve JavaScript belgelendirmesi.", konuEn: "Web standards, CSS, HTML and JavaScript documentation.", uye: 1640, avatar: true },
    { kod: "thunderbird", adTr: "Thunderbird", adEn: "Thunderbird", konuTr: "Açık kaynak e-posta, takvim ve masaüstü/Android istemcisi.", konuEn: "Open-source email, calendar and desktop/Android client.", uye: 2110, avatar: true },
    { kod: "l10n", adTr: "Mozilla L10n", adEn: "Mozilla L10n", konuTr: "Mozilla ürünlerinin dil ve çeviri toplulukları.", konuEn: "Language and translation communities for Mozilla products.", uye: 910, avatar: false },
  ],
  "fedora.im": [
    { kod: "fedora-space", adTr: "Fedora Project", adEn: "Fedora Project", konuTr: "Fedora Workstation, Atomic masaüstleri ve paketleme odaları.", konuEn: "Fedora Workstation, Atomic desktops and packaging rooms.", uye: 4450, avatar: true, alan: true, altSayisi: 19 },
    { kod: "fedora", adTr: "Fedora Lounge", adEn: "Fedora Lounge", konuTr: "Fedora Linux kullanıcıları için genel sohbet ve hızlı yardım.", konuEn: "General chat and quick help for Fedora Linux users.", uye: 3420, avatar: true },
    { kod: "silverblue", adTr: "Fedora Silverblue", adEn: "Fedora Silverblue", konuTr: "Değişmez (OSTree) masaüstü, Flatpak ve Toolbx iş akışları.", konuEn: "Immutable (OSTree) desktop, Flatpak and Toolbx workflows.", uye: 2290, avatar: true },
    { kod: "fedora-gaming", adTr: "Fedora Gaming", adEn: "Fedora Gaming", konuTr: "Fedora'da Steam, sürücüler ve Linux oyun optimizasyonları.", konuEn: "Steam, drivers and Linux gaming tweaks on Fedora.", uye: 1180, avatar: false },
    { kod: "fedora-design", adTr: "Fedora Design", adEn: "Fedora Design", konuTr: "Duvar kâğıtları, sürüm görselleri ve Inkscape tasarımları.", konuEn: "Wallpapers, release artwork and Inkscape design.", uye: 960, avatar: false },
    { kod: "fedora-docs", adTr: "Fedora Docs & L10n", adEn: "Fedora Docs & L10n", konuTr: "Fedora belgeleri ve dil çeviri ekipleri.", konuEn: "Fedora documentation and translation teams.", uye: 680, avatar: false },
  ],
};

// Cached per-server directories so joins mutate `uye = true` consistently across queries.
// Katılmaların sorgular arasında `uye = true` olarak tutarlı kalması için sunucu başına önbellek.
let sunucuDizinleri: Map<string, BulunanOda[]> | null = null;
let hazirlandi = false;

function tumDizinleriKur(veri: VitrinVerisi): Map<string, BulunanOda[]> {
  if (sunucuDizinleri) return sunucuDizinleri;
  const en = ingilizceMi();
  const harita = new Map<string, BulunanOda[]>();

  const yerelOdalar = YEREL_TASLAKLAR.map((t) => taslakKur(veri.sunucu, t, en)).sort((a, b) => b.uyeSayisi - a.uyeSayisi);
  harita.set(veri.sunucu.toLowerCase(), yerelOdalar);

  for (const [sunucu, taslaklar] of Object.entries(DIGER_SUNUCULAR)) {
    const liste = taslaklar.map((t) => taslakKur(sunucu, t, en)).sort((a, b) => b.uyeSayisi - a.uyeSayisi);
    harita.set(sunucu.toLowerCase(), liste);
  }

  sunucuDizinleri = harita;
  return harita;
}

function sahteAlanCocuklari(alanId: string, adet: number, sunucu: string): AlanOgesi[] {
  return Array.from({ length: adet }, (_, i) => ({
    id: `${alanId}-cocuk-${i + 1}`,
    ad: `Oda ${i + 1}`,
    avatarHarf: "O",
    avatarMxc: null,
    konu: null,
    uyeSayisi: 24 + i * 7,
    alan: false,
    altSayisi: 0,
    katildi: false,
    katilim: "acik",
    bekleyen: null,
    dm: false,
    onerilen: i < 2,
    via: [sunucu],
  }));
}

/**
 * Populates rich Explore directory data (34 rooms + 7 spaces on default server, plus space metadata for rubychat
 * and showcase spaces, and sample recent messages for previews). Safe to call once right after `vitrinVerisiOlustur()`.
 * Zengin Keşfet dizin verisini (varsayılan sunucuda 34 oda + 7 alan, rubychat ve vitrin alanları için alt oda sayıları
 * ve önizleme mesajları) doldurur. `vitrinVerisiOlustur()` sonrası bir kez çağrılır.
 */
export function ekKesfetVeriHazirla(veri: VitrinVerisi): void {
  if (hazirlandi) return;
  hazirlandi = true;
  const en = ingilizceMi();
  const harita = tumDizinleriKur(veri);
  const yerel = harita.get(veri.sunucu.toLowerCase()) ?? [];

  // Replace the tiny 6-room default showcase list with the rich 41-entry directory.
  // Küçük 6 odalı varsayılan vitrin listesini zengin 41 öğeli dizinle değiştir.
  veri.kesifOdalar = yerel;

  // Populate rubychat official space metadata so the Featured card displays room + member counts.
  // Öne çıkan kartın oda + üye sayısını gösterebilmesi için resmi rubychat alanı üst verisini doldur.
  if (!veri.alanIcerikleri[RUBYCHAT_ALAN_ID]) {
    veri.alanIcerikleri[RUBYCHAT_ALAN_ID] = {
      alan: {
        id: RUBYCHAT_ALAN_ID,
        ad: RUBYCHAT_ALAN_AD,
        avatarHarf: "R",
        avatarMxc: null,
        konu: en ? "Official rubychat community space" : "Resmi rubychat topluluk alanı",
        uyeSayisi: 248,
        alan: true,
        altSayisi: 6,
        katildi: false,
        katilim: "acik",
        bekleyen: null,
        dm: false,
        onerilen: true,
        via: [veri.sunucu, "matrix.org"],
      },
      cocuklar: sahteAlanCocuklari(RUBYCHAT_ALAN_ID, 6, veri.sunucu),
    };
  }

  // Register space child counts for showcase spaces so space cards show "N rooms" without extra fetches.
  // Alan kartlarının ek istek olmadan "N oda" gösterebilmesi için vitrin alanlarının alt oda sayılarını kaydet.
  for (const taslak of YEREL_TASLAKLAR) {
    if (!taslak.alan || !taslak.altSayisi) continue;
    const odaId = `!kesfet-${veri.sunucu}-${taslak.kod}:${veri.sunucu}`;
    if (!veri.alanIcerikleri[odaId]) {
      veri.alanIcerikleri[odaId] = {
        alan: {
          id: odaId,
          ad: en ? taslak.adEn : taslak.adTr,
          avatarHarf: (en ? taslak.adEn : taslak.adTr).charAt(0).toUpperCase(),
          avatarMxc: taslak.avatar ? `mxc://${veri.sunucu}/vitrin-${taslak.kod}` : null,
          konu: en ? taslak.konuEn : taslak.konuTr,
          uyeSayisi: taslak.uye,
          alan: true,
          altSayisi: taslak.altSayisi,
          katildi: Boolean(taslak.katildi),
          katilim: "acik",
          bekleyen: null,
          dm: false,
          onerilen: false,
          via: [veri.sunucu],
        },
        cocuklar: sahteAlanCocuklari(odaId, taslak.altSayisi, veri.sunucu),
      };
    }
  }

  // Sample preview messages for top popular rooms · En popüler odalar için örnek önizleme mesajları
  const simdi = Date.now();
  const dk = 60_000;
  const ornekOnizlemeler: Record<string, OnizlemeMesaji[]> = {
    [`!kesfet-${veri.sunucu}-rust-tr:${veri.sunucu}`]: [
      {
        olayId: "$ek-rust-1",
        gonderen: `@mert:${veri.sunucu}`,
        gonderenAd: "Mert",
        kendi: false,
        zaman: simdi - 42 * dk,
        metin: en ? "Tauri 2 IPC latency dropped nicely after switching to zero-copy buffers" : "Sıfır kopya tamponlara geçince Tauri 2 IPC gecikmesi epey düştü",
        tur: "metin",
      },
      {
        olayId: "$ek-rust-2",
        gonderen: `@elif:${veri.sunucu}`,
        gonderenAd: "Elif",
        kendi: false,
        zaman: simdi - 19 * dk,
        metin: en ? "Agreed, release builds feel instant now" : "Kesinlikle, yayın derlemesi artık anında açılıyor",
        tur: "metin",
      },
    ],
    [`!kesfet-${veri.sunucu}-svelte-ui:${veri.sunucu}`]: [
      {
        olayId: "$ek-svelte-1",
        gonderen: `@zeynep:${veri.sunucu}`,
        gonderenAd: "Zeynep",
        kendi: false,
        zaman: simdi - 35 * dk,
        metin: en ? "Container queries make sidebar-to-grid layouts completely painless" : "Container query'ler dar sütundan ızgaraya geçişi çok temiz çözüyor",
        tur: "metin",
      },
    ],
    [`!kesfet-${veri.sunucu}-fotograf-analog:${veri.sunucu}`]: [
      {
        olayId: "$ek-foto-1",
        gonderen: `@deniz:${veri.sunucu}`,
        gonderenAd: "Deniz",
        kendi: false,
        zaman: simdi - 95 * dk,
        metin: en ? "Pushed a roll of HP5 to 1600 in Rodinal, contrast looks crisp" : "HP5 makarayı 1600'e itip banyo ettim, kontrast çok dengeli oldu",
        tur: "metin",
      },
    ],
  };

  Object.assign(veri.kesifOnizlemeler, ornekOnizlemeler);
}

/** Look up a room across all showcase server directories (for `alana_katil` and `baglanti_onizle`). · Tüm vitrin sunucu dizinlerinde oda arar (`alana_katil` ve `baglanti_onizle` için). */
export function ekKesfetOdaBul(veri: VitrinVerisi, kimlik: string): BulunanOda | undefined {
  const harita = tumDizinleriKur(veri);
  for (const liste of harita.values()) {
    const bulunan = liste.find((o) => o.odaId === kimlik || o.adres === kimlik);
    if (bulunan) return bulunan;
  }
  return veri.kesifOdalar.find((o) => o.odaId === kimlik || o.adres === kimlik);
}

/**
 * Drop-in showcase mock for the `odalari_kesfet` Tauri command:
 * supports server switching, `bos.example` (empty directory), `hata.example` (error state),
 * arbitrary custom servers, Turkish/accent-insensitive search, room/space filtering, and cursor pagination.
 * `odalari_kesfet` Tauri komutu için doğrudan kullanılabilir vitrin taklidi:
 * sunucu değiştirme, `bos.example` (boş dizin), `hata.example` (hata hâli), isteğe bağlı özel sunucular,
 * Türkçe/aksan duyarsız arama, oda/alan süzme ve imleçli sayfalama destekler.
 */
export function ekKesfetSorgula(veri: VitrinVerisi, arg: Record<string, unknown>): KesifSayfasi {
  const harita = tumDizinleriKur(veri);
  const hamSunucu = typeof arg.sunucu === "string" ? sunucuTemizle(arg.sunucu) : "";
  const sunucu = hamSunucu || veri.sunucu;
  const sorgu = normMetin(String(arg.sorgu ?? "").trim());
  const tur = String(arg.tur ?? "");
  const baslangic = typeof arg.sonraki === "string" && /^\d+$/.test(arg.sonraki) ? Number(arg.sonraki) : 0;

  if (sunucu === "hata.example") {
    throw { tur: "ag", mesaj: "directory_unreachable" } satisfies Hata;
  }
  if (sunucu === "bos.example") {
    return { odalar: [], sonraki: null, sunucu };
  }

  let kaynak = harita.get(sunucu);
  if (!kaynak) {
    // Any custom server typed in "Another server…" gets a small realistic directory on the fly.
    // "Başka sunucu…" ile yazılan her özel sunucu için anında küçük, gerçekçi bir dizin üret.
    const en = ingilizceMi();
    kaynak = [
      taslakKur(sunucu, { kod: "genel", adTr: `${sunucu} Genel`, adEn: `${sunucu} General`, konuTr: "Sunucu topluluğu için herkese açık sohbet odası.", konuEn: "Public community lobby for this homeserver.", uye: 142, avatar: true }, en),
      taslakKur(sunucu, { kod: "destek", adTr: "Yardım ve Destek", adEn: "Help & Support", konuTr: "Hesap, istemci ve sunucu soruları.", konuEn: "Account, client and server questions.", uye: 87 }, en),
      taslakKur(sunucu, { kod: "topluluk", adTr: `${sunucu} Alanı`, adEn: `${sunucu} Space`, konuTr: "Bu sunucudaki herkese açık odaların alanı.", konuEn: "Space grouping public rooms on this server.", uye: 210, alan: true }, en),
    ];
    harita.set(sunucu, kaynak);
  }

  const suzulen = kaynak.filter((o) => {
    if (tur === "oda" && o.alan) return false;
    if (tur === "alan" && !o.alan) return false;
    if (!sorgu) return true;
    const metin = normMetin(`${o.ad ?? ""} ${o.adres ?? ""} ${o.konu ?? ""}`);
    return metin.includes(sorgu);
  });

  const sayfa = suzulen.slice(baslangic, baslangic + SAYFA_BOYUTU);
  const sonrakiIndex = baslangic + SAYFA_BOYUTU;
  return {
    odalar: sayfa,
    sonraki: sonrakiIndex < suzulen.length ? String(sonrakiIndex) : null,
    sunucu,
  };
}
