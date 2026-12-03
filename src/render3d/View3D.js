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
import { pointAt, pointAtDistance } from '../core/path.js';
import { createRng } from '../core/rng.js';
import { buildTileMap } from '../render/tileMap.js';
import { ICON_FONT } from '../data/icons.js';
import { t } from '../i18n/index.js';
import { RtsCamera } from './RtsCamera.js';
import { MATS, coffeeField, emptyPlot, house, jeepModel, muleModel, warehouseModel } from './models.js';
import { buildingModel } from './buildings.js';
import { BULB, plants } from './nature.js';
import { decorSpots, fieldModel, themeOf } from './themes.js';

const EVENT_DAYTIME = 40; // like the 2D map: event boards stay at 10:00 on day one
const COLORS = { grass: 0x6fa548, road: 0xb08a5a, farm: 0x5d7f3a, plot: 0x8f7a55, building: 0xa89a80, plaza: 0xc9b99a, busway: 0x9a9a92, sea: 0x3f86b0, beach: 0xe3d3a0, rocks: 0x8d8a82 };
const FLAT = new Set(['road', 'farm', 'plot', 'building', 'plaza', 'busway', 'beach', 'rocks', 'sea']);
const LABEL_Y = { farm: 1.2, station: 2.6, plot: 0.8, dispatch: 2.8 };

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
    this.jeeps = [jeepModel(), jeepModel()];
    for (const j of this.jeeps) this.scene.add(j);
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
      if (id) this.onSelect(id);
      else this.onBackground();
    };
    this.renderer.domElement.addEventListener('pointerup', this.tap);
    this.resize();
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
  }

  // The zone's tile map as a gently rolling ground, flat wherever something stands; the earth sides; mountains.
  buildGround() {
    const N = this.N;
    const tiles = (this.tiles = buildTileMap(this.zone));
    const rng = (this.rng = createRng(this.zone.seed));
    const theme = themeOf(this.zone);
    const flat = (x, z) => FLAT.has(tiles[x]?.[z]);
    const heightAt = (x, z) => {
      if ([[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([dx, dz]) => flat(Math.floor(x) + dx, Math.floor(z) + dz))) return 0;
      return (Math.sin(x * 0.55 + 1.3) + Math.cos(z * 0.47 + 0.4) + 2) * 0.07;
    };
    const pos = [];
    const col = [];
    const c = new THREE.Color();
    for (let x = 0; x < N; x++) {
      for (let z = 0; z < N; z++) {
        const type = tiles[x][z];
        c.setHex(type === 'grass' ? theme.grass : type === 'farm' ? theme.soil : (COLORS[type] ?? theme.grass));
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
    const base = new THREE.Mesh(new THREE.BoxGeometry(N, 2.5, N), new THREE.MeshStandardMaterial({ color: this.zone.island ? 0xe3d3a0 : 0x7a5a3a, roughness: 1 }));
    base.position.set(N / 2, -1.26, N / 2);
    this.scene.add(base);
    // The sea around the island, and beyond the edge of the coast's zones (Cartagena, Buenaventura).
    if (this.zone.island || this.zone.sea || this.zone.walls?.sea) {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(N * 8, N * 8), new THREE.MeshStandardMaterial({ color: this.zone.island ? 0x2fa6bd : 0x3a86a8, roughness: 0.2, metalness: 0.1 }));
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(N / 2, -0.3, N / 2);
      sea.receiveShadow = true;
      this.scene.add(sea);
    }
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const r = N * 2 + rng() * N * 0.5;
      const h = 7 + rng() * 9;
      const m = new THREE.Mesh(new THREE.ConeGeometry(8 + rng() * 6, h, 6), new THREE.MeshStandardMaterial({ color: 0x6f8f78, roughness: 1, flatShading: true }));
      m.position.set(N / 2 + Math.cos(a) * r, h / 2 - 3, N / 2 + Math.sin(a) * r);
      this.scene.add(m);
    }
    const clear = (x, z) => {
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (flat(x + a, z + b)) return false;
      return true;
    };
    // What grows (and stands) on open ground, by the zone's theme (render3d/themes.js).
    const { plants: kinds, houses } = decorSpots(this.zone, tiles, rng, clear);
    for (const [kind, { spots, options }] of Object.entries(kinds)) this.scene.add(plants(kind, spots, options));
    const TRIMS = [0x2e6fa8, 0xd9a21b, 0x3f8f4f, 0xb8322a, 0x7b3fa0, 0x1f7a7a];
    const byTrim = {};
    for (const h of houses) (byTrim[h.brick ? 'block' : TRIMS[Math.floor(rng() * TRIMS.length)]] ??= []).push([h.x, h.z, 0.75 + rng() * 0.25, h.turn]);
    for (const [trim, spots] of Object.entries(byTrim)) this.scene.add(trim === 'block' ? plants('block', spots) : plants('cottage', spots, { trim: Number(trim) }));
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
    const field = () => (this.zone.theme === 'coffee' ? coffeeField(farm.w, farm.h, createRng(this.zone.seed + 1)) : fieldModel({ ...this.zone, farm: { ...farm, x: 0, y: 0 } }, createRng(this.zone.seed + 1)));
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
    this.stations[id] = { make, x, z, w, d, kind, label, model: null, built: null, center: new THREE.Vector3(x + w / 2, 0, z + d / 2) };
    this.refresh(id);
  }

  // (Re)builds a station's model when it gets built.
  refresh(id) {
    const v = this.stations[id];
    const built = id === 'dispatch' || Boolean(this.game.state.stations[id]);
    if (v.built === built) return;
    v.built = built;
    if (v.model) this.scene.remove(v.model);
    v.model = v.make(built);
    v.model.position.x += v.x;
    v.model.position.z += v.z;
    v.model.traverse((o) => o.isMesh && (o.userData.station = id));
    this.scene.add(v.model);
  }

  pickAt(x, y) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera);
    const models = Object.values(this.stations).map((v) => v.model);
    const hit = this.ray.intersectObjects(models, true)[0];
    if (hit) return hit.object.userData.station;
    // Open ground inside a station's footprint picks it too (plots and fields are low).
    const p = this.cam.ground(x, y);
    if (!p) return null;
    return Object.entries(this.stations).find(([, v]) => p.x >= v.x && p.x <= v.x + v.w && p.z >= v.z && p.z <= v.z + v.d)?.[0] ?? null;
  }

  select(id) {
    this.selected = id;
    for (const [sid, v] of Object.entries(this.stations)) v.label.classList.toggle('on', sid === id);
    if (id && this.stations[id]) this.cam.goal.target.copy(this.stations[id].center);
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
      alive.add(m.id);
      let view = this.mules.get(m.id);
      if (!view) {
        view = muleModel();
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

  // Chimneys smoke and mill wheels turn (on built stations).
  animate(dt) {
    const puffs = (this.puffs ??= []);
    const geo = (this.puffGeo ??= new THREE.IcosahedronGeometry(0.16, 0));
    for (const v of Object.values(this.stations)) {
      const m = v.model;
      if (!v.built || !m) continue;
      if (m.userData.wheel) m.userData.wheel.rotation.x += dt * 1.5;
      if (m.userData.smokeFrom && puffs.length < 120 && Math.random() < dt * 2.5) {
        const p = new THREE.Mesh(geo, MATS.smoke.clone());
        p.position.copy(m.userData.smokeFrom).add(m.position);
        p.userData.life = 2.5;
        this.scene.add(p);
        puffs.push(p);
      }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.userData.life -= dt;
      p.position.y += dt * 0.6;
      p.position.x += dt * 0.2;
      p.scale.multiplyScalar(1 + dt * 0.5);
      p.material.opacity = Math.max(0, p.userData.life / 2.5) * 0.5;
      if (p.userData.life <= 0) {
        this.scene.remove(p);
        p.material.dispose();
        puffs.splice(i, 1);
      }
    }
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
    const day = THREE.MathUtils.smoothstep(up, -0.1, 0.25);
    const dusk = Math.max(0, 1 - Math.abs(up) * 4) * (up > -0.15 ? 1 : 0);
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
    this.refreshIn = (this.refreshIn ?? 0) - dt;
    if (this.refreshIn <= 0) {
      this.refreshIn = 0.5;
      for (const id of Object.keys(this.stations)) this.refresh(id);
    }
    this.cam.update(dt);
    this.syncMovers();
    this.animate(dt);
    this.light();
    const g = this.guideId && this.stations[this.guideId];
    this.guide.visible = Boolean(g);
    if (g) this.guide.position.set(g.center.x, (g.kind === 'farm' ? 1.6 : 3.4) + Math.abs(Math.sin(this.time * 3)) * 0.4, g.center.z);
    this.guide.rotation.y += dt * 2;
    this.placeLabels();
    this.renderer.render(this.scene, this.camera);
  }

  placeLabels() {
    const W = this.host.clientWidth;
    const H = this.host.clientHeight;
    const p = (this.v3 ??= new THREE.Vector3());
    const state = this.game.state;
    // From far away over a big zone (Bogotá's) only the selected and the guided station keep their label.
    const far = this.N > 26 && this.cam.now.distance > 32;
    for (const [id, v] of Object.entries(this.stations)) {
      if (far && id !== this.selected && id !== this.guideId) {
        v.label.hidden = true;
        continue;
      }
      p.copy(v.center).setY(v.built || v.kind !== 'station' ? LABEL_Y[v.kind] : LABEL_Y.plot).project(this.camera);
      if (p.z > 1) {
        v.label.hidden = true;
        continue;
      }
      v.label.hidden = false;
      v.label.style.transform = `translate(-50%, -50%) translate(${((p.x + 1) / 2) * W}px, ${((1 - p.y) / 2) * H}px)`;
      const st = state.stations[id];
      const text = id === 'dispatch' ? `🚙 ${t('Bodega')}` : `${iconOf(id)} ${STATIONS_BY_ID[id]?.name ?? id}${st ? ` · ${st.level}` : ''}`;
      if (v.label.textContent !== text) v.label.textContent = text;
      v.label.classList.toggle('locked', !v.built);
    }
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
const SKY_DUSK = new THREE.Color(0xf2a86b);
