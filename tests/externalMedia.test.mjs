import test from 'node:test';
import assert from 'node:assert/strict';
import {
  externalTrackKey,
  extrapolateExternalPosition,
  isSnapshotMeaningful,
} from '../src/lib/externalMedia.ts';

test('extrapolates playing position with playback speed and clamps to duration', () => {
  const snap = {
    packageName: 'com.spotify.music',
    appLabel: 'Spotify',
    title: 'Test',
    artist: 'Artist',
    album: '',
    duration: 60,
    position: 10,
    state: 'playing',
    playbackSpeed: 1.5,
    updatedAt: 1000,
    canPlayPause: true,
    canNext: true,
    canPrevious: true,
    canSeek: true,
  };
  // 4 seconds later at 1.5x -> 10 + 6 = 16
  assert.equal(extrapolateExternalPosition(snap, 5000), 16);
  // Clamps to 15s max drift safety cap -> 10 + 15*1.5 = 32.5
  assert.equal(extrapolateExternalPosition(snap, 61000), 32.5);
  // Paused does not advance
  assert.equal(extrapolateExternalPosition({ ...snap, state: 'paused' }, 5000), 10);
});

test('externalTrackKey and isSnapshotMeaningful handle empty/valid sessions', () => {
  assert.equal(isSnapshotMeaningful(null), false);
  assert.equal(isSnapshotMeaningful({ state: 'none', title: 'X' }), false);
  assert.equal(
    externalTrackKey({
      packageName: 'com.spotify.music',
      artist: 'Daft Punk',
      title: 'Instant Crush',
    }),
    'com.spotify.music::daft punk::instant crush'
  );
});
