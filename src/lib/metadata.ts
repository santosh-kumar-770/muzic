export interface ExtractedAudioMetadata {
  title?: string;
  artist?: string;
  album?: string;
  duration?: number;
  artworkDataUrl?: string;
  embeddedLyrics?: string;
}

function readSynchsafeInt(view: DataView, offset: number): number {
  return (
    ((view.getUint8(offset) & 0x7f) << 21) |
    ((view.getUint8(offset + 1) & 0x7f) << 14) |
    ((view.getUint8(offset + 2) & 0x7f) << 7) |
    (view.getUint8(offset + 3) & 0x7f)
  );
}

function decodeTextFrame(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const encoding = bytes[0];
  const payload = bytes.slice(1);
  try {
    if (encoding === 1 || encoding === 2) {
      return new TextDecoder(encoding === 1 ? 'utf-16' : 'utf-16be').decode(payload).replace(/\0+$/g, '').trim();
    }
    if (encoding === 3) {
      return new TextDecoder('utf-8').decode(payload).replace(/\0+$/g, '').trim();
    }
    return new TextDecoder('iso-8859-1').decode(payload).replace(/\0+$/g, '').trim();
  } catch {
    return '';
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function parseId3v2(buffer: ArrayBuffer): ExtractedAudioMetadata {
  const out: ExtractedAudioMetadata = {};
  if (buffer.byteLength < 10) return out;
  const view = new DataView(buffer);
  if (view.getUint8(0) !== 0x49 || view.getUint8(1) !== 0x44 || view.getUint8(2) !== 0x33) {
    return out;
  }
  const versionMajor = view.getUint8(3);
  if (versionMajor !== 3 && versionMajor !== 4) return out;

  const tagSize = Math.min(readSynchsafeInt(view, 6), buffer.byteLength - 10);
  let offset = 10;
  const end = 10 + tagSize;

  while (offset + 10 <= end) {
    const id =
      String.fromCharCode(view.getUint8(offset)) +
      String.fromCharCode(view.getUint8(offset + 1)) +
      String.fromCharCode(view.getUint8(offset + 2)) +
      String.fromCharCode(view.getUint8(offset + 3));
    if (!/^[A-Z0-9]{4}$/.test(id)) break;

    const frameSize =
      versionMajor === 4 ? readSynchsafeInt(view, offset + 4) : view.getUint32(offset + 4, false);
    if (frameSize <= 0 || offset + 10 + frameSize > buffer.byteLength) break;

    const frameBytes = new Uint8Array(buffer, offset + 10, frameSize);

    if (id === 'TIT2') out.title = decodeTextFrame(frameBytes) || out.title;
    else if (id === 'TPE1') out.artist = decodeTextFrame(frameBytes) || out.artist;
    else if (id === 'TALB') out.album = decodeTextFrame(frameBytes) || out.album;
    else if (id === 'USLT' && frameBytes.length > 4) {
      const encoding = frameBytes[0];
      // skip 3-byte language code and null-terminated descriptor
      let idx = 4;
      const isUtf16 = encoding === 1 || encoding === 2;
      while (idx < frameBytes.length) {
        if (isUtf16) {
          if (idx + 1 < frameBytes.length && frameBytes[idx] === 0 && frameBytes[idx + 1] === 0) {
            idx += 2;
            break;
          }
          idx += 2;
        } else {
          if (frameBytes[idx] === 0) {
            idx += 1;
            break;
          }
          idx += 1;
        }
      }
      const lyricsBytes = frameBytes.slice(idx);
      const fake = new Uint8Array(lyricsBytes.length + 1);
      fake[0] = encoding;
      fake.set(lyricsBytes, 1);
      const text = decodeTextFrame(fake);
      if (text) out.embeddedLyrics = text;
    } else if (id === 'APIC' && !out.artworkDataUrl && frameBytes.length > 10 && frameBytes.length < 2 * 1024 * 1024) {
      const encoding = frameBytes[0];
      let mimeEnd = 1;
      while (mimeEnd < frameBytes.length && frameBytes[mimeEnd] !== 0) mimeEnd += 1;
      const mime = new TextDecoder('ascii').decode(frameBytes.subarray(1, mimeEnd)) || 'image/jpeg';
      let descStart = mimeEnd + 2; // skip null + picture type byte
      const isUtf16 = encoding === 1 || encoding === 2;
      while (descStart < frameBytes.length) {
        if (isUtf16) {
          if (descStart + 1 < frameBytes.length && frameBytes[descStart] === 0 && frameBytes[descStart + 1] === 0) {
            descStart += 2;
            break;
          }
          descStart += 2;
        } else {
          if (frameBytes[descStart] === 0) {
            descStart += 1;
            break;
          }
          descStart += 1;
        }
      }
      const imgBytes = frameBytes.subarray(descStart);
      if (imgBytes.length > 16) {
        out.artworkDataUrl = `data:${mime};base64,${bytesToBase64(imgBytes)}`;
      }
    }

    offset += 10 + frameSize;
  }

  return out;
}

function parseFlacMetadata(buffer: ArrayBuffer): ExtractedAudioMetadata {
  const out: ExtractedAudioMetadata = {};
  if (buffer.byteLength < 8) return out;
  const view = new DataView(buffer);
  const magic =
    String.fromCharCode(view.getUint8(0)) +
    String.fromCharCode(view.getUint8(1)) +
    String.fromCharCode(view.getUint8(2)) +
    String.fromCharCode(view.getUint8(3));
  if (magic !== 'fLaC') return out;

  let offset = 4;
  let isLast = false;

  while (!isLast && offset + 4 <= buffer.byteLength) {
    const header = view.getUint8(offset);
    isLast = (header & 0x80) !== 0;
    const blockType = header & 0x7f;
    const length =
      (view.getUint8(offset + 1) << 16) |
      (view.getUint8(offset + 2) << 8) |
      view.getUint8(offset + 3);
    offset += 4;
    if (offset + length > buffer.byteLength) break;

    if (blockType === 0 && length >= 18) {
      // STREAMINFO: sample rate (20 bits) + total samples (36 bits)
      const b10 = view.getUint8(offset + 10);
      const b11 = view.getUint8(offset + 11);
      const b12 = view.getUint8(offset + 12);
      const b13 = view.getUint8(offset + 13);
      const sampleRate = (b10 << 12) | (b11 << 4) | (b12 >> 4);
      const totalSamplesHigh = b13 & 0x0f;
      const totalSamplesLow = view.getUint32(offset + 14, false);
      const totalSamples = totalSamplesHigh * 0x100000000 + totalSamplesLow;
      if (sampleRate > 0 && totalSamples > 0) {
        out.duration = totalSamples / sampleRate;
      }
    } else if (blockType === 4 && length >= 8) {
      // VORBIS_COMMENT
      const dec = new TextDecoder('utf-8');
      let pos = offset;
      const vendorLen = view.getUint32(pos, true);
      pos += 4 + vendorLen;
      if (pos + 4 <= offset + length) {
        const count = view.getUint32(pos, true);
        pos += 4;
        for (let i = 0; i < count && pos + 4 <= offset + length; i += 1) {
          const commentLen = view.getUint32(pos, true);
          pos += 4;
          if (pos + commentLen > offset + length) break;
          const entry = dec.decode(new Uint8Array(buffer, pos, commentLen));
          pos += commentLen;
          const eq = entry.indexOf('=');
          if (eq <= 0) continue;
          const key = entry.slice(0, eq).toUpperCase();
          const val = entry.slice(eq + 1).trim();
          if (!val) continue;
          if (key === 'TITLE') out.title = val;
          else if (key === 'ARTIST') out.artist = val;
          else if (key === 'ALBUM') out.album = val;
          else if (key === 'LYRICS' || key === 'UNSYNCEDLYRICS') out.embeddedLyrics = val;
        }
      }
    } else if (blockType === 6 && !out.artworkDataUrl && length > 32 && length < 2 * 1024 * 1024) {
      // PICTURE
      const dec = new TextDecoder('ascii');
      let pos = offset + 4; // skip picture type
      const mimeLen = view.getUint32(pos, false);
      pos += 4;
      const mime = dec.decode(new Uint8Array(buffer, pos, mimeLen)) || 'image/jpeg';
      pos += mimeLen;
      const descLen = view.getUint32(pos, false);
      pos += 4 + descLen + 16; // skip width/height/depth/colors
      if (pos + 4 <= offset + length) {
        const dataLen = view.getUint32(pos, false);
        pos += 4;
        if (pos + dataLen <= offset + length) {
          const imgBytes = new Uint8Array(buffer, pos, dataLen);
          out.artworkDataUrl = `data:${mime};base64,${bytesToBase64(imgBytes)}`;
        }
      }
    }

    offset += length;
  }

  return out;
}

export async function extractFileMetadata(file: File): Promise<ExtractedAudioMetadata> {
  let meta: ExtractedAudioMetadata = {};
  try {
    // Only read up to 2.5 MB header slice to stay fast on large FLAC files
    const slice = file.slice(0, Math.min(file.size, 2.5 * 1024 * 1024));
    const buffer = await slice.arrayBuffer();
    const id3 = parseId3v2(buffer);
    const flac = parseFlacMetadata(buffer);
    meta = { ...id3, ...flac };
  } catch {
    // keep filename fallback
  }

  if (!meta.duration && typeof document !== 'undefined') {
    meta.duration = await readDurationViaAudioElement(file);
  }

  return meta;
}

function readDurationViaAudioElement(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    const done = (val: number) => {
      audio.src = '';
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(val) && val > 0 ? val : 0);
    };
    const timer = window.setTimeout(() => done(0), 2500);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      done(audio.duration);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      done(0);
    };
    audio.src = url;
  });
}

export async function computeBlobHash(blob: Blob): Promise<string> {
  try {
    if (crypto?.subtle) {
      const sample = await blob.slice(0, Math.min(blob.size, 1024 * 1024)).arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', sample);
      const hashHex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return `${blob.size}-${hashHex.slice(0, 16)}`;
    }
  } catch {
    // fallback below
  }
  return `${blob.size}-${blob.type}`;
}
