// Music and sound effects download page (v3.71): web/musica/index.html, in the game's four
// languages (uses the language chosen in the game, falling back to browser locale). Lists outputs from
// tools/music-export.mjs and tools/sfx-export.mjs, with their duration.
//   node tools/music-page.mjs
// The combined .zip is built by the publish workflow (.github/workflows/pages.yml).
// (v6.0.0) Each piece can be heard and taken as WAV or MIDI without the instruments the visitor switches off: the
// page carries web/musica/mezcla.js (src/musica/mezcla.js, bundled here) and makes that version in the browser.
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { REGIONS } from '../src/data/regions.js';
import { FIESTAS_BY_ID } from '../src/data/fiestas.js';
import { EFFECTS } from './audio-list.mjs';
import { PUBLIC, SONGS, SPOILERS, fileOf } from './music-export.mjs';
import { INSTRUMENTS, instrumentOf } from '../src/audio/instruments.js';
import { createSong, renderBar } from '../src/audio/compose.js';
import { build } from 'esbuild';

const DIR = new URL('../web/musica/', import.meta.url).pathname;
const LANGS = ['es', 'en', 'pt', 'fr'];
const content = async (lang, part) => (lang === 'es' ? null : (await import(`../src/i18n/${lang}/content/${part}.js`)).default);
const seconds = (path) => Math.round(Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], { encoding: 'utf8' })) * 10) / 10;

const T = {
  es: {
    mix: '🎛️ Elige los instrumentos', mixNote: 'Apaga los que no quieras y escucha o descarga tu versión. Se hace en tu navegador, como en el juego: tarda unos segundos, y el WAV pesa unos 20 MB.', listen: '▶ Escuchar tu versión', stopMix: '⏹ Parar', making: '⏳ Generando…', allOn: 'Encender todos', 
    spoilers: '⚠️ Spoilers', spoilerNote: 'La música del final del juego: la zona especial y el gran final. No la abras hasta terminar el juego.', spoilerOpen: 'Mostrar la música del final', special: 'Zona especial', finale: 'Gran final', plaza: 'Plaza de las fiestas',
    title: 'Música y sonidos', lead: 'La música y los efectos de sonido de <b>Encantos de Mi Tierrita</b>, compuestos para el juego y tocados por él con instrumentos sintetizados. En <b>MP3</b> para escuchar y en <b>MIDI</b> para tocarlos o hacer arreglos.',
    midiNote: 'El MIDI trae cada instrumento en su pista, con el tempo y el compás de la pieza; suena con los instrumentos del programa que lo abra, así que no es igual al del juego.',
    music: '🎶 Música', effects: '🔔 Efectos de sonido', all: '⬇️ Descargar todo (.zip)', back: '← Volver al juego', play: 'Escuchar', stop: 'Parar',
    credit: 'Música y sonidos hechos con código por frealgagu para el juego.', effectsNote: 'Los que son notas (monedas, campanas…) también van en MIDI; los demás son ruido (fuego, viento, el Willys) y solo están en MP3.',
  },
  en: {
    mix: '🎛️ Choose the instruments', mixNote: 'Switch off the ones you don’t want, then listen to or download your version. It is made in your browser, like in the game: it takes a few seconds, and the WAV weighs about 20 MB.', listen: '▶ Listen to your version', stopMix: '⏹ Stop', making: '⏳ Making it…', allOn: 'Switch all on', 
    spoilers: '⚠️ Spoilers', spoilerNote: 'The music of the end of the game: the special zone and the grand finale. Do not open it until you finish the game.', spoilerOpen: 'Show the music of the end', special: 'Special zone', finale: 'Grand finale', plaza: 'Fiesta Square',
    title: 'Music and sounds', lead: 'The music and sound effects of <b>Encantos de Mi Tierrita</b>, composed for the game and played by it with synthesized instruments. In <b>MP3</b> to listen to and in <b>MIDI</b> to play them or make arrangements.',
    midiNote: 'Each MIDI file has every instrument on its own track, with the tempo and time signature of the piece; it plays with the instruments of the program you open it with, so it does not sound exactly like the game.',
    music: '🎶 Music', effects: '🔔 Sound effects', all: '⬇️ Download everything (.zip)', back: '← Back to the game', play: 'Play', stop: 'Stop',
    credit: 'Music and sounds made with code by frealgagu for the game.', effectsNote: 'The ones made of notes (coins, bells…) also come in MIDI; the rest are noise (fire, wind, the Willys) and are only in MP3.',
  },
  pt: {
    mix: '🎛️ Escolha os instrumentos', mixNote: 'Desligue os que não quiser e ouça ou baixe a sua versão. Ela é feita no seu navegador, como no jogo: leva alguns segundos, e o WAV pesa uns 20 MB.', listen: '▶ Ouvir a sua versão', stopMix: '⏹ Parar', making: '⏳ Gerando…', allOn: 'Ligar todos', 
    spoilers: '⚠️ Spoilers', spoilerNote: 'A música do final do jogo: a zona especial e o grande final. Não abra antes de terminar o jogo.', spoilerOpen: 'Mostrar a música do final', special: 'Zona especial', finale: 'Grande final', plaza: 'Praça das festas',
    title: 'Música e sons', lead: 'A música e os efeitos sonoros de <b>Encantos de Mi Tierrita</b>, compostos para o jogo e tocados por ele com instrumentos sintetizados. Em <b>MP3</b> para ouvir e em <b>MIDI</b> para tocar ou fazer arranjos.',
    midiNote: 'O MIDI traz cada instrumento na sua faixa, com o andamento e o compasso da peça; ele soa com os instrumentos do programa que o abrir, então não é igual ao do jogo.',
    music: '🎶 Música', effects: '🔔 Efeitos sonoros', all: '⬇️ Baixar tudo (.zip)', back: '← Voltar ao jogo', play: 'Ouvir', stop: 'Parar',
    credit: 'Música e sons feitos com código por frealgagu para o jogo.', effectsNote: 'Os que são notas (moedas, sinos…) também vêm em MIDI; os outros são ruído (fogo, vento, o Willys) e estão só em MP3.',
  },
  fr: {
    mix: '🎛️ Choisis les instruments', mixNote: 'Coupe ceux que tu ne veux pas, puis écoute ou télécharge ta version. Elle est faite dans ton navigateur, comme dans le jeu : cela prend quelques secondes, et le WAV pèse environ 20 Mo.', listen: '▶ Écouter ta version', stopMix: '⏹ Arrêter', making: '⏳ Préparation…', allOn: 'Tout rallumer', 
    spoilers: '⚠️ Spoilers', spoilerNote: 'La musique de la fin du jeu : la zone spéciale et le grand final. Ne l’ouvre pas avant d’avoir fini le jeu.', spoilerOpen: 'Afficher la musique de la fin', special: 'Zone spéciale', finale: 'Grand final', plaza: 'Place des fêtes',
    title: 'Musique et sons', lead: 'La musique et les effets sonores d’<b>Encantos de Mi Tierrita</b>, composés pour le jeu et joués par lui avec des instruments synthétisés. En <b>MP3</b> pour les écouter et en <b>MIDI</b> pour les jouer ou les arranger.',
    midiNote: 'Le MIDI contient chaque instrument sur sa piste, avec le tempo et la mesure du morceau ; il sonne avec les instruments du programme qui l’ouvre, donc pas exactement comme dans le jeu.',
    music: '🎶 Musique', effects: '🔔 Effets sonores', all: '⬇️ Tout télécharger (.zip)', back: '← Revenir au jeu', play: 'Écouter', stop: 'Arrêter',
    credit: 'Musique et sons faits avec du code par frealgagu pour le jeu.', effectsNote: 'Ceux qui sont des notes (pièces, cloches…) existent aussi en MIDI ; les autres sont du bruit (feu, vent, la Willys) et n’existent qu’en MP3.',
  },
};

// (v6.0.0) The instruments of each piece (in the game's order) and their names in each language.
const INSTRUMENT_NAMES = {};
for (const x of INSTRUMENTS) INSTRUMENT_NAMES[x.id] = { es: x.name };
for (const lang of LANGS.slice(1)) {
  const names = (await import(`../src/i18n/${lang}/ui/music.js`)).default;
  for (const x of INSTRUMENTS) INSTRUMENT_NAMES[x.id][lang] = names[x.name] ?? x.name;
}
function instrumentsOf(song) {
  const buf = createSong(song, 4000);
  buf.events = [];
  for (let i = 0; i < song.chords.length; i++) renderBar(buf, i);
  const used = new Set(buf.events.map((e) => instrumentOf(song.style, e.voice)));
  return INSTRUMENTS.filter((x) => used.has(x.id)).map((x) => x.id);
}

const songs = [];
for (const region of PUBLIC) {
  const file = fileOf(region);
  const names = {};
  const instruments = {};
  const regionName = {};
  for (const lang of LANGS) {
    const s = await content(lang, 'songs');
    const r = await content(lang, 'regions');
    names[lang] = s?.[region]?.[0] ?? SONGS[region].name;
    instruments[lang] = s?.[region]?.[1] ?? SONGS[region].instruments;
    // (v5.9) Spoilers: the special zone is not named, and the grand finale is not a region.
    // (v5.20) La plaza de las fiestas' villancicos (one per season event) are not a region either.
    regionName[lang] = region === 'granfinal' ? T[lang].finale : region === 'sanandres' ? T[lang].special : FIESTAS_BY_ID[region] ? T[lang].plaza : r?.[region] ?? REGIONS.find((x) => x.id === region).name;
  }
  // Custom game icons (from its font, in the Unicode Private Use Area) don't render here: use an emoji.
  const icon = region === 'granfinal' ? '🎉' : region === 'sanandres' ? '⭐' : FIESTAS_BY_ID[region]?.icon ?? REGIONS.find((x) => x.id === region).icon;
  songs.push({ id: region, inst: instrumentsOf(SONGS[region]), file, names, instruments, region: regionName, icon: /[\uE000-\uF8FF]/.test(icon) ? '🐜' : icon, seconds: seconds(`${DIR}${file}.mp3`), spoiler: SPOILERS.includes(region) });
}
const effects = EFFECTS.map(([file, , midi, names]) => {
  if (midi && !existsSync(`${DIR}efectos/${file}.mid`)) throw new Error(`falta efectos/${file}.mid`);
  return { file, midi, names, seconds: seconds(`${DIR}efectos/${file}.mp3`) };
});


const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Música y sonidos · Encantos de Mi Tierrita</title>
    <meta name="description" content="La música y los efectos de sonido de Encantos de Mi Tierrita, en MP3 y MIDI." />
    <link rel="icon" href="../icons/icon-192.png" />
    <!-- Generated with node tools/music-page.mjs: do not edit by hand. -->
    <style>
      :root { --ink: #3a2418; --paper: #fff8ec; --muted: #8a7462; --line: #e3d3b8; --bg: #e7eee6; --chip: #f3e6cf; --accent: #2e8b57; }
      @media (prefers-color-scheme: dark) {
        :root { --ink: #f3e6cf; --paper: #2b3a42; --muted: #b9c4c9; --line: #44555e; --bg: #22313a; --chip: #364953; --accent: #6fcf97; }
      }
      * { box-sizing: border-box; }
      body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.5 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
      main { max-width: 760px; margin: 24px auto; padding: 24px 20px 32px; background: var(--paper); border-radius: 20px; }
      @media (max-width: 800px) { main { margin: 0; border-radius: 0; padding: 20px 16px 28px; } }
      header { display: flex; align-items: center; gap: 14px; }
      header img { width: 64px; height: 64px; border-radius: 16px; flex: none; }
      h1 { font-size: 1.5rem; line-height: 1.2; margin: 0; }
      h2 { font-size: 1.2rem; margin: 30px 0 8px; }
      .langs { margin: 10px 0 0; display: flex; gap: 6px; flex-wrap: wrap; }
      .langs button { font: inherit; font-size: 0.9rem; border: 2px solid var(--line); background: none; color: inherit; border-radius: 999px; padding: 2px 10px; cursor: pointer; }
      .langs button[aria-pressed='true'] { background: var(--chip); border-color: var(--ink); }
      .note { color: var(--muted); font-size: 0.95rem; }
      .btn { display: inline-flex; align-items: center; gap: 6px; font: inherit; font-weight: 600; text-decoration: none; color: inherit; border: 2px solid var(--ink); border-radius: 12px; padding: 6px 12px; background: var(--chip); cursor: pointer; }
      .btn.main { background: var(--accent); border-color: var(--accent); color: #fff; }
      .spoiler { border: 2px dashed var(--line); border-radius: 16px; padding: 10px 14px; margin: 14px 0; }
      .spoiler summary { cursor: pointer; }
      .song { border: 2px solid var(--line); border-radius: 16px; padding: 12px 14px; margin: 10px 0; }
      .song h3 { margin: 0; font-size: 1.05rem; }
      .song p { margin: 2px 0 8px; color: var(--muted); font-size: 0.92rem; }
      .song audio { width: 100%; margin: 4px 0 8px; }
      .row { display: flex; gap: 8px; flex-wrap: wrap; }
      .fx { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 8px; margin-top: 10px; }
      .fx > div { border: 2px solid var(--line); border-radius: 14px; padding: 8px 10px; display: flex; align-items: center; gap: 8px; }
      .fx b { flex: 1; min-width: 0; font-size: 0.98rem; line-height: 1.25; }
      .fx b .note { display: block; font-weight: 400; font-size: 0.85rem; }
      .fx .btn { padding: 3px 8px; font-size: 0.85rem; border-radius: 10px; }
      .mix { margin-top: 8px; }
      .mix summary { cursor: pointer; font-weight: 600; }
      .inst { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 2px 10px; margin: 6px 0 8px; }
      .inst label { display: flex; align-items: center; gap: 6px; font-size: 0.95rem; }
      .mix .row .btn { font-size: 0.92rem; }
      footer { margin-top: 28px; border-top: 2px dashed var(--line); padding-top: 12px; display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
      a { color: inherit; }
    </style>
  </head>
  <body>
    <main>
      <header>
        <img src="../icons/icon-192.png" alt="" width="64" height="64" />
        <div><h1 data-t="title"></h1><div class="note">Encantos de Mi Tierrita</div></div>
      </header>
      <div class="langs" id="langs"></div>
      <p data-t="lead"></p>
      <p><a class="btn main" href="./encantos-de-mi-tierrita-musica.zip" download data-t="all"></a></p>
      <h2 data-t="music"></h2>
      <p class="note" data-t="midiNote"></p>
      <div id="songs"></div>
      <details class="spoiler" id="spoilers"><summary><b data-t="spoilers"></b> <span data-t="spoilerOpen"></span></summary><p class="note" data-t="spoilerNote"></p><div id="spoiler-songs"></div></details>
      <h2 data-t="effects"></h2>
      <p class="note" data-t="effectsNote"></p>
      <div class="fx" id="fx"></div>
      <footer><a href="../" data-t="back"></a><span class="note" data-t="credit"></span></footer>
    </main>
    <script src="./mezcla.js" defer></script>
    <script>
      const T = ${JSON.stringify(T)};
      const INST = ${JSON.stringify(INSTRUMENT_NAMES)};
      const MUTE = {}; // (v6.0.0) per piece: the instruments switched off
      const SONGS = ${JSON.stringify(songs)};
      const FX = ${JSON.stringify(effects)};
      const NAMES = { es: 'Español', en: 'English', pt: 'Português', fr: 'Français' };
      const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
      const short = (s) => (s < 60 ? s.toFixed(1).replace(/\\.0$/, '').replace('.', lang === 'en' ? '.' : ',') + ' s' : mmss(s));
      const saved = () => { try { return localStorage.getItem('mitierrita-lang'); } catch { return null; } };
      let lang = [saved(), ...(navigator.languages || [navigator.language])].map((l) => String(l || '').slice(0, 2).toLowerCase()).find((l) => T[l]) || 'es';
      let playing = null;
      let listening = null; // (v6.0.0) the piece whose own version is playing
      const fileName = (id, ext) => SONGS.find((s) => s.id === id).file + (MUTE[id]?.size ? '-' + [...MUTE[id]].sort().join('-') : '') + '.' + ext;
      const download = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); };
      function render() {
        const t = T[lang];
        document.documentElement.lang = lang;
        document.title = t.title + ' · Encantos de Mi Tierrita';
        for (const el of document.querySelectorAll('[data-t]')) el.innerHTML = t[el.dataset.t];
        document.getElementById('langs').innerHTML = Object.keys(T).map((l) => '<button type="button" data-lang="' + l + '" aria-pressed="' + (l === lang) + '">' + NAMES[l] + '</button>').join('');
        const card = (s) =>
          '<div class="song"><h3>' + s.icon + ' ' + s.names[lang] + '</h3><p>' + s.region[lang] + ' · ' + s.instruments[lang] + ' · ' + mmss(s.seconds) + '</p>' +
          '<audio controls preload="none" src="./' + s.file + '.mp3"></audio>' +
          '<div class="row"><a class="btn" href="./' + s.file + '.mp3" download>⬇️ MP3</a><a class="btn" href="./' + s.file + '.mid" download>🎹 MIDI</a></div>' +
          // (v6.0.0) Your version: without the instruments you switch off, made in the browser.
          '<details class="mix"' + (MUTE[s.id]?.size ? ' open' : '') + '><summary>' + t.mix + '</summary><p class="note">' + t.mixNote + '</p><div class="inst">' +
          s.inst.map((i) => '<label><input type="checkbox" data-song="' + s.id + '" data-inst="' + i + '"' + (MUTE[s.id]?.has(i) ? '' : ' checked') + ' /> ' + INST[i][lang] + '</label>').join('') + '</div>' +
          '<div class="row"><button class="btn" type="button" data-listen="' + s.id + '">' + (listening === s.id ? t.stopMix : t.listen) + '</button><button class="btn" type="button" data-wav="' + s.id + '">⬇️ WAV</button><button class="btn" type="button" data-mid="' + s.id + '">🎹 MIDI</button><button class="btn" type="button" data-all-on="' + s.id + '"' + (MUTE[s.id]?.size ? '' : ' disabled') + '>' + t.allOn + '</button></div></details></div>';
        document.getElementById('songs').innerHTML = SONGS.filter((s) => !s.spoiler).map(card).join('');
        // (v5.9) The end of the game, folded behind a spoiler warning.
        document.getElementById('spoiler-songs').innerHTML = SONGS.filter((s) => s.spoiler).map(card).join('');
        document.getElementById('spoilers').hidden = !SONGS.some((s) => s.spoiler);
        document.getElementById('fx').innerHTML = FX.map((f) =>
          '<div><button class="btn" type="button" data-play="' + f.file + '" aria-label="' + t.play + '">▶</button><b>' + f.names[lang] + ' <span class="note">' + short(f.seconds) + '</span></b>' +
          '<a class="btn" href="./efectos/' + f.file + '.mp3" download>MP3</a>' + (f.midi ? '<a class="btn" href="./efectos/' + f.file + '.mid" download>MIDI</a>' : '') + '</div>').join('');
      }
      document.addEventListener('click', (e) => {
        const l = e.target.closest('[data-lang]');
        if (l) { lang = l.dataset.lang; try { localStorage.setItem('mitierrita-lang', lang); } catch {} render(); return; }
        const listen = e.target.closest('[data-listen]');
        if (listen) {
          const id = listen.dataset.listen;
          if (playing) playing.pause();
          for (const a of document.querySelectorAll('audio')) a.pause();
          window.Mezcla.listen(id, [...(MUTE[id] ?? [])], (state) => {
            listening = state === 'stopped' ? null : id;
            for (const b of document.querySelectorAll('[data-listen]')) b.textContent = b.dataset.listen === listening ? (state === 'making' ? T[lang].making : T[lang].stopMix) : T[lang].listen;
          });
          return;
        }
        const wav = e.target.closest('[data-wav]');
        if (wav) {
          const id = wav.dataset.wav;
          const text = wav.textContent;
          wav.textContent = T[lang].making;
          wav.disabled = true;
          window.Mezcla.wav(id, [...(MUTE[id] ?? [])]).then((blob) => { download(blob, fileName(id, 'wav')); wav.textContent = text; wav.disabled = false; });
          return;
        }
        const mid = e.target.closest('[data-mid]');
        if (mid) { download(window.Mezcla.midi(mid.dataset.mid, [...(MUTE[mid.dataset.mid] ?? [])]), fileName(mid.dataset.mid, 'mid')); return; }
        const on = e.target.closest('[data-all-on]');
        if (on) { MUTE[on.dataset.allOn] = new Set(); render(); return; }
        const p = e.target.closest('[data-play]');
        if (!p) return;
        if (playing) playing.pause();
        playing = new Audio('./efectos/' + p.dataset.play + '.mp3');
        playing.play();
      });
      document.addEventListener('change', (e) => {
        const box = e.target.closest('[data-inst]');
        if (!box) return;
        const set = (MUTE[box.dataset.song] ??= new Set());
        if (box.checked) set.delete(box.dataset.inst);
        else set.add(box.dataset.inst);
        const all = document.querySelector('[data-all-on="' + box.dataset.song + '"]');
        if (all) all.disabled = !set.size;
        if (listening === box.dataset.song) window.Mezcla.stop();
      });
      // Una sola pieza a la vez.
      document.addEventListener('play', (e) => { if (listening) window.Mezcla.stop(); for (const a of document.querySelectorAll('audio')) if (a !== e.target) a.pause(); if (playing) playing.pause(); }, true);
      render();
    </script>
  </body>
</html>
`;
writeFileSync(`${DIR}index.html`, html);
// (v6.0.0) The page's mixer, without the game's translations (only `tk` is needed from i18n).
await build({
  entryPoints: [new URL('../src/musica/mezcla.js', import.meta.url).pathname],
  outfile: `${DIR}mezcla.js`,
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  legalComments: 'none',
  plugins: [{ name: 'no-i18n', setup: (b) => {
    b.onResolve({ filter: /i18n\/index\.js$/ }, () => ({ path: 'tk', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const tk = (s) => s;' }));
  } }],
});
console.log(`web/musica/index.html: ${songs.length} piezas y ${effects.length} efectos`);
