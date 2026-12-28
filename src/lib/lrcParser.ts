import type { LyricLine, ParsedLyrics, WordTimestamp } from '../types';

const TIMESTAMP_TAG_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const OFFSET_TAG_RE = /^\[offset:\s*([+-]?\d+)\s*\]$/i;
const META_TAG_RE = /^\[(ar|ti|al|au|by|re|ve|length):[^\]]*\]$/i;
const ENHANCED_WORD_RE = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>\s*([^<]*)/g;

function toSeconds(minStr: string, secStr: string, fracStr?: string): number {
  const mins = Number(minStr);
  const secs = Number(secStr);
  if (!fracStr) return mins * 60 + secs;
  const frac = Number(fracStr) / Math.pow(10, fracStr.length);
  return mins * 60 + secs + frac;
}

function parseEnhancedWords(text: string, offsetSec: number): { cleanText: string; words?: WordTimestamp[] } {
  if (!text.includes('<')) {
    return { cleanText: text.trim() };
  }

  const words: WordTimestamp[] = [];
  let match: RegExpExecArray | null;
  ENHANCED_WORD_RE.lastIndex = 0;

  while ((match = ENHANCED_WORD_RE.exec(text)) !== null) {
    const time = Math.max(0, toSeconds(match[1], match[2], match[3]) + offsetSec);
    const wordText = match[4];
    if (wordText.trim()) {
      words.push({ time, text: wordText.trim() });
    }
  }

  const cleanText = text.replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g, '').replace(/\s+/g, ' ').trim();
  return { cleanText, words: words.length > 0 ? words : undefined };
}

export function parseLrc(raw: string): ParsedLyrics {
  if (!raw || !raw.trim()) {
    return { synced: false, lines: [], plainLines: [], offsetMs: 0 };
  }

  const rawLines = raw.split(/\r?\n/);
  let offsetMs = 0;

  // First pass: find [offset:] tag (LRC spec: positive offset shifts lyrics earlier in ms)
  for (const line of rawLines) {
    const trimmed = line.trim();
    const offsetMatch = OFFSET_TAG_RE.exec(trimmed);
    if (offsetMatch) {
      offsetMs = Number(offsetMatch[1]) || 0;
    }
  }

  // Per LRC spec, positive [offset:+500] means lyrics are delayed / appear sooner -> subtract offset
  const offsetSec = -offsetMs / 1000;

  const syncedLines: LyricLine[] = [];
  const plainLines: string[] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (OFFSET_TAG_RE.test(trimmed) || META_TAG_RE.test(trimmed)) continue;

    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    TIMESTAMP_TAG_RE.lastIndex = 0;

    while ((match = TIMESTAMP_TAG_RE.exec(trimmed)) !== null) {
      timestamps.push(Math.max(0, toSeconds(match[1], match[2], match[3]) + offsetSec));
    }

    if (timestamps.length === 0) {
      plainLines.push(trimmed);
      continue;
    }

    const remainder = trimmed.replace(TIMESTAMP_TAG_RE, '').trim();
    const { cleanText, words } = parseEnhancedWords(remainder, offsetSec);
    const isInstrumental = cleanText.length === 0 || /^[♪♫\s\-_.]+$/.test(cleanText);

    for (const time of timestamps) {
      syncedLines.push({
        time,
        text: isInstrumental ? '♪' : cleanText,
        instrumental: isInstrumental,
        words: isInstrumental ? undefined : words,
      });
    }
  }

  if (syncedLines.length > 0) {
    syncedLines.sort((a, b) => a.time - b.time);
    return {
      synced: true,
      lines: syncedLines,
      plainLines: [],
      offsetMs,
    };
  }

  return {
    synced: false,
    lines: [],
    plainLines,
    offsetMs,
  };
}

/**
 * Finds the active lyric line index given playback position (seconds) and optional
 * user-defined manual offset (ms, positive delays lyrics later, negative makes them earlier).
 */
export function findActiveLyricIndex(
  lines: LyricLine[],
  currentTime: number,
  userOffsetMs = 0
): number {
  if (lines.length === 0) return -1;
  const adjustedTime = currentTime - userOffsetMs / 1000 + 0.12;
  let low = 0;
  let high = lines.length - 1;
  let result = -1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= adjustedTime) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return result;
}
