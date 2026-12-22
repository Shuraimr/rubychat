// The messages of the open room. Three sources become one list here:
//   · the backend's timeline (`zaman-guncellendi` whole, `zaman-fark` as deltas),
//   · what we remember: the room as it was left (drawn in the first frame), or the older part the backend dropped after a gap in the sync,
//   · an old place opened by a jump (`odak`): the backend then sends that place instead, and the live list is kept for the way back.
// The rules for joining them are in `zamanListe.ts`; which rows are drawn and when more is asked for is `cizelge.svelte.ts`.
// Açık odanın mesajları. Üç kaynak burada tek liste olur:
//   · arka ucun çizelgesi (`zaman-guncellendi` bütün, `zaman-fark` fark olarak),
//   · hatırladıklarımız: odanın bırakıldığı hâli (ilk karede çizilir) ya da eşitlemede boşluk olunca arka ucun bıraktığı eski kısım,
//   · atlamayla açılan eski bir yer (`odak`): arka uç o an o yeri yollar, canlı liste dönüş için saklanır.
// Birleştirme kuralları `zamanListe.ts`te; hangi satırların çizildiği ve ne zaman daha fazlasının istendiği `cizelge.svelte.ts`te.
import {
  canliyaDon, geriSayfala, ileriSayfala, medyaGonderimiIptal, mesajGonder, mesajYenidenDene, odayiAc, odayiKapat, okunduIsaretle, olayaGit,
} from "../api/komutlar";
import { acilisOlc, onYukle } from "./onYukle.svelte";
import { odalar } from "./odalar.svelte";
import { yazanlar as yazanlarDurum } from "./yazanlar.svelte";
import { zamanFark, zamanGuncellendi } from "../api/olaylar";
import type { Hata, KisiBilgisi, OdaBilgisi, ZamanFark, ZamanGuncelleme, ZamanHazir, ZamanOgesi, ZamanOrtak } from "../api/tipler";
import { topla } from "../odaOlaylari";
import { paylas } from "../paylas";
import { tercihler } from "./tercihler.svelte";
import { adlandir, ayniMi, basiGitti, birlestir, dondur, sonu, type Yankilar } from "./zamanListe";

/** The last state of the rooms opened recently: going back to one draws it in the first frame · Son açılan odaların son hâli; birine dönünce ilk karede çizilir */
interface Kayit { bilgi: OdaBilgisi | null; ogeler: ZamanOgesi[]; basa: boolean; sabitler: string[]; sabitleyebilir: boolean; yazabilir: boolean; davetEdebilir: boolean; yeniOda: string | null }
const bellek = new Map<string, Kayit>();
const EN_COK_ODA = 24;
const EN_COK_OGE = 80;

/** Newest last; the oldest falls out · En yeni sonda; en eski düşer */
function bellekYaz(id: string, k: Kayit) {
  bellek.delete(id);
  bellek.set(id, { ...k, ogeler: sonu(k.ogeler, EN_COK_OGE), basa: k.basa && k.ogeler.length <= EN_COK_OGE });
  if (bellek.size > EN_COK_ODA) bellek.delete(bellek.keys().next().value!);
}

/** One place in the room: the newest messages, or an old place · Odada bir yer: en yeni mesajlar ya da eski bir yer */
interface Yer {
  /** The backend's list by its own row ids, in order: what a delta builds on · Arka ucun listesi, kendi satır kimlikleriyle ve sırayla: farkın üstüne kurulduğu */
  canli: Map<string, ZamanOgesi>;
  /** Older messages the backend does not have (yet) · Arka uçta (henüz) olmayan eski mesajlar */
  eskiler: ZamanOgesi[];
  /** `eskiler` begins at the very first message · `eskiler` ilk mesajdan başlıyor */
  eskilerBasa: boolean;
  /** The backend reached the start itself · Arka uç başa kendisi ulaştı */
  basa: boolean;
}
const bosYer = (): Yer => ({ canli: new Map(), eskiler: [], eskilerBasa: false, basa: false });

class Zaman {
  /** What is shown came from memory; the backend's list is on its way · Gösterilen bellekten; arka ucun listesi yolda */
  onbellekten = $state(false);
  bilgi = $state<OdaBilgisi | null>(null);
  // Raw on purpose: the list is replaced as a whole, deep proxies over hundreds of messages only cost time.
  // Bilerek ham: liste bütün olarak değişir; yüzlerce mesaj üstünde derin vekiller yalnızca zaman harcar.
  ogeler = $state.raw<ZamanOgesi[]>([]);
  basaUlasildi = $state(false);
  yukleniyor = $state(false);
  eskiYukleniyor = $state(false);
  /** The last page of older messages did not come · Eski mesajların son sayfası gelmedi */
  eskiHata = $state(false);
  ileriYukleniyor = $state(false);
  hata = $state<Hata | null>(null);
  /** The message an old place was opened at; null = the newest messages are shown · Eski yerin açıldığı mesaj; null = en yeni mesajlar gösteriliyor */
  odak = $state<string | null>(null);
  /** A message to bring into view as soon as it is in the list · Listeye girer girmez görünüme getirilecek mesaj */
  hedef = $state.raw<{ olayId: string } | null>(null);
  /** Event ids pinned in this room, and whether I may change them · Bu odada sabitli olay kimlikleri ve değiştirmeye yetkim olup olmadığı */
  sabitler = $state.raw<string[]>([]);
  sabitleyebilir = $state(false);
  /** Assumed until the backend says otherwise, so the composer does not blink in · Arka uç aksini söyleyene dek var sayılır; yazma alanı sonradan belirmez */
  yazabilir = $state(true);
  davetEdebilir = $state(false);
  yeniOda = $state<string | null>(null);
  /** The OTHER people typing right now, read from the shared client-wide typing store · Şu an yazan DİĞER kişiler; ortak istemci geneli yazanlar deposundan okunur */
  #yazilanOda = $state<string | null>(null);
  yazanlar = $derived<KisiBilgisi[]>(this.#yazilanOda ? yazanlarDurum.al(this.#yazilanOda) : []);
  /** Index of the first row the backend itself has · Arka ucun kendisinde olan ilk satırın sırası */
  canliBas = 0;

  /** The rows one by one, as they came. `ogeler` shows them with room events put together (odaOlaylari.ts); everything that compares, joins or
   *  remembers messages works with these.
   *  Geldikleri gibi, tek tek satırlar. `ogeler` bunları oda olayları toplanmış olarak gösterir (odaOlaylari.ts); mesajları karşılaştıran,
   *  birleştiren ve hatırlayan her şey bunlarla çalışır. */
  #ham: ZamanOgesi[] = [];
  /** The open room. Plain on purpose, like the two numbers below: while Svelte takes a component down it hands out the OLD value of any state
   *  that changed in the same update. The room screen being left asked "am I still the open one?", heard yes, and closed the room just opened.
   *  Açık oda. Aşağıdaki iki sayı gibi bilerek düz: Svelte bir bileşeni kaldırırken, aynı güncellemede değişen durumun ESKİ değerini verir.
   *  Bırakılan oda ekranı "açık olan hâlâ ben miyim?" diye soruyor, evet yanıtını alıyor ve az önce açılan odayı kapatıyordu. */
  #oda: string | null = null;
  /** The ticket of the room screen the open room belongs to · Açık odanın ait olduğu oda ekranının bileti */
  #sahip = 0;
  /** Which opening this is, told to the backend: commands may overtake each other on the way there, a late "close" must not hit a newer opening.
   *  Bunun kaçıncı açılış olduğu; arka uca da söylenir: komutlar yolda birbirini geçebilir, geç kalan bir "kapat" daha yeni bir açılışa değmemeli. */
  #acilis = 0;
  /** Starts at the clock: after a reload the numbers go on from above the ones the backend knows · Saatten başlar: sayfa yenilenince sayılar arka ucun bildiklerinin üstünden sürer */
  #sayac = Date.now();
  /** The backend has sent a list since the room was opened · Oda açılalı beri arka uç bir liste yolladı */
  #listeGeldi = false;
  #hamCanliBas = 0;
  #yer = bosYer();
  /** The live place, kept while an old one is shown · Eski bir yer gösterilirken saklanan canlı yer */
  #canliYer: Yer | null = null;
  /** Went back to the newest messages: late news of the old place is ignored until the live list arrives · En yenilere dönüldü: canlı liste gelene dek eski yerin geç kalan haberi yok sayılır */
  #donuluyor = false;
  #yankilar: Yankilar = new Map();
  #sayfaSira = 0;
  #gidisSira = 0;
  #olc: (() => void) | null = null;
  #dinleyiciler: Promise<void> | null = null;

  /** Registers Tauri listeners once and keeps them alive, avoiding 2 sequential IPC round-trips on every room switch. · Tauri dinleyicilerini bir kez kurar ve canlı tutar; her oda değişiminde 2 sıralı IPC gidiş-dönüşünü kaldırır. */
  #dinleyicileriKur(): Promise<void> {
    if (!this.#dinleyiciler) {
      this.#dinleyiciler = Promise.all([
        zamanGuncellendi((g) => this.#tamGuncelleme(g)),
        zamanFark((f) => this.#farkGuncelleme(f)),
        yazanlarDurum.baslat(),
      ])
        .then(() => {})
        .catch((e) => {
          this.#dinleyiciler = null;
          throw e;
        });
    }
    return this.#dinleyiciler;
  }

  #tamGuncelleme(g: ZamanGuncelleme) {
    if (g.odaId !== this.#oda) return;
    // Fresh objects from the IPC: messages that did not change get their old object back, so their bubbles do no work.
    // IPC'den taze nesneler gelir: değişmeyen mesajlara eski nesneleri geri verilir, balonları iş yapmaz.
    const adli = paylas(this.#ham, g.ogeler.map((o) => adlandir(o, this.#yankilar)), (o) => o.id);
    this.#uygula(g, g.ogeler.map((o) => o.id), new Map(g.ogeler.map((o, i) => [o.id, adli[i]])));
  }

  #farkGuncelleme(f: ZamanFark) {
    // A delta only fits the list it was made for; a change of place always starts with a whole list. · Fark yalnızca yapıldığı listeye uyar; yer değişimi hep bütün listeyle başlar.
    if (f.odaId !== this.#oda || f.odak !== this.odak) return;
    this.#uygula(f, f.sira, new Map(f.degisen.map((o) => [o.id, adlandir(o, this.#yankilar)])));
  }

  /** The backend's list is now `sira`; `gelen` holds the rows that are new to us · Arka ucun listesi artık `sira`; `gelen` bizde olmayan satırları taşır */
  #uygula(g: ZamanOrtak, sira: string[], gelen: Map<string, ZamanOgesi>) {
    if (g.odak === null) this.#donuluyor = false;
    else if (this.#donuluyor) return;

    let yer = this.#yer;
    if (g.odak !== this.odak) {
      if (g.odak !== null) {
        if (this.odak === null) this.#canliYer = yer;
        yer = bosYer();
        this.hedef = { olayId: g.odak };
      } else {
        // Reading on from the old place led to the newest messages: what is on screen stays, the live list goes on from it. Otherwise (I sent
        // something from there) the room goes back to how it was before the jump.
        // Eski yerden okumaya devam etmek en yeni mesajlara vardı: ekrandakiler kalır, canlı liste onlardan devam eder. Değilse (oradayken bir şey
        // yolladım) oda, atlamadan önceki hâline döner.
        const buradakiler = new Set(this.#ham.map((o) => o.olayId));
        const degiyor = [...gelen.values()].some((o) => o.olayId && buradakiler.has(o.olayId));
        yer = degiyor ? { ...bosYer(), eskiler: dondur(this.#ham), eskilerBasa: this.basaUlasildi } : (this.#canliYer ?? bosYer());
        this.#canliYer = null;
      }
      this.#sayfalariUnut();
    }

    const canli = new Map<string, ZamanOgesi>();
    for (const id of sira) {
      const o = gelen.get(id) ?? yer.canli.get(id);
      if (!o) {
        // Its base never arrived (rare race): the next whole list puts it right. · Tabanı hiç gelmedi (nadir yarış): sonraki bütün liste düzeltir.
        console.warn("zaman-fark eksik öğe:", id);
        return;
      }
      canli.set(id, o);
    }
    const liste = [...canli.values()];
    if (g.odak === null && basiGitti([...yer.canli.values()], liste)) {
      yer = { ...yer, eskiler: dondur(this.#ham), eskilerBasa: this.basaUlasildi };
    }
    this.#goster({ ...yer, canli, basa: g.basaUlasildi }, liste);

    this.#listeGeldi = true;
    this.odak = g.odak;
    if (!ayniMi(this.sabitler, g.sabitler)) this.sabitler = g.sabitler;
    this.sabitleyebilir = g.sabitleyebilir;
    this.yazabilir = g.yazabilir;
    this.davetEdebilir = g.davetEdebilir;
    this.yeniOda = g.yeniOda;
    this.onbellekten = false;
    this.yukleniyor = false;
    this.#olc?.();
  }

  #goster(yer: Yer, liste: ZamanOgesi[]) {
    const { ogeler, canliBas } = birlestir(yer.eskiler, liste, yer.basa);
    // The backend has caught up with everything we remembered · Arka uç hatırladığımız her şeye yetişti
    this.#yer = canliBas === 0 ? { ...yer, eskiler: [], eskilerBasa: false } : yer;
    this.basaUlasildi = yer.basa || (canliBas > 0 && yer.eskilerBasa);
    this.#diz(ogeler, canliBas);
  }

  #diz(ham: ZamanOgesi[], canliBas: number) {
    this.#ham = ham;
    this.#hamCanliBas = canliBas;
    const { ogeler, canliBas: bas } = topla(ham, canliBas, tercihler.d.gelenGiden);
    this.canliBas = bas;
    if (!ayniMi(this.ogeler, ogeler)) this.ogeler = ogeler;
    // The jump goes to an event that shares its row with others · Atlama, satırını başkalarıyla paylaşan bir olaya gidiyor
    if (this.hedef) this.hedef = this.#satiri(this.hedef);
  }

  /** The setting for these rows changed · Bu satırların ayarı değişti */
  yenidenDiz() {
    this.#diz(this.#ham, this.#hamCanliBas);
  }

  /** The row an event is on · Bir olayın bulunduğu satır */
  #satiri(hedef: { olayId: string }): { olayId: string } {
    const { olayId } = hedef;
    const satir = this.ogeler.find((o) => o.olayId === olayId || o.odaOlaylari?.some((x) => x.olayId === olayId))?.olayId;
    return satir && satir !== olayId ? { olayId: satir } : hedef;
  }

  /** The oldest event the backend itself has: tells whether a page brought anything · Arka ucun kendisinde olan en eski olay: bir sayfanın bir şey getirip getirmediğini anlatır */
  get arkaIlk(): string | null {
    for (const o of this.#yer.canli.values()) if (o.olayId) return o.olayId;
    return null;
  }

  /** Is there nothing older left to ask the backend for? · Arka uçtan istenecek daha eski bir şey kalmadı mı? */
  get arkaBasa() {
    return this.#yer.basa;
  }

  /** A page still under way belongs to the place that was left · Yoldaki sayfa, bırakılan yere aittir */
  #sayfalariUnut() {
    this.#sayfaSira++;
    this.eskiYukleniyor = false;
    this.ileriYukleniyor = false;
    this.eskiHata = false;
  }

  /** Did the backend answer this opening at all? · Arka uç bu açılışa hiç yanıt verdi mi? */
  get yanitVerdi() {
    return this.#listeGeldi;
  }

  /** Saves the outgoing room's snapshot, clears live fields synchronously and closes it in Rust. · Çıkılan odanın görüntüsünü saklar, canlı alanları eşzamanlı temizler ve odayı Rust'ta kapatır. */
  #temizle(): Promise<void> {
    const eski = this.#oda;
    const acilis = this.#acilis;
    if (eski) {
      onYukle.odaKapandi(eski);
      // An old place is not what the room looks like next time · Eski bir yer, odanın bir dahaki sefere görüneceği hâl değildir
      if (this.odak !== null && this.#canliYer) this.#goster(this.#canliYer, [...this.#canliYer.canli.values()]);
      // Upload progress and unsent echoes belong to the live list. · Yükleme ilerlemesi ve gitmemiş yankılar canlı listenindir.
      const ogeler = dondur(this.#ham, true);
      if (ogeler.length > 0) {
        bellekYaz(eski, { bilgi: this.bilgi, ogeler, basa: this.basaUlasildi, sabitler: this.sabitler, sabitleyebilir: this.sabitleyebilir, yazabilir: this.yazabilir, davetEdebilir: this.davetEdebilir, yeniOda: this.yeniOda });
      }
    }
    this.#sayfalariUnut();
    this.#gidisSira++;
    this.#yer = bosYer();
    this.#canliYer = null;
    this.#donuluyor = false;
    this.#yankilar = new Map();
    this.canliBas = 0;
    this.#ham = [];
    this.#hamCanliBas = 0;
    this.onbellekten = false;
    this.#oda = null;
    this.#yazilanOda = null;
    this.#listeGeldi = false;
    this.#olc = null;
    this.bilgi = null;
    this.ogeler = [];
    this.odak = null;
    this.hedef = null;
    this.sabitler = [];
    this.sabitleyebilir = false;
    this.yazabilir = true;
    this.davetEdebilir = false;
    this.yeniOda = null;
    this.basaUlasildi = false;
    this.yukleniyor = false;
    this.hata = null;
    return eski ? odayiKapat(eski, acilis).catch((e) => console.error(e)) : Promise.resolve();
  }

  /** A room screen takes one when it appears and closes the room with it when it goes. · Oda ekranı belirirken bir bilet alır, giderken odayı onunla kapatır. */
  biletAl(): number {
    return ++this.#sayac;
  }

  /** The room now belongs to the screen with this ticket. When the window changes shape a new screen takes over a room that is already open.
   *  Oda artık bu biletli ekranındır. Pencerenin şekli değişince yeni ekran, zaten açık olan odayı devralır. */
  async ac(odaId: string, bilet = this.biletAl()) {
    this.#sahip = bilet;
    if (this.#oda === odaId) return;
    // Close the previous room in the background so switching chats shows cached messages on frame 0 without awaiting an IPC close first.
    // Önceki odayı arka planda kapat; sohbet değiştirirken IPC kapanışını beklemeden önbellekteki mesajlar 0. karede çizilsin.
    void this.#temizle();

    // Set the id and hydrate from cache BEFORE any await so the UI paints cached messages immediately and never drops early events.
    // Herhangi bir await'ten ÖNCE kimliği yaz ve önbellekten doldur ki arayüz önbellekteki mesajları hemen çizsin ve erken olayları kaçırmasın.
    this.#oda = odaId;
    this.#yazilanOda = odaId;
    const acilis = (this.#acilis = this.biletAl());
    const eski = bellek.get(odaId);
    const ozet = odalar.liste.find((o) => o.id === odaId);
    if (eski) {
      const eskiler = dondur(eski.ogeler);
      this.#yer = { ...bosYer(), eskiler, eskilerBasa: eski.basa };
      this.bilgi = eski.bilgi;
      // The unread line of the last visit is only true while something is unread · Son ziyaretin okunmamış çizgisi yalnızca okunmamış bir şey varken doğrudur
      const ilk = ozet && ozet.okunmamis > 0 ? eski.ogeler : eskiler;
      this.#diz(ilk, ilk.length);
      this.basaUlasildi = eski.basa;
      this.sabitler = eski.sabitler;
      this.sabitleyebilir = eski.sabitleyebilir;
      this.yazabilir = eski.yazabilir;
      this.davetEdebilir = eski.davetEdebilir;
      this.yeniOda = eski.yeniOda;
      this.onbellekten = eskiler.length > 0;
    } else if (ozet && ozet.dm) {
      // For DMs we already know the exact header (including 2-member count) from the room list; show it on frame 0 without a skeleton flash.
      // DM'lerde tam başlığı (2 üye dahil) oda listesinden zaten biliyoruz; iskelet yanıp sönmeden 0. karede göster.
      this.bilgi = {
        id: ozet.id,
        ad: ozet.ad,
        avatarHarf: ozet.avatarHarf,
        sifreli: ozet.sifreli,
        uyeSayisi: 2,
        avatarMxc: ozet.avatarMxc,
        dm: true,
        karsiKullanici: ozet.dmKisi,
      };
    }
    this.yukleniyor = !this.onbellekten;
    this.hata = null;
    this.#olc = acilisOlc(this.onbellekten);
    onYukle.odaAcildi(odaId);

    try {
      await this.#dinleyicileriKur();
      if (this.#acilis !== acilis) return;
      const bilgi = await odayiAc(odaId, acilis);
      if (this.#acilis === acilis && this.#oda === odaId) this.bilgi = bilgi;
      // Left before it finished opening: the late timeline must not stay open. · Açılmadan çıkıldı: geç gelen çizelge açık kalmasın.
      else void odayiKapat(odaId, acilis).catch(() => {});
    } catch (e) {
      if (this.#acilis === acilis && this.#oda === odaId) {
        this.hata = e as Hata;
        this.yukleniyor = false;
      }
    }
  }

  /** With a ticket: closes only what belongs to that screen. A screen that leaves late (after its exit animation, or because the window changed
   *  shape) must not close the room another one has opened or taken over meanwhile.
   *  Biletle: yalnızca o ekrana ait olanı kapatır. Geç ayrılan (çıkış animasyonundan sonra ya da pencerenin şekli değiştiği için) bir ekran, bu
   *  arada başkasının açtığı ya da devraldığı odayı kapatmamalı. */
  async kapat(bilet?: number) {
    if (bilet !== undefined && bilet !== this.#sahip) return;
    await this.#temizle();
  }

  /** From scratch, for the screen that holds the ticket · Bileti elinde tutan ekran için baştan */
  async yeniden(odaId: string, bilet: number) {
    if (bilet !== this.#sahip) return;
    await this.kapat(bilet);
    if (bilet === this.#sahip) await this.ac(odaId, bilet);
  }

  /** Asks for `adet` older messages; answers through the list. One page at a time. · `adet` eski mesaj ister; yanıt listeyle gelir. Her seferinde tek sayfa. */
  async eskileriYukle(adet = 100) {
    const id = this.#oda;
    if (!id || this.eskiYukleniyor || this.arkaBasa) return;
    const sira = ++this.#sayfaSira;
    this.eskiYukleniyor = true;
    this.eskiHata = false;
    try {
      await geriSayfala(id, adet);
    } catch (e) {
      console.error(e);
      if (sira === this.#sayfaSira) this.eskiHata = true;
    }
    // Only the newest page speaks for this room and place · Bu oda ve yer adına yalnızca en yeni sayfa konuşur
    if (sira === this.#sayfaSira) this.eskiYukleniyor = false;
  }

  /** In an old place: the messages after it · Eski bir yerdeyken: ondan sonraki mesajlar */
  async yenileriYukle() {
    const id = this.#oda;
    const odak = this.odak;
    if (!id || odak === null || this.ileriYukleniyor) return;
    this.ileriYukleniyor = true;
    try {
      await ileriSayfala(id);
    } catch (e) {
      console.error(e);
    }
    if (this.#oda === id && this.odak === odak) this.ileriYukleniyor = false;
  }

  /** Brings a message of this room into view, however old. False = it cannot be found. · Bu odanın bir mesajını, ne kadar eski olursa olsun görünüme getirir. False = bulunamadı. */
  async yereGit(olayId: string): Promise<boolean> {
    const id = this.#oda;
    if (!id) return false;
    const sira = ++this.#gidisSira;
    const burada = (l: Iterable<ZamanOgesi>) => {
      for (const o of l) if (o.olayId === olayId) return true;
      return false;
    };
    if (!burada(this.#ham)) {
      if (this.#canliYer && burada(this.#canliYer.canli.values())) void this.canliyaDon();
      else {
        this.#donuluyor = false;
        const bulundu = await olayaGit(id, olayId);
        // Another room, or another jump, came first · Araya başka bir oda ya da başka bir atlama girdi
        if (this.#oda !== id || sira !== this.#gidisSira) return true;
        if (!bulundu) return false;
        // The old place came with its own target · Eski yer kendi hedefiyle geldi
        if (this.odak === olayId) return true;
      }
    }
    const hedef = this.#satiri({ olayId });
    this.hedef = hedef;
    // Never jump late, long after the person moved on · Kişi başka şeye geçtikten çok sonra atlama
    setTimeout(() => this.hedef === hedef && (this.hedef = null), 5000);
    return true;
  }

  /** Back to the newest messages, at once: the live list was kept · En yeni mesajlara hemen dön: canlı liste saklıydı */
  async canliyaDon() {
    const id = this.#oda;
    if (!id || this.odak === null) return;
    const yer = this.#canliYer ?? bosYer();
    this.#canliYer = null;
    // A jump still under way no longer counts · Hâlâ süren bir atlama artık sayılmaz
    this.#gidisSira++;
    this.#donuluyor = true;
    this.odak = null;
    this.hedef = null;
    this.#sayfalariUnut();
    this.#goster(yer, [...yer.canli.values()]);
    try {
      await canliyaDon(id);
    } catch (e) {
      this.#donuluyor = false;
      console.error(e);
    }
  }

  /** Someone was blocked: what we remember of them goes too · Biri engellendi: ondan hatırladıklarımız da gider */
  kisiyiUnut(kullaniciId: string) {
    const onsuz = (l: ZamanOgesi[]) => l.filter((o) => o.gonderen !== kullaniciId);
    for (const [id, k] of bellek) bellek.set(id, { ...k, ogeler: dondur(onsuz(k.ogeler), true) });
    if (this.#canliYer) this.#canliYer = { ...this.#canliYer, eskiler: onsuz(this.#canliYer.eskiler) };
    if (this.#oda) this.#goster({ ...this.#yer, eskiler: onsuz(this.#yer.eskiler) }, onsuz([...this.#yer.canli.values()]));
  }

  /** Sends text; `html` = formatted body, `yanitOlayId` = reply target, `bahsedilenler`/`odaBahset` = `m.mentions` · Metin yollar; `html` = biçimli gövde, `yanitOlayId` = yanıtlanan mesaj, `bahsedilenler`/`odaBahset` = `m.mentions` */
  async gonder(
    metin: string,
    html: string | null = null,
    yanitOlayId: string | null = null,
    bahsedilenler: string[] = [],
    odaBahset = false,
  ) {
    if (!this.#oda) return;
    await mesajGonder({ odaId: this.#oda, metin, html, yanitOlayId, bahsedilenler, odaBahset });
  }

  async yenidenDene(ogeId: string) {
    if (!this.#oda) return;
    await mesajYenidenDene(this.#oda, ogeId);
  }

  /** Drops a message that was not sent; the ones behind it go out. · Gönderilmemiş mesajı bırakır; arkasındakiler yola çıkar. */
  async vazgec(ogeId: string) {
    if (!this.#oda) return;
    await medyaGonderimiIptal(this.#oda, ogeId);
  }

  /** A room prepared in the background. It may know less than we do (only the newest messages after a gap), so it is joined, not swapped in.
   *  Arka planda hazırlanan oda. Bizden azını biliyor olabilir (boşluktan sonra yalnızca en yeniler); bu yüzden yerine geçmez, eklenir. */
  hazirla(g: ZamanHazir) {
    const z = g.zaman;
    if (z.odaId === this.#oda) return;
    const gelen = dondur(z.ogeler.map((o) => adlandir(o, new Map())), true);
    if (gelen.length === 0) return;
    const onceki = bellek.get(z.odaId);
    const { ogeler, canliBas } = birlestir(onceki ? dondur(onceki.ogeler) : [], gelen, z.basaUlasildi);
    bellekYaz(z.odaId, { bilgi: g.bilgi, ogeler, basa: z.basaUlasildi || (canliBas > 0 && !!onceki?.basa), sabitler: z.sabitler, sabitleyebilir: z.sabitleyebilir, yazabilir: z.yazabilir, davetEdebilir: z.davetEdebilir, yeniOda: z.yeniOda });
  }

  /** Forget everything (logout) · Her şeyi unut (çıkış) */
  bellekSil() {
    bellek.clear();
    yazanlarDurum.temizle();
  }

  /** Tells the server I have read up to the newest message; false = it did not get through · En yeni mesaja dek okuduğumu sunucuya bildirir; false = ulaşmadı */
  async okundu(): Promise<boolean> {
    if (!this.#oda) return false;
    try {
      await okunduIsaretle(this.#oda);
      return true;
    } catch (e) {
      console.error(e);
      return false;
    }
  }
}

export const zaman = new Zaman();
