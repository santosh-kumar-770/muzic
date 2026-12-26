import type { EqState, Track } from '../types';

export const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000];
export const EQ_LABELS = ['60', '230', '910', '3.6k', '14k'];

class AudioEngine {
  private audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private preampNode: GainNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private webAudioConnected = false;
  private currentEq: EqState = { enabled: true, preset: 'Flat', bands: [0, 0, 0, 0, 0], preamp: 0 };

  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.audio.crossOrigin = 'anonymous';
  }

  get element(): HTMLAudioElement {
    return this.audio;
  }

  private ensureGraph() {
    if (this.webAudioConnected) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.sourceNode = this.ctx.createMediaElementSource(this.audio);
      this.preampNode = this.ctx.createGain();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      this.filters = EQ_FREQUENCIES.map((freq, index) => {
        const filter = this.ctx!.createBiquadFilter();
        filter.frequency.value = freq;
        filter.Q.value = 1.05;
        filter.type = index === 0 ? 'lowshelf' : index === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        filter.gain.value = 0;
        return filter;
      });

      this.sourceNode.connect(this.preampNode);
      let prev: AudioNode = this.preampNode;
      for (const filter of this.filters) {
        prev.connect(filter);
        prev = filter;
      }
      prev.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.webAudioConnected = true;
      this.applyEq(this.currentEq);
    } catch {
      // Fallback: plain HTMLAudioElement playback without EQ graph
    }
  }

  async loadAndPlay(url: string, isBlobOrSameOrigin: boolean, track: Track) {
    // Only use crossOrigin='anonymous' when needed for Web Audio on remote CORS streams
    this.audio.crossOrigin = isBlobOrSameOrigin ? null : 'anonymous';
    if (this.audio.src !== url) {
      this.audio.src = url;
    }

    this.ensureGraph();
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // ignore resume errors before user gesture
      }
    }

    this.updateMediaSession(track);

    try {
      await this.audio.play();
    } catch (err) {
      // Some external streams block CORS for Web Audio; retry without crossOrigin attribute
      if (!isBlobOrSameOrigin) {
        this.audio.crossOrigin = null;
        this.audio.src = url;
        await this.audio.play();
      } else {
        throw err;
      }
    }
  }

  async play() {
    this.ensureGraph();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => undefined);
    }
    return this.audio.play();
  }

  pause() {
    this.audio.pause();
  }

  seek(time: number) {
    if (!Number.isFinite(time)) return;
    try {
      this.audio.currentTime = Math.max(0, Math.min(this.audio.duration || time, time));
    } catch {
      // ignore invalid seek state
    }
  }

  setVolume(volume: number) {
    this.audio.volume = Math.max(0, Math.min(1, volume));
  }

  setPlaybackRate(rate: number) {
    this.audio.playbackRate = Math.max(0.5, Math.min(2, rate));
  }

  applyEq(eq: EqState) {
    this.currentEq = eq;
    if (!this.webAudioConnected || !this.ctx || !this.preampNode) return;
    const now = this.ctx.currentTime;
    const gainLinear = eq.enabled ? Math.pow(10, eq.preamp / 20) : 1;
    this.preampNode.gain.setTargetAtTime(gainLinear, now, 0.025);
    this.filters.forEach((filter, idx) => {
      const target = eq.enabled ? eq.bands[idx] ?? 0 : 0;
      filter.gain.setTargetAtTime(target, now, 0.025);
    });
  }

  getLevelBars(count = 16): number[] {
    if (!this.analyser || !this.freqData || this.audio.paused) {
      return Array.from({ length: count }, () => 0.08);
    }
    this.analyser.getByteFrequencyData(this.freqData);
    const out: number[] = [];
    const step = Math.max(1, Math.floor(this.freqData.length / count));
    for (let i = 0; i < count; i += 1) {
      let sum = 0;
      for (let j = 0; j < step; j += 1) {
        sum += this.freqData[i * step + j] || 0;
      }
      const avg = sum / (step * 255);
      out.push(Math.max(0.08, Math.min(1, avg)));
    }
    return out;
  }

  updateMediaSession(track: Track) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album,
        artwork: track.artworkUrl
          ? [{ src: track.artworkUrl, sizes: '512x512', type: 'image/png' }]
          : [],
      });
    } catch {
      // ignore on unsupported WebViews
    }
  }

  bindMediaSessionActions(handlers: {
    onPlay: () => void;
    onPause: () => void;
    onPrev: () => void;
    onNext: () => void;
    onSeek: (time: number) => void;
  }) {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    try {
      ms.setActionHandler('play', handlers.onPlay);
      ms.setActionHandler('pause', handlers.onPause);
      ms.setActionHandler('previoustrack', handlers.onPrev);
      ms.setActionHandler('nexttrack', handlers.onNext);
      ms.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') handlers.onSeek(details.seekTime);
      });
    } catch {
      // ignore unsupported action handlers
    }
  }
}

export const audioEngine = new AudioEngine();
