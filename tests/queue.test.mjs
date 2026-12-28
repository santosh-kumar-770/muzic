import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addToQueue,
  moveQueueItem,
  removeQueueItemAt,
  removeTrackIdFromQueue,
  setQueue,
  shuffleQueueKeepingCurrent,
} from '../src/lib/queue.ts';

const mk = (id) => ({ id, title: id, artist: 'A', album: '', duration: 100, artworkUrl: '', origin: 'local', provider: 'local-file', addedAt: 1 });

test('setQueue and addToQueue keep accurate indices', () => {
  let q = setQueue([mk('1'), mk('2'), mk('3')], '2');
  assert.equal(q.index, 1);
  q = addToQueue(q, mk('4'));
  assert.equal(q.items.length, 4);
  assert.equal(q.index, 1);
});

test('moveQueueItem adjusts current index correctly', () => {
  let q = setQueue([mk('1'), mk('2'), mk('3'), mk('4')], '2');
  // Move current (1) -> 3
  q = moveQueueItem(q, 1, 3);
  assert.equal(q.index, 3);
  assert.equal(q.items[q.index].id, '2');
  // Move item before current (0) -> after? (already at end)
  q = moveQueueItem(q, 0, 3);
  assert.equal(q.index, 2);
  assert.equal(q.items[q.index].id, '2');
});

test('removeQueueItemAt and removeTrackIdFromQueue repair indices cleanly', () => {
  let q = setQueue([mk('1'), mk('2'), mk('3')], '3');
  q = removeQueueItemAt(q, 0);
  assert.equal(q.index, 1);
  assert.equal(q.items[q.index].id, '3');

  const del = removeTrackIdFromQueue(q, '3');
  assert.equal(del.removedCurrent, true);
  assert.equal(del.state.items.length, 1);
  assert.equal(del.state.index, 0);
});

test('shuffleQueueKeepingCurrent pins active track at index 0', () => {
  const res = shuffleQueueKeepingCurrent([mk('1'), mk('2'), mk('3'), mk('4')], '3');
  assert.equal(res.index, 0);
  assert.equal(res.items[0].id, '3');
  assert.equal(res.items.length, 4);
});
