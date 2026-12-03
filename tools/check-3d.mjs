// Zone-by-zone check of the 3D map (v7.0.0): for every zone, on a phone-sized screen, it opens the 3D view from the
// default camera and looks at what the player sees: the stations' labels and status icons, the zone's sign, the exit
// and plaza signs and the routes' signs. It reports labels that overlap each other, that fall off the screen's edge
// or that sit unfaded under the game's own bar, buttons and messages (the HUD), stations with no label, and page
// errors. Then it selects each station (the camera frames it, as when the player taps it) and checks that the station
// and its label are in sight and clear of the HUD. (On a phone the station's panel covers most of the screen, as in
// 2D, so it is left closed.) Screenshots of each zone and a report (index.html and report.json) go to the output
// folder.
// Usage: `npx vite --port 5199` and, in another terminal,
//   node tools/check-3d.mjs <save file> [out dir] [zone,zone,...]
// The save file is an exported save (⚙️ › Exportar partida, or the editor's «Todo al máximo»), base64 or JSON;
// zones not unlocked in it are skipped. Requires Playwright (CHROMIUM can specify the browser binary); SIZE=WxH
// changes the screen (default 405x720), URL the game's address (default http://localhost:5199/).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const [saveFile, out = 'check-3d', only] = process.argv.slice(2);
if (!saveFile) {
  console.error('Usage: node tools/check-3d.mjs <save file> [out dir] [zone,zone,...]');
  process.exit(1);
}
const require = createRequire(import.meta.url);
const { chromium } = await import('playwright-core').catch(() => require('playwright'));
const [W, H] = (process.env.SIZE ?? '405x720').split('x').map(Number);
const URL = process.env.URL ?? 'http://localhost:5199/';
const raw = fs.readFileSync(saveFile, 'utf8').trim();
const saveJson = raw.startsWith('{') ? raw : decodeURIComponent(escape(Buffer.from(raw, 'base64').toString('binary')));
const { ZONE_LIST } = await import('../src/data/zones/index.js');
const save = JSON.parse(saveJson);
const unlocked = (id) => Object.values(save.regions ?? {}).some((r) => r.zones?.[id]?.unlocked);
const zones = ZONE_LIST.filter((z) => (only ? only.split(',').includes(z.id) : true));
fs.mkdirSync(out, { recursive: true });

// In the page: the labels on screen, the HUD's boxes, and what is wrong with them.
function inspect() {
  const W = innerWidth;
  const H = innerHeight;
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  };
  const visible = (el) => !el.hidden && !el.closest('[hidden]') && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
  const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const kindOf = (el) => (el.classList.contains('status3d') ? 'status' : el.classList.contains('route3d') ? 'route' : el.classList.contains('sign3d') ? 'sign' : 'station');
  const tags = [...document.querySelectorAll('.labels3d > *')].filter(visible).map((el) => ({ kind: kindOf(el), text: el.textContent.trim(), dim: el.classList.contains('dim'), ...box(el) }));
  // The HUD: what the game draws over the map (its bar, buttons, chips, messages and panels), not full-screen layers.
  const hud = [];
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('#app3d') || !visible(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    const b = box(el);
    if (b.w * b.h > W * H * 0.6) continue;
    hud.push({ id: el.id || [...el.classList].join('.') || el.tagName.toLowerCase(), ...b });
  }
  const issues = [];
  for (const t of tags) {
    const cut = t.x < 0 || t.y < 0 || t.x + t.w > W || t.y + t.h > H;
    const inside = t.x + t.w > 0 && t.y + t.h > 0 && t.x < W && t.y < H;
    if (cut && inside) issues.push({ type: 'cut', what: t.text, kind: t.kind });
    // Under the HUD and not faded (a faded label shows there is something there, on purpose).
    for (const h of hud) if (!t.dim && overlap(t, h) > t.w * t.h * 0.25) issues.push({ type: 'under-hud', what: t.text, kind: t.kind, hud: h.id });
  }
  for (let i = 0; i < tags.length; i++) {
    for (let j = i + 1; j < tags.length; j++) {
      const a = tags[i];
      const b = tags[j];
      const o = overlap(a, b);
      if (o > Math.min(a.w * a.h, b.w * b.h) * 0.25) issues.push({ type: 'overlap', what: `${a.text} ↔ ${b.text}`, kind: `${a.kind}/${b.kind}` });
    }
  }
  return { tags, hud, issues, faded: tags.filter((t) => t.dim).length };
}

// In the page: the selected station's footprint and label, projected on screen.
function framed(id) {
  const v = window.__mitierrita.scene.impl;
  const st = v.stations[id];
  const p = st.center.clone().project(v.camera);
  const label = st.label.getBoundingClientRect();
  return { center: { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight }, label: { x: label.left, y: label.top, w: label.width, h: label.height, hidden: st.label.hidden } };
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];
for (const zone of zones) {
  if (!unlocked(zone.id)) {
    report.push({ zone: zone.id, name: zone.name, skipped: 'not unlocked in this save' });
    continue;
  }
  const page = await browser.newPage({ viewport: { width: W, height: H }, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
  await page.addInitScript(([json, id]) => {
    if (sessionStorage.getItem('check3d')) return;
    sessionStorage.setItem('check3d', '1');
    localStorage.setItem('mitierrita-lang', 'es');
    const s = JSON.parse(json);
    s.savedAt = Date.now();
    s.settings.zone = id;
    s.settings.view3d = true;
    delete s.settings.camera3d;
    localStorage.setItem('mitierrita.save', JSON.stringify(s));
  }, [saveJson, zone.id]);
  await page.goto(URL);
  await page.waitForFunction(() => window.__mitierrita?.scene?.impl?.cam, null, { timeout: 120000 });
  await page.evaluate(() => {
    document.getElementById('intro').hidden = true;
    for (const m of document.querySelectorAll('.modal')) m.hidden = true;
  });
  // Toasts come and go: they are left out so each run sees the same screen.
  await page.addStyleTag({ content: '#toast, .toast { display: none !important; }' });
  await page.waitForTimeout(2500);
  const shot = `${zone.id}.png`;
  await page.screenshot({ path: path.join(out, shot) });
  const seen = await page.evaluate(inspect);
  const stationIds = await page.evaluate(() => Object.keys(window.__mitierrita.scene.impl.stations));
  // A shown label with no text (far from a big zone, only the selected station keeps its label).
  const noLabel = await page.evaluate(() => Object.entries(window.__mitierrita.scene.impl.stations).filter(([, v]) => !v.label.hidden && !v.label.textContent.trim()).map(([id]) => id));
  const issues = [...seen.issues, ...noLabel.map((id) => ({ type: 'no-label', what: id }))];
  // Select each station: framed, it and its label in sight, clear of the HUD.
  const stations = [];
  for (const id of stationIds) {
    await page.evaluate((id) => window.__mitierrita.scene.impl.select(id), id);
    await page.waitForTimeout(1600);
    const f = await page.evaluate(framed, id);
    const hud = (await page.evaluate(inspect)).hud;
    const covered = (pt) => hud.find((h) => pt.x >= h.x && pt.x <= h.x + h.w && pt.y >= h.y && pt.y <= h.y + h.h)?.id;
    const off = (pt) => pt.x < 0 || pt.y < 0 || pt.x > W || pt.y > H;
    const labelMid = { x: f.label.x + f.label.w / 2, y: f.label.y + f.label.h / 2 };
    const problem = off(f.center) ? 'station off screen' : covered(f.center) ? `station under ${covered(f.center)}` : f.label.hidden || off(labelMid) ? 'label off screen' : covered(labelMid) ? `label under ${covered(labelMid)}` : null;
    if (problem) {
      const s = `${zone.id}-${id}.png`;
      await page.screenshot({ path: path.join(out, s) });
      stations.push({ id, problem, shot: s });
      issues.push({ type: 'tap', what: id, problem });
    }
    await page.evaluate(() => window.__mitierrita.scene.impl.select(null));
  }
  report.push({ zone: zone.id, name: zone.name, shot, tags: seen.tags.length, faded: seen.faded, issues, errors: [...new Set(errors)] });
  console.log(`${zone.id}: ${issues.length} issue(s)${errors.length ? `, ${errors.length} error(s)` : ''}`);
  await page.close();
}
await browser.close();
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const rows = report.map((r) => `<section><h2>${esc(r.name)} <small>${r.zone}</small></h2>${r.skipped ? `<p>${esc(r.skipped)}</p>` : `<img src="${r.shot}" width="${W / 1.5}"><ul>${[...r.issues.map((i) => `<li class="${i.type}"><b>${i.type}</b> ${esc(i.what)}${i.hud ? ` (${esc(i.hud)})` : ''}${i.problem ? `: ${esc(i.problem)}` : ''}</li>`), ...r.errors.map((e) => `<li class="error"><b>error</b> ${esc(e)}</li>`)].join('') || '<li>OK</li>'}</ul>`}</section>`);
fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><title>3D check</title><style>body{font:14px system-ui;margin:16px}section{display:inline-block;vertical-align:top;width:${Math.round(W / 1.5) + 20}px;margin:0 12px 24px 0}h2{font-size:15px}ul{padding-left:18px}li.error,li.tap{color:#b00020}</style>${rows.join('')}`);
console.log(`Report: ${path.join(out, 'index.html')}`);
