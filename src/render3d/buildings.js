// Every station's building in 3D (v7.0.0, phase 3 of docs/plan-3d.md): the Finca's own recipes (render3d/models.js)
// and, for the rest, an archetype chosen from what the station is (its Spanish name, the game's own data): a mill
// with its wheel, a kiln with smoke, a market stall with its awning, an open kitchen with the pot on the fire, a pier
// with its boat, a workshop, a factory shed, tanks, a barn with its fence, a greenhouse, a hotel, a church, a tower…
// Colors and small variations come from the station's id, so two stations of one archetype still differ. Each
// archetype builds around (0, 0), on a 3 × 3 footprint (−1.5 to 1.5).
import * as THREE from 'three';
import { STATIONS_BY_ID } from '../data/stations.js';
import { MATS, RECIPES, at, box, cyl, gable, house, mat, stationModel } from './models.js';

const PALETTE = [0x2e6fa8, 0xd9a21b, 0x3f8f4f, 0xb8322a, 0x7b3fa0, 0x1f7a7a, 0xc2571a, 0x8a5a3a];
const AWNINGS = [0xd23a4a, 0x2e6fa8, 0x3f8f4f, 0xd9a21b, 0x7b3fa0, 0xe8762a];
export const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const cache = new Map();
const tint = (c) => (cache.has(c) ? cache.get(c) : (cache.set(c, mat(c)), cache.get(c)));
const posts = (g, w, d, h, m = MATS.wood) => {
  for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) g.add(at(box(0.08, h, 0.08, m), x, h / 2, z));
};
// A striped awning (alternating color and white) over w × d at height y.
function awning(g, w, d, y, color, slope = 0.25) {
  const n = 6;
  for (let i = 0; i < n; i++) {
    const s = at(box(w / n, 0.05, d, i % 2 ? MATS.wall : tint(color)), -w / 2 + (i + 0.5) * (w / n), y, 0);
    s.rotation.x = -slope;
    g.add(s);
  }
}
const smoke = (g, x, y, z) => (g.userData.smokeFrom = new THREE.Vector3(x, y, z));

const ARCHETYPES = {
  mine(g) {
    // A mine or clay pit: a rocky mound with a timbered mouth, rails and a cart.
    const hill = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), MATS.rock ?? mat(0x8d8a82));
    hill.scale.set(1.3, 0.8, 1);
    g.add(at(hill, -0.2, 0.2, -0.5));
    g.add(at(box(0.7, 0.75, 0.15, MATS.muleDark), -0.1, 0.38, 0.4));
    for (const x of [-0.5, 0.3]) g.add(at(box(0.1, 0.85, 0.12, MATS.wood), x, 0.42, 0.45));
    g.add(at(box(0.95, 0.1, 0.12, MATS.wood), -0.1, 0.85, 0.45));
    for (const x of [-0.25, 0.05]) g.add(at(box(0.04, 0.03, 1.2, MATS.metal), x, 0.02, 1));
    g.add(at(box(0.45, 0.3, 0.35, MATS.metalDark), -0.1, 0.2, 1.1));
  },
  maloca(g) {
    // A maloca: a big round house with a conical thatch roof down to the ground.
    g.add(at(cyl(1.1, 1.1, 0.6, MATS.woodLight, 12), 0, 0.3, 0));
    g.add(at(new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.8, 12), mat(0xc9a86a)), 0, 1.45, 0));
    g.add(at(box(0.4, 0.5, 0.05, MATS.muleDark), 0, 0.25, 1.1));
  },
  bridge(g) {
    // A stone bridge over a stream.
    g.add(at(box(3, 0.05, 0.7, MATS.water), 0, 0.03, 0));
    const stone = mat(0xb9ae9a);
    g.add(at(box(0.8, 0.12, 2.6, stone), 0, 0.45, 0));
    for (const z of [-1, 1]) g.add(at(box(0.8, 0.45, 0.35, stone), 0, 0.22, z));
    for (const x of [-0.37, 0.37]) g.add(at(box(0.06, 0.2, 2.6, stone), x, 0.6, 0));
  },
  stage(g, h) {
    // A stage or parade float with bunting: fiestas, music, troupes.
    g.add(at(box(2.4, 0.4, 1.6, MATS.wood), 0, 0.2, -0.2));
    for (const x of [-1.1, 1.1]) g.add(at(box(0.08, 1.6, 0.08, MATS.wood), x, 1.2, -0.9));
    for (let i = 0; i < 8; i++) {
      const flag = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 3), tint(AWNINGS[(h + i) % AWNINGS.length]));
      flag.rotation.x = Math.PI;
      g.add(at(flag, -0.95 + i * 0.27, 1.75, -0.9));
    }
    g.add(at(box(2.2, 0.02, 0.02, MATS.wood), 0, 1.86, -0.9));
    for (let i = 0; i < 3; i++) g.add(at(cyl(0.1, 0.12, 0.4, tint(PALETTE[(h + i) % PALETTE.length])), -0.6 + i * 0.6, 0.6, -0.3));
  },
  house(g, h) {
    const trim = PALETTE[h % PALETTE.length];
    const w = 1.8 + (h % 5) * 0.12;
    g.add(at(house(w, 1.4 + ((h >>> 3) % 4) * 0.12, 1.1 + ((h >>> 7) % 3) * 0.1, trim, { roof: (h >>> 5) % 4 === 0 ? MATS.metalDark : MATS.roof, windows: 2 + ((h >>> 9) % 2) }), -0.1, 0, -0.1));
    if ((h >>> 13) % 3 === 1) g.add(at(cyl(0.3, 0.3, 0.8, MATS.metal), 1.05, 0.4, 0.9));
  },
  hall(g, h) {
    // Two stories with a wooden balcony: colonial houses, halls, museums.
    const trim = PALETTE[h % PALETTE.length];
    g.add(at(house(2.4, 1.6, 2, trim, { windows: 3 }), 0, 0, -0.2));
    g.add(at(box(2.2, 0.06, 0.35, MATS.wood), 0, 1.15, 0.78));
    for (let i = 0; i < 7; i++) g.add(at(box(0.04, 0.3, 0.04, MATS.wood), -1.05 + i * 0.35, 1.32, 0.93));
    g.add(at(box(2.2, 0.04, 0.04, MATS.wood), 0, 1.47, 0.93));
  },
  hotel(g, h) {
    ARCHETYPES.hall(g, h);
    g.add(at(box(0.9, 0.25, 0.05, tint(AWNINGS[h % AWNINGS.length])), 0, 2.15, 0.62));
    for (const x of [-1.25, 1.25]) g.add(at(cyl(0.18, 0.22, 0.35, MATS.brick), x, 0.18, 1.2));
  },
  stall(g, h) {
    // A market stall: a counter with produce under a striped awning.
    const color = AWNINGS[h % AWNINGS.length];
    posts(g, 1.8, 1.2, 1.2);
    awning(g, 2, 1.4, 1.25, color);
    g.add(at(box(1.8, 0.5, 0.5, MATS.woodLight), 0, 0.25, 0.3));
    for (let i = 0; i < 5; i++) g.add(at(box(0.25, 0.12, 0.22, tint(PALETTE[(h + i) % PALETTE.length])), -0.7 + i * 0.35, 0.56, 0.3));
    if (h % 2) g.add(at(house(1.2, 1, 0.9, PALETTE[(h >>> 3) % PALETTE.length], { windows: 1 }), 0.6, 0, -0.9));
  },
  market(g, h) {
    // A covered market: a wide roof on posts over rows of stalls.
    posts(g, 2.6, 2.2, 1.3);
    g.add(at(gable(2.6, 2.2, 0.6, MATS.roof), 0, 1.3, 0));
    for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) g.add(at(box(0.45, 0.4, 0.5, tint(AWNINGS[(h + i + r) % AWNINGS.length])), -0.9 + i * 0.6, 0.2, -0.5 + r * 1));
  },
  kitchen(g, h) {
    // An open kitchen: a shed on posts, a table and the pot over the fire, smoking.
    posts(g, 2, 1.6, 1.1);
    g.add(at(gable(2, 1.6, 0.5, MATS.roof), 0, 1.1, 0));
    g.add(at(box(1.1, 0.06, 0.6, MATS.woodLight), -0.3, 0.55, 0.2));
    for (const x of [-0.75, 0.15]) g.add(at(box(0.06, 0.55, 0.5, MATS.wood), x, 0.27, 0.2));
    g.add(at(box(0.6, 0.25, 0.6, MATS.brick), 0.6, 0.12, -0.3));
    g.add(at(cyl(0.22, 0.18, 0.28, MATS.metalDark), 0.6, 0.39, -0.3));
    const fire = at(box(0.3, 0.06, 0.3, mat(0xff8a2a, { emissive: 0xff6a00, emissiveIntensity: 0.8 })), 0.6, 0.26, -0.3);
    g.add(fire);
    smoke(g, 0.6, 0.6, -0.3);
    if ((h >>> 4) % 2) for (const x of [-0.7, 0.1]) g.add(at(box(0.3, 0.3, 0.3, MATS.wood), x, 0.15, 0.9));
  },
  table(g, h) {
    // A long table under a tree or a small roof.
    g.add(at(box(2, 0.06, 0.7, MATS.woodLight), 0, 0.55, 0.2));
    for (const x of [-0.9, 0.9]) g.add(at(box(0.06, 0.55, 0.6, MATS.wood), x, 0.27, 0.2));
    for (const z of [-0.35, 0.75]) g.add(at(box(1.8, 0.05, 0.2, MATS.wood), 0, 0.32, z));
    for (let i = 0; i < 5; i++) g.add(at(cyl(0.08, 0.08, 0.1, tint(AWNINGS[(h + i) % AWNINGS.length])), -0.8 + i * 0.4, 0.63, 0.2));
    if (h % 2) {
      g.add(at(cyl(0.1, 0.12, 1.4, MATS.trunk), 0.9, 0.7, -0.9));
      g.add(at(new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 0), MATS.leafLight), 0.9, 1.7, -0.9));
    } else {
      posts(g, 2.2, 1.2, 1.2);
      awning(g, 2.4, 1.4, 1.25, AWNINGS[h % AWNINGS.length], 0.1);
    }
  },
  oven(g, h) {
    // A clay kiln or smokehouse: a dome with its mouth, a shed for the firewood, smoke.
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), MATS.brick);
    dome.castShadow = dome.receiveShadow = true;
    g.add(at(dome, -0.3, 0, -0.1));
    g.add(at(box(0.35, 0.3, 0.1, MATS.muleDark), -0.3, 0.15, 0.62));
    g.add(at(cyl(0.12, 0.14, 0.6, MATS.brick), -0.3, 0.95, -0.1));
    smoke(g, -0.3, 1.3, -0.1);
    posts(g, 0.9, 0.8, 0.8);
    g.children.slice(-4).forEach((p) => p.position.x += 0.95);
    g.add(at(gable(1, 0.9, 0.3, MATS.roof), 0.95, 0.8, 0));
    for (let i = 0; i < 3; i++) {
      const log = at(cyl(0.06, 0.06, 0.7, MATS.wood), 0.95, 0.08 + i * 0.12, -0.2 + (i % 2) * 0.1);
      log.rotation.z = Math.PI / 2;
      g.add(log);
    }
    if ((h >>> 2) % 2) for (let i = 0; i < 3; i++) g.add(at(cyl(0.12, 0.09, 0.25, tint(0xb5532f)), -1 + i * 0.25, 0.12, 0.9));
  },
  mill(g, h) {
    g.add(at(house(1.7, 1.5, 1.2, PALETTE[h % PALETTE.length]), -0.3, 0, -0.2));
    const wheel = cyl(0.65, 0.65, 0.15, MATS.wood, 12);
    wheel.rotation.z = Math.PI / 2;
    g.add(at(wheel, 0.75, 0.7, 0.2));
    g.userData.wheel = wheel;
    if (h % 2) g.add(at(box(0.25, 0.05, 2.6, MATS.water), 0.95, 0.04, 0));
  },
  dryer(g) {
    for (const x of [-0.8, 0, 0.8]) g.add(at(box(0.6, 0.12, 2.2, MATS.wood), x, 0.06, 0));
    for (const x of [-0.8, 0, 0.8]) g.add(at(box(0.55, 0.02, 2.1, MATS.bean), x, 0.13, 0));
    for (const [x, z] of [[-1.2, -1.1], [1.2, -1.1], [-1.2, 1.1], [1.2, 1.1]]) g.add(at(box(0.08, 1, 0.08, MATS.wood), x, 0.5, z));
    const glass = gable(2.4, 2.3, 0.5, MATS.glass, 0.05);
    glass.castShadow = false;
    g.add(at(glass, 0, 1, 0));
  },
  dock(g, h) {
    // A wooden pier over a strip of water, with a boat tied to it and a shed.
    g.add(at(box(2.8, 0.05, 1.1, MATS.water), 0, 0.02, 0.8));
    g.add(at(box(0.5, 0.12, 1.6, MATS.woodLight), -0.4, 0.15, 0.6));
    for (const z of [0.1, 0.7, 1.3]) for (const x of [-0.62, -0.18]) g.add(at(box(0.06, 0.3, 0.06, MATS.wood), x, 0.08, z));
    const hull = at(box(1.1, 0.18, 0.4, tint(AWNINGS[h % AWNINGS.length])), 0.6, 0.12, 1);
    g.add(hull);
    g.add(at(box(0.9, 0.04, 0.3, MATS.woodLight), 0.6, 0.22, 1));
    g.add(at(house(1.4, 1, 0.9, PALETTE[h % PALETTE.length], { windows: 1 }), 0.4, 0, -0.8));
  },
  tanks(g, h) {
    // Tanks and vats: washing, brine, fermenting, pasteurizing, brewing.
    const metal = (h >>> 2) % 2 ? MATS.metal : MATS.woodLight;
    for (const [x, z, r] of [[-0.7, 0.3, 0.38], [0.15, 0.4, 0.32], [0.9, 0.2, 0.36]]) {
      g.add(at(cyl(r, r, 0.6, metal), x, 0.3, z));
      g.add(at(cyl(r * 0.9, r * 0.9, 0.02, MATS.water), x, 0.61, z));
    }
    g.add(at(house(1.6, 1, 1, PALETTE[h % PALETTE.length], { windows: 1, roof: MATS.metalDark }), -0.2, 0, -0.85));
  },
  barn(g, h) {
    // A barn with its corral fence: dairies, cheese, cattle.
    g.add(at(house(1.8, 1.3, 1.2, 0xb8322a, { windows: 1 }), -0.4, 0, -0.5));
    for (let i = 0; i <= 6; i++) g.add(at(box(0.06, 0.45, 0.06, MATS.wood), -1.3 + i * 0.43, 0.22, 1.2));
    for (const y of [0.18, 0.36]) g.add(at(box(2.6, 0.05, 0.04, MATS.wood), 0, y, 1.2));
    if (h % 2) g.add(at(cyl(0.3, 0.3, 1.4, MATS.metal), 1, 0.7, -0.6));
  },
  greenhouse(g, h) {
    const glass = gable(2.4, 1.8, 0.6, MATS.glass, 0.02);
    glass.castShadow = false;
    for (const [x, z] of [[-1.2, -0.9], [1.2, -0.9], [-1.2, 0.9], [1.2, 0.9]]) g.add(at(box(0.06, 0.8, 0.06, MATS.metal), x, 0.4, z));
    g.add(at(glass, 0, 0.8, 0));
    const flower = tint(AWNINGS[h % AWNINGS.length]);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) g.add(at(box(0.18, 0.18, 0.18, i % 2 ? MATS.leafLight : flower), -0.9 + i * 0.36, 0.09, -0.5 + r * 0.5));
  },
  workshop(g, h) {
    // A workshop: a house with an awning and a workbench in front.
    g.add(at(house(1.9, 1.3, 1.1, PALETTE[h % PALETTE.length]), 0, 0, -0.5));
    posts(g, 1.6, 0.6, 0.9);
    g.children.slice(-4).forEach((p) => p.position.z += 0.5);
    awning(g, 1.8, 0.8, 0.95, AWNINGS[(h >>> 3) % AWNINGS.length], 0.3);
    g.children.slice(-6).forEach((p) => p.position.z += 0.5);
    g.add(at(box(1.2, 0.08, 0.4, MATS.woodLight), 0, 0.5, 0.55));
    for (let i = 0; i < 3; i++) g.add(at(box(0.2, 0.15, 0.2, tint(PALETTE[(h + i) % PALETTE.length])), -0.4 + i * 0.4, 0.62, 0.55));
  },
  factory(g, h) {
    // A processing shed: long walls, metal roof, a chimney or a hopper, sacks or crates.
    g.add(at(box(2.4, 1.1, 1.6, MATS.wall), 0, 0.55, -0.2));
    g.add(at(box(2.42, 0.3, 1.62, tint(PALETTE[h % PALETTE.length])), 0, 0.15, -0.2));
    g.add(at(gable(2.4, 1.6, 0.45, MATS.metalDark), 0, 1.1, -0.2));
    g.add(at(box(0.7, 0.75, 0.05, MATS.metalDark), 0.5, 0.38, 0.61));
    for (let i = 0; i < 3; i++) g.add(at(box(0.3, 0.32, 0.04, MATS.window), -0.8 + i * 0.5, 0.75, 0.61));
    if (h % 2) {
      g.add(at(cyl(0.14, 0.16, 1.2, MATS.brick), -1, 1.5, -0.6));
      smoke(g, -1, 2.15, -0.6);
    } else g.add(at(cyl(0.3, 0.1, 0.6, MATS.metal), 1, 1.45, -0.5));
    for (let i = 0; i < 4; i++) g.add(at(box(0.3, 0.22, 0.2, MATS.sack), -1 + (i % 2) * 0.35, 0.11 + Math.floor(i / 2) * 0.22, 1));
  },
  church(g) {
    g.add(at(house(1.6, 2.2, 1.6, 0xd9c9a8, { windows: 2 }), 0.2, 0, -0.1));
    g.add(at(box(0.7, 2.8, 0.7, MATS.wall), -0.95, 1.4, 0.5));
    const cap = at(new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.7, 4), MATS.roof), -0.95, 3.15, 0.5);
    cap.rotation.y = Math.PI / 4;
    g.add(cap);
  },
  tower(g, h) {
    // A lookout tower or an airport's control tower, with a small hangar.
    g.add(at(box(0.6, 2.6, 0.6, MATS.wall), -0.8, 1.3, -0.6));
    g.add(at(box(0.9, 0.5, 0.9, MATS.glass), -0.8, 2.85, -0.6));
    g.add(at(box(1, 0.08, 1, MATS.metalDark), -0.8, 3.14, -0.6));
    const hangar = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.8, 10, 1, false, 0, Math.PI), MATS.metal);
    hangar.rotation.z = Math.PI / 2;
    hangar.rotation.y = Math.PI / 2;
    hangar.castShadow = hangar.receiveShadow = true;
    g.add(at(hangar, 0.6, 0, 0.3));
    g.add(at(box(0.6, 0.25, 0.05, tint(AWNINGS[h % AWNINGS.length])), -0.8, 2.3, -0.28));
  },
  tour(g, h) {
    // A tour office: a kiosk with its sign and a bench to wait.
    g.add(at(house(1.3, 1, 1, PALETTE[h % PALETTE.length], { windows: 1 }), -0.5, 0, -0.5));
    g.add(at(box(0.08, 1.4, 0.08, MATS.wood), 0.9, 0.7, 0.6));
    g.add(at(box(0.9, 0.45, 0.06, tint(AWNINGS[h % AWNINGS.length])), 0.9, 1.3, 0.6));
    g.add(at(box(1, 0.08, 0.3, MATS.woodLight), -0.2, 0.3, 0.8));
  },
};

// What each station is built as: the first rule its Spanish name (or id) matches.
const RULES = [
  [/mina|socav[oó]n|barranco|hoyo/, 'mine'],
  [/maloca/, 'maloca'],
  [/puente/, 'bridge'],
  [/desfile|d[ií]a de negros|d[ií]a de blancos|tarima|tablado|cabildo|amigo secreto|triqui|calle de las velitas|caja y guacharaca/, 'stage'],
  [/snorkel/, 'dock'],
  [/hornilla/, 'oven'],
  [/caney|tendedero/, 'dryer'],
  [/greca|caf[eé] del parque|helader|empanader|sal[oó]n de onces|servidora|fiambrer|pisillera|cocadas|palmar de cocos|papeler|tarjeter/, 'stall'],
  [/asador de vara|moqu[eé]n|tip[ií]t[ií]|marmita/, 'kitchen'],
  [/reba[nñ]o|chiquero|caballeriza|vereda|le[nñ]ero|jaulas/, 'barn'],
  [/tinas|cava|esterilizador|clarificador|malter[ií]a/, 'tanks'],
  [/descremad|descascarad|pulidora|despalillad|hiladora|trinchad|bru[nñ]idora|despacho|bultera|gaveras|cuarto fr[ií]o|llenadora|boncheo|morrales/, 'factory'],
  [/torno|trenzador|cardado|hilado|torcedor|golpeadero|pintores|repujado|curtiembre|alpargater|jarras|adobadero|cerer[ií]a|galer[ií]a/, 'workshop'],
  [/posada|parador|fama/, 'hall'],
  [/salida a (las ballenas|los delfines)|paseo a johnny/, 'dock'],
  [/salida|excursi/, 'tour'],
  [/hotel/, 'hotel'],
  [/iglesia|capilla|catedral|novena/, 'church'],
  [/mesa/, 'table'],
  [/plaza de mercado|paloquemao|mercado/, 'market'],
  [/aeropuerto|funicular|mirador|faro|torre|llegada/, 'tower'],
  [/muelle|lancha|canoa|puerto|malec[oó]n|pesca|bah[ií]a|barco|piangua/, 'dock'],
  [/horno|barro|ahumader|alfar|gachas|ladrill|teja|calera|carb[oó]n/, 'oven'],
  [/cocina|fog[oó]n|olla|paila|almuerzo|desayuno|asader|fritanga|patac|budare|fonda|restaurante|chocolater|parrilla|piquete|ceviche|sancocho/, 'kitchen'],
  [/puesto|toldo|tienda|jugos|dulcer|cafeter|lonchera|florister|carpa|kiosco|despensa|fiambrera|cucurucho|recuerdos|venta|caseta|vitrina|terraza/, 'stall'],
  [/molino|molienda|trapiche|desgranad|rallador|prensa/, 'mill'],
  [/secader|secado|marquesina|tendal|asolead/, 'dryer'],
  [/lavader|lavado|tanque|fermenta|salmuera|remojo|beneficiadero|limpieza|estanque|saladero|pozo|cuajader|pasteur|envasad|cervec|destil|evapora|pila/, 'tanks'],
  [/hato|establo|corral|queso|queser|desposte|potrero|orde[nñ]|lecher|porqueriz|gallin|sabana/, 'barn'],
  [/flores|fresas|huerta|vivero|invernadero|rosa|semiller/, 'greenhouse'],
  [/taller|telar|m[aá]scara|molde|cuero|werregue|canast|cajoner|tejed|sombrer|mochila|hamac|artesan|marimonda|congo|acorde[oó]n|tallad|costur|bordad|ruana/, 'workshop'],
  [/empacad|clasificad|seleccionad|filetead|batidora|pelador|despulpad|trillad|desfibrad|cortador|tostad|f[aá]brica|planta|procesad|empaque|embotell|enlatad|pulverizad|centr[ií]fug/, 'factory'],
  [/casa|colonial|museo|pabell[oó]n|recinto|feria|club|escuela|biblioteca/, 'hall'],
];
export function archetypeOf(id) {
  const name = `${STATIONS_BY_ID[id]?.name ?? ''} ${id}`.toLowerCase();
  return RULES.find(([re]) => re.test(name))?.[1] ?? 'house';
}
export const ARCHETYPE_NAMES = Object.keys(ARCHETYPES);

// A built station: the Finca's own recipe or its archetype, centered on its 3 × 3 footprint.
export function buildingModel(id, w = 3, d = 3) {
  if (RECIPES[id]) return stationModel(id, w, d);
  const g = new THREE.Group();
  ARCHETYPES[archetypeOf(id)](g, hash(id));
  g.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
  g.position.set(w / 2, 0, d / 2);
  const holder = new THREE.Group();
  holder.add(g);
  holder.userData.smokeFrom = g.userData.smokeFrom?.clone().add(g.position);
  holder.userData.wheel = g.userData.wheel;
  holder.userData.archetype = archetypeOf(id);
  return holder;
}
