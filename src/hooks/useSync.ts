import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CachedLyricsEntry,
  ConnectedDevice,
  EqState,
  HandoffPayload,
  HubStatus,
  Playlist,
  SyncConfig,
  Track,
} from '../types';
import {
  addHubMusicFolder,
  connectSyncEvents,
  hydrateHubTracks,
  loadSyncConfig,
  normalizeHubUrl,
  pairWithHub,
  pingHub,
  pushAndPullSync,
  rescanHubMedia,
  saveSyncConfig,
  sendPlaybackHandoff,
  uploadAudioBlobToHub,
} from '../lib/syncClient';
import { getAudioBlob } from '../lib/storage';

interface UseSyncParams {
  playlists: Playlist[];
  deletedPlaylistsRef: React.MutableRefObject<Record<string, number>>;
  likedIds: string[];
  deletedLikesRef: React.MutableRefObject<Record<string, number>>;
  recentIds: string[];
  userTracks: Track[];
  lyricsCache: Record<string, CachedLyricsEntry>;
  eq: EqState;
  eqUpdatedAtRef: React.MutableRefObject<number>;
  onApplyRemoteState: (state: {
    playlists: Playlist[];
    deletedPlaylistIds?: Record<string, number>;
    likedIds: string[];
    deletedLikedIds?: Record<string, number>;
    recentIds: string[];
    tracks: Track[];
    lyricsCache?: Record<string, CachedLyricsEntry>;
    eq?: EqState | null;
  }) => void;
  showToast: (msg: string) => void;
}

export function useSync(params: UseSyncParams) {
  const [config, setConfig] = useState<SyncConfig>(() => loadSyncConfig());
  const [hubStatus, setHubStatus] = useState<HubStatus | null>(null);
  const [connected, setConnected] = useState(false);
  const [needsPairing, setNeedsPairing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [connectedDevices, setConnectedDevices] = useState<ConnectedDevice[]>([]);
  const [hubTracks, setHubTracks] = useState<Track[]>([]);
  const [pendingHandoff, setPendingHandoff] = useState<HandoffPayload | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const applyingRemoteRef = useRef(false);

  useEffect(() => {
    saveSyncConfig(config);
  }, [config]);

  const performSync = useCallback(
    async (hubUrlOverride?: string, tokenOverride?: string, silent = false) => {
      const targetUrl = normalizeHubUrl(hubUrlOverride ?? config.hubUrl);
      const token = tokenOverride ?? config.authToken;
      if (!targetUrl) return;

      if (hubUrlOverride && targetUrl !== config.hubUrl) {
        setConfig((prev) => ({ ...prev, hubUrl: targetUrl }));
      }

      setSyncing(true);
      try {
        const status = await pingHub(targetUrl, token);
        setHubStatus(status);
        if (!status.authenticated) {
          setConnected(false);
          setNeedsPairing(true);
          if (!silent) params.showToast('Enter the 6-digit pairing code from the Windows Hub');
          return;
        }
        setNeedsPairing(false);
        setConnectedDevices(status.connectedDevices || []);

        const res = await pushAndPullSync(targetUrl, token, {
          deviceId: config.deviceId,
          deviceName: config.deviceName,
          updatedAt: Date.now(),
          playlists: params.playlists,
          deletedPlaylistIds: params.deletedPlaylistsRef.current,
          likedIds: params.likedIds,
          deletedLikedIds: params.deletedLikesRef.current,
          recentIds: params.recentIds,
          tracks: params.userTracks.filter((t) => t.origin === 'stream'),
          lyricsCache: params.lyricsCache,
          eq: params.eq,
          eqUpdatedAt: params.eqUpdatedAtRef.current,
        });

        applyingRemoteRef.current = true;
        params.onApplyRemoteState({
          playlists: res.playlists,
          deletedPlaylistIds: res.deletedPlaylistIds,
          likedIds: res.likedIds,
          deletedLikedIds: res.deletedLikedIds,
          recentIds: res.recentIds,
          tracks: res.tracks,
          lyricsCache: res.lyricsCache,
          eq: res.eq,
        });
        setHubTracks(hydrateHubTracks(res.hubTracks || [], targetUrl, token));
        setConnected(true);
        setConfig((prev) => ({
          ...prev,
          hubUrl: targetUrl,
          authToken: token,
          lastSyncedAt: Date.now(),
          lastRevision: res.revision,
        }));
        if (!silent) params.showToast(res.changed ? 'Synced changes' : 'Already up to date');
        window.setTimeout(() => {
          applyingRemoteRef.current = false;
        }, 250);
      } catch (err) {
        setConnected(false);
        if ((err as Error).message === 'AUTH_REQUIRED') {
          setNeedsPairing(true);
          if (!silent) params.showToast('Pairing token expired or invalid');
        } else if (!silent) {
          params.showToast('Could not reach Windows Sync Hub');
        }
      } finally {
        setSyncing(false);
      }
    },
    [config.authToken, config.deviceId, config.deviceName, config.hubUrl, params]
  );

  const pair = useCallback(
    async (hubUrlInput: string, pairingCode: string) => {
      const targetUrl = normalizeHubUrl(hubUrlInput);
      if (!targetUrl || !pairingCode.trim()) return false;
      setSyncing(true);
      try {
        const result = await pairWithHub(targetUrl, pairingCode);
        setConfig((prev) => ({ ...prev, hubUrl: targetUrl, authToken: result.token }));
        setNeedsPairing(false);
        params.showToast('Paired with Windows Sync Hub');
        await performSync(targetUrl, result.token, true);
        return true;
      } catch (err) {
        params.showToast(err instanceof Error ? err.message : 'Pairing failed');
        return false;
      } finally {
        setSyncing(false);
      }
    },
    [params, performSync]
  );

  const unpair = useCallback(() => {
    setConfig((prev) => ({ ...prev, authToken: '' }));
    setConnected(false);
    setNeedsPairing(true);
    setHubTracks([]);
    setConnectedDevices([]);
    params.showToast('Disconnected pairing token from this device');
  }, [params]);

  // Authenticated SSE events
  useEffect(() => {
    if (!config.hubUrl || !config.authToken) return;
    return connectSyncEvents(config, {
      onOpen: () => {
        setConnected(true);
        setNeedsPairing(false);
        void performSync(undefined, undefined, true);
      },
      onError: () => setConnected(false),
      onDevices: (devices) => setConnectedDevices(devices),
      onStateUpdated: (meta) => {
        if (meta.fromDeviceId !== config.deviceId && meta.revision > (config.lastRevision || 0)) {
          void performSync(undefined, undefined, true);
        }
      },
      onMediaUpdated: () => void performSync(undefined, undefined, true),
      onHandoff: (payload) => {
        if (payload.fromDeviceId !== config.deviceId) {
          setPendingHandoff(payload);
          params.showToast(`Handoff from ${payload.fromDeviceName}`);
        }
      },
    });
  }, [config.hubUrl, config.authToken, config.deviceId, config.deviceName, config.platform]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-sync debounced on real changes
  useEffect(() => {
    if (!connected || !config.autoSync || applyingRemoteRef.current) return;
    const t = window.setTimeout(() => {
      void performSync(undefined, undefined, true);
    }, 1000);
    return () => window.clearTimeout(t);
  }, [params.playlists, params.likedIds, params.recentIds, params.eq]); // eslint-disable-line react-hooks/exhaustive-deps

  const sendHandoff = useCallback(
    async (track: Track, position: number, isPlaying: boolean) => {
      if (!connected || !config.authToken) return;
      try {
        await sendPlaybackHandoff(config.hubUrl, config.authToken, {
          trackId: track.id,
          track,
          position,
          isPlaying,
          fromDeviceId: config.deviceId,
          fromDeviceName: config.deviceName,
        });
        params.showToast('Sent playback to other devices');
      } catch {
        params.showToast('Could not send handoff');
      }
    },
    [config.authToken, config.deviceId, config.deviceName, config.hubUrl, connected, params]
  );

  const uploadLocalTrack = useCallback(
    async (track: Track) => {
      if (!config.authToken) return;
      setUploadingId(track.id);
      try {
        const blob = await getAudioBlob(track.blobStore || 'local', track.blobKey || track.id);
        if (!blob) throw new Error('Audio file missing locally');
        const ext = (track.format || 'mp3').toLowerCase();
        const filename = track.filename || `${track.artist} - ${track.title}.${ext}`;
        await uploadAudioBlobToHub(config.hubUrl, config.authToken, filename, blob);
        params.showToast(`Sent "${track.title}" to Windows Hub`);
        await performSync(undefined, undefined, true);
      } catch (err) {
        params.showToast(err instanceof Error ? err.message : 'Upload failed');
      } finally {
        setUploadingId(null);
      }
    },
    [config.authToken, config.hubUrl, params, performSync]
  );

  const rescanHub = useCallback(async () => {
    if (!config.authToken) return;
    try {
      const tracks = await rescanHubMedia(config.hubUrl, config.authToken);
      setHubTracks(tracks);
      const status = await pingHub(config.hubUrl, config.authToken);
      setHubStatus(status);
      params.showToast(`Indexed ${tracks.length} files on Windows Hub`);
    } catch {
      params.showToast('Rescan failed');
    }
  }, [config.authToken, config.hubUrl, params]);

  const addHubFolder = useCallback(
    async (folderPath: string) => {
      if (!config.authToken) return;
      try {
        const res = await addHubMusicFolder(config.hubUrl, config.authToken, folderPath);
        const status = await pingHub(config.hubUrl, config.authToken);
        setHubStatus(status);
        await performSync(undefined, undefined, true);
        params.showToast(`Added folder (${res.count} total files)`);
      } catch (err) {
        params.showToast(err instanceof Error ? err.message : 'Failed to add folder');
      }
    },
    [config.authToken, config.hubUrl, params, performSync]
  );

  return {
    config,
    setConfig,
    hubStatus,
    connected,
    needsPairing,
    syncing,
    connectedDevices,
    hubTracks,
    pendingHandoff,
    setPendingHandoff,
    uploadingId,
    performSync,
    pair,
    unpair,
    sendHandoff,
    uploadLocalTrack,
    rescanHub,
    addHubFolder,
  };
}
