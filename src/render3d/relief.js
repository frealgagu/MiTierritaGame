// Relief in 3D (v7.0.0): hills, mountains, a canyon and a crater rising from (or sinking into) a zone's ground,
// after the real places. Only open ground moves: roads, yards, fields, plots and the roads leaving the zone stay
// level, and the relief fades in over a few tiles away from them (openness), so nothing stands on a slope. The land
// beyond the edge (render3d/outskirts.js) carries the same relief on; the big features stand behind the zone's two
// back edges (x < 0 and z < 0, the far side on the 2D map, where no road leaves any of these zones).
//   hills: rolling hills over open ground, this high at most.
//   ridge: a range rising towards one back edge ('x0' or 'z0') from `from` tiles inside it.
//   peaks: rounded mountains with a small level summit; `sanctuary` puts Monserrate's church on top, `mine` the
//     Salt Cathedral's portal on the slope facing the zone.
//   canyon: beyond a back edge, the land drops into a gorge with a river at the bottom (the Chicamocha).
//   crater: a round hill with a lagoon in its crater (Guatavita).
//   funicular: Monserrate's track and red car. clear(x, z): where plants may stand. tint: the hills' woods.
//   decor: the plants beyond the edge, instead of the zone's own.
import * as THREE from 'three';
import { MATS, at, box, gable, mat } from './models.js';
import { waterMaterial } from './sky.js';
import { leavingRoads } from './outskirts.js';

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// The Eje Cafetero's and Boyacá's mountains behind the zone, a pair of peaks.
const backPeaks = (h, r = 10) => [
  { x: 6, z: -9, r, h },
  { x: -8, z: 14, r: r * 1.1, h: h * 0.85 },
  { x: 20, z: -7, r: r * 0.9, h: h * 0.7 },
];
const WOODS = 0x3d7a2a; // the hills' dark green woods
const PARAMO = 0x5f7a4f; // the páramo's olive scrub
const CHICAMOCHA = { edge: 'x0', start: 2.5, width: 9, depth: 8 };

const RELIEF = {
  bogota: {
    // The Eastern Hills: rising from gy = 4.5 to the edge, and on beyond it.
    ridge: { edge: 'z0', from: 4.5, height: 2.6 },
    // Monserrate, behind La Candelaria (2D: [38.5, 1.2]); its summit just beyond the edge.
    peaks: [{ x: 38.5, z: -5, r: 13, h: 13, top: 0.2, sanctuary: true }],
    // The funicular climbs the peak's slope from its foot in the hills.
    funicular: { from: [37.2, 3.4], to: [38.3, -2.6] },
    // No eucalyptus on Monserrate's clearing (2D: MONSERRATE_CELLS), nor on the track and round the sanctuary.
    clear: (x, z) => !(x >= 35 && x <= 42 && z <= 4) && Math.hypot(x - 38.5, z + 5) > 2.2,
    tint: WOODS,
  },
  // Eje Cafetero: coffee on the slopes, the Central Range behind.
  finca: { hills: 1.4, peaks: backPeaks(9), tint: WOODS },
  cafe_huila: { hills: 1.5, peaks: backPeaks(10), tint: WOODS },
  // Salento: the Cocora valley's steep green hills with their wax palms.
  pueblo: { hills: 1.2, ridge: { edge: 'x0', from: 5, height: 3 }, peaks: backPeaks(11, 9), decor: [['waxpalm', 0.06], ['tree', 0.04]], tint: WOODS },
  // Santander: the Chicamocha canyon beyond the edge, dry hills on this side.
  hormigas: { hills: 0.9, canyon: CHICAMOCHA },
  fiquera: { hills: 0.9, canyon: CHICAMOCHA },
  tabacal: { hills: 0.8, canyon: { ...CHICAMOCHA, start: 4 } },
  // Barichara on its plateau above the canyon.
  barichara: { hills: 0.5, canyon: { ...CHICAMOCHA, edge: 'z0', start: 3, depth: 10 } },
  // Boyacá: the páramo's big rounded hills, and the dry eroded hills of Ráquira and Villa de Leyva.
  ruanas: { hills: 1.8, peaks: backPeaks(8, 11), tint: PARAMO },
  paipa: { hills: 1.4, peaks: backPeaks(7, 11), tint: PARAMO },
  papal: { hills: 1.6, peaks: backPeaks(8, 11), tint: PARAMO },
  raquira: { hills: 1.5, ridge: { edge: 'x0', from: 5, height: 2.5 } },
  villa_leyva: { hills: 0.6, ridge: { edge: 'z0', from: 4, height: 3 }, peaks: [{ x: 12, z: -8, r: 11, h: 9 }] },
  // Cundinamarca: the salt mountain with the Salt Cathedral's portal; Guatavita's lagoon in its crater; the Sabana's
  // gentle hills with the range behind.
  zipaquira: { hills: 0.5, peaks: [{ x: 13, z: -6, r: 10, h: 8, top: 0.25, mine: true }], tint: PARAMO },
  salinas: { hills: 0.6, peaks: [{ x: 10, z: -6, r: 10, h: 7, top: 0.25, mine: true }], tint: PARAMO },
  truchas: { hills: 0.8, crater: { x: -9, z: 12, r: 6, h: 5 }, tint: WOODS },
  flores: { hills: 0.4, ridge: { edge: 'x0', from: 3, height: 2 }, tint: WOODS },
  fresas: { hills: 0.5, ridge: { edge: 'x0', from: 3, height: 2.2 }, tint: WOODS },
  cocina: { hills: 0.5, ridge: { edge: 'z0', from: 3, height: 2 }, tint: WOODS },
};

// How far each point is from level ground (fields, roads, plots, yards and the roads leaving the zone), as a factor
// from 0 (on it) to 1 (three tiles away or more). Over the zone and its outskirts (M tiles round it).
const FLAT = new Set(['road', 'farm', 'plot', 'building', 'plaza', 'busway', 'beach', 'rocks', 'sea']);
function opennessOf(zone, tiles) {
  const N = zone.size;
  const M = Math.ceil(N * 1.6) + 2;
  const W = N + 2 * M;
  const dist = new Float32Array(W * W).fill(Infinity);
  const queue = [];
  const seed = (cx, cz) => {
    const i = cx + M;
    const j = cz + M;
    if (i < 0 || j < 0 || i >= W || j >= W || dist[i * W + j] === 0) return;
    dist[i * W + j] = 0;
    queue.push(i * W + j);
  };
  for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) if (FLAT.has(tiles[x][z])) seed(x, z);
  for (const road of leavingRoads(zone, tiles)) for (const [cx, cz] of road.cells) seed(cx, cz);
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q];
    const i = Math.floor(k / W);
    const j = k % W;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= W || nj >= W) continue;
      const nk = ni * W + nj;
      if (dist[nk] <= dist[k] + 1) continue;
      dist[nk] = dist[k] + 1;
      queue.push(nk);
    }
  }
  // At a corner (x, z): the nearest of the four tiles round it.
  return (x, z) => {
    const i = Math.round(x) + M;
    const j = Math.round(z) + M;
    let d = Infinity;
    for (const [a, b] of [[i, j], [i - 1, j], [i, j - 1], [i - 1, j - 1]]) if (a >= 0 && b >= 0 && a < W && b < W) d = Math.min(d, dist[a * W + b]);
    return d === Infinity ? 1 : smooth(d / 3);
  };
}

// The relief's height at (x, z), already faded out near level ground (with the zone's tiles; without them, raw),
// whether a plant may stand there (clear), and the zone's spec; null for a zone without relief.
export function reliefOf(zone, tiles = null) {
  const r = RELIEF[zone.id];
  if (!r) return null;
  const open = tiles ? opennessOf(zone, tiles) : () => 1;
  const raw = (x, z) => {
    let h = 0;
    if (r.hills) h += r.hills * ((Math.sin(x * 0.31 + 1.1) * Math.cos(z * 0.27 + 0.3) * 0.5 + 0.5) * 0.7 + (Math.sin((x + z) * 0.17 + 2) * 0.5 + 0.5) * 0.3);
    if (r.ridge) {
      const v = r.ridge.edge === 'x0' ? x : z;
      h += r.ridge.height * smooth((r.ridge.from - v) / r.ridge.from);
    }
    for (const p of r.peaks ?? []) {
      const d = Math.hypot(x - p.x, z - p.z) / p.r;
      // A rounded mountain with a small level summit.
      const top = p.top ?? 0.2;
      h += p.h * smooth((1 - d) / (1 - top)) * (1 + 0.05 * Math.sin(x * 1.7) * Math.cos(z * 1.3) * Math.min(1, d / top));
    }
    if (r.canyon) {
      const c = r.canyon;
      const d = -(c.edge === 'x0' ? x : z);
      // Down the near wall, the river's floor, up the far wall.
      if (d > 0) h -= c.depth * smooth((d - c.start) / 3) * (1 - smooth((d - c.start - c.width) / 4));
    }
    if (r.crater) {
      const c = r.crater;
      const d = Math.hypot(x - c.x, z - c.z);
      h += d < c.r ? c.h * (0.35 + 0.65 * smooth((d - c.r * 0.45) / (c.r * 0.55))) : c.h * smooth(1 - (d - c.r) / (c.r * 0.9));
    }
    return h;
  };
  const clearOf = r.clear ?? (() => true);
  return {
    spec: r,
    at: (x, z) => raw(x, z) * open(x, z),
    // No plants in the river nor in the crater's lagoon.
    clear: (x, z) => clearOf(x, z) && !(r.canyon && raw(x, z) < -r.canyon.depth * 0.8) && !(r.crater && Math.hypot(x - r.crater.x, z - r.crater.z) < r.crater.r * 0.6),
    tint: r.tint ?? null,
    rock: r.canyon ? 0xb07a4a : null,
  };
}

// What stands on the relief: Monserrate's sanctuary and funicular, the Salt Cathedral's portal, the Chicamocha's
// river, Guatavita's lagoon. heightOf: the ground's height anywhere (in or beyond the zone); N: the zone's size.
// Returns { group, update(time) }.
export function reliefDecor(relief, heightOf, N) {
  const group = new THREE.Group();
  const parts = { update: () => {} };
  const { peaks = [], funicular, canyon, crater } = relief.spec;
  for (const peak of peaks) {
    if (peak.sanctuary) {
      // The sanctuary: a white church with a red roof and two towers, on the summit.
      const church = new THREE.Group();
      const white = mat(0xfafafa);
      church.add(at(box(1.4, 0.8, 0.8, white), 0, 0.4, 0));
      church.add(at(gable(1.4, 0.8, 0.35, MATS.roof), 0, 0.8, 0));
      for (const z of [-0.25, 0.25]) {
        church.add(at(box(0.3, 1.3, 0.3, white), 0.75, 0.65, z));
        church.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.35, 4), MATS.roof), 0.75, 1.47, z));
      }
      church.scale.setScalar(1.3);
      church.position.set(peak.x, heightOf(peak.x, peak.z) - 0.05, peak.z);
      church.rotation.y = Math.PI / 2;
      group.add(church);
    }
    if (peak.mine) {
      // The Salt Cathedral's portal, cut into the slope that faces the zone, with a white cross above it.
      const portal = new THREE.Group();
      const stone = mat(0xd8d0c0);
      portal.add(at(box(1.8, 1.4, 0.6, stone), 0, 0.7, 0));
      portal.add(at(box(0.9, 0.95, 0.1, mat(0x1d1a18)), 0, 0.48, 0.3));
      portal.add(at(box(0.08, 0.6, 0.06, mat(0xffffff)), 0, 1.75, 0.2));
      portal.add(at(box(0.36, 0.08, 0.06, mat(0xffffff)), 0, 1.85, 0.2));
      const z = peak.z + peak.r * 0.62;
      portal.position.set(peak.x, heightOf(peak.x, z) - 0.15, z);
      group.add(portal);
    }
  }
  if (canyon) {
    // The river at the bottom of the gorge, the length of the land, just over its floor wherever it runs.
    const mid = canyon.start + 1.5 + canyon.width / 2;
    const w = canyon.width * 0.55;
    const along = (u, v) => (canyon.edge === 'x0' ? [-mid + v, u] : [u, -mid + v]);
    const pos = [];
    const index = [];
    const STEPS = 64;
    for (let i = 0; i <= STEPS; i++) {
      const u = -N * 1.5 + (N * 4 * i) / STEPS;
      const across = [0, 1, 2, 3, 4].map((k) => along(u, -w / 2 + (w * k) / 4));
      const y = Math.max(...across.map(([x, z]) => heightOf(x, z))) + 0.12;
      for (const [x, z] of across) pos.push(x, y, z);
      if (i) for (let k = 0; k < 4; k++) {
        const a = (i - 1) * 5 + k;
        const b = i * 5 + k;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const water = waterMaterial(0x6f8f6a, { amp: 0.04, scale: 1.5 });
    water.side = THREE.DoubleSide;
    group.add(new THREE.Mesh(geo, water));
  }
  if (crater) {
    // Guatavita's lagoon, round and still, deep green, filling the crater's floor.
    let y = -Infinity;
    for (let k = 0; k < 24; k++) for (const f of [0, 0.25, 0.45]) y = Math.max(y, heightOf(crater.x + Math.cos(k) * crater.r * f, crater.z + Math.sin(k) * crater.r * f));
    const lake = new THREE.Mesh(new THREE.CircleGeometry(crater.r * 0.62, 24), waterMaterial(0x2f6f5a, { amp: 0.02, scale: 2, up: 'z' }));
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(crater.x, y + 0.1, crater.z);
    group.add(lake);
  }
  if (funicular) {
    // The track: sleepers and two rails following the slope; the red car rides it up and down.
    const [ax, az] = funicular.from;
    const [bx, bz] = funicular.to;
    const len = Math.hypot(bx - ax, bz - az);
    const turn = -Math.atan2(bz - az, bx - ax);
    const point = (f) => {
      const x = ax + (bx - ax) * f;
      const z = az + (bz - az) * f;
      return new THREE.Vector3(x, heightOf(x, z) + 0.04, z);
    };
    const steps = Math.ceil(len * 3);
    const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.04, 0.4), MATS.wood, steps + 1);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    for (let k = 0; k <= steps; k++) sleepers.setMatrixAt(k, m.compose(point(k / steps), q, new THREE.Vector3(1, 1, 1)));
    group.add(sleepers);
    const railMat = mat(0x37474f);
    for (let k = 0; k < steps; k++) {
      const p = point(k / steps);
      const n = point((k + 1) / steps);
      const seg = n.clone().sub(p);
      for (const side of [-0.13, 0.13]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(seg.length(), 0.03, 0.03), railMat);
        const off = new THREE.Vector3(Math.sin(turn) * side, 0.03, Math.cos(turn) * side);
        rail.position.copy(p.clone().add(n).multiplyScalar(0.5).add(off));
        rail.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), seg.clone().normalize());
        group.add(rail);
      }
    }
    // The red car with its windows, tilted with the slope.
    const car = new THREE.Group();
    car.add(at(box(0.55, 0.32, 0.36, mat(0xd7263d)), 0, 0.2, 0));
    car.add(at(box(0.5, 0.1, 0.37, MATS.window), 0, 0.27, 0));
    group.add(car);
    parts.update = (time) => {
      // Up in 20 s, a rest at the top, down again.
      const c = (time % 50) / 50;
      const f = c < 0.4 ? smooth(c / 0.4) : c < 0.5 ? 1 : c < 0.9 ? 1 - smooth((c - 0.5) / 0.4) : 0;
      const p = point(f);
      const ahead = point(Math.min(1, f + 0.02));
      const behind = point(Math.max(0, f - 0.02));
      car.position.copy(p);
      car.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), ahead.sub(behind).normalize());
    };
  }
  group.traverse((o) => o.isMesh && !o.material.transparent && (o.castShadow = true));
  return { group, update: (time) => parts.update(time) };
}
