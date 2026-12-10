# Görev F — İkinci tur: ilk beş görevin birbirine bıraktığı işler
Önce `docs/gorevler/2026-12-ortak.md` ve `docs/HARITA.md` oku. Bu turda TEK ajan sensin: aşağıdaki dosyaların hepsine dokunabilirsin.
İlk tur görevleri `docs/gorevler/2026-12-{A..E}-*.md`; yaptıkları değişiklikler çalışma kopyasında (henüz commit yok), onları bozma.
Metinler `tr-hiz.ts` / `en-hiz.ts`.

1. **Okundu bilgisi (zaman.rs + Oda.svelte + MesajBalonu.svelte).** `src-tauri/src/matrix/zaman.rs`'te canlı okundu bilgisi
   `room.joined_members_count() <= 12` sınırı yüzünden büyük gruplarda boş gidiyor: sınırı kaldır ya da makul bir yere çek
   (yalnızca son birkaç mesaj için gönder, performansı koru). Okundu makbuzunun zaman damgasını da taşı ve gönderenin kendisini ele;
   böylece okuyanlar listesi ek `olay_bilgisi` çağrısı olmadan anında saatli olur. Oda.svelte'teki yedek çağrıyı buna göre sadeleştir.
2. **Oda.svelte performansı.** `okunduPlanla()` içindeki `[...zaman.ogeler].reverse().find(...)` ve `yeniSayi` içindeki
   `slice().filter()` kopyalarını sondan geriye düz döngüye çevir; `gunler` gruplamasında değişmeyen `Gun` nesnelerinin referansını
   koru ki değişmeyen günler yeniden çizilmesin; geri sayfalama eşiğini `Math.max(2000, kutu.clientHeight * 3.5)` yap.
3. **Sohbetler.svelte ön yükleme.** Liste kaydırılınca (pasif scroll + ~250 ms gecikme) ekranda görünen oda kimliklerini
   `onYukle.gorunenler(...)` ile ön yükleyiciye bildir. `sec` / `uzun` için her satıra yeni ok fonksiyonu yerine oda kimliği alan tek
   geri çağırma geçir (değişmeyen satırlar yeniden çizilmesin).
4. **Klasör kaydırma varsayılanı.** `src/lib/durum/sohbetChipleri.svelte.ts` `klasorOku()` varsayılanı açık olsun
   (`localStorage.getItem("rubychat.klasorKaydir") !== "0"`) ve `src/lib/klasorKaydir.ts` geçiş yardımcısını gereksizse kaldırıp sadeleştir.
5. **Aşağı kaydırıp kapatma.** `src/lib/asagiKaydir.ts` eylemini telefonda alttan açılan diğer tam ekranlara da uygula:
   `KurulumRaporu.svelte`, `Arama.svelte` ve alttan açılan başka tam ekran varsa onlar (`etkin: () => !gezinme.genis`).
6. **Çift arama "x".** `temel.css`'te bütün `input[type="search"]` alanları için WebView'in kendi `::-webkit-search-cancel-button`
   simgesini gizle (uygulama kendi temizle düğmesini çiziyor); OdaIciArama / OdaPaleti / OdaKesfet'te çift x kalmadığını denetle.

Bitince rapor: dosyalar, yapılanlar, emin olmadıkların.
