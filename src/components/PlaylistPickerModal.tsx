import { useState } from 'react';
import { Check, ListEnd, Plus, X } from 'lucide-react';
import type { Playlist, Track } from '../types';

interface PlaylistPickerModalProps {
  track: Track | null;
  playlists: Playlist[];
  onClose: () => void;
  onAddToQueue: (track: Track) => void;
  onToggleTrackInPlaylist: (playlistId: string, track: Track) => void;
  onCreatePlaylist: (name: string, track?: Track) => void;
}

export function PlaylistPickerModal({
  track,
  playlists,
  onClose,
  onAddToQueue,
  onToggleTrackInPlaylist,
  onCreatePlaylist,
}: PlaylistPickerModalProps) {
  const [name, setName] = useState('');

  if (!track) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed, track);
    setName('');
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-xl flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add to playlist"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[400px] rounded-t-[28px] sm:rounded-[28px] lg-shell lg-refract-edge p-5 space-y-4 animate-sheet-rise"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[16px] font-medium text-white truncate">
              {track.title}
            </h2>
            <p className="text-[13px] text-white/60 truncate mt-0.5">
              {track.artist}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 flex items-center justify-center rounded-full lg-btn text-white"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onAddToQueue(track);
            onClose();
          }}
          className="w-full flex items-center gap-3 px-4 h-11 rounded-full lg-btn text-[14px] text-white"
        >
          <ListEnd className="w-4 h-4 text-white/75" strokeWidth={1.6} />
          <span>Add to playback queue</span>
        </button>

        <div className="space-y-1 max-h-52 overflow-y-auto scroll-area">
          {playlists.length === 0 ? (
            <p className="text-[13px] text-white/50 py-3 text-center">
              No playlists yet. Create one below
            </p>
          ) : (
            playlists.map((pl) => {
              const included = pl.trackIds.includes(track.id);
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => onToggleTrackInPlaylist(pl.id, track)}
                  className="w-full flex items-center justify-between gap-3 px-3 h-11 rounded-[14px] text-left hover:bg-white/10 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[14px] text-white">{pl.name}</div>
                    <div className="font-mono text-[11px] text-white/50 tabular-nums">
                      {pl.trackIds.length} tracks
                    </div>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 ${
                      included
                        ? 'bg-amber-signal border-amber-signal text-[#0b0e15]'
                        : 'border-white/30 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                  </span>
                </button>
              );
            })
          )}
        </div>

        <form onSubmit={handleCreate} className="flex items-center gap-2 pt-2 border-t border-white/10">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New playlist name"
            className="flex-1 h-10 px-4 rounded-full lg-input text-[13px] text-white placeholder:text-white/40"
          />
          <button
            type="submit"
            disabled={!name.trim()}
            className="inline-flex items-center gap-1 px-4 h-10 rounded-full lg-btn-primary text-[13px] font-medium disabled:opacity-40 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" strokeWidth={1.8} />
            <span>Create</span>
          </button>
        </form>
      </div>
    </div>
  );
}
