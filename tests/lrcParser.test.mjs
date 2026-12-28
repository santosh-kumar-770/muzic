import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLrc, findActiveLyricIndex } from '../src/lib/lrcParser.ts';

test('parses standard synced LRC, repeated timestamps, and skips metadata', () => {
  const raw = `[ti:Test Song]
[ar:Tester]
[00:10.00][00:30.00]Chorus line
[00:20.50]Verse line
`;
  const res = parseLrc(raw);
  assert.equal(res.synced, true);
  assert.equal(res.lines.length, 3);
  assert.equal(res.lines[0].time, 10);
  assert.equal(res.lines[0].text, 'Chorus line');
  assert.equal(res.lines[1].time, 20.5);
  assert.equal(res.lines[2].time, 30);
});

test('applies [offset:] tag and handles instrumental/empty lines', () => {
  const raw = `[offset:500]
[00:05.00]Hello world
[00:09.00]
[00:12.00]♪
`;
  const res = parseLrc(raw);
  assert.equal(res.offsetMs, 500);
  assert.equal(res.lines[0].time, 4.5);
  assert.equal(res.lines[1].instrumental, true);
  assert.equal(res.lines[2].instrumental, true);
});

test('parses enhanced word-level timestamps', () => {
  const raw = `[00:01.00]<00:01.00>Hello <00:01.50>my <00:02.00>friend`;
  const res = parseLrc(raw);
  assert.equal(res.synced, true);
  assert.equal(res.lines[0].text, 'Hello my friend');
  assert.equal(res.lines[0].words?.length, 3);
  assert.equal(res.lines[0].words?.[1].time, 1.5);
});

test('falls back to plain lyrics when no timestamps exist', () => {
  const res = parseLrc('Line one\n\nLine two');
  assert.equal(res.synced, false);
  assert.deepEqual(res.plainLines, ['Line one', 'Line two']);
});

test('findActiveLyricIndex respects manual user offsetMs', () => {
  const lines = parseLrc('[00:10.00]A\n[00:20.00]B\n[00:30.00]C').lines;
  assert.equal(findActiveLyricIndex(lines, 19.5, 0), 0);
  assert.equal(findActiveLyricIndex(lines, 20.5, 0), 1);
  // +1000ms delays lyrics by 1s so at 20.5s line A is still active
  assert.equal(findActiveLyricIndex(lines, 20.5, 1000), 0);
  // -1000ms shifts lyrics earlier so at 19.5s line B is already active
  assert.equal(findActiveLyricIndex(lines, 19.5, -1000), 1);
});
