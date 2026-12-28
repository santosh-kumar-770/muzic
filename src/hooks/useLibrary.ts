import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppSettings,
  CachedLyricsEntry,
  EqState,
  Playlist,
  Track,
} from '../types';
import {
  clearCachedAudioOnly,
  createBackupPayload,
  deleteAudioBlob,
  getStorageBreakdown,
  repairLibraryReferences,
  repository,
  saveAudioBlob,
  validateBackupPayload,
} from '../lib/storage';
import { getSampleTracks } from '../lib/synthTracks';
import { detectAudioFormat, parseAudioFilename } from '../lib/format';
import { computeBlobHash, extractFileMetadata } from '../lib/metadata';

function makeLocalArtwork(color = '#4cc38a'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320">
    <rect width="320" height="320" fill="#18211c" />
    <circle cx="160" cy="160" r="96" fill="#0f0f10" stroke="${color}" stroke-opacity="0.35" stroke-width="2" />
    <circle cx="160" cy="160" r="24" fill="${color}" />
    <circle cx="160" cy="160" r="6" fill="#141415" />
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function useLibrary(
  hubTracks: Track[],
  showToast: (msg: string) => void
) {
  const sampleTracks = useMemo(() => getSampleTracks(), []);

  const [userTracks, setUserTracks] = useState<Track[]>(() => repository.loadTracks());
  const [playlists, setPlaylists] = useState<Playlist[]>(() => repository.loadPlaylists());
  const [likedIds, setLikedIds] = useState<string[]>(() => repository.loadLikedIds());
  const [recentIds, setRecentIds] = useState<string[]>(() => repository.loadRecentIds());
  const [cachingId, setCachingId] = useState<string | null>(null);
  const [storage, setStorage] = useState({
    local: { count: 0, bytes: 0 },
    cached: { count: 0, bytes: 0 },
    legacy: { count: 0, bytes: 0 },
  });

  const deletedPlaylistsRef = useRef<Record<string, number>>(repository.loadDeletedPlaylists());
  const deletedLikesRef = useRef<Record<string, number>>(repository.loadDeletedLikes());

  const realLibraryTracks = useMemo(() => {
    const userIds = new Set(userTracks.map((t) => t.id));
    const uniqueHub = hubTracks.filter((t) => !userIds.has(t.id));
    return [...userTracks, ...uniqueHub];
  }, [userTracks, hubTracks]);

  const allPlayableTracks = useMemo(
    () => [...realLibraryTracks, ...sampleTracks],
    [realLibraryTracks, sampleTracks]
  );

  const localOnlyTracks = useMemo(
    () => userTracks.filter((t) => t.origin === 'local'),
    [userTracks]
  );

  const cachedOnlyTracks = useMemo(
    () => userTracks.filter((t) => t.origin === 'cached'),
    [userTracks]
  );

  const refreshStorage = useCallback(async () => {
    const next = await getStorageBreakdown();
    setStorage(next);
  }, []);

  useEffect(() => {
    void refreshStorage();
  }, [refreshStorage]);

  useEffect(() => repository.saveTracks(userTracks), [userTracks]);
  useEffect(() => repository.savePlaylists(playlists), [playlists]);
  useEffect(() => repository.saveLikedIds(likedIds), [likedIds]);
  useEffect(() => repository.saveRecentIds(recentIds), [recentIds]);

  const pushRecent = useCallback((id: string) => {
    setRecentIds((prev) => [id, ...prev.filter((x) => x !== id)].slice(0, 16));
  }, []);

  const ensureTrackStored = useCallback((track: Track) => {
    if (track.origin === 'sample') return;
    setUserTracks((prev) => (prev.some((t) => t.id === track.id) ? prev : [track, ...prev]));
  }, []);

  const toggleLike = useCallback(
    (track: Track) => {
      setLikedIds((prev) => {
        const exists = prev.includes(track.id);
        if (exists) {
          deletedLikesRef.current[track.id] = Date.now();
          repository.saveDeletedLikes(deletedLikesRef.current);
          return prev.filter((id) => id !== track.id);
        }
        ensureTrackStored(track);
        delete deletedLikesRef.current[track.id];
        repository.saveDeletedLikes(deletedLikesRef.current);
        return [track.id, ...prev];
      });
    },
    [ensureTrackStored]
  );

  const createPlaylist = useCallback(
    (name: string, initialTrack?: Track) => {
      const clean = name.trim();
      if (!clean) return;
      if (initialTrack) ensureTrackStored(initialTrack);
      const now = Date.now();
      const id = `pl-${now}-${Math.random().toString(36).slice(2, 5)}`;
      setPlaylists((prev) => [
        {
          id,
          name: clean,
          description: '',
          trackIds: initialTrack ? [initialTrack.id] : [],
          createdAt: now,
          updatedAt: now,
        },
        ...prev,
      ]);
      showToast(`Created playlist "${clean}"`);
    },
    [ensureTrackStored, showToast]
  );

  const deletePlaylist = useCallback(
    (playlistId: string) => {
      deletedPlaylistsRef.current[playlistId] = Date.now();
      repository.saveDeletedPlaylists(deletedPlaylistsRef.current);
      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      showToast('Playlist deleted');
    },
    [showToast]
  );

  const toggleTrackInPlaylist = useCallback(
    (playlistId: string, track: Track) => {
      ensureTrackStored(track);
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
    },
    [ensureTrackStored]
  );

  const removeFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId
          ? { ...pl, updatedAt: Date.now(), trackIds: pl.trackIds.filter((id) => id !== trackId) }
          : pl
      )
    );
  }, []);

  const importLocalFiles = useCallback(
    async (fileList: FileList | File[]): Promise<Track[]> => {
      const files = Array.from(fileList).filter(
        (f) => f.type.startsWith('audio/') || /\.(mp3|flac|wav|ogg|opus|m4a|aac|webm)$/i.test(f.name)
      );
      if (files.length === 0) {
        showToast('Select supported audio files (MP3, FLAC, WAV, OGG, M4A)');
        return [];
      }

      const existingHashes = new Set(
        userTracks.map((t) => t.contentHash).filter((h): h is string => Boolean(h))
      );

      const imported: Track[] = [];
      let skipped = 0;

      for (const file of files) {
        const contentHash = await computeBlobHash(file);
        if (existingHashes.has(contentHash)) {
          skipped += 1;
          continue;
        }
        existingHashes.add(contentHash);

        const meta = await extractFileMetadata(file);
        const fallback = parseAudioFilename(file.name);
        const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

        await saveAudioBlob('local', id, file);
        imported.push({
          id,
          title: meta.title || fallback.title,
          artist: meta.artist || fallback.artist,
          album: meta.album || 'Local Library',
          duration: meta.duration || 0,
          artworkUrl: meta.artworkDataUrl || makeLocalArtwork('#4cc38a'),
          origin: 'local',
          provider: 'local-file',
          format: detectAudioFormat(file.name, file.type),
          fileSize: file.size,
          contentHash,
          filename: file.name,
          blobKey: id,
          blobStore: 'local',
          embeddedLyrics: meta.embeddedLyrics,
          addedAt: Date.now(),
        });
      }

      if (imported.length > 0) {
        setUserTracks((prev) => [...imported, ...prev]);
        await refreshStorage();
      }

      if (imported.length > 0 && skipped > 0) {
        showToast(`Imported ${imported.length} (${skipped} duplicate skipped)`);
      } else if (imported.length > 0) {
        showToast(`Imported ${imported.length} local ${imported.length === 1 ? 'track' : 'tracks'}`);
      } else if (skipped > 0) {
        showToast(`Skipped ${skipped} duplicate ${skipped === 1 ? 'file' : 'files'}`);
      }

      return imported;
    },
    [refreshStorage, showToast, userTracks]
  );

  const cacheRemoteTrack = useCallback(
    async (track: Track): Promise<Track | null> => {
      if (!track.audioUrl) return null;
      setCachingId(track.id);
      try {
        const res = await fetch(track.audioUrl);
        if (!res.ok) throw new Error('Download failed');
        const blob = await res.blob();
        await saveAudioBlob('cached', track.id, blob);
        const cachedTrack: Track = {
          ...track,
          origin: 'cached',
          fileSize: blob.size,
          blobKey: track.id,
          blobStore: 'cached',
        };
        setUserTracks((prev) => {
          const exists = prev.some((t) => t.id === track.id);
          return exists
            ? prev.map((t) => (t.id === track.id ? cachedTrack : t))
            : [cachedTrack, ...prev];
        });
        await refreshStorage();
        showToast(`Cached "${track.title}" for offline playback`);
        return cachedTrack;
      } catch {
        showToast('Stream host blocked offline caching (CORS)');
        return null;
      } finally {
        setCachingId(null);
      }
    },
    [refreshStorage, showToast]
  );

  const deleteTrack = useCallback(
    async (track: Track): Promise<string[]> => {
      if (track.blobKey && track.blobStore) {
        await deleteAudioBlob(track.blobStore, track.blobKey).catch(() => undefined);
      } else if (track.origin === 'local' || track.origin === 'cached') {
        await deleteAudioBlob('both', track.id).catch(() => undefined);
      }

      const nextUserTracks = userTracks.filter((t) => t.id !== track.id);
      const validIds = new Set([
        ...nextUserTracks.map((t) => t.id),
        ...hubTracks.map((t) => t.id),
        ...sampleTracks.map((t) => t.id),
      ]);
      const repaired = repairLibraryReferences(validIds, playlists, likedIds, recentIds);

      setUserTracks(nextUserTracks);
      setPlaylists(repaired.playlists);
      setLikedIds(repaired.likedIds);
      setRecentIds(repaired.recentIds);
      await refreshStorage();
      showToast(`Removed "${track.title}"`);
      return Array.from(validIds);
    },
    [hubTracks, likedIds, playlists, recentIds, refreshStorage, sampleTracks, showToast, userTracks]
  );

  /** Clears ONLY cached remote stream blobs. Imported local tracks stay untouched! */
  const clearOfflineStreamCache = useCallback(async () => {
    await clearCachedAudioOnly();
    const nextTracks = userTracks.filter((t) => t.origin !== 'cached');
    const validIds = new Set([
      ...nextTracks.map((t) => t.id),
      ...hubTracks.map((t) => t.id),
      ...sampleTracks.map((t) => t.id),
    ]);
    const repaired = repairLibraryReferences(validIds, playlists, likedIds, recentIds);
    setUserTracks(nextTracks);
    setPlaylists(repaired.playlists);
    setLikedIds(repaired.likedIds);
    setRecentIds(repaired.recentIds);
    await refreshStorage();
    showToast('Cleared cached stream audio (local imports kept)');
  }, [hubTracks, likedIds, playlists, recentIds, refreshStorage, sampleTracks, showToast, userTracks]);

  const exportBackup = useCallback(
    (eq: EqState, settings: AppSettings, lyricsCache: Record<string, CachedLyricsEntry>) => {
      const payload = createBackupPayload({
        tracks: userTracks,
        playlists,
        likedIds,
        recentIds,
        eq,
        settings,
        lyricsCache,
      });
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `my-muzics-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Exported v2 backup JSON');
    },
    [likedIds, playlists, recentIds, showToast, userTracks]
  );

  const importBackup = useCallback(
    async (
      file: File,
      callbacks: {
        onEq: (eq: EqState) => void;
        onSettings: (settings: Partial<AppSettings>) => void;
        onLyricsCache: (cache: Record<string, CachedLyricsEntry>) => void;
      }
    ) => {
      try {
        const raw = JSON.parse(await file.text()) as unknown;
        const result = validateBackupPayload(raw);
        if (!result.ok) {
          showToast(result.error);
          return;
        }
        const { data } = result;
        setUserTracks((prev) => {
          const existing = new Set(prev.map((t) => t.id));
          return [...data.tracks.filter((t) => !existing.has(t.id)), ...prev];
        });
        setPlaylists(data.playlists);
        setLikedIds(data.likedIds);
        setRecentIds(data.recentIds);
        if (data.eq) callbacks.onEq(data.eq);
        if (data.settings) callbacks.onSettings(data.settings);
        if (Object.keys(data.lyricsCache).length > 0) {
          callbacks.onLyricsCache(data.lyricsCache);
        }
        showToast('Backup restored');
      } catch {
        showToast('Invalid JSON backup file');
      }
    },
    [showToast]
  );

  const applyRemoteSyncState = useCallback(
    (remote: {
      playlists: Playlist[];
      deletedPlaylistIds?: Record<string, number>;
      likedIds: string[];
      deletedLikedIds?: Record<string, number>;
      recentIds: string[];
      tracks: Track[];
    }) => {
      setPlaylists(remote.playlists || []);
      if (remote.deletedPlaylistIds) {
        deletedPlaylistsRef.current = remote.deletedPlaylistIds;
        repository.saveDeletedPlaylists(remote.deletedPlaylistIds);
      }
      setLikedIds(remote.likedIds || []);
      if (remote.deletedLikedIds) {
        deletedLikesRef.current = remote.deletedLikedIds;
        repository.saveDeletedLikes(remote.deletedLikedIds);
      }
      setRecentIds(remote.recentIds || []);
      if (Array.isArray(remote.tracks) && remote.tracks.length > 0) {
        setUserTracks((prev) => {
          const byId = new Map(prev.map((t) => [t.id, t]));
          for (const t of remote.tracks) {
            if (!byId.has(t.id)) byId.set(t.id, t);
          }
          return Array.from(byId.values());
        });
      }
    },
    []
  );

  return {
    sampleTracks,
    userTracks,
    realLibraryTracks,
    allPlayableTracks,
    localOnlyTracks,
    cachedOnlyTracks,
    playlists,
    likedIds,
    recentIds,
    storage,
    cachingId,
    deletedPlaylistsRef,
    deletedLikesRef,
    pushRecent,
    ensureTrackStored,
    toggleLike,
    createPlaylist,
    deletePlaylist,
    toggleTrackInPlaylist,
    removeFromPlaylist,
    importLocalFiles,
    cacheRemoteTrack,
    deleteTrack,
    clearOfflineStreamCache,
    exportBackup,
    importBackup,
    applyRemoteSyncState,
    refreshStorage,
  };
}
