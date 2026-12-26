import type { Track } from '../types';

const AUDIUS_DISCOVERY_NODES = [
  'https://discoveryprovider.audius.co',
  'https://discoveryprovider2.audius.co',
];

function makeFallbackArtwork(title: string): string {
  const letter = (title.trim()[0] || 'M').toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320">
    <rect width="320" height="320" fill="#1d1d20" />
    <circle cx="160" cy="160" r="88" fill="#141415" stroke="#ededed" stroke-opacity="0.1" stroke-width="2" />
    <text x="160" y="176" text-anchor="middle" font-family="sans-serif" font-size="64" fill="#e8a246">${letter}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

interface AudiusTrack {
  id: string;
  title: string;
  duration: number;
  genre?: string;
  user?: { name?: string };
  artwork?: { '480x480'?: string; '150x150'?: string };
}

export async function searchAudius(query: string, signal?: AbortSignal): Promise<Track[]> {
  const encoded = encodeURIComponent(query.trim());
  for (const host of AUDIUS_DISCOVERY_NODES) {
    try {
      const url = `${host}/v1/tracks/search?query=${encoded}&app_name=MyMuzics&limit=18`;
      const res = await fetch(url, { signal });
      if (!res.ok) continue;
      const json = (await res.json()) as { data?: AudiusTrack[] };
      const rows = json.data || [];
      if (rows.length > 0) {
        return rows.map((item) => ({
          id: `audius-${item.id}`,
          title: item.title || 'Untitled',
          artist: item.user?.name || 'Independent Artist',
          album: item.genre || 'Audius Open Stream',
          duration: item.duration || 0,
          artworkUrl:
            item.artwork?.['480x480'] ||
            item.artwork?.['150x150'] ||
            makeFallbackArtwork(item.title),
          audioUrl: `${host}/v1/tracks/${item.id}/stream?app_name=MyMuzics`,
          source: 'stream',
          provider: 'audius',
          format: 'MP3 320k',
          addedAt: Date.now(),
          previewOnly: false,
        }));
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
    }
  }
  return [];
}

interface ItunesResult {
  trackId: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
}

export async function searchItunes(query: string, signal?: AbortSignal): Promise<Track[]> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query.trim())}&entity=song&limit=18`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error('iTunes search unavailable');
  const data = (await res.json()) as { results?: ItunesResult[] };
  return (data.results || [])
    .filter((r) => Boolean(r.previewUrl))
    .map((item) => ({
      id: `itunes-${item.trackId}`,
      title: item.trackName || 'Untitled',
      artist: item.artistName || 'Unknown artist',
      album: item.collectionName || 'Single',
      duration: 30,
      artworkUrl: item.artworkUrl100
        ? item.artworkUrl100.replace('100x100bb', '600x600bb')
        : makeFallbackArtwork(item.trackName || 'M'),
      audioUrl: item.previewUrl,
      source: 'stream',
      provider: 'itunes',
      format: 'AAC 256k · 30s',
      addedAt: Date.now(),
      previewOnly: true,
    }));
}

export async function fetchSyncedLyrics(
  title: string,
  artist: string,
  signal?: AbortSignal
): Promise<string | null> {
  try {
    const cleanTitle = title.replace(/\([^)]*\)/g, '').trim();
    const url = `https://lrclib.net/api/get?track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(artist)}`;
    const res = await fetch(url, { signal });
    if (res.ok) {
      const data = (await res.json()) as { syncedLyrics?: string; plainLyrics?: string };
      if (data.syncedLyrics) return data.syncedLyrics;
      if (data.plainLyrics) return data.plainLyrics;
    }

    const searchUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanTitle} ${artist}`)}`;
    const searchRes = await fetch(searchUrl, { signal });
    if (!searchRes.ok) return null;
    const list = (await searchRes.json()) as Array<{ syncedLyrics?: string; plainLyrics?: string }>;
    const match = list.find((item) => item.syncedLyrics) || list[0];
    return match?.syncedLyrics || match?.plainLyrics || null;
  } catch {
    return null;
  }
}

export function buildCustomUrlTrack(rawUrl: string, title?: string, artist?: string): Track {
  const url = rawUrl.trim();
  const fallbackName = (() => {
    try {
      const u = new URL(url);
      const last = u.pathname.split('/').filter(Boolean).pop() || u.hostname;
      return decodeURIComponent(last.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
    } catch {
      return 'Custom stream';
    }
  })();

  const finalTitle = title?.trim() || fallbackName;
  return {
    id: `url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: finalTitle,
    artist: artist?.trim() || 'Direct stream',
    album: 'Custom URL',
    duration: 0,
    artworkUrl: makeFallbackArtwork(finalTitle),
    audioUrl: url,
    source: 'stream',
    provider: 'custom-url',
    format: url.toLowerCase().includes('.flac')
      ? 'FLAC'
      : url.toLowerCase().includes('.ogg')
        ? 'OGG'
        : 'STREAM',
    addedAt: Date.now(),
  };
}
