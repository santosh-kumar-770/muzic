import test from 'node:test';
import assert from 'node:assert/strict';
import { applySyncMerge, hashToken, safeEqualHex } from '../server/syncMerge.mjs';

test('repeated identical sync does not churn revision', () => {
  const base = {
    revision: 3,
    updatedAt: 100,
    playlists: [{ id: 'p1', name: 'Chill', description: '', trackIds: ['t1'], updatedAt: 50 }],
    deletedPlaylistIds: {},
    likedIds: ['t1'],
    deletedLikedIds: {},
    recentIds: ['t1'],
    tracks: [],
    lyricsCache: {},
    eq: { enabled: true, preset: 'Flat', bands: [0, 0, 0, 0, 0], preamp: 0 },
    eqUpdatedAt: 10,
  };
  const { changed, nextState } = applySyncMerge(base, {
    playlists: base.playlists,
    deletedPlaylistIds: {},
    likedIds: ['t1'],
    deletedLikedIds: {},
    recentIds: ['t1'],
    tracks: [],
    lyricsCache: {},
    eq: base.eq,
    eqUpdatedAt: 10,
  });
  assert.equal(changed, false);
  assert.equal(nextState.revision, 3);
});

test('playlist deletion tombstone survives stale client push', () => {
  const base = {
    revision: 1,
    updatedAt: 100,
    playlists: [{ id: 'p1', name: 'Old', description: '', trackIds: [], updatedAt: 50 }],
    deletedPlaylistIds: {},
    likedIds: [],
    deletedLikedIds: {},
    recentIds: [],
    tracks: [],
    lyricsCache: {},
    eq: null,
    eqUpdatedAt: 0,
  };
  const afterDelete = applySyncMerge(base, {
    playlists: [],
    deletedPlaylistIds: { p1: 200 },
  });
  assert.equal(afterDelete.changed, true);
  assert.equal(afterDelete.nextState.playlists.length, 0);

  // Stale device sends old p1 (updatedAt 50 < tombstone 200)
  const staleResync = applySyncMerge(afterDelete.nextState, {
    playlists: [{ id: 'p1', name: 'Old', description: '', trackIds: [], updatedAt: 50 }],
  });
  assert.equal(staleResync.nextState.playlists.length, 0);
});

test('like tombstone prevents resurrection across devices', () => {
  const base = {
    revision: 1,
    updatedAt: 100,
    playlists: [],
    deletedPlaylistIds: {},
    likedIds: ['t1'],
    deletedLikedIds: {},
    recentIds: [],
    tracks: [],
    lyricsCache: {},
    eq: null,
    eqUpdatedAt: 0,
  };
  const unliked = applySyncMerge(base, {
    likedIds: [],
    deletedLikedIds: { t1: 500 },
    updatedAt: 500,
  });
  assert.deepEqual(unliked.nextState.likedIds, []);
  const stale = applySyncMerge(unliked.nextState, {
    likedIds: ['t1'],
    updatedAt: 400,
  });
  assert.deepEqual(stale.nextState.likedIds, []);
});

test('hashToken and safeEqualHex match deterministically', () => {
  const h1 = hashToken('secret-token-123456');
  const h2 = hashToken('secret-token-123456');
  const h3 = hashToken('other-token-999999');
  assert.equal(safeEqualHex(h1, h2), true);
  assert.equal(safeEqualHex(h1, h3), false);
});
