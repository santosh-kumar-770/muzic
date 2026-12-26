import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Disc3,
  Home,
  Library,
  Minimize2,
  PanelRightOpen,
  Search,
  SlidersHorizontal,
  Upload,
  Wifi,
} from 'lucide-react';
import type {
  AppSettings,
  BackupPayload,
  ConnectedDevice,
  EqState,
  HandoffPayload,
  HubStatus,
  NavTab,
  Playlist,
  RepeatMode,
  SleepTimerState,
  SyncConfig,
  Track,
} from './types';
import {
  clearAllAudioBlobs,
  deleteAudioBlob,
  getAudioBlob,
  getStoredBlobsSize,
  localStore,
  saveAudioBlob,
} from './lib/storage';
import { getStarterTracks, getSynthTrackAudioUrl } from './lib/synthTracks';
import { audioEngine } from './lib/audioEngine';
import { detectAudioFormat, parseAudioFilename } from './lib/format';
import { fetchSyncedLyrics } from './lib/musicProvider';
import {
  addHubMusicFolder,
  connectSyncEvents,
  hydrateHubTracks,
  loadSyncConfig,
  normalizeHubUrl,
  pingHub,
  pushAndPullSync,
  rescanHubMedia,
  saveSyncConfig,
  sendPlaybackHandoff,
  uploadAudioBlobToHub,
} from './lib/syncClient';
import { HomeView } from './components/HomeView';
import { SearchView } from './components/SearchView';
import { LibraryView } from './components/LibraryView';
import { SyncView } from './components/SyncView';
import { EqualizerView } from './components/EqualizerView';
import { MiniPlayer } from './components/MiniPlayer';
import { NowPlayingSheet } from './components/NowPlayingSheet';
import { PlaylistPickerModal } from './components/PlaylistPickerModal';
import { DynamicIsland } from './components/DynamicIsland';
import { DesktopLyricsPane } from './components/DesktopLyricsPane';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'sync', label: 'Sync', icon: Wifi },
  { id: 'equalizer', label: 'Audio', icon: SlidersHorizontal },
];

export function App() {
  const starterTracks = useMemo(() => getStarterTracks(), []);

  const [tab, setTab] = useState<NavTab>('home');
  const [userTracks, setUserTracks] = useState<Track[]>(() => localStore.loadUserTracks());
  const [playlists, setPlaylists] = useState<Playlist[]>(() => localStore.loadPlaylists());
  const [likedIds, setLikedIds] = useState<string[]>(() => localStore.loadLikedIds());
  const [recentIds, setRecentIds] = useState<string[]>(() => localStore.loadRecentIds());
  const [eq, setEq] = useState<EqState>(() => localStore.loadEq());
  const [settings, setSettings] = useState<AppSettings>(() => localStore.loadSettings());

  const [queue, setQueue] = useState<Track[]>(starterTracks);
  const [queueIndex, setQueueIndex] = useState<number>(0);
  const [currentTrack, setCurrentTrack] = useState<Track | null>(starterTracks[0] || null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(starterTracks[0]?.duration || 0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('all');
  const [playbackRate, setPlaybackRate] = useState(settings.defaultSpeed || 1);
  const [sleepTimer, setSleepTimer] = useState<SleepTimerState>({
    mode: 'off',
    endsAt: null,
  });

  const [sheetOpen, setSheetOpen] = useState(false);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const [cachingId, setCachingId] = useState<string | null>(null);
  const [storageInfo, setStorageInfo] = useState({ count: 0, bytes: 0 });
  const [lyricsMap, setLyricsMap] = useState<Record<string, string>>({});
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [miniDeckMode, setMiniDeckMode] = useState(false);

  // LAN Wi-Fi Sync state
  const [syncConfig, setSyncConfig] = useState<SyncConfig>(() => loadSyncConfig());
  const [hubStatus, setHubStatus] = useState<HubStatus | null>(null);
  const [syncConnected, setSyncConnected] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [connectedDevices, setConnectedDevices] = useState<ConnectedDevice[]>([]);
  const [hubTracks, setHubTracks] = useState<Track[]>([]);
  const [pendingHandoff, setPendingHandoff] = useState<HandoffPayload | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const deletedPlaylistsRef = useRef<Record<string, number>>({});
  const deletedLikesRef = useRef<Record<string, number>>({});
  const eqUpdatedAtRef = useRef<number>(0);
  const applyingRemoteSyncRef = useRef<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const allTracks = useMemo(() => {
    const userIds = new Set(userTracks.map((t) => t.id));
    const uniqueHub = hubTracks.filter((t) => !userIds.has(t.id));
    return [...userTracks, ...uniqueHub, ...starterTracks];
  }, [userTracks, hubTracks, starterTracks]);

  const localOnlyTracks = useMemo(
    () => userTracks.filter((t) => t.source === 'local' || t.source === 'cached'),
    [userTracks]
  );

  const recentTracks = useMemo(
    () =>
      recentIds
        .map((id) => allTracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t)),
    [recentIds, allTracks]
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const refreshStorage = useCallback(async () => {
    const info = await getStoredBlobsSize();
    setStorageInfo(info);
  }, []);

  useEffect(() => {
    void refreshStorage();
  }, [refreshStorage]);

  useEffect(() => localStore.saveUserTracks(userTracks), [userTracks]);
  useEffect(() => localStore.savePlaylists(playlists), [playlists]);
  useEffect(() => localStore.saveLikedIds(likedIds), [likedIds]);
  useEffect(() => localStore.saveRecentIds(recentIds), [recentIds]);
  useEffect(() => {
    localStore.saveEq(eq);
    audioEngine.applyEq(eq);
    if (!applyingRemoteSyncRef.current) eqUpdatedAtRef.current = Date.now();
  }, [eq]);
  useEffect(() => localStore.saveSettings(settings), [settings]);
  useEffect(() => saveSyncConfig(syncConfig), [syncConfig]);

  useEffect(() => {
    audioEngine.setVolume(muted ? 0 : volume);
  }, [volume, muted]);

  useEffect(() => {
    audioEngine.setPlaybackRate(playbackRate);
  }, [playbackRate]);

  // Resolve playable audio URL for a track
  const resolveTrackUrl = useCallback(async (track: Track): Promise<{ url: string; isLocalOrBlob: boolean } | null> => {
    if (track.synthPresetId) {
      const url = getSynthTrackAudioUrl(track.synthPresetId);
      return url ? { url, isLocalOrBlob: true } : null;
    }
    if (track.source === 'local' || track.source === 'cached') {
      const blob = await getAudioBlob(track.id);
      if (blob) {
        if (activeBlobUrlRef.current) {
          URL.revokeObjectURL(activeBlobUrlRef.current);
        }
        const url = URL.createObjectURL(blob);
        activeBlobUrlRef.current = url;
        return { url, isLocalOrBlob: true };
      }
    }
    if (track.audioUrl) {
      return { url: track.audioUrl, isLocalOrBlob: false };
    }
    return null;
  }, []);

  const pushRecent = useCallback((id: string) => {
    setRecentIds((prev) => [id, ...prev.filter((x) => x !== id)].slice(0, 12));
  }, []);

  const startTrack = useCallback(
    async (track: Track, newQueue?: Track[]) => {
      if (newQueue) {
        setQueue(newQueue);
        const idx = newQueue.findIndex((t) => t.id === track.id);
        setQueueIndex(idx >= 0 ? idx : 0);
      } else {
        const idx = queue.findIndex((t) => t.id === track.id);
        if (idx >= 0) {
          setQueueIndex(idx);
        } else {
          setQueue((prev) => [track, ...prev]);
          setQueueIndex(0);
        }
      }

      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(track.duration || 0);
      pushRecent(track.id);

      const resolved = await resolveTrackUrl(track);
      if (!resolved) {
        showToast('No playable audio source found for this track');
        return;
      }

      try {
        await audioEngine.loadAndPlay(resolved.url, resolved.isLocalOrBlob, track);
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
        showToast('Playback was blocked or stream failed to load');
      }
    },
    [pushRecent, queue, resolveTrackUrl, showToast]
  );

  const handleTogglePlay = useCallback(async () => {
    if (!currentTrack) return;
    if (isPlaying) {
      audioEngine.pause();
      setIsPlaying(false);
      return;
    }

    const el = audioEngine.element;
    if (!el.src) {
      await startTrack(currentTrack);
      return;
    }

    try {
      await audioEngine.play();
      setIsPlaying(true);
    } catch {
      await startTrack(currentTrack);
    }
  }, [currentTrack, isPlaying, startTrack]);

  const handleNext = useCallback(() => {
    if (queue.length === 0) return;
    if (shuffle && queue.length > 1) {
      let nextIdx = queueIndex;
      while (nextIdx === queueIndex) {
        nextIdx = Math.floor(Math.random() * queue.length);
      }
      void startTrack(queue[nextIdx]);
      return;
    }
    const nextIdx = queueIndex + 1;
    if (nextIdx >= queue.length) {
      if (repeat === 'all') {
        void startTrack(queue[0]);
      } else {
        audioEngine.pause();
        setIsPlaying(false);
      }
    } else {
      void startTrack(queue[nextIdx]);
    }
  }, [queue, queueIndex, repeat, shuffle, startTrack]);

  const handlePrev = useCallback(() => {
    if (queue.length === 0) return;
    if (currentTime > 3) {
      audioEngine.seek(0);
      setCurrentTime(0);
      return;
    }
    const prevIdx = queueIndex - 1 < 0 ? queue.length - 1 : queueIndex - 1;
    void startTrack(queue[prevIdx]);
  }, [currentTime, queue, queueIndex, startTrack]);

  const handlePlayRow = useCallback(
    (track: Track, list?: Track[]) => {
      if (currentTrack?.id === track.id) {
        void handleTogglePlay();
      } else {
        void startTrack(track, list);
      }
    },
    [currentTrack?.id, handleTogglePlay, startTrack]
  );

  const handleShuffleAll = useCallback(
    (list: Track[]) => {
      if (list.length === 0) return;
      const copy = [...list];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      setShuffle(true);
      void startTrack(copy[0], copy);
    },
    [startTrack]
  );

  // Wire HTMLAudioElement events + Media Session API
  useEffect(() => {
    const el = audioEngine.element;
    const onTime = () => setCurrentTime(el.currentTime);
    const onMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) setDuration(el.duration);
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      if (sleepTimer.mode === 'end-of-track') {
        setSleepTimer({ mode: 'off', endsAt: null });
        setIsPlaying(false);
        showToast('Sleep timer paused playback');
        return;
      }
      if (repeat === 'one') {
        el.currentTime = 0;
        void el.play().catch(() => undefined);
        return;
      }
      handleNext();
    };

    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('durationchange', onMeta);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('ended', onEnded);

    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onMeta);
      el.removeEventListener('durationchange', onMeta);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('ended', onEnded);
    };
  }, [handleNext, repeat, showToast, sleepTimer.mode]);

  useEffect(() => {
    audioEngine.bindMediaSessionActions({
      onPlay: () => void handleTogglePlay(),
      onPause: () => audioEngine.pause(),
      onPrev: handlePrev,
      onNext: handleNext,
      onSeek: (time) => {
        audioEngine.seek(time);
        setCurrentTime(time);
      },
    });
  }, [handleNext, handlePrev, handleTogglePlay]);

  // Sleep timer interval
  useEffect(() => {
    if (sleepTimer.mode !== 'duration' || !sleepTimer.endsAt) return;
    const id = window.setInterval(() => {
      if (sleepTimer.endsAt && Date.now() >= sleepTimer.endsAt) {
        audioEngine.pause();
        setIsPlaying(false);
        setSleepTimer({ mode: 'off', endsAt: null });
        showToast('Sleep timer paused playback');
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimer, showToast]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        void handleTogglePlay();
      } else if (e.code === 'ArrowRight') {
        audioEngine.seek(currentTime + 5);
      } else if (e.code === 'ArrowLeft') {
        audioEngine.seek(currentTime - 5);
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((m) => !m);
      } else if (e.key.toLowerCase() === 'l' && currentTrack) {
        setLikedIds((prev) =>
          prev.includes(currentTrack.id)
            ? prev.filter((id) => id !== currentTrack.id)
            : [currentTrack.id, ...prev]
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTime, currentTrack, handleTogglePlay]);

  // Auto-fetch lyrics when track changes
  const fetchLyricsForTrack = useCallback(
    async (track: Track, force = false) => {
      if (!force && (track.lrcText || lyricsMap[track.id])) return;
      if (track.source === 'studio') return;
      setLyricsLoading(true);
      const found = await fetchSyncedLyrics(track.title, track.artist);
      setLyricsLoading(false);
      if (found) {
        setLyricsMap((prev) => ({ ...prev, [track.id]: found }));
        showToast('Synced lyrics loaded from LRCLIB');
      } else if (force) {
        showToast('No lyrics found on LRCLIB for this track');
      }
    },
    [lyricsMap, showToast]
  );

  useEffect(() => {
    if (!currentTrack || !settings.autoFetchLyrics) return;
    if (currentTrack.source !== 'studio' && !currentTrack.lrcText && !lyricsMap[currentTrack.id]) {
      void fetchLyricsForTrack(currentTrack);
    }
  }, [currentTrack, fetchLyricsForTrack, lyricsMap, settings.autoFetchLyrics]);

  const activeLyricsRaw = currentTrack
    ? lyricsMap[currentTrack.id] ?? currentTrack.lrcText ?? null
    : null;

  const handleSaveLyrics = (trackId: string, raw: string) => {
    setLyricsMap((prev) => ({ ...prev, [trackId]: raw }));
    setUserTracks((prev) =>
      prev.map((t) => (t.id === trackId ? { ...t, lrcText: raw } : t))
    );
    showToast('Lyrics saved locally');
  };

  // Import local files to IndexedDB
  const handleImportFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter(
        (f) => f.type.startsWith('audio/') || /\.(mp3|flac|wav|ogg|opus|m4a|aac|webm)$/i.test(f.name)
      );
      if (files.length === 0) {
        showToast('Please select supported audio files (MP3, FLAC, WAV, OGG, M4A)');
        return;
      }

      const imported: Track[] = [];
      for (const file of files) {
        const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        await saveAudioBlob(id, file);
        const { title, artist } = parseAudioFilename(file.name);
        const artSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320">
          <rect width="320" height="320" fill="#18211c" />
          <circle cx="160" cy="160" r="96" fill="#0f0f10" stroke="#4cc38a" stroke-opacity="0.35" stroke-width="2" />
          <circle cx="160" cy="160" r="24" fill="#4cc38a" />
          <circle cx="160" cy="160" r="6" fill="#141415" />
        </svg>`;
        imported.push({
          id,
          title,
          artist,
          album: 'Local library',
          duration: 0,
          artworkUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(artSvg)}`,
          source: 'local',
          provider: 'local-file',
          format: detectAudioFormat(file.name, file.type),
          fileSize: file.size,
          addedAt: Date.now(),
        });
      }

      setUserTracks((prev) => [...imported, ...prev]);
      await refreshStorage();
      showToast(`Imported ${imported.length} local ${imported.length === 1 ? 'track' : 'tracks'}`);
      if (imported[0]) void startTrack(imported[0], [...imported, ...queue]);
    },
    [queue, refreshStorage, showToast, startTrack]
  );

  // Cache remote stream offline into IndexedDB
  const handleCacheTrack = useCallback(
    async (track: Track) => {
      if (!track.audioUrl) return;
      setCachingId(track.id);
      try {
        const res = await fetch(track.audioUrl);
        if (!res.ok) throw new Error('Download failed');
        const blob = await res.blob();
        await saveAudioBlob(track.id, blob);
        const cachedTrack: Track = {
          ...track,
          source: 'cached',
          fileSize: blob.size,
        };
        setUserTracks((prev) => {
          const exists = prev.some((t) => t.id === track.id);
          return exists
            ? prev.map((t) => (t.id === track.id ? cachedTrack : t))
            : [cachedTrack, ...prev];
        });
        if (currentTrack?.id === track.id) setCurrentTrack(cachedTrack);
        await refreshStorage();
        showToast(`Saved "${track.title}" for offline playback`);
      } catch {
        showToast('Stream host blocked offline caching (CORS)');
      } finally {
        setCachingId(null);
      }
    },
    [currentTrack?.id, refreshStorage, showToast]
  );

  const handleToggleLike = useCallback(
    (track: Track) => {
      setLikedIds((prev) => {
        const exists = prev.includes(track.id);
        if (!exists && !allTracks.some((t) => t.id === track.id)) {
          setUserTracks((ut) => [track, ...ut]);
        }
        if (exists) {
          deletedLikesRef.current[track.id] = Date.now();
          return prev.filter((id) => id !== track.id);
        }
        delete deletedLikesRef.current[track.id];
        return [track.id, ...prev];
      });
    },
    [allTracks]
  );

  const handleCreatePlaylist = (name: string, initialTrack?: Track) => {
    const id = `pl-${Date.now()}`;
    if (initialTrack && !allTracks.some((t) => t.id === initialTrack.id)) {
      setUserTracks((prev) => [initialTrack, ...prev]);
    }
    setPlaylists((prev) => [
      {
        id,
        name,
        description: '',
        trackIds: initialTrack ? [initialTrack.id] : [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      ...prev,
    ]);
    showToast(`Created playlist "${name}"`);
  };

  const handleToggleTrackInPlaylist = (playlistId: string, track: Track) => {
    if (!allTracks.some((t) => t.id === track.id)) {
      setUserTracks((prev) => [track, ...prev]);
    }
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const exists = pl.trackIds.includes(track.id);
        return {
          ...pl,
          updatedAt: Date.now(),
          trackIds: exists
            ? pl.trackIds.filter((id) => id !== track.id)
            : [...pl.trackIds, track.id],
        };
      })
    );
  };

  const handleDeleteUserTrack = async (track: Track) => {
    await deleteAudioBlob(track.id).catch(() => undefined);
    setUserTracks((prev) => prev.filter((t) => t.id !== track.id));
    setLikedIds((prev) => prev.filter((id) => id !== track.id));
    setPlaylists((prev) =>
      prev.map((pl) => ({ ...pl, trackIds: pl.trackIds.filter((id) => id !== track.id) }))
    );
    await refreshStorage();
    showToast(`Removed "${track.title}"`);
  };

  const handleClearOfflineCache = async () => {
    await clearAllAudioBlobs();
    setUserTracks((prev) => prev.filter((t) => t.source === 'stream'));
    await refreshStorage();
    showToast('Cleared local and offline audio cache');
  };

  const handleExportBackup = () => {
    const payload: BackupPayload = {
      version: 1,
      exportedAt: Date.now(),
      likedIds,
      playlists,
      eq,
      settings,
      tracks: userTracks.filter((t) => t.source === 'stream'),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my-muzics-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported backup JSON');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text) as Partial<BackupPayload>;
      if (Array.isArray(data.playlists)) setPlaylists(data.playlists);
      if (Array.isArray(data.likedIds)) setLikedIds(data.likedIds);
      if (data.eq) setEq(data.eq);
      if (data.settings) setSettings((prev) => ({ ...prev, ...data.settings }));
      if (Array.isArray(data.tracks)) {
        setUserTracks((prev) => {
          const existingIds = new Set(prev.map((t) => t.id));
          return [...data.tracks!.filter((t) => !existingIds.has(t.id)), ...prev];
        });
      }
      showToast('Backup restored');
    } catch {
      showToast('Invalid backup JSON file');
    }
  };

  const handleAddToQueue = (track: Track) => {
    setQueue((prev) => [...prev, track]);
    showToast(`Added "${track.title}" to queue`);
  };

  const handleMoveQueueItem = (from: number, to: number) => {
    if (to < 0 || to >= queue.length) return;
    setQueue((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
    if (queueIndex === from) setQueueIndex(to);
    else if (from < queueIndex && to >= queueIndex) setQueueIndex((i) => i - 1);
    else if (from > queueIndex && to <= queueIndex) setQueueIndex((i) => i + 1);
  };

  const handleRemoveQueueItem = (idx: number) => {
    setQueue((prev) => prev.filter((_, i) => i !== idx));
    if (idx < queueIndex) setQueueIndex((i) => Math.max(0, i - 1));
  };

  // --- LAN Wi-Fi Sync Engine ---
  const performSync = useCallback(
    async (hubUrlOverride?: string, silent = false) => {
      const targetUrl = normalizeHubUrl(hubUrlOverride ?? syncConfig.hubUrl);
      if (!targetUrl) return;
      if (hubUrlOverride && targetUrl !== syncConfig.hubUrl) {
        setSyncConfig((prev) => ({ ...prev, hubUrl: targetUrl }));
      }
      setSyncing(true);
      try {
        const status = await pingHub(targetUrl);
        setHubStatus(status);
        setConnectedDevices(status.connectedDevices || []);

        const synced = await pushAndPullSync(targetUrl, {
          deviceId: syncConfig.deviceId,
          deviceName: syncConfig.deviceName,
          updatedAt: Date.now(),
          playlists,
          deletedPlaylistIds: deletedPlaylistsRef.current,
          likedIds,
          deletedLikedIds: deletedLikesRef.current,
          recentIds,
          tracks: userTracks.filter((t) => t.source === 'stream' && t.provider !== 'hub'),
          eq,
          eqUpdatedAt: eqUpdatedAtRef.current,
        });

        applyingRemoteSyncRef.current = true;
        setPlaylists(synced.playlists || []);
        setLikedIds(synced.likedIds || []);
        setRecentIds(synced.recentIds || []);
        if (synced.eq) setEq(synced.eq);
        if (Array.isArray(synced.tracks) && synced.tracks.length > 0) {
          setUserTracks((prev) => {
            const byId = new Map(prev.map((t) => [t.id, t]));
            for (const remote of synced.tracks) {
              if (!byId.has(remote.id)) byId.set(remote.id, remote);
            }
            return Array.from(byId.values());
          });
        }
        setHubTracks(hydrateHubTracks(synced.hubTracks || [], targetUrl));
        setSyncConnected(true);
        setSyncConfig((prev) => ({ ...prev, hubUrl: targetUrl, lastSyncedAt: Date.now() }));
        if (!silent) showToast('Synced with Windows hub');
        window.setTimeout(() => {
          applyingRemoteSyncRef.current = false;
        }, 200);
      } catch {
        setSyncConnected(false);
        if (!silent) showToast('Could not reach sync hub on Wi-Fi');
      } finally {
        setSyncing(false);
      }
    },
    [eq, likedIds, playlists, recentIds, showToast, syncConfig.deviceId, syncConfig.deviceName, syncConfig.hubUrl, userTracks]
  );

  // Live SSE listener for instant sync & playback handoff
  useEffect(() => {
    if (!syncConfig.hubUrl) return;
    const disconnect = connectSyncEvents(syncConfig, {
      onOpen: () => {
        setSyncConnected(true);
        void performSync(undefined, true);
      },
      onError: () => {
        setSyncConnected(false);
      },
      onDevices: (devices) => setConnectedDevices(devices),
      onStateUpdated: (meta) => {
        if (meta.fromDeviceId !== syncConfig.deviceId) {
          void performSync(undefined, true);
        }
      },
      onMediaUpdated: () => {
        void performSync(undefined, true);
      },
      onHandoff: (payload) => {
        if (payload.fromDeviceId !== syncConfig.deviceId) {
          setPendingHandoff(payload);
          showToast(`Handoff from ${payload.fromDeviceName}`);
        }
      },
    });
    return disconnect;
  }, [syncConfig.deviceId, syncConfig.deviceName, syncConfig.hubUrl, syncConfig.platform]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-sync debounced on library changes
  useEffect(() => {
    if (!syncConnected || !syncConfig.autoSync || applyingRemoteSyncRef.current) return;
    const timer = window.setTimeout(() => {
      void performSync(undefined, true);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [playlists, likedIds, recentIds, eq]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSendHandoff = async () => {
    if (!currentTrack || !syncConnected) return;
    try {
      await sendPlaybackHandoff(syncConfig.hubUrl, {
        trackId: currentTrack.id,
        track: currentTrack,
        position: currentTime,
        isPlaying,
        fromDeviceId: syncConfig.deviceId,
        fromDeviceName: syncConfig.deviceName,
      });
      showToast('Sent playback to other devices on Wi-Fi');
    } catch {
      showToast('Could not send handoff');
    }
  };

  const handleAcceptHandoff = async (handoff: HandoffPayload) => {
    setPendingHandoff(null);
    const match = allTracks.find((t) => t.id === handoff.trackId) || handoff.track;
    if (!match) {
      showToast('Track from handoff is not available on this device');
      return;
    }
    await startTrack(match);
    window.setTimeout(() => {
      audioEngine.seek(handoff.position || 0);
      setCurrentTime(handoff.position || 0);
      if (!handoff.isPlaying) {
        audioEngine.pause();
        setIsPlaying(false);
      }
    }, 350);
  };

  const handleUploadLocalTrack = async (track: Track) => {
    setUploadingId(track.id);
    try {
      const blob = await getAudioBlob(track.id);
      if (!blob) throw new Error('Missing audio blob');
      const ext = (track.format || 'mp3').toLowerCase();
      const filename = `${track.artist} - ${track.title}.${ext}`;
      await uploadAudioBlobToHub(syncConfig.hubUrl, filename, blob);
      showToast(`Sent "${track.title}" to Windows laptop`);
      await performSync(undefined, true);
    } catch {
      showToast('Failed to upload track to Windows hub');
    } finally {
      setUploadingId(null);
    }
  };

  const handleRescanHub = async () => {
    try {
      const tracks = await rescanHubMedia(syncConfig.hubUrl);
      setHubTracks(tracks);
      const status = await pingHub(syncConfig.hubUrl);
      setHubStatus(status);
      showToast(`Scanned ${tracks.length} files on Windows laptop`);
    } catch {
      showToast('Rescan failed');
    }
  };

  const handleAddHubFolder = async (folderPath: string) => {
    try {
      const res = await addHubMusicFolder(syncConfig.hubUrl, folderPath);
      const status = await pingHub(syncConfig.hubUrl);
      setHubStatus(status);
      await performSync(undefined, true);
      showToast(`Added folder (${res.count} total files)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add folder');
    }
  };

  // Apply Liquid Glass density & artwork-adaptive ambient tint
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.glass = settings.glassIntensity || 'balanced';
    const tintPresets: Record<AppSettings['glassTint'], [string, string, string]> = {
      adaptive: [currentTrack?.accentHex || '#e8a246', '#2b5c8f', '#1d2c44'],
      amber: ['#e8a246', '#8f552b', '#2b1e16'],
      glacier: ['#5fa8d3', '#235e8f', '#14263b'],
      emerald: ['#4cc38a', '#1d6f5c', '#122925'],
      rose: ['#d96c8a', '#6d355d', '#241524'],
    };
    const [a, b, c] = tintPresets[settings.glassTint || 'adaptive'] || tintPresets.adaptive;
    root.style.setProperty('--ambient-a', a);
    root.style.setProperty('--ambient-b', b);
    root.style.setProperty('--ambient-c', c);
  }, [settings.glassIntensity, settings.glassTint, currentTrack?.accentHex]);

  // Keyboard shortcut Ctrl/Cmd + Shift + M for desktop floating Mini-Deck
  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setMiniDeckMode((m) => !m);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  return (
    <div
      className="relative h-full flex flex-col text-white overflow-hidden"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files?.length) {
          void handleImportFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Dynamic Refractive Ambient Backdrop */}
      <div
        className={`liquid-ambient ${settings.ambientBackdrop ? '' : 'liquid-ambient-muted'}`}
        aria-hidden="true"
      />

      {/* Dynamic Island (iPhone-style on Phone + Floating Mini-Deck on Laptop) */}
      <DynamicIsland
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        isLiked={currentTrack ? likedIds.includes(currentTrack.id) : false}
        mode={settings.islandMode}
        position={settings.islandPosition}
        syncConnected={syncConnected}
        sleepTimer={sleepTimer}
        pendingHandoff={pendingHandoff}
        toastText={toast}
        standaloneMiniDeck={miniDeckMode}
        onTogglePlay={() => void handleTogglePlay()}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={(time) => {
          audioEngine.seek(time);
          setCurrentTime(time);
        }}
        onToggleLike={() => currentTrack && handleToggleLike(currentTrack)}
        onExpandPlayer={() => {
          setMiniDeckMode(false);
          setSheetOpen(true);
        }}
        onSendHandoff={() => void handleSendHandoff()}
        onAcceptHandoff={(h) => void handleAcceptHandoff(h)}
        onExitMiniDeck={() => setMiniDeckMode(false)}
      />

      {/* Hidden multi-file audio picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.flac,.wav,.ogg,.opus,.m4a,.aac"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Drag & drop overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-[70] lg-shell border-2 border-dashed border-amber-signal m-4 rounded-[28px] flex flex-col items-center justify-center gap-3 pointer-events-none">
          <Upload className="w-8 h-8 text-amber-signal" strokeWidth={1.6} />
          <p className="text-[16px] font-medium text-white">
            Drop audio files to import into your offline library
          </p>
        </div>
      )}

      {/* Main Floating Liquid Glass Shell */}
      {!miniDeckMode && (
      <div className="relative z-10 flex-1 min-h-0 flex overflow-hidden">
        {/* Desktop Floating Glass Sidebar */}
        <aside className="hidden md:flex flex-col w-[236px] shrink-0 lg-shell lg-refract-edge rounded-[26px] m-3 mr-0 px-3 py-5 justify-between">
          <div className="space-y-6">
            <div className="flex items-center gap-2.5 px-2.5">
              <div className="w-8 h-8 rounded-[10px] lg-raised flex items-center justify-center">
                <Disc3 className="w-4 h-4 text-amber-signal" strokeWidth={1.8} />
              </div>
              <span className="text-[16px] font-semibold tracking-[-0.01em] text-white">
                My Muzics
              </span>
            </div>

            <nav aria-label="Primary" className="space-y-1">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-2.5 h-10 px-3 rounded-full text-[14px] transition-all ${
                      active
                        ? 'lg-raised text-white font-medium'
                        : 'text-white/65 hover:text-white hover:bg-white/8'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 ${active ? 'text-amber-signal' : 'text-white/55'}`}
                      strokeWidth={1.6}
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="pt-4 border-t border-white/10 space-y-2 px-1">
              <div className="text-[11px] font-mono text-white/45 px-2">Desktop deck</div>
              <button
                type="button"
                onClick={() => setMiniDeckMode(true)}
                className="w-full flex items-center gap-2 h-9 px-3 rounded-full lg-btn text-[13px] text-white/90"
              >
                <Minimize2 className="w-3.5 h-3.5 text-amber-signal" strokeWidth={1.6} />
                <span>Mini island</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center gap-2 h-9 px-3 rounded-full lg-btn text-[13px] text-white/85"
              >
                <Upload className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span>Load local audio</span>
              </button>
            </div>
          </div>

          <div className="px-2.5 space-y-1 text-[12px] text-white/55">
            <div className="flex items-center gap-1.5">
              <span className={`w-1.5 h-1.5 rounded-full ${syncConnected ? 'bg-ok' : 'bg-amber-signal'}`} />
              <span className="font-mono">
                {syncConnected ? 'Wi-Fi synced' : 'Offline ready'}
              </span>
            </div>
            <p className="text-[11px] leading-4 text-white/45">
              Space play · Ctrl+Shift+M deck
            </p>
          </div>
        </aside>

        {/* Scrollable Content Region */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* Mobile Top Header (clears top Dynamic Island cleanly) */}
          <header
            className="md:hidden flex items-center justify-between px-4 pb-2 shrink-0"
            style={{
              paddingTop:
                settings.islandMode !== 'off' && settings.islandPosition === 'top'
                  ? 'calc(env(safe-area-inset-top) + 64px)'
                  : 'calc(env(safe-area-inset-top) + 12px)',
            }}
          >
            <div className="inline-flex items-center gap-2 px-3 h-9 rounded-full lg-pill">
              <Disc3 className="w-4 h-4 text-amber-signal" strokeWidth={1.8} />
              <span className="text-[14px] font-semibold text-white">My Muzics</span>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Import local audio files"
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-full lg-btn text-[12px] text-white"
            >
              <Upload className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Import</span>
            </button>
          </header>

          {/* Desktop restore lyrics button when hidden */}
          {!settings.desktopLyricsPane && (
            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, desktopLyricsPane: true }))}
              title="Show live lyrics pane"
              aria-label="Show live lyrics pane"
              className="hidden xl:flex fixed right-4 bottom-24 z-30 w-10 h-10 rounded-full lg-btn items-center justify-center text-white"
            >
              <PanelRightOpen className="w-4 h-4" strokeWidth={1.6} />
            </button>
          )}

          <main
            className={`flex-1 min-h-0 overflow-y-auto scroll-area px-4 md:px-7 ${
              settings.islandMode !== 'off' && settings.islandPosition === 'top'
                ? 'pt-4 md:pt-16'
                : 'pt-4 md:pt-7'
            }`}
          >
            <div className="max-w-[1120px] mx-auto">
              {tab === 'home' && (
                <HomeView
                  tracks={allTracks}
                  recentTracks={recentTracks}
                  currentTrack={currentTrack}
                  isPlaying={isPlaying}
                  likedIds={likedIds}
                  playlistCount={playlists.length}
                  cachingId={cachingId}
                  onPlayTrack={handlePlayRow}
                  onShuffleAll={handleShuffleAll}
                  onToggleLike={handleToggleLike}
                  onOpenPlaylistPicker={(t) => setPickerTrack(t)}
                  onCacheTrack={(t) => void handleCacheTrack(t)}
                  onImportLocalClick={() => fileInputRef.current?.click()}
                  onGoSearch={() => setTab('search')}
                />
              )}

              {tab === 'search' && (
                <SearchView
                  settings={settings}
                  currentTrack={currentTrack}
                  isPlaying={isPlaying}
                  likedIds={likedIds}
                  cachingId={cachingId}
                  onPlayTrack={handlePlayRow}
                  onToggleLike={handleToggleLike}
                  onOpenPlaylistPicker={(t) => setPickerTrack(t)}
                  onCacheTrack={(t) => void handleCacheTrack(t)}
                  onAddCustomTrack={(track) => {
                    setUserTracks((prev) => [track, ...prev]);
                    void startTrack(track, [track, ...queue]);
                    showToast(`Added "${track.title}"`);
                  }}
                  onImportLocalClick={() => fileInputRef.current?.click()}
                />
              )}

              {tab === 'library' && (
                <LibraryView
                  tracks={allTracks}
                  playlists={playlists}
                  likedIds={likedIds}
                  currentTrack={currentTrack}
                  isPlaying={isPlaying}
                  cachingId={cachingId}
                  storageInfo={storageInfo}
                  onPlayTrack={handlePlayRow}
                  onShuffleAll={handleShuffleAll}
                  onToggleLike={handleToggleLike}
                  onOpenPlaylistPicker={(t) => setPickerTrack(t)}
                  onCacheTrack={(t) => void handleCacheTrack(t)}
                  onDeleteUserTrack={(t) => void handleDeleteUserTrack(t)}
                  onCreatePlaylist={(name) => handleCreatePlaylist(name)}
                  onDeletePlaylist={(id) => {
                    deletedPlaylistsRef.current[id] = Date.now();
                    setPlaylists((prev) => prev.filter((p) => p.id !== id));
                  }}
                  onRemoveFromPlaylist={(plId, trackId) =>
                    setPlaylists((prev) =>
                      prev.map((p) =>
                        p.id === plId
                          ? { ...p, trackIds: p.trackIds.filter((id) => id !== trackId) }
                          : p
                      )
                    )
                  }
                  onImportLocalClick={() => fileInputRef.current?.click()}
                />
              )}

              {tab === 'sync' && (
                <SyncView
                  config={syncConfig}
                  hubStatus={hubStatus}
                  connected={syncConnected}
                  syncing={syncing}
                  connectedDevices={connectedDevices}
                  hubTracks={hubTracks}
                  localTracks={localOnlyTracks}
                  currentTrack={currentTrack}
                  currentTime={currentTime}
                  isPlaying={isPlaying}
                  likedIds={likedIds}
                  cachingId={cachingId}
                  uploadingId={uploadingId}
                  pendingHandoff={pendingHandoff}
                  onConfigChange={setSyncConfig}
                  onConnectAndSync={(url) => void performSync(url)}
                  onRescanHub={() => void handleRescanHub()}
                  onAddHubFolder={(p) => void handleAddHubFolder(p)}
                  onSendHandoff={() => void handleSendHandoff()}
                  onAcceptHandoff={(h) => void handleAcceptHandoff(h)}
                  onDismissHandoff={() => setPendingHandoff(null)}
                  onUploadLocalTrack={(t) => void handleUploadLocalTrack(t)}
                  onPlayTrack={handlePlayRow}
                  onToggleLike={handleToggleLike}
                  onOpenPlaylistPicker={(t) => setPickerTrack(t)}
                  onCacheTrack={(t) => void handleCacheTrack(t)}
                />
              )}

              {tab === 'equalizer' && (
                <EqualizerView
                  eq={eq}
                  settings={settings}
                  isPlaying={isPlaying}
                  storageInfo={storageInfo}
                  onEqChange={setEq}
                  onSettingsChange={setSettings}
                  onExportBackup={handleExportBackup}
                  onImportBackup={(file) => void handleImportBackup(file)}
                  onClearOfflineCache={() => void handleClearOfflineCache()}
                  onEnterMiniDeck={() => setMiniDeckMode(true)}
                />
              )}
            </div>
          </main>
        </div>

        {/* Optional Desktop Live Lyrics Glass Side-Pane */}
        {settings.desktopLyricsPane && (
          <DesktopLyricsPane
            track={currentTrack}
            currentTime={currentTime}
            lyricsRaw={activeLyricsRaw}
            onSeek={(time) => {
              audioEngine.seek(time);
              setCurrentTime(time);
            }}
            onClose={() => setSettings((s) => ({ ...s, desktopLyricsPane: false }))}
          />
        )}
      </div>
      )}

      {/* Persistent Docked Floating Glass Mini-Player */}
      {!miniDeckMode && (
      <MiniPlayer
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        isLiked={currentTrack ? likedIds.includes(currentTrack.id) : false}
        volume={volume}
        muted={muted}
        onTogglePlay={() => void handleTogglePlay()}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={(time) => {
          audioEngine.seek(time);
          setCurrentTime(time);
        }}
        onToggleLike={() => currentTrack && handleToggleLike(currentTrack)}
        onVolumeChange={(v) => {
          setMuted(false);
          setVolume(v);
        }}
        onToggleMute={() => setMuted((m) => !m)}
        onExpand={() => setSheetOpen(true)}
      />
      )}

      {/* Mobile Floating Liquid Glass Bottom Navigation Pill */}
      {!miniDeckMode && (
      <div
        className="md:hidden px-3 pb-2 shrink-0 z-20"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 8px)' }}
      >
        <nav
          aria-label="Mobile navigation"
          className="grid grid-cols-5 p-1 rounded-full lg-pill lg-refract-edge"
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 h-12 rounded-full text-[10px] transition-all ${
                  active ? 'lg-raised text-amber-signal font-medium' : 'text-white/65'
                }`}
              >
                <Icon className="w-[17px] h-[17px]" strokeWidth={1.7} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>
      )}

      {/* Full-Screen Now Playing Sheet */}
      <NowPlayingSheet
        open={sheetOpen}
        track={currentTrack}
        queue={queue}
        queueIndex={queueIndex}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        isLiked={currentTrack ? likedIds.includes(currentTrack.id) : false}
        isCaching={currentTrack ? cachingId === currentTrack.id : false}
        shuffle={shuffle}
        repeat={repeat}
        playbackRate={playbackRate}
        sleepTimer={sleepTimer}
        lyricsRaw={activeLyricsRaw}
        lyricsLoading={lyricsLoading}
        onClose={() => setSheetOpen(false)}
        onTogglePlay={() => void handleTogglePlay()}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={(time) => {
          audioEngine.seek(time);
          setCurrentTime(time);
        }}
        onToggleLike={() => currentTrack && handleToggleLike(currentTrack)}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() =>
          setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
        }
        onSetSpeed={(rate) => setPlaybackRate(rate)}
        onSetSleepTimer={(mode, min) => {
          if (mode === 'off') {
            setSleepTimer({ mode: 'off', endsAt: null });
          } else if (mode === 'end-of-track') {
            setSleepTimer({ mode: 'end-of-track', endsAt: null });
            showToast('Will pause at end of track');
          } else if (min) {
            setSleepTimer({ mode: 'duration', endsAt: Date.now() + min * 60 * 1000 });
            showToast(`Sleep timer set for ${min} minutes`);
          }
        }}
        onCacheTrack={(t) => void handleCacheTrack(t)}
        onOpenPlaylistPicker={(t) => setPickerTrack(t)}
        onOpenEqualizer={() => setTab('equalizer')}
        onSaveLyrics={handleSaveLyrics}
        onFetchLyrics={(t) => void fetchLyricsForTrack(t, true)}
        onPlayQueueIndex={(idx) => queue[idx] && void startTrack(queue[idx])}
        onMoveQueueItem={handleMoveQueueItem}
        onRemoveQueueItem={handleRemoveQueueItem}
      />

      {/* Playlist Picker Modal */}
      <PlaylistPickerModal
        track={pickerTrack}
        playlists={playlists}
        onClose={() => setPickerTrack(null)}
        onAddToQueue={handleAddToQueue}
        onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
        onCreatePlaylist={handleCreatePlaylist}
      />

      {/* Subtle Glass Toast (hidden when Island is displaying toast) */}
      {toast && settings.islandMode === 'off' && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 right-4 z-[80] max-w-[320px] px-4 py-2.5 rounded-full lg-pill lg-refract-edge text-[13px] text-white animate-sheet-rise"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
export default App;
