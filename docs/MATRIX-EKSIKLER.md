# Matrix özellik denetimi (2026-12-22)

rubychat'te karşılığı OLMAYAN Matrix özellikleri. matrix-sdk 0.20 hepsini destekliyor; yeni crate gerekmez.
Önceki denetimden (2026-11-27) sonra eklenenler en altta.

## Önemli (her gün kullanılır)
| Özellik | Matrix | Not |
|---|---|---|
| Sesli mesaj | `m.audio` + MSC3245 dalga biçimi | Yok; gelen ses dosya olarak çalar. Yeni ekran: önce Figma |
| Konu dizileri (thread) | `m.thread` ilişkisi | Yok; dizideki yanıtlar düz yanıt gibi görünür. Yeni ekran: önce Figma |
| Kullanılmayan hesapların bildirimi | | Yalnızca açık hesap eşitlenir; öteki hesaplara gelen mesaj duyulmaz |

## Orta
| Özellik | Matrix |
|---|---|
| Konum paylaşma (tek sefer / canlı) | `m.location`, `m.beacon_info` (MSC3488/3672) |
| Sunucu tarafı bağlantı önizlemesi | `/media/preview_url` |
| Odayı yeni sürüme yükseltme (taşınan odaya geçiş var) | `/upgrade` |
| Düşük öncelik etiketi | `m.lowpriority` |
| Özel emojiyle tepki verme | anahtar `mxc://` |

## Düşük (yönetici / nadir)
Sunucu ACL (`m.room.server_acl`), widget'lar, üçüncü taraf davetleri (`m.room.third_party_invite`), hesap verisi dışa aktarma, oda
anahtarlarını dosyaya dışa/içe aktarma, QR ile doğrulama, başkalarını doğrulama.

## Bilinen arka uç sınırları
- `sifreleme.rs` `izleyici` şifreleme durumunu ayrıca yoklar (akışların kaçırdığı durum için): değişimden 20 sn sonra, hiçbir şey olmadıkça ara 10 dakikaya dek uzar.

## 2026-12-22 turunda eklenenler
Engelleme listesi, mesaj şikâyeti, okunmadı işaretle, kalıcı taslaklar, salt okunur oda ve taşınmış odadan yenisine geçiş, oda olayı satırları
(katıldı, ayrıldı, ad değişti…), ortak odalar, ayrılma uyarıları, adresin boş olup olmadığı, odayı adresle ya da bağlantıyla açma. Cihazda zaten ekli bir hesaba girilince
ikizi eklenmez, o hesap açılır; videolar bütün sohbetlerde tek sırada sıkıştırılır.

## Önceden var
Mesaj gönder/düzenle/sil/ilet/sabitle, bahsetme, tepki, yanıt, anket, çıkartma ve paketleri, okundu bilgisi, yazıyor, varlık, DM, davet/istek,
katılma isteği (knock), üye davet/çıkar/yasakla/yetki, oda ayarları (ad, konu, avatar, adres, dizin, katılma kuralı, geçmiş, şifreleme), oda başına
bildirim ve süreli sessiz, favori (sabitleme `m.favourite` ile eşitlenir), alanlar ve alan yönetimi, spoiler, keşif, oda önizleme, profil
ad/avatar, cihazlar, SAS doğrulama, çapraz imza, kurtarma/yedek, OAuth ve cihazla giriş, çoklu hesap, uygulama içi grup araması ve ekran
paylaşımı, medya sıkıştırma, yerel mesaj araması.
