import { useCallback, useEffect, useRef, useState } from 'react';
import type { CachedLyricsEntry, LyricsLookupStatus } from '../types';
import {
  buildLyricsCacheKey,
  createCacheEntry,
  lookupLrclibLyrics,
  type LyricsQuery,
} from '../lib/lyricsService';
import { parseLrc } from '../lib/lrcParser';
import { repository } from '../lib/storage';

export function useLyrics(autoFetch: boolean) {
  const [cache, setCache] = useState<Record<string, CachedLyricsEntry>>(() =>
    repository.loadLyricsCache()
  );
  const [status, setStatus] = useState<LyricsLookupStatus>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState<string>('');

  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef<number>(0);

  useEffect(() => {
    repository.saveLyricsCache(cache);
  }, [cache]);

  const getCached = useCallback(
    (title: string, artist: string, embeddedLyrics?: string): CachedLyricsEntry | null => {
      const key = buildLyricsCacheKey(title, artist);
      if (cache[key]) return cache[key];
      if (embeddedLyrics && embeddedLyrics.trim()) {
        const parsed = parseLrc(embeddedLyrics);
        return createCacheEntry({ title, artist }, embeddedLyrics.trim(), parsed.synced, 'embedded');
      }
      return null;
    },
    [cache]
  );

  const fetchLyrics = useCallback(
    async (
      query: LyricsQuery,
      options?: { force?: boolean; embeddedLyrics?: string; trackId?: string }
    ) => {
      const key = buildLyricsCacheKey(query.title, query.artist);
      setActiveKey(key);

      if (!query.title.trim()) {
        abortRef.current?.abort();
        setStatus('idle');
        setStatusMessage(null);
        return;
      }

      if (!options?.force && cache[key]) {
        setStatus(cache[key].synced ? 'found' : 'plain-only');
        setStatusMessage(null);
        return;
      }

      if (!options?.force && options?.embeddedLyrics?.trim()) {
        const parsed = parseLrc(options.embeddedLyrics);
        const entry = createCacheEntry(query, options.embeddedLyrics.trim(), parsed.synced, 'embedded', {
          trackId: options.trackId,
        });
        setCache((prev) => ({ ...prev, [key]: entry }));
        setStatus(parsed.synced ? 'found' : 'plain-only');
        setStatusMessage('Loaded embedded lyrics');
        return;
      }

      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const myReqId = ++requestIdRef.current;

      setStatus('loading');
      setStatusMessage(null);

      try {
        const result = await lookupLrclibLyrics(query, ctrl.signal);
        if (requestIdRef.current !== myReqId) return; // stale response discarded

        setStatus(result.status);
        setStatusMessage(result.message || null);

        if (result.rawText) {
          const entry = createCacheEntry(query, result.rawText, result.synced, result.source, {
            trackId: options?.trackId,
            matchedTitle: result.matchedTitle,
            matchedArtist: result.matchedArtist,
            matchedAlbum: result.matchedAlbum,
            matchedDuration: result.matchedDuration,
            score: result.score,
            offsetMs: cache[key]?.offsetMs ?? 0,
          });
          setCache((prev) => ({ ...prev, [key]: entry }));
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        if (requestIdRef.current !== myReqId) return;
        setStatus('error');
        setStatusMessage('Failed to fetch lyrics from LRCLIB.');
      }
    },
    [cache]
  );

  const saveManualLyrics = useCallback(
    (query: LyricsQuery, rawText: string, trackId?: string) => {
      const key = buildLyricsCacheKey(query.title, query.artist);
      const parsed = parseLrc(rawText);
      const entry = createCacheEntry(query, rawText.trim(), parsed.synced, 'manual', {
        trackId,
        offsetMs: cache[key]?.offsetMs ?? 0,
      });
      setCache((prev) => ({ ...prev, [key]: entry }));
      setStatus(parsed.synced ? 'found' : rawText.trim() ? 'plain-only' : 'idle');
      setStatusMessage('Saved lyrics locally');
    },
    [cache]
  );

  const setOffsetMs = useCallback(
    (title: string, artist: string, offsetMs: number) => {
      const key = buildLyricsCacheKey(title, artist);
      setCache((prev) => {
        const existing = prev[key];
        if (!existing) return prev;
        return {
          ...prev,
          [key]: { ...existing, offsetMs, updatedAt: Date.now() },
        };
      });
    },
    []
  );

  const mergeRemoteCache = useCallback((remote: Record<string, CachedLyricsEntry>) => {
    setCache((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const [k, entry] of Object.entries(remote || {})) {
        if (!next[k] || entry.updatedAt > next[k].updatedAt) {
          next[k] = entry;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const clearLyricsEntry = useCallback((title: string, artist: string) => {
    const key = buildLyricsCacheKey(title, artist);
    setCache((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  return {
    cache,
    status,
    statusMessage,
    activeKey,
    autoFetch,
    getCached,
    fetchLyrics,
    saveManualLyrics,
    setOffsetMs,
    mergeRemoteCache,
    clearLyricsEntry,
  };
}
