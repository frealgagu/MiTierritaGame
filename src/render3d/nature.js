// Vegetation and crops for the 3D map (v7.0.0, phase 2 of docs/plan-3d.md): low-poly kinds (trees, palms, cactus,
// rocks, agave, banana, stalks, small plants, animals…) drawn as instanced meshes, so a zone with hundreds of plants
// costs a few draw calls. A kind is a list of parts (geometry, material, placement in the plant's own space); every
// plant of a kind is one transform (position, turn, size) applied to all of its parts.
import * as THREE from 'three';

const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...extra });
const MAT = {
  trunk: flat(0x8b7d6b),
  bark: flat(0x6b4a2e),
  leaf: flat(0x2f6b2f),
  leafLight: flat(0x4b8a3a),
  leafDry: flat(0x7a8a3a),
  palm: flat(0x3f8a3a),
  pine: flat(0x2c5a34),
  cactus: flat(0x4e8a4a),
  agave: flat(0x5f8f80),
  rock: flat(0x8d8a82),
  rockDark: flat(0x6f6a60),
  banana: flat(0x58a23c),
  coconut: flat(0x6b4a2e),
  lamp: flat(0x3a3a3a),
  bulb: flat(0xfff1c0, { emissive: 0xffc864, emissiveIntensity: 0 }),
  cow: flat(0xf2eee6),
  spot: flat(0x2a2522),
  sheep: flat(0xeeeae0),
  pig: flat(0xe8a0a0),
  dark: flat(0x3a2a22),
  wall: flat(0xf4efe3),
  roof: flat(0xb5532f),
  brick: flat(0xa65a3d),
  slab: flat(0x8a8780),
  glassDark: flat(0x3a3f4a),
};
export const BULB = MAT.bulb; // lit at night by View3D

const m4 = (x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const G = {
  ico: new THREE.IcosahedronGeometry(0.5, 0),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cone: new THREE.ConeGeometry(0.5, 1, 6),
  box: new THREE.BoxGeometry(1, 1, 1),
  dodeca: new THREE.DodecahedronGeometry(0.5, 0),
  prism: (() => {
    // A unit gable roof: ridge along x, from y = 0 to y = 1, 1 × 1 at its base.
    const v = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 0, -0.5, 0.5, 1, 0, -0.5, 1, 0, -0.5, 0, 0.5, 0.5, 1, 0, 0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 1, 0, 0.5, 1, 0, -0.5, 0, -0.5, -0.5, 1, 0, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 1, 0];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    geo.computeVertexNormals();
    return geo;
  })(),
};
// Every material a part can take is cached by color, so plants of the same color share one.
const tinted = new Map();
const tint = (color) => {
  if (!tinted.has(color)) tinted.set(color, flat(color));
  return tinted.get(color);
};

// The kinds: parts as [geometry, material, matrix]. Sizes are in tiles; the base sits at y = 0.
const KINDS = {
  tree: (o = {}) => [[G.cyl, MAT.trunk, m4(0, 0.4, 0, 0.12, 0.8, 0.12)], [G.ico, tint(o.leaf ?? 0x2f6b2f), m4(0, 1.05, 0, 1.15, 0.95, 1.15)]],
  bigtree: (o = {}) => [[G.cyl, MAT.bark, m4(0, 0.7, 0, 0.22, 1.4, 0.22)], [G.ico, tint(o.leaf ?? 0x2a5f2a), m4(0, 1.8, 0, 2, 1.3, 2)], [G.ico, tint(o.leaf ?? 0x2a5f2a), m4(0.4, 2.3, 0.2, 1.3, 0.9, 1.3)]],
  fruittree: (o = {}) => [[G.cyl, MAT.trunk, m4(0, 0.3, 0, 0.1, 0.6, 0.1)], [G.ico, tint(o.leaf ?? 0x3a7a32), m4(0, 0.85, 0, 0.95, 0.8, 0.95)], [G.ico, tint(o.fruit ?? 0xe89a2a), m4(0.35, 0.75, 0.2, 0.14, 0.14, 0.14)], [G.ico, tint(o.fruit ?? 0xe89a2a), m4(-0.3, 0.9, -0.2, 0.14, 0.14, 0.14)], [G.ico, tint(o.fruit ?? 0xe89a2a), m4(0.05, 0.65, -0.38, 0.14, 0.14, 0.14)]],
  waxpalm: () => [[G.cyl, MAT.trunk, m4(0, 1.3, 0, 0.1, 2.6, 0.1)], [G.cone, MAT.palm, m4(0, 2.65, 0, 1, 0.3, 1, Math.PI)]],
  coconut: (o = {}) => [[G.cyl, MAT.trunk, m4(0.12, 0.9, 0, 0.1, 1.8, 0.1, 0, 0, -0.12)], [G.cone, tint(o.leaf ?? 0x3f8a3a), m4(0.22, 1.85, 0, 1.3, 0.35, 1.3, Math.PI)], [G.ico, MAT.coconut, m4(0.22, 1.7, 0.12, 0.14, 0.14, 0.14)], [G.ico, MAT.coconut, m4(0.12, 1.7, -0.1, 0.14, 0.14, 0.14)]],
  pine: () => [[G.cyl, MAT.bark, m4(0, 0.3, 0, 0.1, 0.6, 0.1)], [G.cone, MAT.pine, m4(0, 1.35, 0, 0.8, 2.1, 0.8)]],
  cactus: () => [[G.cyl, MAT.cactus, m4(0, 0.45, 0, 0.18, 0.9, 0.18)], [G.cyl, MAT.cactus, m4(0.16, 0.55, 0, 0.12, 0.4, 0.12)], [G.cyl, MAT.cactus, m4(-0.15, 0.5, 0, 0.12, 0.35, 0.12)]],
  rock: () => [[G.dodeca, MAT.rock, m4(0, 0.12, 0, 0.6, 0.35, 0.5)], [G.dodeca, MAT.rockDark, m4(0.25, 0.08, 0.15, 0.3, 0.2, 0.3)]],
  agave: (o = {}) => [0, 1, 2, 3, 4, 5].map((k) => [G.cone, tint(o.leaf ?? 0x5f8f80), m4(Math.cos(k) * 0.12, 0.25, Math.sin(k) * 0.12, 0.12, 0.6, 0.12, Math.sin(k) * 0.5, 0, Math.cos(k) * 0.5)]),
  banana: () => [[G.cyl, MAT.leafDry, m4(0, 0.5, 0, 0.1, 1, 0.1)], ...[0, 1, 2, 3].map((k) => [G.box, MAT.banana, m4(Math.cos(k * 1.6) * 0.3, 1.05, Math.sin(k * 1.6) * 0.3, 0.7, 0.04, 0.2, 0, -k * 1.6, 0.4)])],
  bush: (o = {}) => [[G.ico, tint(o.leaf ?? 0x3f7a32), m4(0, 0.25, 0, 0.6, 0.5, 0.6)], ...(o.flower ? [[G.ico, tint(o.flower), m4(0.18, 0.42, 0.1, 0.12, 0.12, 0.12)], [G.ico, tint(o.flower), m4(-0.15, 0.4, -0.12, 0.12, 0.12, 0.12)]] : [])],
  stalk: (o = {}) => [[G.cyl, tint(o.leaf ?? 0x6fa83a), m4(0, (o.h ?? 1) / 2, 0, 0.05, o.h ?? 1, 0.05)], [G.box, tint(o.leaf ?? 0x6fa83a), m4(0, (o.h ?? 1) * 0.55, 0, 0.45, 0.03, 0.08, 0, 0.6, 0.5)], ...(o.top ? [[G.cone, tint(o.top), m4(0, (o.h ?? 1) + 0.1, 0, 0.1, 0.25, 0.1)]] : [])],
  tuft: (o = {}) => [[G.cone, tint(o.leaf ?? 0x5f9a3a), m4(0, 0.12, 0, 0.2, 0.25, 0.2)]],
  mound: (o = {}) => [[G.cone, tint(o.color ?? 0x8a5a32), m4(0, 0.15, 0, 0.5, 0.3, 0.5)]],
  lamp: () => [[G.cyl, MAT.lamp, m4(0, 0.6, 0, 0.04, 1.2, 0.04)], [G.box, BULB, m4(0, 1.25, 0, 0.14, 0.14, 0.14)]],
  cow: () => [[G.box, MAT.cow, m4(0, 0.35, 0, 0.55, 0.28, 0.25)], [G.box, MAT.spot, m4(0.05, 0.42, 0, 0.25, 0.15, 0.26)], [G.box, MAT.cow, m4(0.33, 0.45, 0, 0.15, 0.15, 0.15)], ...[-0.2, 0.2].flatMap((x) => [-0.08, 0.08].map((z) => [G.box, MAT.dark, m4(x, 0.11, z, 0.06, 0.22, 0.06)]))],
  sheep: () => [[G.ico, MAT.sheep, m4(0, 0.3, 0, 0.45, 0.3, 0.3)], [G.box, MAT.dark, m4(0.25, 0.35, 0, 0.12, 0.12, 0.1)], ...[-0.12, 0.12].flatMap((x) => [-0.06, 0.06].map((z) => [G.box, MAT.dark, m4(x, 0.08, z, 0.04, 0.16, 0.04)]))],
  pig: () => [[G.box, MAT.pig, m4(0, 0.2, 0, 0.42, 0.22, 0.24)], [G.box, MAT.pig, m4(0.25, 0.22, 0, 0.12, 0.14, 0.14)], ...[-0.12, 0.12].flatMap((x) => [-0.07, 0.07].map((z) => [G.box, MAT.pig, m4(x, 0.05, z, 0.05, 0.1, 0.05)]))],
  mangrove: () => [...[0, 1, 2, 3].map((k) => [G.cyl, MAT.bark, m4(Math.cos(k * 1.6) * 0.2, 0.25, Math.sin(k * 1.6) * 0.2, 0.04, 0.5, 0.04, Math.sin(k * 1.6) * 0.4, 0, Math.cos(k * 1.6) * 0.4)]), [G.ico, MAT.leaf, m4(0, 0.85, 0, 1, 0.6, 1)]],
  lily: (o = {}) => [[G.cyl, tint(o.leaf ?? 0x5e9a3c), m4(0, 0.01, 0, 0.5, 0.02, 0.5)], ...(o.flower ? [[G.ico, tint(o.flower), m4(0.1, 0.06, 0, 0.1, 0.08, 0.1)]] : [])],
  // Town houses: whitewashed walls, a colored zócalo and door, a tile roof; and Bogotá's brick blocks.
  cottage: (o = {}) => [[G.box, MAT.wall, m4(0, 0.45, 0, 1.1, 0.9, 0.85)], [G.box, tint(o.trim ?? 0x2e6fa8), m4(0, 0.12, 0, 1.12, 0.24, 0.87)], [G.box, tint(o.trim ?? 0x2e6fa8), m4(0, 0.3, 0.43, 0.22, 0.5, 0.02)], [G.prism, MAT.roof, m4(0, 0.9, 0, 1.3, 0.45, 1.05)]],
  block: () => [[G.box, MAT.brick, m4(0, 0.9, 0, 1.2, 1.8, 1)], [G.box, MAT.slab, m4(0, 1.82, 0, 1.25, 0.06, 1.05)], ...[0.35, 0.95, 1.5].flatMap((y) => [-0.3, 0.3].map((x) => [G.box, MAT.glassDark, m4(x, y, 0.505, 0.22, 0.25, 0.02)]))],
  frailejon: () => [[G.cyl, MAT.leafDry, m4(0, 0.4, 0, 0.1, 0.8, 0.1)], [G.ico, tint(0xa7b27a), m4(0, 0.85, 0, 0.45, 0.3, 0.45)]],
};

// Instanced plants of one kind at `spots` ([x, z, scale, turn]), with the kind's options.
export function plants(kind, spots, options = {}) {
  const g = new THREE.Group();
  if (!spots.length) return g;
  const parts = KINDS[kind](options);
  const place = new THREE.Matrix4();
  const out = new THREE.Matrix4();
  for (const [geo, mat, local] of parts) {
    const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
    mesh.castShadow = !['tuft', 'lily'].includes(kind);
    mesh.receiveShadow = true;
    spots.forEach(([x, z, s = 1, turn = 0, y = 0], i) => {
      place.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), new THREE.Vector3(s, s, s));
      mesh.setMatrixAt(i, out.multiplyMatrices(place, local));
    });
    g.add(mesh);
  }
  return g;
}
export const KIND_NAMES = Object.keys(KINDS);
