import { FolderPlus, Pause, Play, Search, Shuffle } from 'lucide-react';
import type { Track } from '../types';
import { TrackRow } from './TrackRow';
import { SourceBadge } from './SourceBadge';
import { formatTime } from '../lib/format';

interface HomeViewProps {
  tracks: Track[];
  recentTracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: string[];
  playlistCount: number;
  cachingId: string | null;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onShuffleAll: (list: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onOpenPlaylistPicker: (track: Track) => void;
  onCacheTrack: (track: Track) => void;
  onImportLocalClick: () => void;
  onGoSearch: () => void;
}

export function HomeView({
  tracks,
  recentTracks,
  currentTrack,
  isPlaying,
  likedIds,
  playlistCount,
  cachingId,
  onPlayTrack,
  onShuffleAll,
  onToggleLike,
  onOpenPlaylistPicker,
  onCacheTrack,
  onImportLocalClick,
  onGoSearch,
}: HomeViewProps) {
  const offlineCount = tracks.filter((t) => t.source === 'local' || t.source === 'cached').length;
  const featured = currentTrack || tracks[0] || null;
  const shelf = (recentTracks.length > 0 ? recentTracks : tracks).slice(0, 6);

  return (
    <div className="space-y-7 animate-content-fade pb-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] md:text-[34px] leading-10 font-medium tracking-[-0.02em] text-white">
            Listening deck
          </h1>
          <p className="text-[14px] text-white/65 mt-1">
            Local files, offline cache, and open streams
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onImportLocalClick}
            className="inline-flex items-center gap-2 px-4 h-10 rounded-full lg-btn text-[13px] font-medium text-white whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4 text-white/80" strokeWidth={1.6} />
            <span>Add audio files</span>
          </button>
          <button
            type="button"
            onClick={onGoSearch}
            className="inline-flex items-center gap-2 px-4 h-10 rounded-full lg-btn-primary text-[13px] font-medium whitespace-nowrap"
          >
            <Search className="w-4 h-4" strokeWidth={1.9} />
            <span>Stream catalog</span>
          </button>
        </div>
      </div>

      {/* Featured Liquid Glass Hero Deck */}
      {featured && (
        <section className="rounded-[28px] lg-card lg-refract-edge p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-[20px] overflow-hidden bg-black/35 border border-white/25 shrink-0 shadow-2xl">
            <img
              src={featured.artworkUrl}
              alt={`${featured.title} cover`}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full lg-pill text-[11px]">
              <SourceBadge source={featured.source} />
              <span className="text-white/25">·</span>
              <span className="font-mono text-white/65 tabular-nums">
                {featured.format || 'AUDIO'}
              </span>
              {featured.duration > 0 && (
                <>
                  <span className="text-white/25">·</span>
                  <span className="font-mono text-white/65 tabular-nums">
                    {formatTime(featured.duration)}
                  </span>
                </>
              )}
            </div>

            <div>
              <h2 className="text-[22px] sm:text-[26px] leading-8 font-medium text-white truncate">
                {featured.title}
              </h2>
              <p className="text-[14px] text-white/70 truncate">
                {featured.artist} — {featured.album}
              </p>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onPlayTrack(featured, tracks)}
                className="inline-flex items-center gap-2 px-5 h-10 rounded-full lg-btn-primary text-[13px] font-medium whitespace-nowrap"
              >
                {currentTrack?.id === featured.id && isPlaying ? (
                  <>
                    <Pause className="w-4 h-4" strokeWidth={2.2} />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" strokeWidth={2.2} />
                    <span>Play now</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onShuffleAll(tracks)}
                className="inline-flex items-center gap-2 px-4 h-10 rounded-full lg-btn text-[13px] font-medium text-white whitespace-nowrap"
              >
                <Shuffle className="w-4 h-4 text-white/80" strokeWidth={1.6} />
                <span>Shuffle all</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Glass Stats Row */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Library tracks', value: tracks.length },
          { label: 'Offline & local', value: offlineCount },
          { label: 'Liked songs', value: likedIds.length },
          { label: 'Playlists', value: playlistCount },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-[22px] lg-card px-4 py-3.5"
          >
            <div className="text-[12px] text-white/60">{stat.label}</div>
            <div className="font-mono text-[26px] leading-8 font-medium tabular-nums text-white mt-1">
              {stat.value}
            </div>
          </div>
        ))}
      </section>

      {/* Recently Played Glass Sleeves */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[16px] font-medium text-white">
            {recentTracks.length > 0 ? 'Recently played' : 'Quick sessions'}
          </h2>
          <span className="font-mono text-[12px] text-white/50 tabular-nums">
            {shelf.length} items
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
          {shelf.map((track) => {
            const active = currentTrack?.id === track.id;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => onPlayTrack(track, shelf)}
                className={`group text-left rounded-[22px] p-2.5 transition-all duration-200 hover:-translate-y-0.5 ${
                  active ? 'lg-raised' : 'lg-card'
                }`}
              >
                <div className="relative aspect-square rounded-[14px] overflow-hidden bg-black/35 border border-white/20 mb-2.5">
                  <img
                    src={track.artworkUrl}
                    alt=""
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <div
                    className={`absolute right-2 bottom-2 w-8 h-8 rounded-full flex items-center justify-center lg-island text-white transition-opacity ${
                      active ? 'opacity-100 text-amber-signal' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {active && isPlaying ? (
                      <Pause className="w-3.5 h-3.5" strokeWidth={2.2} />
                    ) : (
                      <Play className="w-3.5 h-3.5 ml-0.5" strokeWidth={2.2} />
                    )}
                  </div>
                </div>
                <div
                  className={`truncate text-[13px] font-medium leading-4 px-0.5 ${
                    active ? 'text-amber-signal' : 'text-white'
                  }`}
                >
                  {track.title}
                </div>
                <div className="truncate text-[12px] text-white/60 mt-1 px-0.5">
                  {track.artist}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Track List */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[16px] font-medium text-white">All playable tracks</h2>
          <span className="font-mono text-[12px] text-white/50 tabular-nums">
            {tracks.length} total
          </span>
        </div>

        <div className="rounded-[26px] lg-card lg-refract-edge p-2 space-y-0.5">
          {tracks.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              index={idx}
              isCurrent={currentTrack?.id === track.id}
              isPlaying={isPlaying}
              isLiked={likedIds.includes(track.id)}
              isCaching={cachingId === track.id}
              onPlay={(t) => onPlayTrack(t, tracks)}
              onToggleLike={onToggleLike}
              onOpenPlaylistPicker={onOpenPlaylistPicker}
              onCacheTrack={onCacheTrack}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
