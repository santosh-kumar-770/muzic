import type {
  AppSettings,
  BackupPayloadV2,
  CachedLyricsEntry,
  EqState,
  Playlist,
  Track,
} from '../types';

const DB_NAME = 'my-muzics-db';
const DB_VERSION = 2;
const LEGACY_STORE = 'audio-blobs';
const LOCAL_STORE = 'local-audio-blobs';
const CACHE_STORE = 'cached-audio-blobs';

const SCHEMA_KEY = 'mymuzics:schema-version';
const CURRENT_SCHEMA = 2;

const STORAGE_KEYS = {
  tracks: 'mymuzics:tracks:v2',
  playlists: 'mymuzics:playlists:v2',
  likedIds: 'mymuzics:liked:v2',
  recentIds: 'mymuzics:recent:v2',
  eq: 'mymuzics:eq:v2',
  settings: 'mymuzics:settings:v2',
  lyricsCache: 'mymuzics:lyrics-cache:v2',
  deletedPlaylists: 'mymuzics:deleted-playlists:v2',
  deletedLikes: 'mymuzics:deleted-likes:v2',
  // legacy v1 keys for migration
  v1Tracks: 'mymuzics:tracks:v1',
  v1Playlists: 'mymuzics:playlists:v1',
  v1LikedIds: 'mymuzics:liked:v1',
  v1RecentIds: 'mymuzics:recent:v1',
  v1Eq: 'mymuzics:eq:v1',
  v1Settings: 'mymuzics:settings:v1',
};

export const DEFAULT_EQ: EqState = {
  enabled: true,
  preset: 'Flat',
  bands: [0, 0, 0, 0, 0],
  preamp: 0,
};

export const EQ_PRESETS: { name: string; bands: number[] }[] = [
  { name: 'Flat', bands: [0, 0, 0, 0, 0] },
  { name: 'Bass Boost', bands: [5.5, 3.5, 0, -0.5, 1] },
  { name: 'Vocal Clarity', bands: [-2, 0.5, 4, 3.5, 1] },
  { name: 'Late Night', bands: [3, 1.5, -1, -2.5, -3] },
  { name: 'Electronic', bands: [4.5, 2.5, -1.5, 2, 4] },
  { name: 'Acoustic', bands: [1.5, 2, 1, 2.5, 3] },
];

export const DEFAULT_SETTINGS: AppSettings = {
  preferredProvider: 'audius',
  autoFetchLyrics: true,
  defaultSpeed: 1,
  islandMode: 'dynamic',
  islandPosition: 'top',
  glassIntensity: 'balanced',
  glassTint: 'adaptive',
  desktopLyricsPane: true,
  ambientBackdrop: true,
  defaultMode: 'live',
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(LEGACY_STORE)) {
        db.createObjectStore(LEGACY_STORE);
      }
      if (!db.objectStoreNames.contains(LOCAL_STORE)) {
        db.createObjectStore(LOCAL_STORE);
      }
      if (!db.objectStoreNames.contains(CACHE_STORE)) {
        db.createObjectStore(CACHE_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveAudioBlob(
  kind: 'local' | 'cached',
  key: string,
  blob: Blob
): Promise<void> {
  const db = await openDb();
  const storeName = kind === 'local' ? LOCAL_STORE : CACHE_STORE;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAudioBlob(
  kind: 'local' | 'cached',
  key: string
): Promise<Blob | null> {
  try {
    const db = await openDb();
    const storeName = kind === 'local' ? LOCAL_STORE : CACHE_STORE;
    const found = await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => resolve(null);
    });
    if (found) return found;

    // Legacy v1 fallback
    return new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(LEGACY_STORE, 'readonly');
      const req = tx.objectStore(LEGACY_STORE).get(key);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function deleteAudioBlob(
  kind: 'local' | 'cached' | 'both',
  key: string
): Promise<void> {
  const db = await openDb();
  const stores =
    kind === 'both'
      ? [LOCAL_STORE, CACHE_STORE, LEGACY_STORE]
      : [kind === 'local' ? LOCAL_STORE : CACHE_STORE, LEGACY_STORE];
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite');
    for (const s of stores) {
      tx.objectStore(s).delete(key);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function measureStore(storeName: string): Promise<{ count: number; bytes: number }> {
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).openCursor();
      let count = 0;
      let bytes = 0;
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          count += 1;
          const val = cursor.value as Blob;
          bytes += val?.size || 0;
          cursor.continue();
        } else {
          resolve({ count, bytes });
        }
      };
      req.onerror = () => resolve({ count: 0, bytes: 0 });
    });
  } catch {
    return { count: 0, bytes: 0 };
  }
}

export async function getStorageBreakdown(): Promise<{
  local: { count: number; bytes: number };
  cached: { count: number; bytes: number };
  legacy: { count: number; bytes: number };
}> {
  const [local, cached, legacy] = await Promise.all([
    measureStore(LOCAL_STORE),
    measureStore(CACHE_STORE),
    measureStore(LEGACY_STORE),
  ]);
  return { local, cached, legacy };
}

/** Clears ONLY cached stream audio blobs — never deletes imported local files. */
export async function clearCachedAudioOnly(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CACHE_STORE, 'readwrite');
    tx.objectStore(CACHE_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function normalizeLegacyTrack(raw: Partial<Track>): Track | null {
  if (!raw || !raw.id || !raw.title) return null;
  if (raw.source === 'studio' || raw.provider === 'sample' || raw.origin === 'sample') {
    return null; // Samples come from synthTracks.ts, never persisted in user library
  }
  const origin =
    raw.origin ||
    (raw.source === 'local'
      ? 'local'
      : raw.source === 'cached'
        ? 'cached'
        : raw.provider === 'hub'
          ? 'hub'
          : 'stream');
  const provider =
    raw.provider === 'local-file' ||
    raw.provider === 'audius' ||
    raw.provider === 'itunes' ||
    raw.provider === 'custom-url' ||
    raw.provider === 'hub'
      ? raw.provider
      : origin === 'local'
        ? 'local-file'
        : origin === 'hub'
          ? 'hub'
          : 'custom-url';

  return {
    id: raw.id,
    title: raw.title,
    artist: raw.artist || 'Unknown artist',
    album: raw.album || '',
    duration: Number.isFinite(raw.duration) ? Number(raw.duration) : 0,
    artworkUrl: raw.artworkUrl || '',
    accentHex: raw.accentHex,
    origin,
    provider,
    audioUrl: raw.audioUrl,
    format: raw.format,
    fileSize: raw.fileSize,
    contentHash: raw.contentHash,
    filename: raw.filename,
    previewOnly: raw.previewOnly,
    blobKey: raw.blobKey || (origin === 'local' || origin === 'cached' ? raw.id : undefined),
    blobStore: origin === 'local' ? 'local' : origin === 'cached' ? 'cached' : undefined,
    embeddedLyrics: raw.embeddedLyrics || raw.lrcText,
    addedAt: raw.addedAt || Date.now(),
  };
}

/** One-time migration from schema v1 -> v2 without losing user data. */
export function runStorageMigration(): void {
  if (typeof localStorage === 'undefined') return;
  const savedVer = Number(localStorage.getItem(SCHEMA_KEY) || '0');
  if (savedVer >= CURRENT_SCHEMA) return;

  const oldTracks = readJson<Partial<Track>[]>(STORAGE_KEYS.v1Tracks, []);
  if (oldTracks.length > 0 && !localStorage.getItem(STORAGE_KEYS.tracks)) {
    const migrated = oldTracks
      .map(normalizeLegacyTrack)
      .filter((t): t is Track => Boolean(t));
    writeJson(STORAGE_KEYS.tracks, migrated);
  }

  const oldPlaylists = readJson<Playlist[]>(STORAGE_KEYS.v1Playlists, []);
  if (oldPlaylists.length > 0 && !localStorage.getItem(STORAGE_KEYS.playlists)) {
    writeJson(STORAGE_KEYS.playlists, oldPlaylists);
  }

  const oldLiked = readJson<string[]>(STORAGE_KEYS.v1LikedIds, []);
  if (oldLiked.length > 0 && !localStorage.getItem(STORAGE_KEYS.likedIds)) {
    writeJson(STORAGE_KEYS.likedIds, oldLiked);
  }

  const oldRecent = readJson<string[]>(STORAGE_KEYS.v1RecentIds, []);
  if (oldRecent.length > 0 && !localStorage.getItem(STORAGE_KEYS.recentIds)) {
    writeJson(STORAGE_KEYS.recentIds, oldRecent);
  }

  const oldEq = readJson<EqState | null>(STORAGE_KEYS.v1Eq, null);
  if (oldEq && !localStorage.getItem(STORAGE_KEYS.eq)) {
    writeJson(STORAGE_KEYS.eq, oldEq);
  }

  const oldSettings = readJson<Partial<AppSettings>>(STORAGE_KEYS.v1Settings, {});
  if (Object.keys(oldSettings).length > 0 && !localStorage.getItem(STORAGE_KEYS.settings)) {
    writeJson(STORAGE_KEYS.settings, { ...DEFAULT_SETTINGS, ...oldSettings });
  }

  localStorage.setItem(SCHEMA_KEY, String(CURRENT_SCHEMA));
}

export const repository = {
  loadTracks: () =>
    readJson<Partial<Track>[]>(STORAGE_KEYS.tracks, [])
      .map(normalizeLegacyTrack)
      .filter((t): t is Track => Boolean(t)),
  saveTracks: (tracks: Track[]) => writeJson(STORAGE_KEYS.tracks, tracks),

  loadPlaylists: () => readJson<Playlist[]>(STORAGE_KEYS.playlists, []),
  savePlaylists: (playlists: Playlist[]) => writeJson(STORAGE_KEYS.playlists, playlists),

  loadLikedIds: () => readJson<string[]>(STORAGE_KEYS.likedIds, []),
  saveLikedIds: (ids: string[]) => writeJson(STORAGE_KEYS.likedIds, ids),

  loadRecentIds: () => readJson<string[]>(STORAGE_KEYS.recentIds, []),
  saveRecentIds: (ids: string[]) => writeJson(STORAGE_KEYS.recentIds, ids),

  loadEq: () => readJson<EqState>(STORAGE_KEYS.eq, DEFAULT_EQ),
  saveEq: (eq: EqState) => writeJson(STORAGE_KEYS.eq, eq),

  loadSettings: (): AppSettings => ({
    ...DEFAULT_SETTINGS,
    ...readJson<Partial<AppSettings>>(STORAGE_KEYS.settings, {}),
  }),
  saveSettings: (settings: AppSettings) => writeJson(STORAGE_KEYS.settings, settings),

  loadLyricsCache: () => readJson<Record<string, CachedLyricsEntry>>(STORAGE_KEYS.lyricsCache, {}),
  saveLyricsCache: (cache: Record<string, CachedLyricsEntry>) =>
    writeJson(STORAGE_KEYS.lyricsCache, cache),

  loadDeletedPlaylists: () => readJson<Record<string, number>>(STORAGE_KEYS.deletedPlaylists, {}),
  saveDeletedPlaylists: (map: Record<string, number>) =>
    writeJson(STORAGE_KEYS.deletedPlaylists, map),

  loadDeletedLikes: () => readJson<Record<string, number>>(STORAGE_KEYS.deletedLikes, {}),
  saveDeletedLikes: (map: Record<string, number>) =>
    writeJson(STORAGE_KEYS.deletedLikes, map),
};

/** Removes dangling track IDs from playlists, likes, and recents. */
export function repairLibraryReferences(
  validTrackIds: Set<string>,
  playlists: Playlist[],
  likedIds: string[],
  recentIds: string[]
): { playlists: Playlist[]; likedIds: string[]; recentIds: string[] } {
  const repairedPlaylists = playlists.map((pl) => ({
    ...pl,
    trackIds: pl.trackIds.filter((id) => validTrackIds.has(id)),
  }));
  const repairedLikes = likedIds.filter((id) => validTrackIds.has(id));
  const repairedRecents = recentIds.filter((id) => validTrackIds.has(id));
  return {
    playlists: repairedPlaylists,
    likedIds: repairedLikes,
    recentIds: repairedRecents,
  };
}

export function createBackupPayload(params: {
  tracks: Track[];
  playlists: Playlist[];
  likedIds: string[];
  recentIds: string[];
  eq: EqState;
  settings: AppSettings;
  lyricsCache: Record<string, CachedLyricsEntry>;
}): BackupPayloadV2 {
  return {
    schemaVersion: 2,
    exportedAt: Date.now(),
    appName: 'My Muzics',
    includes: [
      'Playlists and liked songs',
      'Stream, hub, and local-track metadata',
      'Cached and manually edited lyrics + timing offsets',
      'Equalizer presets and app appearance settings',
    ],
    excludes: [
      'Raw local MP3/FLAC/WAV audio files (stored privately in IndexedDB)',
      'Cached remote stream audio binaries',
      'Windows LAN sync pairing tokens',
    ],
    likedIds: params.likedIds,
    playlists: params.playlists,
    recentIds: params.recentIds,
    eq: params.eq,
    settings: params.settings,
    tracks: params.tracks.filter((t) => t.origin !== 'sample'),
    lyricsCache: Object.values(params.lyricsCache),
  };
}

export function validateBackupPayload(raw: unknown): {
  ok: true;
  data: {
    tracks: Track[];
    playlists: Playlist[];
    likedIds: string[];
    recentIds: string[];
    eq?: EqState;
    settings?: Partial<AppSettings>;
    lyricsCache: Record<string, CachedLyricsEntry>;
  };
} | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Backup file is not a valid JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  const version = Number(obj.schemaVersion ?? obj.version ?? 0);
  if (version !== 1 && version !== 2) {
    return { ok: false, error: `Unsupported backup schema version (${String(obj.schemaVersion ?? obj.version)}).` };
  }

  const playlists = Array.isArray(obj.playlists)
    ? (obj.playlists as Playlist[]).filter(
        (p) => p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.trackIds)
      )
    : [];

  const likedIds = Array.isArray(obj.likedIds)
    ? obj.likedIds.filter((id): id is string => typeof id === 'string')
    : [];

  const recentIds = Array.isArray(obj.recentIds)
    ? obj.recentIds.filter((id): id is string => typeof id === 'string')
    : [];

  const tracks = Array.isArray(obj.tracks)
    ? (obj.tracks as Partial<Track>[])
        .map(normalizeLegacyTrack)
        .filter((t): t is Track => Boolean(t))
    : [];

  const lyricsCache: Record<string, CachedLyricsEntry> = {};
  if (Array.isArray(obj.lyricsCache)) {
    for (const item of obj.lyricsCache as CachedLyricsEntry[]) {
      if (item && typeof item.cacheKey === 'string' && typeof item.rawText === 'string') {
        lyricsCache[item.cacheKey] = item;
      }
    }
  }

  const eq =
    obj.eq && typeof obj.eq === 'object' && Array.isArray((obj.eq as EqState).bands)
      ? (obj.eq as EqState)
      : undefined;

  const settings =
    obj.settings && typeof obj.settings === 'object'
      ? (obj.settings as Partial<AppSettings>)
      : undefined;

  return {
    ok: true,
    data: { tracks, playlists, likedIds, recentIds, eq, settings, lyricsCache },
  };
}
