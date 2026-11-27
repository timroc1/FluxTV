# FluxTV

Modern TiviMate-style IPTV player for **Windows Desktop** and **Android (Phone, Tablet & Android TV)**.

## Features
- **Home Screen with Top NBA Live Channels:** Automatically surfaces NBA TV, NBA League Pass, NBA team feeds, and national NBA networks (ESPN, TNT, ABC) with live status, EPG progress bars, quality badges, and one-click fullscreen playback.
- **Live TV & EPG Program Guide:** Instant mini-preview, full-screen floating HUD with Play/Pause/Stop, channel surfing, favorites, and XMLTV EPG guide.
- **Movies & Series (VOD):** Fast search, Seasons & Episodes explorer (Xtream Codes, M3U, and Demo), release schedules, and resume playback.
- **QR Code Phone Pairing:** Scan a local QR code to send M3U or Xtream Codes playlists straight from your phone.
- **Windows Audio/Video Engine:** Bundled FFmpeg local transcoding proxy for AC-3 / E-AC-3 / DTS / MKV streams, interactive seekbar, and ±50ms audio sync controls.
- **Android Landscape & Touch/D-Pad Support:** Locked landscape orientation with responsive layouts for phones, tablets, and Android TV remotes.

## Downloads
Download the latest **Windows Installer (`FluxTV Setup *.exe`)**, **Windows Portable (`FluxTV *.exe`)**, and **Android APK (`FluxTV-Android.apk`)** from the [Releases](../../releases) page.

## Development

### Windows Desktop (`windows/`)
```bash
cd windows
npm install
npm test
npm run start
```

### Android (`app/`)
```bash
./gradlew :app:testDebugUnitTest :app:assembleDebug
```

## Automated Releases & Code Signing
Pushing a version tag (e.g. `git tag v1.0.0 && git push origin v1.0.0`) automatically builds both the Windows `.exe` installer/portable and the Android `.apk` via GitHub Actions and publishes them to **GitHub Releases**.

To enable trusted Windows code signing in CI (removing Windows SmartScreen warnings for all users), add `CSC_LINK` (base64 `.pfx` certificate) and `CSC_KEY_PASSWORD` to your repository's **Settings → Secrets and variables → Actions**.
