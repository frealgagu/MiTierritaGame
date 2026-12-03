// The map in 3D (v7.0.0, phase 1 of docs/plan-3d.md): any zone drawn with three.js from its tile map, its stations
// from the low-poly kit (render3d/models.js), mules and Willys from the simulation, day and night from the clock,
// and an RTS camera (render3d/RtsCamera.js). It offers what main.js uses from the 2D Scene (render/Scene.js):
// onSelect / onBackground / onTalk, `stations`, select, setGuide, update, resize, destroy and `dayNight.hour`.
// The page's HTML interface stays on top of it as it is.
import * as THREE from 'three';
import { DISPATCH, STATIONS_BY_ID } from '../data/stations.js';
import { EVENTS_BY_ID } from '../data/events.js';
import { ROAD_POS, zoneOf } from '../sim/chain.js';
import { jeepsOf } from '../sim/dispatch.js';
import { clockOf, hourOf } from '../sim/calendar.js';
import { pathLength, pointAt, pointAtDistance } from '../core/path.js';
import { createRng } from '../core/rng.js';
import { buildTileMap } from '../render/tileMap.js';
import { ICON_FONT } from '../data/icons.js';
import { t } from '../i18n/index.js';
import { RtsCamera } from './RtsCamera.js';
import { EventArt3D } from './eventArt.js';
import { Belts3D } from './belts.js';
import { buildOutskirts } from './outskirts.js';
import { reliefDecor } from './relief.js';
import { groundOf } from './ground.js';
import { layoutLabels } from './labelLayout.js';
import { BeltPlan } from '../render/beltPlan.js';
import { Sky, WATER_TIME, waterMaterial } from './sky.js';
import { MATS, box, coffeeField, emptyPlot, house, jeepModel, muleModel, warehouseModel } from './models.js';
import { buildingModel } from './buildings.js';
import { bake } from './bake.js';
import { FiestaDecor3D, Rain, Sea, Wanderers, Workers, busModel, chivaModel, personModel, placeOn, rainAt, signModel } from './movers.js';
import { ROUTES } from '../data/routes.js';
import { REGIONS_BY_ID, REGION_OF_ZONE } from '../data/regions.js';
import { routeActive, routeCapacity, tripTimeOf } from '../sim/routes.js';
import { hasBelt } from '../sim/rules.js';
import { decorOn, today } from '../sim/fiestas.js';
import { KEEPER_SPOT, ZONE_SIGN } from '../render/tileMap.js';
import { statusIcon } from '../render/status.js';
import { BULB, plants } from './nature.js';
import { decorSpots, fieldModel, herdOf, themeOf } from './themes.js';

const EVENT_DAYTIME = 40; // like the 2D map: event boards stay at 10:00 on day one
const COLORS = { grass: 0x6fa548, road: 0xb08a5a, farm: 0x5d7f3a, plot: 0x8f7a55, building: 0xa89a80, plaza: 0xc9b99a, busway: 0x9a9a92, sea: 0x3f86b0, beach: 0xe3d3a0, rocks: 0x8d8a82 };
// The game's own bar, buttons and messages, which labels keep out from under (render3d/labelLayout.js).
const HUD_IDS = ['hud', 'bottleneck', 'side', 'tracker', 'event-bar', 'legacy-chip', 'toast'];
const LABEL_Y = { farm: 1.2, station: 2.6, plot: 0.8, dispatch: 2.8 };

// (Phase 6) Quality levels: pixel ratio, shadows and their size, rain drops. «Automática» starts at medium on phones
// and high elsewhere, goes down when the frame rate stays low and back up when it stays high for a while.
export const QUALITY = [
  { name: 'low', pixelRatio: 1, shadows: false, shadowSize: 512, drops: 250 },
  { name: 'medium', pixelRatio: 1.5, shadows: true, shadowSize: 1024, drops: 500 },
  { name: 'high', pixelRatio: 2, shadows: true, shadowSize: 2048, drops: 900 },
];
const LEVEL_OF = { low: 0, medium: 1, high: 2 };
const phone = () => typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
let level = null; // the automatic level, kept between zones

// One WebGL renderer for the whole game: zones come and go, the context stays.
let shared = null;
function rendererFor(host) {
  if (!shared) {
    shared = new THREE.WebGLRenderer({ antialias: true });
    shared.setPixelRatio(Math.min(devicePixelRatio, 2));
    shared.shadowMap.enabled = true;
    shared.shadowMap.type = THREE.PCFSoftShadowMap;
    shared.outputColorSpace = THREE.SRGBColorSpace;
    shared.domElement.className = 'view3d';
  }
  host.prepend(shared.domElement);
  return shared;
}

// The game's own icons live in its icon font (private-use characters): in the game the labels use that font; where
// it is missing (the progress page), an emoji stands in for them.
const iconFont = () => typeof document !== 'undefined' && Boolean(document.fonts?.check?.(`12px "${ICON_FONT}"`, '\uE000'));
const iconOf = (id) => {
  const icon = STATIONS_BY_ID[id]?.icon ?? '';
  return !icon || (/^[\uE000-\uF8FF]/.test(icon) && !iconFont()) ? '🏭' : icon;
};

export class View3D {
  constructor(host, game, zone) {
    this.host = host;
    this.game = game;
    this.zone = zone;
    this.onSelect = () => {};
    this.onBackground = () => {};
    this.onTalk = () => {};
    this.dayNight = { hour: 10 };
    this.time = 0;
    this.selected = null;
    this.guideId = null;
    const state = game.state;
    // On Bogotá's event boards only the event's stations exist (like the 2D map).
    const ev = state.event && EVENTS_BY_ID[state.event.id];
    this.plots = ev && (zone.network || zone.groups) ? zone.plots.filter((p) => ev.stations.includes(p.stationId)) : zone.plots;
    this.N = zone.size;
    this.renderer = rendererFor(host);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
    this.labels = document.createElement('div');
    this.labels.className = 'labels3d';
    host.append(this.labels);
    this.buildLight();
    this.buildGround();
    this.buildStations();
    this.mules = new Map();
    this.jeeps = [bake(jeepModel()), bake(jeepModel())];
    for (const j of this.jeeps) this.scene.add(j);
    this.buildMovers();
    this.guide = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 4), new THREE.MeshStandardMaterial({ color: 0xffc83d, emissive: 0x6b4a00 }));
    this.guide.rotation.x = Math.PI;
    this.guide.visible = false;
    this.scene.add(this.guide);
    // The camera: where it was left in this zone, else framing the whole zone.
    const N = this.N;
    const saved = this.settings()?.camera3d?.[zone.id];
    this.cam = new RtsCamera(this.camera, this.renderer.domElement, {
      bounds: { minX: -2, maxX: N + 2, minZ: -2, maxZ: N + 2 },
      target: new THREE.Vector3(saved?.x ?? N / 2, 0, saved?.z ?? N / 2),
      distance: saved?.distance ?? N * (host.clientWidth < host.clientHeight ? 1.55 : 1),
      yaw: saved?.yaw ?? Math.PI / 4,
      pitch: saved?.pitch ?? 0.82,
    });
    this.cam.limits.maxDistance = N * 1.9;
    this.cam.edgeScroll = false;
    this.ray = new THREE.Raycaster();
    this.tap = (e) => {
      if (this.cam.dragged > 8 || e.button > 0) return;
      const id = this.pickAt(e.clientX, e.clientY);
      if (id === 'keeper') this.onTalk(this.zone.id);
      else if (id) this.onSelect(id);
      else this.onBackground();
    };
    this.renderer.domElement.addEventListener('pointerup', this.tap);
    this.resize();
    this.fps = 60;
    this.slow = 0;
    this.fast = 0;
    this.applyQuality();
  }

  // The quality chosen in ⚙️ (settings.quality3d: 'auto', 'high', 'medium' or 'low').
  wantedLevel() {
    const q = this.settings()?.quality3d ?? 'auto';
    if (q !== 'auto') return LEVEL_OF[q] ?? 1;
    level ??= phone() ? 1 : 2;
    return level;
  }

  applyQuality() {
    const lv = this.wantedLevel();
    if (lv === this.level) return;
    this.level = lv;
    const q = QUALITY[lv];
    const r = this.renderer;
    r.setPixelRatio(Math.min(devicePixelRatio || 1, q.pixelRatio));
    if (r.shadowMap.enabled !== q.shadows) {
      r.shadowMap.enabled = q.shadows;
      this.scene.traverse((o) => o.material && (o.material.needsUpdate = true));
    }
    this.sun.castShadow = q.shadows;
    if (this.sun.shadow.mapSize.x !== q.shadowSize) {
      this.sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    if (this.rain) this.rain.limit = q.drops;
    this.resize();
  }

  // Automatic quality: one step down after 3 s under 38 fps, one up after 20 s over 57 fps (at most back to the start).
  watchFrameRate(dt) {
    if (dt <= 0 || (this.settings()?.quality3d ?? 'auto') !== 'auto') return;
    this.fps += (1 / dt - this.fps) * Math.min(1, dt * 2);
    this.slow = this.fps < 38 ? this.slow + dt : 0;
    this.fast = this.fps > 57 ? this.fast + dt : 0;
    if (this.slow > 3 && level > 0) {
      level--;
      this.slow = 0;
    } else if (this.fast > 20 && level < (phone() ? 1 : 2)) {
      level++;
      this.fast = 0;
    }
    this.applyQuality();
  }

  settings() {
    return (this.game.state.country ?? this.game.state).settings;
  }

  buildLight() {
    const N = this.N;
    this.scene.fog = new THREE.Fog(0xbfd8e8, N * 1.6, N * 3.6);
    this.hemi = new THREE.HemisphereLight(0xdfefff, 0x5a4a32, 0.9);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const r = N * 0.85;
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: N * 4 });
    this.sun.shadow.bias = -0.0006;
    this.sun.target.position.set(N / 2, 0, N / 2);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    // (Phase 8) The sky dome, sun and moon, stars and clouds (render3d/sky.js).
    this.skyDome = new Sky(this.scene, N, createRng(this.zone.seed + 3));
    this.sunDir = new THREE.Vector3();
  }

  // The zone's tile map as a gently rolling ground, flat wherever something stands; the earth sides; mountains.
  buildGround() {
    const N = this.N;
    const tiles = (this.tiles = buildTileMap(this.zone));
    const rng = (this.rng = createRng(this.zone.seed));
    const theme = themeOf(this.zone);
    // (v7.0.0) Hills, mountains, a canyon or a crater where the zone has them (render3d/relief.js), off level ground
    // (render3d/ground.js).
    const { relief, flat, heightAt, groundY } = groundOf(this.zone, tiles);
    this.relief = relief;
    this.groundY = groundY;
    const pos = [];
    const col = [];
    const c = new THREE.Color();
    for (let x = 0; x < N; x++) {
      for (let z = 0; z < N; z++) {
        const type = tiles[x][z];
        c.setHex(type === 'grass' ? theme.grass : type === 'farm' ? theme.soil : (COLORS[type] ?? theme.grass));
        // The hills' woods, a darker green (2D: the Eastern Hills).
        if (relief?.tint && type === 'grass') c.lerp(new THREE.Color(relief.tint), Math.min(1, relief.at(x + 0.5, z + 0.5) / 2) * 0.6);
        const k = 0.94 + rng() * 0.12;
        const y0 = type === 'sea' ? -0.12 : null;
        const corners = [[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]].map(([a, b]) => [a, y0 ?? heightAt(a, b), b]);
        for (const i of [0, 2, 1, 0, 3, 2]) {
          pos.push(...corners[i]);
          col.push(c.r * k, c.g * k, c.b * k);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    this.ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);
    // The island's sandy foot, under the sea; any other zone's ground goes on beyond its edge to the mountains
    // (render3d/outskirts.js), with no square platform.
    const outskirts = this.zone.island ? null : buildOutskirts(this.zone, tiles, heightAt, createRng(this.zone.seed + 5), relief);
    if (outskirts) this.scene.add(outskirts.group);
    if (relief && outskirts) {
      this.reliefDecor = reliefDecor(relief, (x, z) => (x >= 0 && z >= 0 && x <= N && z <= N ? groundY(x, z) : outskirts.surfaceY(x, z)), N);
      this.scene.add(this.reliefDecor.group);
    }
    if (!outskirts) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(N, 2.5, N), new THREE.MeshStandardMaterial({ color: 0xe3d3a0, roughness: 1 }));
      base.position.set(N / 2, -1.26, N / 2);
      this.scene.add(base);
    }
    // The sea around the island, and beyond the edge of the coast's zones (Cartagena, Buenaventura).
    if (this.zone.island || this.zone.sea || this.zone.walls?.sea) {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(N * 8, N * 8, 160, 160), waterMaterial(this.zone.island ? 0x2fa6bd : 0x3a86a8, { amp: 0.1, scale: 0.7, up: 'z' }));
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(N / 2, -0.3, N / 2);
      sea.receiveShadow = true;
      this.scene.add(sea);
    }
    const hills = new THREE.Group();
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x6f8f78, roughness: 1, flatShading: true });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const r = N * 2 + rng() * N * 0.5;
      const h = 7 + rng() * 9;
      const radius = 8 + rng() * 6;
      const x = N / 2 + Math.cos(a) * r;
      const z = N / 2 + Math.sin(a) * r;
      // On the coast, no mountains out at sea; elsewhere they stand on the rising land.
      if (outskirts?.coast && (x < N * 0.1 || z < N * 0.1)) continue;
      const m = new THREE.Mesh(new THREE.ConeGeometry(radius, h, 6), hillMat);
      m.position.set(x, h / 2 + (outskirts ? outskirts.heightOf(x, z) - 1.5 : -3), z);
      hills.add(m);
    }
    this.scene.add(bake(hills));
    const clear = (x, z) => {
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (flat(x + a, z + b)) return false;
      return true;
    };
    // What grows (and stands) on open ground, by the zone's theme (render3d/themes.js).
    const { plants: kinds, houses } = decorSpots(this.zone, tiles, rng, clear);
    // Each standing on the ground where it is (it rises on the hills).
    const onGround = (spots) => spots.filter(([x, z]) => !relief || relief.clear(x, z)).map(([x, z, sc, turn]) => [x, z, sc, turn, groundY(x, z)]);
    for (const [kind, { spots, options }] of Object.entries(kinds)) this.scene.add(plants(kind, onGround(spots), options));
    const TRIMS = [0x2e6fa8, 0xd9a21b, 0x3f8f4f, 0xb8322a, 0x7b3fa0, 0x1f7a7a];
    const byTrim = {};
    for (const h of houses) (byTrim[h.brick ? 'block' : TRIMS[Math.floor(rng() * TRIMS.length)]] ??= []).push([h.x, h.z, 0.75 + rng() * 0.25, h.turn]);
    for (const [trim, spots] of Object.entries(byTrim)) this.scene.add(trim === 'block' ? plants('block', onGround(spots)) : plants('cottage', onGround(spots), { trim: Number(trim) }));
    if (this.zone.plaza) this.buildPlaza();
  }

  // Vélez's plaza (v3.29 in 2D): a single-tower church, a fountain, lamps and the whitewashed houses around it.
  buildPlaza() {
    const pz = this.zone.plaza;
    const church = new THREE.Group();
    church.add(house(2.4, 1.6, 1.6, 0xd9c9a8, { windows: 2 }));
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3, 0.8), MATS.wall);
    tower.position.set(-1.1, 1.5, 0.5);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.8, 4), MATS.roof);
    cap.position.set(-1.1, 3.4, 0.5);
    cap.rotation.y = Math.PI / 4;
    church.add(tower, cap);
    church.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
    church.position.set(pz.x + 2, 0, pz.y + 1.2);
    this.scene.add(church);
    this.scene.add(plants('lamp', [[pz.x + 3.8, pz.y + 2.6], [pz.x + 0.2, pz.y + 2.9], [pz.x + 1.9, pz.y + 3.85]]));
    this.scene.add(plants('cottage', pz.houses.map(([x, z], k) => [x + 0.5, z + 0.5, 0.8, k % 2 ? Math.PI / 2 : 0]), { trim: 0x2e6fa8 }));
  }

  buildStations() {
    this.stations = {};
    const farm = this.zone.farm;
    // The source's field by theme (render3d/themes.js); the Finca keeps its coffee with cherries.
    const field = () => (this.zone.theme === 'coffee' ? coffeeField(farm.w, farm.h, createRng(this.zone.seed + 1)) : fieldModel({ ...this.zone, farm: { ...farm, x: 0, y: 0 } }, createRng(this.zone.seed + 1), { herd: false }));
    this.addStation(farm.stationId, field, farm.x, farm.y, farm.w, farm.h, 'farm');
    for (const p of this.plots) this.addStation(p.stationId, (built) => (built ? buildingModel(p.stationId) : emptyPlot()), p.x, p.y, 3, 3, 'station');
    const wh = this.zone.warehouse;
    this.addStation('dispatch', () => warehouseModel(wh.w, wh.h), wh.x, wh.y, wh.w, wh.h, 'dispatch');
  }

  addStation(id, make, x, z, w, d, kind) {
    const label = document.createElement('button');
    label.type = 'button';
    label.className = 'tag3d';
    label.addEventListener('click', () => this.onSelect(id));
    this.labels.append(label);
    // (Phase 5) The station's status icon (stopped, a pest, full yard, short of input), shown even from far away.
    const status = document.createElement('div');
    status.className = 'status3d';
    status.hidden = true;
    this.labels.append(status);
    this.stations[id] = { make, x, z, w, d, kind, label, status, model: null, built: null, center: new THREE.Vector3(x + w / 2, 0, z + d / 2) };
    this.refresh(id);
  }

  // (Re)builds a station's model when it gets built.
  refresh(id) {
    const v = this.stations[id];
    const built = id === 'dispatch' || Boolean(this.game.state.stations[id]);
    if (v.built === built) return;
    v.built = built;
    if (v.model) this.scene.remove(v.model);
    v.model = bake(v.make(built));
    v.model.position.x += v.x;
    v.model.position.z += v.z;
    v.model.traverse((o) => o.isMesh && (o.userData.station = id));
    this.scene.add(v.model);
    this.workersDirty = true;
  }

  // (Phase 8) Who works where: one person at each built station, pacing by its door with a load; pickers or hoers in
  // the source's field (not in a pasture, a pond or the town's square).
  placeWorkers() {
    this.workersDirty = false;
    const SHIRT = [0xd7263d, 0x2e6fd1, 0xe8b90f, 0x2fa36b, 0xf4efe6, 0xc8643b, 0x8e44ad, 0x1f7a7a];
    const SKIN = [0xc68642, 0x8d5524, 0xe0ac69, 0xa86b3c];
    const spots = [];
    for (const [id, v] of Object.entries(this.stations)) {
      if (v.kind !== 'station' || !v.built) continue;
      const k = spots.length;
      spots.push({ x: v.x + 0.35, z: v.z + v.d - 0.3, turn: Math.PI / 2 + (k % 2 ? 0.4 : -0.4), shirt: SHIRT[k % SHIRT.length], skin: SKIN[k % SKIN.length], work: 'carry' });
    }
    const f = this.zone.farm;
    const crop = Array.isArray(themeOf(this.zone).field) && !herdOf(this.zone) && !['paddy', 'shallow'].includes(themeOf(this.zone).field[3]);
    if (crop) for (let k = 0; k < 3; k++) {
      const n = spots.length;
      spots.push({ x: f.x + f.w * (0.25 + k * 0.25), z: f.y + f.h * (k % 2 ? 0.35 : 0.65), turn: k * 2.1, shirt: SHIRT[n % SHIRT.length], skin: SKIN[n % SKIN.length], work: k === 1 ? 'hoe' : 'pick' });
    }
    this.workers.set(spots);
  }

  pickAt(x, y) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera);
    const models = [...Object.values(this.stations).map((v) => v.model), this.keeper, ...this.routes.map((r) => r.view)];
    const hit = this.ray.intersectObjects(models, true)[0];
    if (hit?.object.userData.keeper) return 'keeper';
    if (hit?.object.userData.route) return `route:${hit.object.userData.route}`;
    if (hit) return hit.object.userData.station;
    // Open ground inside a station's footprint picks it too (plots and fields are low).
    const p = this.cam.ground(x, y);
    if (!p) return null;
    return Object.entries(this.stations).find(([, v]) => p.x >= v.x && p.x <= v.x + v.w && p.z >= v.z && p.z <= v.z + v.d)?.[0] ?? null;
  }

  select(id) {
    this.selected = id;
    for (const [sid, v] of Object.entries(this.stations)) v.label.classList.toggle('on', sid === id);
    // Frame the station: centered, and close enough to see it (never farther than the player had it).
    if (id && this.stations[id]) {
      this.cam.goal.target.copy(this.stations[id].center);
      this.cam.goal.distance = Math.min(this.cam.goal.distance, 16);
    }
  }

  setGuide(id) {
    this.guideId = id && this.stations[id] ? id : null;
  }

  syncMovers() {
    const state = this.game.state;
    const pos = ROAD_POS[this.zone.id] ?? {};
    const alive = new Set();
    for (const m of state.mules ?? []) {
      if (zoneOf(m.from) !== this.zone.id || pos[m.from] === undefined || pos[m.to] === undefined) continue;
      // From level 50 a station sends its goods by belt: crates ride it instead (render/beltPlan.js).
      if (hasBelt(state.stations[m.from]?.transport.level ?? 0)) continue;
      alive.add(m.id);
      let view = this.mules.get(m.id);
      if (!view) {
        view = bake(muleModel());
        this.mules.set(m.id, view);
        this.scene.add(view);
      }
      const a = pos[m.from];
      const b = pos[m.to];
      const f = Math.min(m.t / m.duration, 1);
      const going = m.phase === 'go';
      const p = pointAtDistance(this.zone.muleRoad, going ? a + (b - a) * f : b + (a - b) * f);
      const dir = going === b > a ? 1 : -1;
      view.position.set(p.gx, Math.abs(Math.sin(this.time * 9 + m.id)) * 0.03, p.gy);
      view.rotation.y = -Math.atan2(p.dy * dir, p.dx * dir);
      view.userData.sacks.visible = going;
    }
    for (const [id, view] of this.mules) {
      if (alive.has(id)) continue;
      this.scene.remove(view);
      this.mules.delete(id);
    }
    // The belts, as the 2D map lays them out (lanes, product colors, the general belt, lit while carrying).
    const { belts, crates } = this.beltPlan.update(state, this.time);
    this.belts.setBelts(belts);
    this.belts.update(crates, this.time);
    this.syncRoutes();
    const jeeps = jeepsOf(state, this.zone.id);
    this.jeeps.forEach((view, k) => {
      const j = jeeps[k];
      const road = k ? this.zone.jeepRoad2 : this.zone.jeepRoad;
      view.visible = Boolean(j && road);
      if (!view.visible) return;
      const half = DISPATCH.tripTime / 2;
      let f = 0;
      let back = false;
      if (j.phase === 'out') f = j.t / half;
      else if (j.phase === 'back') {
        f = 1 - j.t / half;
        back = true;
      }
      const p = pointAt(road, f * f * (3 - 2 * f));
      view.position.set(p.gx, 0, p.gy);
      view.rotation.y = -Math.atan2(back ? -p.dy : p.dy, back ? -p.dx : p.dx);
    });
  }

  // (Phase 4) What moves besides the mules and the Willys: routes, TransMilenio, belts, animals and people, the keeper,
  // rain and the fiestas (render3d/movers.js).
  buildMovers() {
    const zone = this.zone;
    const [sx, sy] = zone.signShift ?? [0, 0];
    // The zone's sign and its keeper beside it (tap the keeper to hear them).
    // Everything here stands on the ground where it is (on the hills it rises with them).
    const at = (x, y, z) => new THREE.Vector3(x, this.groundY(x, z) + y, z);
    const sign = bake(signModel());
    sign.position.copy(at(ZONE_SIGN[0] + sx, 0, ZONE_SIGN[1] + sy));
    sign.rotation.y = Math.PI / 4;
    this.scene.add(sign);
    this.signModel = sign;
    const region = REGIONS_BY_ID[REGION_OF_ZONE[zone.id]];
    this.signLabel = document.createElement('div');
    this.signLabel.className = 'tag3d sign3d';
    this.signLabel.textContent = `${zone.icon ?? ''} ${zone.name}${region ? ` · ${region.icon} ${region.name}` : ''}`;
    this.labels.append(this.signLabel);
    // The exit sign by the road out, and the plaza's own sign (Vélez's church).
    this.signs = [];
    const woodSign = (text, x, z) => {
      const model = bake(signModel());
      model.scale.setScalar(0.7);
      model.position.copy(at(x, 0, z));
      this.scene.add(model);
      const el = document.createElement('div');
      el.className = 'tag3d sign3d';
      el.textContent = text;
      this.labels.append(el);
      this.signs.push({ el, at: at(x, 0.9, z) });
    };
    if (zone.exitSign) {
      const [ex, ez] = zone.exitSign;
      woodSign(zone.exitText ?? t('Al pueblo ➜'), jeepsOf(this.game.state, zone.id).length > 1 ? ex - 2.1 : ex, ez);
    }
    if (zone.plaza?.sign) woodSign(zone.plaza.sign.text, zone.plaza.sign.at[0], zone.plaza.sign.at[1]);
    this.keeper = bake(personModel(0x2e6fa8, 0xc68642));
    this.keeper.scale.setScalar(1.5);
    this.keeper.position.copy(at(KEEPER_SPOT[0] + sx, 0, KEEPER_SPOT[1] + sy));
    this.keeper.traverse((o) => o.isMesh && (o.userData.keeper = true));
    this.scene.add(this.keeper);
    // The routes that leave or reach this zone: their chiva or tractomula and a sign to open them.
    this.routes = ROUTES.filter((r) => zone.routes?.[r.id]).map((r) => {
      const view = bake(chivaModel(r.vehicle === 'Tractomula'));
      view.traverse((o) => o.isMesh && (o.userData.route = r.id));
      this.scene.add(view);
      const info = zone.routes[r.id];
      const label = document.createElement('button');
      label.type = 'button';
      label.className = 'tag3d route3d';
      label.textContent = `🚌 ${info.text}`;
      label.addEventListener('click', () => this.onSelect(`route:${r.id}`));
      this.labels.append(label);
      return { def: r, road: info.road, sign: at(info.sign[0], 0.9, info.sign[1]), label, outgoing: r.from === zone.id, view };
    });
    // Bogotá's routes by the road they come in on (zone.routeEntrances): from far away, one sign per road with how
    // many are running; tapping it brings the camera there.
    const byRoad = new Map();
    for (const rv of this.routes) {
      const name = zone.routeEntrances?.[rv.road[0].join(',')];
      if (name) (byRoad.get(name) ?? byRoad.set(name, []).get(name)).push(rv);
    }
    this.routeGroups = [...byRoad].filter(([, list]) => list.length > 1).map(([name, list]) => {
      const label = document.createElement('button');
      label.type = 'button';
      label.className = 'tag3d route3d';
      this.labels.append(label);
      const centre = list.reduce((sum, rv) => sum.add(rv.sign), new THREE.Vector3()).divideScalar(list.length);
      const group = { name, routes: list, label, at: centre };
      label.addEventListener('click', () => {
        this.cam.goal.target.set(centre.x, 0, centre.z);
        this.cam.goal.distance = Math.min(this.cam.goal.distance, 22);
      });
      for (const rv of list) rv.group = group;
      return group;
    });
    // Bogotá's TransMilenio: two buses per lane, back and forth.
    this.buses = (zone.transmilenio ?? []).flatMap((road, i) => [0, 0.5].map((phase) => {
      const view = bake(busModel());
      this.scene.add(view);
      return { road, len: pathLength(road), phase: phase + i * 0.17, view };
    }));
    // Belts and their crates (render3d/belts.js).
    this.beltPlan = new BeltPlan(zone, [zone.farm.stationId, ...this.plots.map((p) => p.stationId)]);
    this.belts = new Belts3D(this.scene, zone.muleRoad);
    // Animals and people: chickens and a dog by the warehouse; townspeople in the towns.
    const tiles = this.tiles;
    const walkable = (x, z) => ['grass', 'plaza', 'farm'].includes(tiles[Math.floor(x)]?.[Math.floor(z)]);
    const wh = zone.warehouse;
    const homes = [];
    if (zone.theme === 'town') for (let k = 0; k < 8; k++) homes.push({ kind: 'person', x: zone.farm.x + zone.farm.w / 2, z: zone.farm.y + zone.farm.h / 2, reach: 4 });
    else for (let k = 0; k < 4; k++) homes.push({ kind: 'chicken', x: wh.x - 1, z: wh.y + 1, reach: 2 });
    homes.push({ kind: 'dog', x: wh.x - 0.5, z: wh.y + wh.h + 0.5, reach: 3 });
    // (Phase 8) A pasture's animals graze and wander inside its field.
    const herd = herdOf(zone);
    const f = zone.farm;
    const inField = (x, z) => x > f.x + 0.4 && x < f.x + f.w - 0.4 && z > f.y + 0.4 && z < f.y + f.h - 0.4;
    const hrng = createRng(zone.seed + 9);
    if (herd) for (let k = 0; k < herd.count; k++) homes.push({ kind: herd.kind, x: f.x + 0.6 + hrng() * (f.w - 1.2), z: f.y + 0.6 + hrng() * (f.h - 1.2), reach: Math.max(f.w, f.h) / 2, inField: true });
    const walk = (x, z, h) => (h?.inField ? inField(x, z) : walkable(x, z));
    this.wanderers = new Wanderers(this.scene, homes.filter((h) => h.inField || walkable(h.x, h.z) || h.kind === 'person'), walk, createRng(zone.seed + 7), this.groundY);
    this.workers = new Workers(this.scene);
    this.placeWorkers();
    this.rain = new Rain(this.scene);
    this.sea = new Sea(this.scene, zone.sea);
    this.fiesta = new FiestaDecor3D(this.scene, this);
    // (Phase 8) What happens on an event board: the trouble, changing with each upgrade bought.
    this.eventArt = this.game.state.event && !zone.season ? new EventArt3D(this, this.game.state) : null;
  }

  syncRoutes() {
    const state = this.game.state;
    for (const rv of this.routes) {
      const r = rv.def;
      const st = state.routes?.[r.id];
      const active = Boolean(st) && routeActive(state, r.id);
      rv.active = active;
      let pos = null;
      let reverse = false;
      if (active) {
        const f = st.phase === 'idle' ? 0 : st.t / (tripTimeOf(state, r) / 2);
        if (rv.outgoing) {
          if (st.phase === 'idle') pos = 0;
          else if (st.phase === 'go' && f < 0.4) pos = f / 0.4;
          else if (st.phase === 'back' && f > 0.6) {
            pos = 1 - (f - 0.6) / 0.4;
            reverse = true;
          }
        } else if (st.phase === 'go' && f > 0.6) pos = (f - 0.6) / 0.4;
        else if (st.phase === 'back' && f < 0.4) {
          pos = 1 - f / 0.4;
          reverse = true;
        }
      }
      rv.view.visible = pos !== null;
      if (pos === null) continue;
      placeOn(rv.view, pointAt(rv.road, pos * pos * (3 - 2 * pos)), reverse);
      rv.load = st.phase === 'go' ? st.load / routeCapacity(state, r.id) : 0;
    }
    const SPEED = 2.4;
    const WAIT = 3;
    for (const b of this.buses) {
      const leg = b.len / SPEED + WAIT;
      const f = (this.time / (2 * leg) + b.phase) % 1;
      const back = f >= 0.5;
      const t = Math.min(1, ((back ? f - 0.5 : f) * 2 * leg) / (leg - WAIT));
      const e = t * t * (3 - 2 * t);
      placeOn(b.view, pointAt(b.road, back ? 1 - e : e), back);
    }
  }

  // Chimneys smoke and mill wheels turn (on built stations). (Phase 6) The puffs are one instanced mesh.
  animate(dt) {
    const MAX = 150;
    const puffs = (this.puffs ??= []);
    if (!this.puffMesh) {
      this.puffMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 0), MATS.smoke, MAX);
      this.puffMesh.frustumCulled = false;
      this.scene.add(this.puffMesh);
    }
    for (const v of Object.values(this.stations)) {
      const m = v.model;
      if (!v.built || !m) continue;
      if (m.userData.wheel) m.userData.wheel.rotation.x += dt * 1.5;
      if (m.userData.smokeFrom && puffs.length < MAX && Math.random() < dt * 2.5) puffs.push({ p: m.userData.smokeFrom.clone().add(m.position), life: 2.5 });
    }
    const mx = (this.pm4 ??= new THREE.Matrix4());
    let n = 0;
    for (let i = puffs.length - 1; i >= 0; i--) {
      const q = puffs[i];
      q.life -= dt;
      if (q.life <= 0) {
        puffs.splice(i, 1);
        continue;
      }
      q.p.y += dt * 0.6;
      q.p.x += dt * 0.2;
      const sc = (1 + (2.5 - q.life) * 0.6) * Math.min(1, q.life);
      this.puffMesh.setMatrixAt(n++, mx.compose(q.p, IDENTITY, new THREE.Vector3(sc, sc, sc)));
    }
    this.puffMesh.count = n;
    this.puffMesh.instanceMatrix.needsUpdate = true;
  }

  // Sun, sky and lit windows from the hour (the country clock; event boards at 10:00; the plaza on its own).
  light() {
    const state = this.game.state;
    const h = hourOf(this.zone.season ? state.playTime : state.event ? EVENT_DAYTIME : clockOf(state));
    this.dayNight.hour = h;
    const a = ((h - 6) / 24) * Math.PI * 2;
    const up = Math.sin(a);
    const N = this.N;
    this.sun.position.set(N / 2 + Math.cos(a) * N * 1.2, Math.max(up, 0.05) * N * 1.2 + 2, N / 2 + N * 0.45);
    const day = (this.day = THREE.MathUtils.smoothstep(up, -0.1, 0.25));
    const dusk = Math.max(0, 1 - Math.abs(up) * 4) * (up > -0.15 ? 1 : 0);
    this.dusk = dusk;
    this.sunDir.set(Math.cos(a), up, 0.35).normalize();
    const sky = (this.sky ??= new THREE.Color());
    sky.setHex(0x0f1a33).lerp(SKY_DAY, day).lerp(SKY_DUSK, dusk * 0.5);
    this.scene.background = sky;
    this.scene.fog.color.copy(sky);
    this.sun.intensity = 2.4 * day;
    this.sun.color.setHex(dusk > 0.3 ? 0xffc48a : 0xfff1d6);
    this.hemi.intensity = 0.25 + 0.75 * day;
    MATS.window.emissive.setHex(day < 0.5 ? 0xffc864 : 0x000000);
    MATS.window.emissiveIntensity = 1 - day;
    BULB.emissiveIntensity = day < 0.5 ? 1.2 : 0;
  }

  update(dt) {
    this.time += dt;
    this.watchFrameRate(dt);
    this.refreshIn = (this.refreshIn ?? 0) - dt;
    if (this.refreshIn <= 0) {
      this.refreshIn = 0.5;
      for (const id of Object.keys(this.stations)) this.refresh(id);
    }
    this.cam.update(dt);
    this.syncMovers();
    this.animate(dt);
    const state = this.game.state;
    this.wanderers.update(dt, this.day < 0.5, this.time);
    if (this.workersDirty) this.placeWorkers();
    this.workers.update(this.time, this.day < 0.45);
    this.rain.update(dt, state.event || this.zone.season ? 0 : rainAt(clockOf(state)), this.cam.now.target, 14);
    if (this.refreshIn === 0.5) this.fiesta.sync(this.zone.decor ? new Set(this.zone.decor) : decorOn(today()));
    this.fiesta.update(dt, this.day);
    this.sea.update(this.time);
    this.eventArt?.update(dt, this.time, state);
    this.reliefDecor?.update(this.time);
    this.light();
    WATER_TIME.value = this.time;
    this.skyDome.update(dt, this.camera, this.sunDir, this.day, this.dusk, this.sky);
    const g = this.guideId && this.stations[this.guideId];
    this.guide.visible = Boolean(g);
    if (g) this.guide.position.set(g.center.x, (g.kind === 'farm' ? 1.6 : 3.4) + Math.abs(Math.sin(this.time * 3)) * 0.4, g.center.z);
    this.guide.rotation.y += dt * 2;
    this.placeLabels(dt);
    this.renderer.render(this.scene, this.camera);
  }

  // The labels over the map: anchored to what they name, then laid out so they stay readable (render3d/labelLayout.js:
  // none on another, the routes' signs on screen and clear of the HUD, faded where the HUD still covers them).
  placeLabels(dt = 0) {
    const W = this.host.clientWidth;
    const H = this.host.clientHeight;
    const p = (this.v3 ??= new THREE.Vector3());
    const items = [];
    // prio: what keeps its place first (lower); pin: kept on screen and out from under the HUD.
    const put = (el, at, show, prio, pin = false) => {
      if (!show) {
        el.hidden = true;
        return;
      }
      p.copy(at).project(this.camera);
      if (p.z > 1) {
        el.hidden = true;
        return;
      }
      const x = ((p.x + 1) / 2) * W;
      const y = ((1 - p.y) / 2) * H;
      // A label far off the screen is left out (a pinned one is kept, at the edge).
      if (!pin && (x < -W * 0.5 || x > W * 1.5 || y < -H * 0.5 || y > H * 1.5)) {
        el.hidden = true;
        return;
      }
      el.hidden = false;
      items.push({ el, x, y, w: 0, h: 0, depth: p.z, prio, pin });
    };
    const setText = (el, text) => {
      if (el.textContent === text) return;
      el.textContent = text;
      el.offsetWidthCached = 0;
    };
    const near = this.cam.now.distance < 24;
    // From far away over a big zone (Bogotá's) only the selected and the guided station keep their label, and the
    // routes gather by the road they come in on, one sign each with how many are running.
    const far = this.N > 26 && this.cam.now.distance > 32;
    const state = this.game.state;
    for (const [id, v] of Object.entries(this.stations)) {
      const mine = id === this.selected || id === this.guideId;
      if (far && !mine) {
        v.label.hidden = true;
        continue;
      }
      const st = state.stations[id];
      setText(v.label, id === 'dispatch' ? `🚙 ${t('Bodega')}` : `${iconOf(id)} ${STATIONS_BY_ID[id]?.name ?? id}${st ? ` · ${st.level}` : ''}`);
      v.label.classList.toggle('locked', !v.built);
      put(v.label, (v.labelAt ??= v.center.clone()).setY(v.built || v.kind !== 'station' ? LABEL_Y[v.kind] : LABEL_Y.plot), true, mine ? 0 : 2);
    }
    put(this.signLabel, (this.signAt ??= this.signModel.position.clone().setY(this.signModel.position.y + 1.2)), near, 3);
    for (const sg of this.signs) put(sg.el, sg.at, near, 3);
    for (const rv of this.routes) put(rv.label, rv.sign, rv.active && !(far && rv.group), 4, true);
    for (const g of this.routeGroups) {
      const running = g.routes.filter((rv) => rv.active).length;
      if (far && running) setText(g.label, `🚛 ${g.name} · ${running}`);
      put(g.label, g.at, far && running > 0, 4, true);
    }
    // Sizes: measured once per text (and every few seconds, as fonts settle), all together after the writes above.
    for (const it of items) {
      if (!it.el.offsetWidthCached) {
        it.el.offsetWidthCached = it.el.offsetWidth;
        it.el.offsetHeightCached = it.el.offsetHeight;
      }
      it.w = it.el.offsetWidthCached;
      it.h = it.el.offsetHeightCached;
    }
    const layout = layoutLabels(items, { W, H, hud: this.hudRects(W, H) });
    // Each label eases to its place (no jumping as the camera moves), relative to what it names.
    const k = dt ? Math.min(1, dt * 12) : 1;
    items.forEach((it, i) => {
      const { x, y, edge, dim } = layout[i];
      const el = it.el;
      const ox = (el.layoutOff ??= [x - it.x, y - it.y]);
      if (el.layoutShown !== this.frame - 1) ox.splice(0, 2, x - it.x, y - it.y);
      ox[0] += (x - it.x - ox[0]) * k;
      ox[1] += (y - it.y - ox[1]) * k;
      el.layoutShown = this.frame;
      el.style.transform = `translate(-50%, -50%) translate(${it.x + ox[0]}px, ${it.y + ox[1]}px)`;
      el.classList.toggle('dim', dim);
      if ((el.dataset.edge ?? null) !== edge) {
        if (edge) el.dataset.edge = edge;
        else delete el.dataset.edge;
      }
    });
    this.frame = (this.frame ?? 0) + 1;
    // Status icons above the stations stay where they are (they are small), faded under the HUD.
    const hud = this.hudRects(W, H);
    for (const [id, v] of Object.entries(this.stations)) {
      const icon = v.built && id !== 'dispatch' ? statusIcon(state, id) : null;
      if (icon && v.status.textContent !== icon) v.status.textContent = icon;
      p.copy((v.statusAt ??= v.center.clone().setY(v.kind === 'farm' ? 1.9 : 3.3))).project(this.camera);
      v.status.hidden = !icon || p.z > 1;
      if (v.status.hidden) continue;
      const x = ((p.x + 1) / 2) * W;
      const y = ((1 - p.y) / 2) * H;
      v.status.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
      v.status.classList.toggle('dim', hud.some((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h));
    }
  }

  // The game's bar, buttons and messages over the map, in the map's own pixels (refreshed twice a second).
  hudRects(W, H) {
    const now = this.time;
    if (this.hud && now - this.hud.at < 0.5) return this.hud.rects;
    const host = this.host.getBoundingClientRect();
    const rects = [];
    for (const id of HUD_IDS) {
      const el = document.getElementById(id);
      if (!el || el.hidden || el.closest('[hidden]')) continue;
      const r = el.getBoundingClientRect();
      // Panels that cover most of the screen are not obstacles to work around.
      if (!r.width || !r.height || r.width * r.height > W * H * 0.6) continue;
      rects.push({ x: r.left - host.left, y: r.top - host.top, w: r.width, h: r.height });
    }
    if (!this.hud || now - (this.measuredAt ?? 0) > 3) {
      // Fonts settle: measure the labels again now and then.
      this.measuredAt = now;
      for (const el of this.labels.children) el.offsetWidthCached = 0;
    }
    this.hud = { at: now, rects };
    return rects;
  }

  resize() {
    const w = this.host.clientWidth || innerWidth;
    const h = this.host.clientHeight || innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  destroy() {
    const n = this.cam.now;
    const s = this.settings();
    if (s) (s.camera3d ??= {})[this.zone.id] = { x: +n.target.x.toFixed(2), z: +n.target.z.toFixed(2), distance: +n.distance.toFixed(2), yaw: +n.yaw.toFixed(3), pitch: +n.pitch.toFixed(3) };
    this.cam.dispose?.();
    this.renderer.domElement.removeEventListener('pointerup', this.tap);
    this.labels.remove();
    this.scene.traverse((o) => {
      if (o.isMesh || o.isInstancedMesh) o.geometry?.dispose();
    });
  }
}
const SKY_DAY = new THREE.Color(0xa9d3ee);
const IDENTITY = new THREE.Quaternion();
const SKY_DUSK = new THREE.Color(0xf2a86b);
