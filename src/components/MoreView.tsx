import {
  ChevronRight,
  Database,
  Globe,
  HardDrive,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Wifi,
} from 'lucide-react';
import type { NavTab } from '../types';

interface MoreViewProps {
  syncConnected: boolean;
  onOpenSection: (tab: NavTab) => void;
}

const ITEMS: {
  id: NavTab;
  title: string;
  desc: string;
  badge?: string;
  icon: typeof Wifi;
}[] = [
  {
    id: 'sync',
    title: 'Wi-Fi Sync',
    desc: 'Pair with your Windows laptop hub, sync playlists & handoff',
    badge: 'Experimental LAN',
    icon: Wifi,
  },
  {
    id: 'equalizer',
    title: 'Equalizer',
    desc: 'Five-band EQ, presets, preamp trim, and live output monitor',
    icon: SlidersHorizontal,
  },
  {
    id: 'appearance',
    title: 'Appearance & Glass',
    desc: 'Liquid Glass density, ambient tint, Dynamic Island & laptop deck',
    icon: Sparkles,
  },
  {
    id: 'sources',
    title: 'Streaming Sources',
    desc: 'Choose Audius or iTunes preview search & lyrics lookup preference',
    icon: Globe,
  },
  {
    id: 'storage',
    title: 'Storage & Backup',
    desc: 'Manage local imports separately from cached streams and export backups',
    icon: HardDrive,
  },
  {
    id: 'settings',
    title: 'Settings & Privacy',
    desc: 'Notification access privacy, default mode, and known limitations',
    icon: Shield,
  },
];

export function MoreView({ syncConnected, onOpenSection }: MoreViewProps) {
  return (
    <div className="space-y-6 animate-content-fade pb-6">
      <div>
        <h1 className="text-[30px] leading-10 font-medium tracking-[-0.02em] text-white">
          More
        </h1>
        <p className="text-[14px] text-white/65 mt-1">
          Sync, audio tuning, appearance, sources, storage, and privacy controls
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {ITEMS.map(({ id, title, desc, badge, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onOpenSection(id)}
            className="flex items-center gap-4 p-4 rounded-[24px] lg-card lg-refract-edge text-left hover:bg-white/10 transition-colors min-h-[76px]"
          >
            <div className="w-11 h-11 rounded-[14px] lg-raised flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5 text-amber-signal" strokeWidth={1.6} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[15px] font-medium text-white">{title}</span>
                {id === 'sync' && syncConnected ? (
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-ok/20 text-ok">
                    Connected
                  </span>
                ) : badge ? (
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-white/65">
                    {badge}
                  </span>
                ) : null}
              </div>
              <p className="text-[12px] text-white/60 mt-0.5 leading-4">{desc}</p>
            </div>
            <ChevronRight className="w-4 h-4 text-white/45 shrink-0" strokeWidth={1.7} />
          </button>
        ))}
      </div>

      <div className="rounded-[22px] lg-card p-4 flex items-start gap-3 text-[12px] text-white/65 leading-5">
        <Database className="w-4 h-4 text-amber-signal shrink-0 mt-0.5" strokeWidth={1.6} />
        <p>
          Note: Internal background playback in the Android APK depends on WebView lifecycle unless a native foreground media service is added. External Live Lyrics mode follows Spotify or other Android apps directly.
        </p>
      </div>
    </div>
  );
}
