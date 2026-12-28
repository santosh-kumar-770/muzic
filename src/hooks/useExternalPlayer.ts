import { useCallback, useEffect, useRef, useState } from 'react';
import type { ExternalMediaSnapshot } from '../types';
import {
  MediaSessionPlugin,
  externalTrackKey,
  extrapolateExternalPosition,
  isAndroidNative,
  isSnapshotMeaningful,
} from '../lib/externalMedia';

export function useExternalPlayer(active: boolean) {
  const isNative = isAndroidNative();
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(
    isNative ? null : false
  );
  const [snapshot, setSnapshot] = useState<ExternalMediaSnapshot | null>(null);
  const [displayPosition, setDisplayPosition] = useState(0);
  const [lastTrackKey, setLastTrackKey] = useState('');
  const [error, setError] = useState<string | null>(null);

  const removeListenerRef = useRef<(() => Promise<void>) | null>(null);

  const checkPermission = useCallback(async () => {
    if (!isNative) {
      setPermissionGranted(false);
      return false;
    }
    try {
      const res = await MediaSessionPlugin.checkPermission();
      setPermissionGranted(Boolean(res.granted));
      return Boolean(res.granted);
    } catch {
      setPermissionGranted(false);
      return false;
    }
  }, [isNative]);

  const openPermissionSettings = useCallback(async () => {
    if (!isNative) return;
    try {
      await MediaSessionPlugin.openPermissionSettings();
    } catch {
      setError('Could not open Android Notification Access settings.');
    }
  }, [isNative]);

  const refresh = useCallback(async () => {
    if (!isNative) return;
    try {
      const granted = await checkPermission();
      if (!granted) {
        setSnapshot(null);
        return;
      }
      const next = await MediaSessionPlugin.getActiveMedia();
      if (isSnapshotMeaningful(next)) {
        setSnapshot(next);
        setDisplayPosition(extrapolateExternalPosition(next, Date.now()));
        const tk = externalTrackKey(next);
        if (tk !== lastTrackKey) setLastTrackKey(tk);
      } else {
        setSnapshot(null);
      }
      setError(null);
    } catch {
      setError('Unable to read active Android media sessions.');
    }
  }, [checkPermission, isNative, lastTrackKey]);

  // Listen when Live Lyrics mode is active on Android
  useEffect(() => {
    if (!isNative || !active) {
      if (removeListenerRef.current) {
        void removeListenerRef.current();
        removeListenerRef.current = null;
      }
      if (isNative) void MediaSessionPlugin.stopListening().catch(() => undefined);
      return;
    }

    let cancelled = false;

    const init = async () => {
      const granted = await checkPermission();
      if (cancelled || !granted) return;

      const handle = await MediaSessionPlugin.addListener('mediaChanged', (incoming) => {
        if (cancelled) return;
        if (isSnapshotMeaningful(incoming)) {
          setSnapshot((prev) => {
            // Preserve previously received artwork if native omitted it on a state-only tick
            const merged: ExternalMediaSnapshot = {
              ...incoming!,
              artworkUrl:
                incoming!.artworkUrl ||
                (prev && prev.artworkKey === incoming!.artworkKey ? prev.artworkUrl : undefined),
            };
            return merged;
          });
          setDisplayPosition(extrapolateExternalPosition(incoming, Date.now()));
          const tk = externalTrackKey(incoming);
          setLastTrackKey((prevKey) => (prevKey === tk ? prevKey : tk));
        } else {
          setSnapshot(null);
        }
      });

      if (cancelled) {
        void handle.remove();
        return;
      }
      removeListenerRef.current = handle.remove;
      await MediaSessionPlugin.startListening().catch(() => undefined);
    };

    void init();

    // Re-check permission and session when user returns from Spotify or Android Settings
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (removeListenerRef.current) {
        void removeListenerRef.current();
        removeListenerRef.current = null;
      }
      void MediaSessionPlugin.stopListening().catch(() => undefined);
    };
  }, [active, checkPermission, isNative, refresh]);

  // Smooth position extrapolation while playing (light 250ms tick)
  useEffect(() => {
    if (!active || !snapshot || snapshot.state !== 'playing') {
      setDisplayPosition(snapshot ? extrapolateExternalPosition(snapshot, Date.now()) : 0);
      return;
    }
    const id = window.setInterval(() => {
      setDisplayPosition(extrapolateExternalPosition(snapshot, Date.now()));
    }, 250);
    return () => window.clearInterval(id);
  }, [active, snapshot]);

  const sendControl = useCallback(
    async (action: 'play' | 'pause' | 'toggle' | 'next' | 'previous' | 'seek', positionSec?: number) => {
      if (!isNative) return false;
      try {
        const res = await MediaSessionPlugin.control({
          action,
          positionMs: typeof positionSec === 'number' ? Math.max(0, positionSec * 1000) : undefined,
        });
        if (action === 'seek' && typeof positionSec === 'number' && snapshot) {
          setSnapshot({ ...snapshot, position: positionSec, updatedAt: Date.now() });
          setDisplayPosition(positionSec);
        }
        return Boolean(res.ok);
      } catch {
        return false;
      }
    },
    [isNative, snapshot]
  );

  return {
    isNative,
    permissionGranted,
    snapshot,
    trackKey: lastTrackKey,
    displayPosition,
    error,
    checkPermission,
    openPermissionSettings,
    refresh,
    sendControl,
  };
}
