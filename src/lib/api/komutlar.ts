// The ONLY place that calls invoke(). Every Rust command gets one typed wrapper here.
// invoke() çağrısının YAPILDIĞI TEK yer. Her Rust komutunun burada tipli bir sarmalayıcısı var.
import { invoke } from "@tauri-apps/api/core";
import type {
  Istekler,
  AyrilmaBilgisi,
  YeniOda,
  EsitlemeDurumu,
  AramaGonderIstegi,
  AlanIcerigi,
  AlanYetkim,
  EklenebilirOda,
  OdaAyarlari,
  OdaAyarYazimi,
  AlanOgesi,
  AnketIstegi,
  Ben,
  CihazKodu,
  CikartmaIstegi,
  DizinDurumu,
  GorselPaketi,
  MesajGonderIstegi,
  SabitMesaj,
  VarlikDurumu,
  DogrulamaDurumu,
  MesajAramaSonucu,
  GirisIstegi,
  BenimYetkilerim,
  BildirimIzni,
  OdaBildirimModAdi,
  PanoOgesi,
  OdaBildirimModu,
  Hata,
  MedyaGonderIstegi,
  MedyaYetenekleri,
  GaleriSayfasi,
  GaleriTuru,
  OdaBilgisi,
  OdaOzeti,
  OnizlemeMesaji,
  OturumCihazi,
  HesapBilgisi,
  EpostaAdresi,
  SifrelemeDurumu,
  TurnSunucu,
  Uye,
  BulunanKisi,
  KisiBilgisi,
  KisiProfili,
  Taslak,
  BulunanOda,
  KesifSayfasi,
  GuncellemeBilgisi,
  KurmaSonucu,
  RaporSatiri,
  OlayBilgisi,
  KayitYolu,
  KayitIstegi,
  KayitAdimi,
  AyarDosyasi,
} from "./tipler";
import type { EcAcIstegi, EcAcilis, EcAramaDurumu, SesAygitlari } from "../arama-ec/tipler";

/** Tauri rejects with whatever the command returned in Err; normalise it to our Hata shape. */
/** Tauri, komutun Err'ünü olduğu gibi reddeder; onu Hata biçimine düzeltiriz. */
function hataYap(e: unknown): Hata {
  if (e && typeof e === "object" && "tur" in e && "mesaj" in e) return e as Hata;
  return { tur: "diger", mesaj: typeof e === "string" ? e : String(e) };
}

async function cagir<T>(komut: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(komut, args);
  } catch (e) {
    throw hataYap(e);
  }
}

/** The settings file as text; null on phones · Metin olarak ayar dosyası; telefonda null */
export const ayarDosyasiOku = () => cagir<AyarDosyasi | null>("ayar_dosyasi_oku");
/** Makes the first settings file; one that is there is left alone · İlk ayar dosyasını yapar; var olana dokunmaz */
export const ayarDosyasiOlustur = (icerik: string, tema: string) => cagir<void>("ayar_dosyasi_olustur", { icerik, tema });

export const giris = (istek: GirisIstegi) => cagir<Ben>("giris", { istek });
export const oturumuGeriYukle = () => cagir<Ben | null>("oturumu_geri_yukle");
export interface HesapKaydi { id: string; kullaniciId: string; sunucu: string; ad: string | null; avatarMxc: string | null }
export const hesaplariAl = () => cagir<{ aktif: string; liste: HesapKaydi[] }>("hesaplari_al");
/** null = an empty place to sign in to another account · null = başka hesaba girmek için boş yer */
export const hesapDegistir = (id: string | null) => cagir<void>("hesap_degistir", { id });
export const cikis = () => cagir<void>("cikis");
export const ben = () => cagir<Ben>("ben");
export const odalariAl = () => cagir<OdaOzeti[]>("odalari_al");
export const esitlemeDurumuAl = () => cagir<EsitlemeDurumu | null>("esitleme_durumu");
export const odaSabitle = (odaId: string, sabit: boolean) => cagir<void>("oda_sabitle", { odaId, sabit });
/** `acilis` grows with every opening; closing with it leaves a newer opening of the same room alone · `acilis` her açılışta büyür; onunla kapatmak aynı odanın daha yeni bir açılışına dokunmaz */
export const odayiAc = (odaId: string, acilis: number) => cagir<OdaBilgisi>("odayi_ac", { odaId, acilis });
export const odayiKapat = (odaId: string, acilis: number) => cagir<void>("odayi_kapat", { odaId, acilis });
/** Newest cached messages of a room for the palette preview (no network, no timeline) · Palet önizlemesi için odanın önbellekteki en yeni mesajları (ağ yok, çizelge yok) */
export const odaOnizleme = (odaId: string, adet = 20) => cagir<OnizlemeMesaji[]>("oda_onizleme", { odaId, adet });
/** Rooms to keep warm, best first; replaces the previous list, [] pauses. `ag` false = only what is on this device.
 *  Sıcak tutulacak odalar, en iyi önce; öncekinin yerine geçer, [] duraklatır. `ag` false = yalnızca bu cihazda olan. */
export const odalariHazirla = (idler: string[], ag: boolean) => cagir<void>("odalari_hazirla", { idler, ag });
/** Loads `adet` older messages into what the room shows (the newest messages, or the old place) · Odanın gösterdiğine (en yeni mesajlar ya da eski yer) `adet` eski mesaj yükler */
export const geriSayfala = (odaId: string, adet: number) => cagir<void>("geri_sayfala", { odaId, adet });
/** In an old place: loads the messages after it. Once they meet the newest ones the room shows those again (`odak` null).
 *  Eski bir yerdeyken: sonraki mesajları yükler. En yenilere kavuşunca oda yeniden onları gösterir (`odak` null). */
export const ileriSayfala = (odaId: string) => cagir<void>("ileri_sayfala", { odaId });
/** Leaves the old place · Eski yerden ayrılır */
export const canliyaDon = (odaId: string) => cagir<void>("canliya_don", { odaId });
// ---- Message search · Mesaj araması ----
export const mesajAra = (sorgu: string, odaId?: string, sinir?: number) =>
  cagir<MesajAramaSonucu[]>("mesaj_ara", { sorgu, odaId: odaId ?? null, sinir: sinir ?? null });
export const dizinDurumu = () => cagir<DizinDurumu>("dizin_durumu");
/** Makes the open room show this message: as it is when loaded, otherwise by opening that place in the history (`odak`). False = there is no such message.
 *  Açık odanın bu mesajı göstermesini sağlar: yüklüyse olduğu gibi, değilse geçmişte o yeri açarak (`odak`). False = böyle bir mesaj yok. */
export const olayaGit = (odaId: string, olayId: string) => cagir<boolean>("olaya_git", { odaId, olayId });
export const mesajGonder = (istek: MesajGonderIstegi) => cagir<void>("mesaj_gonder", { istek });
// ---- Message actions · Mesaj eylemleri ----
/** Toggles my reaction; true = added, false = removed · Tepkimi açıp kapatır; true = eklendi, false = kaldırıldı */
export const tepkiDegistir = (odaId: string, olayId: string, anahtar: string) => cagir<boolean>("tepki_degistir", { odaId, olayId, anahtar });
export const mesajSil = (odaId: string, olayId: string) => cagir<void>("mesaj_sil", { odaId, olayId });
export const mesajDuzenle = (
  odaId: string,
  olayId: string,
  metin: string,
  html: string | null,
  bahsedilenler: string[] = [],
  odaBahset = false,
) => cagir<void>("mesaj_duzenle", { odaId, olayId, metin, html, bahsedilenler, odaBahset });
export const yaziyorBildir = (odaId: string, yaziyor: boolean) => cagir<void>("yaziyor_bildir", { odaId, yaziyor });
export const mesajSabitle = (odaId: string, olayId: string, sabitle: boolean) => cagir<void>("mesaj_sabitle", { odaId, olayId, sabitle });
export const sabitMesajlar = (odaId: string) => cagir<SabitMesaj[]>("sabit_mesajlar", { odaId });
export const anketOlustur = (istek: AnketIstegi) => cagir<void>("anket_olustur", { istek });
export const anketOyVer = (odaId: string, anketOlayId: string, secenekler: string[]) => cagir<void>("anket_oy_ver", { odaId, anketOlayId, secenekler });
export const anketBitir = (odaId: string, anketOlayId: string) => cagir<void>("anket_bitir", { odaId, anketOlayId });
export const mesajIlet = (kaynakOdaId: string, olayId: string, hedefOdaId: string) => cagir<void>("mesaj_ilet", { kaynakOdaId, olayId, hedefOdaId });
export const cikartmaGonder = (istek: CikartmaIstegi) => cagir<void>("cikartma_gonder", { istek });
/** Fails on servers that switched presence off; callers just show nothing then · Varlığı kapatan sunucularda hata verir; çağıranlar o zaman bir şey göstermez */
export const varlikDurumu = (kullaniciId: string) => cagir<VarlikDurumu>("varlik_durumu", { kullaniciId });
export const emojiPaketleri = (odaId: string) => cagir<GorselPaketi[]>("emoji_paketleri", { odaId });
// ---- Spaces · Alanlar ----
export const alanlariAl = () => cagir<AlanOgesi[]>("alanlari_al");
export const alanIcerigi = (alanId: string) => cagir<AlanIcerigi>("alan_icerigi", { alanId });
/** Joins by room id or alias through the given servers; returns the room id · Verilen sunucular üzerinden oda kimliği ya da takma adla katılır; oda kimliğini döndürür */
/** From a replaced room to its successor; returns the new room's id · Yeri değiştirilen odadan yenisine; yeni odanın kimliğini döndürür */
export const yeniOdayaGec = (odaId: string) => cagir<string>("yeni_odaya_gec", { odaId });
export const alanaKatil = (kimlik: string, via: string[]) => cagir<string>("alana_katil", { kimlik, via });
/** Previews a room or space by id or alias before joining (matrix.to / matrix: links) · Katılmadan önce kimlik ya da takma adla oda/alan önizler */
export const baglantiOnizle = (kimlik: string, via: string[]) => cagir<BulunanOda>("baglanti_onizle", { kimlik, via });
/** Cold-start Matrix links passed on the desktop command line (consumed once) · Masaüstünde komut satırından gelen soğuk açılış Matrix bağlantıları (bir kez tüketilir) */
export const bekleyenBaglantilariAl = () => cagir<string[]>("bekleyen_baglantilari_al");
// ---- Space management and room settings · Alan yönetimi ve oda ayarları ----
/** What I may do in a space · Bir alanda neler yapabileceğim */
export const alanYetkim = (alanId: string) => cagir<AlanYetkim>("alan_yetkim", { alanId });
/** Joined rooms that can be added to the space · Alana eklenebilecek katılınmış odalar */
export const eklenebilirOdalar = (alanId: string) => cagir<EklenebilirOda[]>("eklenebilir_odalar", { alanId });
/** Adds existing rooms; returns how many were added. `uyelereAc`: rooms the space's members could not enter let them in from now on.
 *  Var olan odaları ekler; kaç tane eklendiğini döndürür. `uyelereAc`: alan üyelerinin giremediği odalar bundan sonra onları içeri alır. */
export const alanaOdaEkle = (alanId: string, odaIdler: string[], uyelereAc: boolean) => cagir<number>("alana_oda_ekle", { alanId, odaIdler, uyelereAc });
/** Takes a room out of the space (does not delete it) · Odayı alandan çıkarır (silmez) */
export const alandanCikar = (alanId: string, odaId: string) => cagir<void>("alandan_cikar", { alanId, odaId });
/** Marks a child as featured (suggested) or not · Bir çocuğu öne çıkarır ya da geri alır */
export const alanOneCikar = (alanId: string, odaId: string, onerilen: boolean) => cagir<void>("alan_one_cikar", { alanId, odaId, onerilen });
/** Settings of a room or space + what I may change · Oda ya da alan ayarları + neyi değiştirebileceğim */
export const odaAyarlari = (odaId: string) => cagir<OdaAyarlari>("oda_ayarlari", { odaId });
/** Writes only the given settings · Yalnızca verilen ayarları yazar */
export const odaAyarlariniYaz = (odaId: string, istek: OdaAyarYazimi) => cagir<void>("oda_ayarlarini_yaz", { odaId, istek });
/** Sets a room avatar from a picked temp file (same flow as the profile avatar) · Seçilen geçici dosyadan oda avatarı koyar */
export const odaAvatarAyarla = (odaId: string, kimlik: string, mime: string) => cagir<string>("oda_avatar_ayarla", { odaId, kimlik, mime });
export const odaAvatarKaldir = (odaId: string) => cagir<void>("oda_avatar_kaldir", { odaId });
// ---- Invitations and join requests · Davetler ve katılma istekleri ----
export const istekleriAl = () => cagir<Istekler>("istekleri_al");
export const davetKabul = (odaId: string) => cagir<void>("davet_kabul", { odaId });
/** Declines an invitation or takes back my own request · Daveti reddeder ya da kendi isteğimi geri çeker */
export const davetReddet = (odaId: string) => cagir<void>("davet_reddet", { odaId });
export const katilmaIstegi = (kimlik: string, via: string[], sebep: string | null) => cagir<void>("katilma_istegi", { kimlik, via, sebep });
export const katilmaYanitla = (odaId: string, kullaniciId: string, kabul: boolean) => cagir<void>("katilma_yanitla", { odaId, kullaniciId, kabul });
export const dilAyarla = (en: boolean) => cagir<void>("dil_ayarla", { en });
export const okunduIsaretle = (odaId: string) => cagir<void>("okundu_isaretle", { odaId });
/** "I will come back to this": opening the room clears it · "Buna döneceğim": odayı açmak kaldırır */
export const okunmadiIsaretle = (odaId: string) => cagir<void>("okunmadi_isaretle", { odaId });
// ---- Blocking and reporting (matrix/engelleme.rs) · Engelleme ve şikâyet (matrix/engelleme.rs) ----
export const kullaniciEngelle = (kullaniciId: string, engelle: boolean) => cagir<void>("kullanici_engelle", { kullaniciId, engelle });
export const engellenenleriAl = () => cagir<KisiBilgisi[]>("engellenenler");
/** To the administrators of my server · Kendi sunucumun yöneticilerine */
export const mesajSikayet = (odaId: string, olayId: string, neden: string | null) => cagir<void>("mesaj_sikayet", { odaId, olayId, neden });
export const mesajYenidenDene = (odaId: string, ogeId: string) => cagir<void>("mesaj_yeniden_dene", { odaId, ogeId });
export const aramaTurnSunuculari = () => cagir<TurnSunucu[]>("arama_turn_sunuculari");
export const aramaOlayiGonder = (istek: AramaGonderIstegi) => cagir<void>("arama_olayi_gonder", { istek });

// ---- End-to-end encryption · Uçtan uca şifreleme ----
export const sifrelemeDurumu = () => cagir<SifrelemeDurumu>("sifreleme_durumu");
/** The password is used for this one call only and never stored. · Şifre yalnızca bu çağrıda kullanılır, saklanmaz. */
export const capraziImzaKur = (parola: string) => cagir<void>("capraz_imza_kur", { parola });
/** Returns the NEW recovery key; show it once, never store it. · YENİ kurtarma anahtarını döndürür; bir kez göster, saklama. */
export const kurtarmaOlustur = () => cagir<string>("kurtarma_olustur");
export const kurtarmaKurtar = (anahtar: string) => cagir<void>("kurtarma_kurtar", { anahtar });
export const dogrulamaBaslat = () => cagir<void>("dogrulama_baslat");
export const dogrulamaKabulEt = () => cagir<void>("dogrulama_kabul_et");
export const dogrulamaOnayla = () => cagir<void>("dogrulama_onayla");
export const dogrulamaEslesmiyor = () => cagir<void>("dogrulama_eslesmiyor");
/** Cancels a running flow and resets; also dismisses a finished one. · Süren akışı iptal edip sıfırlar; biteni de kapatır. */
export const dogrulamaIptal = () => cagir<void>("dogrulama_iptal");
export const dogrulamaDurumu = () => cagir<DogrulamaDurumu>("dogrulama_durumu");

// ---- Media sending · Medya gönderme ----
export const medyaYetenekleri = () => cagir<MedyaYetenekleri>("medya_yetenekleri");
/** Appends one base64 chunk to a cache file; kimlik = null starts a new file. Returns the file id. · Önbellek dosyasına base64 parçası ekler; kimlik = null yeni dosya başlatır. Dosya kimliğini döndürür. */
export const medyaParcaYaz = (kimlik: string | null, uzanti: string, veri: string) =>
  cagir<string>("medya_parca_yaz", { kimlik, uzanti, veri });
export const medyaTemizle = (kimlikler: string[]) => cagir<void>("medya_temizle", { kimlikler });
/** Returns once the file is in the send queue; the local echo then shows the upload. · Dosya gönderim kuyruğuna girince döner; yükleme yerel yankıda görünür. */
export const medyaGonder = (istek: MedyaGonderIstegi) => cagir<void>("medya_gonder", { istek });
export const medyaGonderimiIptal = (odaId: string, ogeId: string) => cagir<void>("medya_gonderimi_iptal", { odaId, ogeId });
export const videoSikistirmayiIptal = () => cagir<void>("video_sikistirmayi_iptal");
/** Saves received media to the gallery / downloads; returns a file name (Android) or a path (desktop). · Alınan medyayı galeriye / indirilenlere kaydeder; dosya adı (Android) ya da yol (masaüstü) döner. */
export const medyaKaydet = (kaynakId: string) => cagir<string>("medya_kaydet", { kaynakId });
/** The bytes of a received file; nothing is saved. · Alınan dosyanın baytları; hiçbir şey kaydedilmez. */
export const medyaOku = (kaynakId: string, enCok: number) => cagir<ArrayBuffer>("medya_oku", { kaynakId, enCok });
/** Linux: address the players get received files from (`medya_sunucu.rs`); null elsewhere. · Linux: oynatıcıların gelen dosyaları aldığı adres (`medya_sunucu.rs`); başka yerde null. */
export const medyaSunucusu = () => cagir<string | null>("medya_sunucusu");
/** Leaves a line in the app's log; `kod` is MediaError.code. · Uygulamanın günlüğüne bir satır bırakır; `kod` MediaError.code'dur. */
export const medyaOynatilamadi = (kod: number) => cagir<void>("medya_oynatilamadi", { kod });
/** Desktop: saves to Downloads, then the system asks which program opens it; returns the path. · Masaüstü: İndirilenler'e kaydeder, sonra hangi programla açılacağını sistem sorar; yolu döner. */
export const medyaBirlikteAc = (kaynakId: string) => cagir<string>("medya_birlikte_ac", { kaynakId });
/** Paginated media, files or links from room history (`matrix/galeri.rs`). · Oda geçmişinden sayfalanmış medya, dosya ya da bağlantılar (`matrix/galeri.rs`). */
export const odaGalerisi = (odaId: string, tur: GaleriTuru, sonraki: string | null = null) =>
  cagir<GaleriSayfasi>("oda_galerisi", { odaId, tur, sonraki });

// ---- Notifications · Bildirimler ----
export const bildirimIzniDurumu = () => cagir<BildirimIzni>("bildirim_izni_durumu");
/** Shows the system dialog and answers when the user has chosen. · Sistem penceresini gösterir, kullanıcı seçince cevap verir. */
export const bildirimIzniIste = () => cagir<BildirimIzni>("bildirim_izni_iste");
export const bildirimAyarlariniAc = () => cagir<void>("bildirim_ayarlarini_ac");
/** Per-room notification mode (Matrix push rules + local timed mute) · Oda başına bildirim modu (Matrix push kuralları + yerel süreli sessiz) */
export const odaBildirimModu = (odaId: string) => cagir<OdaBildirimModu>("oda_bildirim_modu", { odaId });
/** Writes the room's notification mode; `sureDk` (60/480/1440) sets a local mute timer · Odanın bildirim modunu yazar; `sureDk` (60/480/1440) yerel sessiz zamanlayıcısı kurar */
export const odaBildirimModuYaz = (odaId: string, mod: OdaBildirimModAdi, sureDk: number | null = null) =>
  cagir<OdaBildirimModu>("oda_bildirim_modu_yaz", { odaId, kip: mod, sureDk });
/** Unmute: back to what the room had before · Sesi aç: odanın önceki hâline döner */
export const odaSesiniAc = (odaId: string) => cagir<void>("oda_sesini_ac", { odaId });
/** The room a tapped notification wants opened at cold start (consumed once). · Dokunulan bildirimin soğuk açılışta açılmasını istediği oda (bir kez tüketilir). */
export const bildirimBekleyenOda = () => cagir<string | null>("bildirim_bekleyen_oda");
export const uygulamaArkaPlanda = (arkaPlanda: boolean) => cagir<void>("uygulama_arka_planda", { arkaPlanda });
/** Desktop: closing the window hides it (`acik`), and start hidden at login (`acilista`). · Masaüstü: pencereyi kapatmak gizler, oturum açılınca gizli başla. */
export const masaustuArkaPlan = (acik: boolean, acilista: boolean) => cagir<void>("masaustu_arka_plan", { acik, acilista });
export const uygulamadanCik = () => cagir<void>("uygulamadan_cik");
/** The webview may grant camera-only access while this is true (desktop camera window). · Bu true iken webview yalnızca kamera erişimi verebilir (masaüstü kamera penceresi). */
export const kameraPenceresi = (acik: boolean) => cagir<void>("kamera_penceresi", { acik });

// ---- Members and moderation · Üyeler ve yönetim ----
export const uyeleriListele = (odaId: string) => cagir<Uye[]>("uyeleri_listele", { odaId });
export const benimYetkilerim = (odaId: string) => cagir<BenimYetkilerim>("benim_yetkilerim", { odaId });
export const uyeDavetEt = (odaId: string, kullaniciId: string) => cagir<void>("uye_davet_et", { odaId, kullaniciId });
export const uyeCikar = (odaId: string, kullaniciId: string, sebep?: string) => cagir<void>("uye_cikar", { odaId, kullaniciId, sebep: sebep ?? null });
export const uyeYasakla = (odaId: string, kullaniciId: string, sebep?: string) => cagir<void>("uye_yasakla", { odaId, kullaniciId, sebep: sebep ?? null });
/** Deletes what a person wrote here in the last 24 hours; returns how many messages went. Can take minutes: servers slow deletions down.
 *  Kişinin burada son 24 saatte yazdıklarını siler; silinen mesaj sayısını döndürür. Dakikalar sürebilir: sunucular silmeyi yavaşlatır. */
export const mesajlariniSil = (odaId: string, kullaniciId: string) => cagir<number>("mesajlarini_sil", { odaId, kullaniciId });
export const yasakKaldir = (odaId: string, kullaniciId: string) => cagir<void>("yasak_kaldir", { odaId, kullaniciId });
export const gucAyarla = (odaId: string, kullaniciId: string, guc: number) => cagir<void>("guc_ayarla", { odaId, kullaniciId, guc });
/** Ids of the rooms we are both in; may miss one, so empty does not mean "none" · İkimizin de olduğu odaların kimlikleri; eksik kalabilir, boş olması "yok" demek değildir */
export const ortakOdalariAl = (kullaniciId: string) => cagir<string[]>("ortak_odalar", { kullaniciId });
/** Creates a room or a space, also inside another space; returns its id · Oda ya da alan oluşturur, başka bir alanın içinde de; kimliğini döndürür */
export const odaOlustur = (istek: YeniOda) => cagir<string>("oda_olustur", { istek });
/** Is this address (the part before ":sunucu") free on my server? · Bu adres (":sunucu"dan önceki parça) sunucumda boşta mı? */
export const adresUygun = (adres: string) => cagir<boolean>("adres_uygun", { adres });
/** Opens (or creates) the chat with a person; returns the room id. If they invited me already, that chat is joined. · Kişiyle sohbeti açar (yoksa kurar); oda kimliğini döndürür. Beni zaten davet etmişse o sohbete girilir. */
export const dmAc = (kullaniciId: string) => cagir<string>("dm_ac", { kullaniciId });
/** What leaving would mean, for the question before it · Ayrılmanın ne anlama geleceği; öncesindeki soru için */
export const ayrilmaBilgisi = (odaId: string) => cagir<AyrilmaBilgisi>("ayrilma_bilgisi", { odaId });
export const odaAyril = (odaId: string) => cagir<void>("oda_ayril", { odaId });
/** The link others get into the room with · Başkalarının odaya girdiği bağlantı */
export const odaBaglantisi = (odaId: string) => cagir<string>("oda_baglantisi", { odaId });

// ---- Element Call (calls) · Element Call (aramalar) ----
/** Builds the widget URL and starts the Matrix side of the call; returns the URL for the iframe · Widget adresini kurar, aramanın Matrix tarafını başlatır; iframe adresini döndürür */
// Native calls (Linux desktop): see src-tauri/src/matrix/yerel_arama.rs. · Yerel aramalar (Linux masaüstü).
export const yerelAramaVar = () => cagir<boolean>("yerel_arama_var");
export const yerelAramaBaslat = (odaId: string, dm: boolean, ara: boolean) => cagir<void>("yerel_arama_baslat", { odaId, dm, ara });
export const yerelAramaKapat = () => cagir<void>("yerel_arama_kapat");
export const yerelAramaSustur = (kapali: boolean) => cagir<void>("yerel_arama_sustur", { kapali });
export const yerelAramaDuzey = (anahtar: string, duzey: number) => cagir<void>("yerel_arama_duzey", { anahtar, duzey });
export const yerelAramaUygulamalar = () => cagir<string[]>("yerel_arama_uygulamalar");
export const yerelAramaPaylas = (uygulamalar: string[]) => cagir<void>("yerel_arama_paylas", { uygulamalar });
export const yerelAramaPaylasilanSesler = (uygulamalar: string[]) => cagir<void>("yerel_arama_paylasilan_sesler", { uygulamalar });
export const yerelAramaPaylasimiDurdur = () => cagir<void>("yerel_arama_paylasimi_durdur");
export const yerelAramaKare = (anahtar: string, sonra: number) => cagir<ArrayBuffer>("yerel_arama_kare", { anahtar, sonra });
export const yerelAramaAygitlar = () => cagir<SesAygitlari>("yerel_arama_aygitlar");
export const yerelAramaSesAyarla = (giris: string | null, cikis: string | null, gurultu: boolean) =>
  cagir<void>("yerel_arama_ses_ayarla", { giris, cikis, gurultu });

export const ecAc = (i: EcAcIstegi) => cagir<EcAcilis>("ec_ac", { ...i });
/** One widget API message from the iframe to the Rust driver · iframe'den Rust sürücüsüne bir widget API mesajı */
export const ecGonder = (widgetId: string, mesaj: string) => cagir<void>("ec_gonder", { widgetId, mesaj });
export const ecKapat = (widgetId: string) => cagir<void>("ec_kapat", { widgetId });
export const ecAktifAramalar = () => cagir<EcAramaDurumu[]>("ec_aktif_aramalar");
/** Does the homeserver publish a MatrixRTC backend? · Anasunucu bir MatrixRTC arka ucu yayımlıyor mu? */
export const ecSunucuDestekliyor = () => cagir<boolean>("ec_sunucu_destekliyor");

// ---- Profile, sessions, backup, personal sticker pack (src-tauri/src/matrix/profil.rs) · Profil, oturumlar, yedek, kişisel çıkartma paketi ----
export const profilAdAyarla = (ad: string | null) => cagir<void>("profil_ad_ayarla", { ad });
export const profilAvatarAyarla = (kimlik: string, mime: string) => cagir<string>("profil_avatar_ayarla", { kimlik, mime });
export const profilAvatarKaldir = () => cagir<void>("profil_avatar_kaldir");
export const oturumlarListele = () => cagir<OturumCihazi[]>("oturumlar_listele");
export const cihazYenidenAdlandir = (cihazId: string, ad: string) => cagir<void>("cihaz_yeniden_adlandir", { cihazId, ad });
export const cihazCikis = (cihazId: string, parola: string | null) => cagir<void>("cihaz_cikis", { cihazId, parola });
export const yedekAyarla = (acik: boolean) => cagir<void>("yedek_ayarla", { acik });
export const kurtarmaSifirla = () => cagir<string>("kurtarma_sifirla");
export const cikartmaPaketineEkle = (kimlik: string, mime: string, kisaKod: string, genislik: number, yukseklik: number) =>
  cagir<string>("cikartma_paketine_ekle", { kimlik, mime, kisaKod, genislik, yukseklik });
export const hesapBilgisi = () => cagir<HesapBilgisi>("hesap_bilgisi");
export const sifreDegistir = (eski: string, yeni: string) => cagir<void>("sifre_degistir", { eski, yeni });
export const epostalarListele = () => cagir<EpostaAdresi[]>("epostalar_listele");
export const epostaSil = (adres: string) => cagir<void>("eposta_sil", { adres });

/** Desktop Linux clipboard · Masaüstü Linux panosu */
export const panoYaz = (metin: string) => cagir<boolean>("pano_yaz", { metin });
export const panoResim = () => cagir<ArrayBuffer>("pano_resim");
/** `birakilan`: what was just dropped on the window, instead of the clipboard · `birakilan`: pano yerine pencereye az önce bırakılanlar */
export const panoDosyalari = (birakilan: boolean) => cagir<PanoOgesi[]>("pano_dosyalari", { birakilan });
export const panoDosyasiOku = (kimlik: number, bas: number, boy: number) => cagir<ArrayBuffer>("pano_dosyasi_oku", { kimlik, bas, boy });

/** Sign in with the phone · Telefonla giriş */
export const cihazGirisiBaslat = (sunucu: string) => cagir<CihazKodu>("cihaz_girisi_baslat", { sunucu });
export const cihazGirisiBekle = () => cagir<Ben>("cihaz_girisi_bekle");
export const cihazGirisiIptal = () => cagir<void>("cihaz_girisi_iptal");
/** Creating an account (matrix/kayit.rs) · Hesap açma (matrix/kayit.rs) */
export const kayitYolu = (sunucu: string) => cagir<KayitYolu>("kayit_yolu", { sunucu });
export const kayitAdiDolu = (sunucu: string, ad: string) => cagir<boolean>("kayit_adi_dolu", { sunucu, ad });
export const kayitSayfasiBaslat = (sunucu: string) => cagir<string>("kayit_sayfasi_baslat", { sunucu });
export const kayitSayfasiBitir = (adres: string) => cagir<Ben>("kayit_sayfasi_bitir", { adres });
export const kayitFormuBaslat = (istek: KayitIstegi) => cagir<KayitAdimi>("kayit_formu_baslat", { istek });
export const kayitFormuDevam = () => cagir<KayitAdimi>("kayit_formu_devam");
export const kayitIptal = () => cagir<void>("kayit_iptal");
/** `doldur`: a script for the page's fields (lib/kayit.ts) · `doldur`: sayfanın alanları için betik (lib/kayit.ts) */
export const kayitPenceresiAc = (adres: string, baslik: string, doldur: string | null) => cagir<void>("kayit_penceresi_ac", { adres, baslik, doldur });
export const kayitPenceresiKapat = () => cagir<void>("kayit_penceresi_kapat");
export const kullaniciAra = (sorgu: string) => cagir<BulunanKisi[]>("kullanici_ara", { sorgu });
/** Profile + existing DM, creates nothing · Profil + var olan DM, hiçbir şey oluşturmaz */
/** Unsent texts of this account, by room · Bu hesabın gönderilmemiş yazıları, oda kimliğiyle */
export const taslaklariAl = () => cagir<Record<string, Taslak>>("taslaklari_al");
/** Empty text removes the draft; `kullaniciId` = the account it was typed in · Boş metin taslağı siler; `kullaniciId` = yazıldığı hesap */
export const taslakYaz = (kullaniciId: string, odaId: string, taslak: Taslak) => cagir<void>("taslak_yaz", { kullaniciId, odaId, taslak });
export const kullaniciProfili = (kullaniciId: string) => cagir<KisiProfili>("kullanici_profili", { kullaniciId });
export const odalariKesfet = (sunucu: string, sorgu: string, tur: "" | "oda" | "alan", sonraki: string | null) =>
  cagir<KesifSayfasi>("odalari_kesfet", { sunucu, sorgu, tur, sonraki });

// ---- Updates & setup report (guncelleme.rs, kurulum_raporu.rs) · Güncellemeler ve kurulum raporu ----
/** Real app version including beta tags (guncelleme::SURUM) · Beta etiketleri dahil gerçek uygulama sürümü (guncelleme::SURUM) */
export const uygulamaSurumu = () => cagir<string>("uygulama_surumu");
export const guncellemeDenetle = (beta: boolean) => cagir<GuncellemeBilgisi>("guncelleme_denetle", { beta });
export const guncellemeIndir = (url: string, ad: string, sha256: string | null) =>
  cagir<string>("guncelleme_indir", { url, ad, sha256 });
export const guncellemeIptal = () => cagir<void>("guncelleme_iptal");
export const guncellemeIzinVar = () => cagir<boolean>("guncelleme_izin_var");
export const guncellemeIzinAc = () => cagir<void>("guncelleme_izin_ac");
/** Flatpak only: installs from the package's own address, with the same progress event · Yalnızca Flatpak: paketin kendi adresinden kurar, ilerleme olayı aynı */
export const guncellemePortaldan = () => cagir<KurmaSonucu>("guncelleme_portaldan");
export const guncellemeKur = (yol: string) => cagir<KurmaSonucu>("guncelleme_kur", { yol });
export const kurulumRaporu = () => cagir<RaporSatiri[]>("kurulum_raporu");
export const kurulumDuzelt = (eylem: string) => cagir<void>("kurulum_duzelt", { eylem });
/** Detailed metadata for a single message (`matrix/olay_bilgisi.rs`) · Tek bir mesajın ayrıntılı üstverisi */
export const olayBilgisi = (odaId: string, olayId: string) => cagir<OlayBilgisi>("olay_bilgisi", { odaId, olayId });

// ---- Privacy & smart media compression (`matrix/gizlilik.rs`, `matrix/medya.rs`) · Gizlilik ve akıllı medya sıkıştırma ----
/** Pushes privacy toggles to Rust (read receipts, typing notices, presence) · Gizlilik anahtarlarını Rust'a iletir */
export const gizlilikAyarla = (ayar: import("./tipler").GizlilikAyarlari) =>
  cagir<void>("gizlilik_ayarla", { ayar });
/** Server's max upload size in bytes (cached, defaults to 100 MiB if unknown) · Sunucunun en büyük yükleme sınırı (bayt, önbellekli; bilinmiyorsa 100 MiB) */
export const yuklemeSiniri = () => cagir<number>("yukleme_siniri");
/** Smart video transcode or lossless metadata-stripping remux (Android Media3 / Linux GStreamer) · Akıllı video sıkıştırma ya da kayıpsız remux */
export const videoAkilliSikistir = (istek: import("./tipler").AkilliVideoIstegi) =>
  cagir<import("./tipler").AkilliVideoSonucu>("video_akilli_sikistir", { istek });
