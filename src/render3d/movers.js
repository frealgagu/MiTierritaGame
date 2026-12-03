// What moves on the 3D map (v7.0.0, phase 4 of docs/plan-3d.md), besides the mules and the Willys: the chivas and
// tractomulas of the routes between zones, Bogotá's TransMilenio, conveyor belts with their crates, animals and
// people wandering, the zone keeper with the zone's sign, rain in the wet seasons, and the fiestas' decorations with
// their fireworks, confetti, hearts and notes. Low-poly parts from render3d/models.js; the rules (when a chiva shows,
// when it rains, which decorations a date has) are the 2D map's own (render/Scene.js, render/Weather.js,
// sim/fiestas.js).
import * as THREE from 'three';
import { MATS, at, box, cyl, mat } from './models.js';
import { plants } from './nature.js';
import { bake } from './bake.js';
import { pathLength, pointAt, pointAtDistance } from '../core/path.js';
import { seasonOf } from '../sim/calendar.js';

const tinted = new Map();
const tint = (c) => (tinted.has(c) ? tinted.get(c) : (tinted.set(c, mat(c)), tinted.get(c)));
const STRIPES = [0xd23a4a, 0xf2c230, 0x2e6fa8, 0x3f8f4f];

// --- Models ---

// A chiva (the colorful rural bus) or a tractomula, facing +x.
export function chivaModel(truck = false) {
  const g = new THREE.Group();
  if (truck) {
    g.add(at(box(0.4, 0.4, 0.42, tint(0xd23a4a)), 0.45, 0.3, 0));
    g.add(at(box(0.9, 0.42, 0.44, MATS.metal), -0.25, 0.33, 0));
  } else {
    g.add(at(box(1.1, 0.38, 0.46, MATS.wall), 0, 0.33, 0));
    STRIPES.forEach((c, i) => g.add(at(box(1.12, 0.05, 0.47, tint(c)), 0, 0.18 + i * 0.07, 0)));
    g.add(at(box(1.15, 0.05, 0.5, tint(0xd23a4a)), 0, 0.54, 0));
    g.add(at(box(0.8, 0.12, 0.4, MATS.sack), -0.1, 0.62, 0));
  }
  for (const x of [-0.35, 0.35]) for (const z of [-0.23, 0.23]) {
    const wheel = cyl(0.11, 0.11, 0.07, MATS.tire, 8);
    wheel.rotation.x = Math.PI / 2;
    g.add(at(wheel, x, 0.11, z));
  }
  return g;
}

// TransMilenio's red articulated bus.
export function busModel() {
  const g = new THREE.Group();
  g.add(at(box(1.6, 0.4, 0.45, tint(0xc62828)), 0, 0.33, 0));
  g.add(at(box(1.62, 0.12, 0.46, MATS.window), 0, 0.42, 0));
  return g;
}

// A person (shirt and skin colors), a chicken, a dog.
export function personModel(shirt, skin) {
  const g = new THREE.Group();
  g.add(at(box(0.08, 0.2, 0.1, MATS.muleDark), 0, 0.1, 0));
  g.add(at(box(0.14, 0.2, 0.12, tint(shirt)), 0, 0.3, 0));
  g.add(at(box(0.1, 0.1, 0.1, tint(skin)), 0, 0.45, 0));
  return g;
}
const chickenModel = () => {
  const g = new THREE.Group();
  g.add(at(box(0.14, 0.1, 0.09, MATS.wall), 0, 0.09, 0));
  g.add(at(box(0.05, 0.05, 0.05, tint(0xd23a4a)), 0.08, 0.16, 0));
  return g;
};
const dogModel = () => {
  const g = new THREE.Group();
  g.add(at(box(0.3, 0.12, 0.1, tint(0x8a5a33)), 0, 0.17, 0));
  g.add(at(box(0.1, 0.1, 0.09, tint(0x8a5a33)), 0.18, 0.24, 0));
  for (const x of [-0.1, 0.1]) g.add(at(box(0.04, 0.11, 0.08, tint(0x6b4a2e)), x, 0.06, 0));
  return g;
};

// (Phase 8) The pasture animals, with a head, ears or horns, a tail and legs: a cow (white with brown patches), a
// sheep (a woolly ball with a dark face), a pig. Facing +x.
const cowModel = () => {
  const g = new THREE.Group();
  const hide = tint(0xf2eee6);
  const patch = tint(0x6b4a2e);
  const dark = tint(0x3a2a20);
  g.add(at(box(0.56, 0.26, 0.26, hide), 0, 0.36, 0));
  g.add(at(box(0.22, 0.2, 0.27, patch), 0.04, 0.42, 0));
  g.add(at(box(0.1, 0.12, 0.27, patch), -0.18, 0.4, 0));
  g.add(at(box(0.16, 0.15, 0.16, hide), 0.34, 0.44, 0));
  g.add(at(box(0.08, 0.08, 0.14, tint(0xe8a0a0)), 0.43, 0.4, 0));
  for (const z of [-0.1, 0.1]) g.add(at(box(0.03, 0.08, 0.03, tint(0xe8e0c8)), 0.34, 0.55, z));
  for (const z of [-0.11, 0.11]) g.add(at(box(0.05, 0.04, 0.08, patch), 0.3, 0.5, z * 1.3));
  for (const x of [-0.2, 0.2]) for (const z of [-0.08, 0.08]) g.add(at(box(0.06, 0.24, 0.06, hide), x, 0.12, z));
  g.add(at(box(0.03, 0.22, 0.03, dark), -0.3, 0.32, 0));
  return g;
};
const sheepModel = () => {
  const g = new THREE.Group();
  const wool = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), tint(0xeeeae0));
  wool.scale.set(1.3, 0.95, 1);
  g.add(at(wool, 0, 0.3, 0));
  g.add(at(box(0.13, 0.13, 0.11, tint(0x2a2420)), 0.25, 0.36, 0));
  for (const z of [-0.08, 0.08]) g.add(at(box(0.04, 0.03, 0.07, tint(0x2a2420)), 0.22, 0.42, z));
  for (const x of [-0.12, 0.12]) for (const z of [-0.07, 0.07]) g.add(at(box(0.04, 0.16, 0.04, tint(0x2a2420)), x, 0.08, z));
  return g;
};
const pigModel = () => {
  const g = new THREE.Group();
  const pink = tint(0xe8a0a0);
  g.add(at(box(0.42, 0.22, 0.24, pink), 0, 0.22, 0));
  g.add(at(box(0.12, 0.15, 0.16, pink), 0.26, 0.25, 0));
  g.add(at(box(0.04, 0.08, 0.1, tint(0xd88a8a)), 0.33, 0.23, 0));
  for (const z of [-0.06, 0.06]) g.add(at(box(0.05, 0.05, 0.03, tint(0xd88a8a)), 0.24, 0.35, z));
  for (const x of [-0.13, 0.13]) for (const z of [-0.07, 0.07]) g.add(at(box(0.05, 0.11, 0.05, pink), x, 0.055, z));
  return g;
};
const ANIMALS = { chicken: chickenModel, dog: dogModel, cow: cowModel, sheep: sheepModel, pig: pigModel };

// --- (Phase 8) Workers: a person at each built station and pickers in the field, at their work by day ---
// All of them in five instanced meshes (legs, shirt, head, hat, tool), whatever their number.
const PARTS = [
  ['legs', new THREE.BoxGeometry(0.08, 0.2, 0.1), 0, 0.1, 0, false],
  ['shirt', new THREE.BoxGeometry(0.14, 0.2, 0.12), 0, 0.3, 0, true],
  ['head', new THREE.BoxGeometry(0.1, 0.1, 0.1), 0, 0.45, 0, true],
  ['hat', new THREE.CylinderGeometry(0.11, 0.11, 0.025, 10), 0, 0.51, 0, false],
  ['tool', new THREE.BoxGeometry(0.025, 0.36, 0.025), 0.1, 0.3, 0.06, false],
];
export class Workers {
  constructor(scene, max = 80) {
    this.max = max;
    this.list = [];
    const mats = { legs: tint(0x3a3a48), shirt: mat(0xffffff), head: mat(0xffffff), hat: tint(0xe8d49a), tool: MATS.wood };
    this.meshes = PARTS.map(([name, geo, x, y, z, colored]) => {
      const m = new THREE.InstancedMesh(geo, mats[name], max);
      m.castShadow = true;
      m.count = 0;
      m.frustumCulled = false;
      m.userData = { local: new THREE.Matrix4().makeTranslation(x, y, z), colored };
      if (colored) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
      scene.add(m);
      return m;
    });
    this.base = new THREE.Matrix4();
    this.bend = new THREE.Matrix4();
    this.out = new THREE.Matrix4();
    this.color = new THREE.Color();
  }

  // spots: [{ x, z, turn, shirt, skin, work: 'hoe' | 'pick' | 'carry' }].
  set(spots) {
    this.list = spots.slice(0, this.max);
    this.list.forEach((w, k) => {
      for (const m of this.meshes) {
        if (!m.userData.colored) continue;
        m.setColorAt(k, this.color.setHex(m === this.meshes[1] ? w.shirt : w.skin));
        m.instanceColor.needsUpdate = true;
      }
    });
    for (const m of this.meshes) m.count = this.list.length;
  }

  update(time, night) {
    for (const m of this.meshes) m.visible = !night && this.list.length > 0;
    if (night || !this.list.length) return;
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    this.list.forEach((w, k) => {
      const t = time * (w.work === 'hoe' ? 3 : 1.6) + k * 1.7;
      // Hoeing: bending forward and back; picking: a slow bow; carrying: walking a little back and forth.
      const lean = w.work === 'carry' ? 0 : w.work === 'hoe' ? (Math.sin(t) * 0.5 + 0.5) * 0.45 : (Math.sin(t) * 0.5 + 0.5) * 0.3;
      const step = w.work === 'carry' ? Math.sin(t * 0.5) * 0.35 : 0;
      e.set(0, w.turn, -lean);
      this.base.compose(new THREE.Vector3(w.x + Math.cos(w.turn) * step, w.work === 'carry' ? Math.abs(Math.sin(t * 4)) * 0.02 : 0, w.z - Math.sin(w.turn) * step), q.setFromEuler(e), new THREE.Vector3(1, 1, 1));
      for (const m of this.meshes) m.setMatrixAt(k, this.out.multiplyMatrices(this.base, m.userData.local));
    });
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }
}

// The zone's welcome sign: two posts and a board.
export function signModel() {
  const g = new THREE.Group();
  for (const x of [-0.45, 0.45]) g.add(at(box(0.07, 0.8, 0.07, MATS.wood), x, 0.4, 0));
  g.add(at(box(1.1, 0.4, 0.06, MATS.woodLight), 0, 0.7, 0));
  return g;
}

// --- The sea beyond the coast (Buenaventura): boats rocking and whales breaching, at the 2D map's spots ---
export class Sea {
  constructor(scene, sea) {
    this.items = [];
    for (const [x, z] of sea?.boats ?? []) {
      const boat = new THREE.Group();
      boat.add(at(box(0.9, 0.18, 0.35, tint(0xd23a4a)), 0, 0, 0));
      boat.add(at(box(0.3, 0.25, 0.25, MATS.wall), -0.1, 0.2, 0));
      boat.position.set(x, -0.25, z);
      scene.add(boat);
      this.items.push({ obj: boat, kind: 'boat', phase: x + z });
    }
    for (const [x, z] of sea?.whales ?? []) {
      const whale = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 6), tint(0x37474f));
      whale.scale.set(2.2, 0.7, 0.9);
      whale.position.set(x, -1, z);
      scene.add(whale);
      this.items.push({ obj: whale, kind: 'whale', phase: x * 3 + z });
    }
  }

  update(time) {
    for (const it of this.items) {
      if (it.kind === 'boat') {
        it.obj.position.y = -0.22 + Math.sin(time * 1.5 + it.phase) * 0.04;
        it.obj.rotation.x = Math.sin(time * 1.2 + it.phase) * 0.08;
      } else {
        // Up for a breath every ~20 s, then back down.
        const c = ((time + it.phase * 3) % 20) / 20;
        it.obj.position.y = c < 0.15 ? -0.6 + Math.sin((c / 0.15) * Math.PI) * 0.75 : -1;
        it.obj.rotation.z = c < 0.15 ? Math.cos((c / 0.15) * Math.PI) * 0.4 : 0;
      }
    }
  }
}

// --- Moving along a path, facing where it goes ---
export function placeOn(obj, p, reverse = false) {
  obj.position.set(p.gx, 0, p.gy);
  const dx = reverse ? -p.dx : p.dx;
  const dy = reverse ? -p.dy : p.dy;
  if (dx || dy) obj.rotation.y = -Math.atan2(dy, dx);
}

// --- Wanderers: animals and people that walk about on open ground near a home spot ---
const SKIN = [0xc68642, 0x8d5524, 0xe0ac69, 0xa86b3c];
const SHIRTS = [0xd7263d, 0x2e6fd1, 0xe8b90f, 0x2fa36b, 0xf4efe6, 0xc8643b, 0x8e44ad];
const SPEED = { chicken: 0.5, dog: 1, person: 0.6, cow: 0.22, sheep: 0.3, pig: 0.3 };
const GRAZERS = new Set(['cow', 'sheep', 'pig']);
export class Wanderers {
  // walkable(x, z): open ground to walk on. homes: [{ kind, x, z, reach }]. groundY(x, z): the ground's height
  // there (on the hills).
  constructor(scene, homes, walkable, rng, groundY = () => 0) {
    this.walkable = walkable;
    this.groundY = groundY;
    this.rng = rng;
    this.list = homes.map((h, k) => {
      const obj = bake(ANIMALS[h.kind]?.() ?? personModel(SHIRTS[k % SHIRTS.length], SKIN[k % SKIN.length]));
      obj.rotation.y = rng() * Math.PI * 2;
      obj.position.set(h.x, groundY(h.x, h.z), h.z);
      scene.add(obj);
      return { ...h, obj, to: null, wait: rng() * 3 };
    });
  }

  update(dt, night, time) {
    for (const w of this.list) {
      // Chickens and people go indoors at night; the dog and the pasture animals stay out.
      w.obj.visible = !(night && (w.kind === 'chicken' || w.kind === 'person'));
      if (!w.obj.visible) continue;
      if (w.wait > 0) {
        w.wait -= dt;
        // Grazing while they stand: the head (the whole animal) dips to the grass now and then.
        if (GRAZERS.has(w.kind)) w.obj.rotation.z = -Math.max(0, Math.sin(time * 0.9 + w.x * 3)) * 0.12;
        continue;
      }
      w.obj.rotation.z = 0;
      if (!w.to) {
        for (let k = 0; k < 6 && !w.to; k++) {
          const x = w.x + (this.rng() - 0.5) * 2 * w.reach;
          const z = w.z + (this.rng() - 0.5) * 2 * w.reach;
          if (this.walkable(x, z, w)) w.to = new THREE.Vector3(x, this.groundY(x, z), z);
        }
        if (!w.to) w.wait = 1;
        continue;
      }
      const d = w.to.clone().sub(w.obj.position);
      const len = d.length();
      const step = SPEED[w.kind] * dt;
      if (len <= step) {
        w.obj.position.copy(w.to);
        w.to = null;
        w.wait = GRAZERS.has(w.kind) ? 4 + this.rng() * 8 : 0.5 + this.rng() * (w.kind === 'person' ? 2 : 3);
      } else {
        w.obj.position.addScaledVector(d, step / len);
        w.obj.rotation.y = -Math.atan2(d.z, d.x);
        w.obj.position.y = this.groundY(w.obj.position.x, w.obj.position.z) + Math.abs(Math.sin(time * 14 + w.x)) * 0.02;
      }
    }
  }
}

// --- Rain (the 2D map's showers: render/Weather.js rainAt), falling around the camera's target ---
const RAIN = { entrada: { base: 0.6, from: 0.35 }, invierno: { base: 1, from: -0.35 } };
export function rainAt(playTime) {
  if (playTime === null) return 0;
  const r = RAIN[seasonOf(playTime).id];
  if (!r) return 0;
  const wave = (Math.sin(playTime / 41) + Math.sin(playTime / 67 + 1.3)) / 2;
  return r.base * Math.min(1, Math.max(0, (wave - r.from) / 0.3));
}
export class Rain {
  constructor(scene, count = 900) {
    this.count = count;
    this.pos = new Float32Array(count * 6);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xcfe0ee, transparent: true, opacity: 0.5 }));
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    scene.add(this.lines);
    this.drops = Array.from({ length: count }, () => ({ x: 0, y: -1, z: 0 }));
    this.amount = 0;
  }

  update(dt, target, center, radius) {
    this.amount += (target - this.amount) * Math.min(1, dt * 0.8);
    const n = Math.floor(Math.min(this.count, this.limit ?? this.count) * this.amount);
    this.lines.visible = n > 0;
    if (!n) return;
    for (let i = 0; i < this.count; i++) {
      const d = this.drops[i];
      if (i >= n) {
        this.pos.fill(0, i * 6, i * 6 + 6);
        continue;
      }
      d.y -= dt * 14;
      if (d.y < 0) {
        d.x = center.x + (Math.random() - 0.5) * radius * 2;
        d.z = center.z + (Math.random() - 0.5) * radius * 2;
        d.y = 6 + Math.random() * 6;
      }
      this.pos.set([d.x, d.y, d.z, d.x + 0.05, d.y + 0.35, d.z], i * 6);
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}

// --- Fiestas: decorations by kind (sim/fiestas.js decorOn) and their particles ---
const BULBS = [0xe53935, 0x43a047, 0xfdd835, 0x1e88e5, 0xffffff, 0xff7043];
const TRICOLOR = [0xfcd116, 0x003893, 0xce1126];
export class FiestaDecor3D {
  constructor(scene, view) {
    this.scene = scene;
    this.view = view; // the View3D: its zone, stations, rng and path helpers
    this.group = new THREE.Group();
    scene.add(this.group);
    this.key = null;
    this.glow = []; // materials lit at night
    this.points = null;
    this.parts = [];
    this.kinds = new Set();
  }

  // Rebuilds when the decoration set or the built stations change.
  sync(decor) {
    const v = this.view;
    const built = Object.entries(v.stations).filter(([, s]) => s.built && s.kind !== 'farm').map(([id]) => id);
    const key = `${[...decor].sort().join(',')}|${built.sort().join(',')}`;
    if (key === this.key) return;
    this.key = key;
    this.group.clear();
    this.glow = [];
    this.kinds = decor;
    if (!decor.size) return;
    const zone = v.zone;
    const road = zone.muleRoad;
    const len = pathLength(road);
    const along = (step, side = 0.65) => {
      const out = [];
      for (let s = 0.8, k = 0; s < len - 0.4; s += step, k++) {
        const p = pointAtDistance(road, s);
        const d = Math.hypot(p.dx, p.dy) || 1;
        const sd = k % 2 ? side : -side;
        out.push([p.gx + (-p.dy / d) * sd, p.gy + (p.dx / d) * sd, 1, 0]);
      }
      return out;
    };
    // Bunting over every building: colored bulbs (lights), paper pennants (streamers) or tricolor (flags).
    const bunting = decor.has('lights') ? BULBS : decor.has('flags') ? TRICOLOR : decor.has('streamers') ? STRIPES : null;
    if (bunting) {
      const lit = decor.has('lights');
      bunting.forEach((c, i) => {
        const m = lit ? mat(c, { emissive: c, emissiveIntensity: 0 }) : tint(c);
        if (lit) this.glow.push(m);
        const spots = [];
        for (const id of built) {
          const s = v.stations[id];
          for (let k = i; k < 12; k += bunting.length) spots.push([s.x + 0.25 + (k / 12) * (s.w - 0.5), s.z + s.d - 0.15, 1, 0, 1.55 - Math.sin((k / 11) * Math.PI) * 0.25]);
        }
        const g = new THREE.Group();
        const geo = lit ? new THREE.SphereGeometry(0.06, 6, 4) : new THREE.ConeGeometry(0.08, 0.16, 3);
        const mesh = new THREE.InstancedMesh(geo, m, spots.length);
        const mx = new THREE.Matrix4();
        spots.forEach(([x, z, , , y], k) => mesh.setMatrixAt(k, mx.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(lit ? 0 : Math.PI, 0, 0)), new THREE.Vector3(1, 1, 1))));
        g.add(mesh);
        this.group.add(g);
      });
    }
    if (decor.has('candles')) {
      const flame = mat(0xffd27a, { emissive: 0xffa726, emissiveIntensity: 0 });
      this.glow.push(flame);
      const spots = along(1.2).map(([x, z]) => [x, z]);
      const wax = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 6), tint(0xfafafa), spots.length);
      const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 4), flame, spots.length);
      const mx = new THREE.Matrix4();
      spots.forEach(([x, z], k) => {
        wax.setMatrixAt(k, mx.makeTranslation(x, 0.11, z));
        mesh.setMatrixAt(k, mx.makeTranslation(x, 0.27, z));
      });
      this.group.add(wax, mesh);
    }
    if (decor.has('pumpkins')) {
      const pumpkin = mat(0xfb8c00, { emissive: 0xff8a00, emissiveIntensity: 0 });
      this.glow.push(pumpkin);
      const spots = along(2.2);
      const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), pumpkin, spots.length);
      const mx = new THREE.Matrix4();
      spots.forEach(([x, z], k) => mesh.setMatrixAt(k, mx.compose(new THREE.Vector3(x, 0.12, z), new THREE.Quaternion(), new THREE.Vector3(1.2, 0.85, 1.2))));
      this.group.add(mesh);
    }
    if (decor.has('flowers') || decor.has('silleta')) this.group.add(plants('bush', along(1.6), { leaf: 0x4e8a33, flower: 0xe91e63 }));
    if (decor.has('palms')) this.group.add(plants('agave', along(2.4), { leaf: 0xc0ca33 }));
    if (decor.has('tree') || decor.has('manger')) {
      const wh = zone.warehouse;
      const tree = plants('pine', [[wh.x - 1, wh.y + wh.h + 1, 1.3, 0]]);
      this.group.add(tree);
      const star = mat(0xfdd835, { emissive: 0xfdd835, emissiveIntensity: 0 });
      this.glow.push(star);
      this.group.add(at(new THREE.Mesh(new THREE.OctahedronGeometry(0.18), star), wh.x - 1, 3.1, wh.y + wh.h + 1));
    }
    // Figures by the warehouse: the manger (and the kings on 6 January), the año viejo, the procession, the silleta.
    const wh = zone.warehouse;
    const spot = (dx, dz) => [wh.x + dx, wh.y + wh.h + dz];
    if (decor.has('manger')) {
      const [x, z] = spot(0.6, 1.2);
      const shed = new THREE.Group();
      for (const px of [-0.4, 0.4]) shed.add(at(box(0.05, 0.6, 0.05, MATS.wood), px, 0.3, -0.25));
      shed.add(at(box(1, 0.06, 0.7, tint(0xc9a86a)), 0, 0.62, 0));
      shed.add(at(box(0.25, 0.08, 0.15, MATS.woodLight), 0, 0.05, 0));
      shed.add(at(personModel(0x1e88e5, 0xffe0b2), -0.25, 0, 0.05));
      shed.add(at(personModel(0x8d6e63, 0xffe0b2), 0.25, 0, 0.05));
      shed.position.set(x, 0, z);
      this.group.add(shed);
      if (decor.has('kings')) [0xc62828, 0x2e7d32, 0x6a1b9a].forEach((c, k) => {
        const king = personModel(c, 0xc68642);
        king.add(at(box(0.11, 0.05, 0.11, tint(0xfdd835)), 0, 0.52, 0));
        king.position.set(x + 0.8 + k * 0.25, 0, z + 0.4);
        this.group.add(king);
      });
    }
    if (decor.has('old_year')) {
      const [x, z] = spot(-0.8, 0.4);
      const doll = personModel(0x1565c0, 0xefebe9);
      doll.add(at(box(0.25, 0.04, 0.25, tint(0xe6c463)), 0, 0.52, 0));
      doll.position.set(x, 0.1, z);
      this.group.add(doll, at(box(0.3, 0.1, 0.3, MATS.wood), x, 0.05, z));
    }
    if (decor.has('procession')) {
      const [x, z] = spot(1.6, 0.8);
      const paso = new THREE.Group();
      paso.add(at(box(0.8, 0.08, 0.5, tint(0xc9a227)), 0, 0.4, 0));
      for (const px of [-0.3, -0.1, 0.1, 0.3]) paso.add(at(personModel(0x37474f, 0xffe0b2), px, 0, 0.3));
      paso.add(at(personModel(0x4a148c, 0xd7a77a), 0, 0.44, 0));
      [-0.9, -1.3].forEach((dx) => paso.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 6), tint(0x6a1b9a)), dx, 0.22, 0.1)));
      paso.position.set(x, 0, z);
      this.group.add(paso);
    }
    if (decor.has('silleta')) {
      const [x, z] = spot(1.4, 0.6);
      const man = personModel(0xfafafa, 0xd7a77a);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 12), tint(0xe91e63));
      disc.rotation.x = Math.PI / 2;
      man.add(at(disc, -0.12, 0.45, 0));
      man.position.set(x, 0, z);
      this.group.add(man);
    }
    // Kites high over the zone, by day (August).
    this.kites = [];
    if (decor.has('kites')) {
      const N = zone.size;
      for (let k = 0; k < 4; k++) {
        const kite = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), tint(BULBS[k]));
        kite.scale.set(1, 1.3, 0.15);
        const base = new THREE.Vector3(N * (0.2 + k * 0.2), 9 + (k % 2) * 2, N * (0.3 + (k % 3) * 0.2));
        this.group.add(kite);
        this.kites.push({ kite, base, phase: k * 1.7 });
      }
    }
    // Particles: fireworks at night; confetti, talc, hearts and notes over the paths; kites by day.
    this.parts = [];
    if (!this.points) {
      const geo = new THREE.BufferGeometry();
      this.ppos = new Float32Array(600 * 3);
      this.pcol = new Float32Array(600 * 3);
      geo.setAttribute('position', new THREE.BufferAttribute(this.ppos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(this.pcol, 3));
      this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.16, vertexColors: true }));
      this.points.frustumCulled = false;
      this.scene.add(this.points);
    }
  }

  update(dt, day) {
    for (const m of this.glow) m.emissiveIntensity = day < 0.5 ? 1.2 : 0;
    this.time = (this.time ?? 0) + dt;
    for (const k of this.kites ?? []) {
      k.kite.visible = day >= 0.5;
      k.kite.position.set(k.base.x + Math.sin(this.time * 0.8 + k.phase) * 0.8, k.base.y + Math.sin(this.time * 1.3 + k.phase) * 0.4, k.base.z);
      k.kite.rotation.z = Math.sin(this.time * 1.1 + k.phase) * 0.3;
    }
    if (!this.points) return;
    const k = this.kinds;
    const v = this.view;
    const road = v.zone.muleRoad;
    const spawn = (n, make) => {
      for (let i = 0; i < n && this.parts.length < 600; i++) this.parts.push(make());
    };
    const onPath = (y) => {
      const p = pointAt(road, Math.random());
      return new THREE.Vector3(p.gx + (Math.random() - 0.5) * 3, y, p.gy + (Math.random() - 0.5) * 3);
    };
    if (k.has('fireworks') && day < 0.5 && Math.random() < dt * 0.8) {
      const c = new THREE.Color(BULBS[Math.floor(Math.random() * BULBS.length)]);
      const o = new THREE.Vector3(v.N * (0.3 + Math.random() * 0.4), 8 + Math.random() * 4, v.N * (0.3 + Math.random() * 0.4));
      spawn(40, () => {
        const a = Math.random() * Math.PI * 2;
        const b = Math.random() * Math.PI;
        const s = 2.5 + Math.random();
        return { p: o.clone(), v: new THREE.Vector3(Math.cos(a) * Math.sin(b) * s, Math.cos(b) * s, Math.sin(a) * Math.sin(b) * s), c, life: 1.6, g: 2 };
      });
    }
    if (k.has('confetti') && Math.random() < dt * 20) spawn(1, () => ({ p: onPath(5), v: new THREE.Vector3(0, -1, 0), c: new THREE.Color(BULBS[Math.floor(Math.random() * BULBS.length)]), life: 5, g: 0, wobble: true }));
    if (k.has('talc') && day >= 0.5 && Math.random() < dt * 10) spawn(1, () => ({ p: onPath(0.2), v: new THREE.Vector3(0, 0.6, 0), c: new THREE.Color(0xffffff), life: 2.5, g: 0 }));
    if (k.has('hearts') && Math.random() < dt * 4) spawn(1, () => ({ p: onPath(0.4), v: new THREE.Vector3(0, 0.7, 0), c: new THREE.Color(0xe53935), life: 3, g: 0, wobble: true }));
    if (k.has('notes') && Math.random() < dt * 4) spawn(1, () => ({ p: onPath(0.4), v: new THREE.Vector3(0, 0.7, 0), c: new THREE.Color(0x3a2418), life: 3, g: 0, wobble: true }));
    this.parts = this.parts.filter((q) => (q.life -= dt) > 0);
    for (let i = 0; i < 600; i++) {
      const q = this.parts[i];
      if (!q) {
        this.ppos[i * 3 + 1] = -100;
        continue;
      }
      q.v.y -= q.g * dt;
      q.p.addScaledVector(q.v, dt);
      if (q.wobble) q.p.x += Math.sin(q.life * 5) * dt * 0.4;
      this.ppos.set([q.p.x, q.p.y, q.p.z], i * 3);
      const fade = Math.min(1, q.life);
      this.pcol.set([q.c.r * fade, q.c.g * fade, q.c.b * fade], i * 3);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }

  dispose() {
    this.group.clear();
    if (this.points) this.scene.remove(this.points);
  }
}
