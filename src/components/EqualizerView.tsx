import { useEffect, useRef, useState } from 'react';
import {
  Download,
  HardDrive,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AppSettings, EqState } from '../types';
import { EQ_LABELS, audioEngine } from '../lib/audioEngine';
import { EQ_PRESETS } from '../lib/storage';
import { formatBytes } from '../lib/format';

interface EqualizerViewProps {
  eq: EqState;
  settings: AppSettings;
  isPlaying: boolean;
  storageInfo: { count: number; bytes: number };
  onEqChange: (next: EqState) => void;
  onSettingsChange: (next: AppSettings) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onClearOfflineCache: () => void;
  onEnterMiniDeck: () => void;
}

const TINT_OPTIONS: { id: AppSettings['glassTint']; label: string; swatch: string }[] = [
  { id: 'adaptive', label: 'Adaptive', swatch: 'bg-gradient-to-br from-amber-signal to-[#2b5c8f]' },
  { id: 'amber', label: 'Amber', swatch: 'bg-[#e8a246]' },
  { id: 'glacier', label: 'Glacier', swatch: 'bg-[#5fa8d3]' },
  { id: 'emerald', label: 'Emerald', swatch: 'bg-[#4cc38a]' },
  { id: 'rose', label: 'Rose', swatch: 'bg-[#d96c8a]' },
];

export function EqualizerView({
  eq,
  settings,
  isPlaying,
  storageInfo,
  onEqChange,
  onSettingsChange,
  onExportBackup,
  onImportBackup,
  onClearOfflineCache,
  onEnterMiniDeck,
}: EqualizerViewProps) {
  const [levels, setLevels] = useState<number[]>(() => Array.from({ length: 16 }, () => 0.08));
  const backupInputRef = useRef<HTMLInputElement | null>(null);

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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[30px] leading-10 font-medium tracking-[-0.02em] text-white">
            Audio and glass
          </h1>
          <p className="text-[14px] text-white/65 mt-1">
            Customize your Dynamic Island, Liquid Glass optics, laptop deck mode, and five-band EQ
          </p>
        </div>

        <button
          type="button"
          onClick={() => onEqChange({ ...eq, enabled: !eq.enabled })}
          aria-pressed={eq.enabled}
          className={`self-start sm:self-auto px-4 h-9 rounded-full text-[13px] font-medium transition-all ${
            eq.enabled
              ? 'bg-amber-signal/25 border border-amber-signal/50 text-amber-signal'
              : 'lg-btn text-white/75'
          }`}
        >
          {eq.enabled ? 'EQ active' : 'EQ bypassed'}
        </button>
      </div>

      {/* Liquid Glass & Dynamic Island Studio */}
      <section className="rounded-[28px] lg-card lg-refract-edge p-5 md:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-signal" strokeWidth={1.7} />
            <h2 className="text-[17px] font-medium text-white">Dynamic Island and Liquid Glass</h2>
          </div>

          <button
            type="button"
            onClick={onEnterMiniDeck}
            className="self-start sm:self-auto px-4 h-9 rounded-full lg-btn text-[13px] font-medium text-white whitespace-nowrap"
          >
            Open floating laptop island
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Island Mode */}
          <div className="space-y-2">
            <div className="text-[13px] text-white/70">Island behavior</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'dynamic', label: 'Dynamic' },
                  { id: 'compact', label: 'Compact' },
                  { id: 'expanded', label: 'Expanded' },
                  { id: 'off', label: 'Off' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSettingsChange({ ...settings, islandMode: opt.id })}
                  className={`h-9 rounded-full text-[13px] font-medium transition-all ${
                    settings.islandMode === opt.id
                      ? 'lg-btn-primary'
                      : 'lg-btn text-white/80'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Island Position */}
          <div className="space-y-2">
            <div className="text-[13px] text-white/70">Island position</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'top', label: 'Top center' },
                  { id: 'bottom', label: 'Bottom float' },
                  { id: 'corner', label: 'Top corner' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSettingsChange({ ...settings, islandPosition: opt.id })}
                  className={`h-9 rounded-full text-[12px] font-medium transition-all whitespace-nowrap ${
                    settings.islandPosition === opt.id
                      ? 'lg-btn-primary'
                      : 'lg-btn text-white/80'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Glass Intensity */}
          <div className="space-y-2">
            <div className="text-[13px] text-white/70">Glass density</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'clear', label: 'Clear' },
                  { id: 'balanced', label: 'Balanced' },
                  { id: 'deep', label: 'Deep' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSettingsChange({ ...settings, glassIntensity: opt.id })}
                  className={`h-9 rounded-full text-[13px] font-medium transition-all ${
                    settings.glassIntensity === opt.id
                      ? 'lg-btn-primary'
                      : 'lg-btn text-white/80'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Glass Ambient Tint */}
          <div className="space-y-2">
            <div className="text-[13px] text-white/70">Refraction tint</div>
            <div className="flex items-center gap-2 flex-wrap">
              {TINT_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSettingsChange({ ...settings, glassTint: t.id })}
                  className={`inline-flex items-center gap-2 px-3 h-9 rounded-full text-[12px] font-medium transition-all ${
                    settings.glassTint === t.id ? 'lg-raised text-white' : 'lg-btn text-white/75'
                  }`}
                >
                  <span className={`w-3 h-3 rounded-full ${t.swatch}`} />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Extra Laptop Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/10">
          <label className="flex items-center justify-between gap-3 px-4 py-3 rounded-[18px] lg-input cursor-pointer">
            <div>
              <div className="text-[13px] text-white font-medium">Desktop lyrics glass pane</div>
              <div className="text-[12px] text-white/55">
                Side-docked live lyrics on wide laptop screens
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.desktopLyricsPane}
              onChange={(e) =>
                onSettingsChange({ ...settings, desktopLyricsPane: e.target.checked })
              }
              className="w-4 h-4 accent-[#e8a246]"
            />
          </label>

          <label className="flex items-center justify-between gap-3 px-4 py-3 rounded-[18px] lg-input cursor-pointer">
            <div>
              <div className="text-[13px] text-white font-medium">Ambient refraction backdrop</div>
              <div className="text-[12px] text-white/55">
                Color-reactive glass glow behind every panel
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.ambientBackdrop}
              onChange={(e) =>
                onSettingsChange({ ...settings, ambientBackdrop: e.target.checked })
              }
              className="w-4 h-4 accent-[#e8a246]"
            />
          </label>
        </div>
      </section>

      {/* Equalizer Panel */}
      <section className="rounded-[28px] lg-card lg-refract-edge p-5 md:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {EQ_PRESETS.map((preset) => {
              const active = eq.preset === preset.name;
              return (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() =>
                    onEqChange({
                      ...eq,
                      enabled: true,
                      preset: preset.name,
                      bands: [...preset.bands],
                    })
                  }
                  className={`px-3.5 h-8 rounded-full text-[13px] transition-all ${
                    active ? 'lg-btn-primary font-medium' : 'lg-btn text-white/80'
                  }`}
                >
                  {preset.name}
                </button>
              );
            })}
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
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      eq.enabled && val !== 0 ? 'text-amber-signal' : 'text-white/50'
                    }`}
                  >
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
                <span className="font-mono text-[11px] text-white/50">
                  {isPlaying ? 'Live' : 'Idle'}
                </span>
              </div>
              <div className="flex items-end justify-between gap-1 h-16 pt-2">
                {levels.map((lvl, idx) => (
                  <span
                    key={idx}
                    className={`flex-1 rounded-full transition-[height,opacity] duration-100 ${
                      isPlaying ? 'bg-amber-signal' : 'bg-white/25'
                    }`}
                    style={{
                      height: `${Math.max(4, Math.round(lvl * 56))}px`,
                      opacity: isPlaying ? 0.45 + lvl * 0.55 : 0.4,
                    }}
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
                  onChange={(e) =>
                    onEqChange({ ...eq, preamp: Number(e.target.value) })
                  }
                  aria-label="Preamp gain"
                  className="audio-range relative z-10 w-full h-5 m-0"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sources & Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-[26px] lg-card lg-refract-edge p-5 space-y-4">
          <h2 className="text-[16px] font-medium text-white">Streaming sources</h2>

          <div className="space-y-2">
            <label className="block text-[13px] text-white/70">
              Default search catalog
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'audius', title: 'Audius', desc: 'Full-length open tracks' },
                  { id: 'itunes', title: 'iTunes', desc: '30s discovery previews' },
                ] as const
              ).map((opt) => {
                const active = settings.preferredProvider === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onSettingsChange({ ...settings, preferredProvider: opt.id })
                    }
                    className={`p-3.5 rounded-[18px] text-left transition-all ${
                      active ? 'lg-raised border-amber-signal/50' : 'lg-input hover:bg-white/10'
                    }`}
                  >
                    <div className="text-[13px] font-medium text-white">{opt.title}</div>
                    <div className="text-[12px] text-white/55 mt-0.5">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="piped-instance" className="block text-[13px] text-white/70">
              Piped instance URL
            </label>
            <input
              id="piped-instance"
              type="url"
              value={settings.pipedInstance}
              onChange={(e) =>
                onSettingsChange({ ...settings, pipedInstance: e.target.value })
              }
              className="w-full h-10 px-4 rounded-full lg-input text-[13px] font-mono text-white placeholder:text-white/40"
              placeholder="https://pipedapi.kavin.rocks"
            />
          </div>

          <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
            <div>
              <div className="text-[13px] text-white">Auto-fetch synced lyrics</div>
              <div className="text-[12px] text-white/55">
                Looks up timestamped LRC lines from LRCLIB on track change
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.autoFetchLyrics}
              onChange={(e) =>
                onSettingsChange({ ...settings, autoFetchLyrics: e.target.checked })
              }
              className="w-4 h-4 accent-[#e8a246] rounded"
            />
          </label>
        </section>

        <section className="rounded-[26px] lg-card lg-refract-edge p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-medium text-white">Offline cache and backup</h2>
            <HardDrive className="w-4 h-4 text-white/55" strokeWidth={1.6} />
          </div>

          <div className="rounded-[20px] bg-black/25 border border-white/12 p-4 flex items-center justify-between gap-4">
            <div>
              <div className="font-mono text-[24px] leading-8 font-medium tabular-nums text-white">
                {formatBytes(storageInfo.bytes)}
              </div>
              <div className="text-[12px] text-white/55 mt-0.5 tabular-nums">
                {storageInfo.count} audio {storageInfo.count === 1 ? 'file' : 'files'} stored on this device
              </div>
            </div>
            <button
              type="button"
              onClick={onClearOfflineCache}
              disabled={storageInfo.count === 0}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full lg-btn text-[13px] text-white/80 hover:text-bad disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Clear</span>
            </button>
          </div>

          <p className="text-[13px] text-white/65 leading-5">
            Export playlists, liked tracks, equalizer presets, and glass settings to a portable JSON file
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex items-center gap-2 px-4 h-10 rounded-full lg-btn-primary text-[13px] font-medium"
            >
              <Download className="w-4 h-4" strokeWidth={1.8} />
              <span>Export backup</span>
            </button>

            <input
              ref={backupInputRef}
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
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 h-10 rounded-full lg-btn text-[13px] font-medium text-white"
            >
              <Upload className="w-4 h-4" strokeWidth={1.6} />
              <span>Import backup</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
