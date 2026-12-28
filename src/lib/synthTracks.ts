import type { Track } from '../types';

interface SamplePreset {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  bpm: number;
  chords: number[][];
  accentHex: string;
  sleeveBg: string;
  sleeveTone: string;
  lrcText: string;
}

const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: 'amber-tape',
    title: 'Amber Tape Loop (Sample)',
    artist: 'My Muzics Demo',
    album: 'Built-in Test Samples',
    duration: 48,
    bpm: 80,
    chords: [
      [53, 57, 60, 64],
      [50, 53, 57, 60],
      [55, 59, 62, 65],
      [48, 52, 55, 59],
    ],
    accentHex: '#e8a246',
    sleeveBg: '#231e19',
    sleeveTone: '#c78735',
    lrcText: `[00:00.00]Warm reel turns in the quiet room
[00:06.00]Low chords drift past the dust and needle
[00:12.00]Five bands breathing beneath the glass
[00:18.00]Keep the lights dim, let the bass line settle
[00:24.00]Tape hiss fading into amber dusk
[00:30.00]Every frame aligned on the counter
[00:36.00]No hurry left in the late-night queue
[00:42.00]Hold the last note until the spool stops`,
  },
  {
    id: 'slate-rain',
    title: 'Slate Window Rain (Sample)',
    artist: 'My Muzics Demo',
    album: 'Built-in Test Samples',
    duration: 44,
    bpm: 72,
    chords: [
      [50, 53, 57, 62],
      [55, 58, 62, 65],
      [48, 52, 55, 60],
      [57, 60, 64, 67],
    ],
    accentHex: '#6c91a6',
    sleeveBg: '#192026',
    sleeveTone: '#4d7388',
    lrcText: `[00:00.00]Drops trace lines on the commuter glass
[00:07.00]Steel rails humming under open ears
[00:14.00]Cached for the tunnel where the signal fades
[00:21.00]Nothing breaks between the first and second verse
[00:28.00]Streetlamps sliding in measured time
[00:35.00]Soft snare brushing through the midnight stop`,
  },
  {
    id: 'moss-fm',
    title: 'Moss & Rhodes (Sample)',
    artist: 'My Muzics Demo',
    album: 'Built-in Test Samples',
    duration: 40,
    bpm: 86,
    chords: [
      [52, 55, 59, 62],
      [57, 60, 64, 69],
      [50, 54, 57, 62],
      [55, 59, 62, 67],
    ],
    accentHex: '#7da184',
    sleeveBg: '#18211b',
    sleeveTone: '#5a7f61',
    lrcText: `[00:00.00]Electric tines wake slow and warm
[00:06.50]Open chords over brushed percussion
[00:13.00]No ads breaking up the afternoon air
[00:19.50]Just clean gain and headroom left to breathe
[00:26.00]Green pines leaning by the porch rail
[00:33.00]Steady pulse rolling back to bar one`,
  },
];

function makeCoverDataUrl(preset: SamplePreset, index: number): string {
  const groovelines = Array.from({ length: 5 }, (_, i) => {
    const r = 46 + i * 18;
    const opacity = (0.08 + (i % 2) * 0.04).toFixed(2);
    return `<circle cx="200" cy="186" r="${r}" fill="none" stroke="#ededed" stroke-opacity="${opacity}" stroke-width="1.2" />`;
  }).join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
    <rect width="400" height="400" fill="${preset.sleeveBg}" />
    <circle cx="200" cy="186" r="142" fill="#0f0f10" fill-opacity="0.32" />
    ${groovelines}
    <circle cx="200" cy="186" r="34" fill="${preset.sleeveTone}" />
    <circle cx="200" cy="186" r="10" fill="${preset.sleeveBg}" />
    <text x="40" y="58" font-family="monospace" font-size="16" fill="#ededed" fill-opacity="0.65">SAMPLE 0${index + 1}</text>
    <line x1="40" y1="74" x2="124" y2="74" stroke="${preset.accentHex}" stroke-width="2" />
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function midiToFreq(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

function encodeWav(left: Float32Array, right: Float32Array, sampleRate: number): Blob {
  const length = left.length;
  const buffer = new ArrayBuffer(44 + length * 4);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + length * 4, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, length * 4, true);

  let offset = 44;
  for (let i = 0; i < length; i += 1) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 4;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

const cachedBlobUrls = new Map<string, string>();

/** Lazily generates WAV audio only when the user explicitly plays a sample track. */
export function getSampleTrackAudioUrl(presetId: string): string | null {
  const existing = cachedBlobUrls.get(presetId);
  if (existing) return existing;

  const preset = SAMPLE_PRESETS.find((p) => p.id === presetId);
  if (!preset) return null;

  const sampleRate = 22050;
  const totalSamples = Math.floor(preset.duration * sampleRate);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const beatSec = 60 / preset.bpm;
  const barSec = beatSec * 4;
  const seedShift = preset.bpm % 7;

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / barSec) % preset.chords.length;
    const barTime = t % barSec;
    const beatTime = t % beatSec;
    const chord = preset.chords[barIdx];

    const chordEnv = Math.min(1, barTime / 0.14) * Math.exp(-barTime * 0.28);
    let padL = 0;
    let padR = 0;

    for (let c = 0; c < chord.length; c += 1) {
      const f = midiToFreq(chord[c]);
      const detune = (c % 2 === 0 ? 1 : -1) * 0.28;
      const tone =
        Math.sin(2 * Math.PI * (f + detune) * t) * 0.65 +
        Math.sin(2 * Math.PI * f * 2 * t) * 0.14 * Math.exp(-barTime * 1.1);
      const pan = c / (chord.length - 1);
      padL += tone * (1 - pan * 0.45);
      padR += tone * (0.55 + pan * 0.45);
    }

    const bassFreq = midiToFreq(chord[0] - 12);
    const bassEnv = Math.min(1, beatTime / 0.03) * Math.exp(-beatTime * 1.9);
    const bass = Math.sin(2 * Math.PI * bassFreq * t) * bassEnv * 0.26;

    const beatInBar = Math.floor(barTime / beatSec);
    let kick = 0;
    if (beatInBar === 0 || beatInBar === 2) {
      const kEnv = Math.exp(-beatTime * 16);
      const kFreq = 46 + 90 * Math.exp(-beatTime * 28);
      kick = Math.sin(2 * Math.PI * kFreq * beatTime) * kEnv * 0.24;
    }

    const eighthSec = beatSec / 2;
    const eighthIdx = Math.floor(barTime / eighthSec);
    const eighthTime = barTime % eighthSec;
    const arpNote = chord[(eighthIdx + seedShift) % chord.length] + 12;
    const arpFreq = midiToFreq(arpNote);
    const arpEnv = Math.exp(-eighthTime * 6.5) * (eighthIdx % 2 === 1 ? 0.065 : 0.03);
    const arp = Math.sin(2 * Math.PI * arpFreq * t) * arpEnv;

    const fadeIn = Math.min(1, t / 0.4);
    const fadeOut = Math.min(1, (preset.duration - t) / 1.2);
    const master = 0.28 * fadeIn * fadeOut;

    left[i] = (padL * chordEnv * 0.28 + bass + kick + arp * 1.1) * master;
    right[i] = (padR * chordEnv * 0.28 + bass + kick + arp * 0.9) * master;
  }

  const blob = encodeWav(left, right, sampleRate);
  const url = URL.createObjectURL(blob);
  cachedBlobUrls.set(presetId, url);
  return url;
}

export function getSampleTracks(): Track[] {
  return SAMPLE_PRESETS.map((preset, index) => ({
    id: `sample-${preset.id}`,
    title: preset.title,
    artist: preset.artist,
    album: preset.album,
    duration: preset.duration,
    artworkUrl: makeCoverDataUrl(preset, index),
    accentHex: preset.accentHex,
    origin: 'sample',
    provider: 'sample',
    format: 'WAV Demo',
    samplePresetId: preset.id,
    embeddedLyrics: preset.lrcText,
    addedAt: 0,
  }));
}
