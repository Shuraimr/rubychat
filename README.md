<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/readme/header-light.png">
    <img src="docs/readme/header-dark.png" alt="rubychat: a chat app for Matrix, on your phone and your computer" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/Shuraimr/rubychat/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Shuraimr/rubychat?label=release&color=9DB4FF&labelColor=1E1E21"></a>
  <img alt="Platforms" src="https://img.shields.io/badge/platforms-Android%20%C2%B7%20Linux%20%C2%B7%20Windows-9DB4FF?labelColor=1E1E21">
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-AGPL--3.0--or--later-9DB4FF?labelColor=1E1E21"></a>
  <a href="https://matrix.org"><img alt="Matrix" src="https://img.shields.io/badge/protocol-Matrix-9DB4FF?labelColor=1E1E21"></a>
</p>

<p align="center"><b>English</b> · <a href="README.tr.md">Türkçe</a></p>

rubychat is a chat app for [Matrix](https://matrix.org), the open, decentralised messaging network. It runs on Android, Linux and Windows. Sign in with an account on any Matrix server and talk to people on any other server. Chats are end-to-end encrypted, and the keys never leave your device.

It is part of the [rubyyard](https://github.com/Shuraimr/rubyyard) family and is written with [Tauri 2](https://tauri.app), [matrix-rust-sdk](https://github.com/matrix-org/matrix-rust-sdk) and [Svelte 5](https://svelte.dev).

> rubychat is young and changes quickly. If you hit a rough edge, tell us in [Issues](https://github.com/Shuraimr/rubychat/issues).

## Download

| Platform | Package | Install |
|---|---|---|
| Android (arm64) | `rubychat-<version>.apk` | Open the file on your phone and allow installing from this source. |
| Windows 10/11 (x64) | `rubychat-<version>-x64-setup.exe` | Open the file. It is not signed yet, so Windows may say "Windows protected your PC": choose More info → Run anyway. |
| Linux, any distribution | Flatpak | `flatpak install --user https://shuraimr.github.io/rubychat/rubychat.flatpakref` |
| Fedora | dnf repository | `sudo curl -fsSLo /etc/yum.repos.d/rubychat.repo https://shuraimr.github.io/rubychat/rubychat.repo && sudo dnf install rubychat` |
| Ubuntu, Debian, Mint | apt repository | `sudo wget -qO /etc/apt/sources.list.d/rubychat.sources https://shuraimr.github.io/rubychat/rubychat.sources && sudo apt update && sudo apt install rubychat` |
| openSUSE | zypper repository | `sudo zypper addrepo https://shuraimr.github.io/rubychat/rubychat.repo && sudo zypper install rubychat` |
| Linux, without installing | `rubychat-<version>-x86_64.AppImage` | Make it executable and open it. |

All packages are on the [Releases](https://github.com/Shuraimr/rubychat/releases) page, each with its SHA-256. You only install once: when a new version is out, rubychat asks you, checks the file and installs the update itself. From the dnf, apt and zypper repositories it also comes with your normal system updates; the first time, dnf and zypper show the signing key, whose fingerprint is `2696 E929 389E 214B 89E9 9BFD 9E88 CAED 9C1C E866`. The .deb and .rpm files are on the release page too; if you installed one by hand, run the same command once and your next system update brings the new version. If you installed rubychat 0.1.1 or older from the Flatpak file, run this once: `flatpak remote-add --user --if-not-exists rubychat https://shuraimr.github.io/rubychat/rubychat.flatpakrepo && flatpak install --user --reinstall rubychat dev.rubyyard.rubychat`; your account and messages stay. The .deb and .rpm need Ubuntu 22.04, Debian 12, Fedora 36 or newer. Calls inside the app are not in the Windows version yet.

## Screenshots

<p align="center">
  <img src="docs/readme/screen-desktop-en.png" alt="Desktop: chat list, the Book Club room and the People panel" width="100%">
  <img src="docs/readme/screen-start-en.png" alt="Desktop: the start page with the raccoon at sunset" width="100%">
</p>
<p align="center">
  <img src="docs/readme/screen-phone-list-en.png" alt="Phone: chat list" width="32%">
  <img src="docs/readme/screen-phone-room-en.png" alt="Phone: a room" width="32%">
  <img src="docs/readme/screen-phone-light-en.png" alt="Phone: light theme" width="32%">
</p>
<p align="center"><sub>Screenshots are taken from the real app running with made-up demo data (see <a href="#development">Development</a>).</sub></p>

## Features

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/readme/features-light.png">
  <img src="docs/readme/features-dark.png" alt="End-to-end encrypted · Spaces and discovery · Phone and computer · Updates itself" width="100%">
</picture>

- **Messaging:** replies, edits, deletes, forwarding, reactions, pinned messages, polls, stickers and sticker packs, read receipts, typing notices.
- **Photos and video:** crop and rotate photos, trim videos and choose the quality before sending.
- **Files and folders:** drag them into the window or paste them. A folder is sent as one ZIP.
- **Code (experimental, off by default):** view code files, the contents of ZIPs and GitHub repositories in the app.
- **Encryption:** on by default, with device verification (emoji comparison), cross-signing and key backup or recovery.
- **People and rooms:** direct messages, invites and knock requests, a People panel, blocking and reporting, and moderation (invite, kick, ban, power levels).
- **Spaces and discovery:** browse room directories on any server, preview a room before joining, and create and manage spaces.
- **Links:** `matrix.to` and `matrix:` links open in rubychat on Android and Linux.
- **Calls:** one-to-one voice calls; group calls through Element Call are experimental. In-app calls are not on Windows yet.
- **Search:** search chats and the messages kept on your device.
- **Sign in:** password, OAuth (the newer Matrix login, through your server's account page) or with a QR code from another signed-in device.
- **Keyboard:** a room palette on Ctrl+Space and optional Vim-style navigation (Ctrl+H / Ctrl+L, j / k).
- **Look:** dark and light themes, five accent colours, adjustable text and chat density. The scenery on the start page follows the time of day.

What is still missing on the Matrix side is listed in [docs/MATRIX-EKSIKLER.md](docs/MATRIX-EKSIKLER.md) (Turkish).

## Development

Everything runs inside the Nix dev shell: Rust with the Android targets, Node 22, the JDK, the Android SDK and NDK, WebKitGTK and `cargo tauri`.

```sh
nix develop -c npm install
nix develop -c npm run tauri dev        # desktop app
nix develop -c npm run check            # svelte-check
nix develop -c npm run apk              # Android APK (arm64)
nix develop -c ./flatpak/derle.sh       # Flatpak bundle
```

**Demo mode.** `npm run dev`, then open `http://localhost:1420/?vitrin` in a browser (add `&dil=en` for English). The app runs without the Rust backend, using made-up data; the screenshots above come from it. `npm run vitrin` builds the same mode as a static web page: the "Dene" (try it) button on [projelerim](https://shuraimr.github.io/projelerim/) opens it. Release builds do not contain the demo mode.

New to the code? Start with [docs/HARITA.md](docs/HARITA.md), a map of the files and where things live. The architecture is described in [docs/MIMARI.md](docs/MIMARI.md). Both are in Turkish; code comments are in English and Turkish.

## License

The code is licensed under [AGPL-3.0-or-later](LICENSE). The rubychat and rubyyard names, the raccoon mascot and the logos are not covered by the AGPL; all rights reserved (see [docs/marka](docs/marka)).
