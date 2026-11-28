// The music page's mixer (v6.0.0): each piece synthesized in the browser like in the game, without the instruments
// the visitor switched off, to listen to it or take it as WAV or MIDI. No audio file per combination: the page
// carries this script (bundled by tools/music-page.mjs into web/musica/mezcla.js) and makes each version on demand.
//   window.Mezcla.listen(id, mute, onState) plays it (the same id again stops it); mute: instrument ids
//   window.Mezcla.wav(id, mute) / window.Mezcla.midi(id, mute): a Blob to download
import { GRAN_FINAL, SONGS as REGION_SONGS } from '../audio/songs.js';
import { createSong, renderBar } from '../audio/compose.js';
import { extended, songMidi } from '../audio/midi.js';
import { createRng } from '../core/rng.js';

const SONGS = { ...REGION_SONGS, granfinal: GRAN_FINAL };
const SR = 32000; // like the game (audio/Music.js)
const REVERB = 0.22; // like the game
const TARGET_S = 140; // about as long as the MP3 (tools/music-export.mjs)
const TAIL_S = 3.5;
const PEAK = 10 ** (-1 / 20); // −1 dB, like the MP3

const keyOf = (id, mute) => `${id}|${[...mute].sort().join()}`;
let cached = { key: null, buffer: null };

// The piece repeated to about two and a half minutes and closed on its opening chord, with the game's room reverb,
// a fade over the closing chord and its peak at −1 dB: { left, right } at SR.
async function mix(id, mute) {
  const key = keyOf(id, mute);
  if (cached.key === key) return cached.buffer;
  const song = SONGS[id];
  const once = (song.chords.length * (song.beats ?? 3) * 60) / song.bpm;
  const long = extended(song, Math.max(2, Math.round(TARGET_S / once)));
  const buf = createSong(long, SR, new Set(mute));
  const length = buf.length + Math.round(TAIL_S * SR);
  Object.assign(buf, { length, left: new Float32Array(length), right: new Float32Array(length) });
  for (let i = 0; i < long.chords.length; i++) {
    renderBar(buf, i);
    if (i % 4 === 3) await new Promise((r) => setTimeout(r, 0));
  }
  // The room: the same impulse as the game, through Web Audio's convolver, offline.
  const ctx = new OfflineAudioContext(2, length, SR);
  const dry = ctx.createBuffer(2, length, SR);
  dry.getChannelData(0).set(buf.left);
  dry.getChannelData(1).set(buf.right);
  const ir = ctx.createBuffer(2, Math.round(SR * 1.5), SR);
  const rng = createRng(2024);
  for (let c = 0; c < 2; c++) {
    const data = ir.getChannelData(c);
    for (let i = 0; i < data.length; i++) data[i] = (rng() * 2 - 1) * (1 - i / data.length) ** 3;
  }
  const src = ctx.createBufferSource();
  src.buffer = dry;
  const reverb = ctx.createConvolver();
  reverb.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = REVERB;
  src.connect(ctx.destination);
  src.connect(reverb).connect(wet).connect(ctx.destination);
  src.start();
  const out = await ctx.startRendering();
  const left = out.getChannelData(0);
  const right = out.getChannelData(1);
  // Fade out over the closing chord, then bring the peak to −1 dB.
  const fadeFrom = Math.round(((long.chords.length - 1) * buf.bar));
  let peak = 0;
  for (let i = 0; i < length; i++) {
    const g = i < fadeFrom ? 1 : 1 - (i - fadeFrom) / (length - fadeFrom);
    left[i] *= g;
    right[i] *= g;
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  const k = peak ? PEAK / peak : 1;
  for (let i = 0; i < length; i++) {
    left[i] *= k;
    right[i] *= k;
  }
  cached = { key, buffer: { left, right } };
  return cached.buffer;
}

// 16-bit stereo WAV.
function wavBlob({ left, right }) {
  const n = left.length;
  const view = new DataView(new ArrayBuffer(44 + n * 4));
  const str = (o, s) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  view.setUint32(4, 36 + n * 4, true);
  str(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, SR, true);
  view.setUint32(28, SR * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  str(36, 'data');
  view.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) {
    view.setInt16(44 + i * 4, Math.max(-1, Math.min(1, left[i])) * 32767, true);
    view.setInt16(46 + i * 4, Math.max(-1, Math.min(1, right[i])) * 32767, true);
  }
  return new Blob([view], { type: 'audio/wav' });
}

let player = null; // { id, ctx, source }
function stop() {
  if (!player) return;
  try {
    player.source?.stop();
  } catch {}
  player.ctx.close();
  player.onState?.('stopped');
  player = null;
}

window.Mezcla = {
  async listen(id, mute, onState) {
    const again = player?.id === id;
    stop();
    if (again) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    const me = (player = { id, ctx, onState });
    onState?.('making');
    const { left, right } = await mix(id, mute);
    if (player !== me) return;
    const audio = ctx.createBuffer(2, left.length, SR);
    audio.getChannelData(0).set(left);
    audio.getChannelData(1).set(right);
    const source = ctx.createBufferSource();
    source.buffer = audio;
    source.connect(ctx.destination);
    source.onended = () => player === me && stop();
    source.start();
    me.source = source;
    onState?.('playing');
  },
  stop,
  async wav(id, mute) {
    return wavBlob(await mix(id, mute));
  },
  midi(id, mute) {
    return new Blob([songMidi(SONGS[id], new Set(mute))], { type: 'audio/midi' });
  },
};
