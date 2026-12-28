import {
  Disc3,
  FolderPlus,
  Library,
  Pause,
  Play,
  Radio,
  Search,
} from 'lucide-react';
import type { ExternalMediaSnapshot, PlaybackMode, Track } from '../types';
import { TrackRow } from './TrackRow';

interface HomeViewProps {
  activeMode: PlaybackMode;
  externalSnapshot: ExternalMediaSnapshot | null;
  externalIsNative: boolean;
  realTracks: Track[];
  sampleTracks: Track[];
  recentTracks: Track[];
  currentInternalTrack: Track | null;
  internalPlaying: boolean;
  likedIds: string[];
  playlistCount: number;
  cachingId: string | null;
  onEnterLiveMode: () => void;
  onEnterLibraryTab: () => void;
  onPlayInternalTrack: (track: Track, list?: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onOpenPlaylistPicker: (track: Track) => void;
  onCacheTrack: (track: Track) => void;
  onImportLocalClick: () => void;
  onGoSearch: () => void;
}

export function HomeView({
  activeMode,
  externalSnapshot,
  externalIsNative,
  realTracks,
  sampleTracks,
  recentTracks,
  currentInternalTrack,
  internalPlaying,
  likedIds,
  playlistCount,
  cachingId,
  onEnterLiveMode,
  onEnterLibraryTab,
  onPlayInternalTrack,
  onToggleLike,
  onOpenPlaylistPicker,
  onCacheTrack,
  onImportLocalClick,
  onGoSearch,
}: HomeViewProps) {
  const realRecent = recentTracks.filter((t) => t.origin !== 'sample').slice(0, 4);

  return (
    <div className="space-y-7 animate-content-fade pb-6">
      <div>
        <h1 className="text-[30px] md:text-[34px] leading-10 font-medium tracking-[-0.02em] text-white">
          My Muzics
        </h1>
        <p className="text-[14px] text-white/65 mt-1">
          Lyrics-first companion for Spotify and other players, with your own offline library
        </p>
      </div>

      {/* Two Clear Mutually Exclusive Mode Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Mode 1: Live Lyrics (Primary) */}
        <div
          className={`rounded-[28px] lg-card lg-refract-edge p-5 flex flex-col justify-between gap-4 ${
            activeMode === 'live' ? 'border-amber-signal/55' : ''
          }`}
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full lg-pill font-mono text-[11px] text-amber-signal">
                <Radio className="w-3.5 h-3.5" strokeWidth={1.8} />
                <span>Mode 1 · Primary</span>
              </span>
              {activeMode === 'live' && (
                <span className="font-mono text-[11px] text-ok">Active</span>
              )}
            </div>
            <h2 className="text-[22px] font-medium text-white">Live Lyrics</h2>
            <p className="text-[13px] text-white/70 leading-5">
              {externalSnapshot?.title
                ? `Detected: ${externalSnapshot.title} — ${externalSnapshot.artist || externalSnapshot.appLabel}`
                : externalIsNative
                  ? 'Follow Spotify or another Android music app and view synced lyrics automatically.'
                  : 'Android APK feature: follows Spotify and other players using MediaSession access (never reads notification text).'}
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={onEnterLiveMode}
              className="inline-flex items-center gap-2 px-5 h-10 rounded-full lg-btn-primary text-[13px] font-medium"
            >
              <Radio className="w-4 h-4" strokeWidth={2} />
              <span>{externalSnapshot?.title ? 'Continue Live Lyrics' : 'Open Live Lyrics'}</span>
            </button>
          </div>
        </div>

        {/* Mode 2: My Library (Internal Player) */}
        <div
          className={`rounded-[28px] lg-card lg-refract-edge p-5 flex flex-col justify-between gap-4 ${
            activeMode === 'library' ? 'border-ok/55' : ''
          }`}
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full lg-pill font-mono text-[11px] text-white/75">
                <Disc3 className="w-3.5 h-3.5" strokeWidth={1.8} />
                <span>Mode 2 · Internal</span>
              </span>
              {activeMode === 'library' && internalPlaying && (
                <span className="font-mono text-[11px] text-ok">Playing</span>
              )}
            </div>
            <h2 className="text-[22px] font-medium text-white">My Library</h2>
            <p className="text-[13px] text-white/70 leading-5">
              {currentInternalTrack
                ? `Last track: ${currentInternalTrack.title} — ${currentInternalTrack.artist}`
                : `Play your own local files, cached streams, or Windows hub tracks (${realTracks.length} tracks · ${playlistCount} playlists).`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {currentInternalTrack && (
              <button
                type="button"
                onClick={() => onPlayInternalTrack(currentInternalTrack)}
                className="inline-flex items-center gap-2 px-4 h-10 rounded-full lg-btn-primary text-[13px] font-medium"
              >
                {activeMode === 'library' && internalPlaying ? (
                  <>
                    <Pause className="w-4 h-4" strokeWidth={2.2} />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" strokeWidth={2.2} />
                    <span>Resume track</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onEnterLibraryTab}
              className="inline-flex items-center gap-2 px-4 h-10 rounded-full lg-btn text-[13px] font-medium text-white"
            >
              <Library className="w-4 h-4" strokeWidth={1.6} />
              <span>Browse library</span>
            </button>
          </div>
        </div>
      </section>

      {/* Shortcuts & Stats */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-[22px] lg-card px-4 py-3.5">
          <div className="text-[12px] text-white/60">My tracks</div>
          <div className="font-mono text-[24px] leading-8 font-medium tabular-nums text-white mt-0.5">
            {realTracks.length}
          </div>
        </div>
        <div className="rounded-[22px] lg-card px-4 py-3.5">
          <div className="text-[12px] text-white/60">Liked songs</div>
          <div className="font-mono text-[24px] leading-8 font-medium tabular-nums text-white mt-0.5">
            {likedIds.length}
          </div>
        </div>
        <button
          type="button"
          onClick={onImportLocalClick}
          className="rounded-[22px] lg-card px-4 py-3.5 text-left hover:bg-white/10 transition-colors"
        >
          <FolderPlus className="w-4 h-4 text-ok mb-1.5" strokeWidth={1.7} />
          <div className="text-[13px] font-medium text-white">Import audio</div>
        </button>
        <button
          type="button"
          onClick={onGoSearch}
          className="rounded-[22px] lg-card px-4 py-3.5 text-left hover:bg-white/10 transition-colors"
        >
          <Search className="w-4 h-4 text-amber-signal mb-1.5" strokeWidth={1.7} />
          <div className="text-[13px] font-medium text-white">Find streams</div>
        </button>
      </section>

      {/* Recent real tracks */}
      {realRecent.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-[16px] font-medium text-white px-1">Recent in your library</h2>
          <div className="rounded-[26px] lg-card lg-refract-edge p-2 space-y-0.5">
            {realRecent.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                isCurrent={activeMode === 'library' && currentInternalTrack?.id === track.id}
                isPlaying={activeMode === 'library' && internalPlaying}
                isLiked={likedIds.includes(track.id)}
                isCaching={cachingId === track.id}
                onPlay={(t) => onPlayInternalTrack(t, realTracks)}
                onToggleLike={onToggleLike}
                onOpenPlaylistPicker={onOpenPlaylistPicker}
                onCacheTrack={onCacheTrack}
              />
            ))}
          </div>
        </section>
      )}

      {/* Clearly Separated Demo Samples Section */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <div>
            <h2 className="text-[15px] font-medium text-white/90">Demo samples (for testing)</h2>
            <p className="text-[12px] text-white/50">
              Generated locally only when played — separate from your real library
            </p>
          </div>
          <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-white/10 text-white/60">
            Not saved
          </span>
        </div>

        <div className="rounded-[26px] lg-card p-2 space-y-0.5">
          {sampleTracks.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              index={idx}
              isCurrent={activeMode === 'library' && currentInternalTrack?.id === track.id}
              isPlaying={activeMode === 'library' && internalPlaying}
              isLiked={likedIds.includes(track.id)}
              onPlay={(t) => onPlayInternalTrack(t, sampleTracks)}
              onToggleLike={onToggleLike}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
