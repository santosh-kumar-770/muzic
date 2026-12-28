import {
  Disc3,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Smartphone,
} from 'lucide-react';
import type {
  CachedLyricsEntry,
  ExternalMediaSnapshot,
  LyricsLookupStatus,
} from '../types';
import { formatTime } from '../lib/format';
import { LyricsView } from './LyricsView';

interface LiveLyricsViewProps {
  isNative: boolean;
  permissionGranted: boolean | null;
  snapshot: ExternalMediaSnapshot | null;
  displayPosition: number;
  error: string | null;
  lyricsEntry: CachedLyricsEntry | null;
  lyricsStatus: LyricsLookupStatus;
  lyricsMessage: string | null;
  onOpenSettings: () => void;
  onRefresh: () => void;
  onControl: (action: 'play' | 'pause' | 'toggle' | 'next' | 'previous' | 'seek', positionSec?: number) => void;
  onRefetchLyrics: (override?: { title: string; artist: string }) => void;
  onSaveManualLyrics: (rawText: string) => void;
  onOffsetChange: (offsetMs: number) => void;
  onSwitchToLibrary: () => void;
}

export function LiveLyricsView({
  isNative,
  permissionGranted,
  snapshot,
  displayPosition,
  error,
  lyricsEntry,
  lyricsStatus,
  lyricsMessage,
  onOpenSettings,
  onRefresh,
  onControl,
  onRefetchLyrics,
  onSaveManualLyrics,
  onOffsetChange,
  onSwitchToLibrary,
}: LiveLyricsViewProps) {
  // Web / non-Android fallback
  if (!isNative) {
    return (
      <div className="space-y-6 animate-content-fade pb-6">
        <div>
          <h1 className="text-[30px] leading-10 font-medium tracking-[-0.02em] text-white">
            Live Lyrics
          </h1>
          <p className="text-[14px] text-white/65 mt-1">
            Follow Spotify and other Android players with synced lyrics
          </p>
        </div>

        <section className="rounded-[28px] lg-card lg-refract-edge p-6 space-y-4 max-w-[640px]">
          <div className="w-12 h-12 rounded-[16px] lg-raised flex items-center justify-center">
            <Smartphone className="w-6 h-6 text-amber-signal" strokeWidth={1.6} />
          </div>
          <h2 className="text-[20px] font-medium text-white">
            External app detection requires the Android APK
          </h2>
          <p className="text-[14px] text-white/70 leading-6">
            Web browsers cannot read active Spotify or media sessions from other apps. Install the My Muzics Android APK to enable Live Lyrics using Android MediaSession access.
          </p>
          <p className="text-[13px] text-white/55 leading-5">
            While on your Windows laptop, you can still use My Library mode to play local, hub-synced, or streamed music with the exact same synced lyrics engine.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={onSwitchToLibrary}
              className="px-5 h-10 rounded-full lg-btn-primary text-[13px] font-medium"
            >
              Open My Library
            </button>
          </div>
        </section>
      </div>
    );
  }

  // Android Notification Access Onboarding
  if (permissionGranted === false) {
    return (
      <div className="space-y-6 animate-content-fade pb-6">
        <div>
          <h1 className="text-[30px] leading-10 font-medium tracking-[-0.02em] text-white">
            Live Lyrics
          </h1>
          <p className="text-[14px] text-white/65 mt-1">
            One-time setup to follow Spotify and other Android music players
          </p>
        </div>

        <section className="rounded-[28px] lg-card lg-refract-edge p-6 space-y-4 max-w-[640px]">
          <div className="w-12 h-12 rounded-[16px] lg-raised flex items-center justify-center">
            <ShieldCheck className="w-6 h-6 text-ok" strokeWidth={1.6} />
          </div>
          <h2 className="text-[20px] font-medium text-white">
            Enable Notification Access
          </h2>
          <p className="text-[14px] text-white/75 leading-6">
            Android requires Notification Listener permission solely to read active media sessions (song title, artist, album, duration, position, and artwork) from apps like Spotify, YouTube Music, or Poweramp.
          </p>
          <div className="rounded-[18px] bg-black/30 border border-white/12 p-4 text-[13px] text-white/70 space-y-1.5">
            <div className="font-medium text-white">Privacy commitment</div>
            <p>
              My Muzics intentionally does not implement notification text reading. Messages, alerts, emails, and notification bodies are never read, logged, uploaded, or stored.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-5 h-11 rounded-full lg-btn-primary text-[14px] font-medium"
            >
              Open Android settings
            </button>
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-2 px-4 h-11 rounded-full lg-btn text-[13px] text-white"
            >
              <RefreshCw className="w-4 h-4" strokeWidth={1.6} />
              <span>I enabled it</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  const hasTrack = Boolean(snapshot && snapshot.title);
  const progress =
    snapshot && snapshot.duration > 0
      ? Math.min(100, (displayPosition / snapshot.duration) * 100)
      : 0;

  return (
    <div className="flex flex-col h-full min-h-[calc(100dvh-220px)] space-y-4 animate-content-fade pb-6">
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-[28px] leading-9 font-medium tracking-[-0.02em] text-white">
            Live Lyrics
          </h1>
          <p className="text-[13px] text-white/65">
            {hasTrack
              ? `Following ${snapshot!.appLabel} · internal playback paused`
              : 'Waiting for Spotify or another music app to play'}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          aria-label="Refresh active media session"
          className="w-10 h-10 rounded-full lg-btn flex items-center justify-center text-white shrink-0"
        >
          <RefreshCw className="w-4 h-4" strokeWidth={1.6} />
        </button>
      </div>

      {error && (
        <div className="rounded-[18px] lg-card px-4 py-3 text-[13px] text-amber-signal shrink-0">
          {error}
        </div>
      )}

      {!hasTrack ? (
        <section className="rounded-[28px] lg-card lg-refract-edge p-6 text-center space-y-3">
          <Disc3 className="w-10 h-10 text-white/40 mx-auto" strokeWidth={1.4} />
          <h2 className="text-[17px] font-medium text-white">No active external music session</h2>
          <p className="text-[13px] text-white/65 max-w-[400px] mx-auto leading-5">
            Start playing a song in Spotify, YouTube Music, or any Android player, then return to My Muzics for synced lyrics.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={onRefresh}
              className="px-4 h-10 rounded-full lg-btn text-[13px] text-white"
            >
              Check again
            </button>
            <button
              type="button"
              onClick={onSwitchToLibrary}
              className="px-4 h-10 rounded-full lg-btn-primary text-[13px] font-medium"
            >
              Switch to My Library
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* External Now Playing Card */}
          <section className="rounded-[26px] lg-card lg-refract-edge p-4 space-y-3 shrink-0">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-[14px] overflow-hidden border border-white/25 bg-black/40 shrink-0">
                {snapshot!.artworkUrl ? (
                  <img src={snapshot!.artworkUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Disc3 className="w-6 h-6 text-amber-signal" strokeWidth={1.5} />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-ok/20 text-ok">
                    {snapshot!.state === 'playing'
                      ? 'Playing'
                      : snapshot!.state === 'buffering'
                        ? 'Buffering'
                        : 'Paused'}
                  </span>
                  <span className="text-[11px] text-white/50 truncate">{snapshot!.appLabel}</span>
                </div>
                <h2 className="text-[17px] leading-6 font-medium text-white truncate mt-0.5">
                  {snapshot!.title}
                </h2>
                <p className="text-[13px] text-white/65 truncate">
                  {snapshot!.artist || 'Unknown artist'}
                  {snapshot!.album ? ` — ${snapshot!.album}` : ''}
                </p>
              </div>
            </div>

            {/* Scrubber & Controls */}
            <div className="space-y-1">
              <div className="relative flex items-center h-4">
                <div className="absolute inset-x-0 h-[4px] rounded-full bg-white/15 overflow-hidden pointer-events-none">
                  <div
                    className="h-full bg-gradient-to-r from-white via-amber-signal to-amber-signal"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                {snapshot!.canSeek && snapshot!.duration > 0 && (
                  <input
                    type="range"
                    min={0}
                    max={snapshot!.duration}
                    step={0.5}
                    value={Math.min(displayPosition, snapshot!.duration)}
                    onChange={(e) => onControl('seek', Number(e.target.value))}
                    aria-label="Seek external track"
                    className="audio-range relative z-10 w-full h-4 m-0"
                  />
                )}
              </div>
              <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-white/55">
                <span>{formatTime(displayPosition)}</span>
                <span>{snapshot!.duration > 0 ? formatTime(snapshot!.duration) : '--:--'}</span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={!snapshot!.canPrevious}
                onClick={() => onControl('previous')}
                aria-label="Previous track"
                className="w-11 h-11 rounded-full lg-btn flex items-center justify-center text-white disabled:opacity-35"
              >
                <SkipBack className="w-4 h-4" strokeWidth={1.8} />
              </button>
              <button
                type="button"
                disabled={!snapshot!.canPlayPause}
                onClick={() => onControl('toggle')}
                aria-label={snapshot!.state === 'playing' ? 'Pause external player' : 'Play external player'}
                className="w-12 h-12 rounded-full lg-btn-primary flex items-center justify-center disabled:opacity-40"
              >
                {snapshot!.state === 'playing' ? (
                  <Pause className="w-5 h-5" strokeWidth={2.2} />
                ) : (
                  <Play className="w-5 h-5 ml-0.5" strokeWidth={2.2} />
                )}
              </button>
              <button
                type="button"
                disabled={!snapshot!.canNext}
                onClick={() => onControl('next')}
                aria-label="Next track"
                className="w-11 h-11 rounded-full lg-btn flex items-center justify-center text-white disabled:opacity-35"
              >
                <SkipForward className="w-4 h-4" strokeWidth={1.8} />
              </button>
            </div>
          </section>

          {/* Shared Lyrics Engine View */}
          <section className="flex-1 min-h-[300px] rounded-[28px] lg-card lg-refract-edge p-4 flex flex-col overflow-hidden">
            <LyricsView
              title={snapshot!.title}
              artist={snapshot!.artist}
              album={snapshot!.album}
              duration={snapshot!.duration}
              currentTime={displayPosition}
              entry={lyricsEntry}
              status={lyricsStatus}
              statusMessage={lyricsMessage}
              canSeek={snapshot!.canSeek}
              onSeek={(time) => onControl('seek', time)}
              onRefetch={onRefetchLyrics}
              onSaveManual={onSaveManualLyrics}
              onOffsetChange={onOffsetChange}
            />
          </section>
        </>
      )}
    </div>
  );
}
