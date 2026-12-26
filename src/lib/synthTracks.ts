import type { Track } from '../types';

interface SynthPreset {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  bpm: number;
  chords: number[][]; // MIDI note arrays per bar
  accentHex: string;
  sleeveBg: string;
  sleeveTone: string;
  lrcText: string;
}

const SYNTH_PRESETS: SynthPreset[] = [
  {
    id: 'amber-tape',
    title: 'Amber Tape Loop',
    artist: 'Signal Deck',
    album: 'Night Sessions Vol. 1',
    duration: 48,
    bpm: 80,
    chords: [
      [53, 57, 60, 64], // Fmaj7
      [50, 53, 57, 60], // Dm7
      [55, 59, 62, 65], // G7
      [48, 52, 55, 59], // Cmaj7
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
    title: 'Slate Window Rain',
    artist: 'K. Vermeer',
    album: 'Subway Tapes',
    duration: 44,
    bpm: 72,
    chords: [
      [50, 53, 57, 62], // Dm9
      [55, 58, 62, 65], // Gm7
      [48, 52, 55, 60], // C
      [57, 60, 64, 67], // Am7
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
    title: 'Moss & Rhodes',
    artist: 'Harbor Analog',
    album: 'Offline Sketches',
    duration: 40,
    bpm: 86,
    chords: [
      [52, 55, 59, 62], // Em7
      [57, 60, 64, 69], // Am
      [50, 54, 57, 62], // D
      [55, 59, 62, 67], // G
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
  {
    id: 'graphite-dub',
    title: 'Graphite Pulse',
    artist: 'Mono Transit',
    album: 'Hardware Studies',
    duration: 42,
    bpm: 96,
    chords: [
      [45, 52, 57, 60], // Am
      [43, 50, 55, 59], // G
      [41, 48, 53, 57], // F
      [40, 47, 52, 55], // Em
    ],
    accentHex: '#b38b6d',
    sleeveBg: '#1f1c1a',
    sleeveTone: '#8f6b50',
    lrcText: `[00:00.00]Kick drum anchored near sixty hertz
[00:06.00]Sub harmonic lifting through the floor
[00:12.00]Slide the mid band up to hear the room
[00:18.00]Clock synced tight to the pocket groove
[00:24.00]Analog delay folding in the tail
[00:32.00]Quiet chrome holding steady while it spins`,
  },
  {
    id: 'copper-noon',
    title: 'Copper Static',
    artist: 'M. Lindqvist',
    album: 'Mono Room',
    duration: 38,
    bpm: 78,
    chords: [
      [55, 59, 62, 66], // Gmaj7
      [52, 55, 59, 64], // Em9
      [48, 52, 55, 59], // Cmaj7
      [50, 54, 57, 60], // D7
    ],
    accentHex: '#c97b5d',
    sleeveBg: '#241a16',
    sleeveTone: '#a25d42',
    lrcText: `[00:00.00]Noon light cutting straight across the shelf
[00:07.00]Dust motes suspended above the turntable
[00:14.00]Warm brass shimmer on the top octave
[00:21.00]Every track lined up without distraction
[00:29.00]Needle lifts softly as the runout turns`,
  },
  {
    id: 'velvet-arc',
    title: 'Midnight Index',
    artist: 'Signal Deck',
    album: 'Night Sessions Vol. 1',
    duration: 46,
    bpm: 82,
    chords: [
      [48, 55, 59, 62], // Cmaj9
      [50, 53, 57, 60], // Dm7
      [52, 55, 59, 62], // Em7
      [53, 57, 60, 64], // Fmaj7
    ],
    accentHex: '#8d8ca8',
    sleeveBg: '#1b1a22',
    sleeveTone: '#6d6b87',
    lrcText: `[00:00.00]Catalog numbers pressed in silver ink
[00:07.50]A quiet shelf built for headphones only
[00:15.00]Move the playhead anywhere along the groove
[00:22.50]Save the favorites straight to local memory
[00:30.00]Nothing leaves the device unless you choose
[00:38.00]Goodnight signal humming out of phase`,
  },
];

function makeCoverDataUrl(preset: SynthPreset, index: number): string {
  const groovelines = Array.from({ length: 6 }, (_, i) => {
    const r = 46 + i * 16;
    const opacity = (0.06 + (i % 2) * 0.04).toFixed(2);
    return `<circle cx="200" cy="200" r="${r}" fill="none" stroke="#ededed" stroke-opacity="${opacity}" stroke-width="1.2" />`;
  }).join('');

  const bars = Array.from({ length: 12 }, (_, i) => {
    const h = 16 + ((index * 17 + i * 29) % 44);
    const x = 44 + i * 28;
    return `<rect x="${x}" y="${336 - h}" width="10" height="${h}" rx="2" fill="${preset.sleeveTone}" fill-opacity="${(0.28 + (i % 3) * 0.16).toFixed(2)}" />`;
  }).join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
    <rect width="400" height="400" fill="${preset.sleeveBg}" />
    <circle cx="200" cy="186" r="142" fill="#0f0f10" fill-opacity="0.32" />
    ${groovelines}
    <circle cx="200" cy="186" r="36" fill="${preset.sleeveTone}" />
    <circle cx="200" cy="186" r="10" fill="${preset.sleeveBg}" />
    <text x="44" y="64" font-family="monospace" font-size="16" fill="#ededed" fill-opacity="0.55">SIDE A / 0${index + 1}</text>
    <line x1="44" y1="80" x2="128" y2="80" stroke="${preset.accentHex}" stroke-width="2" />
    ${bars}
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
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 2, true); // stereo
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

export function getSynthTrackAudioUrl(presetId: string): string | null {
  const existing = cachedBlobUrls.get(presetId);
  if (existing) return existing;

  const preset = SYNTH_PRESETS.find((p) => p.id === presetId);
  if (!preset) return null;

  const sampleRate = 22050; // lightweight fast synthesis, warm analog tone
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

    // Warm Rhodes-like harmonic pad with gentle envelope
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

    // Soft sub-bass on root note
    const bassFreq = midiToFreq(chord[0] - 12);
    const bassEnv = Math.min(1, beatTime / 0.03) * Math.exp(-beatTime * 1.9);
    const bass = Math.sin(2 * Math.PI * bassFreq * t) * bassEnv * 0.26;

    // Gentle analog kick on beats 1 and 3
    const beatInBar = Math.floor(barTime / beatSec);
    let kick = 0;
    if (beatInBar === 0 || beatInBar === 2) {
      const kEnv = Math.exp(-beatTime * 16);
      const kFreq = 46 + 90 * Math.exp(-beatTime * 28);
      kick = Math.sin(2 * Math.PI * kFreq * beatTime) * kEnv * 0.24;
    }

    // Subtle bell arpeggio note on eighth-note pulse
    const eighthSec = beatSec / 2;
    const eighthIdx = Math.floor(barTime / eighthSec);
    const eighthTime = barTime % eighthSec;
    const arpNote = chord[(eighthIdx + seedShift) % chord.length] + 12;
    const arpFreq = midiToFreq(arpNote);
    const arpEnv = Math.exp(-eighthTime * 6.5) * (eighthIdx % 2 === 1 ? 0.065 : 0.03);
    const arp = Math.sin(2 * Math.PI * arpFreq * t) * arpEnv;

    // Quiet fade in/out for seamless loop boundaries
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

export function getStarterTracks(): Track[] {
  const baseTime = Date.now() - 1000 * 60 * 60 * 24;
  return SYNTH_PRESETS.map((preset, index) => ({
    id: `studio-${preset.id}`,
    title: preset.title,
    artist: preset.artist,
    album: preset.album,
    duration: preset.duration,
    artworkUrl: makeCoverDataUrl(preset, index),
    accentHex: preset.accentHex,
    source: 'studio',
    provider: 'built-in',
    format: 'WAV 22.05k',
    addedAt: baseTime + index * 1000,
    lrcText: preset.lrcText,
    synthPresetId: preset.id,
  }));
}
