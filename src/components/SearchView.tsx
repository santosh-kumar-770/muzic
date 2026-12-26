import { useEffect, useRef, useState } from 'react';
import { Link2, Loader2, Search, Upload } from 'lucide-react';
import type { AppSettings, Track } from '../types';
import { buildCustomUrlTrack, searchAudius, searchItunes } from '../lib/musicProvider';
import { TrackRow } from './TrackRow';

interface SearchViewProps {
  settings: AppSettings;
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: string[];
  cachingId: string | null;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onOpenPlaylistPicker: (track: Track) => void;
  onCacheTrack: (track: Track) => void;
  onAddCustomTrack: (track: Track) => void;
  onImportLocalClick: () => void;
}

const SUGGESTIONS = ['ambient', 'lofi beats', 'synthwave', 'jazz piano', 'acoustic'];

export function SearchView({
  settings,
  currentTrack,
  isPlaying,
  likedIds,
  cachingId,
  onPlayTrack,
  onToggleLike,
  onOpenPlaylistPicker,
  onCacheTrack,
  onAddCustomTrack,
  onImportLocalClick,
}: SearchViewProps) {
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState<'audius' | 'itunes'>(settings.preferredProvider);
  const [results, setResults] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const [streamUrl, setStreamUrl] = useState('');
  const [streamTitle, setStreamTitle] = useState('');
  const [streamArtist, setStreamArtist] = useState('');

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setProvider(settings.preferredProvider);
  }, [settings.preferredProvider]);

  const runSearch = async (term: string, activeProvider: 'audius' | 'itunes') => {
    const clean = term.trim();
    if (!clean) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setLoading(true);
    setError(null);
    setHasSearched(true);

    try {
      const tracks =
        activeProvider === 'audius'
          ? await searchAudius(clean, ctrl.signal)
          : await searchItunes(clean, ctrl.signal);

      if (tracks.length === 0 && activeProvider === 'audius') {
        const fallback = await searchItunes(clean, ctrl.signal);
        setResults(fallback);
        if (fallback.length > 0) {
          setError('Audius returned no matches; showing iTunes 30s previews');
        }
      } else {
        setResults(tracks);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError('Could not reach streaming API. Check your connection or try local files');
        setResults([]);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(query, provider);
  };

  const handleAddUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!streamUrl.trim()) return;
    const track = buildCustomUrlTrack(streamUrl, streamTitle, streamArtist);
    onAddCustomTrack(track);
    setStreamUrl('');
    setStreamTitle('');
    setStreamArtist('');
  };

  return (
    <div className="space-y-6 animate-content-fade pb-6">
      <div>
        <h1 className="text-[30px] leading-10 font-medium tracking-[-0.02em] text-white">
          Search and sources
        </h1>
        <p className="text-[14px] text-white/65 mt-1">
          Stream full-length independent tracks from Audius, browse iTunes previews, or paste a direct audio URL
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-white/50 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.6}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search artists, tracks, or moods"
              className="w-full h-11 pl-11 pr-4 rounded-full lg-input text-[14px] text-white placeholder:text-white/40"
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex p-1 rounded-full lg-pill">
              {(['audius', 'itunes'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setProvider(p);
                    if (query.trim()) void runSearch(query, p);
                  }}
                  className={`px-3.5 h-9 rounded-full text-[13px] font-medium transition-all ${
                    provider === p ? 'lg-raised text-white' : 'text-white/60 hover:text-white'
                  }`}
                >
                  {p === 'audius' ? 'Audius' : 'iTunes'}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={!query.trim() || loading}
              className="px-5 h-11 rounded-full lg-btn-primary text-[13px] font-medium disabled:opacity-40 whitespace-nowrap"
            >
              Search
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {SUGGESTIONS.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => {
                setQuery(term);
                void runSearch(term, provider);
              }}
              className="px-3.5 h-8 rounded-full lg-btn text-[12px] text-white/85"
            >
              {term}
            </button>
          ))}
        </div>
      </form>

      {loading && (
        <div className="rounded-[24px] lg-card py-12 flex items-center justify-center gap-2.5 text-[14px] text-white/70">
          <Loader2 className="w-4 h-4 animate-spin text-amber-signal" strokeWidth={1.6} />
          <span>Searching {provider === 'audius' ? 'Audius' : 'iTunes'} catalog</span>
        </div>
      )}

      {!loading && error && (
        <div className="rounded-[18px] lg-card px-4 py-3 text-[13px] text-white/75">
          {error}
        </div>
      )}

      {!loading && results.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[15px] font-medium text-white">Results</h2>
            <span className="font-mono text-[12px] text-white/50 tabular-nums">
              {results.length} tracks
            </span>
          </div>
          <div className="rounded-[26px] lg-card lg-refract-edge p-2 space-y-0.5">
            {results.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked={likedIds.includes(track.id)}
                isCaching={cachingId === track.id}
                onPlay={(t) => onPlayTrack(t, results)}
                onToggleLike={onToggleLike}
                onOpenPlaylistPicker={onOpenPlaylistPicker}
                onCacheTrack={onCacheTrack}
              />
            ))}
          </div>
        </section>
      )}

      {!loading && hasSearched && results.length === 0 && !error && (
        <div className="rounded-[24px] lg-card py-12 text-center space-y-1">
          <p className="text-[14px] text-white">No matching tracks found</p>
          <p className="text-[13px] text-white/55">
            Try switching between Audius and iTunes, or paste a direct stream URL below
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
        <form
          onSubmit={handleAddUrl}
          className="rounded-[26px] lg-card lg-refract-edge p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-amber-signal" strokeWidth={1.6} />
            <h2 className="text-[15px] font-medium text-white">Add direct stream URL</h2>
          </div>
          <p className="text-[13px] text-white/65">
            Paste any direct MP3, FLAC, OGG, or internet radio stream URL
          </p>
          <input
            type="url"
            required
            value={streamUrl}
            onChange={(e) => setStreamUrl(e.target.value)}
            placeholder="https://example.org/track.mp3"
            className="w-full h-10 px-4 rounded-full lg-input font-mono text-[12px] text-white placeholder:text-white/40"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={streamTitle}
              onChange={(e) => setStreamTitle(e.target.value)}
              placeholder="Title (optional)"
              className="h-9 px-3.5 rounded-full lg-input text-[13px] text-white placeholder:text-white/40"
            />
            <input
              type="text"
              value={streamArtist}
              onChange={(e) => setStreamArtist(e.target.value)}
              placeholder="Artist (optional)"
              className="h-9 px-3.5 rounded-full lg-input text-[13px] text-white placeholder:text-white/40"
            />
          </div>
          <button
            type="submit"
            disabled={!streamUrl.trim()}
            className="px-4 h-9 rounded-full lg-btn text-[13px] font-medium text-white disabled:opacity-40"
          >
            Save and play
          </button>
        </form>

        <div className="rounded-[26px] lg-card lg-refract-edge p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Upload className="w-4 h-4 text-ok" strokeWidth={1.6} />
              <h2 className="text-[15px] font-medium text-white">Import local audio files</h2>
            </div>
            <p className="text-[13px] text-white/65 leading-5">
              Load MP3, FLAC, WAV, OGG, or M4A tracks from your phone or laptop. Files are stored privately in IndexedDB for instant offline playback
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={onImportLocalClick}
              className="inline-flex items-center gap-2 px-4 h-10 rounded-full lg-btn-primary text-[13px] font-medium whitespace-nowrap"
            >
              <Upload className="w-4 h-4" strokeWidth={1.8} />
              <span>Choose audio files</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
