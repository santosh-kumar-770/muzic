package app.mymuzics.player;

import android.service.notification.NotificationListenerService;

/**
 * Required solely so Android grants access to MediaSessionManager.getActiveSessions(...).
 *
 * Privacy guarantee: This service intentionally does NOT override onNotificationPosted
 * or read, parse, log, transmit, or store any notification/message text.
 */
public class MediaSessionListenerService extends NotificationListenerService {
    @Override
    public void onListenerConnected() {
        super.onListenerConnected();
        MediaSessionPlugin instance = MediaSessionPlugin.getInstance();
        if (instance != null) {
            instance.onNotificationListenerReady();
        }
    }

    @Override
    public void onListenerDisconnected() {
        super.onListenerDisconnected();
        MediaSessionPlugin instance = MediaSessionPlugin.getInstance();
        if (instance != null) {
            instance.onNotificationListenerDisconnected();
        }
    }
}
