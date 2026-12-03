// The game as it stands in development, as a page to try it without publishing (v7.0.0): builds it with vite into
// a folder and rewrites its index.html as an artifact page (its <head> scripts and styles kept, the document wrapper
// left to the viewer), with the developer options shown from the start.
//   node tools/dev-artifact.mjs <folder>
// Then publish <folder>/index.html with the rest of <folder> as its files.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const out = process.argv[2];
if (!out) throw new Error('usage: node tools/dev-artifact.mjs <folder>');
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
execFileSync('npx', ['vite', 'build', '--outDir', out, '--emptyOutDir'], { stdio: 'inherit', cwd: new URL('..', import.meta.url).pathname });

const html = readFileSync(join(out, 'index.html'), 'utf8');
const head = html.slice(html.indexOf('<head>') + 6, html.indexOf('</head>'));
const body = html.slice(html.indexOf('<body>') + 6, html.lastIndexOf('</body>'));
// From the head: the game's script and stylesheet (the viewer brings charset and viewport).
const keep = head.match(/<script type="module"[^>]*><\/script>|<link rel="stylesheet"[^>]*>|<link rel="modulepreload"[^>]*>/g) ?? [];
const page = `<title>Mi Tierrita en desarrollo</title>
<!-- The game from the development branch, v${pkg.version} (${commit}); built by tools/dev-artifact.mjs. -->
<script>
  // Developer options (time scale and more) shown from the start, as on a test copy.
  try {
    const k = 'mitierrita-dev';
    const v = JSON.parse(localStorage.getItem(k) || '{}');
    if (v.visible === undefined) localStorage.setItem(k, JSON.stringify({ ...v, visible: true }));
  } catch {}
</script>
${keep.join('\n')}
${body}`;
writeFileSync(join(out, 'index.html'), page);

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else files.push(relative(out, path));
  }
};
walk(out);
console.log(JSON.stringify({ version: pkg.version, commit, files: files.filter((f) => f !== 'index.html') }));
