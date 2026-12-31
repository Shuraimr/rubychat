<!--
  What the launcher (OdaPaleti) finds: chats, commands and messages together under their own headings, nothing to pick before searching.
  With the advanced search on (Ben › Arama) there is a filter strip and the user's own order. The card gives the text and the keys (`tus`).
  Messages arrive a moment later than the rest, so by default they stand last: nothing already on screen moves under the finger or Enter.
  Launcher'ın (OdaPaleti) bulduğu: sohbetler, komutlar ve mesajlar kendi başlıkları altında birlikte; aramadan önce seçilecek bir şey yok.
  Gelişmiş arama açıksa (Ben › Arama) süzgeç şeridi ve kullanıcının kendi sırası gelir. Metni ve tuşları (`tus`) kart verir.
  Mesajlar ötekilerden bir an sonra geldiği için kendiliğinden sondadır: ekranda duran hiçbir şey parmağın ya da Enter'ın altından kaymaz.
-->
<script lang="ts" module>
  import { mount, unmount } from "svelte";
  import type { MesajAramaSonucu, OdaOzeti } from "../api/tipler";
  import type { IkonAdi } from "./Ikon.svelte";

  export interface PaletKomutu {
    id: string;
    etiket: string;
    alt?: string;
    ikon: IkonAdi;
    kisayol?: string;
    anahtarlar: string;
    calistir: () => void;
  }

  /** One row of the list; `bolum` is set on the first row of a section · Listenin bir satırı; `bolum` bir bölümün ilk satırında bulunur */
  export type Oge = { bolum?: string } & (
    | { tur: "baglanti" }
    | { tur: "sohbet"; o: OdaOzeti }
    | { tur: "son"; s: string }
    | { tur: "komut"; k: PaletKomutu }
    | { tur: "mesaj"; m: MesajAramaSonucu }
  );

  /** Mounted OdaKesfet instance when opened from a command · Bir komuttan açılan OdaKesfet örneği */
  let aktifKesfet: ReturnType<typeof mount> | null = null;
</script>

<script lang="ts">
  import { kisayollar } from "../ayarDosyasi/kisayol.svelte";
  import { onDestroy, tick } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { Tween } from "svelte/motion";
  import { atlama, EN_AZ_KARAKTER, MesajAramasi } from "../arama-mesaj/durum.svelte";
  import type { Bolum, Suzgec } from "../aramaDuzeni";
  import { katla, puan } from "../adEslesme";
  import { alanlar } from "../durum/alanlar.svelte";
  import { aramaDuzeni } from "../durum/aramaDuzeni.svelte";
  import { ayarlar, type Tema } from "../durum/ayarlar.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { duzen } from "../durum/duzen.svelte";
  import { temaGalerisi } from "../durum/temaGalerisi.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { istekler } from "../durum/istekler.svelte";
  import { baglantiAc as matrisBaglantiAc } from "../durum/matrisBaglanti.svelte";
  import { dikkatIster, odalar } from "../durum/odalar.svelte";
  import { sonAramaEkle, sonAramalariOku, sonAramalariTemizle, sonAramaSil, sorguAyir } from "../durum/sonAramalar";
  import { fareOynadi } from "../fareOynadi";
  import { waapiOynat } from "../gecis";
  import { egri, sureMs } from "../hareket";
  import { t, type Anahtar } from "../i18n";
  import { sohbetRenk } from "../kisiRenk";
  import { kaydirarakGoster, kaydirmaDurdur, secimKutusu } from "../kaydir";
  import { klavye } from "../klavyeKisayol.svelte";
  import { matrisBaglantiCoz } from "../matrisBaglanti";
  import { goreliZaman } from "../zaman-bicim";
  import Avatar from "./Avatar.svelte";
  import Ikon from "./Ikon.svelte";
  import KlasorSekmeleri from "./KlasorSekmeleri.svelte";
  import OdaKesfet from "./OdaKesfet.svelte";
  import OkunmamisRozeti from "./OkunmamisRozeti.svelte";

  let { sorgu = $bindable(), secili = $bindable(), alan, onkapat }: {
    sorgu: string;
    /** The highlighted row, for whoever shows a preview of it · Vurgulu satır; önizlemesini gösterecek olana */
    secili?: Oge;
    /** The field that types here; it keeps the focus · Buraya yazan alan; odak onda kalır */
    alan?: HTMLInputElement;
    onkapat: () => void;
  } = $props();

  // ---- Advanced search only: the filter strip · Yalnızca gelişmiş aramada: süzgeç şeridi ----
  const SUZGEC_AD: Record<Suzgec, Anahtar> = {
    tumu: "sohbetler.tumu", okunmamis: "sohbetler.okunmamis", kisiler: "sohbetler.kisiler", gruplar: "sohbetler.gruplar",
    alanlar: "alanlar.baslik", mesajlar: "mesajAra.baslik", komutlar: "palet.komutlar",
  };
  let secilenSuzgec = $state<Suzgec>("tumu");
  const suzgecler = $derived(aramaDuzeni.gorunenSuzgec.map((id) => ({ id, ad: t(SUZGEC_AD[id]) })));
  const seritVar = $derived(suzgecler.length > 1);
  // A filter hidden while it was chosen falls back to "All". · Seçiliyken gizlenen süzgeç "Tümü"ne düşer.
  const suzgec = $derived<Suzgec>(suzgecler.some((x) => x.id === secilenSuzgec) ? secilenSuzgec : "tumu");
  const suzgecSira = $derived(suzgecler.findIndex((x) => x.id === suzgec));
  // The pill glides to the filter as it does over the chat list; here no finger moves it, so the way is made here.
  // Hap süzgece sohbet listesindeki gibi süzülür; burada onu parmak taşımadığı için yolu burada üretilir.
  const hap = Tween.of(() => suzgecSira, { duration: () => sureMs("--sure-orta"), easing: cubicOut });
  // The new results come in from the side the pill went to. With Tab held down they simply stand there: a list that starts over each time is never seen.
  // Yeni sonuçlar hapın gittiği yandan gelir. Tab basılı tutulurken yalnızca yerinde dururlar: her seferinde baştan başlayan liste hiç görülmez.
  let oncekiSira = -1;
  let sonGecis = 0;
  $effect(() => {
    const yon = Math.sign(suzgecSira - oncekiSira);
    const ilk = oncekiSira < 0;
    oncekiSira = suzgecSira;
    const sure = sureMs("--sure-orta");
    const simdi = performance.now();
    const pesPese = simdi - sonGecis < sure;
    sonGecis = simdi;
    if (ilk || !yon || !liste || !sure || pesPese) return;
    waapiOynat(liste, [{ transform: `translate3d(${yon * 16}px, 0, 0)`, opacity: 0.01 }, { transform: "none", opacity: 1 }], { duration: sure, easing: egri("--egri-ac"), fill: "backwards" }, "transform, opacity");
  });
  function suzgecSec(id: string) {
    secilenSuzgec = id as Suzgec;
    alan?.focus();
  }
  function suzgecte(o: OdaOzeti, s: string): boolean {
    // Spaces are found by name only; without a query the list is the chats last visited. · Alanlar yalnızca adla bulunur; sorgu yokken liste son gidilen sohbetlerdir.
    if (suzgec === "tumu") return !o.alan || !!s;
    if (suzgec === "alanlar") return o.alan;
    if (o.alan) return false;
    return suzgec === "okunmamis" ? dikkatIster(o) : suzgec === "kisiler" ? o.dm : suzgec === "gruplar" && !o.dm;
  }

  let sira = $state(0);
  let secimEl: HTMLElement | undefined = $state();
  /** The keys moved the selection: the box glides and the list follows. The mouse is already there. · Seçimi tuşlar oynattı: kutu süzülür, liste izler. Fare zaten oradadır. */
  let tusla = false;
  let sonlar = $state(sonAramalariOku());
  let liste: HTMLDivElement | undefined = $state();
  // Frozen at opening: a new message must not move the rows under the finger. · Açılışta dondurulur: yeni mesaj satırları oynatmamalı.
  const ziyaret = [...klavye.ziyaret];
  const mesajArama = new MesajAramasi();

  function yeniSira(id: string): number {
    if (id === gezinme.acikOdaId) return 1e6;
    const i = ziyaret.indexOf(id);
    return i < 0 ? 1e5 : i;
  }

  // "kimden:ayse açılış" searches only what that person wrote. · "kimden:ayse açılış" yalnızca o kişinin yazdıklarında arar.
  const ayri = $derived(sorguAyir(sorgu));
  const yazi = $derived(ayri.sorgu.trim());

  const sohbetSonuc = $derived.by<OdaOzeti[]>(() => {
    if (ayri.kimden) return [];
    const s = katla(yazi);
    const l = odalar.liste
      .filter((o) => !o.davet && suzgecte(o, s))
      .map((o) => ({ o, p: puan(o.ad, s), y: yeniSira(o.id) }))
      .filter((x) => x.p >= 0);
    // "Letters in order" is a guess for typos: it only speaks when nothing really matches. · "Harfler sırayla" yazım hatası için bir tahmindir: yalnızca gerçek eşleşme yokken konuşur.
    const kesin = l.some((x) => x.p < 3);
    return l
      .filter((x) => !kesin || x.p < 3)
      .sort((a, b) => a.p - b.p || a.y - b.y || (b.o.sonZaman ?? 0) - (a.o.sonZaman ?? 0))
      .map((x) => x.o);
  });

  // Mount OdaKesfet on document.body so it outlives the search that opened it.
  // Onu açan arama kapandıktan sonra yaşamaya devam etmesi için OdaKesfet'i document.body üzerine bağla.
  function kesfetAc() {
    if (aktifKesfet) return;
    const ornek = mount(OdaKesfet, {
      target: document.body,
      props: {
        onkapat: () => {
          const eski = aktifKesfet;
          aktifKesfet = null;
          if (eski) void unmount(eski);
        },
      },
    });
    aktifKesfet = ornek;
  }

  function temaAdi(deger: Tema): string {
    return deger === "koyu" ? t("gorunum.koyu") : deger === "acik" ? t("gorunum.acik") : t("gorunum.sistem");
  }

  const tumKomutlar = $derived.by<PaletKomutu[]>(() => {
    const temalar: Tema[] = ["sistem", "koyu", "acik"];
    const sonrakiTema = temalar[(temalar.indexOf(ayarlar.tema) + 1) % temalar.length];
    const listeGizliSimdi = duzen.kompakt ? !duzen.cekmece : duzen.listeGizli;
    const ogeler: PaletKomutu[] = [
      {
        id: "yeni-sohbet",
        etiket: t("palet.komutYeniSohbet"),
        alt: t("palet.komutYeniSohbetAlt"),
        ikon: "kalem",
        anahtarlar: "yeni sohbet dm kisi baslat new chat message",
        calistir: () => {
          duzen.listeGoster();
          if (gezinme.sekme !== "sohbetler") gezinme.sekmeSec("sohbetler");
          klavye.yeniSohbetBekleyen = true;
        },
      },
      {
        id: "oda-kesfet",
        etiket: t("palet.komutKesfet"),
        alt: t("palet.komutKesfetAlt"),
        ikon: "pusula",
        anahtarlar: "oda kesfet ara katil adres explore discover join room public",
        calistir: kesfetAc,
      },
      {
        id: "ayarlar",
        etiket: t("palet.komutAyarlar"),
        alt: t("palet.komutAyarlarAlt"),
        ikon: "ayar",
        anahtarlar: "ayarlar ben profil hesap settings preferences",
        calistir: () => {
          duzen.listeGoster();
          gezinme.sekmeSec("ben");
        },
      },
      {
        id: "gorunum",
        etiket: t("palet.komutGorunum"),
        alt: t("palet.komutGorunumAlt"),
        ikon: "palet",
        anahtarlar: "gorunum yazi tipi boyut yogunluk vurgu renk appearance font density",
        calistir: () => {
          duzen.listeGoster();
          gezinme.benAltAc("gorunum");
        },
      },
      {
        id: "tema",
        etiket: t("palet.komutTema"),
        alt: t("palet.komutTemaAlt", { tema: temaAdi(ayarlar.tema) }),
        ikon: "gunes",
        anahtarlar: "tema koyu acik sistem dark light theme",
        calistir: () => {
          ayarlar.gorunumYaz("tema", sonrakiTema);
          bildirim.goster(t("palet.komutTemaBildirim", { tema: temaAdi(sonrakiTema) }), 1800);
        },
      },
      {
        id: "amoled",
        etiket: t("palet.komutAmoled"),
        alt: t(ayarlar.amoled ? "durum.acik" : "durum.kapali"),
        ikon: "palet",
        anahtarlar: "amoled siyah oled black dark",
        calistir: () => {
          ayarlar.gorunumYaz("amoled", !ayarlar.amoled);
        },
      },
      {
        id: "az-animasyon",
        etiket: t("palet.komutAzAnimasyon"),
        alt: t(ayarlar.azAnimasyon === "acik" ? "durum.acik" : "gorunum.sistem"),
        ikon: "ayar",
        anahtarlar: "animasyon hareket azalt reduced motion",
        calistir: () => {
          ayarlar.gorunumYaz("azAnimasyon", ayarlar.azAnimasyon === "acik" ? "sistem" : "acik");
        },
      },
    ];
    ogeler.push({
      id: "temalar",
      etiket: t("temalar.goz"),
      alt: t("gorunum.baslik"),
      ikon: "palet",
      anahtarlar: "tema temalar renk gorunum themes theme colours look",
      calistir: () => temaGalerisi.ac(),
    });
    if (gezinme.genis) {
      ogeler.push({
        id: "liste-gizle",
        etiket: t(listeGizliSimdi ? "palet.komutListeGoster" : "palet.komutListeGizle"),
        alt: t("palet.komutListeAlt"),
        ikon: "yanPanel",
        kisayol: kisayollar.yazi("liste", "Ctrl+B"),
        anahtarlar: "liste gizle goster yan panel sidebar toggle",
        calistir: () => duzen.degistir(),
      });
    }
    ogeler.push(
      {
        id: "istekler",
        etiket: t("palet.komutIstekler"),
        alt: istekler.bekleyen > 0 ? String(istekler.bekleyen) : undefined,
        ikon: "zil",
        anahtarlar: "davet istek katilma invites requests",
        calistir: () => istekler.ac(),
      },
      {
        id: "guvenlik",
        etiket: t("palet.komutGuvenlik"),
        alt: t("palet.komutGuvenlikAlt"),
        ikon: "kalkan",
        anahtarlar: "guvenlik anahtar sifreleme dogrulama oturum security encryption keys",
        calistir: () => {
          duzen.listeGoster();
          gezinme.benAltAc("guvenlik");
        },
      },
      {
        id: "sohbet-ayar",
        etiket: t("palet.komutSohbetAyar"),
        alt: t("ayar.sohbetAlt"),
        ikon: "sohbet",
        anahtarlar: "sohbet ayar gonder kalite enter chat settings",
        calistir: () => {
          duzen.listeGoster();
          gezinme.benAltAc("sohbet");
        },
      },
      {
        id: "bildirim-ayar",
        etiket: t("palet.komutBildirimAyar"),
        alt: t("ayar.bildirimlerAlt"),
        ikon: "zil",
        anahtarlar: "bildirim ses titresim notifications",
        calistir: () => {
          duzen.listeGoster();
          gezinme.benAltAc("bildirimler");
        },
      },
      {
        id: "arama-ayar",
        etiket: t("palet.komutAramaAyar"),
        alt: t("aramaDuzeni.acAlt"),
        ikon: "ara",
        anahtarlar: "arama ayar gelismis suzgec filtre search settings advanced filter",
        calistir: () => gezinme.benAltAc("aramaAyar"),
      },
      {
        id: "klavye-ayar",
        etiket: t("palet.komutKlavyeAyar"),
        ikon: "klavye",
        anahtarlar: "klavye kisayol vim keyboard shortcuts settings",
        calistir: () => {
          duzen.listeGoster();
          gezinme.benAltAc("klavye");
        },
      },
      {
        id: "klavye-yardim",
        etiket: t("palet.komutKlavyeYardim"),
        ikon: "bilgi",
        kisayol: "Ctrl+/",
        anahtarlar: "yardim kisayol liste help shortcuts",
        calistir: () => {
          klavye.yardim = true;
        },
      },
    );
    return ogeler;
  });

  const komutSonuc = $derived.by<PaletKomutu[]>(() => {
    const s = katla(yazi);
    const yalniz = suzgec === "komutlar";
    if (yalniz && !sorgu.trim()) return tumKomutlar;
    if ((s.length < 2 && !yalniz) || ayri.kimden || (suzgec !== "tumu" && !yalniz)) return [];
    // The name counts anywhere, the hidden keywords only from the start of a word: "ara" must not bring every command that contains it.
    // Ad her yerinden tutar, gizli anahtar sözcükler yalnızca sözcük başından: "ara" onu içeren bütün komutları getirmemeli.
    const p = (metin: string, enCok: number, ek: number) => {
      const x = puan(metin, s);
      return x >= 0 && x <= enCok ? x + ek : 9;
    };
    return tumKomutlar
      .map((k) => ({ k, p: Math.min(p(k.etiket, 2, 0), p(k.anahtarlar, 1, 3)) }))
      .filter((x) => x.p < 9)
      .sort((a, b) => a.p - b.p)
      .slice(0, yalniz ? undefined : 5)
      .map((x) => x.k);
  });

  const mesajAranir = $derived(suzgec === "mesajlar" || (suzgec === "tumu" && aramaDuzeni.gorunenBolum.includes("mesajlar")));
  const mesajGecerli = $derived(mesajAranir && [...yazi].length >= EN_AZ_KARAKTER);
  const mesajSonuc = $derived.by<MesajAramaSonucu[]>(() => {
    if (!mesajGecerli) return [];
    const k = ayri.kimden ? katla(ayri.kimden) : "";
    return k ? mesajArama.sonuclar.filter((m) => katla(`${m.gonderenAd ?? ""} ${m.gonderen}`).includes(k)) : mesajArama.sonuclar;
  });
  const yapistirilanBaglanti = $derived(matrisBaglantiCoz(sorgu.trim()));

  // Poll search index status only while messages are searched. · Dizin durumunu yalnızca mesajlarda aranırken izle.
  $effect(() => {
    if (mesajGecerli) return mesajArama.durumuIzle();
  });
  $effect(() => mesajArama.ara(mesajAranir ? ayri.sorgu : ""));

  const ogeler = $derived.by<Oge[]>(() => {
    const l: Oge[] = [];
    const ekle = (bolum: string, satirlar: Oge[]) => satirlar.forEach((x, i) => l.push(i ? x : { ...x, bolum }));
    if (yapistirilanBaglanti) l.push({ tur: "baglanti" });
    const bolumler: Record<Bolum, () => void> = {
      sohbetler: () => {
        // All of them, the list scrolls: a "2 more chats" row in the way of the keys was nonsense (user, 2026-12-30). Tab jumps to the sections below.
        // Hepsi; liste kayar: tuşların önüne çıkan "2 sohbet daha" satırı saçmaydı (kullanıcı, 2026-12-30). Alttaki bölümlere Tab atlar.
        ekle(suzgec === "tumu" ? t(yazi ? "sohbetler.bolumSohbetler" : "hizli.son") : t(SUZGEC_AD[suzgec]), sohbetSonuc.map((o): Oge => ({ tur: "sohbet", o })));
      },
      sonlar: () => {
        if (!sorgu.trim() && (suzgec === "tumu" || suzgec === "mesajlar")) ekle(t("sohbetler.sonAramalar"), sonlar.map((s): Oge => ({ tur: "son", s })));
      },
      komutlar: () => ekle(t("palet.komutlar"), komutSonuc.map((k): Oge => ({ tur: "komut", k }))),
      mesajlar: () =>
        ekle(
          ayri.kimden ? `${t("mesajAra.baslik")} · ${t("sohbetler.kimdenCip", { ad: ayri.kimden })}` : t("mesajAra.baslik"),
          mesajSonuc.map((m): Oge => ({ tur: "mesaj", m })),
        ),
    };
    // A chosen filter shows what it names even if its section is hidden under "All". · Seçilen süzgeç, bölümü "Tümü"nde gizli olsa da adını taşıdığı şeyi gösterir.
    for (const b of suzgec === "tumu" ? aramaDuzeni.gorunenBolum : aramaDuzeni.bolumler) bolumler[b]();
    return l;
  });
  const ogeAnahtar = (x: Oge): string =>
    x.tur === "sohbet" ? `o:${x.o.id}` : x.tur === "komut" ? `k:${x.k.id}` : x.tur === "mesaj" ? `m:${x.m.olayId}` : x.tur === "son" ? `s:${x.s}` : x.tur;
  const sonucSayisi = $derived(ogeler.length);
  const mesajBekliyor = $derived(mesajGecerli && (mesajArama.yukleniyor || mesajArama.sorgu !== yazi) && !mesajArama.hata);

  $effect(() => {
    void sorgu;
    void suzgec;
    sira = 0;
    if (liste) {
      kaydirmaDurdur();
      liste.scrollTop = 0;
    }
  });
  $effect(() => {
    if (sonucSayisi === 0) sira = 0;
    else if (sira >= sonucSayisi) sira = sonucSayisi - 1;
  });

  const odaBul = (id: string) => odalar.liste.find((o) => o.id === id) ?? null;
  const gonderenKisa = (m: MesajAramaSonucu) => m.gonderenAd ?? m.gonderen.replace(/^@/, "").split(":")[0];

  async function git(id: string) {
    onkapat();
    gezinme.odaAc(id);
    // Focus the composer right away so typing (and modeless Ctrl shortcuts) work at once. · Yazma alanını hemen odakla; yazma (ve kipsiz Ctrl kısayolları) anında çalışsın.
    await tick();
    setTimeout(() => document.querySelector<HTMLElement>(".yazma textarea")?.focus(), 50);
  }

  function alanAc(o: OdaOzeti) {
    onkapat();
    duzen.listeGoster();
    gezinme.sekmeSec("alanlar");
    if (alanlar.gecerli?.id !== o.id) alanlar.ac(o.id, o.ad);
  }

  function mesajaGit(m: MesajAramaSonucu) {
    // Only a search that led to a message is worth keeping; jumping to a chat by name is not. · Saklanmaya değer olan mesaja götüren aramadır; adıyla sohbete atlamak değil.
    sonAramaEkle(sorgu);
    onkapat();
    atlama.git(m.odaId, m.olayId);
  }

  function komutCalistir(k: PaletKomutu) {
    onkapat();
    k.calistir();
  }

  function baglantiyiAc() {
    const url = sorgu.trim();
    onkapat();
    void matrisBaglantiAc(url);
  }

  function ac(x: Oge | undefined) {
    if (!x) return;
    if (x.tur === "baglanti") baglantiyiAc();
    else if (x.tur === "sohbet") {
      if (x.o.alan) alanAc(x.o);
      else void git(x.o.id);
    } else if (x.tur === "son") {
      sorgu = x.s;
      alan?.focus();
    } else if (x.tur === "komut") komutCalistir(x.k);
    // Rows still on screen from the previous word must not open the wrong message. · Önceki sözcükten ekranda kalan satırlar yanlış mesajı açmamalı.
    else if (!mesajBekliyor) mesajaGit(x.m);
  }

  // One box for the selection, not a colour in every row: with a held key the rows left behind were still fading while the third was already chosen (user, 2026-12-30).
  // Seçim için tek kutu, her satırda ayrı renk değil: tuş basılıyken üçüncü satır seçiliyken arkada kalanlar hâlâ soluyordu (kullanıcı, 2026-12-30).
  $effect(() => {
    void sira;
    void ogeler;
    if (!liste || !secimEl) return;
    const satir = liste.querySelector<HTMLElement>(".satir.secili");
    const yerles = secimKutusu(secimEl, liste, satir, !tusla);
    if (tusla && satir) kaydirarakGoster(liste, satir);
    tusla = false;
    yerles();
  });
  /** To the first row of the next / previous section · Sonraki / önceki bölümün ilk satırına */
  function bolumeAtla(yon: 1 | -1) {
    const baslar = ogeler.flatMap((x, i) => (i === 0 || x.bolum ? [i] : []));
    if (!baslar.length) return;
    const simdi = baslar.filter((i) => i <= sira).length - 1;
    tusla = true;
    sira = baslar[(simdi + yon + baslar.length) % baslar.length];
  }

  function suzgeceAtla(yon: 1 | -1) {
    const i = suzgecler.findIndex((x) => x.id === suzgec);
    secilenSuzgec = suzgecler[(i + yon + suzgecler.length) % suzgecler.length].id;
  }
  /** The strip's pencil: the card closes first, two windows never stack · Şeridin kalemi: önce kart kapanır, iki pencere üst üste binmez */
  function duzenle() {
    onkapat();
    gezinme.benAltAc("aramaAyar");
  }

  $effect(() => {
    secili = ogeler[sira];
  });
  onDestroy(() => mesajArama.temizle());

  export const etkin = () => (sonucSayisi > 0 ? `palet-${sira}` : undefined);

  export function tus(e: KeyboardEvent) {
    const k = e.key.toLowerCase();
    const yon = k === "arrowdown" || (e.ctrlKey && (k === "j" || k === "n")) ? 1 : k === "arrowup" || (e.ctrlKey && (k === "k" || k === "p")) ? -1 : 0;
    // Ctrl+H / Ctrl+L go left and right like Tab, beside Ctrl+J / Ctrl+K; the plain letters are being typed.
    // Ctrl+H / Ctrl+L, Ctrl+J / Ctrl+K'nin yanında Tab gibi sola ve sağa gider; düz harfler alana yazılır.
    const yana = e.key === "Tab" ? (e.shiftKey ? -1 : 1) : e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey ? (k === "l" ? 1 : k === "h" ? -1 : 0) : 0;
    if (e.key === "Escape") onkapat();
    else if (yana) (seritVar ? suzgeceAtla : bolumeAtla)(yana);
    else if (yon) {
      if (sonucSayisi > 1) {
        tusla = true;
        sira = (sira + yon + sonucSayisi) % sonucSayisi;
      }
    } else if (e.key === "Enter" && !e.isComposing) ac(ogeler[sira]);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }
</script>

<div class="sonuclar">
{#if seritVar}
  <div class="tepsi">
    <KlasorSekmeleri sekmeler={suzgecler} secili={suzgec} ilerleme={hap.current} sec={suzgecSec} {duzenle} />
    <button type="button" class="duzenle" aria-label={t("palet.komutAramaAyar")} title={t("palet.komutAramaAyar")} onclick={duzenle}><Ikon ad="kalem" boyut={18} /></button>
  </div>
{/if}
<div class="liste" id="palet-liste" role="listbox" bind:this={liste} onwheel={kaydirmaDurdur}>
      <span class="secim" bind:this={secimEl} role="presentation"></span>
      {#if mesajArama.dizin?.dolduruluyor && mesajGecerli}
        <p class="durum" role="status">{t("mesajAra.dizin", { n: mesajArama.dizin.belgeSayisi })}</p>
      {/if}
      {#each ogeler as x, i (ogeAnahtar(x))}
        {#if x.bolum}
          <div class="bolum" role="presentation">
            <span>{x.bolum}</span>
            {#if x.tur === "son"}<button type="button" tabindex="-1" onmousedown={(e) => e.preventDefault()} onclick={() => (sonlar = sonAramalariTemizle())}>{t("sohbetler.sonAramaTemizle")}</button>{/if}
          </div>
        {/if}
        <div class="sira" role="presentation">
          <button
            type="button"
            class="satir"
            class:mesaj-satir={x.tur === "mesaj"}
            class:ince={x.tur === "son"}
            class:secili={i === sira}
            id="palet-{i}"
            role="option"
            aria-selected={i === sira}
            tabindex="-1"
            onpointermove={(e) => { if (fareOynadi(e)) sira = i; }}
            onmousedown={(e) => e.preventDefault()}
            onclick={() => ac(x)}
          >
            {#if x.tur === "baglanti"}
              <span class="komut-ikon"><Ikon ad="baglanti" boyut={18} /></span>
              <span class="iki-satir">
                <span class="ad">{t("matrisBaglanti.paletAc")}</span>
                <span class="alt">{yapistirilanBaglanti?.kimlik}</span>
              </span>
            {:else if x.tur === "sohbet"}
              <Avatar harf={x.o.avatarHarf} mxc={x.o.avatarMxc} boyut={32} anahtar={x.o.alan ? x.o.id : sohbetRenk(x.o)} />
              <span class="ad">{x.o.ad}</span>
              {#if x.o.alan}
                <span class="etiket" title={t("alanlar.baslik")}><Ikon ad="izgara" boyut={14} /></span>
              {:else}
                <OkunmamisRozeti oda={x.o} />
                <span class="zaman">{goreliZaman(x.o.sonZaman)}</span>
              {/if}
            {:else if x.tur === "son"}
              <span class="ince-ikon"><Ikon ad="saat" boyut={18} /></span>
              <span class="ad">{x.s}</span>
            {:else if x.tur === "komut"}
              <span class="komut-ikon"><Ikon ad={x.k.ikon} boyut={18} /></span>
              <span class="iki-satir">
                <span class="ad">{x.k.etiket}</span>
                {#if x.k.alt}<span class="alt">{x.k.alt}</span>{/if}
              </span>
              {#if x.k.kisayol}<kbd>{x.k.kisayol}</kbd>{/if}
            {:else}
              {@const o = odaBul(x.m.odaId)}
              <Avatar harf={o?.avatarHarf ?? "#"} mxc={o?.avatarMxc ?? null} boyut={34} anahtar={o ? sohbetRenk(o) : x.m.odaId} />
              <span class="iki-satir">
                <span class="ust-satir">
                  <span class="ad">{#if !(o?.dm && o.ad === gonderenKisa(x.m))}{o?.ad ?? x.m.odaId}{" · "}{/if}{gonderenKisa(x.m)}</span>
                  <span class="zaman">{goreliZaman(x.m.zaman)}</span>
                </span>
                <span class="ozet">
                  {#each x.m.parcalar as p, j (j)}{#if p.vurgu}<mark>{p.metin}</mark>{:else}{p.metin}{/if}{/each}
                </span>
              </span>
            {/if}
          </button>
          {#if x.tur === "son"}
            <button type="button" class="sil" tabindex="-1" aria-label={t("sohbetler.sonAramaSil", { s: x.s })} onmousedown={(e) => e.preventDefault()} onclick={() => (sonlar = sonAramaSil(x.s))}><Ikon ad="kapat" boyut={16} /></button>
          {/if}
        </div>
      {/each}
      {#if mesajArama.hata && mesajGecerli}
        <p class="bos hata">{t("mesajAra.hata")}</p>
      {:else if ogeler.length === 0}
        <p class="bos">
          {#if mesajBekliyor}{t("palet.mesajYukleniyor")}
          {:else if (ayri.kimden || suzgec === "mesajlar") && !mesajGecerli}{t("palet.mesajIpucu")}
          {:else if sorgu.trim()}{t("palet.bos", { ara: sorgu.trim() })}
          {:else}{t(suzgec === "tumu" ? "sohbetler.aramaBosAlt" : "sohbetler.sonucYok")}{/if}
        </p>
      {/if}
    </div>
</div>

<style>
  .sonuclar { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
  .tepsi { flex: none; display: flex; align-items: center; border-bottom: 1px solid var(--kenar-ince); }
  .tepsi > :global(.sekme-kap) { flex: 1; min-width: 0; }
  .duzenle { position: relative; flex: none; width: 44px; height: 44px; margin: 4px 4px 4px 0; border-radius: var(--kose-2); display: inline-flex; align-items: center; justify-content: center; color: var(--yazi-2); }
  .duzenle::before { content: ""; position: absolute; left: -2px; top: 12px; bottom: 12px; width: 1px; background: var(--kenar-ince); }
  .duzenle:active { background: var(--basili); }
  @media (hover: hover) { .duzenle:hover { color: var(--yazi); background: var(--uzerine); } }
  .liste {
    position: relative; flex: 1; min-width: 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
    padding: 8px; display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 2px;
  }
  .bolum {
    display: flex; align-items: center; justify-content: space-between; padding: .625rem .75rem .25rem;
    font-size: .8125rem; font-weight: 600; color: var(--vurgu);
  }
  .bolum:first-child { padding-top: .25rem; }
  .bolum button { min-height: 1.75rem; margin: -.25rem -.5rem; padding: 0 .5rem; border-radius: var(--kose-1); font-size: .8125rem; font-weight: 500; color: var(--yazi-2); }
  /* Every chat is in the list; the ones out of sight are not drawn · Bütün sohbetler listede; gözden uzaktakiler çizilmez */
  .sira { display: flex; align-items: center; min-width: 0; content-visibility: auto; contain-intrinsic-height: auto 2.75rem; }
  .secim { position: absolute; top: 0; left: 8px; right: 8px; border-radius: var(--kose-2); background: var(--ton); opacity: 0; pointer-events: none; }
  .sira { position: relative; }
  .sira > .satir { flex: 1; min-width: 0; }
  .sil { flex: none; width: 2.5rem; height: 2.5rem; border-radius: var(--kose-2); display: grid; place-items: center; color: var(--yazi-2); }
  @media (hover: hover) { :is(.sil, .bolum button):hover { color: var(--yazi); background: var(--uzerine); } }
  .satir.ince { min-height: 2.5rem; }
  .satir.ince .ad { font-weight: 400; }
  .ince-ikon { flex: none; width: 2rem; display: grid; place-items: center; color: var(--yazi-2); }
  .secili .ince-ikon { color: inherit; }

  .satir {
    min-height: 2.75rem; padding: .25rem .75rem; border-radius: var(--kose-2);
    display: flex; align-items: center; gap: .75rem; text-align: left; color: var(--yazi);
  }
  .satir.mesaj-satir { align-items: flex-start; padding-top: .5rem; padding-bottom: .5rem; }
  .satir.secili { color: var(--ton-ustu); }
  .ad { flex: 1; min-width: 0; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .zaman { flex: none; font-size: .75rem; color: var(--yazi-2); font-variant-numeric: tabular-nums; }
  .secili .zaman, .secili .alt, .secili .ozet, .secili .etiket { color: inherit; opacity: .88; }
  .etiket { flex: none; display: inline-flex; color: var(--yazi-2); }

  .iki-satir { flex: 1; min-width: 0; display: grid; gap: 2px; }
  .ust-satir { display: flex; align-items: baseline; gap: .5rem; min-width: 0; }
  .alt { font-size: .75rem; color: var(--yazi-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ozet {
    font-size: .8125rem; line-height: 1.35; color: var(--yazi-2); overflow: hidden; overflow-wrap: anywhere;
    display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical;
  }
  .ozet mark { background: var(--ton); color: var(--ton-ustu); border-radius: 4px; padding: 0 2px; font-weight: 600; }
  .secili .ozet mark { background: var(--vurgu); color: var(--vurgu-ustu); }

  .komut-ikon {
    flex: none; width: 2rem; height: 2rem; border-radius: var(--kose-1);
    display: grid; place-items: center; background: var(--yuzey-3); color: var(--yazi-2);
  }
  .secili .komut-ikon { background: color-mix(in srgb, var(--ton-ustu) 14%, transparent); color: inherit; }

  .durum { margin: 0; padding: .375rem .75rem; font-size: .75rem; color: var(--yazi-2); }
  .bos { margin: 0; padding: 1.5rem 1rem; text-align: center; font-size: .875rem; color: var(--yazi-2); }
  .bos.hata { color: var(--hata); }

</style>
