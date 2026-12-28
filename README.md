# My Muzics

A **lyrics-first** music companion and personal player built with **React + TypeScript + Tailwind + Capacitor Android**, paired with an **experimental Windows LAN sync hub**.

## Two Playback Modes (Mutually Exclusive)

1. **Live Lyrics (Primary — Android APK):** Follows music playing in **Spotify** or other Android media apps via Android `MediaSessionManager` and shows synced lyrics automatically. Entering Live Lyrics pauses internal My Muzics playback.
2. **My Library (Internal Player):** Plays your own imported local audio files (MP3, FLAC, WAV, OGG, M4A), cached remote streams, Audius/iTunes streams, or files hosted by your Windows LAN Sync Hub.

Demo synth tracks are separated under **Demo samples (for testing)** and generated lazily only when played.

## Navigation

- **Mobile (5 tabs):** `Home` · `Live Lyrics` · `Library` · `Search` · `More`
- **Under More:** Wi-Fi Sync (Experimental LAN), Equalizer, Appearance & Glass, Streaming Sources, Storage & Backup, Settings & Privacy.
- **Desktop:** Floating Liquid Glass sidebar with direct section links, optional live lyrics side-pane, and **Mini Island** (`Ctrl+Shift+M`).

## Quick Start (Windows PowerShell)

```powershell
pnpm install --frozen-lockfile
pnpm test
pnpm run build
pnpm run sync
```

## Privacy & Disclosures

- **Notification Access (Android):** Used only for `MediaSessionManager.getActiveSessions(...)` metadata (title, artist, album, duration, position, artwork). Notification and message text are never read, logged, or stored.
- **LRCLIB:** Track title, artist, album, and duration are sent directly to `https://lrclib.net` over HTTPS. Prototype LRCLIB availability does not by itself settle commercial lyrics licensing.
- **Audius / iTunes:** Queries are sent directly over HTTPS only when you search.
- **LAN Sync Hub (Experimental):** Requires a 6-digit pairing code exchanged for a hashed bearer token, restricts CORS, validates uploads/folders, and uses atomic writes. **Uses plain HTTP on your local Wi-Fi (no TLS)** — use only on a trusted private home network.

## Known Limitations

- Internal My Library background playback inside Android runs in the WebView. Reliable screen-off background playback requires a native foreground media service (not yet implemented).
- Live Lyrics external detection requires the Android APK (not supported in desktop browsers).
- LAN sync cleartext exception in `android\app\src\main\res\xml\network_security_config.xml` explicitly lists `localhost`, `127.0.0.1`, `10.0.2.2`, `*.local`, and `192.168.1.5`. Update it (or use HTTPS) if your router assigns a different laptop IP.

See [ANDROID_SETUP.md](ANDROID_SETUP.md) for APK build, notification-access setup, sync pairing, and the manual Android test checklist.
