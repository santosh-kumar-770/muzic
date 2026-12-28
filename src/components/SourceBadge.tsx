import type { TrackOrigin } from '../types';

const ORIGIN_META: Record<TrackOrigin, { label: string; dotClass: string }> = {
  sample: { label: 'Sample', dotClass: 'bg-amber-signal' },
  local: { label: 'Local', dotClass: 'bg-ok' },
  cached: { label: 'Cached', dotClass: 'bg-ok' },
  hub: { label: 'Hub', dotClass: 'bg-[#5fa8d3]' },
  stream: { label: 'Stream', dotClass: 'bg-white/50' },
};

interface SourceBadgeProps {
  origin: TrackOrigin;
  compact?: boolean;
}

export function SourceBadge({ origin, compact = false }: SourceBadgeProps) {
  const meta = ORIGIN_META[origin] || ORIGIN_META.stream;
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] leading-4 text-white/60 shrink-0">
      <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
      {!compact && <span>{meta.label}</span>}
    </span>
  );
}
