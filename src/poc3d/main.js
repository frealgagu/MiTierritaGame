// 3D proof of concept (v6.1 PoC, development): the Finca drawn with three.js on top of the game's own simulation,
// with a camera in the style of 0 A.D. Nothing here replaces the 2D game yet: it checks that the same state
// (stations, mules, the Willys, the country clock) can drive a 3D view, how it feels to move around, and how it runs
// on a phone. See docs/plan-3d.md.
import * as THREE from 'three';
import { createGameState } from '../sim/state.js';
import { World } from '../core/World.js';
import { Game } from '../core/Game.js';
import { ZONES_BY_ID } from '../data/zones/index.js';
import { DISPATCH, STATIONS_BY_ID } from '../data/stations.js';
import { ROAD_POS, zoneOf } from '../sim/chain.js';
import { createStationState } from '../sim/production.js';
import { jeepsOf } from '../sim/dispatch.js';
import { clockOf, hourOf, seasonOf } from '../sim/calendar.js';
import { pointAt, pointAtDistance } from '../core/path.js';
import { createRng } from '../core/rng.js';
import { buildTileMap } from '../render/tileMap.js';
import { RtsCamera } from './RtsCamera.js';
import { MATS, coffeeField, emptyPlot, jeepModel, muleModel, stationModel, trees, warehouseModel } from './models.js';

const ZONE = ZONES_BY_ID.finca;
const N = ZONE.size;

// --- The game: a Finca with its stations built, run by the game's own World and Game ---
const root = createGameState(Date.now());
const region = root.regions.cafetero;
const built = new Set(['farm', 'wetmill', 'dryer', 'huller', 'roaster', 'grinder']);
for (const id of built) {
  region.stations[id] ??= createStationState();
  region.stations[id].level = 25;
  region.stations[id].transport.level = 15;
}
region.zones.finca.dispatch.level = 20;
region.coins = 5000;
root.playTime = 2.2 * 60; // the morning of the first day
const world = new World(root);
const game = new Game(region);

// --- Renderer, scene, light ---
const host = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
host.append(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xbfd8e8, 40, 90);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 300);
const hemi = new THREE.HemisphereLight(0xdfefff, 0x5a4a32, 0.9);
const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 90 });
sun.shadow.bias = -0.0006;
sun.target.position.set(N / 2, 0, N / 2);
scene.add(hemi, sun, sun.target);

// --- The ground: the zone's tile map as a gently rolling terrain, flat where something stands ---
const tiles = buildTileMap(ZONE);
const rng = createRng(ZONE.seed);
const COLORS = { grass: 0x6fa548, road: 0xb08a5a, farm: 0x5d7f3a, plot: 0x8f7a55, building: 0xa89a80 };
const flat = (x, z) => tiles[x]?.[z] && tiles[x][z] !== 'grass';
const heightAt = (x, z) => {
  const near = [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([dx, dz]) => flat(Math.floor(x) + dx, Math.floor(z) + dz));
  if (near) return 0;
  return (Math.sin(x * 0.55 + 1.3) + Math.cos(z * 0.47 + 0.4) + 2) * 0.07;
};
{
  const geo = new THREE.BufferGeometry();
  const pos = [];
  const col = [];
  const c = new THREE.Color();
  for (let x = 0; x < N; x++) {
    for (let z = 0; z < N; z++) {
      c.setHex(COLORS[tiles[x][z]] ?? COLORS.grass);
      const k = 0.94 + rng() * 0.12;
      const corners = [[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]].map(([a, b]) => [a, heightAt(a, b), b]);
      for (const i of [0, 2, 1, 0, 3, 2]) {
        pos.push(...corners[i]);
        col.push(c.r * k, c.g * k, c.b * k);
      }
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  ground.receiveShadow = true;
  scene.add(ground);
  // The diorama's earth sides, like the 2D map's cliff.
  const base = new THREE.Mesh(new THREE.BoxGeometry(N, 2.5, N), new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 1 }));
  base.position.set(N / 2, -1.26, N / 2);
  base.receiveShadow = true;
  scene.add(base);
  // Far mountains around (the Andes of the 2D background).
  const hills = new THREE.Group();
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const r = 52 + rng() * 14;
    const h = 7 + rng() * 9;
    const m = new THREE.Mesh(new THREE.ConeGeometry(8 + rng() * 6, h, 6), new THREE.MeshStandardMaterial({ color: 0x6f8f78, roughness: 1, flatShading: true }));
    m.position.set(N / 2 + Math.cos(a) * r, h / 2 - 3, N / 2 + Math.sin(a) * r);
    hills.add(m);
  }
  scene.add(hills);
}

// --- Stations, the coffee field, the warehouse, trees ---
const pickable = []; // meshes that select a station
const stationViews = {};
function addStation(id, model, x, z, w, d) {
  model.position.x += x;
  model.position.z += z;
  model.traverse((o) => {
    if (o.isMesh) {
      o.userData.station = id;
      pickable.push(o);
    }
  });
  scene.add(model);
  stationViews[id] = { model, center: new THREE.Vector3(x + w / 2, 0, z + d / 2) };
}
const field = coffeeField(ZONE.farm.w, ZONE.farm.h, rng);
addStation('farm', field, ZONE.farm.x, ZONE.farm.y, ZONE.farm.w, ZONE.farm.h);
for (const p of ZONE.plots) addStation(p.stationId, built.has(p.stationId) ? stationModel(p.stationId) : emptyPlot(), p.x, p.y, 3, 3);
const wh = ZONE.warehouse;
addStation('dispatch', warehouseModel(wh.w, wh.h), wh.x, wh.y, wh.w, wh.h);
{
  const spots = [];
  const clear = (x, z) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (flat(x + a, z + b)) return false; return true; };
  for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) if (tiles[x][z] === 'grass' && clear(x, z) && rng() < 0.11) spots.push([x + 0.3 + rng() * 0.4, z + 0.3 + rng() * 0.4]);
  scene.add(trees(spots, rng));
}

// --- Labels: HTML over the 3D view, with each station's name and level ---
const labels = document.getElementById('labels');
for (const [id, v] of Object.entries(stationViews)) {
  const el = document.createElement('div');
  el.className = 'tag';
  labels.append(el);
  v.label = el;
  v.labelY = id === 'farm' ? 1.2 : 2.6;
}
const nameOf = (id) => (id === 'dispatch' ? 'Bodega' : STATIONS_BY_ID[id].name);
// The game's own icons live in its icon font (private-use characters): an emoji stands in for them here.
const iconOf = (id) => (/^[\uE000-\uF8FF]/.test(STATIONS_BY_ID[id]?.icon ?? '') || !STATIONS_BY_ID[id]?.icon ? '☕' : STATIONS_BY_ID[id].icon);

// --- Moving things: mules from the simulation's trips, the Willys from its dispatch ---
const mules = new Map();
const jeep = jeepModel();
scene.add(jeep);
const pos = ROAD_POS.finca;
function syncMules(t) {
  const alive = new Set();
  for (const m of region.mules) {
    if (zoneOf(m.from) !== 'finca' || pos[m.from] === undefined || pos[m.to] === undefined) continue;
    alive.add(m.id);
    let view = mules.get(m.id);
    if (!view) {
      view = muleModel();
      mules.set(m.id, view);
      scene.add(view);
    }
    const a = pos[m.from];
    const b = pos[m.to];
    const f = Math.min(m.t / m.duration, 1);
    const going = m.phase === 'go';
    const p = pointAtDistance(ZONE.muleRoad, going ? a + (b - a) * f : b + (a - b) * f);
    const dir = going === b > a ? 1 : -1;
    view.position.set(p.gx, 0, p.gy);
    view.rotation.y = -Math.atan2(p.dy * dir, p.dx * dir);
    view.userData.sacks.visible = going;
    view.position.y = Math.abs(Math.sin(t * 9 + m.id)) * 0.03;
  }
  for (const [id, view] of mules) if (!alive.has(id)) {
    scene.remove(view);
    mules.delete(id);
  }
  const j = jeepsOf(region, 'finca')[0];
  if (j) {
    const half = DISPATCH.tripTime / 2;
    let f = 0;
    let back = false;
    if (j.phase === 'out') f = j.t / half;
    else if (j.phase === 'back') {
      f = 1 - j.t / half;
      back = true;
    }
    const e = f * f * (3 - 2 * f);
    const p = pointAt(ZONE.jeepRoad, e);
    jeep.position.set(p.gx, 0, p.gy);
    jeep.rotation.y = -Math.atan2(back ? -p.dy : p.dy, back ? -p.dx : p.dx);
  }
}

// --- Smoke from the roaster's chimney ---
const puffs = [];
const puffGeo = new THREE.IcosahedronGeometry(0.18, 0);
function smoke(dt) {
  const v = stationViews.roaster;
  const from = v?.model.userData.smokeFrom;
  if (from && Math.random() < dt * 4) {
    const p = new THREE.Mesh(puffGeo, MATS.smoke.clone());
    p.position.copy(from).add(v.model.position).add(new THREE.Vector3(1.5, 0, 1.5));
    p.userData.life = 2.5;
    scene.add(p);
    puffs.push(p);
  }
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i];
    p.userData.life -= dt;
    p.position.y += dt * 0.6;
    p.position.x += dt * 0.2;
    p.scale.multiplyScalar(1 + dt * 0.5);
    p.material.opacity = Math.max(0, p.userData.life / 2.5) * 0.5;
    if (p.userData.life <= 0) {
      scene.remove(p);
      puffs.splice(i, 1);
    }
  }
}

// --- Day and night from the country clock: the sun goes round, the sky and the windows follow ---
const sky = new THREE.Color();
const DAY = new THREE.Color(0xa9d3ee);
const DUSK = new THREE.Color(0xf2a86b);
const NIGHT = new THREE.Color(0x0f1a33);
function light() {
  const h = hourOf(clockOf(region));
  const a = ((h - 6) / 24) * Math.PI * 2; // 6:00 sunrise, 12:00 overhead, 18:00 sunset
  const up = Math.sin(a);
  sun.position.set(N / 2 + Math.cos(a) * 30, Math.max(up, 0.05) * 30 + 2, N / 2 + 12);
  const day = THREE.MathUtils.smoothstep(up, -0.1, 0.25);
  const dusk = Math.max(0, 1 - Math.abs(up) * 4) * (up > -0.15 ? 1 : 0);
  sky.copy(NIGHT).lerp(DAY, day).lerp(DUSK, dusk * 0.5);
  scene.background = sky;
  scene.fog.color.copy(sky);
  sun.intensity = 2.4 * day;
  sun.color.setHex(dusk > 0.3 ? 0xffc48a : 0xfff1d6);
  hemi.intensity = 0.25 + 0.75 * day;
  MATS.window.emissive.setHex(day < 0.5 ? 0xffc864 : 0x000000);
  MATS.window.emissiveIntensity = 1 - day;
  return h;
}

// --- Picking a station ---
const panel = document.getElementById('panel');
let selected = null;
const ray = new THREE.Raycaster();
renderer.domElement.addEventListener('pointerup', (e) => {
  if (cam.dragged > 6) return;
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const hit = ray.intersectObjects(pickable, false)[0];
  select(hit?.object.userData.station ?? null);
});
function select(id) {
  selected = id;
  for (const [sid, v] of Object.entries(stationViews)) v.label.classList.toggle('on', sid === id);
  panel.hidden = !id;
  if (id) cam.goal.target.copy(stationViews[id].center);
}
function updatePanel() {
  if (!selected) return;
  const st = region.stations[selected];
  const def = STATIONS_BY_ID[selected];
  const out = def ? Object.keys(def.out ?? {})[0] : null;
  panel.innerHTML = `<b>${selected === 'dispatch' ? '🚙' : iconOf(selected)} ${nameOf(selected)}</b><br>${
    selected === 'dispatch'
      ? `Willys nivel ${region.zones.finca.dispatch.level}`
      : st
        ? `Nivel ${st.level} · ${Math.floor(region.stats.produced[out] ?? 0).toLocaleString('es-CO')} producidos`
        : 'Sin construir'
  }`;
}

// --- The loop ---
const cam = new RtsCamera(camera, renderer.domElement, { bounds: { minX: -2, maxX: N + 2, minZ: -2, maxZ: N + 2 }, target: new THREE.Vector3(N / 2, 0, N / 2), distance: host.clientWidth < host.clientHeight ? 40 : 26, yaw: Math.PI / 4, pitch: 0.82 });
let speed = 1;
for (const b of document.querySelectorAll('[data-speed]')) b.addEventListener('click', () => {
  speed = Number(b.dataset.speed);
  for (const x of document.querySelectorAll('[data-speed]')) x.classList.toggle('on', x === b);
});
cam.edgeScroll = document.getElementById('edge').checked;
document.getElementById('edge').addEventListener('change', (e) => (cam.edgeScroll = e.target.checked));
document.getElementById('shadows').addEventListener('change', (e) => {
  renderer.shadowMap.enabled = e.target.checked;
  scene.traverse((o) => o.material && (o.material.needsUpdate = true));
});
const hud = document.getElementById('hud');
function resize() {
  const w = host.clientWidth;
  const h = host.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(host);
resize();
let last = performance.now();
let time = 0;
let frames = 0;
let fpsAt = last;
let fps = 0;
const v3 = new THREE.Vector3();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  time += dt;
  world.timeScale = game.timeScale = speed;
  world.update(dt);
  game.update(dt);
  cam.update(dt);
  syncMules(time);
  smoke(dt);
  const h = light();
  if (stationViews.grinder?.model.userData.wheel) stationViews.grinder.model.userData.wheel.rotation.x += dt * 1.5;
  // Labels follow their station on screen.
  const W = host.clientWidth;
  const H = host.clientHeight;
  for (const [id, v] of Object.entries(stationViews)) {
    v3.copy(v.center).setY(v.labelY).project(camera);
    const behind = v3.z > 1;
    v.label.style.display = behind ? 'none' : '';
    v.label.style.transform = `translate(-50%, -50%) translate(${((v3.x + 1) / 2) * W}px, ${((1 - v3.y) / 2) * H}px)`;
    const st = region.stations[id];
    v.label.textContent = id === 'dispatch' ? '🚙 Bodega' : `${iconOf(id)} ${nameOf(id)}${st ? ` · Nv ${st.level}` : ''}`;
  }
  updatePanel();
  frames++;
  if (now - fpsAt > 1000) {
    fps = Math.round((frames * 1000) / (now - fpsAt));
    frames = 0;
    fpsAt = now;
  }
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  hud.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${seasonOf(clockOf(region)).name} · 💰 ${Math.floor(region.coins).toLocaleString('es-CO')} · 🐴 ${mules.size} · ${fps} fps`;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__poc3d = { root, region, cam, select };
