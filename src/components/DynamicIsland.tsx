import { useEffect, useState } from 'react';
import {
  Clock,
  Heart,
  Maximize2,
  Pause,
  Play,
  Send,
  SkipBack,
  SkipForward,
  Wifi,
} from 'lucide-react';
import type { AppSettings, HandoffPayload, SleepTimerState, Track } from '../types';
import { audioEngine } from '../lib/audioEngine';
import { formatTime } from '../lib/format';

interface DynamicIslandProps {
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  isLiked: boolean;
  mode: AppSettings['islandMode'];
  position: AppSettings['islandPosition'];
  syncConnected: boolean;
  sleepTimer: SleepTimerState;
  pendingHandoff: HandoffPayload | null;
  toastText: string | null;
  standaloneMiniDeck?: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onToggleLike: () => void;
  onExpandPlayer: () => void;
  onSendHandoff?: () => void;
  onAcceptHandoff?: (h: HandoffPayload) => void;
  onExitMiniDeck?: () => void;
}

export function DynamicIsland({
  track,
  isPlaying,
  currentTime,
  duration,
  isLiked,
  mode,
  position,
  syncConnected,
  sleepTimer,
  pendingHandoff,
  toastText,
  standaloneMiniDeck = false,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleLike,
  onExpandPlayer,
  onSendHandoff,
  onAcceptHandoff,
  onExitMiniDeck,
}: DynamicIslandProps) {
  const [expanded, setExpanded] = useState(mode === 'expanded' || standaloneMiniDeck);
  const [bars, setBars] = useState<number[]>([0.2, 0.5, 0.35, 0.65]);
  const [autoPulse, setAutoPulse] = useState(false);

  // Respect explicit mode changes
  useEffect(() => {
    if (standaloneMiniDeck || mode === 'expanded') {
      setExpanded(true);
    } else if (mode === 'compact') {
      setExpanded(false);
    }
  }, [mode, standaloneMiniDeck]);

  // Dynamic auto-peek on track change or incoming handoff
  useEffect(() => {
    if (mode !== 'dynamic' || standaloneMiniDeck) return;
    if (!track && !pendingHandoff) return;
    setAutoPulse(true);
    const t = window.setTimeout(() => setAutoPulse(false), 3000);
    return () => window.clearTimeout(t);
  }, [track?.id, pendingHandoff?.id, mode, standaloneMiniDeck]);

  // Live micro waveform bars inside the Island
  useEffect(() => {
    if (!isPlaying) {
      setBars([0.2, 0.28, 0.24, 0.2]);
      return;
    }
    let raf = 0;
    let last = 0;
    const tick = (t: number) => {
      if (t - last > 90) {
        const raw = audioEngine.getLevelBars(4);
        setBars(raw.map((v) => Math.max(0.18, Math.min(1, v * 1.15))));
        last = t;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

  if (!standaloneMiniDeck && (mode === 'off' || !track)) return null;

  const isExpandedView =
    standaloneMiniDeck ||
    mode === 'expanded' ||
    expanded ||
    Boolean(pendingHandoff) ||
    (mode === 'dynamic' && autoPulse);

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const posClass = standaloneMiniDeck
    ? 'fixed inset-0 z-50 flex items-center justify-center p-6'
    : position === 'bottom'
      ? 'fixed left-1/2 -translate-x-1/2 z-40 bottom-[162px] md:bottom-[104px]'
      : position === 'corner'
        ? 'fixed z-40 top-[calc(env(safe-area-inset-top)+12px)] right-4'
        : 'fixed left-1/2 -translate-x-1/2 z-40 top-[calc(env(safe-area-inset-top)+10px)]';

  const handleToggleExpand = () => {
    if (standaloneMiniDeck || mode === 'expanded') return;
    setExpanded((e) => !e);
    setAutoPulse(false);
  };

  return (
    <div className={`${posClass} pointer-events-none`}>
      <div
        className={`lg-island lg-refract-edge pointer-events-auto text-ink overflow-hidden ${
          isExpandedView
            ? standaloneMiniDeck
              ? 'w-[min(420px,calc(100vw-32px))] rounded-[32px] p-5'
              : 'w-[min(352px,calc(100vw-24px))] rounded-[28px] p-3.5'
            : 'w-[228px] sm:w-[248px] rounded-full px-2.5 py-1.5 cursor-pointer hover:scale-[1.02]'
        }`}
        role="region"
        aria-label="Dynamic Island music controller"
      >
        {/* Compact Pill State */}
        {!isExpandedView && track && (
          <button
            type="button"
            onClick={handleToggleExpand}
            className="w-full flex items-center justify-between gap-2.5 text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-full overflow-hidden border border-white/25 shrink-0">
                <img
                  src={track.artworkUrl}
                  alt=""
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <div className="truncate text-[12px] font-medium leading-4 text-white">
                  {toastText || track.title}
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[10px] leading-3 text-white/60 tabular-nums">
                  {syncConnected && (
                    <span className="w-1.5 h-1.5 rounded-full bg-ok" aria-hidden="true" />
                  )}
                  <span>{formatTime(currentTime)}</span>
                </div>
              </div>
            </div>

            <div className="flex items-end gap-[2.5px] h-4 shrink-0 pr-0.5" aria-hidden="true">
              {bars.map((b, i) => (
                <span
                  key={i}
                  className={`w-[2.5px] rounded-full transition-[height] duration-100 ${
                    isPlaying ? 'bg-amber-signal' : 'bg-white/40'
                  }`}
                  style={{ height: `${Math.max(4, Math.round(b * 15))}px` }}
                />
              ))}
            </div>
          </button>
        )}

        {/* Expanded Morph State */}
        {isExpandedView && track && (
          <div className="space-y-3">
            {/* Incoming Handoff Quick Banner */}
            {pendingHandoff && onAcceptHandoff && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[16px] bg-amber-signal/20 border border-amber-signal/40">
                <div className="min-w-0">
                  <div className="font-mono text-[10px] text-amber-signal truncate">
                    From {pendingHandoff.fromDeviceName}
                  </div>
                  <div className="text-[12px] text-white truncate">
                    Resume at {formatTime(pendingHandoff.position)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onAcceptHandoff(pendingHandoff)}
                  className="px-2.5 h-7 rounded-full bg-amber-signal text-[#0b0e15] text-[11px] font-semibold shrink-0"
                >
                  Resume
                </button>
              </div>
            )}

            {/* Top Track Info Row */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onExpandPlayer}
                aria-label="Open full player"
                className={`${
                  standaloneMiniDeck ? 'w-16 h-16 rounded-[18px]' : 'w-12 h-12 rounded-[14px]'
                } overflow-hidden border border-white/25 shrink-0 bg-black/40`}
              >
                <img
                  src={track.artworkUrl}
                  alt=""
                  className="w-full h-full object-cover"
                />
              </button>

              <button
                type="button"
                onClick={handleToggleExpand}
                className="min-w-0 flex-1 text-left"
              >
                <div
                  className={`truncate font-medium text-white ${
                    standaloneMiniDeck ? 'text-[17px] leading-6' : 'text-[14px] leading-5'
                  }`}
                >
                  {track.title}
                </div>
                <div className="truncate text-[12px] text-white/65">
                  {toastText || track.artist}
                </div>
                <div className="flex items-center gap-2 mt-0.5 font-mono text-[10px] text-white/55">
                  {syncConnected && (
                    <span className="inline-flex items-center gap-1 text-ok">
                      <Wifi className="w-3 h-3" strokeWidth={1.75} />
                      <span>Synced</span>
                    </span>
                  )}
                  {sleepTimer.mode !== 'off' && (
                    <span className="inline-flex items-center gap-1 text-amber-signal">
                      <Clock className="w-3 h-3" strokeWidth={1.75} />
                      <span>Timer</span>
                    </span>
                  )}
                </div>
              </button>

              <div className="flex items-end gap-[3px] h-5 shrink-0" aria-hidden="true">
                {bars.map((b, i) => (
                  <span
                    key={i}
                    className={`w-[3px] rounded-full transition-[height] duration-100 ${
                      isPlaying ? 'bg-amber-signal' : 'bg-white/35'
                    }`}
                    style={{ height: `${Math.max(4, Math.round(b * 18))}px` }}
                  />
                ))}
              </div>
            </div>

            {/* Glass Scrubber */}
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] tabular-nums text-white/60 w-9 text-right">
                {formatTime(currentTime)}
              </span>
              <div className="relative flex-1 flex items-center h-4">
                <div className="absolute inset-x-0 h-[4px] rounded-full bg-white/15 overflow-hidden pointer-events-none">
                  <div
                    className="h-full bg-gradient-to-r from-white via-amber-signal to-amber-signal"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={duration > 0 ? duration : 1}
                  step={0.1}
                  value={Math.min(currentTime, duration > 0 ? duration : 1)}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label="Seek position"
                  className="audio-range relative z-10 w-full h-4 m-0"
                />
              </div>
              <span className="font-mono text-[10px] tabular-nums text-white/60 w-9">
                {duration > 0 ? formatTime(duration) : '--:--'}
              </span>
            </div>

            {/* Fluid Transport Row */}
            <div className="flex items-center justify-between pt-0.5">
              <button
                type="button"
                onClick={onToggleLike}
                aria-label={isLiked ? 'Unlike' : 'Like'}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                  isLiked
                    ? 'text-amber-signal bg-white/12'
                    : 'text-white/70 hover:text-white hover:bg-white/10'
                }`}
              >
                <Heart className="w-4 h-4" strokeWidth={1.6} fill={isLiked ? 'currentColor' : 'none'} />
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Previous track"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white/85 hover:bg-white/12 transition-colors active:scale-95"
                >
                  <SkipBack className="w-4 h-4" strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-11 h-11 rounded-full lg-btn-primary flex items-center justify-center"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4" strokeWidth={2.2} />
                  ) : (
                    <Play className="w-4 h-4 ml-0.5" strokeWidth={2.2} />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next track"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white/85 hover:bg-white/12 transition-colors active:scale-95"
                >
                  <SkipForward className="w-4 h-4" strokeWidth={1.8} />
                </button>
              </div>

              <div className="flex items-center gap-1">
                {syncConnected && onSendHandoff && (
                  <button
                    type="button"
                    onClick={onSendHandoff}
                    title="Send playback to other device"
                    aria-label="Send playback to other device"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-amber-signal hover:bg-white/10 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" strokeWidth={1.7} />
                  </button>
                )}

                {standaloneMiniDeck && onExitMiniDeck ? (
                  <button
                    type="button"
                    onClick={onExitMiniDeck}
                    title="Return to full desktop app"
                    aria-label="Return to full desktop app"
                    className="w-9 h-9 rounded-full lg-btn flex items-center justify-center text-white"
                  >
                    <Maximize2 className="w-4 h-4" strokeWidth={1.6} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onExpandPlayer}
                    title="Open full player"
                    aria-label="Open full player"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
