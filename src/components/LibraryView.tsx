import { useState } from 'react';
import {
  ArrowLeft,
  FolderPlus,
  Play,
  Plus,
  Shuffle,
  Trash2,
} from 'lucide-react';
import type { Playlist, Track } from '../types';
import { TrackRow } from './TrackRow';
import { formatBytes } from '../lib/format';

type LibraryFilter = 'all' | 'offline' | 'liked' | 'playlists';

interface LibraryViewProps {
  tracks: Track[];
  playlists: Playlist[];
  likedIds: string[];
  currentTrack: Track | null;
  isPlaying: boolean;
  cachingId: string | null;
  storageInfo: { count: number; bytes: number };
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onShuffleAll: (list: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onOpenPlaylistPicker: (track: Track) => void;
  onCacheTrack: (track: Track) => void;
  onDeleteUserTrack: (track: Track) => void;
  onCreatePlaylist: (name: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onRemoveFromPlaylist: (playlistId: string, trackId: string) => void;
  onImportLocalClick: () => void;
}

export function LibraryView({
  tracks,
  playlists,
  likedIds,
  currentTrack,
  isPlaying,
  cachingId,
  storageInfo,
  onPlayTrack,
  onShuffleAll,
  onToggleLike,
  onOpenPlaylistPicker,
  onCacheTrack,
  onDeleteUserTrack,
  onCreatePlaylist,
  onDeletePlaylist,
  onRemoveFromPlaylist,
  onImportLocalClick,
}: LibraryViewProps) {
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  const offlineTracks = tracks.filter(
    (t) => t.source === 'local' || t.source === 'cached'
  );
  const likedTracks = tracks.filter((t) => likedIds.includes(t.id));
  const activePlaylist = playlists.find((p) => p.id === activePlaylistId) || null;
  const activePlaylistTracks = activePlaylist
    ? activePlaylist.trackIds
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t))
    : [];

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed);
    setNewPlaylistName('');
  };

  if (activePlaylist) {
    return (
      <div className="space-y-6 animate-content-fade pb-6">
        <button
          type="button"
          onClick={() => setActivePlaylistId(null)}
          className="inline-flex items-center gap-1.5 px-3 h-8 rounded-full lg-btn text-[13px] text-white/85"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.6} />
          <span>Back to playlists</span>
        </button>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-[30px] leading-10 font-medium text-white">
              {activePlaylist.name}
            </h1>
            <p className="font-mono text-[12px] text-white/55 tabular-nums mt-1">
              {activePlaylistTracks.length} tracks
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={activePlaylistTracks.length === 0}
              onClick={() =>
                activePlaylistTracks[0] &&
                onPlayTrack(activePlaylistTracks[0], activePlaylistTracks)
              }
              className="inline-flex items-center gap-2 px-4 h-10 rounded-full lg-btn-primary text-[13px] font-medium disabled:opacity-40 whitespace-nowrap"
            >
              <Play className="w-4 h-4" strokeWidth={2.2} />
              <span>Play all</span>
            </button>
            <button
              type="button"
              disabled={activePlaylistTracks.length === 0}
              onClick={() => onShuffleAll(activePlaylistTracks)}
              className="inline-flex items-center gap-2 px-4 h-10 rounded-full lg-btn text-[13px] text-white disabled:opacity-40 whitespace-nowrap"
            >
              <Shuffle className="w-4 h-4" strokeWidth={1.6} />
              <span>Shuffle</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onDeletePlaylist(activePlaylist.id);
                setActivePlaylistId(null);
              }}
              aria-label="Delete playlist"
              className="w-10 h-10 flex items-center justify-center rounded-full lg-btn text-white/70 hover:text-bad"
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.6} />
            </button>
          </div>
        </div>

        <div className="rounded-[26px] lg-card lg-refract-edge p-2 space-y-0.5">
          {activePlaylistTracks.length === 0 ? (
            <div className="py-12 text-center text-[14px] text-white/55">
              This playlist is empty. Add tracks using the playlist icon on any row
            </div>
          ) : (
            activePlaylistTracks.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked={likedIds.includes(track.id)}
                isCaching={cachingId === track.id}
                onPlay={(t) => onPlayTrack(t, activePlaylistTracks)}
                onToggleLike={onToggleLike}
                onCacheTrack={onCacheTrack}
                onRemove={(t) => onRemoveFromPlaylist(activePlaylist.id, t.id)}
              />
            ))
          )}
        </div>
      </div>
    );
  }

  const displayedTracks =
    filter === 'offline' ? offlineTracks : filter === 'liked' ? likedTracks : tracks;

  return (
    <div className="space-y-6 animate-content-fade pb-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] leading-10 font-medium tracking-[-0.02em] text-white">
            Library
          </h1>
          <p className="text-[14px] text-white/65 mt-1 tabular-nums">
            {tracks.length} tracks · {formatBytes(storageInfo.bytes)} stored locally
          </p>
        </div>

        <button
          type="button"
          onClick={onImportLocalClick}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 h-10 rounded-full lg-btn-primary text-[13px] font-medium whitespace-nowrap"
        >
          <FolderPlus className="w-4 h-4" strokeWidth={1.85} />
          <span>Import files</span>
        </button>
      </div>

      <div className="inline-flex items-center p-1 rounded-full lg-pill overflow-x-auto max-w-full">
        {(
          [
            { id: 'all', label: `All (${tracks.length})` },
            { id: 'offline', label: `Offline (${offlineTracks.length})` },
            { id: 'liked', label: `Liked (${likedTracks.length})` },
            { id: 'playlists', label: `Playlists (${playlists.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3.5 h-8 rounded-full text-[13px] whitespace-nowrap transition-all ${
              filter === tab.id ? 'lg-raised text-white font-medium' : 'text-white/60 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filter === 'playlists' ? (
        <div className="space-y-4">
          <form
            onSubmit={handleCreatePlaylist}
            className="flex items-center gap-2 max-w-[440px]"
          >
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="New playlist name"
              className="flex-1 h-10 px-4 rounded-full lg-input text-[13px] text-white placeholder:text-white/40"
            />
            <button
              type="submit"
              disabled={!newPlaylistName.trim()}
              className="inline-flex items-center gap-1.5 px-4 h-10 rounded-full lg-btn-primary text-[13px] font-medium disabled:opacity-40 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" strokeWidth={1.85} />
              <span>Create</span>
            </button>
          </form>

          {playlists.length === 0 ? (
            <div className="rounded-[24px] lg-card py-12 text-center text-[14px] text-white/55">
              Create your first playlist to organize local and streamed tracks
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {playlists.map((pl) => {
                const firstTrack = tracks.find((t) => t.id === pl.trackIds[0]);
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => setActivePlaylistId(pl.id)}
                    className="flex items-center gap-3.5 p-3 rounded-[22px] lg-card text-left transition-all hover:-translate-y-0.5 hover:bg-white/10"
                  >
                    <div className="w-14 h-14 rounded-[14px] bg-black/35 border border-white/20 overflow-hidden shrink-0 flex items-center justify-center">
                      {firstTrack ? (
                        <img
                          src={firstTrack.artworkUrl}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="font-mono text-[16px] text-white/60">
                          {pl.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-medium text-white">
                        {pl.name}
                      </div>
                      <div className="font-mono text-[12px] text-white/55 tabular-nums mt-0.5">
                        {pl.trackIds.length} tracks
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-[26px] lg-card lg-refract-edge p-2 space-y-0.5">
          {displayedTracks.length === 0 ? (
            <div className="py-12 text-center space-y-2.5">
              <p className="text-[14px] text-white/75">
                {filter === 'offline'
                  ? 'No local or cached offline tracks yet'
                  : filter === 'liked'
                    ? 'No liked tracks yet'
                    : 'Your library is empty'}
              </p>
              {filter === 'offline' && (
                <button
                  type="button"
                  onClick={onImportLocalClick}
                  className="inline-flex items-center gap-1.5 px-4 h-9 rounded-full lg-btn text-[13px] text-white"
                >
                  <FolderPlus className="w-4 h-4" strokeWidth={1.6} />
                  <span>Import local files</span>
                </button>
              )}
            </div>
          ) : (
            displayedTracks.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked={likedIds.includes(track.id)}
                isCaching={cachingId === track.id}
                onPlay={(t) => onPlayTrack(t, displayedTracks)}
                onToggleLike={onToggleLike}
                onOpenPlaylistPicker={onOpenPlaylistPicker}
                onCacheTrack={onCacheTrack}
                onRemove={
                  track.provider !== 'built-in'
                    ? (t) => onDeleteUserTrack(t)
                    : undefined
                }
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}
