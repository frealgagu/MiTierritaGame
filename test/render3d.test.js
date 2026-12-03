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
