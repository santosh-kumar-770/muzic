package app.mymuzics.player;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Base64;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.lang.ref.WeakReference;
import java.util.List;
import java.util.Set;

/**
 * Reads external Android MediaSession metadata and playback state for Live Lyrics.
 * Never reads notification/message text.
 */
@CapacitorPlugin(name = "MediaSession")
public class MediaSessionPlugin extends Plugin {
    private static WeakReference<MediaSessionPlugin> activeInstance = new WeakReference<>(null);

    private MediaSessionManager sessionManager;
    private MediaController activeController;
    private ComponentName listenerComponent;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private boolean listening = false;
    private String lastArtworkKey = "";
    private String lastArtworkDataUrl = null;
    private String lastEmittedTrackKey = "";

    static @Nullable MediaSessionPlugin getInstance() {
        return activeInstance.get();
    }

    private final MediaSessionManager.OnActiveSessionsChangedListener sessionsChangedListener =
            controllers -> attachBestController(controllers);

    private final MediaController.Callback controllerCallback = new MediaController.Callback() {
        @Override
        public void onPlaybackStateChanged(@Nullable PlaybackState state) {
            emitSnapshot(false);
        }

        @Override
        public void onMetadataChanged(@Nullable MediaMetadata metadata) {
            emitSnapshot(true);
        }

        @Override
        public void onSessionDestroyed() {
            detachController();
            refreshAndAttach();
        }
    };

    // Light heartbeat only while listening + playing so JS stays accurate after long playback
    private final Runnable syncHeartbeat = new Runnable() {
        @Override
        public void run() {
            if (!listening) return;
            if (activeController != null) {
                PlaybackState ps = activeController.getPlaybackState();
                if (ps != null && ps.getState() == PlaybackState.STATE_PLAYING) {
                    emitSnapshot(false);
                }
            } else {
                refreshAndAttach();
            }
            mainHandler.postDelayed(this, 4000);
        }
    };

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
        Context ctx = getContext();
        sessionManager = (MediaSessionManager) ctx.getSystemService(Context.MEDIA_SESSION_SERVICE);
        listenerComponent = new ComponentName(ctx, MediaSessionListenerService.class);
    }

    void onNotificationListenerReady() {
        if (listening) {
            mainHandler.post(this::refreshAndAttach);
        }
    }

    void onNotificationListenerDisconnected() {
        mainHandler.post(this::detachController);
    }

    private boolean isListenerEnabled() {
        Set<String> enabled = NotificationManagerCompat.getEnabledListenerPackages(getContext());
        return enabled.contains(getContext().getPackageName());
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", isListenerEnabled());
        call.resolve(ret);
    }

    @PluginMethod
    public void openPermissionSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open notification access settings", e);
        }
    }

    @PluginMethod
    public void getActiveMedia(PluginCall call) {
        if (!isListenerEnabled()) {
            call.resolve();
            return;
        }
        try {
            MediaController best = findBestController();
            if (best == null) {
                call.resolve();
                return;
            }
            JSObject snap = buildSnapshot(best, true);
            call.resolve(snap);
        } catch (SecurityException se) {
            call.reject("Notification listener permission required", se);
        }
    }

    @PluginMethod
    public void startListening(PluginCall call) {
        JSObject ret = new JSObject();
        if (!isListenerEnabled()) {
            ret.put("started", false);
            call.resolve(ret);
            return;
        }
        if (listening) {
            refreshAndAttach();
            ret.put("started", true);
            call.resolve(ret);
            return;
        }
        try {
            listening = true;
            sessionManager.addOnActiveSessionsChangedListener(
                    sessionsChangedListener,
                    listenerComponent,
                    mainHandler
            );
            refreshAndAttach();
            mainHandler.removeCallbacks(syncHeartbeat);
            mainHandler.postDelayed(syncHeartbeat, 4000);
            ret.put("started", true);
            call.resolve(ret);
        } catch (SecurityException se) {
            listening = false;
            ret.put("started", false);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void stopListening(PluginCall call) {
        listening = false;
        mainHandler.removeCallbacks(syncHeartbeat);
        try {
            if (sessionManager != null) {
                sessionManager.removeOnActiveSessionsChangedListener(sessionsChangedListener);
            }
        } catch (Exception ignored) {
        }
        detachController();
        call.resolve();
    }

    @PluginMethod
    public void control(PluginCall call) {
        JSObject ret = new JSObject();
        String action = call.getString("action", "");
        if (activeController == null) {
            try {
                activeController = findBestController();
            } catch (Exception ignored) {
            }
        }
        if (activeController == null) {
            ret.put("ok", false);
            call.resolve(ret);
            return;
        }
        MediaController.TransportControls tc = activeController.getTransportControls();
        PlaybackState ps = activeController.getPlaybackState();
        long actions = ps != null ? ps.getActions() : 0L;
        int state = ps != null ? ps.getState() : PlaybackState.STATE_NONE;

        switch (action) {
            case "play":
                tc.play();
                ret.put("ok", true);
                break;
            case "pause":
                tc.pause();
                ret.put("ok", true);
                break;
            case "toggle":
                if (state == PlaybackState.STATE_PLAYING || state == PlaybackState.STATE_BUFFERING) {
                    tc.pause();
                } else {
                    tc.play();
                }
                ret.put("ok", true);
                break;
            case "next":
                tc.skipToNext();
                ret.put("ok", true);
                break;
            case "previous":
                tc.skipToPrevious();
                ret.put("ok", true);
                break;
            case "seek":
                if ((actions & PlaybackState.ACTION_SEEK_TO) != 0) {
                    Double posMs = call.getDouble("positionMs", 0.0);
                    tc.seekTo(Math.max(0L, posMs != null ? posMs.longValue() : 0L));
                    ret.put("ok", true);
                } else {
                    ret.put("ok", false);
                }
                break;
            default:
                ret.put("ok", false);
        }
        call.resolve(ret);
    }

    private void refreshAndAttach() {
        try {
            List<MediaController> controllers = sessionManager.getActiveSessions(listenerComponent);
            attachBestController(controllers);
        } catch (SecurityException ignored) {
            detachController();
        }
    }

    @Nullable
    private MediaController findBestController() {
        List<MediaController> controllers = sessionManager.getActiveSessions(listenerComponent);
        return pickBestController(controllers);
    }

    /**
     * Selection policy:
     * 1. Exclude My Muzics' own media session.
     * 2. Prefer PLAYING / BUFFERING sessions with a title.
     * 3. Next prefer PAUSED sessions with a title.
     * 4. Otherwise first remaining session with a title.
     */
    @Nullable
    private MediaController pickBestController(@Nullable List<MediaController> controllers) {
        if (controllers == null || controllers.isEmpty()) return null;
        String ownPkg = getContext().getPackageName();

        MediaController playing = null;
        MediaController paused = null;
        MediaController other = null;

        for (MediaController mc : controllers) {
            if (mc == null || ownPkg.equals(mc.getPackageName())) continue;
            MediaMetadata md = mc.getMetadata();
            String title = md != null ? safeString(md.getString(MediaMetadata.METADATA_KEY_TITLE)) : "";
            if (title.isEmpty()) continue;

            PlaybackState ps = mc.getPlaybackState();
            int st = ps != null ? ps.getState() : PlaybackState.STATE_NONE;

            if (st == PlaybackState.STATE_PLAYING || st == PlaybackState.STATE_BUFFERING) {
                if (playing == null) playing = mc;
            } else if (st == PlaybackState.STATE_PAUSED) {
                if (paused == null) paused = mc;
            } else {
                if (other == null) other = mc;
            }
        }

        if (playing != null) return playing;
        if (paused != null) return paused;
        return other;
    }

    private void attachBestController(@Nullable List<MediaController> controllers) {
        MediaController best = pickBestController(controllers);
        if (best == null) {
            detachController();
            notifyListeners("mediaChanged", new JSObject().put("state", "none"));
            return;
        }
        String samePkg = activeController != null ? activeController.getPackageName() : "";
        if (!samePkg.equals(best.getPackageName()) || activeController == null) {
            detachController();
            activeController = best;
            activeController.registerCallback(controllerCallback, mainHandler);
        }
        emitSnapshot(false);
    }

    private void detachController() {
        if (activeController != null) {
            try {
                activeController.unregisterCallback(controllerCallback);
            } catch (Exception ignored) {
            }
            activeController = null;
        }
    }

    private void emitSnapshot(boolean forceArtwork) {
        if (activeController == null) {
            notifyListeners("mediaChanged", new JSObject().put("state", "none"));
            return;
        }
        JSObject snap = buildSnapshot(activeController, forceArtwork);
        notifyListeners("mediaChanged", snap);
    }

    private JSObject buildSnapshot(@NonNull MediaController controller, boolean forceArtwork) {
        JSObject out = new JSObject();
        String pkg = controller.getPackageName();
        out.put("packageName", pkg);
        out.put("appLabel", resolveAppLabel(pkg));

        MediaMetadata md = controller.getMetadata();
        String title = md != null ? safeString(md.getString(MediaMetadata.METADATA_KEY_TITLE)) : "";
        String artist = md != null ? safeString(md.getString(MediaMetadata.METADATA_KEY_ARTIST)) : "";
        if (artist.isEmpty() && md != null) {
            artist = safeString(md.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST));
        }
        String album = md != null ? safeString(md.getString(MediaMetadata.METADATA_KEY_ALBUM)) : "";
        long durationMs = md != null ? md.getLong(MediaMetadata.METADATA_KEY_DURATION) : 0L;

        out.put("title", title);
        out.put("artist", artist);
        out.put("album", album);
        out.put("duration", durationMs > 0 ? durationMs / 1000.0 : 0.0);

        PlaybackState ps = controller.getPlaybackState();
        String stateStr = "none";
        double posSec = 0.0;
        double speed = 1.0;
        long actions = 0L;

        if (ps != null) {
            actions = ps.getActions();
            speed = ps.getPlaybackSpeed() > 0 ? ps.getPlaybackSpeed() : 1.0;
            int st = ps.getState();
            if (st == PlaybackState.STATE_PLAYING) stateStr = "playing";
            else if (st == PlaybackState.STATE_PAUSED) stateStr = "paused";
            else if (st == PlaybackState.STATE_BUFFERING || st == PlaybackState.STATE_CONNECTING) stateStr = "buffering";
            else if (st == PlaybackState.STATE_STOPPED) stateStr = "stopped";

            long rawPos = ps.getPosition();
            if (rawPos >= 0) {
                if (st == PlaybackState.STATE_PLAYING && ps.getLastPositionUpdateTime() > 0) {
                    long elapsed = Math.max(0L, SystemClock.elapsedRealtime() - ps.getLastPositionUpdateTime());
                    rawPos += (long) (elapsed * speed);
                }
                if (durationMs > 0 && rawPos > durationMs) rawPos = durationMs;
                posSec = rawPos / 1000.0;
            }
        }

        out.put("state", stateStr);
        out.put("position", posSec);
        out.put("playbackSpeed", speed);
        out.put("updatedAt", System.currentTimeMillis());

        out.put("canPlayPause", (actions & (PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE)) != 0 || ps != null);
        out.put("canNext", (actions & PlaybackState.ACTION_SKIP_TO_NEXT) != 0);
        out.put("canPrevious", (actions & PlaybackState.ACTION_SKIP_TO_PREVIOUS) != 0);
        out.put("canSeek", (actions & PlaybackState.ACTION_SEEK_TO) != 0);

        // Fetch and base64-encode artwork ONLY once per track change to keep updates lightweight
        String trackKey = pkg + "::" + artist + "::" + title;
        out.put("artworkKey", trackKey);
        if (forceArtwork || !trackKey.equals(lastEmittedTrackKey)) {
            lastEmittedTrackKey = trackKey;
            if (md != null) {
                Bitmap bmp = md.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART);
                if (bmp == null) bmp = md.getBitmap(MediaMetadata.METADATA_KEY_ART);
                if (bmp != null) {
                    lastArtworkKey = trackKey;
                    lastArtworkDataUrl = encodeBitmapThumbnail(bmp);
                } else {
                    lastArtworkKey = trackKey;
                    lastArtworkDataUrl = null;
                }
            }
        }
        if (trackKey.equals(lastArtworkKey) && lastArtworkDataUrl != null) {
            out.put("artworkUrl", lastArtworkDataUrl);
        }

        return out;
    }

    @Nullable
    private String encodeBitmapThumbnail(Bitmap source) {
        try {
            int maxDim = 256;
            int w = source.getWidth();
            int h = source.getHeight();
            if (w <= 0 || h <= 0) return null;
            float scale = Math.min(1f, (float) maxDim / Math.max(w, h));
            int nw = Math.max(1, Math.round(w * scale));
            int nh = Math.max(1, Math.round(h * scale));
            Bitmap scaled = Bitmap.createScaledBitmap(source, nw, nh, true);
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            scaled.compress(Bitmap.CompressFormat.JPEG, 78, baos);
            if (scaled != source) scaled.recycle();
            return "data:image/jpeg;base64," + Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return null;
        }
    }

    private String resolveAppLabel(String packageName) {
        try {
            PackageManager pm = getContext().getPackageManager();
            ApplicationInfo info = pm.getApplicationInfo(packageName, 0);
            CharSequence label = pm.getApplicationLabel(info);
            return label != null ? label.toString() : packageName;
        } catch (Exception e) {
            return packageName;
        }
    }

    private static String safeString(@Nullable String s) {
        return s == null ? "" : s.trim();
    }

    @Override
    protected void handleOnDestroy() {
        listening = false;
        mainHandler.removeCallbacks(syncHeartbeat);
        detachController();
        super.handleOnDestroy();
    }
}
