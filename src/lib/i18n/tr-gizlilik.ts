// Turkish strings for Privacy settings and smart media compression (Task H).
// Gizlilik ayarları ve akıllı medya sıkıştırma için Türkçe metinler (Görev H).
export const trGizlilik = {
  // Settings entry & page header · Ayar satırı ve sayfa başlığı
  "gizlilik.baslik": "Gizlilik",
  "gizlilik.benAlt": "Üstveri, okundu, yazıyor ve çevrimiçi",
  "gizlilik.bolumMedya": "Medya ve dosyalar",
  "gizlilik.bolumEtkinlik": "Etkinlik ve durum",

  // Media & file privacy toggles · Medya ve dosya gizliliği anahtarları
  "gizlilik.ustveriSil": "Dosya üstverisini sil",
  "gizlilik.ustveriSilAlt": "Fotoğraf ve videolardan konum, cihaz modeli ve çekim tarihi silinir. Çözülemeyen türlerde (HEIC vb.) temizlenemez; gönderirken sorulur.",
  "gizlilik.dosyaAdiGizle": "Dosya adını gizle",
  "gizlilik.dosyaAdiGizleAlt": "Gerçek ad yerine foto.jpg, video.mp4 ya da dosya.pdf gönderilir. Dosya uzantısı ve boyutu yine görünür.",

  // Activity & presence toggles · Etkinlik ve durum anahtarları
  "gizlilik.gizliOkundu": "Gizli okundu bilgisi",
  "gizlilik.gizliOkunduAlt": "Diğer üyeler okuduğunu görmez. Sunucun okuduğunu yine bilir; sen başkalarının okundu bilgisini görmeye devam edersin.",
  "gizlilik.yaziyorKapat": "Yazıyor bildirimi gönderme",
  "gizlilik.yaziyorKapatAlt": "Yazarken karşı tarafa yazıyor göstergesi gönderilmez. Başkalarının yazdığını görmeye devam edersin; gönderilen mesajın zamanı yine görünür.",
  "gizlilik.cevrimiciGizle": "Çevrimiçi durumunu gizle",
  "gizlilik.cevrimiciGizleAlt": "Durumun çevrimdışı bildirilir ve son görülme paylaşılmaz. Sunucu bağlantı zamanlarını protokol gereği yine görür.",

  // Plain protocol note · Sade protokol notu
  "gizlilik.notBaslik": "Matrix neleri görür?",
  "gizlilik.notMetin": "Sunucu kimin hangi odaya ne zaman ve hangi boyutta dosya gönderdiğini protokol gereği görür. Uçtan uca şifreli odalarda mesaj içeriği ve dosya bilgileri şifrelidir.",
} as const;
