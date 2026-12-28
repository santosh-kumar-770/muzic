# My Muzics — Android APK, Live Lyrics & Windows LAN Sync Setup

## 1. Build & Install the Android APK

### Option A — GitHub Actions Cloud Build (No local Android Studio needed)
1. Push your changes to GitHub (`main` branch).
2. Open **Actions → Build Android APK** (runs `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm run build`, `npx cap sync android`, and `./gradlew assembleDebug`).
3. Download **`MyMuzics-debug-apk`** from **Artifacts**.
4. On your Android phone, unzip **`MyMuzics-debug-apk.zip`**, tap **`app-debug.apk`**, allow installation from unknown sources (*More details → Install anyway* if Play Protect warns), and open **My Muzics**.

### Option B — Local Build on Windows (requires JDK 21 + Android SDK)
```powershell
pnpm install --frozen-lockfile
pnpm run build
pnpm exec cap sync android
cd android
.\gradlew.bat assembleDebug
```
The output APK is created at `android\app\build\outputs\apk\debug\app-debug.apk`.

---

## 2. Enable Notification Access (for Live Lyrics)

1. Open **My Muzics** on your Android phone.
2. Tap **Live Lyrics** in the bottom navigation.
3. Tap **Open Android settings** to open Notification Access settings.
4. Enable **My Muzics Live Lyrics**.
5. Return to My Muzics and tap **I enabled it**.

**Privacy:** Android requires this permission solely so `MediaSessionManager.getActiveSessions(...)` can read the active player's metadata (title, artist, album, duration, position, artwork) and playback state. `MediaSessionListenerService` intentionally does not override `onNotificationPosted` and never reads notification or message text.

---

## 3. Pair Windows Laptop & Android Phone (Experimental LAN Sync)

1. On Windows, start the hub:
   ```powershell
   .\Start-MyMuzics-Hub.bat
   ```
   *(Or run `pnpm run sync` in PowerShell.)*
2. Allow Node.js on **Private networks** if Windows Firewall prompts.
3. Copy the **Phone WiFi** URL (for example `http://192.168.1.5:4747`) and the **6-digit Pairing Code** printed in the Windows terminal.
4. On your Android phone, go to **More → Wi-Fi Sync**, enter the URL and 6-digit code, and tap **Pair**.
5. After pairing, the phone stores an opaque bearer token (only its SHA-256 hash is stored on Windows in `sync-data\auth.json`).

> **LAN Security Note:** Pairing, CORS restrictions, upload validation, folder bounds, and atomic writes are implemented, but transport on home Wi-Fi uses plain HTTP (no TLS). Only use on a trusted private home network.

---

## 4. Testing Live Lyrics with Spotify + Another Player

1. Ensure Notification Access is enabled.
2. Start playing a track in **Spotify**.
3. Switch back to **My Muzics → Live Lyrics**.
   - Verify internal playback pauses automatically if it was running.
   - Verify track title, artist, artwork, app label (`Spotify`), and extrapolated timer appear.
   - Verify LRCLIB loads synced lyrics (or use **Fix match** / **Edit** / offset controls).
4. Pause Spotify and play a track in a **second Android player** (e.g. YouTube Music, VLC, or Poweramp).
5. Return to **My Muzics → Live Lyrics** and verify it switches to the new active playing session.

---

## 5. Manual Android Phone Test Checklist

- [ ] Install `app-debug.apk` (`versionCode 2`, `versionName 2.0.0-alpha`) cleanly
- [ ] Pinch-to-zoom is not blocked; buttons/tabs have comfortable touch targets
- [ ] Mobile bottom nav shows exactly 5 tabs: `Home | Live Lyrics | Library | Search | More`
- [ ] Notification Access onboarding clearly explains privacy; enabling it grants Live Lyrics
- [ ] Spotify session detected with title, artist, artwork, smooth timer, play/pause/prev/next/seek
- [ ] Switching to a second player (YouTube Music / VLC / Poweramp) updates Live Lyrics cleanly
- [ ] Entering Live Lyrics pauses My Library playback; starting My Library leaves Live Lyrics mode
- [ ] Demo samples appear only in **Home → Demo samples** and **Library → Samples**
- [ ] Import local MP3/FLAC file extracts metadata/duration/artwork; importing the same file twice skips duplicate
- [ ] Clearing **Storage & Backup → Clear cache** removes cached streams without deleting imported local files
- [ ] Deleting the currently playing track stops/repairs playback and removes dangling playlist/like/recent refs
- [ ] Backup export/restore v2 JSON restores playlists, likes, metadata, lyrics cache, and offsets
- [ ] Pairing with Windows Sync Hub rejects wrong codes, pairs with the 6-digit code, syncs playlists/likes/lyrics, streams hub audio with seeking, and does not create revision churn on no-op sync
- [ ] Verify plain HTTP to public non-LAN domains is blocked by `network_security_config.xml`
