import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, midi, parseChord } from '../src/audio/songs.js';
import { renderSong } from '../src/audio/compose.js';

test('notes and chords are read correctly', () => {
  assert.equal(midi('A4'), 69);
  assert.equal(midi('F#5'), 78);
  assert.deepEqual(parseChord('B7').tones, [11, 3, 6, 9]);
  assert.deepEqual(parseChord('Em').tones, [4, 7, 11]);
});

test('every piece has one melody per bar, within its bar', () => {
  for (const [id, song] of Object.entries(SONGS)) {
    assert.equal(song.melody.length, song.chords.length, id);
    for (const [k, bar] of song.melody.entries()) {
      for (const [e, n, note] of bar) {
        assert.ok(e >= 0 && e + n <= (song.beats ?? 3) * 2, `${id}, bar ${k + 1}: ${note} goes beyond the bar`);
        assert.ok(midi(note) >= 60 && midi(note) <= 84, `${id}: ${note} out of range`);
      }
    }
    for (const c of song.chords) assert.ok(parseChord(c).tones.length >= 3, c);
  }
});

for (const id of ['cafetero', 'costa', 'boyaca', 'llanos', 'pacifico', 'amazonas', 'bogota', 'sanandres']) test(`la pieza (${id}) suena, no satura y dura lo que dicen sus compases`, () => {
  const sr = 16000;
  const song = SONGS[id];
  const buf = renderSong(song, sr);
  assert.equal(buf.length, Math.round((60 / song.bpm) * (song.beats ?? 3) * sr) * song.chords.length);
  let peak = 0;
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    assert.ok(Number.isFinite(buf.left[i]) && Number.isFinite(buf.right[i]));
    peak = Math.max(peak, Math.abs(buf.left[i]), Math.abs(buf.right[i]));
    sum += buf.left[i] ** 2;
  }
  assert.ok(peak <= 0.851, `peak ${peak}`);
  // No silences: every bar has sound.
  const bar = buf.length / song.chords.length;
  for (let k = 0; k < song.chords.length; k++) {
    let e = 0;
    for (let i = k * bar; i < (k + 1) * bar; i++) e += buf.left[i] ** 2;
    assert.ok(Math.sqrt(e / bar) > 0.01, `bar ${k + 1} is silent`);
  }
  assert.ok(Math.sqrt(sum / buf.length) > 0.03);
});

test('every voice of every piece belongs to an instrument the player can switch off (v6.0.0)', async () => {
  const { instrumentOf, INSTRUMENTS_BY_ID } = await import('../src/audio/instruments.js');
  const { createSong, renderBar } = await import('../src/audio/compose.js');
  const { GRAN_FINAL } = await import('../src/audio/songs.js');
  for (const [id, song] of Object.entries({ ...SONGS, granfinal: GRAN_FINAL })) {
    const buf = createSong(song, 4000);
    buf.events = [];
    for (let i = 0; i < song.chords.length; i++) renderBar(buf, i);
    for (const voice of new Set(buf.events.map((e) => e.voice))) assert.ok(INSTRUMENTS_BY_ID[instrumentOf(song.style, voice)], `${id}: ${voice}`);
  }
});

test('an instrument switched off is neither heard nor written to the MIDI (v6.0.0)', async () => {
  const { instrumentOf } = await import('../src/audio/instruments.js');
  const { createSong, renderBar } = await import('../src/audio/compose.js');
  const song = SONGS.cafetero;
  const render = (mute) => {
    const buf = createSong(song, 4000, mute);
    buf.events = [];
    for (let i = 0; i < song.chords.length; i++) renderBar(buf, i);
    return buf;
  };
  const all = render(null);
  const noTiple = render(new Set(['tiple']));
  assert.ok(all.events.some((e) => instrumentOf(song.style, e.voice) === 'tiple'));
  assert.ok(!noTiple.events.some((e) => instrumentOf(song.style, e.voice) === 'tiple'));
  assert.ok(noTiple.events.length > 0);
  const every = new Set(all.events.map((e) => instrumentOf(song.style, e.voice)));
  const quiet = render(every);
  assert.equal(quiet.events.length, 0);
  assert.ok(quiet.left.every((x) => x === 0), 'nothing sounds');
});
