// The music's instruments (v6.0.0): each voice of compose.js belongs to one instrument, by the piece's style (the
// melody is the bandola in a bambuco, the gaita in a cumbia…). The player can switch any of them off in ⚙️
// (settings.instruments: { id: false }), for every piece at once, and the music page lets each piece be heard and
// downloaded without them. Names are the Spanish i18n keys (tk); families order the list.
import { tk } from '../i18n/index.js';

export const FAMILIES = [
  { id: 'strings', name: tk('🎸 Cuerdas') },
  { id: 'winds', name: tk('🎺 Vientos') },
  { id: 'keys', name: tk('🎹 Teclados y metalófonos') },
  { id: 'percussion', name: tk('🥁 Percusión') },
];

export const INSTRUMENTS = [
  { id: 'bandola', family: 'strings', name: tk('Bandola') },
  { id: 'requinto', family: 'strings', name: tk('Requinto') },
  { id: 'tiple', family: 'strings', name: tk('Tiple') },
  { id: 'guitarra', family: 'strings', name: tk('Guitarra') },
  { id: 'guitarra_electrica', family: 'strings', name: tk('Guitarra eléctrica') },
  { id: 'cuatro', family: 'strings', name: tk('Cuatro') },
  { id: 'arpa', family: 'strings', name: tk('Arpa llanera') },
  { id: 'charango', family: 'strings', name: tk('Charango') },
  { id: 'pizzicato', family: 'strings', name: tk('Cuerdas en pizzicato') },
  { id: 'bajo', family: 'strings', name: tk('Bajo') },
  { id: 'contrabajo', family: 'strings', name: tk('Contrabajo') },
  { id: 'gaita', family: 'winds', name: tk('Gaita') },
  { id: 'flauta', family: 'winds', name: tk('Flauta') },
  { id: 'quena', family: 'winds', name: tk('Quena') },
  { id: 'clarinete', family: 'winds', name: tk('Clarinete') },
  { id: 'fagot', family: 'winds', name: tk('Fagot') },
  { id: 'bombardino', family: 'winds', name: tk('Bombardino') },
  { id: 'acordeon', family: 'winds', name: tk('Acordeón') },
  { id: 'teclado', family: 'keys', name: tk('Teclado') },
  { id: 'celesta', family: 'keys', name: tk('Celesta') },
  { id: 'tambor_metalico', family: 'keys', name: tk('Tambor metálico') },
  { id: 'guacharaca', family: 'percussion', name: tk('Guacharaca') },
  { id: 'carrasca', family: 'percussion', name: tk('Carrasca') },
  { id: 'maracas', family: 'percussion', name: tk('Maracas') },
  { id: 'chucho', family: 'percussion', name: tk('Chucho') },
  { id: 'pandereta', family: 'percussion', name: tk('Pandereta') },
  { id: 'llamador', family: 'percussion', name: tk('Llamador') },
  { id: 'tambora', family: 'percussion', name: tk('Tambora') },
  { id: 'tambor_alegre', family: 'percussion', name: tk('Tambor alegre') },
  { id: 'bombo', family: 'percussion', name: tk('Bombo') },
  { id: 'caja', family: 'percussion', name: tk('Caja vallenata') },
  { id: 'bongo', family: 'percussion', name: tk('Bongó') },
  { id: 'manguare', family: 'percussion', name: tk('Manguaré') },
  { id: 'redoblante', family: 'percussion', name: tk('Redoblante') },
  { id: 'platillos', family: 'percussion', name: tk('Platillos') },
  { id: 'timbales', family: 'percussion', name: tk('Timbales') },
];
export const INSTRUMENTS_BY_ID = Object.fromEntries(INSTRUMENTS.map((x) => [x.id, x]));

// The melody's instrument in each style (bambuco when a piece names none).
const MELODY = {
  bambuco: 'bandola', sanjuanero: 'bandola', pasillo: 'bandola', danza: 'bandola', cumbia: 'gaita', torbellino: 'requinto',
  joropo: 'arpa', chirimia: 'clarinete', granfinal: 'clarinete', amazonica: 'guitarra_electrica', calipso: 'tambor_metalico',
  villancico: 'flauta', sonsureno: 'quena', vallenato: 'acordeon', macabro: 'clarinete',
};
const VOICES = {
  second: 'clarinete', harp: 'arpa', fanfare: 'bombardino', steel: 'tambor_metalico', gaita: 'gaita', guitar: 'guitarra',
  tiple: 'tiple', cuatro: 'cuatro', keys: 'teclado', guacharaca: 'guacharaca', llamador: 'llamador', tambora: 'tambora',
  alegre: 'tambor_alegre', chucho: 'chucho', maracas: 'maracas', pandereta: 'pandereta', bombo: 'bombo', caja: 'caja',
  chords: 'acordeon', charango: 'charango', carrasca: 'carrasca', snare: 'redoblante', cymbal: 'platillos',
  manguareLow: 'manguare', manguareHigh: 'manguare', manguareRoll: 'manguare', bongoHigh: 'bongo', bongoLow: 'bongo',
  pizz: 'pizzicato', bassoon: 'fagot', bells: 'celesta', timpani: 'timbales',
};

// The instrument of a voice (compose.js `buf.voice`) in a piece of that style.
export function instrumentOf(style = 'bambuco', voice) {
  if (voice === 'melody') return MELODY[style] ?? 'bandola';
  if (voice === 'bass') return style === 'chirimia' || style === 'granfinal' ? 'bombardino' : style === 'macabro' ? 'contrabajo' : 'bajo';
  return VOICES[voice] ?? null;
}

// The instruments switched off in the settings, as a set of ids.
export const mutedOf = (settings) => new Set(Object.entries(settings?.instruments ?? {}).filter(([, on]) => on === false).map(([id]) => id));
