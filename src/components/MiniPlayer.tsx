import {
  ChevronUp,
  Heart,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Track } from '../types';
import { formatTime } from '../lib/format';
import { SourceBadge } from './SourceBadge';

interface MiniPlayerProps {
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  isLiked: boolean;
  volume: number;
  muted: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onToggleLike: () => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onExpand: () => void;
}

export function MiniPlayer({
  track,
  isPlaying,
  currentTime,
  duration,
  isLiked,
  volume,
  muted,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleLike,
  onVolumeChange,
  onToggleMute,
  onExpand,
}: MiniPlayerProps) {
  if (!track) return null;

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="px-3 pb-2 md:pb-3 md:px-4 shrink-0 select-none z-20">
      <div className="relative lg-pill lg-refract-edge rounded-[26px] md:rounded-full overflow-hidden">
        {/* Top glowing refraction playhead line */}
        <div className="relative h-[2px] w-full bg-white/10 md:hidden">
          <div
            className="h-full bg-gradient-to-r from-white via-amber-signal to-amber-signal transition-[width] duration-150 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-3 md:px-5 h-[62px] md:h-[72px]">
          {/* Left: Track identity */}
          <button
            type="button"
            onClick={onExpand}
            aria-label="Open full player"
            className="flex items-center gap-3 min-w-0 flex-1 md:flex-none md:w-[270px] text-left rounded-full pr-2"
          >
            <div className="w-10 h-10 md:w-12 md:h-12 rounded-[14px] md:rounded-full overflow-hidden bg-black/40 border border-white/25 shrink-0">
              <img src={track.artworkUrl} alt="" className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-medium text-white leading-5">
                {track.title}
              </div>
              <div className="flex items-center gap-2 mt-0.5 min-w-0">
                <span className="truncate text-[12px] text-white/65 leading-4">
                  {track.artist}
                </span>
                <span className="hidden sm:inline-flex">
                  <SourceBadge origin={track.origin} compact />
                </span>
              </div>
            </div>
          </button>

          {/* Center: Desktop transport + scrubber */}
          <div className="hidden md:flex flex-col items-center gap-1 flex-1 max-w-[500px]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous track"
                className="w-8 h-8 flex items-center justify-center rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-colors"
              >
                <SkipBack className="w-4 h-4" strokeWidth={1.6} />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-10 h-10 flex items-center justify-center rounded-full lg-btn-primary"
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
                className="w-8 h-8 flex items-center justify-center rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-colors"
              >
                <SkipForward className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>

            <div className="flex items-center gap-2.5 w-full">
              <span className="font-mono text-[11px] tabular-nums text-white/55 w-10 text-right">
                {formatTime(currentTime)}
              </span>
              <div className="relative flex-1 flex items-center h-4">
                <div className="absolute inset-x-0 h-[4px] rounded-full bg-white/15 overflow-hidden pointer-events-none">
                  <div
                    className="h-full bg-gradient-to-r from-white/90 to-amber-signal"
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
              <span className="font-mono text-[11px] tabular-nums text-white/55 w-10">
                {duration > 0 ? formatTime(duration) : '--:--'}
              </span>
            </div>
          </div>

          {/* Right: Controls */}
          <div className="flex items-center gap-1 md:w-[270px] md:justify-end">
            <button
              type="button"
              onClick={onToggleLike}
              aria-label={isLiked ? 'Remove from liked' : 'Like track'}
              className={`hidden sm:flex w-8 h-8 items-center justify-center rounded-full transition-colors ${
                isLiked
                  ? 'text-amber-signal bg-white/10'
                  : 'text-white/60 hover:text-white hover:bg-white/10'
              }`}
            >
              <Heart
                className="w-4 h-4"
                strokeWidth={1.6}
                fill={isLiked ? 'currentColor' : 'none'}
              />
            </button>

            <div className="hidden lg:flex items-center gap-1.5 mr-1">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="w-8 h-8 flex items-center justify-center rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-colors"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" strokeWidth={1.6} />
                ) : (
                  <Volume2 className="w-4 h-4" strokeWidth={1.6} />
                )}
              </button>
              <div className="relative w-20 flex items-center h-4">
                <div className="absolute inset-x-0 h-[4px] rounded-full bg-white/15 overflow-hidden pointer-events-none">
                  <div
                    className="h-full bg-white/80"
                    style={{ width: `${(muted ? 0 : volume) * 100}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={muted ? 0 : volume}
                  onChange={(e) => onVolumeChange(Number(e.target.value))}
                  aria-label="Volume"
                  className="audio-range relative z-10 w-full h-4 m-0"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="md:hidden w-9 h-9 flex items-center justify-center rounded-full lg-btn-primary"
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
              className="md:hidden w-9 h-9 flex items-center justify-center rounded-full text-white/80 hover:text-white"
            >
              <SkipForward className="w-4 h-4" strokeWidth={1.6} />
            </button>

            <button
              type="button"
              onClick={onExpand}
              title="Expand player"
              aria-label="Expand now playing sheet"
              className="hidden sm:flex w-8 h-8 items-center justify-center rounded-full lg-btn text-white/80"
            >
              <ChevronUp className="w-4 h-4" strokeWidth={1.6} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
