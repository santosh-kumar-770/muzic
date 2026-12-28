export { parseLrc, findActiveLyricIndex } from './lrcParser';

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
    artist: 'Unknown artist',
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
