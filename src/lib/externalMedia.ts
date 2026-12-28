import { Capacitor, registerPlugin } from '@capacitor/core';
import type { ExternalMediaSnapshot } from '../types';

export interface MediaSessionPluginInterface {
  checkPermission(): Promise<{ granted: boolean }>;
  openPermissionSettings(): Promise<void>;
  getActiveMedia(): Promise<ExternalMediaSnapshot | null>;
  control(options: { action: 'play' | 'pause' | 'toggle' | 'next' | 'previous' | 'seek'; positionMs?: number }): Promise<{ ok: boolean }>;
  startListening(): Promise<{ started: boolean }>;
  stopListening(): Promise<void>;
  addListener(
    eventName: 'mediaChanged',
    listenerFunc: (snapshot: ExternalMediaSnapshot | null) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

export const MediaSessionPlugin = registerPlugin<MediaSessionPluginInterface>('MediaSession');

export function isAndroidNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

/**
 * Smoothly extrapolates external playback position between native updates
 * using snapshot timestamp and playback speed.
 */
export function extrapolateExternalPosition(
  snapshot: ExternalMediaSnapshot | null,
  nowMs: number
): number {
  if (!snapshot) return 0;
  const base = Number.isFinite(snapshot.position) ? Math.max(0, snapshot.position) : 0;
  if (snapshot.state !== 'playing') {
    return snapshot.duration > 0 ? Math.min(snapshot.duration, base) : base;
  }
  const elapsedSec = Math.max(0, (nowMs - snapshot.updatedAt) / 1000);
  // Cap extrapolation to prevent runaway counters if an app stops sending updates
  const safeElapsed = Math.min(elapsedSec, 15);
  const speed = Number.isFinite(snapshot.playbackSpeed) && snapshot.playbackSpeed > 0
    ? snapshot.playbackSpeed
    : 1;
  const next = base + safeElapsed * speed;
  return snapshot.duration > 0 ? Math.min(snapshot.duration, next) : next;
}

/** Builds a stable identity key for detecting track changes across updates. */
export function externalTrackKey(snapshot: ExternalMediaSnapshot | null): string {
  if (!snapshot || !snapshot.title) return '';
  return `${snapshot.packageName}::${snapshot.artist.trim().toLowerCase()}::${snapshot.title.trim().toLowerCase()}`;
}

export function isSnapshotMeaningful(snapshot: ExternalMediaSnapshot | null): boolean {
  return Boolean(snapshot && snapshot.state !== 'none' && snapshot.title && snapshot.title.trim().length > 0);
}
