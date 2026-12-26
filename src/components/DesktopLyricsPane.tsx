import { useEffect, useMemo, useRef } from 'react';
import { PanelRightClose, TextQuote } from 'lucide-react';
import type { Track } from '../types';
import { findActiveLyricIndex, formatTime, parseLrc } from '../lib/format';

interface DesktopLyricsPaneProps {
  track: Track | null;
  currentTime: number;
  lyricsRaw: string | null;
  onSeek: (time: number) => void;
  onClose: () => void;
}

export function DesktopLyricsPane({
  track,
  currentTime,
  lyricsRaw,
  onSeek,
  onClose,
}: DesktopLyricsPaneProps) {
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const synced = useMemo(() => (lyricsRaw ? parseLrc(lyricsRaw) : []), [lyricsRaw]);
  const plain = useMemo(() => {
    if (!lyricsRaw || synced.length > 0) return [];
    return lyricsRaw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
  }, [lyricsRaw, synced.length]);

  const activeIdx = useMemo(() => findActiveLyricIndex(synced, currentTime), [synced, currentTime]);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [activeIdx]);

  if (!track) return null;

  return (
    <aside className="hidden xl:flex flex-col w-[300px] shrink-0 lg-shell lg-refract-edge rounded-[26px] p-4 m-3 ml-0 overflow-hidden">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2 text-[13px] font-medium text-white/90">
          <TextQuote className="w-4 h-4 text-amber-signal" strokeWidth={1.6} />
          <span>Live lyrics</span>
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

      {/* Mini sleeve preview */}
      <div className="flex items-center gap-3 py-3">
        <div className="w-11 h-11 rounded-[12px] overflow-hidden border border-white/20 shrink-0">
          <img src={track.artworkUrl} alt="" className="w-full h-full object-cover" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-[13px] font-medium text-white">{track.title}</div>
          <div className="truncate text-[12px] text-white/60">{track.artist}</div>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto scroll-area pr-1 space-y-1.5 py-2">
        {synced.length > 0 &&
          synced.map((line, i) => {
            const active = i === activeIdx;
            return (
              <button
                key={`${line.time}-${i}`}
                ref={active ? activeRef : null}
                type="button"
                onClick={() => onSeek(line.time)}
                className={`w-full text-left px-3 py-2 rounded-[14px] transition-all duration-200 ${
                  active
                    ? 'lg-raised text-white'
                    : 'text-white/45 hover:text-white/80 hover:bg-white/5'
                }`}
              >
                <div
                  className={`font-mono text-[10px] tabular-nums mb-0.5 ${
                    active ? 'text-amber-signal' : 'text-white/35'
                  }`}
                >
                  {formatTime(line.time)}
                </div>
                <div className={`text-[14px] leading-5 ${active ? 'font-medium' : ''}`}>
                  {line.text}
                </div>
              </button>
            );
          })}

        {synced.length === 0 &&
          plain.length > 0 &&
          plain.map((line, i) => (
            <p key={i} className="text-[13px] leading-6 text-white/70 px-2">
              {line}
            </p>
          ))}

        {synced.length === 0 && plain.length === 0 && (
          <div className="py-12 text-center text-[13px] text-white/50">
            No synced lyrics loaded for this track
          </div>
        )}
      </div>
    </aside>
  );
}
