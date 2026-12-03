// What happens on an event board, in 3D (v7.0.0, phase 8 of docs/plan-3d.md): like the 2D board's art
// (render/EventArt.js), the trouble is there at the start and each upgrade bought changes the scene, until the
// fourth stage shows it solved. The 62 events share six kinds of scene, chosen by the event's id:
//   pests:   bugs swarming over the field and the stations it hits; traps, then a spray, then baskets of harvest.
//   road:    a landslide (or works, a strike) blocking the road; workers with shovels, a truck, then the road clear.
//   water:   a flood over the low ground; sandbags, a pump, then dry ground and a rainbow.
//   dry:     a drought or low river: cracked earth and dry bushes; water drums, a hose, then green again.
//   cold:    frost on the field (or wind, wet firewood); covers, braziers, then the sun back.
//   crowd:   a fiesta, a fair, visitors: people and stalls, more with each upgrade, and bunting at the end.
//   machine: a broken machine smoking; a mechanic, new parts, then running with a green light.
import * as THREE from 'three';
import { EVENTS_BY_ID } from '../data/events.js';
import { pointAt } from '../core/path.js';
import { MATS, at, box, cyl, mat } from './models.js';
import { personModel } from './movers.js';
import { plants } from './nature.js';
import { bake } from './bake.js';

const KINDS = [
  [/broca|mosca|gota|pudricion|sigatoka|pajaros|plaga/, 'pests'],
  [/derrumbe|puente_caido|obras|paro|pico_placa|traviesa/, 'road'],
  [/sequia|vaciante/, 'dry'],
  [/creciente|inundacion|agua_sucia|aguacero|lancha_varada|humedad/, 'water'],
  [/heladas|ventarron|lena_mojada/, 'cold'],
  [/molienda|despulpadora|horno|artesanal|machetes/, 'machine'],
];
export const sceneKind = (id) => KINDS.find(([re]) => re.test(id))?.[1] ?? 'crowd';

const tinted = new Map();
const tint = (c) => (tinted.has(c) ? tinted.get(c) : (tinted.set(c, mat(c)), tinted.get(c)));
const SHIRTS = [0xd7263d, 0x2e6fd1, 0xe8b90f, 0x2fa36b, 0x8e44ad, 0xf07f1d, 0xf4efe6];

export class EventArt3D {
  constructor(view, board) {
    this.view = view;
    this.def = EVENTS_BY_ID[board.event.id];
    this.kind = this.def ? sceneKind(this.def.id) : null;
    this.group = new THREE.Group();
    view.scene.add(this.group);
    this.stage = -1;
    this.anims = [];
  }

  // Where the trouble is: the field, the stations the event hits, the road, the warehouse.
  spots() {
    const v = this.view;
    const z = v.zone;
    const hit = (this.def.stations ?? []).map((id) => v.stations[id]).filter(Boolean);
    const farm = z.farm;
    return {
      field: { x: farm.x, z: farm.y, w: farm.w, d: farm.h },
      hit: hit.length ? hit : Object.values(v.stations).filter((s) => s.kind === 'station').slice(0, 2),
      road: pointAt(z.jeepRoad, 0.5),
      wh: { x: z.warehouse.x, z: z.warehouse.y + z.warehouse.h + 1 },
    };
  }

  update(dt, time, board) {
    if (!this.kind) return;
    const stage = this.def.actions.filter((a) => board.research?.includes(a.id)).length;
    if (stage !== this.stage) {
      this.stage = stage;
      this.empty();
      this.anims = [];
      this[this.kind](stage, this.spots());
    }
    for (const a of this.anims) a(dt, time);
  }

  add(obj) {
    this.group.add(obj);
    return obj;
  }

  people(n, cx, cz, r, rng = Math.random) {
    for (let k = 0; k < n; k++) {
      const p = bake(personModel(SHIRTS[k % SHIRTS.length], [0xc68642, 0x8d5524, 0xe0ac69][k % 3]));
      const a = (k / n) * Math.PI * 2 + rng() * 0.5;
      p.position.set(cx + Math.cos(a) * r * (0.5 + rng() * 0.5), 0, cz + Math.sin(a) * r * (0.5 + rng() * 0.5));
      p.rotation.y = -a + Math.PI;
      this.add(p);
      const phase = k;
      this.anims.push((dt, t) => (p.position.y = Math.abs(Math.sin(t * 4 + phase)) * 0.03));
    }
  }

  pests(stage, s) {
    // A swarm over the field and the stations it hits, thinner with each upgrade, gone at the end.
    const n = [80, 45, 18, 0][stage];
    if (n) {
      const bugs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.11, 0), tint(0x1e1410), n);
      bugs.frustumCulled = false;
      const homes = [s.field, ...s.hit.map((h) => ({ x: h.x, z: h.z, w: h.w, d: h.d }))];
      const seeds = Array.from({ length: n }, (_, k) => ({ h: homes[k % homes.length], a: Math.random() * 6, b: Math.random() * 6, r: 0.3 + Math.random() }));
      const m = new THREE.Matrix4();
      this.anims.push((dt, t) => {
        seeds.forEach((q, k) => {
          const x = q.h.x + q.h.w / 2 + Math.sin(t * 1.3 + q.a) * q.h.w * 0.4 * q.r;
          const z = q.h.z + q.h.d / 2 + Math.cos(t * 1.1 + q.b) * q.h.d * 0.4 * q.r;
          bugs.setMatrixAt(k, m.makeTranslation(x, 1 + Math.sin(t * 5 + q.a) * 0.35, z));
        });
        bugs.instanceMatrix.needsUpdate = true;
      });
      this.add(bugs);
    }
    const f = s.field;
    if (stage >= 1) for (const [x, z] of [[f.x + 0.3, f.z + 0.3], [f.x + f.w - 0.3, f.z + 0.3], [f.x + f.w - 0.3, f.z + f.d - 0.3]]) {
      this.add(at(box(0.06, 0.8, 0.06, MATS.wood), x, 0.4, z));
      this.add(at(box(0.28, 0.35, 0.1, tint(0xd7263d)), x, 0.9, z));
    }
    if (stage === 2) {
      const cloud = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.4, 0), MATS.smoke, 6);
      cloud.frustumCulled = false;
      const m = new THREE.Matrix4();
      this.anims.push((dt, t) => {
        for (let k = 0; k < 6; k++) cloud.setMatrixAt(k, m.makeTranslation(f.x + 1 + ((k * 1.7) % (f.w - 1.5)), 0.9 + Math.sin(t + k) * 0.15, f.z + 1 + ((k * 2.3) % (f.d - 1.5))));
        cloud.instanceMatrix.needsUpdate = true;
      });
      this.add(cloud);
    }
    if (stage >= 3) {
      for (const [dx, c] of [[0, 0xd7263d], [0.5, 0x8b2a1a]]) {
        this.add(at(cyl(0.2, 0.15, 0.3, tint(0xc9a86a)), f.x - 0.4 + dx, 0.15, f.z + f.d + 0.5));
        this.add(at(cyl(0.17, 0.17, 0.05, tint(c)), f.x - 0.4 + dx, 0.31, f.z + f.d + 0.5));
      }
      this.people(1, f.x + 0.6, f.z + f.d + 0.8, 0.1);
    }
  }

  road(stage, s) {
    const p = s.road;
    const g = new THREE.Group();
    g.position.set(p.gx, 0, p.gy);
    g.rotation.y = -Math.atan2(p.dy, p.dx);
    this.add(g);
    if (stage < 3) g.add(plants('rock', [[0, 0, 3.2 - stage * 0.8, 0], [0.6, 0.45, 2.4 - stage * 0.6, 1], [-0.5, -0.5, 2.2 - stage * 0.6, 2], [0.2, -0.6, 1.8 - stage * 0.5, 3]]));
    for (const z of [-0.7, 0.7]) if (stage < 3) g.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 8), tint(0xf07f1d)), -1.2, 0.15, z));
    if (stage >= 1 && stage < 3) {
      for (const [x, z] of [[0.9, -0.5], [0.9, 0.5]]) {
        const w = bake(personModel(0xf2b705, 0xc68642));
        w.position.set(x, 0, z);
        g.add(w);
        this.anims.push((dt, t) => (w.rotation.z = Math.sin(t * 5 + x) * 0.25));
      }
    }
    if (stage >= 2 && stage < 3) {
      g.add(at(box(0.9, 0.4, 0.45, tint(0xe8b90f)), 2, 0.3, 0));
      g.add(at(box(0.35, 0.3, 0.42, tint(0x37474f)), 2.55, 0.32, 0));
    }
    if (stage >= 3) g.add(at(box(2.2, 0.02, 0.9, tint(0x5a5650)), 0, 0.01, 0));
  }

  water(stage, s) {
    const f = s.field;
    if (stage < 3) {
      const size = [1, 0.75, 0.45][stage];
      const flood = new THREE.Mesh(new THREE.BoxGeometry(f.w * size + 2, 0.04, f.d * size + 2), new THREE.MeshStandardMaterial({ color: 0x4f86a8, transparent: true, opacity: 0.6, roughness: 0.1 }));
      flood.position.set(f.x + f.w / 2, 0.08, f.z + f.d / 2);
      this.add(flood);
      this.anims.push((dt, t) => (flood.position.y = 0.08 + Math.sin(t) * 0.02));
    }
    if (stage >= 1 && stage < 3) for (let k = 0; k < 8; k++) this.add(at(box(0.3, 0.14, 0.18, MATS.sack), f.x - 0.3 + k * 0.32, 0.07, f.z + f.d + 0.6));
    if (stage === 2) {
      this.add(at(cyl(0.2, 0.2, 0.4, tint(0xd7263d)), f.x + f.w + 0.6, 0.2, f.z + f.d / 2));
      this.add(at(box(1.4, 0.06, 0.06, tint(0x37474f)), f.x + f.w, 0.1, f.z + f.d / 2));
    }
    if (stage >= 3) {
      const rainbow = new THREE.Group();
      [0xe53935, 0xfdd835, 0x43a047, 0x1e88e5].forEach((c, k) => {
        const arc = new THREE.Mesh(new THREE.TorusGeometry(4 - k * 0.2, 0.08, 4, 24, Math.PI), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.7 }));
        rainbow.add(arc);
      });
      rainbow.position.set(f.x + f.w / 2, 0, f.z - 2);
      this.add(rainbow);
    }
  }

  dry(stage, s) {
    const f = s.field;
    if (stage < 3) {
      const crust = new THREE.Mesh(new THREE.BoxGeometry(f.w + 1, 0.03, f.d + 1), new THREE.MeshStandardMaterial({ color: 0xc8a46a, transparent: true, opacity: [0.85, 0.65, 0.4][stage], roughness: 1 }));
      crust.position.set(f.x + f.w / 2, 0.06, f.z + f.d / 2);
      this.add(crust);
      // Cracks across the dry crust, and dry bushes at the edge.
      for (let k = 0; k < 7; k++) this.add(at(box(0.04, 0.01, f.d * 0.5, tint(0x6b4a2a)), f.x + 0.6 + k * ((f.w - 1) / 6), 0.08, f.z + f.d / 2)).rotation.y = (k % 3) * 0.5 - 0.5;
      this.add(plants('bush', [[f.x - 0.5, f.z + 0.5, 0.6, 0], [f.x - 0.5, f.z + f.d - 0.5, 0.5, 1]], { leaf: 0x9a7b3a }));
    }
    if (stage >= 1) for (let k = 0; k < 3; k++) {
      this.add(at(cyl(0.18, 0.18, 0.45, tint(0x2e6fd1)), f.x - 0.5, 0.22, f.z + 1 + k * 0.45));
    }
    if (stage === 2) this.add(at(box(0.06, 0.04, f.w, tint(0x2fa36b)), f.x + f.w / 2, 0.1, f.z - 0.3)).rotation.y = Math.PI / 2;
    if (stage >= 3) this.people(2, f.x - 1, f.z + f.d / 2, 0.6);
  }

  cold(stage, s) {
    const f = s.field;
    if (stage < 3) {
      const frost = new THREE.Mesh(new THREE.BoxGeometry(f.w, 0.02, f.d), new THREE.MeshStandardMaterial({ color: 0xf2f6fa, transparent: true, opacity: [0.75, 0.5, 0.3][stage] }));
      frost.position.set(f.x + f.w / 2, 0.7, f.z + f.d / 2);
      this.add(frost);
      // Wind and snowflakes drifting over.
      const flakes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.05), tint(0xffffff), 40);
      flakes.frustumCulled = false;
      const m = new THREE.Matrix4();
      this.anims.push((dt, t) => {
        for (let k = 0; k < 40; k++) flakes.setMatrixAt(k, m.makeTranslation(f.x + ((k * 0.37 + t * 0.6) % f.w), 1.6 - ((k * 0.13 + t * 0.3) % 1.4), f.z + ((k * 0.71) % f.d)));
        flakes.instanceMatrix.needsUpdate = true;
      });
      this.add(flakes);
    }
    if (stage >= 1 && stage < 3) {
      const cover = new THREE.Mesh(new THREE.BoxGeometry(f.w - 0.4, 0.02, f.d - 0.4), new THREE.MeshStandardMaterial({ color: 0xcfe8f2, transparent: true, opacity: 0.45 }));
      cover.position.set(f.x + f.w / 2, 0.95, f.z + f.d / 2);
      this.add(cover);
    }
    if (stage >= 2) for (const [x, z] of [[f.x - 0.4, f.z + 1], [f.x - 0.4, f.z + f.d - 1]]) {
      this.add(at(cyl(0.18, 0.15, 0.4, tint(0x5d666e)), x, 0.2, z));
      this.add(at(box(0.25, 0.05, 0.25, mat(0xff8a2a, { emissive: 0xff6a00, emissiveIntensity: 0.9 })), x, 0.42, z));
    }
    if (stage >= 3) this.people(2, f.x - 0.8, f.z + f.d / 2, 0.6);
  }

  crowd(stage, s) {
    const c = s.wh;
    const count = [5, 9, 13, 18][stage];
    this.people(count, c.x - 1, c.z, 1.8);
    const tents = [1, 2, 3, 4][stage];
    for (let k = 0; k < tents; k++) {
      const x = c.x - 3 + k * 1.3;
      const tent = new THREE.Group();
      for (const [px, pz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) tent.add(at(box(0.05, 0.8, 0.05, MATS.wood), px, 0.4, pz));
      tent.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.4, 4), tint(SHIRTS[k % SHIRTS.length])), 0, 0.98, 0)).children.at(-1).rotation.y = Math.PI / 4;
      tent.add(at(box(0.7, 0.3, 0.3, MATS.woodLight), 0, 0.15, 0.25));
      tent.position.set(x, 0, c.z - 1.6);
      this.add(bake(tent));
    }
    if (stage >= 3) {
      const flags = new THREE.InstancedMesh(new THREE.ConeGeometry(0.08, 0.16, 3), tint(0xd23a4a), 14);
      const m = new THREE.Matrix4();
      for (let k = 0; k < 14; k++) flags.setMatrixAt(k, m.compose(new THREE.Vector3(c.x - 3.5 + k * 0.4, 1.5 - Math.sin((k / 13) * Math.PI) * 0.25, c.z - 2.3), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0)), new THREE.Vector3(1, 1, 1)));
      this.add(flags);
    }
  }

  machine(stage, s) {
    const h = s.hit[0];
    if (!h) return;
    const x = h.x + h.w + 0.4;
    const z = h.z + h.d / 2;
    this.add(at(box(0.6, 0.5, 0.5, tint(stage >= 3 ? 0x5d8f5a : 0x6b5a4a)), x, 0.25, z));
    const gear = this.add(at(cyl(0.2, 0.2, 0.08, tint(0x9aa4ad), 8), x, 0.55, z));
    if (stage >= 3) this.anims.push((dt) => (gear.rotation.y += dt * 4));
    const light = mat(stage >= 3 ? 0x43a047 : 0xd7263d, { emissive: stage >= 3 ? 0x43a047 : 0xd7263d, emissiveIntensity: 0.9 });
    this.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), light), x, 0.6, z + 0.2));
    if (stage < 3) {
      // Black smoke from the broken machine.
      const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.22, 0), tint(0x4a4a4a), 6);
      puffs.frustumCulled = false;
      const m = new THREE.Matrix4();
      this.anims.push((dt, t) => {
        for (let k = 0; k < 6; k++) {
          const q = (t * 0.5 + k / 6) % 1;
          puffs.setMatrixAt(k, m.compose(new THREE.Vector3(x + q * 0.5, 0.7 + q * 1.8, z), new THREE.Quaternion(), new THREE.Vector3(0.6 + q, 0.6 + q, 0.6 + q)));
        }
        puffs.instanceMatrix.needsUpdate = true;
      });
      this.add(puffs);
    }
    if (stage >= 1 && stage < 3) this.people(1, x + 0.6, z, 0.05);
    if (stage >= 2) for (let k = 0; k < 3; k++) this.add(at(box(0.25, 0.2, 0.25, MATS.woodLight), x - 0.3 + k * 0.3, 0.1, z + 0.6));
  }

  // Geometries are made per scene; the kit's materials are shared, only this file's see-through ones are its own.
  empty() {
    this.group.traverse((o) => {
      o.geometry?.dispose();
      if (o.material?.transparent && o.material !== MATS.smoke) o.material.dispose();
    });
    this.group.clear();
  }

  dispose() {
    this.empty();
    this.view.scene.remove(this.group);
  }
}
