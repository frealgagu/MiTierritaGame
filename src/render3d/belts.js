// Electric belts in 3D (v7.0.0): the same belts as the 2D map (render/beltPlan.js: which belts, their lanes beside
// the road, their product's color, lit while they carry cargo), drawn as a raised conveyor on legs: a dark frame,
// the colored band (silver for the general belt; a gray hint of its color while idle) with marks running along it
// when lit, a roller at each end with its motor light (yellow when on), and wooden crates with a lid of their
// product's color riding it. Frames and bands are one mesh each for all the belts; legs, rollers, lights, marks and
// crates are instanced.
import * as THREE from 'three';
import { bendsOf, laneAt } from '../render/beltPlan.js';
import { PRODUCTS } from '../data/products.js';
import { MATS, mat } from './models.js';

const TOP = 0.2; // the band's height
const FRAME_W = 0.2; // tiles; lanes are 0.26 apart
const BAND_W = 0.14;
const GENERAL_COLOR = 0xcfd4d8;
const OFF = 0x5f6468;
const MARK_GAP = 0.5;
const MARK_SPEED = 1.2;
const MAX_LEGS = 300;
const MAX_MARKS = 400;
const MAX_CRATES = 400;

const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);

export class Belts3D {
  constructor(scene, road) {
    this.scene = scene;
    this.road = road;
    this.key = '';
    this.belts = [];
    this.lanes = new Map();
    this.frame = null;
    this.band = null;
    const inst = (geo, material, max, colored = false) => {
      const m = new THREE.InstancedMesh(geo, material, max);
      m.count = 0;
      m.frustumCulled = false;
      if (colored) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
      scene.add(m);
      return m;
    };
    this.legs = inst(new THREE.BoxGeometry(0.05, TOP, 0.05), mat(0x555b60), MAX_LEGS);
    this.rollers = inst(new THREE.CylinderGeometry(0.06, 0.06, FRAME_W + 0.04, 8), mat(0x3c4146), 64);
    this.lights = inst(new THREE.BoxGeometry(0.05, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff }), 64, true);
    this.marksLight = inst(new THREE.BoxGeometry(0.05, 0.01, 0.04), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }), MAX_MARKS);
    this.marksDark = inst(new THREE.BoxGeometry(0.05, 0.01, 0.04), new THREE.MeshBasicMaterial({ color: 0x4a5056, transparent: true, opacity: 0.85 }), MAX_MARKS);
    this.crates = inst(new THREE.BoxGeometry(0.15, 0.1, 0.13), MATS.woodLight, MAX_CRATES);
    this.lids = inst(new THREE.BoxGeometry(0.16, 0.025, 0.14), mat(0xffffff), MAX_CRATES, true);
    this.crates.castShadow = true;
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.up = new THREE.Vector3(0, 1, 0);
    this.one = new THREE.Vector3(1, 1, 1);
    this.color = new THREE.Color();
  }

  lane(side) {
    if (!this.lanes.has(side)) this.lanes.set(side, laneAt(this.road, side));
    return this.lanes.get(side);
  }

  // Places an instance at the lane's point s, turned along the road.
  place(mesh, k, side, s, y, scale = this.one) {
    const p = this.lane(side)(s);
    this.q.setFromAxisAngle(this.up, -Math.atan2(p.dz, p.dx));
    mesh.setMatrixAt(k, this.m.compose(new THREE.Vector3(p.x, y, p.z), this.q, scale));
  }

  // belts: as render/beltPlan.js returns them.
  setBelts(belts) {
    const key = belts.map((x) => `${x.a.toFixed(2)}-${x.b.toFixed(2)}@${x.side.toFixed(2)}:${x.color}:${x.on ? 1 : 0}`).join(',');
    if (key === this.key) return;
    this.key = key;
    this.belts = belts;
    // Idle ones first, so a lit belt sharing the lane (the general one) draws over it.
    const order = [...belts].sort((x, y) => Number(x.on) - Number(y.on));
    const frame = { pos: [], col: [] };
    const band = { pos: [], col: [] };
    order.forEach(({ a, b, side, color, on }, k) => {
      const lift = k * 0.002; // keeps overlapping lit and idle belts from flickering
      this.ribbon(frame, a, b, side, FRAME_W, TOP - 0.02 + lift, 0.05, new THREE.Color(0x3c4146));
      const surface = color ?? GENERAL_COLOR;
      this.ribbon(band, a, b, side, BAND_W, TOP + 0.005 + lift, 0, on ? new THREE.Color(surface) : mix(surface, OFF, 0.7));
    });
    for (const [name, data] of [['frame', frame], ['band', band]]) {
      if (this[name]) {
        this.scene.remove(this[name]);
        this[name].geometry.dispose();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(data.col, 3));
      geo.computeVertexNormals();
      this[name] = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: name === 'band' ? 0.6 : 0.8, flatShading: true, side: THREE.DoubleSide }));
      this[name].receiveShadow = true;
      this[name].castShadow = name === 'frame';
      this.scene.add(this[name]);
    }
    // Legs every 1.5 tiles; a roller and its motor light at each end.
    let legs = 0;
    let ends = 0;
    for (const { a, b, side, on } of belts) {
      for (let s = a; s <= b && legs < MAX_LEGS; s += 1.5) this.place(this.legs, legs++, side, s, TOP / 2 - 0.02);
      for (const s of [a, b]) {
        if (ends >= 64) break;
        const p = this.lane(side)(s);
        this.q.setFromAxisAngle(this.up, -Math.atan2(p.dz, p.dx)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
        this.rollers.setMatrixAt(ends, this.m.compose(new THREE.Vector3(p.x, TOP - 0.01, p.z), this.q, this.one));
        this.place(this.lights, ends, side, s, TOP + 0.08);
        this.lights.setColorAt(ends, this.color.setHex(on ? 0xe8b90f : 0x7d8287));
        ends++;
      }
    }
    this.legs.count = legs;
    this.rollers.count = this.lights.count = ends;
    for (const m of [this.legs, this.rollers, this.lights]) m.instanceMatrix.needsUpdate = true;
    if (this.lights.instanceColor) this.lights.instanceColor.needsUpdate = true;
  }

  // A flat strip w wide along the lane from a to b (bending with the road), at height y, with sides h deep.
  ribbon(out, a, b, side, w, y, h, color) {
    const left = this.lane(side + w / 2);
    const right = this.lane(side - w / 2);
    const ss = bendsOf(this.road, a, b);
    const quad = (p, q, r, s) => {
      for (const v of [p, q, r, p, r, s]) {
        out.pos.push(...v);
        out.col.push(color.r, color.g, color.b);
      }
    };
    for (let i = 1; i < ss.length; i++) {
      const l0 = left(ss[i - 1]);
      const l1 = left(ss[i]);
      const r0 = right(ss[i - 1]);
      const r1 = right(ss[i]);
      quad([l0.x, y, l0.z], [r0.x, y, r0.z], [r1.x, y, r1.z], [l1.x, y, l1.z]);
      if (h) {
        quad([l0.x, y - h, l0.z], [l0.x, y, l0.z], [l1.x, y, l1.z], [l1.x, y - h, l1.z]);
        quad([r1.x, y - h, r1.z], [r1.x, y, r1.z], [r0.x, y, r0.z], [r0.x, y - h, r0.z]);
      }
    }
  }

  // crates: [{ s, side, productId }]; time: for the marks running along lit belts.
  update(crates, time) {
    const off = (time * MARK_SPEED) % MARK_GAP;
    const count = { light: 0, dark: 0 };
    for (const { a, b, side, color, on } of this.belts) {
      if (!on) continue;
      const which = color === null ? 'dark' : 'light';
      const mesh = which === 'dark' ? this.marksDark : this.marksLight;
      for (let s = a + off; s <= b && count[which] < MAX_MARKS; s += MARK_GAP) this.place(mesh, count[which]++, side, s, TOP + 0.012);
    }
    this.marksLight.count = count.light;
    this.marksDark.count = count.dark;
    const n = Math.min(MAX_CRATES, crates.length);
    for (let k = 0; k < n; k++) {
      const c = crates[k];
      this.place(this.crates, k, c.side, c.s, TOP + 0.06);
      this.place(this.lids, k, c.side, c.s, TOP + 0.12);
      this.lids.setColorAt(k, this.color.setHex(PRODUCTS[c.productId]?.color ?? 0xd9c08c));
    }
    this.crates.count = this.lids.count = n;
    for (const m of [this.marksLight, this.marksDark, this.crates, this.lids]) m.instanceMatrix.needsUpdate = true;
    if (n) this.lids.instanceColor.needsUpdate = true;
  }
}
