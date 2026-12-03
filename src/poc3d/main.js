// The 3D view outside the game (v7.0.0, development): the game's own 3D map (render3d/View3D.js) on a Finca with its
// stations built, run by the game's own World and Game, with speeds, a clock line and a station panel. It is what
// the progress page shows (bundled with tools/poc3d-build.mjs). See docs/plan-3d.md.
import { createGameState } from '../sim/state.js';
import { World } from '../core/World.js';
import { Game } from '../core/Game.js';
import { ZONES_BY_ID } from '../data/zones/index.js';
import { STATIONS_BY_ID } from '../data/stations.js';
import { createStationState } from '../sim/production.js';
import { clockOf, seasonOf } from '../sim/calendar.js';
import { View3D } from '../render3d/View3D.js';

// A Finca with its stations built (all but the packer and the compost), mid-game levels, in the morning.
const root = createGameState(Date.now());
const region = root.regions.cafetero;
for (const id of ['farm', 'wetmill', 'dryer', 'huller', 'roaster', 'grinder']) {
  region.stations[id] ??= createStationState();
  region.stations[id].level = 25;
  region.stations[id].transport.level = 15;
}
region.zones.finca.dispatch.level = 20;
region.coins = 5000;
root.playTime = 2.2 * 60;
const world = new World(root);
const game = new Game(region);

const host = document.getElementById('view');
const view = new View3D(host, game, ZONES_BY_ID.finca);
const panel = document.getElementById('panel');
let selected = null;
view.onSelect = (id) => {
  selected = id;
  view.select(id);
};
view.onBackground = () => {
  selected = null;
  view.select(null);
};
const edge = document.getElementById('edge');
view.cam.edgeScroll = edge.checked;
edge.addEventListener('change', () => (view.cam.edgeScroll = edge.checked));
document.getElementById('shadows').addEventListener('change', (e) => {
  view.renderer.shadowMap.enabled = e.target.checked;
  view.scene.traverse((o) => o.material && (o.material.needsUpdate = true));
});
let speed = 1;
for (const b of document.querySelectorAll('[data-speed]')) {
  b.addEventListener('click', () => {
    speed = Number(b.dataset.speed);
    for (const x of document.querySelectorAll('[data-speed]')) x.classList.toggle('on', x === b);
  });
}
new ResizeObserver(() => view.resize()).observe(host);

const hud = document.getElementById('hud');
let last = performance.now();
let frames = 0;
let fpsAt = last;
let fps = 0;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  world.timeScale = game.timeScale = speed;
  world.update(dt);
  game.update(dt);
  view.update(dt);
  panel.hidden = !selected;
  if (selected) {
    const st = region.stations[selected];
    const def = STATIONS_BY_ID[selected];
    const out = def ? Object.keys(def.out ?? {})[0] : null;
    panel.innerHTML = `<b>${selected === 'dispatch' ? '🚙 Bodega' : def.name}</b><br>${
      selected === 'dispatch' ? `Willys nivel ${region.zones.finca.dispatch.level}` : st ? `Nivel ${st.level} · ${Math.floor(region.stats.produced[out] ?? 0).toLocaleString('es-CO')} producidos` : 'Sin construir'
    }`;
  }
  frames++;
  if (now - fpsAt > 1000) {
    fps = Math.round((frames * 1000) / (now - fpsAt));
    frames = 0;
    fpsAt = now;
  }
  const h = view.dayNight.hour;
  const hh = Math.floor(h);
  hud.textContent = `${String(hh).padStart(2, '0')}:${String(Math.floor((h - hh) * 60)).padStart(2, '0')} · ${seasonOf(clockOf(region)).name} · 💰 ${Math.floor(region.coins).toLocaleString('es-CO')} · 🐴 ${view.mules.size} · ${fps} fps`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__poc3d = { root, region, view, select: (id) => view.onSelect(id) };
