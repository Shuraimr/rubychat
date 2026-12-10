# Görev D — Ayarlar ve oda ayarlarında tutarlılık, çalışan düğmeler, geniş ekran düzeni, hata yolları
Önce `docs/gorevler/2026-12-ortak.md` ve `docs/HARITA.md` oku. Metin dosyan: `tr-ayarlar.ts` / `en-ayarlar.ts`.

SENİN DOSYALARIN: `src/lib/ekranlar/{Ben,Hesap,Gorunum,BildirimAyarlari,Guvenlik,KlavyeAyarlari,SohbetAyarlari,Guncellemeler,Hakkinda,ProfilDuzenle,OdaAyarlari,AlanGorunumu,Alanlar,Uyeler,OdaBilgisi}.svelte`,
`src/lib/bilesenler/{OdaOlustur,AlanOdaOlustur,AlanaOdaEkle,YeniSohbet,YeniMenusu,OzellestirSayfasi,Secici,Anahtar,HesapListesi,GuvenlikSatiri,BosDurum,UyeSatiri,AlanSatiri}.svelte`,
`src/styles/temel.css` (ayar sınıfları `ay-*`, `buton`, `alan`).

1. **Tutarlılık.** Ayarlar alt sayfaları ve oda ayarları aynı yapı taşlarıyla çizilsin: gruplu kartlar + renkli yuvarlak simge
   (kullanıcının sevdiği düzen), aynı satır yüksekliği/boşluk/başlık, aynı anahtar ve seçici, tehlikeli işlemler aynı biçimde ve onaylı.
   Boş / yükleniyor / hata hâlleri her ekranda tasarlanmış olsun.
2. **Her düğme gerçekten çalışsın.** Bu ekranlardaki her düğmenin işleyicisini izle: çalışmayanı düzelt, düzeltemiyorsan kaldır ve
   raporla. Arayüz temiz: tekrar eden eylem, anlamsız boşluk, yanlış hizalama, kesik yazı kalmasın.
3. **Ekstra geniş ekranlar.** Geniş pencerede (masaüstü >1180px, oda sütunu çok genişken) ayar ve menü ekranları kenardan kenara
   uzamasın: okunur en (ör. 720px) ortalı içerik sütunu, bölümler kendi kaplarında (`--yuzey-1/2/3` katmanları), uygunsa iki sütunlu
   ayar düzeni, başlıklar ve gruplar daha derli toplu.
4. **Hata yolları.** Oda oluşturma, alan oluşturma, alana oda ekleme, yeni sohbet, profil düzenleme vb. formlarda bütün hata
   durumlarını tek tek düşün ve ele al: boş/uzun ad, geçersiz ya da alınmış adres (alias), yetki yok, sunucu hatası, ağ yok, zaman aşımı,
   iki kez gönderme. Hata alanın yanında anlaşılır Türkçe metinle, form verisi kaybolmadan, "yeniden dene" ile. Vitrinde denenebilmesi
   için sahte komutlar hata da döndürebilsin (`src/vitrin/ek-ayarlar.ts`, ör. adında "hata" geçen oda adı hata döndürsün).
