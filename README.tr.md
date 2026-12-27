<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/readme/baslik-acik.png">
    <img src="docs/readme/baslik-koyu.png" alt="rubychat: Matrix için sohbet uygulaması, telefonda ve bilgisayarda" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/Shuraimr/rubychat/releases/latest"><img alt="Son sürüm" src="https://img.shields.io/github/v/release/Shuraimr/rubychat?label=s%C3%BCr%C3%BCm&color=9DB4FF&labelColor=1E1E21"></a>
  <img alt="Platformlar" src="https://img.shields.io/badge/platform-Android%20%C2%B7%20Linux%20%C2%B7%20Windows-9DB4FF?labelColor=1E1E21">
  <a href="LICENSE"><img alt="Lisans" src="https://img.shields.io/badge/lisans-AGPL--3.0--or--later-9DB4FF?labelColor=1E1E21"></a>
  <a href="https://matrix.org"><img alt="Matrix" src="https://img.shields.io/badge/protokol-Matrix-9DB4FF?labelColor=1E1E21"></a>
</p>

<p align="center"><a href="README.md">English</a> · <b>Türkçe</b></p>

rubychat, açık ve merkezsiz mesajlaşma ağı [Matrix](https://matrix.org) için bir sohbet uygulaması. Android, Linux ve Windows'ta çalışır. Herhangi bir Matrix sunucusundaki hesabınla giriş yaparsın ve başka sunuculardaki insanlarla konuşursun. Sohbetler uçtan uca şifrelidir, anahtarlar cihazından çıkmaz.

[rubyyard](https://github.com/Shuraimr/rubyyard) ailesinin parçasıdır; [Tauri 2](https://tauri.app), [matrix-rust-sdk](https://github.com/matrix-org/matrix-rust-sdk) ve [Svelte 5](https://svelte.dev) ile yazıldı.

> rubychat genç ve hızlı değişiyor. Pürüzle karşılaşırsan [Issues](https://github.com/Shuraimr/rubychat/issues)'a yaz.

## İndir

| Platform | Paket | Kurulum |
|---|---|---|
| Android (arm64) | `rubychat-<sürüm>.apk` | Dosyayı telefonda aç, bu kaynaktan kuruluma izin ver. |
| Windows 10/11 (x64) | `rubychat-<sürüm>-x64-setup.exe` | Dosyayı aç. Henüz imzalı değil; Windows "Windows kişisel bilgisayarınızı korudu" diyebilir: Ek bilgi → Yine de çalıştır. |
| Linux, her dağıtım | Flatpak | `flatpak install --user https://shuraimr.github.io/rubychat/rubychat.flatpakref` |
| Fedora | dnf deposu | `sudo curl -fsSLo /etc/yum.repos.d/rubychat.repo https://shuraimr.github.io/rubychat/rubychat.repo && sudo dnf install rubychat` |
| Ubuntu, Debian, Mint | apt deposu | `sudo wget -qO /etc/apt/sources.list.d/rubychat.sources https://shuraimr.github.io/rubychat/rubychat.sources && sudo apt update && sudo apt install rubychat` |
| openSUSE | zypper deposu | `sudo zypper addrepo https://shuraimr.github.io/rubychat/rubychat.repo && sudo zypper install rubychat` |
| Linux, kurmadan | `rubychat-<sürüm>-x86_64.AppImage` | Çalıştırma izni ver ve aç. |

Bütün paketler [Releases](https://github.com/Shuraimr/rubychat/releases) sayfasında, SHA-256 değerleriyle birlikte. Bir kez kurman yeter: yeni sürüm çıkınca rubychat sana sorar, dosyayı doğrular ve güncellemeyi kendisi kurar. dnf, apt ve zypper depolarından kurduysan yeni sürüm olağan sistem güncellemenle de gelir; dnf ve zypper ilk seferde imza anahtarını gösterir, parmak izi `2696 E929 389E 214B 89E9 9BFD 9E88 CAED 9C1C E866`. .deb ve .rpm dosyaları da sürüm sayfasında; birini elle kurduysan aynı komutu bir kez çalıştır, yeni sürüm bir sonraki sistem güncellemenle gelir. rubychat'i 0.1.1 ya da öncesinde Flatpak dosyasından kurduysan şunu bir kez çalıştır: `flatpak remote-add --user --if-not-exists rubychat https://shuraimr.github.io/rubychat/rubychat.flatpakrepo && flatpak install --user --reinstall rubychat dev.rubyyard.rubychat`; hesabın ve mesajların yerinde kalır. .deb ve .rpm için en az Ubuntu 22.04, Debian 12 ya da Fedora 36 gerekir. Uygulama içi aramalar Windows sürümünde henüz yok.

## Ekranlar

<p align="center">
  <img src="docs/readme/ekran-masaustu-tr.png" alt="Masaüstü: sohbet listesi, Kitap kulübü odası ve Kişiler paneli" width="100%">
  <img src="docs/readme/ekran-acilis-tr.png" alt="Masaüstü: gün batımında rakunlu açılış sayfası" width="100%">
</p>
<p align="center">
  <img src="docs/readme/ekran-telefon-liste-tr.png" alt="Telefon: sohbet listesi" width="32%">
  <img src="docs/readme/ekran-telefon-oda-tr.png" alt="Telefon: oda" width="32%">
  <img src="docs/readme/ekran-telefon-acik-tr.png" alt="Telefon: açık tema" width="32%">
</p>
<p align="center"><sub>Ekran görüntüleri, uydurma örnek verilerle çalışan gerçek uygulamadan alındı (bkz. <a href="#geliştirme">Geliştirme</a>).</sub></p>

## Özellikler

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/readme/ozellik-acik.png">
  <img src="docs/readme/ozellik-koyu.png" alt="Uçtan uca şifreli · Alanlar ve keşif · Telefon ve bilgisayar · Kendini günceller" width="100%">
</picture>

- **Mesajlaşma:** yanıt, düzenleme, silme, iletme, tepkiler, sabit mesajlar, anketler, çıkartmalar ve çıkartma paketleri, okundu bilgisi, "yazıyor" göstergesi.
- **Fotoğraf ve video:** göndermeden önce fotoğrafı kırpıp döndürebilir, videoyu kesebilir, kaliteyi seçebilirsin.
- **Dosya ve klasör:** pencereye sürükle bırak ya da yapıştır. Klasörler tek bir ZIP olarak gider.
- **Kod (deneysel, kapalı gelir):** kod dosyalarını, ZIP'lerin içini ve GitHub depolarını uygulamada görüntüle.
- **Şifreleme:** varsayılan olarak açık; cihaz doğrulama (emoji karşılaştırma), çapraz imza, anahtar yedeği ve kurtarma.
- **Kişiler ve odalar:** özel mesajlar, davetler ve katılma istekleri, Kişiler paneli, engelleme ve şikâyet, yönetim (davet, çıkarma, yasaklama, yetki seviyeleri).
- **Alanlar ve keşif:** herhangi bir sunucunun oda dizinine göz at, katılmadan önce odayı önizle, alan aç ve yönet.
- **Bağlantılar:** `matrix.to` ve `matrix:` bağlantıları Android'de ve Linux'ta rubychat'te açılır.
- **Aramalar:** bire bir sesli arama; Element Call ile grup aramaları deneysel. Uygulama içi aramalar Windows'ta henüz yok.
- **Arama:** sohbetlerde ve cihazında tutulan mesajlarda ara.
- **Giriş:** şifre, OAuth (sunucunun hesap sayfası üzerinden yeni Matrix girişi) ya da giriş yapılmış başka bir cihazdan QR kodu.
- **Klavye:** Ctrl+Space ile oda paleti; isteğe bağlı Vim tarzı gezinme (Ctrl+H / Ctrl+L, j / k).
- **Görünüm:** koyu ve açık tema, beş vurgu rengi, ayarlanabilir yazı boyutu ve sohbet sıklığı. Açılıştaki manzara günün saatine göre değişir.

Matrix tarafında henüz eksik olanlar: [docs/MATRIX-EKSIKLER.md](docs/MATRIX-EKSIKLER.md).

## Geliştirme

Her şey Nix geliştirme kabuğunda çalışır: Android hedefli Rust, Node 22, JDK, Android SDK ve NDK, WebKitGTK ve `cargo tauri`.

```sh
nix develop -c npm install
nix develop -c npm run tauri dev        # masaüstü uygulaması
nix develop -c npm run check            # svelte-check
nix develop -c npm run apk              # Android APK (arm64)
nix develop -c ./flatpak/derle.sh       # Flatpak paketi
```

**Vitrin kipi.** `npm run dev` çalıştır, tarayıcıda `http://localhost:1420/?vitrin` adresini aç (İngilizce için `&dil=en`). Uygulama Rust arka ucu olmadan, uydurma verilerle çalışır; yukarıdaki ekran görüntüleri buradan alındı. `npm run vitrin` aynı kipi durağan bir web sayfası olarak derler: [projelerim](https://shuraimr.github.io/projelerim/) sitesindeki "Dene" düğmesi onu açar. Yayın derlemelerinde vitrin kipi yoktur.

Koda yeni misin? Dosyaların haritası [docs/HARITA.md](docs/HARITA.md)'de, mimari [docs/MIMARI.md](docs/MIMARI.md)'de. Kod yorumları İngilizce ve Türkçe.

## Lisans

Kod [AGPL-3.0-or-later](LICENSE) lisanslıdır. rubychat ve rubyyard adları, rakun maskot ve logolar AGPL kapsamında değildir, tüm hakları saklıdır (bkz. [docs/marka](docs/marka)).
