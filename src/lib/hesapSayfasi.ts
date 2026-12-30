import type { HesapBilgisi } from "./api/tipler";

// The account's own web page (MSC4191). On an OAuth server (matrix.org + MAS) sessions, password and e-mail exist only there; `action` opens the
// right part of it. Two names for one action: the newer one is preferred, the server's list decides.
// Hesabın kendi web sayfası (MSC4191). OAuth sunucusunda (matrix.org + MAS) oturumlar, şifre ve e-posta yalnızca oradadır; `action` doğru
// bölümünü açar. Bir eylemin iki adı var: yenisi yeğlenir, sunucunun listesi belirler.
type Sayfa = Pick<HesapBilgisi, "hesapUrl" | "eylemler">;

/** The first of these the server knows, else the first one · Sunucunun bildiği ilk ad, yoksa listedeki ilk ad */
export const destekli = (b: Sayfa | null, ...adaylar: string[]): string => adaylar.find((a) => b?.eylemler.includes(a)) ?? adaylar[0];

/** `base?action=…` (keeps an existing query string); null without an account page · `base?action=…` (var olan sorgu dizesini korur); hesap sayfası yoksa null */
export function hesapSayfasi(b: Sayfa | null, eylem: string | null, cihazId?: string): string | null {
  if (!b?.hesapUrl) return null;
  if (!eylem) return b.hesapUrl;
  const ek = `action=${encodeURIComponent(eylem)}${cihazId ? `&device_id=${encodeURIComponent(cihazId)}` : ""}`;
  return `${b.hesapUrl}${b.hesapUrl.includes("?") ? "&" : "?"}${ek}`;
}

/** Where one session is signed out; the list of sessions if the server cannot open a single one · Tek bir oturumun kapatıldığı yer; sunucu tek oturumu açamıyorsa oturum listesi */
export function oturumKapatmaSayfasi(b: Sayfa | null, cihazId: string): string | null {
  const tek = ["org.matrix.device_delete", "org.matrix.session_end"].find((a) => b?.eylemler.includes(a));
  return tek ? hesapSayfasi(b, tek, cihazId) : hesapSayfasi(b, destekli(b, "org.matrix.devices_list", "org.matrix.sessions_list"));
}
