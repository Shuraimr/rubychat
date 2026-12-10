# Görev C — Klasörler arasında kaydırma, yüzen paneller, arama ekranı, aşağı kaydırıp kapatma
Önce `docs/gorevler/2026-12-ortak.md` ve `docs/HARITA.md` oku. Metin dosyan: `tr-gezinti.ts` / `en-gezinti.ts`.
Görseller: `docs/gorevler/gorseller/klasor-gosterge-1.png`, `klasor-gosterge-2.png`.

SENİN DOSYALARIN: `src/lib/ekranlar/{Sohbetler,SohbetAramasi}.svelte`, `src/lib/bilesenler/{KlasorSekmeleri,Sayfalayici,AltDock,AltSayfa,AramaCubugu,SohbetSatiri}.svelte`,
`src/lib/geriKaydir.ts`, `src/App.svelte`, yeni `src/lib/bilesenler/KlasorGostergesi.svelte` (ve gerekirse yeni `src/lib/*.ts`).

1. **Klasörler arasında kaydırma (telefon).** Sohbet listesinde sağa/sola kaydırınca klasörler (Tümü, Kişiler, Gruplar…) arasında
   geçilsin; liste parmağı izlesin. Bugün yatay kaydırma ana sayfalar (Sohbetler/Alanlar/Ben) arasında; ikisi çakışmasın — öneri:
   liste üstünde kaydırma = klasör, dock üstünde kaydırma = sayfa (dock bunu zaten destekliyor). Ayarlarda klasör kaydırma seçeneği
   varsa varsayılanı açık olsun ve ayar çalışmaya devam etsin. Daha iyi bir çözüm görürsen uygula ve raporla.
2. **Geçiş animasyonu.** Kaydırma başlayınca üstteki klasör çipleri vektör bir sayfa göstergesine dönüşsün (görsellerdeki gibi:
   yüzen kapsül içinde noktalar, etkin klasör uzamış hap, diğerleri daire; bizde yatay). Parmak ilerledikçe etkin hap bir sonraki
   noktaya doğru uzar/akar; bırakınca yeni klasöre oturur ve gösterge yeniden çiplere döner. Yalnızca transform/opacity, bir kez oynar;
   animasyonları azalt açıkken gösterge yok, doğrudan geçiş.
3. **Daha yüzen üst ve alt paneller (telefon).** Sohbetler üst bölümü (başlık + klasörler) ve alt dock kenarlardan ayrık, köşeli,
   hafif yarı saydam (`color-mix(... 85–90%, transparent)`, `backdrop-filter` YOK), ek katmanlar: 1px iç parlak kenar/çizgi, katmanlı
   gölge (`--kat-*`). İçerik altlarından kayar ama son satır ve ilk satır asla örtülü kalmaz (doğru iç boşluk).
4. **Arama ekranında çift kapatma.** Arama açıkken sağda iki X, solda bir kapatma var. Tek bir kapatma (solda geri/kapat) kalsın;
   alanın içinde yalnızca yazı varken "yazıyı temizle" görünsün. Hiçbir kapatma iki kez durmasın.
5. **Aşağı kaydırıp kapatma.** Alttan yukarı açılan bütün sayfalar/pencereler (AltSayfa ve alttan gelen tam ekranlar) tutamaktan ya da
   içerik en üstteyken yukarıdan aşağı kaydırılarak kapanabilsin: parmağı izler, eşik/hıza göre kapanır ya da yaylanmadan geri gelir.
   Masaüstünde değişiklik yok. İçerik kayarken yanlışlıkla kapanmasın.
