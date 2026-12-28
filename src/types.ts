export type PlaybackMode = 'live' | 'library';

export type TrackOrigin = 'local' | 'cached' | 'stream' | 'hub' | 'sample';

/** Pure musical identity & metadata — independent of playback source. */
export interface TrackIdentity {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number; // seconds, 0 if unknown
  artworkUrl: string;
  accentHex?: string;
}

/** Source / playback availability details. */
export interface TrackPlayback {
  origin: TrackOrigin;
  provider: 'local-file' | 'audius' | 'itunes' | 'custom-url' | 'hub' | 'sample';
  audioUrl?: string;
  format?: string;
  fileSize?: number;
  contentHash?: string; // SHA-256 hex for import deduplication
  filename?: string;
  previewOnly?: boolean;
  samplePresetId?: string;
  blobKey?: string; // IndexedDB key (kept separate from cached blobs)
  blobStore?: 'local' | 'cached';
}

/** Unified Track combining metadata with playback metadata. */
export interface Track extends TrackIdentity {
  origin: TrackOrigin;
  provider: TrackPlayback['provider'];
  audioUrl?: string;
  format?: string;
  fileSize?: number;
  contentHash?: string;
  filename?: string;
  previewOnly?: boolean;
  samplePresetId?: string;
  blobKey?: string;
  blobStore?: 'local' | 'cached';
  embeddedLyrics?: string;
  addedAt: number;
  /** Optional display alias for backwards compatibility when importing v1 backups. */
  source?: 'studio' | 'local' | 'cached' | 'stream';
  synthPresetId?: string;
  lrcText?: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface WordTimestamp {
  time: number; // seconds
  text: string;
}

export interface LyricLine {
  time: number; // seconds (already adjusted by [offset:] tag)
  text: string;
  instrumental?: boolean;
  words?: WordTimestamp[];
}

export interface ParsedLyrics {
  synced: boolean;
  lines: LyricLine[];
  plainLines: string[];
  offsetMs: number;
}

export type LyricsSource = 'lrclib-exact' | 'lrclib-search' | 'embedded' | 'manual' | 'none';

export interface CachedLyricsEntry {
  cacheKey: string; // normalized artist::title
  trackId?: string;
  queryTitle: string;
  queryArtist: string;
  queryAlbum?: string;
  rawText: string;
  synced: boolean;
  source: LyricsSource;
  offsetMs: number; // user-configured per-track timing adjustment
  matchedTitle?: string;
  matchedArtist?: string;
  matchedAlbum?: string;
  matchedDuration?: number;
  score?: number;
  updatedAt: number;
}

export type LyricsLookupStatus =
  | 'idle'
  | 'loading'
  | 'found'
  | 'plain-only'
  | 'not-found'
  | 'rate-limited'
  | 'error';

export type ExternalPlaybackState =
  | 'playing'
  | 'paused'
  | 'buffering'
  | 'stopped'
  | 'none';

export interface ExternalMediaSnapshot {
  packageName: string;
  appLabel: string;
  title: string;
  artist: string;
  album: string;
  duration: number; // seconds
  position: number; // seconds at snapshot time
  state: ExternalPlaybackState;
  playbackSpeed: number;
  updatedAt: number; // epoch ms when snapshot was captured
  artworkUrl?: string;
  artworkKey?: string;
  canPlayPause: boolean;
  canNext: boolean;
  canPrevious: boolean;
  canSeek: boolean;
}

export interface SharedNowPlaying {
  mode: PlaybackMode;
  trackKey: string; // cacheKey or trackId
  trackId?: string;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string;
  duration: number;
  position: number;
  isPlaying: boolean;
  originLabel: string;
  accentHex?: string;
}

export type RepeatMode = 'off' | 'all' | 'one';

export interface EqState {
  enabled: boolean;
  preset: string;
  bands: number[]; // gains in dB for [60, 230, 910, 3600, 14000]
  preamp: number; // -6 to +6 dB
}

export interface AppSettings {
  preferredProvider: 'audius' | 'itunes';
  autoFetchLyrics: boolean;
  defaultSpeed: number;
  islandMode: 'dynamic' | 'compact' | 'expanded' | 'off';
  islandPosition: 'top' | 'bottom' | 'corner';
  glassIntensity: 'clear' | 'balanced' | 'deep';
  glassTint: 'adaptive' | 'amber' | 'glacier' | 'emerald' | 'rose';
  desktopLyricsPane: boolean;
  ambientBackdrop: boolean;
  defaultMode: PlaybackMode;
}

export type NavTab =
  | 'home'
  | 'live'
  | 'library'
  | 'search'
  | 'more'
  | 'sync'
  | 'equalizer'
  | 'appearance'
  | 'sources'
  | 'storage'
  | 'settings';

export interface SleepTimerState {
  mode: 'off' | 'duration' | 'end-of-track';
  endsAt: number | null;
}

export interface ConnectedDevice {
  deviceId: string;
  deviceName: string;
  platform: string;
  connectedAt: number;
}

export interface HandoffPayload {
  id: string;
  trackId: string;
  track?: Partial<Track> | null;
  position: number;
  isPlaying: boolean;
  fromDeviceId: string;
  fromDeviceName: string;
  createdAt: number;
}

export interface HubStatus {
  ok: boolean;
  deviceName: string;
  revision: number;
  authRequired: boolean;
  authenticated: boolean;
  mediaCount: number;
  playlistCount: number;
  likedCount: number;
  connectedDevices?: ConnectedDevice[];
  musicFolders?: string[];
  syncFolder?: string;
}

export interface SyncConfig {
  hubUrl: string;
  deviceId: string;
  deviceName: string;
  platform: 'windows' | 'android' | 'web';
  authToken: string;
  autoSync: boolean;
  lastSyncedAt: number | null;
  lastRevision: number;
}

export interface BackupPayloadV2 {
  schemaVersion: 2;
  exportedAt: number;
  appName: 'My Muzics';
  includes: string[];
  excludes: string[];
  likedIds: string[];
  playlists: Playlist[];
  recentIds: string[];
  eq: EqState;
  settings: AppSettings;
  tracks: Track[]; // stream/hub/local metadata only (no audio binaries)
  lyricsCache: CachedLyricsEntry[];
}
