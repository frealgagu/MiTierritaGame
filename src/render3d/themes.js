// What each kind of zone looks like in 3D (v7.0.0, phase 2 of docs/plan-3d.md), by its theme (data/zones: `theme`,
// and `style` for the towns): the color of its grass, what grows on its source's field (the «farm» tiles) and what
// is scattered over open ground. A zone builds it with `zoneNature`, using render3d/nature.js.
//   grass: ground color. soil: the field's color. field: [kind, options, spacing] of what grows on it, or
//   'water' / 'paving'. decor: [kind, chance per open tile, options] scattered over open grass.
import * as THREE from 'three';
import { waterMaterial } from './sky.js';
import { plants } from './nature.js';

const LUSH = 0x6fa548;
const DRY = 0x9aa858;
const SAVANNA = 0xa3ae55;
const COLD = 0x7a9a5a;
const TROPIC = 0x5a9a3c;
const RED_FLOWERS = { leaf: 0x3f7a32, flower: 0xd23a4a };

export const THEMES = {
  coffee: { grass: LUSH, soil: 0x5d7f3a, field: ['bush', { leaf: 0x2f6b2f, flower: 0xc0282d }, 0.75], decor: [['waxpalm', 0.035], ['tree', 0.05], ['banana', 0.02]] },
  cane: { grass: LUSH, soil: 0x7a6a3a, field: ['stalk', { leaf: 0x8fbf4a, h: 1.3 }, 0.45], decor: [['tree', 0.06], ['waxpalm', 0.02]] },
  dairy: { grass: COLD, soil: 0x6f9a48, field: ['cow', {}, 2.4, 'pasture'], decor: [['pine', 0.06], ['rock', 0.02]] },
  cacao: { grass: TROPIC, soil: 0x6b5a32, field: ['fruittree', { leaf: 0x2f6b2f, fruit: 0xd9a21b }, 1.3], decor: [['tree', 0.07], ['banana', 0.03]] },
  corn: { grass: LUSH, soil: 0x7a5a32, field: ['stalk', { leaf: 0x6fa83a, h: 1.1, top: 0xe8c84a }, 0.5], decor: [['tree', 0.05]] },
  town: { grass: LUSH, soil: 0xc9b99a, field: 'paving', decor: [['house', 0.05], ['tree', 0.04, { leaf: 0xd9a21b }], ['lamp', 0.015]] },
  guava: { grass: DRY, soil: 0x8a6a3a, field: ['fruittree', { leaf: 0x4b7a32, fruit: 0xe8e06a }, 1.3], decor: [['agave', 0.05], ['rock', 0.03], ['cactus', 0.015], ['tree', 0.03, { leaf: 0x5a7a32 }]] },
  tobacco: { grass: DRY, soil: 0x8a6a3a, field: ['bush', { leaf: 0x6a9a3a, flower: 0xe8a0b8 }, 0.8], decor: [['agave', 0.05], ['rock', 0.03], ['cactus', 0.02]] },
  fique: { grass: DRY, soil: 0x9a7a4a, field: ['agave', {}, 0.9], decor: [['agave', 0.07], ['rock', 0.03], ['cactus', 0.015]] },
  ants: { grass: DRY, soil: 0x9a6a3a, field: ['mound', {}, 1.1], decor: [['agave', 0.05], ['cactus', 0.02], ['rock', 0.03]] },
  hides: { grass: DRY, soil: 0x8a7a4a, field: ['cow', {}, 2.4, 'pasture'], decor: [['agave', 0.04], ['rock', 0.03], ['tree', 0.03]] },
  ranch: { grass: SAVANNA, soil: 0x9aa850, field: ['cow', {}, 2.2, 'pasture'], decor: [['coconut', 0.02, { leaf: 0x4a7a2a }], ['tree', 0.03], ['rock', 0.01]] },
  savanna: { grass: SAVANNA, soil: 0x9aa850, field: ['cow', {}, 2.4, 'pasture'], decor: [['coconut', 0.02, { leaf: 0x4a7a2a }], ['tree', 0.03]] },
  rice: { grass: LUSH, soil: 0x6a8a9a, field: ['tuft', { leaf: 0x7fc04a }, 0.4, 'paddy'], decor: [['tree', 0.05], ['coconut', 0.02]] },
  coconut: { grass: TROPIC, soil: 0xe3d3a0, field: ['coconut', {}, 1.6], decor: [['coconut', 0.05]] },
  cienaga: { grass: TROPIC, soil: 0x4f8a8a, field: 'water', water: 0x4f8a7a, floaters: ['lily', { leaf: 0x5e9a3c, flower: 0xb39ddb }], decor: [['tree', 0.05], ['coconut', 0.02]] },
  canaflecha: { grass: SAVANNA, soil: 0x9a8a4a, field: ['stalk', { leaf: 0xb8c46a, h: 0.9 }, 0.5], decor: [['tree', 0.04], ['coconut', 0.015]] },
  potato: { grass: COLD, soil: 0x5a4a32, field: ['bush', { leaf: 0x4b7a3a, flower: 0xf2eef6 }, 0.6], decor: [['pine', 0.05], ['frailejon', 0.03], ['rock', 0.02]] },
  barley: { grass: COLD, soil: 0x8a7a4a, field: ['stalk', { leaf: 0xd9b85a, h: 0.6, top: 0xe8cc6a }, 0.35], decor: [['pine', 0.05], ['rock', 0.02]] },
  clay: { grass: DRY, soil: 0xa0623a, field: ['mound', { color: 0xa0623a }, 1.4], decor: [['rock', 0.04], ['agave', 0.03], ['tree', 0.02]] },
  sheep: { grass: COLD, soil: 0x7a9a5a, field: ['sheep', {}, 1.6, 'pasture'], decor: [['pine', 0.05], ['rock', 0.03], ['frailejon', 0.02]] },
  palm: { grass: TROPIC, soil: 0x6b5a32, field: ['coconut', { leaf: 0x2f6b2f }, 1.5], decor: [['tree', 0.05]] },
  fruit: { grass: LUSH, soil: 0x6b5a32, field: ['fruittree', { leaf: 0x3a7a32, fruit: 0xf08a2a }, 1.3], decor: [['tree', 0.05], ['banana', 0.02]] },
  ponds: { grass: LUSH, soil: 0x4f8ab0, field: 'water', water: 0x4f8ab0, decor: [['tree', 0.05], ['rock', 0.02]] },
  plantain: { grass: TROPIC, soil: 0x6b5a32, field: ['banana', {}, 1.1], decor: [['banana', 0.04], ['tree', 0.04]] },
  azotea: { grass: TROPIC, soil: 0x6b5a32, field: ['bush', { leaf: 0x4b9a3a, flower: 0xf2d24a }, 0.7], decor: [['banana', 0.04], ['tree', 0.05]] },
  bay: { grass: TROPIC, soil: 0x3f86b0, field: 'water', water: 0x3f86b0, decor: [['coconut', 0.04], ['tree', 0.03]] },
  mangrove: { grass: TROPIC, soil: 0x5a8f9a, field: ['mangrove', {}, 1.2, 'shallow'], water: 0x5a8f9a, decor: [['tree', 0.06], ['coconut', 0.02]] },
  werregue: { grass: TROPIC, soil: 0x6b5a32, field: ['coconut', { leaf: 0x3a8a3a }, 1.4], decor: [['bigtree', 0.05], ['banana', 0.03]] },
  asai: { grass: TROPIC, soil: 0x5a4a2a, field: ['waxpalm', {}, 1.2], decor: [['bigtree', 0.06], ['banana', 0.03]] },
  aji: { grass: TROPIC, soil: 0x6b5a32, field: ['bush', RED_FLOWERS, 0.6], decor: [['bigtree', 0.06], ['banana', 0.03]] },
  lake: { grass: TROPIC, soil: 0x2f5a5a, field: 'water', water: 0x2f5a5a, floaters: ['lily', { leaf: 0x5e9a3c, flower: 0xf48fb1 }], decor: [['bigtree', 0.06], ['coconut', 0.02]] },
  chagra: { grass: TROPIC, soil: 0x6b5a32, field: ['banana', {}, 1.2], decor: [['bigtree', 0.06], ['banana', 0.03]] },
  yanchama: { grass: TROPIC, soil: 0x5a4a2a, field: ['bigtree', {}, 2], decor: [['bigtree', 0.06]] },
  achira: { grass: LUSH, soil: 0x6b5a32, field: ['bush', { leaf: 0x3f8a3a, flower: 0xe8552a }, 0.7], decor: [['tree', 0.05], ['rock', 0.02]] },
  pigs: { grass: LUSH, soil: 0x6b5a32, field: ['pig', {}, 1.6, 'pasture'], decor: [['banana', 0.03], ['tree', 0.04]] },
  roses: { grass: COLD, soil: 0x5a4a32, field: ['bush', { leaf: 0x3f7a32, flower: 0xe8457a }, 0.55], decor: [['pine', 0.05], ['rock', 0.02]] },
  strawberry: { grass: COLD, soil: 0x5a4a32, field: ['bush', RED_FLOWERS, 0.5], decor: [['pine', 0.05], ['rock', 0.02]] },
  salt: { grass: COLD, soil: 0xe8e6e0, field: 'water', water: 0xdde8ea, decor: [['pine', 0.05], ['rock', 0.03]] },
};
// Towns by style: what grows around them.
const TOWN_DECOR = {
  salento: [['waxpalm', 0.05], ['house', 0.04], ['lamp', 0.015]],
  cartagena: [['coconut', 0.05], ['house', 0.05], ['lamp', 0.015]],
  sanandres: [['coconut', 0.06], ['house', 0.03]],
  bogota: [['house', 0.1, { brick: true }], ['pine', 0.03], ['lamp', 0.015]],
  leticia: [['bigtree', 0.05], ['house', 0.04], ['banana', 0.02]],
  buenaventura: [['coconut', 0.04], ['house', 0.05], ['tree', 0.03]],
};

export const themeOf = (zone) => THEMES[zone.theme] ?? THEMES.coffee;

// Spots in the farm rectangle every `step` tiles (with a little jitter), and on open grass by chance.
const grid = (farm, step, rng) => {
  const out = [];
  for (let x = farm.x + step / 2; x < farm.x + farm.w; x += step) for (let z = farm.y + step / 2; z < farm.y + farm.h; z += step) out.push([x + (rng() - 0.5) * step * 0.25, z + (rng() - 0.5) * step * 0.25, 0.85 + rng() * 0.3, rng() * 6]);
  return out;
};

// The source's field: crops, animals on pasture, water or paving. Returns a Group (it is the farm station's model).
// (Phase 8) The animals of a pasture field (cows, sheep, pigs), which the map lets graze and wander: their kind and
// how many. null for other fields.
export function herdOf(zone) {
  const f = themeOf(zone).field;
  if (!Array.isArray(f) || f[3] !== 'pasture') return null;
  return { kind: f[0], count: Math.max(2, Math.min(7, Math.round((zone.farm.w * zone.farm.h) / (f[2] * f[2] * 2.4)))) };
}

// herd: false leaves a pasture's animals out (the map adds them as animals that move, render3d/movers.js).
export function fieldModel(zone, rng, { herd = true } = {}) {
  const t = themeOf(zone);
  const farm = zone.farm;
  const g = new THREE.Group();
  const groundTop = (color, y = 0.01) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(farm.w - 0.1, 0.04, farm.h - 0.1), new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }));
    m.position.set(farm.x + farm.w / 2, y, farm.y + farm.h / 2);
    m.receiveShadow = true;
    g.add(m);
  };
  if (t.field === 'water' || t.field?.[3] === 'paddy' || t.field?.[3] === 'shallow') {
    const water = new THREE.Mesh(new THREE.BoxGeometry(farm.w - 0.2, 0.06, farm.h - 0.2, Math.ceil(farm.w * 2), 1, Math.ceil(farm.h * 2)), waterMaterial(t.water ?? t.soil, { amp: 0.02, scale: 2.5 }));
    water.position.set(farm.x + farm.w / 2, 0.02, farm.y + farm.h / 2);
    water.receiveShadow = true;
    g.add(water);
    if (t.floaters) g.add(plants(t.floaters[0], grid(farm, 1.1, rng).filter(() => rng() < 0.5).map(([x, z, s, r]) => [x, z, s, r, 0.05]), t.floaters[1]));
  } else groundTop(t.soil);
  if (t.field === 'paving') {
    const fountain = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.8, flatShading: true });
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, 0.3, 10), stone);
    basin.position.y = 0.15;
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.8, 8), stone);
    column.position.y = 0.6;
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.02, 10), new THREE.MeshStandardMaterial({ color: 0x4f8fb8, roughness: 0.2 }));
    water.position.y = 0.3;
    fountain.add(basin, column, water);
    fountain.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
    fountain.position.set(farm.x + farm.w / 2, 0, farm.y + farm.h / 2);
    g.add(fountain);
    return g;
  }
  if (Array.isArray(t.field)) {
    const [kind, options, step, mode] = t.field;
    let spots = grid(farm, step, rng);
    if (mode === 'pasture') {
      g.add(plants('tuft', grid(farm, 0.5, rng), { leaf: 0x4f8a32 }));
      spots = spots.filter(() => rng() < 0.45);
    }
    if (mode !== 'pasture' || herd) g.add(plants(kind, spots, options));
  }
  return g;
}

// What is scattered over open ground, as spots per kind: { kind: { spots, options } }, plus the towns' houses.
export function decorSpots(zone, tiles, rng, isOpen) {
  const t = themeOf(zone);
  const list = zone.theme === 'town' ? (TOWN_DECOR[zone.style] ?? t.decor) : t.decor;
  const out = {};
  const houses = [];
  const N = zone.size;
  for (let x = 0; x < N; x++) {
    for (let z = 0; z < N; z++) {
      if (tiles[x][z] !== 'grass' || !isOpen(x, z)) continue;
      // Bogotá's Eastern Hills: eucalyptus woods along the top edge.
      if (zone.style === 'bogota' && z <= 3) {
        if (rng() < 0.45) (out.pine ??= { spots: [], options: {} }).spots.push([x + 0.5, z + 0.5, 0.9 + rng() * 0.5, rng() * 6]);
        continue;
      }
      let r = rng();
      for (const [kind, chance, options = {}] of list) {
        if (r >= chance) {
          r -= chance;
          continue;
        }
        const spot = [x + 0.3 + rng() * 0.4, z + 0.3 + rng() * 0.4, 0.8 + rng() * 0.4, rng() * 6];
        if (kind === 'house') houses.push({ x: spot[0], z: spot[1], turn: Math.floor(rng() * 4) * (Math.PI / 2), brick: options.brick });
        else (out[kind] ??= { spots: [], options }).spots.push(spot);
        break;
      }
    }
  }
  return { plants: out, houses };
}
