// Low-poly kit for the 3D view (v7.0.0, from the proof of concept): a few shared parts (walls, gable roofs, tanks, chimneys,
// coffee bushes, palms, mules, the Willys) put together into each station by a short recipe (the Finca's so far;
// the rest a house told apart by its id), instead of the hand-drawn 2D art. One tile is one unit; y is up; a station's footprint starts at its (x, z) corner.
import * as THREE from 'three';

export const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true, ...extra });
export const MATS = {
  wall: mat(0xf4efe3),
  roof: mat(0xb5532f),
  roofDark: mat(0x8e3f24),
  wood: mat(0x7a4b2a),
  woodLight: mat(0xa77a4e),
  door: mat(0x2f6b3f),
  window: mat(0x3a3f4a, { emissive: 0x000000 }),
  metal: mat(0x9aa4ad, { metalness: 0.4, roughness: 0.5 }),
  metalDark: mat(0x5d666e, { metalness: 0.4, roughness: 0.55 }),
  brick: mat(0xa65a3d),
  water: mat(0x4f8fb8, { roughness: 0.2, metalness: 0.1 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xcfe8f2, transparent: true, opacity: 0.35, roughness: 0.1 }),
  bean: mat(0xc9a36b),
  leaf: mat(0x2f6b2f),
  leafLight: mat(0x4b8a3a),
  cherry: mat(0xc0282d),
  trunk: mat(0x8b7d6b),
  mule: mat(0x6b4a33),
  muleDark: mat(0x3f2b1e),
  sack: mat(0xd8c59a),
  jeep: mat(0x2f5d3a),
  tire: mat(0x222222),
  smoke: new THREE.MeshStandardMaterial({ color: 0xdddddd, transparent: true, opacity: 0.5, roughness: 1 }),
};
// Colonial trims (zócalo, doors, windows) by station: the colors of the Eje Cafetero's houses.
const TRIM = { wetmill: 0x2e6fa8, dryer: 0xd9a21b, huller: 0x3f8f4f, roaster: 0xb8322a, grinder: 0x7b3fa0, packer: 0x1f7a7a, composter: 0x6b8e23, warehouse: 0xb8322a };

export const box = (w, h, d, m) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};
export const cyl = (r1, r2, h, m, seg = 10) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};
export const at = (obj, x, y, z) => (obj.position.set(x, y, z), obj);

// A gable roof (a triangular prism) over a w × d box, ridge along x.
export function gable(w, d, h, m, overhang = 0.15) {
  const W = w / 2 + overhang;
  const D = d / 2 + overhang;
  const g = new THREE.BufferGeometry();
  const v = [
    -W, 0, -D, W, 0, -D, W, h, 0, -W, 0, -D, W, h, 0, -W, h, 0, // back slope
    -W, 0, D, W, h, 0, W, 0, D, -W, 0, D, -W, h, 0, W, h, 0, // front slope
    -W, 0, -D, -W, h, 0, -W, 0, D, W, 0, -D, W, 0, D, W, h, 0, // gable ends
  ];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, m);
  mesh.material.side = THREE.DoubleSide;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// A whitewashed house with a colored zócalo, door and windows and a tile roof: the kit's basic building.
export function house(w, d, h, trim, { roof = MATS.roof, windows = 2 } = {}) {
  const g = new THREE.Group();
  const trimMat = mat(trim);
  g.add(at(box(w, h, d, MATS.wall), 0, h / 2, 0));
  g.add(at(box(w + 0.02, 0.35, d + 0.02, trimMat), 0, 0.175, 0));
  g.add(at(box(0.36, 0.7, 0.04, trimMat), 0, 0.35 + 0.02, d / 2 + 0.02));
  for (let i = 0; i < windows; i++) {
    const x = (i - (windows - 1) / 2) * (w / windows) + (windows === 1 ? 0.6 : 0);
    if (Math.abs(x) < 0.3) continue;
    const win = at(box(0.3, 0.32, 0.04, MATS.window), x, h * 0.6, d / 2 + 0.02);
    win.userData.window = true;
    g.add(win);
    g.add(at(box(0.36, 0.05, 0.06, trimMat), x, h * 0.6 - 0.2, d / 2 + 0.03));
  }
  g.add(at(gable(w, d, 0.7, roof), 0, h, 0));
  return g;
}

// Each Finca station from the kit (footprint 3 × 3 tiles).
export const RECIPES = {
  wetmill(g, t) {
    g.add(at(house(1.6, 1.4, 1.1, t), -0.4, 0, -0.3));
    for (const [x, z] of [[0.75, 0.2], [0.75, 0.95]]) {
      g.add(at(cyl(0.32, 0.32, 0.5, MATS.metal), x, 0.25, z));
      g.add(at(cyl(0.29, 0.29, 0.02, MATS.water), x, 0.5, z));
    }
    g.add(at(box(2.4, 0.08, 0.25, MATS.water), 0, 0.05, 1.2)); // the water channel
  },
  dryer(g) {
    for (const x of [-0.8, 0, 0.8]) g.add(at(box(0.6, 0.12, 2.2, MATS.wood), x, 0.06, 0));
    for (const x of [-0.8, 0, 0.8]) g.add(at(box(0.55, 0.02, 2.1, MATS.bean), x, 0.13, 0));
    for (const [x, z] of [[-1.2, -1.1], [1.2, -1.1], [-1.2, 1.1], [1.2, 1.1]]) g.add(at(box(0.08, 1, 0.08, MATS.wood), x, 0.5, z));
    const glass = gable(2.4, 2.3, 0.5, MATS.glass, 0.05);
    glass.castShadow = false;
    g.add(at(glass, 0, 1, 0));
  },
  huller(g, t) {
    g.add(at(house(2, 1.6, 1.2, t, { roof: MATS.metalDark }), 0, 0, -0.2));
    g.add(at(cyl(0.25, 0.4, 0.7, MATS.metal), 0.9, 1.3, 0.7));
  },
  roaster(g, t) {
    const h = house(1.9, 1.6, 1.2, t);
    h.children[0].material = MATS.brick;
    g.add(at(h, -0.2, 0, -0.1));
    const chimney = at(box(0.35, 1.4, 0.35, MATS.brick), 0.7, 1.4, -0.4);
    g.add(chimney);
    g.userData.smokeFrom = new THREE.Vector3(0.7, 2.2, -0.4);
  },
  grinder(g, t) {
    g.add(at(house(1.7, 1.5, 1.2, t), -0.3, 0, -0.2));
    const wheel = cyl(0.65, 0.65, 0.15, MATS.wood, 12);
    wheel.rotation.z = Math.PI / 2;
    g.add(at(wheel, 0.75, 0.7, 0.2));
    g.userData.wheel = wheel;
  },
  packer(g, t) {
    g.add(at(house(2.2, 1.7, 1.2, t, { windows: 3 }), 0, 0, -0.2));
    for (let i = 0; i < 4; i++) g.add(at(box(0.3, 0.22, 0.2, MATS.sack), -0.6 + (i % 2) * 0.35, 0.11 + Math.floor(i / 2) * 0.22, 1.05));
  },
  composter(g) {
    for (const x of [-0.7, 0.1, 0.9]) {
      g.add(at(box(0.7, 0.4, 1.4, MATS.wood), x, 0.2, 0));
      g.add(at(box(0.6, 0.05, 1.3, MATS.muleDark), x, 0.41, 0));
    }
  },
};

// (v7.0.0) A station without its own recipe yet: a house whose trim, size, roof and chimney come from its id, so
// neighbours differ until each gets its recipe (docs/plan-3d.md, phase 3).
const PALETTE = [0x2e6fa8, 0xd9a21b, 0x3f8f4f, 0xb8322a, 0x7b3fa0, 0x1f7a7a, 0xc2571a, 0x8a5a3a];
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
function generic(g, id) {
  const h = hash(id);
  const w = 1.8 + (h % 5) * 0.12;
  const d = 1.4 + ((h >>> 3) % 4) * 0.12;
  const roof = (h >>> 5) % 4 === 0 ? MATS.metalDark : MATS.roof;
  g.add(at(house(w, d, 1.1 + ((h >>> 7) % 3) * 0.1, PALETTE[h % PALETTE.length], { roof, windows: 2 + ((h >>> 9) % 2) }), -0.1, 0, -0.1));
  if ((h >>> 11) % 3 === 0) g.add(at(box(0.3, 1.2, 0.3, MATS.brick), w / 2 - 0.3, 1.3, -0.4));
  if ((h >>> 13) % 3 === 1) g.add(at(cyl(0.3, 0.3, 0.8, MATS.metal), 1.05, 0.4, 0.9));
}

// A built station: its recipe centered on its 3 × 3 footprint.
export function stationModel(id, w = 3, d = 3) {
  const g = new THREE.Group();
  if (RECIPES[id]) RECIPES[id](g, TRIM[id] ?? 0x8a5a3a);
  else generic(g, id);
  g.position.set(w / 2, 0, d / 2);
  const holder = new THREE.Group();
  holder.add(g);
  holder.userData.smokeFrom = g.userData.smokeFrom?.clone().add(g.position);
  holder.userData.wheel = g.userData.wheel;
  return holder;
}

// The warehouse: a long barn with a wide door and the zone's sign colors.
export function warehouseModel(w, d) {
  const g = new THREE.Group();
  const h = house(w - 0.4, d - 0.6, 1.5, TRIM.warehouse, { windows: 3 });
  g.add(at(h, w / 2, 0, d / 2));
  g.add(at(box(0.9, 1, 0.05, MATS.wood), w / 2, 0.5, d - 0.27));
  return g;
}

// A plot not built yet: a fenced patch of turned earth.
export function emptyPlot() {
  const g = new THREE.Group();
  g.add(at(box(2.6, 0.04, 2.6, mat(0x8a6a48)), 1.5, 0.02, 1.5));
  for (let i = 0; i <= 6; i++) {
    for (const [x, z] of [[0.2 + i * 0.43, 0.2], [0.2 + i * 0.43, 2.8], [0.2, 0.2 + i * 0.43], [2.8, 0.2 + i * 0.43]]) g.add(at(box(0.05, 0.3, 0.05, MATS.wood), x, 0.15, z));
  }
  return g;
}

// Instanced bushes in rows, with their fruit: the Cafetal's coffee (red cherries) by default; (v7.0.0) any other
// source's crop with its own leaf and fruit colors until it has its own model.
export function coffeeField(w, d, rng, { leaf = MATS.leaf, fruit = MATS.cherry } = {}) {
  const g = new THREE.Group();
  const bushes = [];
  for (let x = 0.5; x < w; x += 0.7) for (let z = 0.6; z < d; z += 0.9) bushes.push([x + (rng() - 0.5) * 0.12, z + (rng() - 0.5) * 0.12]);
  const geo = new THREE.IcosahedronGeometry(0.32, 0);
  const leaves = new THREE.InstancedMesh(geo, leaf, bushes.length);
  const cherries = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.06, 0), fruit, bushes.length * 3);
  leaves.castShadow = leaves.receiveShadow = true;
  const m = new THREE.Matrix4();
  bushes.forEach(([x, z], i) => {
    const s = 0.85 + rng() * 0.3;
    m.compose(new THREE.Vector3(x, 0.3 * s, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rng() * 6, 0)), new THREE.Vector3(s, s * 1.15, s));
    leaves.setMatrixAt(i, m);
    for (let k = 0; k < 3; k++) {
      const a = rng() * Math.PI * 2;
      m.makeTranslation(x + Math.cos(a) * 0.26 * s, (0.2 + rng() * 0.25) * s, z + Math.sin(a) * 0.26 * s);
      cherries.setMatrixAt(i * 3 + k, m);
    }
  });
  g.add(leaves, cherries);
  return g;
}

// Instanced trees on open ground: Quindío wax palms (tall, thin) and round guamos.
export function trees(spots, rng) {
  const g = new THREE.Group();
  const palms = spots.filter(() => rng() < 0.45);
  const round = spots.filter((s) => !palms.includes(s));
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.09, 1, 6), MATS.trunk, palms.length + round.length);
  const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(0.5, 0.3, 7), MATS.leafLight, palms.length);
  const ball = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.6, 0), MATS.leaf, round.length);
  for (const x of [trunk, crown, ball]) x.castShadow = true;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  palms.forEach(([x, z], i) => {
    const h = 2.2 + rng() * 0.9;
    m.compose(new THREE.Vector3(x, h / 2, z), q, new THREE.Vector3(1, h, 1));
    trunk.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(x, h, z), q.clone().setFromEuler(new THREE.Euler(Math.PI, rng() * 6, 0)), new THREE.Vector3(1, 1, 1));
    crown.setMatrixAt(i, m);
  });
  round.forEach(([x, z], i) => {
    const s = 0.8 + rng() * 0.6;
    m.compose(new THREE.Vector3(x, 0.6 * s, z), q, new THREE.Vector3(1.4, 1.2 * s, 1.4));
    trunk.setMatrixAt(palms.length + i, m);
    m.compose(new THREE.Vector3(x, 1.4 * s, z), q, new THREE.Vector3(s, s * 0.9, s));
    ball.setMatrixAt(i, m);
  });
  g.add(trunk, crown, ball);
  return g;
}

// A mule with its pack: the sacks show while it carries cargo.
export function muleModel() {
  const g = new THREE.Group();
  const body = at(box(0.42, 0.2, 0.18, MATS.mule), 0, 0.32, 0);
  const head = at(box(0.16, 0.14, 0.12, MATS.mule), 0.27, 0.45, 0);
  head.rotation.z = -0.5;
  const ears = at(box(0.04, 0.1, 0.1, MATS.muleDark), 0.3, 0.55, 0);
  const legs = [-0.15, 0.15].flatMap((x) => [-0.06, 0.06].map((z) => at(box(0.05, 0.24, 0.05, MATS.muleDark), x, 0.12, z)));
  const sacks = new THREE.Group();
  for (const z of [-0.13, 0.13]) sacks.add(at(box(0.22, 0.16, 0.08, MATS.sack), 0, 0.36, z));
  g.add(body, head, ears, ...legs, sacks);
  g.userData = { sacks, legs };
  return g;
}

// The Willys jeep.
export function jeepModel() {
  const g = new THREE.Group();
  g.add(at(box(0.9, 0.22, 0.48, MATS.jeep), 0, 0.3, 0));
  g.add(at(box(0.35, 0.22, 0.46, MATS.jeep), 0.18, 0.5, 0));
  g.add(at(box(0.05, 0.18, 0.44, MATS.glass), 0.36, 0.52, 0));
  g.add(at(box(0.4, 0.12, 0.44, MATS.sack), -0.25, 0.47, 0));
  for (const x of [-0.3, 0.3]) for (const z of [-0.24, 0.24]) {
    const tire = cyl(0.12, 0.12, 0.08, MATS.tire, 10);
    tire.rotation.x = Math.PI / 2;
    g.add(at(tire, x, 0.12, z));
  }
  return g;
}
