export type AudioSource = 'studio' | 'local' | 'cached' | 'stream';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number; // seconds
  artworkUrl: string;
  accentHex?: string;
  audioUrl?: string; // direct URL for stream / blob URL when resolved
  source: AudioSource;
  provider?: 'built-in' | 'audius' | 'itunes' | 'custom-url' | 'piped' | 'local-file' | 'hub';
  format?: string; // e.g. "WAV 44.1 kHz", "MP3", "FLAC", "AAC 256k"
  fileSize?: number; // bytes for local/cached tracks
  filename?: string;
  addedAt: number;
  previewOnly?: boolean;
  lrcText?: string;
  synthPresetId?: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface LyricLine {
  time: number; // seconds
  text: string;
}

export interface EqBand {
  frequency: number;
  label: string;
  gain: number; // -12 to +12 dB
}

export type RepeatMode = 'off' | 'all' | 'one';

export interface EqState {
  enabled: boolean;
  preset: string;
  bands: number[]; // gains in dB for [60, 230, 910, 3600, 14000]
  preamp: number; // -6 to +6 dB
}

export interface AppSettings {
  pipedInstance: string;
  preferredProvider: 'audius' | 'itunes';
  autoFetchLyrics: boolean;
  crossfadeNote: boolean;
  defaultSpeed: number;
  // Liquid Glass & Island preferences
  islandMode: 'dynamic' | 'compact' | 'expanded' | 'off';
  islandPosition: 'top' | 'bottom' | 'corner';
  glassIntensity: 'clear' | 'balanced' | 'deep';
  glassTint: 'adaptive' | 'amber' | 'glacier' | 'emerald' | 'rose';
  desktopLyricsPane: boolean;
  ambientBackdrop: boolean;
}

export type NavTab = 'home' | 'search' | 'library' | 'sync' | 'equalizer';

export interface ConnectedDevice {
  deviceId: string;
  deviceName: string;
  platform: string;
  connectedAt: number;
}

export interface HandoffPayload {
  id: string;
  trackId: string;
  track?: Track | null;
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
  lanUrls: { interface: string; address: string; url: string }[];
  mediaCount: number;
  playlistCount: number;
  likedCount: number;
  connectedDevices: ConnectedDevice[];
  musicFolders: string[];
  syncFolder: string;
}

export interface SyncConfig {
  hubUrl: string;
  deviceId: string;
  deviceName: string;
  platform: 'windows' | 'android' | 'web';
  autoSync: boolean;
  lastSyncedAt: number | null;
}

export interface SleepTimerState {
  mode: 'off' | 'duration' | 'end-of-track';
  endsAt: number | null;
}

export interface BackupPayload {
  version: number;
  exportedAt: number;
  likedIds: string[];
  playlists: Playlist[];
  eq: EqState;
  settings: AppSettings;
  tracks: Track[];
}
