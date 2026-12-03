// The land around a zone in 3D (v7.0.0): instead of a square platform floating in the sky, the zone's ground goes
// on beyond its edge, rolling and rising gently towards the mountains, with the zone's own plants scattered over it
// and the roads that leave the zone running on a while. Coastal zones (Cartagena, Buenaventura) have the sea behind
// their two back edges (x < 0 and z < 0, as on the 2D map): there the land slopes down into the water and the zone's
// edge shows a sandy bank. The island has no outskirts: the sea is all round it.
import * as THREE from 'three';
import { plants } from './nature.js';
import { themeOf } from './themes.js';

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const FAR = 0x6f8f78; // the mountains' color, which the land fades into
const ROAD = 0xb08a5a;
const BANK = 0xcdb98a;

const LONG = 14; // tiles a leaving road runs on beyond the edge

// The roads that leave the zone: road on an edge tile and on the one inside it, in runs one or two tiles wide (not a
// road running along the edge). Each: { dir, from (the strip's corner on the edge), cells (the tiles it covers
// outside the zone) }. On the coast, none leave over the back edges (the sea is there).
export function leavingRoads(zone, tiles) {
  const N = zone.size;
  const coast = Boolean(zone.walls?.sea || zone.sea);
  const SIDES = [
    { dir: [1, 0], edge: (t) => [N - 1, t], from: (t) => [N, t] },
    { dir: [0, 1], edge: (t) => [t, N - 1], from: (t) => [t, N] },
    ...(coast ? [] : [{ dir: [-1, 0], edge: (t) => [0, t], from: (t) => [0, t] }, { dir: [0, -1], edge: (t) => [t, 0], from: (t) => [t, 0] }]),
  ];
  const out = [];
  for (const { dir, edge, from } of SIDES) {
    const leaving = [];
    for (let t = 0; t < N; t++) {
      const [ex, ez] = edge(t);
      if (tiles[ex]?.[ez] === 'road' && tiles[ex - dir[0]]?.[ez - dir[1]] === 'road') leaving.push(t);
    }
    const runs = [];
    for (const t of leaving) {
      if (runs.length && runs.at(-1).at(-1) === t - 1) runs.at(-1).push(t);
      else runs.push([t]);
    }
    for (const t of runs.filter((r) => r.length <= 2).flat()) {
      const [ex, ez] = edge(t);
      const cells = [];
      for (let s = 1; s <= LONG; s++) cells.push([ex + dir[0] * s, ez + dir[1] * s]);
      out.push({ dir, from: from(t), cells });
    }
  }
  return out;
}

// heightAt(x, z): the zone's own ground height (render3d/View3D.js), matched along the edge so there is no seam;
// relief: the zone's hills (render3d/relief.js), carried on beyond the edge.
// Returns { group, heightOf(x, z), surfaceY(x, z), coast } (heightOf: the land's height at the grid's corners, and
// anywhere for the far mountains; surfaceY: the drawn surface's height, for what stands on it).
export function buildOutskirts(zone, tiles, heightAt, rng, relief = null) {
  const N = zone.size;
  const M = Math.ceil(N * 1.6);
  const coast = Boolean(zone.walls?.sea || zone.sea);
  const theme = themeOf(zone);
  const group = new THREE.Group();
  const outside = (x, z) => x < 0 || z < 0 || x > N || z > N;
  const distance = (x, z) => Math.hypot(Math.max(0, -x, x - N), Math.max(0, -z, z - N));
  const heightOf = (x, z) => {
    const d = distance(x, z);
    if (d === 0) return heightAt(x, z);
    const small = (Math.sin(x * 0.55 + 1.3) + Math.cos(z * 0.47 + 0.4) + 2) * 0.07;
    const rolling = (Math.sin(x * 0.13 + 0.7) * Math.cos(z * 0.11 + 1.9) + 1) * 0.9;
    let h = small + smooth(d / 6) * rolling + (d / M) ** 2 * 2.5 + (relief ? relief.at(x, z) : 0);
    // On the coast, the land runs down into the sea behind the zone's back edges.
    if (coast) {
      const s = smooth(Math.min(x, z) / 4);
      h = h * s - (1 - s) * 0.7;
    }
    return h;
  };

  // The land's surface where something stands on it: between the grid's corners, as the mesh is drawn.
  const surfaceY = (x, z) => {
    const x0 = Math.floor(x);
    const z0 = Math.floor(z);
    const fx = x - x0;
    const fz = z - z0;
    const a = heightOf(x0, z0) * (1 - fx) + heightOf(x0 + 1, z0) * fx;
    const b = heightOf(x0, z0 + 1) * (1 - fx) + heightOf(x0 + 1, z0 + 1) * fx;
    return a * (1 - fz) + b * fz;
  };

  // The ground: one indexed grid from -M to N + M, without the zone's own square (nor the sea, on the coast).
  const W = N + 2 * M + 1;
  const pos = new Float32Array(W * W * 3);
  const col = new Float32Array(W * W * 3);
  const grass = new THREE.Color(theme.grass);
  const far = new THREE.Color(FAR);
  const c = new THREE.Color();
  const tint = new THREE.Color(relief?.tint ?? 0);
  const rock = new THREE.Color(relief?.rock ?? 0);
  for (let i = 0; i < W; i++) {
    for (let j = 0; j < W; j++) {
      const x = i - M;
      const z = j - M;
      const k = (i * W + j) * 3;
      pos.set([x, heightOf(x, z), z], k);
      const d = distance(x, z);
      c.copy(grass);
      // The hills' woods darken the grass as it rises; a canyon's walls are bare rock.
      if (relief) {
        const r = relief.at(x, z);
        if (relief.tint !== null && r > 0) c.lerp(tint, Math.min(1, r / 3) * 0.6);
        if (relief.rock !== null && r < -0.3) c.lerp(rock, smooth((-r - 0.3) / 2) * 0.85);
      }
      c.lerp(far, smooth(d / M) * 0.55).multiplyScalar(0.94 + rng() * 0.1);
      if (coast && Math.min(x, z) < 2.5) c.lerp(new THREE.Color(BANK), smooth((2.5 - Math.min(x, z)) / 2.5));
      col.set([c.r, c.g, c.b], k);
    }
  }
  const index = [];
  for (let i = 0; i < W - 1; i++) {
    for (let j = 0; j < W - 1; j++) {
      const x = i - M;
      const z = j - M;
      if (x >= 0 && z >= 0 && x < N && z < N) continue;
      if (coast && (x < 0 || z < 0)) continue;
      const a = i * W + j;
      const b = (i + 1) * W + j;
      index.push(a, a + 1, b + 1, a, b + 1, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  land.receiveShadow = true;
  group.add(land);

  // On the coast: a sandy bank under the zone's two back edges, down into the water.
  if (coast) {
    const bank = [];
    for (let t = 0; t < N; t++) {
      for (const [a, b] of [[[0, t], [0, t + 1]], [[t + 1, 0], [t, 0]]]) {
        const ya = heightAt(a[0], a[1]);
        const yb = heightAt(b[0], b[1]);
        bank.push(a[0], ya, a[1], b[0], yb, b[1], b[0], -0.9, b[1], a[0], ya, a[1], b[0], -0.9, b[1], a[0], -0.9, a[1]);
      }
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(bank, 3));
    bg.computeVertexNormals();
    group.add(new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: BANK, roughness: 1, flatShading: true, side: THREE.DoubleSide })));
  }

  // The roads that reach the zone's edge run on a while, fading into the grass.
  const roadStrip = [];
  const roadCol = [];
  const roadC = new THREE.Color(ROAD);
  for (const { dir, from } of leavingRoads(zone, tiles)) {
    const [fx, fz] = from;
    // The strip is one tile wide, from the tile's edge outwards; its corners follow the land.
    const across = [dir[1] !== 0 ? 1 : 0, dir[0] !== 0 ? 1 : 0];
    for (let s = 0; s < LONG; s++) {
      const quad = [];
      for (const [u, v] of [[s, 0], [s + 1, 0], [s + 1, 1], [s, 1]]) {
        const x = fx + dir[0] * u + across[0] * v;
        const z = fz + dir[1] * u + across[1] * v;
        quad.push([x, heightOf(x, z) + 0.02, z, u]);
      }
      for (const q of [0, 1, 2, 0, 2, 3]) {
        const [x, y, z, u] = quad[q];
        roadStrip.push(x, y, z);
        const k = smooth((u - (LONG - 5)) / 5);
        const cc = roadC.clone().lerp(grass, k);
        roadCol.push(cc.r, cc.g, cc.b);
      }
    }
  }
  if (roadStrip.length) {
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(roadStrip, 3));
    rg.setAttribute('color', new THREE.Float32BufferAttribute(roadCol, 3));
    rg.computeVertexNormals();
    const roads = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide }));
    roads.receiveShadow = true;
    group.add(roads);
  }

  // The zone's plants beyond its edge, thinning out with distance (the towns' houses and lamps stay in town).
  // Around a town, the countryside's trees (or the relief's own: Cocora's wax palms); round Bogotá, eucalyptus woods
  // as on its hills.
  const decor = zone.theme === 'town' ? [] : theme.decor.filter(([kind]) => kind !== 'house' && kind !== 'lamp');
  const list = relief?.spec.decor ?? (zone.style === 'bogota' ? [['pine', 0.09]] : decor.length ? decor : [['tree', 0.05]]);
  const spots = {};
  for (let x = -16; x < N + 16; x++) {
    for (let z = -16; z < N + 16; z++) {
      if (!outside(x + 0.5, z + 0.5) || (coast && Math.min(x, z) < 3) || (relief && !relief.clear(x + 0.5, z + 0.5))) continue;
      const d = distance(x + 0.5, z + 0.5);
      if (d < 0.8) continue;
      let r = rng() / (1.4 - Math.min(1, d / 16) * 0.6);
      for (const [kind, chance, options = {}] of list) {
        if (r >= chance) {
          r -= chance;
          continue;
        }
        const px = x + 0.2 + rng() * 0.6;
        const pz = z + 0.2 + rng() * 0.6;
        (spots[kind] ??= { spots: [], options }).spots.push([px, pz, 0.8 + rng() * 0.5, rng() * 6, surfaceY(px, pz)]);
        break;
      }
    }
  }
  for (const [kind, { spots: s, options }] of Object.entries(spots)) group.add(plants(kind, s, options));
  return { group, heightOf, surfaceY, coast };
}
