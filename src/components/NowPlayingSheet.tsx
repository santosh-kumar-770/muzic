import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Clock,
  Disc3,
  Download,
  Heart,
  ListMusic,
  ListPlus,
  Loader2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  TextQuote,
  Trash2,
} from 'lucide-react';
import type { RepeatMode, SleepTimerState, Track } from '../types';
import { findActiveLyricIndex, formatTime, parseLrc } from '../lib/format';
import { SourceBadge } from './SourceBadge';
import { audioEngine } from '../lib/audioEngine';

type SheetPanel = 'art' | 'lyrics' | 'queue';

interface NowPlayingSheetProps {
  open: boolean;
  track: Track | null;
  queue: Track[];
  queueIndex: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  isLiked: boolean;
  isCaching: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  playbackRate: number;
  sleepTimer: SleepTimerState;
  lyricsRaw: string | null;
  lyricsLoading: boolean;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onToggleLike: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onSetSpeed: (rate: number) => void;
  onSetSleepTimer: (mode: SleepTimerState['mode'], minutes?: number) => void;
  onCacheTrack: (track: Track) => void;
  onOpenPlaylistPicker: (track: Track) => void;
  onOpenEqualizer: () => void;
  onSaveLyrics: (trackId: string, raw: string) => void;
  onFetchLyrics: (track: Track) => void;
  onPlayQueueIndex: (idx: number) => void;
  onMoveQueueItem: (from: number, to: number) => void;
  onRemoveQueueItem: (idx: number) => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

export function NowPlayingSheet({
  open,
  track,
  queue,
  queueIndex,
  isPlaying,
  currentTime,
  duration,
  isLiked,
  isCaching,
  shuffle,
  repeat,
  playbackRate,
  sleepTimer,
  lyricsRaw,
  lyricsLoading,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleLike,
  onToggleShuffle,
  onCycleRepeat,
  onSetSpeed,
  onSetSleepTimer,
  onCacheTrack,
  onOpenPlaylistPicker,
  onOpenEqualizer,
  onSaveLyrics,
  onFetchLyrics,
  onPlayQueueIndex,
  onMoveQueueItem,
  onRemoveQueueItem,
}: NowPlayingSheetProps) {
  const [panel, setPanel] = useState<SheetPanel>('art');
  const [editingLyrics, setEditingLyrics] = useState(false);
  const [draftLyrics, setDraftLyrics] = useState('');
  const [showTimerMenu, setShowTimerMenu] = useState(false);
  const [levels, setLevels] = useState<number[]>(() => Array.from({ length: 18 }, () => 0.1));
  const [nowMs, setNowMs] = useState(Date.now());
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !isPlaying) {
      setLevels(Array.from({ length: 18 }, () => 0.08));
      return;
    }
    let raf = 0;
    let last = 0;
    const tick = (t: number) => {
      if (t - last > 75) {
        setLevels(audioEngine.getLevelBars(18));
        last = t;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open, isPlaying]);

  useEffect(() => {
    if (!open || sleepTimer.mode !== 'duration') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open, sleepTimer.mode]);

  const syncedLines = useMemo(() => (lyricsRaw ? parseLrc(lyricsRaw) : []), [lyricsRaw]);
  const plainLines = useMemo(() => {
    if (!lyricsRaw || syncedLines.length > 0) return [];
    return lyricsRaw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
  }, [lyricsRaw, syncedLines.length]);

  const activeLyricIdx = useMemo(
    () => findActiveLyricIndex(syncedLines, currentTime),
    [syncedLines, currentTime]
  );

  useEffect(() => {
    if (panel === 'lyrics' && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [activeLyricIdx, panel]);

  if (!open || !track) return null;

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const remainingTimerSec =
    sleepTimer.mode === 'duration' && sleepTimer.endsAt
      ? Math.max(0, Math.floor((sleepTimer.endsAt - nowMs) / 1000))
      : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Now playing"
      className="fixed inset-0 z-50 flex flex-col animate-sheet-rise bg-black/55 backdrop-blur-3xl saturate-150"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      {/* Floating Header */}
      <header className="flex items-center justify-between px-4 md:px-6 h-16 shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close player"
          className="w-10 h-10 flex items-center justify-center rounded-full lg-btn text-white"
        >
          <ChevronDown className="w-5 h-5" strokeWidth={1.6} />
        </button>

        <div className="inline-flex items-center p-1 rounded-full lg-pill lg-refract-edge">
          {(
            [
              { id: 'art', label: 'Player', icon: Disc3 },
              { id: 'lyrics', label: 'Lyrics', icon: TextQuote },
              { id: 'queue', label: `Queue (${queue.length})`, icon: ListMusic },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = panel === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setPanel(id)}
                className={`inline-flex items-center gap-1.5 px-3.5 h-8 rounded-full text-[13px] font-medium transition-all ${
                  active ? 'lg-raised text-white' : 'text-white/60 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenEqualizer();
          }}
          title="Open equalizer"
          aria-label="Open equalizer"
          className="w-10 h-10 flex items-center justify-center rounded-full lg-btn text-white"
        >
          <SlidersHorizontal className="w-4 h-4" strokeWidth={1.6} />
        </button>
      </header>

      {/* Main Content Stage */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-between px-4 pb-5 md:pb-8 overflow-hidden max-w-[540px] w-full mx-auto">
        {panel === 'art' && (
          <div className="flex-1 min-h-0 w-full flex flex-col items-center justify-center gap-6">
            <div className="relative w-full max-w-[304px] sm:max-w-[336px] aspect-square rounded-[32px] p-3.5 lg-card lg-refract-edge">
              <div className="w-full h-full rounded-[22px] overflow-hidden border border-white/25 bg-black/40 shadow-2xl">
                <img
                  src={track.artworkUrl}
                  alt={`${track.title} artwork`}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div
              className="flex items-end justify-center gap-1.5 h-8 px-4 py-1.5 rounded-full lg-pill"
              aria-hidden="true"
            >
              {levels.map((level, idx) => (
                <span
                  key={idx}
                  className={`w-1.5 rounded-full transition-[height,opacity] duration-100 ${
                    isPlaying ? 'bg-amber-signal' : 'bg-white/30'
                  }`}
                  style={{
                    height: `${Math.max(4, Math.round(level * 20))}px`,
                    opacity: isPlaying ? 0.45 + level * 0.55 : 0.4,
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {panel === 'lyrics' && (
          <div className="flex-1 min-h-0 w-full flex flex-col lg-card lg-refract-edge rounded-[28px] p-4 my-2 overflow-hidden">
            <div className="flex items-center justify-between mb-3 shrink-0">
              <span className="text-[13px] text-white/70">
                {syncedLines.length > 0
                  ? 'Synced lyrics · tap to seek'
                  : plainLines.length > 0
                    ? 'Plain lyrics'
                    : 'No lyrics loaded'}
              </span>
              <div className="flex items-center gap-2">
                {!editingLyrics && (
                  <button
                    type="button"
                    onClick={() => onFetchLyrics(track)}
                    disabled={lyricsLoading}
                    className="text-[12px] px-3 h-7 rounded-full lg-btn text-white disabled:opacity-50"
                  >
                    {lyricsLoading ? 'Searching' : 'Fetch LRCLIB'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (editingLyrics) {
                      onSaveLyrics(track.id, draftLyrics);
                      setEditingLyrics(false);
                    } else {
                      setDraftLyrics(lyricsRaw || '');
                      setEditingLyrics(true);
                    }
                  }}
                  className="text-[12px] px-3 h-7 rounded-full lg-btn-primary font-medium"
                >
                  {editingLyrics ? 'Save LRC' : 'Edit'}
                </button>
              </div>
            </div>

            {editingLyrics ? (
              <textarea
                value={draftLyrics}
                onChange={(e) => setDraftLyrics(e.target.value)}
                placeholder="[00:00.00] Paste synced LRC lyrics or plain text here"
                className="flex-1 w-full rounded-[18px] lg-input p-4 font-mono text-[13px] leading-6 text-white placeholder:text-white/40 resize-none"
              />
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto scroll-area pr-1 space-y-1.5 py-4">
                {lyricsLoading && (
                  <div className="flex items-center justify-center gap-2 text-white/60 py-12 text-sm">
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.6} />
                    <span>Fetching lyrics from LRCLIB</span>
                  </div>
                )}

                {!lyricsLoading &&
                  syncedLines.length > 0 &&
                  syncedLines.map((line, i) => {
                    const active = i === activeLyricIdx;
                    return (
                      <button
                        key={`${line.time}-${i}`}
                        ref={active ? activeLineRef : null}
                        type="button"
                        onClick={() => onSeek(line.time)}
                        className={`w-full text-left flex items-baseline gap-3 px-3.5 py-2.5 rounded-[16px] transition-all duration-200 ${
                          active
                            ? 'lg-raised text-white'
                            : 'text-white/45 hover:text-white/80 hover:bg-white/5'
                        }`}
                      >
                        <span
                          className={`font-mono text-[11px] tabular-nums shrink-0 ${
                            active ? 'text-amber-signal' : 'text-white/35'
                          }`}
                        >
                          {formatTime(line.time)}
                        </span>
                        <span
                          className={`text-[16px] leading-6 ${
                            active ? 'font-medium text-white' : 'font-normal'
                          }`}
                        >
                          {line.text}
                        </span>
                      </button>
                    );
                  })}

                {!lyricsLoading &&
                  syncedLines.length === 0 &&
                  plainLines.length > 0 &&
                  plainLines.map((line, i) => (
                    <p key={i} className="text-[15px] leading-7 text-white/75 px-2">
                      {line}
                    </p>
                  ))}

                {!lyricsLoading && syncedLines.length === 0 && plainLines.length === 0 && (
                  <div className="text-center py-12 space-y-2">
                    <p className="text-[14px] text-white/80">
                      No lyrics attached to this track yet
                    </p>
                    <p className="text-[13px] text-white/50">
                      Use Fetch LRCLIB above or edit to paste your own LRC file
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {panel === 'queue' && (
          <div className="flex-1 min-h-0 w-full overflow-y-auto scroll-area space-y-1.5 lg-card lg-refract-edge rounded-[28px] p-3 my-2">
            {queue.length === 0 ? (
              <div className="text-center py-12 text-sm text-white/55">
                Queue is empty
              </div>
            ) : (
              queue.map((item, idx) => {
                const isCurrent = idx === queueIndex;
                return (
                  <div
                    key={`${item.id}-${idx}`}
                    className={`flex items-center gap-2.5 px-2.5 py-2 rounded-[16px] transition-colors ${
                      isCurrent ? 'lg-raised' : 'hover:bg-white/5'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onPlayQueueIndex(idx)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <span
                        className={`font-mono text-[11px] tabular-nums w-5 text-right ${
                          isCurrent ? 'text-amber-signal' : 'text-white/45'
                        }`}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <img
                        src={item.artworkUrl}
                        alt=""
                        className="w-9 h-9 rounded-[10px] object-cover border border-white/20 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          className={`truncate text-[13px] font-medium ${
                            isCurrent ? 'text-amber-signal' : 'text-white'
                          }`}
                        >
                          {item.title}
                        </div>
                        <div className="truncate text-[12px] text-white/60">
                          {item.artist}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveQueueItem(idx, idx - 1)}
                        aria-label="Move up"
                        className="w-7 h-7 flex items-center justify-center rounded-full text-white/55 hover:text-white hover:bg-white/10 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" strokeWidth={1.6} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === queue.length - 1}
                        onClick={() => onMoveQueueItem(idx, idx + 1)}
                        aria-label="Move down"
                        className="w-7 h-7 flex items-center justify-center rounded-full text-white/55 hover:text-white hover:bg-white/10 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" strokeWidth={1.6} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveQueueItem(idx)}
                        aria-label="Remove from queue"
                        className="w-7 h-7 flex items-center justify-center rounded-full text-white/55 hover:text-bad hover:bg-white/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Liquid Glass Control Deck */}
        <div className="w-full lg-card lg-refract-edge rounded-[30px] p-4 sm:p-5 shrink-0 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[20px] leading-6 font-medium text-white truncate">
                {track.title}
              </h2>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <span className="text-[14px] text-white/70 truncate">
                  {track.artist}
                </span>
                <span className="text-white/25">·</span>
                <SourceBadge source={track.source} />
                {track.format && (
                  <span className="font-mono text-[11px] text-white/50">
                    {track.format}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {track.source === 'stream' && track.audioUrl && (
                <button
                  type="button"
                  onClick={() => onCacheTrack(track)}
                  disabled={isCaching}
                  title="Save for offline playback"
                  aria-label="Save for offline playback"
                  className="w-9 h-9 flex items-center justify-center rounded-full lg-btn text-white disabled:opacity-50"
                >
                  {isCaching ? (
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.6} />
                  ) : (
                    <Download className="w-4 h-4" strokeWidth={1.6} />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenPlaylistPicker(track)}
                title="Add to playlist"
                aria-label="Add to playlist"
                className="w-9 h-9 flex items-center justify-center rounded-full lg-btn text-white"
              >
                <ListPlus className="w-4 h-4" strokeWidth={1.6} />
              </button>
              <button
                type="button"
                onClick={onToggleLike}
                aria-label={isLiked ? 'Remove from liked' : 'Like track'}
                className={`w-9 h-9 flex items-center justify-center rounded-full transition-colors ${
                  isLiked
                    ? 'bg-amber-signal/25 border border-amber-signal/50 text-amber-signal'
                    : 'lg-btn text-white'
                }`}
              >
                <Heart
                  className="w-4 h-4"
                  strokeWidth={1.6}
                  fill={isLiked ? 'currentColor' : 'none'}
                />
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="relative flex items-center h-5">
              <div className="absolute inset-x-0 h-[5px] rounded-full bg-white/15 overflow-hidden pointer-events-none">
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
                aria-label="Seek track"
                className="audio-range relative z-10 w-full h-5 m-0"
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[12px] tabular-nums text-white/55">
              <span>{formatTime(currentTime)}</span>
              <span>{duration > 0 ? formatTime(duration) : '--:--'}</span>
            </div>
          </div>

          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Toggle shuffle"
              aria-pressed={shuffle}
              className={`w-10 h-10 flex items-center justify-center rounded-full transition-colors ${
                shuffle
                  ? 'text-amber-signal bg-white/14 border border-amber-signal/40'
                  : 'text-white/60 hover:text-white hover:bg-white/10'
              }`}
            >
              <Shuffle className="w-[18px] h-[18px]" strokeWidth={1.6} />
            </button>

            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="w-12 h-12 flex items-center justify-center rounded-full lg-btn text-white"
            >
              <SkipBack className="w-5 h-5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-16 h-16 flex items-center justify-center rounded-full lg-btn-primary"
            >
              {isPlaying ? (
                <Pause className="w-6 h-6" strokeWidth={2.2} />
              ) : (
                <Play className="w-6 h-6 ml-0.5" strokeWidth={2.2} />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="w-12 h-12 flex items-center justify-center rounded-full lg-btn text-white"
            >
              <SkipForward className="w-5 h-5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeat}`}
              className={`w-10 h-10 flex items-center justify-center rounded-full transition-colors ${
                repeat !== 'off'
                  ? 'text-amber-signal bg-white/14 border border-amber-signal/40'
                  : 'text-white/60 hover:text-white hover:bg-white/10'
              }`}
            >
              {repeat === 'one' ? (
                <Repeat1 className="w-[18px] h-[18px]" strokeWidth={1.6} />
              ) : (
                <Repeat className="w-[18px] h-[18px]" strokeWidth={1.6} />
              )}
            </button>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/10 relative">
            <div className="flex items-center gap-1">
              {SPEED_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => onSetSpeed(rate)}
                  className={`px-2.5 h-7 rounded-full font-mono text-[11px] tabular-nums transition-colors ${
                    playbackRate === rate
                      ? 'lg-raised text-amber-signal'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowTimerMenu((s) => !s)}
                className={`inline-flex items-center gap-1.5 px-3 h-7 rounded-full font-mono text-[11px] tabular-nums transition-colors ${
                  sleepTimer.mode !== 'off'
                    ? 'bg-amber-signal/20 border border-amber-signal/45 text-amber-signal'
                    : 'lg-btn text-white/75'
                }`}
              >
                <Clock className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span>
                  {sleepTimer.mode === 'duration'
                    ? formatTime(remainingTimerSec)
                    : sleepTimer.mode === 'end-of-track'
                      ? 'End track'
                      : 'Sleep'}
                </span>
              </button>

              {showTimerMenu && (
                <div className="absolute right-0 bottom-9 w-40 rounded-[18px] lg-shell lg-refract-edge p-1.5 z-20">
                  {[
                    { label: 'Off', mode: 'off' as const },
                    { label: '15 minutes', mode: 'duration' as const, min: 15 },
                    { label: '30 minutes', mode: 'duration' as const, min: 30 },
                    { label: '45 minutes', mode: 'duration' as const, min: 45 },
                    { label: 'End of track', mode: 'end-of-track' as const },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => {
                        onSetSleepTimer(opt.mode, opt.min);
                        setShowTimerMenu(false);
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-[10px] text-[13px] text-white/80 hover:text-white hover:bg-white/10 transition-colors"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
