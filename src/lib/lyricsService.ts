import type { CachedLyricsEntry, LyricsLookupStatus, LyricsSource } from '../types';

export interface LrclibRecord {
  id?: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

export interface LyricsQuery {
  title: string;
  artist: string;
  album?: string;
  duration?: number; // seconds
}

export interface LyricsLookupResult {
  status: LyricsLookupStatus;
  rawText: string | null;
  synced: boolean;
  source: LyricsSource;
  matchedTitle?: string;
  matchedArtist?: string;
  matchedAlbum?: string;
  matchedDuration?: number;
  score?: number;
  message?: string;
}

const NOISE_PARENS_RE = /\((?:official|audio|video|lyrics?|lyric video|visualizer|hd|hq|remaster(?:ed)?|explicit|clean|radio edit|version)[^)]*\)/gi;
const BRACKETS_NOISE_RE = /\[(?:official|audio|video|lyrics?|hd|hq|remaster(?:ed)?|explicit|clean|mv)[^\]]*\]/gi;
const FEAT_RE = /\s+(?:feat\.?|ft\.?|featuring)\s+.+$/i;

export function normalizeText(input: string): string {
  return (input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(NOISE_PARENS_RE, ' ')
    .replace(BRACKETS_NOISE_RE, ' ')
    .replace(FEAT_RE, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildLyricsCacheKey(title: string, artist: string): string {
  return `${normalizeText(artist)}::${normalizeText(title)}`;
}

function tokenSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) {
    const shorter = Math.min(a.length, b.length);
    const longer = Math.max(a.length, b.length);
    return 0.72 + 0.25 * (shorter / longer);
  }
  const tokensA = new Set(a.split(' ').filter(Boolean));
  const tokensB = new Set(b.split(' ').filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap += 1;
  }
  const union = new Set([...tokensA, ...tokensB]).size;
  return overlap / union;
}

/**
 * Scores an LRCLIB search candidate from 0 to 100.
 * Weak matches (< 55) are rejected to avoid showing lyrics for the wrong song.
 */
export function scoreLrclibCandidate(query: LyricsQuery, candidate: LrclibRecord): number {
  const qTitle = normalizeText(query.title);
  const cTitle = normalizeText(candidate.trackName || '');
  const qArtist = normalizeText(query.artist);
  const cArtist = normalizeText(candidate.artistName || '');

  const titleSim = tokenSimilarity(qTitle, cTitle);
  const artistSim = qArtist && cArtist ? tokenSimilarity(qArtist, cArtist) : 0;

  // Hard reject if title is very different
  if (titleSim < 0.45) return 0;
  // Hard reject if query specifies artist and candidate artist does not overlap at all
  if (qArtist && cArtist && artistSim < 0.2 && titleSim < 0.92) return 0;

  let score = titleSim * 48 + artistSim * 34;

  // Album bonus (up to +8)
  const qAlbum = normalizeText(query.album || '');
  const cAlbum = normalizeText(candidate.albumName || '');
  if (qAlbum && cAlbum) {
    score += tokenSimilarity(qAlbum, cAlbum) * 8;
  }

  // Duration closeness (+10 max, penalize large mismatch)
  if (query.duration && query.duration > 5 && candidate.duration && candidate.duration > 5) {
    const diff = Math.abs(query.duration - candidate.duration);
    if (diff <= 2) score += 10;
    else if (diff <= 5) score += 7;
    else if (diff <= 10) score += 3;
    else if (diff > 25) score -= 18;
    else if (diff > 15) score -= 8;
  }

  // Prefer synced lyrics slightly when candidates are otherwise equivalent
  if (candidate.syncedLyrics && candidate.syncedLyrics.trim()) {
    score += 4;
  }

  return Math.max(0, Math.min(100, Math.round(score)));
}

export const MIN_LYRICS_MATCH_SCORE = 56;

export function selectBestLrclibCandidate(
  query: LyricsQuery,
  candidates: LrclibRecord[]
): { record: LrclibRecord; score: number } | null {
  let best: { record: LrclibRecord; score: number } | null = null;

  for (const record of candidates) {
    const hasLyrics = Boolean(record.syncedLyrics?.trim() || record.plainLyrics?.trim());
    if (!hasLyrics) continue;
    const score = scoreLrclibCandidate(query, record);
    if (score < MIN_LYRICS_MATCH_SCORE) continue;

    if (!best) {
      best = { record, score };
      continue;
    }

    const bestHasSynced = Boolean(best.record.syncedLyrics?.trim());
    const currHasSynced = Boolean(record.syncedLyrics?.trim());
    if (score > best.score + 4 || (Math.abs(score - best.score) <= 4 && currHasSynced && !bestHasSynced)) {
      best = { record, score };
    }
  }

  return best;
}

/**
 * Fetches lyrics from LRCLIB prototype API.
 * Note: LRCLIB API availability does not by itself settle commercial lyrics licensing.
 */
export async function lookupLrclibLyrics(
  query: LyricsQuery,
  signal?: AbortSignal
): Promise<LyricsLookupResult> {
  const title = query.title.trim();
  const artist = query.artist.trim();
  if (!title) {
    return { status: 'not-found', rawText: null, synced: false, source: 'none', message: 'Missing track title' };
  }

  // 1. Try exact /api/get when artist is known
  if (artist) {
    const params = new URLSearchParams({ track_name: title, artist_name: artist });
    if (query.album?.trim()) params.set('album_name', query.album.trim());
    if (query.duration && query.duration > 5) params.set('duration', String(Math.round(query.duration)));

    try {
      const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, { signal });
      if (res.status === 429) {
        return {
          status: 'rate-limited',
          rawText: null,
          synced: false,
          source: 'none',
          message: 'LRCLIB rate limit reached. Try again in a moment.',
        };
      }
      if (res.ok) {
        const data = (await res.json()) as LrclibRecord;
        if (data.syncedLyrics?.trim()) {
          return {
            status: 'found',
            rawText: data.syncedLyrics.trim(),
            synced: true,
            source: 'lrclib-exact',
            matchedTitle: data.trackName,
            matchedArtist: data.artistName,
            matchedAlbum: data.albumName,
            matchedDuration: data.duration,
            score: 100,
          };
        }
        if (data.plainLyrics?.trim()) {
          return {
            status: 'plain-only',
            rawText: data.plainLyrics.trim(),
            synced: false,
            source: 'lrclib-exact',
            matchedTitle: data.trackName,
            matchedArtist: data.artistName,
            matchedAlbum: data.albumName,
            matchedDuration: data.duration,
            score: 95,
          };
        }
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
      // Fall through to search attempt unless network is down
    }
  }

  // 2. Fallback to scored /api/search
  const searchParams = new URLSearchParams();
  if (title) searchParams.set('track_name', title);
  if (artist) searchParams.set('artist_name', artist);

  try {
    const res = await fetch(`https://lrclib.net/api/search?${searchParams.toString()}`, { signal });
    if (res.status === 429) {
      return {
        status: 'rate-limited',
        rawText: null,
        synced: false,
        source: 'none',
        message: 'LRCLIB rate limit reached. Try again in a moment.',
      };
    }
    if (!res.ok) {
      return {
        status: 'error',
        rawText: null,
        synced: false,
        source: 'none',
        message: `LRCLIB returned HTTP ${res.status}`,
      };
    }

    const candidates = (await res.json()) as LrclibRecord[];
    const best = selectBestLrclibCandidate(query, Array.isArray(candidates) ? candidates : []);
    if (!best) {
      return {
        status: 'not-found',
        rawText: null,
        synced: false,
        source: 'none',
        message: 'No confident lyrics match found on LRCLIB.',
      };
    }

    const synced = Boolean(best.record.syncedLyrics?.trim());
    return {
      status: synced ? 'found' : 'plain-only',
      rawText: (best.record.syncedLyrics || best.record.plainLyrics || '').trim(),
      synced,
      source: 'lrclib-search',
      matchedTitle: best.record.trackName,
      matchedArtist: best.record.artistName,
      matchedAlbum: best.record.albumName,
      matchedDuration: best.record.duration,
      score: best.score,
    };
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    return {
      status: 'error',
      rawText: null,
      synced: false,
      source: 'none',
      message: 'Could not reach LRCLIB. Check your internet connection.',
    };
  }
}

export function createCacheEntry(
  query: LyricsQuery,
  rawText: string,
  synced: boolean,
  source: LyricsSource,
  extra?: Partial<CachedLyricsEntry>
): CachedLyricsEntry {
  return {
    cacheKey: buildLyricsCacheKey(query.title, query.artist),
    queryTitle: query.title,
    queryArtist: query.artist,
    queryAlbum: query.album,
    rawText,
    synced,
    source,
    offsetMs: extra?.offsetMs ?? 0,
    updatedAt: Date.now(),
    ...extra,
  };
}
