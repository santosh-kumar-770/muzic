import { useCallback, useEffect, useRef, useState } from 'react';
import type { EqState, RepeatMode, SleepTimerState, Track } from '../types';
import { audioEngine } from '../lib/audioEngine';
import { getAudioBlob, repository } from '../lib/storage';
import { getSampleTrackAudioUrl } from '../lib/synthTracks';
import {
  addToQueue as addToQueuePure,
  moveQueueItem as moveQueuePure,
  removeQueueItemAt,
  removeTrackIdFromQueue,
  setQueue as setQueuePure,
  shuffleQueueKeepingCurrent,
  type QueueState,
} from '../lib/queue';

export function useInternalPlayer(
  defaultSpeed: number,
  onTrackStarted: (track: Track) => void,
  showToast: (msg: string) => void
) {
  const [queueState, setQueueState] = useState<QueueState>({ items: [], index: -1 });
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('all');
  const [playbackRate, setPlaybackRate] = useState(defaultSpeed || 1);
  const [eq, setEq] = useState<EqState>(() => repository.loadEq());
  const [sleepTimer, setSleepTimer] = useState<SleepTimerState>({ mode: 'off', endsAt: null });

  const eqUpdatedAtRef = useRef<number>(0);
  const activeBlobUrlRef = useRef<string | null>(null);
  const playRequestIdRef = useRef<number>(0);
  const lastTimeEmitRef = useRef<number>(0);

  useEffect(() => {
    repository.saveEq(eq);
    audioEngine.applyEq(eq);
    eqUpdatedAtRef.current = Date.now();
  }, [eq]);

  useEffect(() => {
    audioEngine.setVolume(muted ? 0 : volume);
  }, [volume, muted]);

  useEffect(() => {
    audioEngine.setPlaybackRate(playbackRate);
  }, [playbackRate]);

  const resolveUrl = useCallback(async (track: Track): Promise<{ url: string; local: boolean } | null> => {
    if (track.samplePresetId) {
      const url = getSampleTrackAudioUrl(track.samplePresetId);
      return url ? { url, local: true } : null;
    }
    if (track.origin === 'local' || track.origin === 'cached') {
      const storeKind = track.blobStore || (track.origin === 'local' ? 'local' : 'cached');
      const blob = await getAudioBlob(storeKind, track.blobKey || track.id);
      if (blob) {
        if (activeBlobUrlRef.current) {
          URL.revokeObjectURL(activeBlobUrlRef.current);
        }
        const url = URL.createObjectURL(blob);
        activeBlobUrlRef.current = url;
        return { url, local: true };
      }
    }
    if (track.audioUrl) {
      return { url: track.audioUrl, local: false };
    }
    return null;
  }, []);

  const stopAndClear = useCallback(() => {
    playRequestIdRef.current += 1;
    audioEngine.pause();
    audioEngine.element.src = '';
    setIsPlaying(false);
    setCurrentTrack(null);
    setCurrentTime(0);
    setDuration(0);
  }, []);

  const pause = useCallback(() => {
    playRequestIdRef.current += 1; // cancel any pending async play start
    audioEngine.pause();
    setIsPlaying(false);
  }, []);

  const playTrack = useCallback(
    async (track: Track, newQueueList?: Track[]) => {
      const reqId = ++playRequestIdRef.current;

      if (newQueueList) {
        setQueueState(setQueuePure(newQueueList, track.id));
      } else {
        setQueueState((prev) => {
          const existingIdx = prev.items.findIndex((t) => t.id === track.id);
          if (existingIdx >= 0) return { items: prev.items, index: existingIdx };
          return { items: [track, ...prev.items], index: 0 };
        });
      }

      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(track.duration || 0);
      onTrackStarted(track);

      const resolved = await resolveUrl(track);
      // Race guard: discard if a newer track was selected while loading blob/URL
      if (reqId !== playRequestIdRef.current) return;

      if (!resolved) {
        setIsPlaying(false);
        showToast('No playable audio source available for this track');
        return;
      }

      try {
        await audioEngine.loadAndPlay(resolved.url, resolved.local, track);
        if (reqId !== playRequestIdRef.current) {
          audioEngine.pause();
          return;
        }
        setIsPlaying(true);
      } catch {
        if (reqId === playRequestIdRef.current) {
          setIsPlaying(false);
          showToast('Playback was blocked or stream failed to load');
        }
      }
    },
    [onTrackStarted, resolveUrl, showToast]
  );

  const togglePlay = useCallback(async () => {
    if (!currentTrack) return;
    if (isPlaying) {
      pause();
      return;
    }
    const el = audioEngine.element;
    if (!el.src) {
      await playTrack(currentTrack);
      return;
    }
    try {
      await audioEngine.play();
      setIsPlaying(true);
    } catch {
      await playTrack(currentTrack);
    }
  }, [currentTrack, isPlaying, pause, playTrack]);

  const seek = useCallback((time: number) => {
    audioEngine.seek(time);
    setCurrentTime(time);
  }, []);

  const next = useCallback(() => {
    const { items, index } = queueState;
    if (items.length === 0) return;
    if (shuffle && items.length > 1) {
      let nextIdx = index;
      while (nextIdx === index) nextIdx = Math.floor(Math.random() * items.length);
      void playTrack(items[nextIdx]);
      return;
    }
    const nextIdx = index + 1;
    if (nextIdx >= items.length) {
      if (repeat === 'all') void playTrack(items[0]);
      else pause();
    } else {
      void playTrack(items[nextIdx]);
    }
  }, [pause, playTrack, queueState, repeat, shuffle]);

  const prev = useCallback(() => {
    const { items, index } = queueState;
    if (items.length === 0) return;
    if (currentTime > 3) {
      seek(0);
      return;
    }
    const prevIdx = index - 1 < 0 ? items.length - 1 : index - 1;
    void playTrack(items[prevIdx]);
  }, [currentTime, playTrack, queueState, seek]);

  const shuffleAll = useCallback(
    (list: Track[]) => {
      if (list.length === 0) return;
      const nextQueue = shuffleQueueKeepingCurrent(list);
      setShuffle(true);
      setQueueState(nextQueue);
      if (nextQueue.items[0]) void playTrack(nextQueue.items[0], nextQueue.items);
    },
    [playTrack]
  );

  const handleTrackDeleted = useCallback(
    (trackId: string) => {
      const { state: nextQ, removedCurrent } = removeTrackIdFromQueue(queueState, trackId);
      setQueueState(nextQ);
      if (removedCurrent || currentTrack?.id === trackId) {
        stopAndClear();
      }
    },
    [currentTrack?.id, queueState, stopAndClear]
  );

  // HTMLAudioElement events with throttled time updates to avoid excessive rerenders
  useEffect(() => {
    const el = audioEngine.element;
    const onTime = () => {
      const now = performance.now();
      if (now - lastTimeEmitRef.current > 180) {
        lastTimeEmitRef.current = now;
        setCurrentTime(el.currentTime);
      }
    };
    const onMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) setDuration(el.duration);
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      if (sleepTimer.mode === 'end-of-track') {
        setSleepTimer({ mode: 'off', endsAt: null });
        setIsPlaying(false);
        showToast('Sleep timer paused playback');
        return;
      }
      if (repeat === 'one') {
        el.currentTime = 0;
        void el.play().catch(() => undefined);
        return;
      }
      next();
    };

    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('durationchange', onMeta);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('ended', onEnded);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onMeta);
      el.removeEventListener('durationchange', onMeta);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('ended', onEnded);
    };
  }, [next, repeat, showToast, sleepTimer.mode]);

  // Sleep timer
  useEffect(() => {
    if (sleepTimer.mode !== 'duration' || !sleepTimer.endsAt) return;
    const id = window.setInterval(() => {
      if (sleepTimer.endsAt && Date.now() >= sleepTimer.endsAt) {
        pause();
        setSleepTimer({ mode: 'off', endsAt: null });
        showToast('Sleep timer paused playback');
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [pause, showToast, sleepTimer]);

  // Media Session controls
  useEffect(() => {
    audioEngine.bindMediaSessionActions({
      onPlay: () => void togglePlay(),
      onPause: pause,
      onPrev: prev,
      onNext: next,
      onSeek: seek,
    });
  }, [next, pause, prev, seek, togglePlay]);

  return {
    queue: queueState.items,
    queueIndex: queueState.index,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    muted,
    shuffle,
    repeat,
    playbackRate,
    eq,
    eqUpdatedAtRef,
    sleepTimer,
    setVolume,
    setMuted,
    setShuffle,
    setRepeat,
    setPlaybackRate,
    setEq,
    setSleepTimer,
    setCurrentTrack,
    playTrack,
    togglePlay,
    pause,
    stopAndClear,
    seek,
    next,
    prev,
    shuffleAll,
    addToQueue: (track: Track) => {
      setQueueState((s) => addToQueuePure(s, track));
      showToast(`Added "${track.title}" to queue`);
    },
    moveQueueItem: (from: number, to: number) =>
      setQueueState((s) => moveQueuePure(s, from, to)),
    removeQueueItem: (idx: number) =>
      setQueueState((s) => removeQueueItemAt(s, idx)),
    playQueueIndex: (idx: number) => {
      const target = queueState.items[idx];
      if (target) void playTrack(target);
    },
    handleTrackDeleted,
  };
}
