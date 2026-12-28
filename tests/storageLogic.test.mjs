import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EQ,
  DEFAULT_SETTINGS,
  createBackupPayload,
  normalizeLegacyTrack,
  repairLibraryReferences,
  validateBackupPayload,
} from '../src/lib/storage.ts';

test('normalizeLegacyTrack excludes sample/studio demo tracks', () => {
  assert.equal(normalizeLegacyTrack({ id: 'studio-1', title: 'Demo', source: 'studio' }), null);
  const local = normalizeLegacyTrack({ id: 'l-1', title: 'Song', source: 'local' });
  assert.equal(local?.origin, 'local');
  assert.equal(local?.blobStore, 'local');
});

test('repairLibraryReferences removes dangling IDs from playlists, likes, and recents', () => {
  const valid = new Set(['t1', 't2']);
  const repaired = repairLibraryReferences(
    valid,
    [{ id: 'p1', name: 'Mix', description: '', trackIds: ['t1', 'ghost', 't2'], createdAt: 1, updatedAt: 1 }],
    ['t1', 'ghost'],
    ['ghost', 't2']
  );
  assert.deepEqual(repaired.playlists[0].trackIds, ['t1', 't2']);
  assert.deepEqual(repaired.likedIds, ['t1']);
  assert.deepEqual(repaired.recentIds, ['t2']);
});

test('backup v2 export/validate preserves lyrics cache and rejects bad versions', () => {
  const payload = createBackupPayload({
    tracks: [{ id: 't1', title: 'Song', artist: 'Artist', album: '', duration: 120, artworkUrl: '', origin: 'stream', provider: 'audius', addedAt: 1 }],
    playlists: [],
    likedIds: ['t1'],
    recentIds: ['t1'],
    eq: DEFAULT_EQ,
    settings: DEFAULT_SETTINGS,
    lyricsCache: {
      'artist::song': {
        cacheKey: 'artist::song',
        queryTitle: 'Song',
        queryArtist: 'Artist',
        rawText: '[00:01.00]Hi',
        synced: true,
        source: 'manual',
        offsetMs: 250,
        updatedAt: 100,
      },
    },
  });
  const validated = validateBackupPayload(payload);
  assert.equal(validated.ok, true);
  if (validated.ok) {
    assert.equal(validated.data.lyricsCache['artist::song'].offsetMs, 250);
  }

  const bad = validateBackupPayload({ schemaVersion: 99 });
  assert.equal(bad.ok, false);
});
