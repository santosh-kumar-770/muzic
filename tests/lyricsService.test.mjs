import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLyricsCacheKey,
  normalizeText,
  scoreLrclibCandidate,
  selectBestLrclibCandidate,
} from '../src/lib/lyricsService.ts';

test('normalizes noise tags and feat suffixes', () => {
  assert.equal(normalizeText('Midnight City (Official Video) [HD]'), 'midnight city');
  assert.equal(normalizeText('Starboy feat. Daft Punk'), 'starboy');
  assert.equal(buildLyricsCacheKey('Starboy (Clean)', 'The Weeknd'), 'the weeknd::starboy');
});

test('rejects weak mismatched candidates instead of returning wrong lyrics', () => {
  const query = { title: 'Yellow', artist: 'Coldplay', duration: 269 };
  const wrong = [
    { trackName: 'Yellow Submarine', artistName: 'The Beatles', duration: 160, syncedLyrics: '[00:01.00]No' },
  ];
  assert.equal(selectBestLrclibCandidate(query, wrong), null);
});

test('prefers synced lyrics among closely matching candidates', () => {
  const query = { title: 'Believer', artist: 'Imagine Dragons', album: 'Evolve', duration: 204 };
  const candidates = [
    { trackName: 'Believer', artistName: 'Imagine Dragons', albumName: 'Evolve', duration: 204, plainLyrics: 'plain' },
    { trackName: 'Believer', artistName: 'Imagine Dragons', albumName: 'Evolve', duration: 205, syncedLyrics: '[00:01.00]First things first' },
  ];
  const best = selectBestLrclibCandidate(query, candidates);
  assert.ok(best);
  assert.ok(best.record.syncedLyrics);
  assert.ok(best.score >= 90);
});

test('penalizes large duration mismatches', () => {
  const q = { title: 'Echoes', artist: 'Pink Floyd', duration: 1412 };
  const close = scoreLrclibCandidate(q, { trackName: 'Echoes', artistName: 'Pink Floyd', duration: 1410, syncedLyrics: '[00:01.00]Ping' });
  const short = scoreLrclibCandidate(q, { trackName: 'Echoes', artistName: 'Pink Floyd', duration: 210, syncedLyrics: '[00:01.00]Ping' });
  assert.ok(close > short);
});
