import type { AudioSource } from '../types';

const SOURCE_META: Record<AudioSource, { label: string; dotClass: string }> = {
  studio: { label: 'Built-in', dotClass: 'bg-amber-signal' },
  local: { label: 'Local', dotClass: 'bg-ok' },
  cached: { label: 'Offline', dotClass: 'bg-ok' },
  stream: { label: 'Stream', dotClass: 'bg-ink-muted' },
};

interface SourceBadgeProps {
  source: AudioSource;
  compact?: boolean;
}

export function SourceBadge({ source, compact = false }: SourceBadgeProps) {
  const meta = SOURCE_META[source];
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] leading-4 text-white/60 shrink-0">
      <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
      {!compact && <span>{meta.label}</span>}
    </span>
  );
}
