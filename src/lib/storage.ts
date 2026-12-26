import type { AppSettings, EqState, Playlist, Track } from '../types';

const DB_NAME = 'my-muzics-db';
const DB_VERSION = 1;
const BLOB_STORE = 'audio-blobs';

const STORAGE_KEYS = {
  tracks: 'mymuzics:tracks:v1',
  playlists: 'mymuzics:playlists:v1',
  likedIds: 'mymuzics:liked:v1',
  recentIds: 'mymuzics:recent:v1',
  eq: 'mymuzics:eq:v1',
  settings: 'mymuzics:settings:v1',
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
  pipedInstance: 'https://pipedapi.kavin.rocks',
  preferredProvider: 'audius',
  autoFetchLyrics: true,
  crossfadeNote: false,
  defaultSpeed: 1,
  islandMode: 'dynamic',
  islandPosition: 'top',
  glassIntensity: 'balanced',
  glassTint: 'adaptive',
  desktopLyricsPane: true,
  ambientBackdrop: true,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveAudioBlob(trackId: string, blob: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BLOB_STORE, 'readwrite');
    tx.objectStore(BLOB_STORE).put(blob, trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAudioBlob(trackId: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).get(trackId);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteAudioBlob(trackId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BLOB_STORE, 'readwrite');
    tx.objectStore(BLOB_STORE).delete(trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getStoredBlobsSize(): Promise<{ count: number; bytes: number }> {
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const store = tx.objectStore(BLOB_STORE);
      const req = store.openCursor();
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

export async function clearAllAudioBlobs(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BLOB_STORE, 'readwrite');
    tx.objectStore(BLOB_STORE).clear();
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
    // ignore quota errors
  }
}

export const localStore = {
  loadUserTracks: () => readJson<Track[]>(STORAGE_KEYS.tracks, []),
  saveUserTracks: (tracks: Track[]) => writeJson(STORAGE_KEYS.tracks, tracks),

  loadPlaylists: () => readJson<Playlist[]>(STORAGE_KEYS.playlists, []),
  savePlaylists: (playlists: Playlist[]) => writeJson(STORAGE_KEYS.playlists, playlists),

  loadLikedIds: () => readJson<string[]>(STORAGE_KEYS.likedIds, []),
  saveLikedIds: (ids: string[]) => writeJson(STORAGE_KEYS.likedIds, ids),

  loadRecentIds: () => readJson<string[]>(STORAGE_KEYS.recentIds, []),
  saveRecentIds: (ids: string[]) => writeJson(STORAGE_KEYS.recentIds, ids),

  loadEq: () => readJson<EqState>(STORAGE_KEYS.eq, DEFAULT_EQ),
  saveEq: (eq: EqState) => writeJson(STORAGE_KEYS.eq, eq),

  loadSettings: () => ({
    ...DEFAULT_SETTINGS,
    ...readJson<Partial<AppSettings>>(STORAGE_KEYS.settings, {}),
  }),
  saveSettings: (settings: AppSettings) => writeJson(STORAGE_KEYS.settings, settings),
};
