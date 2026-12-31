# rubychat

Matrix istemcisi (rubyyard ailesi): telefon öncelikli, masaüstünde de çalışır. Tauri 2 + matrix-rust-sdk 0.20 + Svelte 5 + TypeScript.
Genel kurallar (dil, rapor, model iş bölümü, derleme, adb) `~/.claude/CLAUDE.md`'de; burada yalnızca bu projeye özel olanlar var.

## Ne okunur (görev → dosya)

| Görev | Oku |
|---|---|
| Arayüz işi (her zaman önce) | `docs/HARITA.md`: görev → dosya tablosu, hazır yapı taşları. Arayüz dosyası ekleyince `python3 araclar/harita.py` |
| Kullanıcının arayüz kararları | `docs/KARARLAR.md` |
| Son durum, sürümler, geçmiş | `docs/DURUM.md` |
| Mimari, şifreleme komutları | `docs/MIMARI.md` (değişince güncelle) |
| Onaylı ama kodlanmamış işler | `docs/gorevler/*.md`, `docs/YAPILACAKLAR.md` |
| Matrix SDK API'si | Tahmin etme: `~/.cargo/registry/src/*/matrix-sdk-0.20*/` ve `matrix-sdk-ui-*` kaynağı |

Figma: `K9YG3sSUj7x2vH97ZdiERK` (tek kaynak). Kod giriş noktaları: `src/lib/api/komutlar.ts` (TEK invoke yeri), `olaylar.ts` (TEK listen yeri),
`tipler.ts` ↔ `src-tauri/src/tipler.rs`, `src-tauri/src/matrix/`.

## Komutlar

- Araçlar yalnızca `nix develop -c <komut>`; eksik araç `flake.nix`'e eklenir. Tauri CLI = `cargo tauri` (npm'de yok).
- Yerel denetim yalnızca `npm run check` (0 hata) ve `npm test` (saf modüller, saniyeler). `npm run build`, `cargo check` ve derleme GitHub Actions'ta (`denetim.yml`, Rust `arka-uc.yml`, `surum.yml`).
- Derleme GitHub'da: `v*` etiketi → `.github/workflows/surum.yml` bütün paketleri derleyip sürüm yayınlar (`apk.yml`, `paketler.yml`; derlenmiş bağımlılıkları `onbellek.yml` main'de hazır tutar); "Run workflow" yayınlamadan dener. `denetim.yml` push denetimi.

## Kurallar

- DTO değişince `tipler.rs` ve `tipler.ts` birlikte güncellenir. Arayüz metinleri `t()` ile (`src/lib/i18n/tr.ts`).
- Renk/süre yalnızca `src/styles/tokens.css` değişkenleri; açık/koyu tema ve `prefers-reduced-motion` çalışır.
- Sırlar (belirteç, parola, kurtarma anahtarı) günlüğe yazılmaz; gizli bilgi yalnızca `GizliDepo` (keyring / Android Keystore) üzerinden.
- Paket lisansı AGPL-3.0-or-later uyumlu (MIT, BSD, ISC, Apache-2.0, LGPL).
- Telefon ≤800px: alt menü (`data-alt-cubuk`, safe-area), odada alt menü yok. Geniş: Ray 88 | liste 360 | oda. Dokunma ≥44px, 375px'te yatay taşma yok.

## Doğrulama

Yerel denetimler geçer; 375 / 1075 genişlikte taşma yok, konsol temiz. Gerçek hesapla giriş → liste → oda → mesaj (şifreli odada da) mümkünse.
