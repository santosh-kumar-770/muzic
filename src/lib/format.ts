import type { LyricLine } from '../types';

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 10 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

export function parseAudioFilename(filename: string): { title: string; artist: string } {
  const withoutExt = filename.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  const parts = withoutExt.split(/\s+-\s+/);
  if (parts.length >= 2) {
    return {
      artist: parts[0].trim(),
      title: parts.slice(1).join(' - ').trim(),
    };
  }
  return {
    title: withoutExt || 'Untitled track',
    artist: 'Local library',
  };
}

export function detectAudioFormat(filename: string, mime?: string): string {
  const ext = filename.split('.').pop()?.toUpperCase();
  if (ext && ['FLAC', 'WAV', 'MP3', 'OGG', 'OPUS', 'M4A', 'AAC', 'WEBM'].includes(ext)) {
    return ext;
  }
  if (mime?.includes('flac')) return 'FLAC';
  if (mime?.includes('mpeg')) return 'MP3';
  if (mime?.includes('ogg')) return 'OGG';
  if (mime?.includes('mp4') || mime?.includes('aac')) return 'AAC';
  if (mime?.includes('wav')) return 'WAV';
  return 'AUDIO';
}

const LRC_TIME_RE = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

export function parseLrc(raw: string): LyricLine[] {
  const lines: LyricLine[] = [];
  if (!raw.trim()) return lines;

  for (const rawLine of raw.split(/\r?\n/)) {
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    LRC_TIME_RE.lastIndex = 0;
    while ((match = LRC_TIME_RE.exec(rawLine)) !== null) {
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const fracRaw = match[3] || '0';
      const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
      timestamps.push(mins * 60 + secs + frac);
    }

    const text = rawLine.replace(LRC_TIME_RE, '').trim();
    if (timestamps.length === 0) {
      // Plain unsynced lyric fallback ignored here; handled by caller if no timestamps exist.
      continue;
    }
    if (!text) continue;
    for (const time of timestamps) {
      lines.push({ time, text });
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

export function findActiveLyricIndex(lines: LyricLine[], currentTime: number): number {
  if (lines.length === 0) return -1;
  let low = 0;
  let high = lines.length - 1;
  let result = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= currentTime + 0.15) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return result;
}
