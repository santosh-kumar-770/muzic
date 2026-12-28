import { useState } from 'react';
import {
  ArrowLeft,
  FolderPlus,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  RefreshCw,
  Send,
  ShieldAlert,
  Smartphone,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  ConnectedDevice,
  HandoffPayload,
  HubStatus,
  SyncConfig,
  Track,
} from '../types';
import { formatBytes, formatTime } from '../lib/format';
import { TrackRow } from './TrackRow';

interface SyncViewProps {
  config: SyncConfig;
  hubStatus: HubStatus | null;
  connected: boolean;
  needsPairing: boolean;
  syncing: boolean;
  connectedDevices: ConnectedDevice[];
  hubTracks: Track[];
  localTracks: Track[];
  currentTrack: Track | null;
  currentTime: number;
  isPlaying: boolean;
  likedIds: string[];
  cachingId: string | null;
  uploadingId: string | null;
  pendingHandoff: HandoffPayload | null;
  onBack?: () => void;
  onConfigChange: (next: SyncConfig) => void;
  onConnectAndSync: (hubUrlOverride?: string) => void;
  onPair: (hubUrl: string, pairingCode: string) => void;
  onUnpair: () => void;
  onRescanHub: () => void;
  onAddHubFolder: (folderPath: string) => void;
  onSendHandoff: () => void;
  onAcceptHandoff: (handoff: HandoffPayload) => void;
  onDismissHandoff: () => void;
  onUploadLocalTrack: (track: Track) => void;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onOpenPlaylistPicker: (track: Track) => void;
  onCacheTrack: (track: Track) => void;
}

export function SyncView({
  config,
  hubStatus,
  connected,
  needsPairing,
  syncing,
  connectedDevices,
  hubTracks,
  localTracks,
  currentTrack,
  currentTime,
  isPlaying,
  likedIds,
  cachingId,
  uploadingId,
  pendingHandoff,
  onBack,
  onConfigChange,
  onConnectAndSync,
  onPair,
  onUnpair,
  onRescanHub,
  onAddHubFolder,
  onSendHandoff,
  onAcceptHandoff,
  onDismissHandoff,
  onUploadLocalTrack,
  onPlayTrack,
  onToggleLike,
  onOpenPlaylistPicker,
  onCacheTrack,
}: SyncViewProps) {
  const [urlDraft, setUrlDraft] = useState(config.hubUrl);
  const [pairCode, setPairCode] = useState('');
  const [folderDraft, setFolderDraft] = useState('');

  return (
    <div className="space-y-6 animate-content-fade pb-6">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 h-8 rounded-full lg-btn text-[12px] text-white/85"
        >
          <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.7} />
          <span>Back to More</span>
        </button>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-[28px] leading-9 font-medium tracking-[-0.02em] text-white">
              Wi-Fi Sync
            </h1>
            <span className="font-mono text-[10px] px-2.5 py-0.5 rounded-full bg-amber-signal/20 text-amber-signal border border-amber-signal/35">
              Experimental LAN
            </span>
          </div>
          <p className="text-[14px] text-white/65 mt-1">
            Token-paired sync between your Windows Hub and Android phone over home Wi-Fi
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 px-3.5 h-10 rounded-full lg-pill font-mono text-[12px] whitespace-nowrap ${
              connected ? 'text-ok border-ok/35' : 'text-white/55'
            }`}
          >
            {connected ? <Wifi className="w-3.5 h-3.5" strokeWidth={1.8} /> : <WifiOff className="w-3.5 h-3.5" strokeWidth={1.8} />}
            <span>{connected ? 'Paired & Connected' : 'Disconnected'}</span>
          </span>

          {config.authToken && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => onConnectAndSync(urlDraft)}
              className="inline-flex items-center gap-2 px-4 h-10 rounded-full lg-btn-primary text-[13px] font-medium whitespace-nowrap disabled:opacity-50"
            >
              {syncing ? <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.8} /> : <RefreshCw className="w-4 h-4" strokeWidth={1.8} />}
              <span>Sync now</span>
            </button>
          )}
        </div>
      </div>

      {/* Honest security note */}
      <div className="rounded-[20px] lg-card p-3.5 flex items-start gap-2.5 text-[12px] text-white/70 leading-5">
        <ShieldAlert className="w-4 h-4 text-amber-signal shrink-0 mt-0.5" strokeWidth={1.7} />
        <p>
          LAN sync uses pairing tokens stored as SHA-256 hashes on Windows and restricted CORS, but runs over plain HTTP on your local Wi-Fi (no TLS encryption). Use only on a trusted private home network.
        </p>
      </div>

      {pendingHandoff && (
        <div className="rounded-[24px] lg-card border-amber-signal/45 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-mono text-[11px] text-amber-signal">
              Handoff from {pendingHandoff.fromDeviceName}
            </div>
            <div className="text-[15px] font-medium text-white truncate mt-0.5">
              {pendingHandoff.track?.title || 'Track'} — resume at{' '}
              <span className="font-mono tabular-nums">{formatTime(pendingHandoff.position)}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onDismissHandoff} className="px-3.5 h-8 rounded-full lg-btn text-[13px] text-white">
              Dismiss
            </button>
            <button type="button" onClick={() => onAcceptHandoff(pendingHandoff)} className="px-4 h-8 rounded-full bg-amber-signal text-[#0b0e15] text-[13px] font-semibold">
              Resume here
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-[26px] lg-card lg-refract-edge p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-medium text-white">Hub connection & pairing</h2>
            {config.authToken && (
              <button
                type="button"
                onClick={onUnpair}
                className="inline-flex items-center gap-1 px-2.5 h-7 rounded-full lg-btn text-[11px] text-white/75 hover:text-bad"
              >
                <LogOut className="w-3 h-3" strokeWidth={1.7} />
                <span>Unpair</span>
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="hub-url" className="block text-[13px] text-white/70">
              Windows Hub URL
            </label>
            <input
              id="hub-url"
              type="url"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="http://192.168.1.5:4747"
              className="w-full h-10 px-4 rounded-full lg-input font-mono text-[13px] text-white placeholder:text-white/40"
            />
          </div>

          {(!config.authToken || needsPairing) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onPair(urlDraft, pairCode);
                setPairCode('');
              }}
              className="space-y-2 p-3.5 rounded-[18px] bg-black/30 border border-white/12"
            >
              <div className="flex items-center gap-1.5 text-[12px] text-white font-medium">
                <KeyRound className="w-3.5 h-3.5 text-amber-signal" strokeWidth={1.7} />
                <span>Pair this device</span>
              </div>
              <p className="text-[12px] text-white/60 leading-4">
                Start <code className="font-mono text-white/85">Start-MyMuzics-Hub.bat</code> on Windows and enter the 6-digit pairing code shown in its terminal.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pairCode}
                  onChange={(e) => setPairCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit code"
                  aria-label="6-digit pairing code"
                  className="flex-1 h-10 px-4 rounded-full lg-input font-mono tracking-widest text-[14px] text-white placeholder:text-white/35 placeholder:tracking-normal"
                />
                <button
                  type="submit"
                  disabled={pairCode.length < 6 || syncing}
                  className="px-4 h-10 rounded-full lg-btn-primary text-[13px] font-medium disabled:opacity-40 whitespace-nowrap"
                >
                  Pair
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label htmlFor="device-name" className="block text-[12px] text-white/55">
                Device name
              </label>
              <input
                id="device-name"
                type="text"
                value={config.deviceName}
                onChange={(e) => onConfigChange({ ...config, deviceName: e.target.value })}
                className="w-full h-9 px-3.5 rounded-full lg-input text-[13px] text-white"
              />
            </div>

            <label className="flex items-center justify-between gap-2 px-3.5 h-9 mt-auto rounded-full lg-input cursor-pointer whitespace-nowrap">
              <span className="text-[13px] text-white/75">Auto-sync</span>
              <input
                type="checkbox"
                checked={config.autoSync}
                onChange={(e) => onConfigChange({ ...config, autoSync: e.target.checked })}
                className="w-4 h-4 accent-[#e8a246]"
              />
            </label>
          </div>
        </section>

        <section className="rounded-[26px] lg-card lg-refract-edge p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-medium text-white">Connected devices</h2>
              <span className="font-mono text-[12px] text-white/55 tabular-nums">
                {connectedDevices.length} online
              </span>
            </div>

            {connectedDevices.length === 0 ? (
              <div className="rounded-[18px] bg-black/25 border border-white/10 py-6 text-center text-[13px] text-white/55">
                No paired devices online yet
              </div>
            ) : (
              <div className="space-y-2">
                {connectedDevices.map((dev) => (
                  <div key={dev.deviceId} className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[16px] lg-raised">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {dev.platform === 'android' ? (
                        <Smartphone className="w-4 h-4 text-amber-signal shrink-0" strokeWidth={1.6} />
                      ) : (
                        <Laptop className="w-4 h-4 text-white/80 shrink-0" strokeWidth={1.6} />
                      )}
                      <span className="truncate text-[14px] text-white">{dev.deviceName}</span>
                    </div>
                    <span className="font-mono text-[11px] text-ok shrink-0">
                      {dev.deviceId === config.deviceId ? 'This device' : 'Online'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-white/10 space-y-2.5">
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-white/70">Playback handoff</span>
              {currentTrack && (
                <span className="font-mono text-[11px] text-white/55 tabular-nums">
                  {formatTime(currentTime)}
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={!connected || !currentTrack}
              onClick={onSendHandoff}
              className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-full lg-btn text-[13px] font-medium text-white disabled:opacity-40"
            >
              <Send className="w-4 h-4 text-amber-signal" strokeWidth={1.6} />
              <span>Send current track to other device</span>
            </button>
            {config.lastSyncedAt && (
              <div className="font-mono text-[11px] text-white/50 text-center">
                Last synced {new Date(config.lastSyncedAt).toLocaleTimeString()} · rev {config.lastRevision}
              </div>
            )}
          </div>
        </section>
      </div>

      {connected && (
        <section className="rounded-[26px] lg-card lg-refract-edge p-5 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-[15px] font-medium text-white">Laptop music folders</h2>
              <p className="text-[12px] text-white/55 mt-0.5">
                {hubStatus?.musicFolders?.join(' · ') || 'Default sync-data\\music and Windows Music folder'}
              </p>
            </div>
            <button type="button" onClick={onRescanHub} className="inline-flex items-center gap-1.5 px-3.5 h-8 rounded-full lg-btn text-[12px] text-white whitespace-nowrap">
              <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Rescan</span>
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!folderDraft.trim()) return;
              onAddHubFolder(folderDraft.trim());
              setFolderDraft('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={folderDraft}
              onChange={(e) => setFolderDraft(e.target.value)}
              placeholder="C:\Users\you\Music\Favorites"
              className="flex-1 h-10 px-4 rounded-full lg-input font-mono text-[12px] text-white placeholder:text-white/40"
            />
            <button type="submit" disabled={!folderDraft.trim()} className="inline-flex items-center gap-1.5 px-4 h-10 rounded-full lg-btn text-[13px] text-white whitespace-nowrap disabled:opacity-40">
              <FolderPlus className="w-4 h-4" strokeWidth={1.6} />
              <span>Add folder</span>
            </button>
          </form>
        </section>
      )}

      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[16px] font-medium text-white">Files on Windows laptop</h2>
          <span className="font-mono text-[12px] text-white/50 tabular-nums">{hubTracks.length} files</span>
        </div>
        <div className="rounded-[26px] lg-card lg-refract-edge p-2 space-y-0.5">
          {hubTracks.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-white/55">
              {connected
                ? 'Add MP3/FLAC/WAV files to sync-data\\music or your Windows Music folder, then click Rescan'
                : 'Pair with your Windows Sync Hub to browse laptop audio files'}
            </div>
          ) : (
            hubTracks.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked={likedIds.includes(track.id)}
                isCaching={cachingId === track.id}
                onPlay={(t) => onPlayTrack(t, hubTracks)}
                onToggleLike={onToggleLike}
                onOpenPlaylistPicker={onOpenPlaylistPicker}
                onCacheTrack={onCacheTrack}
              />
            ))
          )}
        </div>
      </section>

      {connected && localTracks.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[16px] font-medium text-white">Upload local files to laptop</h2>
            <span className="font-mono text-[12px] text-white/50 tabular-nums">{localTracks.length} local</span>
          </div>
          <div className="rounded-[26px] lg-card p-2 space-y-1">
            {localTracks.map((track) => (
              <div key={track.id} className="flex items-center justify-between gap-3 px-3 py-2 rounded-[16px] hover:bg-white/5">
                <div className="min-w-0">
                  <div className="truncate text-[14px] text-white">{track.title}</div>
                  <div className="font-mono text-[11px] text-white/50">
                    {track.format || 'AUDIO'} · {formatBytes(track.fileSize || 0)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={uploadingId === track.id}
                  onClick={() => onUploadLocalTrack(track)}
                  className="inline-flex items-center gap-1.5 px-3.5 h-8 rounded-full lg-btn text-[12px] text-white disabled:opacity-50 shrink-0"
                >
                  {uploadingId === track.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.6} /> : <Upload className="w-3.5 h-3.5" strokeWidth={1.6} />}
                  <span>Send</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
