import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Edit3,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { CachedLyricsEntry, LyricsLookupStatus } from '../types';
import { findActiveLyricIndex, parseLrc } from '../lib/lrcParser';
import { formatTime } from '../lib/format';

interface LyricsViewProps {
  title: string;
  artist: string;
  album?: string;
  duration?: number;
  currentTime: number;
  entry: CachedLyricsEntry | null;
  status: LyricsLookupStatus;
  statusMessage?: string | null;
  canSeek: boolean;
  compact?: boolean;
  onSeek: (timeSec: number) => void;
  onRefetch: (override?: { title: string; artist: string }) => void;
  onSaveManual: (rawText: string, query?: { title: string; artist: string }) => void;
  onOffsetChange: (offsetMs: number) => void;
}

export function LyricsView({
  title,
  artist,
  currentTime,
  entry,
  status,
  statusMessage,
  canSeek,
  compact = false,
  onSeek,
  onRefetch,
  onSaveManual,
  onOffsetChange,
}: LyricsViewProps) {
  const [editing, setEditing] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const [draftLyrics, setDraftLyrics] = useState('');
  const [fixTitle, setFixTitle] = useState(title);
  const [fixArtist, setFixArtist] = useState(artist);
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setFixTitle(title);
    setFixArtist(artist);
  }, [title, artist]);

  const parsed = useMemo(() => (entry?.rawText ? parseLrc(entry.rawText) : null), [entry?.rawText]);
  const offsetMs = entry?.offsetMs ?? 0;

  const activeIndex = useMemo(() => {
    if (!parsed?.synced) return -1;
    return findActiveLyricIndex(parsed.lines, currentTime, offsetMs);
  }, [parsed, currentTime, offsetMs]);

  useEffect(() => {
    if (activeRef.current && !editing) {
      activeRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [activeIndex, editing]);

  const sourceBadge = (() => {
    if (!entry) return null;
    if (entry.source === 'manual') return 'Manual';
    if (entry.source === 'embedded') return 'Embedded';
    if (entry.source === 'lrclib-exact') return 'LRCLIB exact';
    if (entry.source === 'lrclib-search') {
      return `LRCLIB match${entry.score ? ` · ${entry.score}%` : ''}`;
    }
    return null;
  })();

  return (
    <div className={`flex flex-col min-h-0 h-full ${compact ? 'gap-2' : 'gap-3'}`}>
      {/* Controls bar */}
      <div className="flex items-center justify-between gap-2 flex-wrap shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          {sourceBadge && (
            <span className="px-2.5 py-0.5 rounded-full lg-pill font-mono text-[11px] text-white/75">
              {sourceBadge}
            </span>
          )}
          {parsed?.synced && (
            <span className="font-mono text-[11px] text-white/55">
              {canSeek ? 'Synced · tap line to seek' : 'Synced (read-only seek)'}
            </span>
          )}
          {!parsed?.synced && parsed?.plainLines.length ? (
            <span className="font-mono text-[11px] text-white/55">Plain text</span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {parsed?.synced && !compact && (
            <div className="inline-flex items-center rounded-full lg-pill px-1 h-8 gap-0.5" aria-label="Lyrics timing offset">
              <button
                type="button"
                onClick={() => onOffsetChange(offsetMs - 250)}
                aria-label="Shift lyrics 0.25s earlier"
                className="w-6 h-6 rounded-full flex items-center justify-center text-white/75 hover:bg-white/10"
              >
                <Minus className="w-3 h-3" strokeWidth={2} />
              </button>
              <span className="font-mono text-[11px] tabular-nums text-white/80 min-w-[46px] text-center">
                {offsetMs > 0 ? `+${(offsetMs / 1000).toFixed(2)}s` : `${(offsetMs / 1000).toFixed(2)}s`}
              </span>
              <button
                type="button"
                onClick={() => onOffsetChange(offsetMs + 250)}
                aria-label="Shift lyrics 0.25s later"
                className="w-6 h-6 rounded-full flex items-center justify-center text-white/75 hover:bg-white/10"
              >
                <Plus className="w-3 h-3" strokeWidth={2} />
              </button>
              {offsetMs !== 0 && (
                <button
                  type="button"
                  onClick={() => onOffsetChange(0)}
                  aria-label="Reset lyrics offset"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-amber-signal hover:bg-white/10"
                >
                  <RotateCcw className="w-3 h-3" strokeWidth={2} />
                </button>
              )}
            </div>
          )}

          {!compact && (
            <button
              type="button"
              onClick={() => {
                setCorrecting((v) => !v);
                setEditing(false);
              }}
              aria-label="Correct track title or artist"
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full lg-btn text-[12px] text-white/85"
            >
              <Search className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Fix match</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onRefetch()}
            disabled={status === 'loading'}
            aria-label="Refresh lyrics from LRCLIB"
            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full lg-btn text-[12px] text-white/85 disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${status === 'loading' ? 'animate-spin' : ''}`}
              strokeWidth={1.6}
            />
            {!compact && <span>Lookup</span>}
          </button>

          {!compact && (
            <button
              type="button"
              onClick={() => {
                if (editing) {
                  onSaveManual(draftLyrics);
                  setEditing(false);
                } else {
                  setDraftLyrics(entry?.rawText || '');
                  setEditing(true);
                  setCorrecting(false);
                }
              }}
              className="inline-flex items-center gap-1 px-3 h-8 rounded-full lg-btn-primary text-[12px] font-medium"
            >
              <Edit3 className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span>{editing ? 'Save' : 'Edit'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Manual match correction form */}
      {correcting && !compact && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRefetch({ title: fixTitle.trim(), artist: fixArtist.trim() });
            setCorrecting(false);
          }}
          className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 p-3 rounded-[18px] lg-input shrink-0"
        >
          <input
            type="text"
            value={fixTitle}
            onChange={(e) => setFixTitle(e.target.value)}
            placeholder="Track title"
            aria-label="Track title"
            className="h-9 px-3 rounded-full bg-black/35 border border-white/15 text-[13px] text-white placeholder:text-white/40"
          />
          <input
            type="text"
            value={fixArtist}
            onChange={(e) => setFixArtist(e.target.value)}
            placeholder="Artist name"
            aria-label="Artist name"
            className="h-9 px-3 rounded-full bg-black/35 border border-white/15 text-[13px] text-white placeholder:text-white/40"
          />
          <button
            type="submit"
            disabled={!fixTitle.trim()}
            className="px-4 h-9 rounded-full lg-btn-primary text-[12px] font-medium disabled:opacity-40 whitespace-nowrap"
          >
            Search
          </button>
        </form>
      )}

      {/* Editor mode */}
      {editing ? (
        <div className="flex-1 min-h-0 flex flex-col gap-2">
          <textarea
            value={draftLyrics}
            onChange={(e) => setDraftLyrics(e.target.value)}
            placeholder="[00:12.00] Paste synced LRC lyrics or plain text here"
            aria-label="Lyrics editor"
            className="flex-1 min-h-[180px] w-full rounded-[20px] lg-input p-4 font-mono text-[13px] leading-6 text-white placeholder:text-white/40 resize-none"
          />
          <div className="flex justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-3.5 h-8 rounded-full lg-btn text-[12px] text-white/80"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSaveManual(draftLyrics);
                setEditing(false);
              }}
              className="px-4 h-8 rounded-full lg-btn-primary text-[12px] font-medium"
            >
              Save locally
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto scroll-area pr-1 space-y-1.5 py-2">
          {status === 'loading' && (
            <div className="flex items-center justify-center gap-2 py-12 text-[14px] text-white/65">
              <Loader2 className="w-4 h-4 animate-spin text-amber-signal" strokeWidth={1.7} />
              <span>Searching LRCLIB</span>
            </div>
          )}

          {status !== 'loading' &&
            (status === 'rate-limited' || status === 'error') &&
            !parsed?.lines.length &&
            !parsed?.plainLines.length && (
              <div className="flex items-start gap-2.5 p-4 rounded-[18px] lg-input text-[13px] text-white/80">
                <AlertCircle className="w-4 h-4 text-amber-signal shrink-0 mt-0.5" strokeWidth={1.7} />
                <div>
                  <div className="font-medium text-white">
                    {status === 'rate-limited' ? 'Rate limited by LRCLIB' : 'Lyrics lookup error'}
                  </div>
                  <p className="text-white/65 mt-0.5">
                    {statusMessage || 'Try again shortly or paste your own LRC text.'}
                  </p>
                </div>
              </div>
            )}

          {status !== 'loading' && parsed?.synced && parsed.lines.length > 0 && (
            <div className="space-y-1.5 py-4">
              {parsed.lines.map((line, i) => {
                const isActive = i === activeIndex;
                return (
                  <button
                    key={`${line.time}-${i}`}
                    ref={isActive ? activeRef : null}
                    type="button"
                    disabled={!canSeek}
                    onClick={() => canSeek && onSeek(line.time)}
                    className={`w-full text-left flex items-baseline gap-3 px-3.5 py-2.5 rounded-[16px] transition-all duration-200 ${
                      isActive
                        ? 'lg-raised text-white'
                        : 'text-white/45 hover:text-white/80 hover:bg-white/5 disabled:hover:bg-transparent disabled:hover:text-white/45'
                    }`}
                  >
                    <span
                      className={`font-mono text-[11px] tabular-nums shrink-0 ${
                        isActive ? 'text-amber-signal' : 'text-white/35'
                      }`}
                    >
                      {formatTime(line.time)}
                    </span>
                    <span
                      className={`leading-6 ${compact ? 'text-[14px]' : 'text-[17px]'} ${
                        isActive ? 'font-medium text-white' : ''
                      } ${line.instrumental ? 'tracking-widest text-white/50' : ''}`}
                    >
                      {line.words && isActive
                        ? line.words.map((w, wi) => {
                            const wActive = currentTime - offsetMs / 1000 >= w.time;
                            return (
                              <span
                                key={`${w.time}-${wi}`}
                                className={wActive ? 'text-amber-signal' : 'text-white/80'}
                              >
                                {w.text}{' '}
                              </span>
                            );
                          })
                        : line.text}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {status !== 'loading' && !parsed?.synced && parsed?.plainLines.length ? (
            <div className="space-y-2 py-2 px-2">
              {parsed.plainLines.map((line, i) => (
                <p
                  key={i}
                  className={`${compact ? 'text-[13px] leading-6' : 'text-[15px] leading-7'} text-white/80`}
                >
                  {line}
                </p>
              ))}
            </div>
          ) : null}

          {status !== 'loading' && !parsed?.lines.length && !parsed?.plainLines.length && status !== 'error' && status !== 'rate-limited' && (
            <div className="text-center py-10 space-y-2">
              <p className="text-[14px] text-white/80">
                {statusMessage || 'No lyrics cached for this track yet'}
              </p>
              {!compact && (
                <p className="text-[12px] text-white/50">
                  Use Fix match to adjust title/artist, or Edit to paste LRC or plain lyrics
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {!compact && (
        <div className="text-[11px] text-white/40 pt-1 border-t border-white/10 shrink-0">
          Prototype lookups use LRCLIB; availability does not settle commercial lyrics licensing.
        </div>
      )}
    </div>
  );
}
