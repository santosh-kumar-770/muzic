# My Muzics — Windows Laptop + Android Phone (APK & Wi-Fi Sync)

**My Muzics** is built to run on both your **Windows laptop** and your **Android phone**, with real two-way **local Wi-Fi sync** (no cloud account required).

---

## 1. Start the Windows Wi-Fi Sync Hub

Double-click **`Start-MyMuzics-Hub.bat`** or run:

```bash
pnpm run sync
```

The hub automatically:
- Serves the web app at `http://localhost:4747` on your Windows laptop
- Detects your laptop's Wi-Fi LAN IP (for example `http://192.168.1.5:4747`)
- Indexes your `sync-data/music/` folder and Windows `Music` folder (plus any custom folder you add in the **Sync** tab)
- Streams audio files with HTTP byte-range (`206`) seeking directly to your Android phone
- Syncs playlists, likes, recently played, EQ presets, and **live playback handoff** in real time over Server-Sent Events (SSE)
- Receives local audio files uploaded from your Android phone into `sync-data/music/`

> **Windows Firewall tip:** The first time you run `pnpm run sync`, allow Node.js on **Private networks** so your phone can reach port `4747` on your home Wi-Fi.

---

## 2. Build & Install the Android `.apk`

Because JDK and Android Studio aren't installed on this PC, you have two ways to generate the `.apk`:

### Option A — Automatic Cloud Build via GitHub Actions (No Android Studio Needed)

1. Push this repository to a GitHub repo.
2. Open the **Actions** tab on GitHub → run **Build Android APK** (runs automatically on every push to `main`).
3. Download the **`MyMuzics-debug-apk`** artifact and install `app-debug.apk` on your Android phone.

### Option B — Local Build via Android Studio

When Android Studio / JDK 21 + Android SDK are installed:

```bash
pnpm run build
npx cap sync android
npx cap open android
```

Click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

> `capacitor.config.ts` and `android/app/src/main/AndroidManifest.xml` are configured with `cleartext` / `usesCleartextTraffic="true"` so the Android APK can connect directly to your Windows laptop's local `http://192.168.x.x:4747` Wi-Fi address.

---

## 3. Connect Your Phone to Your Laptop

1. Make sure both your **Windows laptop** and **Android phone** are on the **same Wi-Fi network**.
2. Start **`Start-MyMuzics-Hub.bat`** on Windows and note the **Phone WiFi** URL printed in the terminal (e.g. `http://192.168.1.5:4747`).
3. Open **My Muzics** on your Android phone → **Sync** tab.
4. Paste that `http://192.168.x.x:4747` address and tap **Connect**.
5. Playlists, likes, EQ, and playback handoff now sync automatically whenever both devices are on the same Wi-Fi.
