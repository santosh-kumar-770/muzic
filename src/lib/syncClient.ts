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

const SYNC_CONFIG_KEY = 'mymuzics:sync-config:v2';

function detectPlatform(): 'windows' | 'android' | 'web' {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  if (ua.includes('android')) return 'android';
  if (ua.includes('windows')) return 'windows';
  return 'web';
}

function defaultDeviceName(platform: 'windows' | 'android' | 'web'): string {
  if (platform === 'android') return 'Android Phone';
  if (platform === 'windows') return 'Windows Laptop';
  return 'Web Player';
}

function inferDefaultHubUrl(): string {
  if (typeof window === 'undefined') return 'http://localhost:4747';
  if (window.location.port === '4747') return window.location.origin;
  const host = window.location.hostname;
  if (host && host !== 'localhost' && host !== '127.0.0.1' && /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    return `http://${host}:4747`;
  }
  return 'http://localhost:4747';
}

export function loadSyncConfig(): SyncConfig {
  const platform = detectPlatform();
  try {
    const raw = localStorage.getItem(SYNC_CONFIG_KEY) || localStorage.getItem('mymuzics:sync-config:v1');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SyncConfig>;
      return {
        hubUrl: normalizeHubUrl(parsed.hubUrl || inferDefaultHubUrl()),
        deviceId: parsed.deviceId || `dev-${Math.random().toString(36).slice(2, 10)}`,
        deviceName: parsed.deviceName || defaultDeviceName(platform),
        platform,
        authToken: parsed.authToken || '',
        autoSync: parsed.autoSync ?? true,
        lastSyncedAt: parsed.lastSyncedAt ?? null,
        lastRevision: parsed.lastRevision ?? 0,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    hubUrl: inferDefaultHubUrl(),
    deviceId: `dev-${Math.random().toString(36).slice(2, 10)}`,
    deviceName: defaultDeviceName(platform),
    platform,
    authToken: '',
    autoSync: true,
    lastSyncedAt: null,
    lastRevision: 0,
  };
}

export function saveSyncConfig(config: SyncConfig): void {
  try {
    localStorage.setItem(SYNC_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore quota errors
  }
}

export function normalizeHubUrl(raw: string): string {
  let clean = raw.trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (!/^https?:\/\//i.test(clean)) clean = `http://${clean}`;
  return clean;
}

function authHeaders(token: string, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function makeHubCoverUrl(title: string): string {
  const letter = (title.trim()[0] || 'W').toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320">
    <rect width="320" height="320" fill="#182026" />
    <circle cx="160" cy="160" r="96" fill="#0f0f10" stroke="#e8a246" stroke-opacity="0.35" stroke-width="2" />
    <text x="160" y="176" text-anchor="middle" font-family="monospace" font-size="60" fill="#ededed">${letter}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function hydrateHubTracks(rawTracks: Partial<Track>[], hubUrl: string, token: string): Track[] {
  const base = normalizeHubUrl(hubUrl);
  const query = token ? `?token=${encodeURIComponent(token)}` : '';
  return rawTracks
    .filter((t) => Boolean(t.id && t.title))
    .map((t) => ({
      id: t.id!,
      title: t.title!,
      artist: t.artist || 'Windows Library',
      album: t.album || 'Laptop Sync Folder',
      duration: t.duration || 0,
      artworkUrl: t.artworkUrl || makeHubCoverUrl(t.title!),
      audioUrl: `${base}/api/media/${encodeURIComponent(t.id!)}${query}`,
      origin: 'hub',
      provider: 'hub',
      format: t.format || 'AUDIO',
      fileSize: t.fileSize,
      filename: t.filename,
      addedAt: t.addedAt || Date.now(),
    }));
}

export async function pingHub(hubUrl: string, token = ''): Promise<HubStatus> {
  const url = `${normalizeHubUrl(hubUrl)}/api/ping`;
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: authHeaders(token) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as HubStatus;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function pairWithHub(
  hubUrl: string,
  pairingCode: string
): Promise<{ token: string; deviceName?: string }> {
  const url = `${normalizeHubUrl(hubUrl)}/api/pair`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pairingCode: pairingCode.trim() }),
  });
  const data = (await res.json()) as { token?: string; deviceName?: string; error?: string };
  if (!res.ok || !data.token) {
    throw new Error(data.error || `Pairing failed (HTTP ${res.status})`);
  }
  return { token: data.token, deviceName: data.deviceName };
}

export interface SyncRequestPayload {
  deviceId: string;
  deviceName: string;
  updatedAt: number;
  playlists: Playlist[];
  deletedPlaylistIds: Record<string, number>;
  likedIds: string[];
  deletedLikedIds: Record<string, number>;
  recentIds: string[];
  tracks: Track[];
  lyricsCache: Record<string, CachedLyricsEntry>;
  eq: EqState;
  eqUpdatedAt: number;
}

export interface SyncResponsePayload {
  revision: number;
  changed: boolean;
  updatedAt: number;
  playlists: Playlist[];
  deletedPlaylistIds: Record<string, number>;
  likedIds: string[];
  deletedLikedIds: Record<string, number>;
  recentIds: string[];
  tracks: Track[];
  lyricsCache: Record<string, CachedLyricsEntry>;
  hubTracks: Partial<Track>[];
  eq: EqState | null;
  handoff: HandoffPayload | null;
  connectedDevices?: ConnectedDevice[];
}

export async function pushAndPullSync(
  hubUrl: string,
  token: string,
  payload: SyncRequestPayload
): Promise<SyncResponsePayload> {
  const url = `${normalizeHubUrl(hubUrl)}/api/state/sync`;
  const res = await fetch(url, {
    method: 'POST',
    headers: authHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (res.status === 401) throw new Error('AUTH_REQUIRED');
  if (!res.ok) throw new Error(`Sync failed (HTTP ${res.status})`);
  return (await res.json()) as SyncResponsePayload;
}

export async function sendPlaybackHandoff(
  hubUrl: string,
  token: string,
  payload: {
    trackId: string;
    track: Track;
    position: number;
    isPlaying: boolean;
    fromDeviceId: string;
    fromDeviceName: string;
  }
): Promise<HandoffPayload> {
  const url = `${normalizeHubUrl(hubUrl)}/api/handoff`;
  const res = await fetch(url, {
    method: 'POST',
    headers: authHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Handoff failed (HTTP ${res.status})`);
  const data = (await res.json()) as { handoff: HandoffPayload };
  return data.handoff;
}

export async function uploadAudioBlobToHub(
  hubUrl: string,
  token: string,
  filename: string,
  blob: Blob
): Promise<{ ok: boolean; filename?: string; track?: Partial<Track> }> {
  const url = `${normalizeHubUrl(hubUrl)}/api/media/upload`;
  const res = await fetch(url, {
    method: 'POST',
    headers: authHeaders(token, {
      'Content-Type': blob.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(filename),
    }),
    body: blob,
  });
  const data = (await res.json()) as { ok?: boolean; filename?: string; track?: Partial<Track>; error?: string };
  if (!res.ok) throw new Error(data.error || `Upload failed (HTTP ${res.status})`);
  return { ok: Boolean(data.ok), filename: data.filename, track: data.track };
}

export async function rescanHubMedia(hubUrl: string, token: string): Promise<Track[]> {
  const url = `${normalizeHubUrl(hubUrl)}/api/media?rescan=1`;
  const res = await fetch(url, { headers: authHeaders(token) });
  if (!res.ok) throw new Error(`Rescan failed (HTTP ${res.status})`);
  const data = (await res.json()) as { tracks: Partial<Track>[] };
  return hydrateHubTracks(data.tracks || [], hubUrl, token);
}

export async function addHubMusicFolder(
  hubUrl: string,
  token: string,
  folderPath: string
): Promise<{ folders: string[]; count: number }> {
  const url = `${normalizeHubUrl(hubUrl)}/api/folders`;
  const res = await fetch(url, {
    method: 'POST',
    headers: authHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ path: folderPath }),
  });
  const data = (await res.json()) as { folders?: string[]; count?: number; error?: string };
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return { folders: data.folders || [], count: data.count || 0 };
}

export function connectSyncEvents(
  config: SyncConfig,
  handlers: {
    onStateUpdated: (meta: { revision: number; fromDeviceId: string; fromDeviceName: string }) => void;
    onMediaUpdated: () => void;
    onHandoff: (payload: HandoffPayload) => void;
    onDevices: (devices: ConnectedDevice[]) => void;
    onOpen?: () => void;
    onError?: () => void;
  }
): () => void {
  const base = normalizeHubUrl(config.hubUrl);
  if (!base || !config.authToken) return () => undefined;

  const params = new URLSearchParams({
    token: config.authToken,
    deviceId: config.deviceId,
    deviceName: config.deviceName,
    platform: config.platform,
  });

  const es = new EventSource(`${base}/api/events?${params.toString()}`);

  es.addEventListener('welcome', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as { connectedDevices?: ConnectedDevice[] };
      if (data.connectedDevices) handlers.onDevices(data.connectedDevices);
    } catch {
      // ignore parse issue
    }
    handlers.onOpen?.();
  });

  es.addEventListener('state-updated', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as {
        revision: number;
        fromDeviceId: string;
        fromDeviceName: string;
      };
      handlers.onStateUpdated(data);
    } catch {
      // ignore
    }
  });

  es.addEventListener('media-updated', () => handlers.onMediaUpdated());

  es.addEventListener('handoff', (e) => {
    try {
      handlers.onHandoff(JSON.parse((e as MessageEvent).data) as HandoffPayload);
    } catch {
      // ignore
    }
  });

  es.addEventListener('devices', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as { connectedDevices?: ConnectedDevice[] };
      if (data.connectedDevices) handlers.onDevices(data.connectedDevices);
    } catch {
      // ignore
    }
  });

  es.onerror = () => handlers.onError?.();

  return () => es.close();
}
