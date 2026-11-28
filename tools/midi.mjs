// Zero-dependency MIDI file writer (format 1) (v3.71). Used by tools/music-export.mjs and
// tools/sfx-export.mjs.
//   writeMidi({ ppq, tempo, timeSig: [num, den], tracks: [{ name, channel, program, notes: [{ tick, dur, note, vel }] }] })
// returns a Buffer with the .mid file. Channel 9 is percussion (General MIDI), no program change.
import { writeMidi as writeMidiBytes } from '../src/audio/midi.js';

// (v6.0.0) The writer itself lives in src/audio/midi.js (the music page uses it in the browser); here as a Buffer.
export const writeMidi = (options) => Buffer.from(writeMidiBytes(options));

// A 32-bit floating-point stereo WAV (to pipe into ffmpeg losslessly).
export function writeWav(left, right, sr) {
  const n = left.length;
  const data = Buffer.alloc(n * 8);
  for (let i = 0; i < n; i++) {
    data.writeFloatLE(left[i], i * 8);
    data.writeFloatLE(right[i], i * 8 + 4);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0, 'ascii');
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVEfmt ', 8, 'ascii');
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(3, 20); // coma flotante
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(sr, 24);
  h.writeUInt32LE(sr * 8, 28);
  h.writeUInt16LE(8, 32);
  h.writeUInt16LE(32, 34);
  h.write('data', 36, 'ascii');
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
