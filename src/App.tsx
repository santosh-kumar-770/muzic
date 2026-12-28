import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Disc3,
  HardDrive,
  Home,
  Library,
  Minimize2,
  MoreHorizontal,
  PanelRightOpen,
  Radio,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Wifi,
} from 'lucide-react';
import type {
  AppSettings,
  HandoffPayload,
  NavTab,
  PlaybackMode,
  SharedNowPlaying,
  Track,
} from './types';
import { runStorageMigration, repository } from './lib/storage';
import { buildLyricsCacheKey } from './lib/lyricsService';
import { audioEngine } from './lib/audioEngine';
import { useLibrary } from './hooks/useLibrary';
import { useInternalPlayer } from './hooks/useInternalPlayer';
import { useExternalPlayer } from './hooks/useExternalPlayer';
import { useLyrics } from './hooks/useLyrics';
import { useSync } from './hooks/useSync';
import { HomeView } from './components/HomeView';
import { LiveLyricsView } from './components/LiveLyricsView';
import { LibraryView } from './components/LibraryView';
import { SearchView } from './components/SearchView';
import { MoreView } from './components/MoreView';
import {
  AppearanceSection,
  EqualizerSection,
  SettingsPrivacySection,
  SourcesSection,
  StorageBackupSection,
} from './components/MoreSections';
import { SyncView } from './components/SyncView';
import { MiniPlayer } from './components/MiniPlayer';
import { NowPlayingSheet } from './components/NowPlayingSheet';
import { PlaylistPickerModal } from './components/PlaylistPickerModal';
import { DynamicIsland } from './components/DynamicIsland';
import { DesktopLyricsPane } from './components/DesktopLyricsPane';

runStorageMigration();

const MOBILE_TABS: { id: NavTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'live', label: 'Live Lyrics', icon: Radio },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'more', label: 'More', icon: MoreHorizontal },
];

const DESKTOP_NAV: { id: NavTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'live', label: 'Live Lyrics', icon: Radio },
  { id: 'library', label: 'My Library', icon: Library },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'sync', label: 'Wi-Fi Sync', icon: Wifi },
  { id: 'equalizer', label: 'Equalizer', icon: SlidersHorizontal },
  { id: 'appearance', label: 'Appearance', icon: Sparkles },
  { id: 'storage', label: 'Storage', icon: HardDrive },
  { id: 'settings', label: 'Privacy', icon: Shield },
];

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => repository.loadSettings());
  const [tab, setTab] = useState<NavTab>('home');
  const [activeMode, setActiveMode] = useState<PlaybackMode>(settings.defaultMode || 'live');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const [miniDeckMode, setMiniDeckMode] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    repository.saveSettings(settings);
  }, [settings]);

  const lyrics = useLyrics(settings.autoFetchLyrics);
  const hubTracksRef = useRef<Track[]>([]);

  const library = useLibrary(hubTracksRef.current, showToast);

  const internal = useInternalPlayer(
    settings.defaultSpeed,
    (track) => {
      setActiveMode('library');
      if (track.origin !== 'sample') library.pushRecent(track.id);
    },
    showToast
  );

  const sync = useSync({
    playlists: library.playlists,
    deletedPlaylistsRef: library.deletedPlaylistsRef,
    likedIds: library.likedIds,
    deletedLikesRef: library.deletedLikesRef,
    recentIds: library.recentIds,
    userTracks: library.userTracks,
    lyricsCache: lyrics.cache,
    eq: internal.eq,
    eqUpdatedAtRef: internal.eqUpdatedAtRef,
    onApplyRemoteState: (remote) => {
      library.applyRemoteSyncState(remote);
      if (remote.lyricsCache) lyrics.mergeRemoteCache(remote.lyricsCache);
      if (remote.eq) internal.setEq(remote.eq);
    },
    showToast,
  });

  // Keep ref aligned so library sees latest hub tracks without circular dependency
  hubTracksRef.current = sync.hubTracks;
  const allRealTracks = useMemo(() => {
    const userIds = new Set(library.userTracks.map((t) => t.id));
    return [...library.userTracks, ...sync.hubTracks.filter((t) => !userIds.has(t.id))];
  }, [library.userTracks, sync.hubTracks]);

  const external = useExternalPlayer(activeMode === 'live');

  // Strict mutual exclusion between Live Lyrics mode and My Library mode
  const enterLiveMode = useCallback(() => {
    if (internal.isPlaying) {
      internal.pause();
    }
    setActiveMode('live');
    setSheetOpen(false);
    setTab('live');
  }, [internal]);

  const handlePlayInternal = useCallback(
    (track: Track, list?: Track[]) => {
      setActiveMode('library');
      if (internal.currentTrack?.id === track.id) {
        void internal.togglePlay();
      } else {
        void internal.playTrack(track, list);
      }
    },
    [internal]
  );

  // Unified Now Playing model shared across DesktopLyricsPane & DynamicIsland
  const sharedNowPlaying: SharedNowPlaying | null = useMemo(() => {
    if (activeMode === 'live' && external.snapshot?.title) {
      const s = external.snapshot;
      return {
        mode: 'live',
        trackKey: buildLyricsCacheKey(s.title, s.artist),
        title: s.title,
        artist: s.artist || 'Unknown artist',
        album: s.album,
        artworkUrl: s.artworkUrl || '',
        duration: s.duration,
        position: external.displayPosition,
        isPlaying: s.state === 'playing',
        originLabel: s.appLabel,
      };
    }
    if (internal.currentTrack) {
      const t = internal.currentTrack;
      return {
        mode: 'library',
        trackKey: buildLyricsCacheKey(t.title, t.artist),
        trackId: t.id,
        title: t.title,
        artist: t.artist,
        album: t.album,
        artworkUrl: t.artworkUrl,
        duration: internal.duration || t.duration,
        position: internal.currentTime,
        isPlaying: internal.isPlaying,
        originLabel: t.origin,
        accentHex: t.accentHex,
      };
    }
    return null;
  }, [
    activeMode,
    external.displayPosition,
    external.snapshot,
    internal.currentTime,
    internal.currentTrack,
    internal.duration,
    internal.isPlaying,
  ]);

  // Auto-fetch lyrics for active track (shared across BOTH modes!)
  const activeLyricsTrackKey = sharedNowPlaying?.trackKey || '';
  const activeEmbeddedLyrics =
    activeMode === 'library' ? internal.currentTrack?.embeddedLyrics : undefined;

  useEffect(() => {
    if (!sharedNowPlaying || !settings.autoFetchLyrics) return;
    if (activeMode === 'library' && internal.currentTrack?.origin === 'sample' && activeEmbeddedLyrics) {
      void lyrics.fetchLyrics(
        { title: sharedNowPlaying.title, artist: sharedNowPlaying.artist },
        { embeddedLyrics: activeEmbeddedLyrics, trackId: sharedNowPlaying.trackId }
      );
      return;
    }
    void lyrics.fetchLyrics(
      {
        title: sharedNowPlaying.title,
        artist: sharedNowPlaying.artist,
        album: sharedNowPlaying.album,
        duration: sharedNowPlaying.duration,
      },
      { embeddedLyrics: activeEmbeddedLyrics, trackId: sharedNowPlaying.trackId }
    );
  }, [activeLyricsTrackKey, activeMode, settings.autoFetchLyrics]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeLyricsEntry = sharedNowPlaying
    ? lyrics.getCached(sharedNowPlaying.title, sharedNowPlaying.artist, activeEmbeddedLyrics)
    : null;

  const recentTracks = useMemo(
    () =>
      library.recentIds
        .map((id) => allRealTracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t)),
    [allRealTracks, library.recentIds]
  );

  // Apply Liquid Glass optics & tint
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.glass = settings.glassIntensity || 'balanced';
    const presets: Record<AppSettings['glassTint'], [string, string, string]> = {
      adaptive: [sharedNowPlaying?.accentHex || '#e8a246', '#2b5c8f', '#1d2c44'],
      amber: ['#e8a246', '#8f552b', '#2b1e16'],
      glacier: ['#5fa8d3', '#235e8f', '#14263b'],
      emerald: ['#4cc38a', '#1d6f5c', '#122925'],
      rose: ['#d96c8a', '#6d355d', '#241524'],
    };
    const [a, b, c] = presets[settings.glassTint || 'adaptive'] || presets.adaptive;
    root.style.setProperty('--ambient-a', a);
    root.style.setProperty('--ambient-b', b);
    root.style.setProperty('--ambient-c', c);
  }, [settings.glassIntensity, settings.glassTint, sharedNowPlaying?.accentHex]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setMiniDeckMode((m) => !m);
        return;
      }
      if (isInput) return;
      if (e.code === 'Space' && activeMode === 'library') {
        e.preventDefault();
        void internal.togglePlay();
      } else if (e.code === 'ArrowRight' && activeMode === 'library') {
        internal.seek(internal.currentTime + 5);
      } else if (e.code === 'ArrowLeft' && activeMode === 'library') {
        internal.seek(internal.currentTime - 5);
      } else if (e.key.toLowerCase() === 'm') {
        internal.setMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeMode, internal]);

  const handleDeleteTrack = async (track: Track) => {
    internal.handleTrackDeleted(track.id);
    await library.deleteTrack(track);
  };

  const handleAcceptHandoff = async (handoff: HandoffPayload) => {
    sync.setPendingHandoff(null);
    const match = allRealTracks.find((t) => t.id === handoff.trackId) || (handoff.track as Track | null);
    if (!match) {
      showToast('Track from handoff is not available on this device');
      return;
    }
    setActiveMode('library');
    await internal.playTrack(match);
    window.setTimeout(() => {
      internal.seek(handoff.position || 0);
      if (!handoff.isPlaying) internal.pause();
    }, 350);
  };

  const isMoreSection = ['more', 'sync', 'equalizer', 'appearance', 'sources', 'storage', 'settings'].includes(tab);
  const showInternalChrome =
    !miniDeckMode &&
    activeMode === 'library' &&
    Boolean(internal.currentTrack) &&
    tab !== 'live';

  // Hide Dynamic Island when inside Live Lyrics full screen so player surfaces do not compete
  const showDynamicIsland =
    miniDeckMode ||
    (settings.islandMode !== 'off' &&
      tab !== 'live' &&
      !sheetOpen &&
      Boolean(internal.currentTrack) &&
      activeMode === 'library');

  return (
    <div
      className="relative h-full flex flex-col text-white overflow-hidden"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files?.length) {
          void library.importLocalFiles(e.dataTransfer.files);
        }
      }}
    >
      <div
        className={`liquid-ambient ${settings.ambientBackdrop ? '' : 'liquid-ambient-muted'}`}
        aria-hidden="true"
      />

      {showDynamicIsland && (
        <DynamicIsland
          track={internal.currentTrack}
          isPlaying={internal.isPlaying}
          currentTime={internal.currentTime}
          duration={internal.duration}
          isLiked={internal.currentTrack ? library.likedIds.includes(internal.currentTrack.id) : false}
          mode={settings.islandMode}
          position={settings.islandPosition}
          syncConnected={sync.connected}
          sleepTimer={internal.sleepTimer}
          pendingHandoff={sync.pendingHandoff}
          toastText={toast}
          standaloneMiniDeck={miniDeckMode}
          onTogglePlay={() => void internal.togglePlay()}
          onPrev={internal.prev}
          onNext={internal.next}
          onSeek={internal.seek}
          onToggleLike={() => internal.currentTrack && library.toggleLike(internal.currentTrack)}
          onExpandPlayer={() => {
            setMiniDeckMode(false);
            setSheetOpen(true);
          }}
          onSendHandoff={() =>
            internal.currentTrack &&
            void sync.sendHandoff(internal.currentTrack, internal.currentTime, internal.isPlaying)
          }
          onAcceptHandoff={(h) => void handleAcceptHandoff(h)}
          onExitMiniDeck={() => setMiniDeckMode(false)}
        />
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.flac,.wav,.ogg,.opus,.m4a,.aac"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void library.importLocalFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {isDragging && (
        <div className="fixed inset-0 z-[70] lg-shell border-2 border-dashed border-amber-signal m-4 rounded-[28px] flex flex-col items-center justify-center gap-3 pointer-events-none">
          <Upload className="w-8 h-8 text-amber-signal" strokeWidth={1.6} />
          <p className="text-[16px] font-medium text-white">Drop audio files to import into My Library</p>
        </div>
      )}

      {!miniDeckMode && (
        <div className="relative z-10 flex-1 min-h-0 flex overflow-hidden">
          {/* Desktop Sidebar */}
          <aside className="hidden md:flex flex-col w-[236px] shrink-0 lg-shell lg-refract-edge rounded-[26px] m-3 mr-0 px-3 py-5 justify-between">
            <div className="space-y-5 overflow-y-auto scroll-area">
              <div className="flex items-center gap-2.5 px-2.5">
                <div className="w-8 h-8 rounded-[10px] lg-raised flex items-center justify-center">
                  <Disc3 className="w-4 h-4 text-amber-signal" strokeWidth={1.8} />
                </div>
                <span className="text-[16px] font-semibold tracking-[-0.01em] text-white">
                  My Muzics
                </span>
              </div>

              <div className="px-2">
                <span className="font-mono text-[10px] px-2.5 py-1 rounded-full bg-white/10 text-white/75">
                  Mode: {activeMode === 'live' ? 'Live Lyrics' : 'My Library'}
                </span>
              </div>

              <nav aria-label="Primary" className="space-y-1">
                {DESKTOP_NAV.map(({ id, label, icon: Icon }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => (id === 'live' ? enterLiveMode() : setTab(id))}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 h-10 px-3 rounded-full text-[14px] transition-all ${
                        active ? 'lg-raised text-white font-medium' : 'text-white/65 hover:text-white hover:bg-white/8'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${active ? 'text-amber-signal' : 'text-white/55'}`} strokeWidth={1.6} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="pt-3 border-t border-white/10 space-y-2 px-1">
                <button
                  type="button"
                  onClick={() => setMiniDeckMode(true)}
                  className="w-full flex items-center gap-2 h-9 px-3 rounded-full lg-btn text-[13px] text-white/90"
                >
                  <Minimize2 className="w-3.5 h-3.5 text-amber-signal" strokeWidth={1.6} />
                  <span>Mini Island</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center gap-2 h-9 px-3 rounded-full lg-btn text-[13px] text-white/85"
                >
                  <Upload className="w-3.5 h-3.5" strokeWidth={1.6} />
                  <span>Import audio</span>
                </button>
              </div>
            </div>

            <div className="px-2.5 pt-3 space-y-1 text-[12px] text-white/55 shrink-0">
              <div className="flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${sync.connected ? 'bg-ok' : 'bg-white/40'}`} />
                <span className="font-mono">{sync.connected ? 'LAN synced' : 'Standalone'}</span>
              </div>
              <p className="text-[11px] leading-4 text-white/45">Ctrl+Shift+M mini island</p>
            </div>
          </aside>

          {/* Main Region */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            <header
              className="md:hidden flex items-center justify-between px-4 pb-2 shrink-0"
              style={{
                paddingTop:
                  showDynamicIsland && settings.islandPosition === 'top'
                    ? 'calc(env(safe-area-inset-top) + 64px)'
                    : 'calc(env(safe-area-inset-top) + 12px)',
              }}
            >
              <div className="inline-flex items-center gap-2 px-3 h-9 rounded-full lg-pill">
                <Disc3 className="w-4 h-4 text-amber-signal" strokeWidth={1.8} />
                <span className="text-[14px] font-semibold text-white">My Muzics</span>
              </div>
              <span className="px-3 h-8 rounded-full lg-pill inline-flex items-center font-mono text-[11px] text-amber-signal">
                {activeMode === 'live' ? 'Live Lyrics' : 'My Library'}
              </span>
            </header>

            {!settings.desktopLyricsPane && sharedNowPlaying && (
              <button
                type="button"
                onClick={() => setSettings((s) => ({ ...s, desktopLyricsPane: true }))}
                title="Show live lyrics pane"
                aria-label="Show live lyrics pane"
                className="hidden xl:flex fixed right-4 bottom-24 z-30 w-10 h-10 rounded-full lg-btn items-center justify-center text-white"
              >
                <PanelRightOpen className="w-4 h-4" strokeWidth={1.6} />
              </button>
            )}

            <main
              className={`flex-1 min-h-0 overflow-y-auto scroll-area px-4 md:px-7 ${
                showDynamicIsland && settings.islandPosition === 'top' ? 'pt-4 md:pt-16' : 'pt-4 md:pt-7'
              }`}
            >
              <div className="max-w-[1080px] mx-auto">
                {tab === 'home' && (
                  <HomeView
                    activeMode={activeMode}
                    externalSnapshot={external.snapshot}
                    externalIsNative={external.isNative}
                    realTracks={allRealTracks}
                    sampleTracks={library.sampleTracks}
                    recentTracks={recentTracks}
                    currentInternalTrack={internal.currentTrack}
                    internalPlaying={internal.isPlaying}
                    likedIds={library.likedIds}
                    playlistCount={library.playlists.length}
                    cachingId={library.cachingId}
                    onEnterLiveMode={enterLiveMode}
                    onEnterLibraryTab={() => setTab('library')}
                    onPlayInternalTrack={handlePlayInternal}
                    onToggleLike={library.toggleLike}
                    onOpenPlaylistPicker={(t) => setPickerTrack(t)}
                    onCacheTrack={(t) => void library.cacheRemoteTrack(t)}
                    onImportLocalClick={() => fileInputRef.current?.click()}
                    onGoSearch={() => setTab('search')}
                  />
                )}

                {tab === 'live' && (
                  <LiveLyricsView
                    isNative={external.isNative}
                    permissionGranted={external.permissionGranted}
                    snapshot={external.snapshot}
                    displayPosition={external.displayPosition}
                    error={external.error}
                    lyricsEntry={activeLyricsEntry}
                    lyricsStatus={lyrics.status}
                    lyricsMessage={lyrics.statusMessage}
                    onOpenSettings={() => void external.openPermissionSettings()}
                    onRefresh={() => void external.refresh()}
                    onControl={(action, pos) => void external.sendControl(action, pos)}
                    onRefetchLyrics={(override) => {
                      if (!external.snapshot) return;
                      void lyrics.fetchLyrics(
                        {
                          title: override?.title || external.snapshot.title,
                          artist: override?.artist || external.snapshot.artist,
                          album: external.snapshot.album,
                          duration: external.snapshot.duration,
                        },
                        { force: true }
                      );
                    }}
                    onSaveManualLyrics={(raw) => {
                      if (!external.snapshot) return;
                      lyrics.saveManualLyrics(
                        {
                          title: external.snapshot.title,
                          artist: external.snapshot.artist,
                          album: external.snapshot.album,
                        },
                        raw
                      );
                      showToast('Lyrics saved locally');
                    }}
                    onOffsetChange={(ms) => {
                      if (!external.snapshot) return;
                      lyrics.setOffsetMs(external.snapshot.title, external.snapshot.artist, ms);
                    }}
                    onSwitchToLibrary={() => setTab('library')}
                  />
                )}

                {tab === 'library' && (
                  <LibraryView
                    realTracks={allRealTracks}
                    sampleTracks={library.sampleTracks}
                    playlists={library.playlists}
                    likedIds={library.likedIds}
                    currentTrack={internal.currentTrack}
                    isPlaying={internal.isPlaying}
                    cachingId={library.cachingId}
                    localBytes={library.storage.local.bytes}
                    cachedBytes={library.storage.cached.bytes}
                    onPlayTrack={handlePlayInternal}
                    onShuffleAll={(list) => {
                      setActiveMode('library');
                      internal.shuffleAll(list);
                    }}
                    onToggleLike={library.toggleLike}
                    onOpenPlaylistPicker={(t) => setPickerTrack(t)}
                    onCacheTrack={(t) => void library.cacheRemoteTrack(t)}
                    onDeleteTrack={(t) => void handleDeleteTrack(t)}
                    onCreatePlaylist={(name) => library.createPlaylist(name)}
                    onDeletePlaylist={library.deletePlaylist}
                    onRemoveFromPlaylist={library.removeFromPlaylist}
                    onImportLocalClick={() => fileInputRef.current?.click()}
                  />
                )}

                {tab === 'search' && (
                  <SearchView
                    settings={settings}
                    currentTrack={internal.currentTrack}
                    isPlaying={internal.isPlaying}
                    likedIds={library.likedIds}
                    cachingId={library.cachingId}
                    onPlayTrack={handlePlayInternal}
                    onToggleLike={library.toggleLike}
                    onOpenPlaylistPicker={(t) => setPickerTrack(t)}
                    onCacheTrack={(t) => void library.cacheRemoteTrack(t)}
                    onAddCustomTrack={(track) => {
                      library.ensureTrackStored(track);
                      handlePlayInternal(track, [track, ...internal.queue]);
                      showToast(`Added "${track.title}"`);
                    }}
                    onImportLocalClick={() => fileInputRef.current?.click()}
                  />
                )}

                {tab === 'more' && (
                  <MoreView syncConnected={sync.connected} onOpenSection={setTab} />
                )}

                {tab === 'sync' && (
                  <SyncView
                    config={sync.config}
                    hubStatus={sync.hubStatus}
                    connected={sync.connected}
                    needsPairing={sync.needsPairing}
                    syncing={sync.syncing}
                    connectedDevices={sync.connectedDevices}
                    hubTracks={sync.hubTracks}
                    localTracks={library.localOnlyTracks}
                    currentTrack={internal.currentTrack}
                    currentTime={internal.currentTime}
                    isPlaying={internal.isPlaying}
                    likedIds={library.likedIds}
                    cachingId={library.cachingId}
                    uploadingId={sync.uploadingId}
                    pendingHandoff={sync.pendingHandoff}
                    onBack={() => setTab('more')}
                    onConfigChange={sync.setConfig}
                    onConnectAndSync={(url) => void sync.performSync(url)}
                    onPair={(url, code) => void sync.pair(url, code)}
                    onUnpair={sync.unpair}
                    onRescanHub={() => void sync.rescanHub()}
                    onAddHubFolder={(p) => void sync.addHubFolder(p)}
                    onSendHandoff={() =>
                      internal.currentTrack &&
                      void sync.sendHandoff(internal.currentTrack, internal.currentTime, internal.isPlaying)
                    }
                    onAcceptHandoff={(h) => void handleAcceptHandoff(h)}
                    onDismissHandoff={() => sync.setPendingHandoff(null)}
                    onUploadLocalTrack={(t) => void sync.uploadLocalTrack(t)}
                    onPlayTrack={handlePlayInternal}
                    onToggleLike={library.toggleLike}
                    onOpenPlaylistPicker={(t) => setPickerTrack(t)}
                    onCacheTrack={(t) => void library.cacheRemoteTrack(t)}
                  />
                )}

                {tab === 'equalizer' && (
                  <EqualizerSection
                    eq={internal.eq}
                    isPlaying={internal.isPlaying}
                    onEqChange={internal.setEq}
                    onBack={() => setTab('more')}
                  />
                )}

                {tab === 'appearance' && (
                  <AppearanceSection
                    settings={settings}
                    onSettingsChange={setSettings}
                    onEnterMiniDeck={() => setMiniDeckMode(true)}
                    onBack={() => setTab('more')}
                  />
                )}

                {tab === 'sources' && (
                  <SourcesSection
                    settings={settings}
                    onSettingsChange={setSettings}
                    onBack={() => setTab('more')}
                  />
                )}

                {tab === 'storage' && (
                  <StorageBackupSection
                    storage={library.storage}
                    lyricsCount={Object.keys(lyrics.cache).length}
                    onClearCachedStreams={() => void library.clearOfflineStreamCache()}
                    onExportBackup={() => library.exportBackup(internal.eq, settings, lyrics.cache)}
                    onImportBackup={(file) =>
                      void library.importBackup(file, {
                        onEq: internal.setEq,
                        onSettings: (partial) => setSettings((s) => ({ ...s, ...partial })),
                        onLyricsCache: lyrics.mergeRemoteCache,
                      })
                    }
                    onBack={() => setTab('more')}
                  />
                )}

                {tab === 'settings' && (
                  <SettingsPrivacySection
                    settings={settings}
                    onSettingsChange={setSettings}
                    onBack={() => setTab('more')}
                  />
                )}
              </div>
            </main>
          </div>

          {settings.desktopLyricsPane && tab !== 'live' && sharedNowPlaying && (
            <DesktopLyricsPane
              nowPlaying={sharedNowPlaying}
              entry={activeLyricsEntry}
              status={lyrics.status}
              statusMessage={lyrics.statusMessage}
              canSeek={
                sharedNowPlaying.mode === 'library'
                  ? sharedNowPlaying.duration > 0
                  : Boolean(external.snapshot?.canSeek)
              }
              onSeek={(time) =>
                sharedNowPlaying.mode === 'library'
                  ? internal.seek(time)
                  : void external.sendControl('seek', time)
              }
              onRefetch={(override) =>
                void lyrics.fetchLyrics(
                  {
                    title: override?.title || sharedNowPlaying.title,
                    artist: override?.artist || sharedNowPlaying.artist,
                    album: sharedNowPlaying.album,
                    duration: sharedNowPlaying.duration,
                  },
                  { force: true, trackId: sharedNowPlaying.trackId }
                )
              }
              onSaveManual={(raw) => {
                lyrics.saveManualLyrics(
                  { title: sharedNowPlaying.title, artist: sharedNowPlaying.artist, album: sharedNowPlaying.album },
                  raw,
                  sharedNowPlaying.trackId
                );
                showToast('Lyrics saved locally');
              }}
              onOffsetChange={(ms) => lyrics.setOffsetMs(sharedNowPlaying.title, sharedNowPlaying.artist, ms)}
              onClose={() => setSettings((s) => ({ ...s, desktopLyricsPane: false }))}
            />
          )}
        </div>
      )}

      {showInternalChrome && (
        <MiniPlayer
          track={internal.currentTrack}
          isPlaying={internal.isPlaying}
          currentTime={internal.currentTime}
          duration={internal.duration}
          isLiked={internal.currentTrack ? library.likedIds.includes(internal.currentTrack.id) : false}
          volume={internal.volume}
          muted={internal.muted}
          onTogglePlay={() => void internal.togglePlay()}
          onPrev={internal.prev}
          onNext={internal.next}
          onSeek={internal.seek}
          onToggleLike={() => internal.currentTrack && library.toggleLike(internal.currentTrack)}
          onVolumeChange={(v) => {
            internal.setMuted(false);
            internal.setVolume(v);
          }}
          onToggleMute={() => internal.setMuted((m) => !m)}
          onExpand={() => setSheetOpen(true)}
        />
      )}

      {!miniDeckMode && (
        <div
          className="md:hidden px-3 pb-2 shrink-0 z-20"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 8px)' }}
        >
          <nav aria-label="Mobile navigation" className="grid grid-cols-5 p-1 rounded-full lg-pill lg-refract-edge">
            {MOBILE_TABS.map(({ id, label, icon: Icon }) => {
              const active = id === 'more' ? isMoreSection : tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => (id === 'live' ? enterLiveMode() : setTab(id))}
                  aria-current={active ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-full text-[10px] transition-all ${
                    active ? 'lg-raised text-amber-signal font-medium' : 'text-white/65'
                  }`}
                >
                  <Icon className="w-[17px] h-[17px]" strokeWidth={1.7} />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      )}

      <NowPlayingSheet
        open={sheetOpen}
        track={internal.currentTrack}
        queue={internal.queue}
        queueIndex={internal.queueIndex}
        isPlaying={internal.isPlaying}
        currentTime={internal.currentTime}
        duration={internal.duration}
        isLiked={internal.currentTrack ? library.likedIds.includes(internal.currentTrack.id) : false}
        isCaching={internal.currentTrack ? library.cachingId === internal.currentTrack.id : false}
        shuffle={internal.shuffle}
        repeat={internal.repeat}
        playbackRate={internal.playbackRate}
        sleepTimer={internal.sleepTimer}
        lyricsEntry={activeLyricsEntry}
        lyricsStatus={lyrics.status}
        lyricsMessage={lyrics.statusMessage}
        onClose={() => setSheetOpen(false)}
        onTogglePlay={() => void internal.togglePlay()}
        onPrev={internal.prev}
        onNext={internal.next}
        onSeek={internal.seek}
        onToggleLike={() => internal.currentTrack && library.toggleLike(internal.currentTrack)}
        onToggleShuffle={() => internal.setShuffle((s) => !s)}
        onCycleRepeat={() => internal.setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))}
        onSetSpeed={internal.setPlaybackRate}
        onSetSleepTimer={(mode, min) => {
          if (mode === 'off') internal.setSleepTimer({ mode: 'off', endsAt: null });
          else if (mode === 'end-of-track') {
            internal.setSleepTimer({ mode: 'end-of-track', endsAt: null });
            showToast('Will pause at end of track');
          } else if (min) {
            internal.setSleepTimer({ mode: 'duration', endsAt: Date.now() + min * 60 * 1000 });
            showToast(`Sleep timer set for ${min} minutes`);
          }
        }}
        onCacheTrack={(t) => void library.cacheRemoteTrack(t)}
        onOpenPlaylistPicker={(t) => setPickerTrack(t)}
        onOpenEqualizer={() => setTab('equalizer')}
        onSaveLyrics={(raw) => {
          if (!internal.currentTrack) return;
          lyrics.saveManualLyrics(
            { title: internal.currentTrack.title, artist: internal.currentTrack.artist, album: internal.currentTrack.album },
            raw,
            internal.currentTrack.id
          );
          showToast('Lyrics saved locally');
        }}
        onRefetchLyrics={(override) => {
          if (!internal.currentTrack) return;
          void lyrics.fetchLyrics(
            {
              title: override?.title || internal.currentTrack.title,
              artist: override?.artist || internal.currentTrack.artist,
              album: internal.currentTrack.album,
              duration: internal.duration || internal.currentTrack.duration,
            },
            { force: true, trackId: internal.currentTrack.id }
          );
        }}
        onOffsetChange={(ms) => {
          if (!internal.currentTrack) return;
          lyrics.setOffsetMs(internal.currentTrack.title, internal.currentTrack.artist, ms);
        }}
        onPlayQueueIndex={internal.playQueueIndex}
        onMoveQueueItem={internal.moveQueueItem}
        onRemoveQueueItem={internal.removeQueueItem}
      />

      <PlaylistPickerModal
        track={pickerTrack}
        playlists={library.playlists}
        onClose={() => setPickerTrack(null)}
        onAddToQueue={internal.addToQueue}
        onToggleTrackInPlaylist={library.toggleTrackInPlaylist}
        onCreatePlaylist={library.createPlaylist}
      />

      {toast && !showDynamicIsland && (
        <div role="status" aria-live="polite" className="fixed top-4 right-4 z-[80] max-w-[320px] px-4 py-2.5 rounded-full lg-pill lg-refract-edge text-[13px] text-white animate-sheet-rise">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
