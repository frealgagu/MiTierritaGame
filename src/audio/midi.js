// MIDI files of the game's music (v3.71 in tools/; v6.0.0 here, so the music page can make them in the browser with
// the instruments the player chose). A zero-dependency format-1 writer and each piece as one loop plus its final
// chord, every instrument on its own track.
//   writeMidi({ ppq, tempo, timeSig: [num, den], tracks: [{ name, channel, program, notes: [{ tick, dur, note, vel }] }] })
//   returns the .mid file's bytes (Uint8Array). Channel 9 is percussion (General MIDI), no program change.
//   songMidi(song, mute) the piece's .mid, without the instruments in `mute` (a set of ids, audio/instruments.js).
import { createSong, renderBar } from './compose.js';

const vlq = (n) => {
  const out = [n & 0x7f];
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
  return out;
};
const text = (s) => [...new TextEncoder().encode(s)];
const u32 = (n) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const u16 = (n) => [(n >>> 8) & 0xff, n & 0xff];
const chunk = (id, bytes) => [...id].map((c) => c.charCodeAt(0)).concat(u32(bytes.length), bytes);

// Track events, already with delta time. Overlapping identical notes are cut where the next
// one begins, and at the same instant note-offs come before note-ons.
function trackBytes(events) {
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const bytes = [];
  let last = 0;
  for (const e of events) {
    bytes.push(...vlq(e.tick - last), ...e.data);
    last = e.tick;
  }
  bytes.push(0, 0xff, 0x2f, 0);
  return bytes;
}

export function writeMidi({ ppq = 480, tempo = 120, timeSig = [4, 4], tracks }) {
  const header = [...u16(1), ...u16(tracks.length + 1), ...u16(ppq)];
  const usPerBeat = Math.round(60e6 / tempo);
  const meta = [
    { tick: 0, order: 0, data: [0xff, 0x51, 3, (usPerBeat >> 16) & 0xff, (usPerBeat >> 8) & 0xff, usPerBeat & 0xff] },
    { tick: 0, order: 0, data: [0xff, 0x58, 4, timeSig[0], Math.log2(timeSig[1]), 24, 8] },
  ];
  const chunks = [chunk('MThd', header), chunk('MTrk', trackBytes(meta))];
  for (const t of tracks) {
    const ch = t.channel;
    const name = text(t.name);
    const events = [{ tick: 0, order: 0, data: [0xff, 0x03, ...vlq(name.length), ...name] }];
    if (ch !== 9) events.push({ tick: 0, order: 0, data: [0xc0 | ch, t.program] });
    const notes = [...t.notes].sort((a, b) => a.tick - b.tick);
    // Each note ends before the same pitch sounds again (otherwise players would cut it off early).
    const nextOn = new Map();
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i];
      const next = nextOn.get(n.note);
      if (next !== undefined && n.tick + n.dur > next) n.dur = Math.max(1, next - n.tick);
      nextOn.set(n.note, n.tick);
    }
    for (const n of notes) {
      events.push({ tick: n.tick, order: 2, data: [0x90 | ch, n.note, n.vel] });
      events.push({ tick: n.tick + n.dur, order: 1, data: [0x80 | ch, n.note, 0] });
    }
    chunks.push(chunk('MTrk', trackBytes(events)));
  }
  return Uint8Array.from(chunks.flat());
}

// Each voice in compose.js: track name, General MIDI program, and if percussion, the channel 10 note.
const MELODY = { granfinal: ['Clarinete', 71], bambuco: ['Bandola', 25], cumbia: ['Gaita', 73], torbellino: ['Requinto', 25], joropo: ['Arpa llanera', 46], chirimia: ['Clarinete', 71], amazonica: ['Guitarra eléctrica', 27], sanjuanero: ['Bandola', 25], pasillo: ['Bandola', 25], danza: ['Bandola', 25], calipso: ['Tambor metálico', 114], villancico: ['Flauta', 73], sonsureno: ['Quena', 75], vallenato: ['Acordeón', 21], macabro: ['Clarinete', 71] };
export function voiceOf(style, voice, ev) {
  switch (voice) {
    case 'melody': return { name: MELODY[style][0], program: MELODY[style][1] };
    case 'second': return { name: 'Clarinete 2', program: 71 };
    case 'harp': return { name: 'Arpa llanera', program: 46 };
    case 'fanfare': return { name: 'Bombardino 2', program: 58 };
    case 'steel': return { name: 'Tambor metálico', program: 114 };
    case 'gaita': return { name: 'Gaita', program: 73 };
    case 'bass': return style === 'macabro' ? { name: 'Contrabajo en pizzicato', program: 45 } : style === 'chirimia' || style === 'granfinal' ? { name: 'Bombardino', program: 58 } : style === 'amazonica' ? { name: 'Bajo', program: 33 } : { name: 'Bajo', program: 32 };
    case 'guitar': return { name: 'Guitarra', program: 24 };
    case 'pizz': return { name: 'Cuerdas en pizzicato', program: 45 };
    case 'bassoon': return { name: 'Fagot', program: 70 };
    case 'bells': return { name: 'Celesta', program: 8 };
    case 'timpani': return { name: 'Timbales', perc: 41 };
    case 'tiple': return { name: 'Tiple', program: 25 };
    case 'cuatro': return { name: 'Cuatro', program: 24 };
    case 'keys': return { name: 'Teclado', program: 4 };
    case 'guacharaca': return { name: 'Guacharaca', perc: ev.dur > 0.25 * ev.beat ? 74 : 73 };
    case 'llamador': return { name: 'Llamador', perc: 64 };
    case 'tambora': return { name: 'Tambora', perc: style === 'chirimia' ? 36 : 41 };
    case 'alegre': return { name: 'Tambor alegre', perc: 63 };
    case 'chucho': return { name: 'Chucho', perc: 70 };
    case 'maracas': return { name: 'Maracas', perc: 70 };
    case 'pandereta': return { name: 'Pandereta', perc: 54 };
    case 'bombo': return { name: 'Bombo', perc: 36 };
    case 'caja': return { name: 'Caja vallenata', perc: 60 };
    case 'chords': return { name: 'Acordeón (bajos)', program: 21 };
    case 'charango': return { name: 'Charango', program: 25 };
    case 'carrasca': return { name: 'Carrasca', perc: 73 };
    case 'snare': return { name: 'Redoblante', perc: 38 };
    case 'cymbal': return { name: 'Platillos', perc: 49 };
    case 'manguareLow': return { name: 'Manguaré', perc: 77 };
    case 'manguareHigh':
    case 'manguareRoll': return { name: 'Manguaré', perc: 76 };
    case 'bongoHigh': return { name: 'Bongó', perc: 60 };
    case 'bongoLow': return { name: 'Bongó', perc: 61 };
    default: throw new Error(`voice without a track: ${voice}`);
  }
}

// The piece repeated `loops` times and, at the end, one bar of the opening chord (no melody), with room
// for the tail to ring out without looping back to the start.
export function extended(song, loops) {
  const chords = [...Array(loops)].flatMap(() => song.chords).concat(song.chords[0]);
  const melody = [...Array(loops)].flatMap(() => song.chords.map((_, i) => song.melody[i] ?? [])).concat([[]]);
  return { ...song, chords, melody };
}

// The MIDI: one loop plus final chord. Notes quantize to a 1/24-beat grid (removes the slight «swing»
// used in game playback) and repeated strings on the same beat are deduplicated.
export function songMidi(song, mute = null, sr = 44100) {
  const style = song.style ?? 'bambuco';
  const long = extended(song, 1);
  const buf = createSong(long, sr, mute);
  buf.events = [];
  for (let i = 0; i < long.chords.length; i++) renderBar(buf, i);
  const events = buf.events;
  const ppq = 480;
  const q = ppq / 24;
  const toTick = (s) => Math.round((s / buf.beat) * ppq / q) * q;
  const tracks = new Map();
  let nextChannel = 0;
  const maxAmp = {};
  for (const e of events) maxAmp[e.voice] = Math.max(maxAmp[e.voice] ?? 0, e.amp);
  for (const e of events) {
    const v = voiceOf(style, e.voice, { ...e, beat: buf.beat });
    const key = v.name;
    if (!tracks.has(key)) {
      let channel = 9;
      if (!v.perc) {
        if (nextChannel === 9) nextChannel++;
        channel = nextChannel++;
      }
      tracks.set(key, { name: v.name, channel, program: v.program ?? 0, notes: [], seen: new Map() });
    }
    const t = tracks.get(key);
    const tick = toTick(e.at);
    const note = v.perc ?? Math.round(e.midi);
    const dur = Math.max(q, toTick(e.at + e.dur) - tick);
    const vel = Math.max(1, Math.min(127, Math.round(40 + (87 * e.amp) / maxAmp[e.voice])));
    const id = `${tick}:${note}`;
    const prev = t.seen.get(id);
    if (prev) {
      prev.vel = Math.max(prev.vel, vel);
      prev.dur = Math.max(prev.dur, dur);
      continue;
    }
    const n = { tick, dur: v.perc ? q * 2 : dur, note, vel };
    t.seen.set(id, n);
    t.notes.push(n);
  }
  return writeMidi({ ppq, tempo: song.bpm, timeSig: [song.beats ?? 3, 4], tracks: [...tracks.values()] });
}
