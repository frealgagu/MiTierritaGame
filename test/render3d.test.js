import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZONE_LIST } from '../src/data/zones/index.js';
import { buildTileMap } from '../src/render/tileMap.js';
import { createRng } from '../src/core/rng.js';
import { THEMES, decorSpots, fieldModel } from '../src/render3d/themes.js';
import { KIND_NAMES, plants } from '../src/render3d/nature.js';

test('every zone has its 3D look, and its field and open ground can be built (v7.0.0)', () => {
  for (const zone of ZONE_LIST) {
    assert.ok(THEMES[zone.theme], `${zone.id}: theme ${zone.theme}`);
    const field = fieldModel({ ...zone, farm: { ...zone.farm, x: 0, y: 0 } }, createRng(1));
    assert.ok(field.children.length > 0, `${zone.id}: its field`);
    const { plants: kinds, houses } = decorSpots(zone, buildTileMap(zone), createRng(zone.seed), () => true);
    for (const [kind, { spots }] of Object.entries(kinds)) {
      assert.ok(KIND_NAMES.includes(kind), `${zone.id}: ${kind}`);
      assert.ok(spots.every(([x, z]) => x >= 0 && z >= 0 && x <= zone.size && z <= zone.size), `${zone.id}: ${kind} inside the map`);
    }
    assert.ok(Object.keys(kinds).length + houses.length > 0, `${zone.id}: something grows`);
  }
});

test('every kind of plant builds as instanced meshes (v7.0.0)', () => {
  for (const kind of KIND_NAMES) {
    const g = plants(kind, [[1, 1], [2, 2, 1.2, 0.5]]);
    assert.ok(g.children.length > 0 && g.children.every((m) => m.isInstancedMesh && m.count === 2), kind);
  }
});

test('every station has a building in 3D, and only a handful fall back to a plain house (v7.0.0)', async () => {
  const { STATIONS } = await import('../src/data/stations.js');
  const { PLAZA_STATIONS } = await import('../src/data/plaza.js');
  const { ARCHETYPE_NAMES, archetypeOf, buildingModel } = await import('../src/render3d/buildings.js');
  const sources = new Set(ZONE_LIST.map((z) => z.farm.stationId));
  let warnings = 0;
  const warn = console.warn;
  console.warn = () => warnings++;
  const plain = [];
  try {
    for (const s of [...STATIONS, ...PLAZA_STATIONS]) {
      assert.ok(ARCHETYPE_NAMES.includes(archetypeOf(s.id)), s.id);
      const model = buildingModel(s.id);
      let meshes = 0;
      model.traverse((o) => o.isMesh && meshes++);
      assert.ok(meshes > 0, s.id);
      if (!sources.has(s.id) && archetypeOf(s.id) === 'house') plain.push(s.id);
    }
  } finally {
    console.warn = warn;
  }
  assert.equal(warnings, 0, 'no material without a color');
  assert.ok(plain.length <= 10, `plain houses: ${plain.join(', ')}`);
});

test('the 3D rain falls when the 2D map rains, and the moving models build (v7.0.0)', async () => {
  const { rainAt, chivaModel, busModel, personModel, signModel } = await import('../src/render3d/movers.js');
  const { seasonOf } = await import('../src/sim/calendar.js');
  let wet = 0;
  for (let t = 0; t < 7680 * 2; t += 97) {
    const r = rainAt(t);
    assert.ok(r >= 0 && r <= 1);
    if (r > 0) {
      wet++;
      assert.ok(['entrada', 'invierno'].includes(seasonOf(t).id), 'only in the wet seasons');
    }
  }
  assert.ok(wet > 0);
  assert.equal(rainAt(null), 0);
  for (const m of [chivaModel(), chivaModel(true), busModel(), personModel(0xff0000, 0xc68642), signModel()]) assert.ok(m.children.length > 0);
});

test('baking a building merges its pieces without moving them, and keeps the moving parts apart (v7.0.0)', async () => {
  const THREE = await import('three');
  const { bake } = await import('../src/render3d/bake.js');
  const { buildingModel } = await import('../src/render3d/buildings.js');
  const { muleModel } = await import('../src/render3d/models.js');
  const count = (m) => {
    let n = 0;
    m.traverse((o) => o.isMesh && n++);
    return n;
  };
  for (const id of ['roaster', 'molino', 'puesto_frutas', 'wetmill']) {
    const raw = buildingModel(id);
    const before = new THREE.Box3().setFromObject(raw);
    const n = count(raw);
    const baked = bake(raw);
    const after = new THREE.Box3().setFromObject(baked);
    assert.ok(count(baked) < n || n < 2, id);
    assert.ok(before.min.distanceTo(after.min) < 1e-6 && before.max.distanceTo(after.max) < 1e-6, `${id} keeps its size and place`);
  }
  const mule = bake(muleModel());
  assert.ok(mule.userData.sacks.parent, 'the sacks stay a part of their own');
  mule.userData.sacks.visible = false;
});
