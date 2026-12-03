// The 3D proof of concept as one script (development only): bundles src/poc3d/main.js with three.js and the game's
// simulation, for the progress page that shows it outside the game.
//   node tools/poc3d-build.mjs <out.js>
import { build } from 'esbuild';

await build({
  entryPoints: [new URL('../src/poc3d/main.js', import.meta.url).pathname],
  outfile: process.argv[2] ?? 'poc3d.js',
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  legalComments: 'none',
  // The game's translations are not needed: only `tk` (identity) is imported from i18n.
  plugins: [{ name: 'no-i18n', setup: (b) => {
    b.onResolve({ filter: /i18n\/index\.js$/ }, () => ({ path: 'tk', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: "export const LANG = 'es'; export const tk = (s) => s; export const t = (s, v = {}) => s.replace(/\\{(\\w+)\\}/g, (m, k) => (k in v ? v[k] : m));" }));
  } }],
});
