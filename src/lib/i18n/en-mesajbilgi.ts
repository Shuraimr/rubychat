// English strings: Message info, read receipts, reaction picker, composer menu and room header fixes (exact key parity with tr-mesajbilgi.ts).
// İngilizce metinler (tr-mesajbilgi.ts ile birebir aynı anahtarlar).
import type { trMesajbilgi } from "./tr-mesajbilgi";

export const enMesajbilgi: Record<keyof typeof trMesajbilgi, string> = {
  // Message info · Mesaj bilgisi
  "mesajBilgi.menu": "Info",
  "mesajBilgi.baslik": "Message info",
  "mesajBilgi.gonderen": "Sender",
  "mesajBilgi.zaman": "Sent",
  "mesajBilgi.duzenlendi": "Last edited",
  "mesajBilgi.duzenlendiBilinmiyor": "Edited (time unknown)",
  "mesajBilgi.tur": "Message type",
  "mesajBilgi.tur.metin": "Text",
  "mesajBilgi.tur.resim": "Photo",
  "mesajBilgi.tur.video": "Video",
  "mesajBilgi.tur.ses": "Audio",
  "mesajBilgi.tur.dosya": "File",
  "mesajBilgi.tur.cikartma": "Sticker",
  "mesajBilgi.tur.anket": "Poll",
  "mesajBilgi.tur.silindi": "Deleted message",
  "mesajBilgi.tur.sifre_cozulemedi": "Undecryptable message",
  "mesajBilgi.tur.arama": "Call",
  "mesajBilgi.tur.diger": "Other",
  "mesajBilgi.sifreleme": "Encryption",
  "mesajBilgi.sifreDogrulandi": "End-to-end encrypted · Verified device",
  "mesajBilgi.sifreDogrulanmadi": "End-to-end encrypted · Unverified device",
  "mesajBilgi.sifreBilinmiyor": "End-to-end encrypted · Device status unknown",
  "mesajBilgi.sifresiz": "Not encrypted",
  "mesajBilgi.cihaz": "Sender device",
  "mesajBilgi.algoritma": "Algorithm",
  "mesajBilgi.medya": "Media details",
  "mesajBilgi.dosyaAdi": "File name",
  "mesajBilgi.boyut": "Size",
  "mesajBilgi.olcu": "Dimensions",
  "mesajBilgi.sure": "Duration",
  "mesajBilgi.mime": "MIME type",
  "mesajBilgi.yanit": "Replied to",
  "mesajBilgi.okuyanlar": "Read by",
  "mesajBilgi.okuyanYok": "No one has read this yet",
  "mesajBilgi.olayKimligi": "Event ID",
  "mesajBilgi.olayKopyala": "Copy event ID",
  "mesajBilgi.yukleniyor": "Loading details…",

  // Readers list · Okuyanlar listesi
  "okundu.okuyanYok": "No readers yet",

  // Composer "+" menu in DM · DM yazma alanı "+" menüsü
  "ek.kisiBilgisi": "Contact info",

  // Reaction picker · Tepki seçici
  "tepki.araTemizle": "Clear search",
  "tepki.dogrudanKullan": "React with {emoji}",

  // Phone room header members · Telefon oda başlığı üyeler
  "oda.uyelerAc": "Members ({n})",
};
