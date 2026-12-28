import { PanelRightClose, TextQuote } from 'lucide-react';
import type { CachedLyricsEntry, LyricsLookupStatus, SharedNowPlaying } from '../types';
import { LyricsView } from './LyricsView';

interface DesktopLyricsPaneProps {
  nowPlaying: SharedNowPlaying | null;
  entry: CachedLyricsEntry | null;
  status: LyricsLookupStatus;
  statusMessage?: string | null;
  canSeek: boolean;
  onSeek: (time: number) => void;
  onRefetch: (override?: { title: string; artist: string }) => void;
  onSaveManual: (rawText: string) => void;
  onOffsetChange: (offsetMs: number) => void;
  onClose: () => void;
}

export function DesktopLyricsPane({
  nowPlaying,
  entry,
  status,
  statusMessage,
  canSeek,
  onSeek,
  onRefetch,
  onSaveManual,
  onOffsetChange,
  onClose,
}: DesktopLyricsPaneProps) {
  if (!nowPlaying) return null;

  return (
    <aside className="hidden xl:flex flex-col w-[312px] shrink-0 lg-shell lg-refract-edge rounded-[26px] p-4 m-3 ml-0 overflow-hidden">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2 text-[13px] font-medium text-white/90">
          <TextQuote className="w-4 h-4 text-amber-signal" strokeWidth={1.6} />
          <span>{nowPlaying.mode === 'live' ? 'Live Lyrics' : 'Track Lyrics'}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Hide lyrics pane"
          aria-label="Hide lyrics pane"
          className="w-7 h-7 rounded-full flex items-center justify-center text-white/55 hover:text-white hover:bg-white/10 transition-colors"
        >
          <PanelRightClose className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>

      <div className="flex items-center gap-3 py-3 shrink-0">
        <div className="w-11 h-11 rounded-[12px] overflow-hidden border border-white/20 shrink-0 bg-black/35">
          {nowPlaying.artworkUrl && (
            <img src={nowPlaying.artworkUrl} alt="" className="w-full h-full object-cover" />
          )}
        </div>
        <div className="min-w-0">
          <div className="truncate text-[13px] font-medium text-white">{nowPlaying.title}</div>
          <div className="truncate text-[12px] text-white/60">{nowPlaying.artist}</div>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <LyricsView
          title={nowPlaying.title}
          artist={nowPlaying.artist}
          album={nowPlaying.album}
          duration={nowPlaying.duration}
          currentTime={nowPlaying.position}
          entry={entry}
          status={status}
          statusMessage={statusMessage}
          canSeek={canSeek}
          compact
          onSeek={onSeek}
          onRefetch={onRefetch}
          onSaveManual={onSaveManual}
          onOffsetChange={onOffsetChange}
        />
      </div>
    </aside>
  );
}
