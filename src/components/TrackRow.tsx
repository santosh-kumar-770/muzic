import {
  Check,
  Download,
  Heart,
  ListPlus,
  Loader2,
  Pause,
  Play,
  Trash2,
} from 'lucide-react';
import type { Track } from '../types';
import { formatTime } from '../lib/format';
import { SourceBadge } from './SourceBadge';

interface TrackRowProps {
  track: Track;
  index?: number;
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  isCaching?: boolean;
  onPlay: (track: Track) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue?: (track: Track) => void;
  onOpenPlaylistPicker?: (track: Track) => void;
  onCacheTrack?: (track: Track) => void;
  onRemove?: (track: Track) => void;
}

export function TrackRow({
  track,
  index,
  isCurrent,
  isPlaying,
  isLiked,
  isCaching = false,
  onPlay,
  onToggleLike,
  onAddToQueue,
  onOpenPlaylistPicker,
  onCacheTrack,
  onRemove,
}: TrackRowProps) {
  const canCache = (track.origin === 'stream' || track.origin === 'hub') && Boolean(track.audioUrl);

  return (
    <div
      className={`group flex items-center gap-3 px-2.5 py-2 rounded-[16px] transition-all duration-200 ease-craft ${
        isCurrent
          ? 'lg-raised'
          : 'border border-transparent hover:bg-white/[0.06] hover:border-white/[0.1]'
      }`}
    >
      <button
        type="button"
        onClick={() => onPlay(track)}
        aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
        className="relative flex items-center gap-3 min-w-0 flex-1 text-left rounded-[12px]"
      >
        {typeof index === 'number' && (
          <span
            className={`hidden sm:inline-block w-5 text-right font-mono text-xs tabular-nums shrink-0 ${
              isCurrent ? 'text-amber-signal' : 'text-white/45'
            }`}
          >
            {String(index + 1).padStart(2, '0')}
          </span>
        )}

        <div className="relative w-11 h-11 rounded-[12px] overflow-hidden bg-black/35 shrink-0 border border-white/20">
          <img
            src={track.artworkUrl}
            alt=""
            className="w-full h-full object-cover"
            loading="lazy"
          />
          <div
            className={`absolute inset-0 flex items-center justify-center bg-black/45 backdrop-blur-[4px] transition-opacity duration-150 ${
              isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            {isCurrent && isPlaying ? (
              <Pause className="w-4 h-4 text-amber-signal" strokeWidth={1.85} />
            ) : (
              <Play className="w-4 h-4 text-white ml-0.5" strokeWidth={1.85} />
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`truncate text-[14px] leading-5 font-medium ${
                isCurrent ? 'text-amber-signal' : 'text-white'
              }`}
            >
              {track.title}
            </span>
          </div>
          <div className="flex items-center gap-2 mt-0.5 min-w-0">
            <span className="truncate text-[13px] leading-4 text-white/65">
              {track.artist}
            </span>
            <span className="text-white/25" aria-hidden="true">
              ·
            </span>
            <SourceBadge origin={track.origin} />
            {track.previewOnly && (
              <span className="font-mono text-[11px] leading-4 text-white/45 shrink-0">
                30s
              </span>
            )}
          </div>
        </div>
      </button>

      <div className="flex items-center gap-0.5 shrink-0">
        {canCache && onCacheTrack && (
          <button
            type="button"
            onClick={() => onCacheTrack(track)}
            disabled={isCaching}
            title="Save for offline playback"
            aria-label={`Save ${track.title} for offline playback`}
            className="w-8 h-8 flex items-center justify-center rounded-full text-white/55 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50"
          >
            {isCaching ? (
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
            ) : (
              <Download className="w-4 h-4" strokeWidth={1.5} />
            )}
          </button>
        )}

        {track.origin === 'cached' && (
          <span
            title="Saved offline"
            className="hidden sm:flex w-7 h-8 items-center justify-center text-ok"
          >
            <Check className="w-3.5 h-3.5" strokeWidth={1.9} />
          </span>
        )}

        <button
          type="button"
          onClick={() => onToggleLike(track)}
          aria-label={isLiked ? `Remove ${track.title} from liked` : `Like ${track.title}`}
          className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors ${
            isLiked
              ? 'text-amber-signal bg-white/10'
              : 'text-white/55 hover:text-white hover:bg-white/10'
          }`}
        >
          <Heart
            className="w-4 h-4"
            strokeWidth={1.5}
            fill={isLiked ? 'currentColor' : 'none'}
          />
        </button>

        {(onOpenPlaylistPicker || onAddToQueue) && (
          <button
            type="button"
            onClick={() =>
              onOpenPlaylistPicker ? onOpenPlaylistPicker(track) : onAddToQueue?.(track)
            }
            title="Add to playlist or queue"
            aria-label={`Add ${track.title} to playlist or queue`}
            className="w-8 h-8 flex items-center justify-center rounded-full text-white/55 hover:text-white hover:bg-white/10 transition-colors"
          >
            <ListPlus className="w-4 h-4" strokeWidth={1.5} />
          </button>
        )}

        {onRemove && (
          <button
            type="button"
            onClick={() => onRemove(track)}
            title="Remove"
            aria-label={`Remove ${track.title}`}
            className="w-8 h-8 flex items-center justify-center rounded-full text-white/55 hover:text-bad hover:bg-white/10 transition-colors"
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.5} />
          </button>
        )}

        <span className="hidden md:inline-block w-12 text-right font-mono text-xs tabular-nums text-white/50 ml-1">
          {track.duration > 0 ? formatTime(track.duration) : '--:--'}
        </span>
      </div>
    </div>
  );
}
