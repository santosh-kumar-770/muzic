import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  HardDrive,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AppSettings, EqState } from '../types';
import { EQ_LABELS, audioEngine } from '../lib/audioEngine';
import { EQ_PRESETS } from '../lib/storage';
import { formatBytes } from '../lib/format';

function BackHeader({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle: string;
  onBack: () => void;
  right?: React.ReactNode;
}) {
  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 px-3 h-8 rounded-full lg-btn text-[12px] text-white/85"
      >
        <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.7} />
        <span>Back to More</span>
      </button>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] leading-9 font-medium tracking-[-0.02em] text-white">
            {title}
          </h1>
          <p className="text-[14px] text-white/65 mt-1">{subtitle}</p>
        </div>
        {right}
      </div>
    </div>
  );
}

export function EqualizerSection({
  eq,
  isPlaying,
  onEqChange,
  onBack,
}: {
  eq: EqState;
  isPlaying: boolean;
  onEqChange: (next: EqState) => void;
  onBack: () => void;
}) {
  const [levels, setLevels] = useState<number[]>(() => Array.from({ length: 16 }, () => 0.08));

  useEffect(() => {
    if (!isPlaying) {
      setLevels(Array.from({ length: 16 }, () => 0.08));
      return;
    }
    let raf = 0;
    let last = 0;
    const tick = (t: number) => {
      if (t - last > 80) {
        setLevels(audioEngine.getLevelBars(16));
        last = t;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

  const setBand = (index: number, value: number) => {
    const nextBands = eq.bands.slice();
    nextBands[index] = value;
    onEqChange({ ...eq, preset: 'Custom', bands: nextBands });
  };

  return (
    <div className="space-y-6 animate-content-fade pb-6">
      <BackHeader
        title="Equalizer"
        subtitle="Five-band equalizer for My Library playback (does not modify Spotify or external apps)"
        onBack={onBack}
        right={
          <button
            type="button"
            onClick={() => onEqChange({ ...eq, enabled: !eq.enabled })}
            aria-pressed={eq.enabled}
            className={`px-4 h-9 rounded-full text-[13px] font-medium transition-all ${
              eq.enabled
                ? 'bg-amber-signal/25 border border-amber-signal/50 text-amber-signal'
                : 'lg-btn text-white/75'
            }`}
          >
            {eq.enabled ? 'EQ active' : 'EQ bypassed'}
          </button>
        }
      />

      <section className="rounded-[28px] lg-card lg-refract-edge p-5 md:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {EQ_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() =>
                  onEqChange({ ...eq, enabled: true, preset: preset.name, bands: [...preset.bands] })
                }
                className={`px-3.5 h-8 rounded-full text-[13px] transition-all ${
                  eq.preset === preset.name ? 'lg-btn-primary font-medium' : 'lg-btn text-white/80'
                }`}
              >
                {preset.name}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              onEqChange({ enabled: true, preset: 'Flat', bands: [0, 0, 0, 0, 0], preamp: 0 })
            }
            className="inline-flex items-center gap-1.5 px-3 h-8 rounded-full lg-btn text-[12px] text-white/80"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>Reset</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_220px] gap-6 items-center">
          <div className="flex items-center justify-between gap-2 px-3 sm:px-6 py-4 rounded-[22px] bg-black/25 border border-white/12">
            <div className="hidden sm:flex flex-col justify-between h-[168px] font-mono text-[11px] tabular-nums text-white/45 pr-2 select-none">
              <span>+12</span>
              <span>0 dB</span>
              <span>-12</span>
            </div>
            {EQ_LABELS.map((label, idx) => {
              const val = eq.bands[idx] ?? 0;
              return (
                <div key={label} className="flex flex-col items-center gap-2.5 flex-1">
                  <span className={`font-mono text-[11px] tabular-nums ${eq.enabled && val !== 0 ? 'text-amber-signal' : 'text-white/50'}`}>
                    {val > 0 ? `+${val.toFixed(1)}` : val.toFixed(1)}
                  </span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={val}
                    onChange={(e) => setBand(idx, Number(e.target.value))}
                    aria-label={`${label} Hz gain`}
                    className="eq-slider"
                  />
                  <span className="font-mono text-[11px] text-white/70">{label}</span>
                </div>
              );
            })}
          </div>

          <div className="space-y-4">
            <div className="rounded-[20px] bg-black/25 border border-white/12 p-4 space-y-2">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-white/70">Output monitor</span>
                <span className="font-mono text-[11px] text-white/50">{isPlaying ? 'Live' : 'Idle'}</span>
              </div>
              <div className="flex items-end justify-between gap-1 h-16 pt-2">
                {levels.map((lvl, idx) => (
                  <span
                    key={idx}
                    className={`flex-1 rounded-full transition-[height,opacity] duration-100 ${isPlaying ? 'bg-amber-signal' : 'bg-white/25'}`}
                    style={{ height: `${Math.max(4, Math.round(lvl * 56))}px`, opacity: isPlaying ? 0.45 + lvl * 0.55 : 0.4 }}
                  />
                ))}
              </div>
            </div>

            <div className="rounded-[20px] bg-black/25 border border-white/12 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-white/70">Preamp gain</span>
                <span className="font-mono text-[12px] tabular-nums text-white">
                  {eq.preamp > 0 ? `+${eq.preamp.toFixed(1)}` : eq.preamp.toFixed(1)} dB
                </span>
              </div>
              <div className="relative flex items-center h-5">
                <div className="absolute inset-x-0 h-[4px] rounded-full bg-white/15 pointer-events-none" />
                <input
                  type="range"
                  min={-6}
                  max={6}
                  step={0.5}
                  value={eq.preamp}
                  onChange={(e) => onEqChange({ ...eq, preamp: Number(e.target.value) })}
                  aria-label="Preamp gain"
                  className="audio-range relative z-10 w-full h-5 m-0"
                />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

const TINT_OPTIONS: { id: AppSettings['glassTint']; label: string; swatch: string }[] = [
  { id: 'adaptive', label: 'Adaptive', swatch: 'bg-gradient-to-br from-amber-signal to-[#2b5c8f]' },
  { id: 'amber', label: 'Amber', swatch: 'bg-[#e8a246]' },
  { id: 'glacier', label: 'Glacier', swatch: 'bg-[#5fa8d3]' },
  { id: 'emerald', label: 'Emerald', swatch: 'bg-[#4cc38a]' },
  { id: 'rose', label: 'Rose', swatch: 'bg-[#d96c8a]' },
];

export function AppearanceSection({
  settings,
  onSettingsChange,
  onEnterMiniDeck,
  onBack,
}: {
  settings: AppSettings;
  onSettingsChange: (next: AppSettings) => void;
  onEnterMiniDeck: () => void;
  onBack: () => void;
}) {
  return (
    <div className="space-y-6 animate-content-fade pb-6">
      <BackHeader
        title="Appearance & Glass"
        subtitle="Tune Liquid Glass optics, the floating pill controller, and desktop layouts"
        onBack={onBack}
        right={
          <button
            type="button"
            onClick={onEnterMiniDeck}
            className="hidden md:inline-flex items-center gap-2 px-4 h-9 rounded-full lg-btn text-[13px] text-white"
          >
            <Sparkles className="w-4 h-4 text-amber-signal" strokeWidth={1.6} />
            <span>Open Mini Island</span>
          </button>
        }
      />

      <section className="rounded-[28px] lg-card lg-refract-edge p-5 md:p-6 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="text-[13px] text-white/70">Dynamic Island behavior</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['dynamic', 'compact', 'expanded', 'off'] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSettingsChange({ ...settings, islandMode: id })}
                  className={`h-9 rounded-full text-[13px] capitalize font-medium ${settings.islandMode === id ? 'lg-btn-primary' : 'lg-btn text-white/80'}`}
                >
                  {id}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[13px] text-white/70">Island position</div>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'top', label: 'Top center' },
                { id: 'bottom', label: 'Bottom' },
                { id: 'corner', label: 'Top corner' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSettingsChange({ ...settings, islandPosition: opt.id })}
                  className={`h-9 rounded-full text-[12px] font-medium ${settings.islandPosition === opt.id ? 'lg-btn-primary' : 'lg-btn text-white/80'}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[13px] text-white/70">Glass density</div>
            <div className="grid grid-cols-3 gap-2">
              {(['clear', 'balanced', 'deep'] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSettingsChange({ ...settings, glassIntensity: id })}
                  className={`h-9 rounded-full text-[13px] capitalize font-medium ${settings.glassIntensity === id ? 'lg-btn-primary' : 'lg-btn text-white/80'}`}
                >
                  {id}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[13px] text-white/70">Ambient refraction tint</div>
            <div className="flex items-center gap-2 flex-wrap">
              {TINT_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSettingsChange({ ...settings, glassTint: t.id })}
                  className={`inline-flex items-center gap-2 px-3 h-9 rounded-full text-[12px] font-medium ${settings.glassTint === t.id ? 'lg-raised text-white' : 'lg-btn text-white/75'}`}
                >
                  <span className={`w-3 h-3 rounded-full ${t.swatch}`} />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/10">
          <label className="flex items-center justify-between gap-3 px-4 py-3 rounded-[18px] lg-input cursor-pointer">
            <div>
              <div className="text-[13px] text-white font-medium">Desktop lyrics side pane</div>
              <div className="text-[12px] text-white/55">Show live synced lyrics on wide screens</div>
            </div>
            <input
              type="checkbox"
              checked={settings.desktopLyricsPane}
              onChange={(e) => onSettingsChange({ ...settings, desktopLyricsPane: e.target.checked })}
              className="w-4 h-4 accent-[#e8a246]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 px-4 py-3 rounded-[18px] lg-input cursor-pointer">
            <div>
              <div className="text-[13px] text-white font-medium">Ambient refraction backdrop</div>
              <div className="text-[12px] text-white/55">Artwork-reactive backdrop behind glass</div>
            </div>
            <input
              type="checkbox"
              checked={settings.ambientBackdrop}
              onChange={(e) => onSettingsChange({ ...settings, ambientBackdrop: e.target.checked })}
              className="w-4 h-4 accent-[#e8a246]"
            />
          </label>
        </div>
      </section>
    </div>
  );
}

export function SourcesSection({
  settings,
  onSettingsChange,
  onBack,
}: {
  settings: AppSettings;
  onSettingsChange: (next: AppSettings) => void;
  onBack: () => void;
}) {
  return (
    <div className="space-y-6 animate-content-fade pb-6">
      <BackHeader
        title="Streaming Sources"
        subtitle="Configure default search provider and lyrics lookup behavior"
        onBack={onBack}
      />

      <section className="rounded-[26px] lg-card lg-refract-edge p-5 space-y-5 max-w-[680px]">
        <div className="space-y-2">
          <div className="text-[13px] text-white/75">Default Search catalog</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {([
              { id: 'audius', title: 'Audius', desc: 'Full-length independent open streams' },
              { id: 'itunes', title: 'iTunes', desc: '30-second public discovery previews' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSettingsChange({ ...settings, preferredProvider: opt.id })}
                className={`p-4 rounded-[18px] text-left transition-all ${settings.preferredProvider === opt.id ? 'lg-raised border-amber-signal/50' : 'lg-input hover:bg-white/10'}`}
              >
                <div className="text-[14px] font-medium text-white">{opt.title}</div>
                <div className="text-[12px] text-white/55 mt-0.5">{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between gap-3 pt-2 border-t border-white/10 cursor-pointer">
          <div>
            <div className="text-[14px] text-white">Auto-fetch lyrics from LRCLIB</div>
            <div className="text-[12px] text-white/55">
              Uses exact endpoint and scored candidate matching with persistent local caching
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.autoFetchLyrics}
            onChange={(e) => onSettingsChange({ ...settings, autoFetchLyrics: e.target.checked })}
            className="w-4 h-4 accent-[#e8a246]"
          />
        </label>
      </section>
    </div>
  );
}

export function StorageBackupSection({
  storage,
  lyricsCount,
  onClearCachedStreams,
  onExportBackup,
  onImportBackup,
  onBack,
}: {
  storage: {
    local: { count: number; bytes: number };
    cached: { count: number; bytes: number };
    legacy: { count: number; bytes: number };
  };
  lyricsCount: number;
  onClearCachedStreams: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onBack: () => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="space-y-6 animate-content-fade pb-6">
      <BackHeader
        title="Storage & Backup"
        subtitle="Imported local files and cached remote streams are stored separately"
        onBack={onBack}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-[26px] lg-card lg-refract-edge p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-medium text-white">Device audio storage</h2>
            <HardDrive className="w-4 h-4 text-white/55" strokeWidth={1.6} />
          </div>

          <div className="rounded-[18px] bg-black/25 border border-white/12 p-4 space-y-1">
            <div className="text-[12px] text-white/60">Imported local files (protected)</div>
            <div className="font-mono text-[22px] text-white tabular-nums">
              {formatBytes(storage.local.bytes)}
            </div>
            <div className="text-[12px] text-white/50 tabular-nums">
              {storage.local.count} files · never deleted by Clear cache
            </div>
          </div>

          <div className="rounded-[18px] bg-black/25 border border-white/12 p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-[12px] text-white/60">Cached remote streams</div>
              <div className="font-mono text-[22px] text-white tabular-nums">
                {formatBytes(storage.cached.bytes)}
              </div>
              <div className="text-[12px] text-white/50 tabular-nums">
                {storage.cached.count} cached tracks
              </div>
            </div>
            <button
              type="button"
              onClick={onClearCachedStreams}
              disabled={storage.cached.count === 0}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full lg-btn text-[13px] text-white hover:text-bad disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Clear cache</span>
            </button>
          </div>

          <div className="text-[12px] text-white/55">
            Cached & edited lyrics entries: <span className="font-mono text-white/85">{lyricsCount}</span>
          </div>
        </section>

        <section className="rounded-[26px] lg-card lg-refract-edge p-5 space-y-4">
          <h2 className="text-[16px] font-medium text-white">Backup & Restore (v2 JSON)</h2>
          <div className="text-[13px] text-white/70 space-y-2 leading-5">
            <p><strong className="text-white">Included:</strong> Playlists, liked songs, recent history, stream/hub/local metadata, cached & manually edited lyrics + offsets, EQ presets, and appearance settings.</p>
            <p><strong className="text-white">Not included:</strong> Raw local MP3/FLAC/WAV audio files, cached stream binaries, or Windows LAN sync pairing tokens.</p>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex items-center gap-2 px-4 h-10 rounded-full lg-btn-primary text-[13px] font-medium"
            >
              <Download className="w-4 h-4" strokeWidth={1.8} />
              <span>Export backup</span>
            </button>
            <input
              ref={inputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportBackup(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 h-10 rounded-full lg-btn text-[13px] text-white"
            >
              <Upload className="w-4 h-4" strokeWidth={1.6} />
              <span>Restore backup</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

export function SettingsPrivacySection({
  settings,
  onSettingsChange,
  onBack,
}: {
  settings: AppSettings;
  onSettingsChange: (next: AppSettings) => void;
  onBack: () => void;
}) {
  return (
    <div className="space-y-6 animate-content-fade pb-6">
      <BackHeader
        title="Settings & Privacy"
        subtitle="Default playback mode, data usage disclosures, and known limitations"
        onBack={onBack}
      />

      <section className="rounded-[26px] lg-card lg-refract-edge p-5 space-y-4 max-w-[740px]">
        <div className="space-y-2">
          <div className="text-[13px] text-white/75">Default opening mode</div>
          <div className="grid grid-cols-2 gap-2 max-w-[340px]">
            {([
              { id: 'live', label: 'Live Lyrics' },
              { id: 'library', label: 'My Library' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSettingsChange({ ...settings, defaultMode: opt.id })}
                className={`h-9 rounded-full text-[13px] font-medium ${settings.defaultMode === opt.id ? 'lg-btn-primary' : 'lg-btn text-white/80'}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-white/10 space-y-3 text-[13px] text-white/70 leading-6">
          <div className="flex items-center gap-2 text-white font-medium">
            <Shield className="w-4 h-4 text-ok" strokeWidth={1.7} />
            <span>Privacy summary</span>
          </div>
          <p><strong className="text-white">Notification Access (Android):</strong> Used strictly to access Android MediaSession metadata (title, artist, album, duration, position, artwork) for Live Lyrics. Notification/message text is never read or stored.</p>
          <p><strong className="text-white">Lyrics lookups:</strong> Track title, artist, album, and duration are sent directly to <code className="font-mono text-white/85">lrclib.net</code> over HTTPS. Note that LRCLIB availability does not settle commercial lyrics licensing.</p>
          <p><strong className="text-white">Music search:</strong> Search queries go directly to Audius or iTunes public HTTPS APIs only when you search.</p>
          <p><strong className="text-white">LAN Wi-Fi Sync (Experimental):</strong> Connects only to your Windows hub IP with a 6-digit pairing token. Local Wi-Fi connections currently use plain HTTP (no TLS), so use only on a trusted private home network.</p>
          <p><strong className="text-white">Background playback limitation:</strong> Internal My Library audio runs inside the WebView. Reliable background/screen-off internal playback on Android requires a dedicated native foreground media service (not yet implemented).</p>
        </div>
      </section>
    </div>
  );
}
