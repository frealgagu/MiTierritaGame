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

test('every event has its scene in 3D, and each upgrade bought changes it (v7.0.0)', async () => {
  const THREE = await import('three');
  const { EVENTS } = await import('../src/data/events.js');
  const { EventArt3D, sceneKind } = await import('../src/render3d/eventArt.js');
  for (const def of EVENTS) {
    const zone = ZONE_LIST.find((z) => z.id === def.zone);
    assert.ok(zone, `${def.id}: zone ${def.zone}`);
    const stations = Object.fromEntries((def.stations ?? ['a']).map((id, k) => [id, { x: 4 + k * 3, z: 4, w: 2, d: 2, kind: 'station' }]));
    const view = { scene: new THREE.Scene(), zone, stations };
    const art = new EventArt3D(view, { event: { id: def.id } });
    assert.equal(art.kind, sceneKind(def.id));
    const looks = [];
    for (let stage = 0; stage <= def.actions.length; stage++) {
      art.update(0.016, 1, { research: def.actions.slice(0, stage).map((a) => a.id) });
      assert.equal(art.stage, stage, def.id);
      assert.ok(art.group.children.length > 0, `${def.id}: stage ${stage} shows something`);
      let parts = 0;
      art.group.traverse(() => parts++);
      looks.push(parts);
    }
    assert.ok(new Set(looks).size > 1, `${def.id}: the scene changes with the upgrades`);
    art.dispose();
    assert.equal(view.scene.children.length, 0, def.id);
  }
});

test('belts keep their lane round the bends, and the 3D belts take the 2D layout and colors (v7.0.0)', async () => {
  const THREE = await import('three');
  const { laneAt, bendsOf } = await import('../src/render/beltPlan.js');
  const { Belts3D } = await import('../src/render3d/belts.js');
  const road = [[0, 0], [10, 0], [10, 10]];
  const lane = laneAt(road, 0.5);
  // On the straight stretches the lane is 0.5 off the road, to its left (a crate keeps pace with where it would be on
  // the road); at the corner it meets itself (mitered).
  assert.ok(lane(5).z === 0.5 && Math.abs(lane(5).x - 5) < 0.3);
  assert.ok(lane(15).x === 9.5 && Math.abs(lane(15).z - 5) < 0.3);
  const c = lane(10);
  assert.ok(Math.abs(c.x - 9.5) < 1e-9 && Math.abs(c.z - 0.5) < 1e-9);
  assert.deepEqual(bendsOf(road, 2, 14), [2, 10, 14]);
  const scene = new THREE.Scene();
  const belts = new Belts3D(scene, road);
  belts.setBelts([{ a: 1, b: 15, side: 0.3, color: 0x2f9e44, on: true }, { a: 1, b: 15, side: -0.3, color: null, on: false }]);
  const colors = belts.band.geometry.getAttribute('color');
  const green = new THREE.Color(0x2f9e44);
  assert.ok([...Array(colors.count).keys()].some((i) => Math.abs(colors.getX(i) - green.r) < 1e-6 && Math.abs(colors.getY(i) - green.g) < 1e-6), 'the band takes its product color');
  belts.update([{ s: 3, side: 0.3, productId: 'cafe' }], 1);
  assert.equal(belts.crates.count, 1);
  assert.ok(belts.marksLight.count > 0 && belts.marksDark.count === 0, 'marks run on the lit belt only');
});

test('the land goes on round every zone but the island, meeting its edge with no seam (v7.0.0)', async () => {
  const { buildOutskirts } = await import('../src/render3d/outskirts.js');
  for (const zone of ZONE_LIST.filter((z) => !z.island)) {
    const tiles = buildTileMap(zone);
    const heightAt = (x, z) => (x + z) * 0.001;
    const { group, heightOf, coast } = buildOutskirts(zone, tiles, heightAt, createRng(1));
    assert.ok(group.children.length >= 2, zone.id);
    for (let t = 0; t <= zone.size; t += 5) assert.equal(heightOf(zone.size, t), heightAt(zone.size, t), `${zone.id}: the edge matches`);
    const far = zone.size * 2;
    if (!coast) assert.ok(heightOf(-far / 2, -far / 2) > 1, `${zone.id}: the land rises towards the mountains`);
    else assert.ok(heightOf(-3, zone.size / 2) < -0.3, `${zone.id}: the land runs down into the sea`);
  }
});

test('Bogotá rises to its Eastern Hills and Monserrate, whose summit is level for the sanctuary (v7.0.0)', async () => {
  const { reliefOf } = await import('../src/render3d/relief.js');
  const bogota = ZONE_LIST.find((z) => z.id === 'bogota');
  const relief = reliefOf(bogota);
  assert.ok(relief.at(20, 0.5) > 2, 'the hills along the east edge');
  assert.equal(relief.at(20, 6), 0, 'the city below them stays level');
  const { x, z } = relief.spec.peaks[0];
  assert.ok(relief.at(x, z) > 12, 'Monserrate stands high');
  assert.ok(Math.abs(relief.at(x + 0.8, z) - relief.at(x, z)) < 0.2, 'with a level summit');
  for (const p of bogota.plots) assert.equal(relief.at(p.x + 1.5, p.y + 1.5), 0, `${p.stationId} on level ground`);
  assert.equal(reliefOf(ZONE_LIST.find((zz) => zz.id === 'cartagena')), null, 'the coast stays low');
});

test('the Eje Cafetero, Santander, Boyacá and Cundinamarca rise and sink round level fields, roads and yards (v7.0.0)', async () => {
  const { reliefOf } = await import('../src/render3d/relief.js');
  const { leavingRoads } = await import('../src/render3d/outskirts.js');
  const FLAT = new Set(['road', 'farm', 'plot', 'building', 'plaza', 'busway']);
  const ids = ['finca', 'cafe_huila', 'pueblo', 'hormigas', 'fiquera', 'tabacal', 'barichara', 'ruanas', 'paipa', 'papal', 'raquira', 'villa_leyva', 'zipaquira', 'salinas', 'truchas', 'flores', 'fresas', 'cocina'];
  for (const id of ids) {
    const zone = ZONE_LIST.find((z) => z.id === id);
    const tiles = buildTileMap(zone);
    const relief = reliefOf(zone, tiles);
    assert.ok(relief, `${id} has relief`);
    let high = 0;
    for (let x = 0; x <= zone.size; x++) {
      for (let z = 0; z <= zone.size; z++) {
        const touches = [[x, z], [x - 1, z], [x, z - 1], [x - 1, z - 1]].some(([a, b]) => FLAT.has(tiles[a]?.[b]));
        if (touches) assert.equal(relief.at(x, z), 0, `${id}: level at (${x}, ${z})`);
        high = Math.max(high, relief.at(x, z));
      }
    }
    // Beyond the edge: the mountains (or the canyon) and the roads leaving the zone, which stay level.
    let far = 0;
    for (let t = -20; t < zone.size + 20; t += 2) far = Math.max(far, Math.abs(relief.at(-12, t)), Math.abs(relief.at(t, -12)));
    assert.ok(high > 0.2 || far > 2, `${id}: it rises somewhere`);
    for (const road of leavingRoads(zone, tiles)) for (const [cx, cz] of road.cells) assert.equal(relief.at(cx + 0.5, cz + 0.5), 0, `${id}: its road out stays level`);
  }
  const canyon = reliefOf(ZONE_LIST.find((z) => z.id === 'hormigas'));
  assert.ok(canyon.at(-9, 13) < -6, 'the Chicamocha sinks deep beyond the edge');
  assert.ok(!canyon.clear(-9, 13), 'with no trees in its river');
  const crater = reliefOf(ZONE_LIST.find((z) => z.id === 'truchas'));
  const { x, z, h } = crater.spec.crater;
  assert.ok(crater.at(x + crater.spec.crater.r * 0.9, z) > crater.at(x, z) + h * 0.4, 'Guatavita: a rim round a sunken lagoon');
});

test('in 3D every station stands on level ground, and the signs, the keeper and the routes\' signs stand clear of them (v7.0.0)', async () => {
  const { groundOf } = await import('../src/render3d/ground.js');
  const { ZONE_SIGN, KEEPER_SPOT } = await import('../src/render/tileMap.js');
  const { pointAt } = await import('../src/core/path.js');
  for (const zone of ZONE_LIST) {
    const N = zone.size;
    const tiles = buildTileMap(zone);
    const { groundY } = groundOf(zone, tiles);
    const boxes = [['farm', zone.farm.x, zone.farm.y, zone.farm.w, zone.farm.h], ['warehouse', zone.warehouse.x, zone.warehouse.y, zone.warehouse.w, zone.warehouse.h], ...(zone.plots ?? []).map((p) => [p.stationId, p.x, p.y, 3, 3])];
    for (const [id, x, z, w, d] of boxes) {
      for (let a = x; a <= x + w; a += 0.5) for (let b = z; b <= z + d; b += 0.5) assert.equal(groundY(a, b), 0, `${zone.id}: ${id} on level ground`);
    }
    // The mule road, the routes' roads and the TransMilenio's lanes, where they run inside the zone.
    for (const road of [zone.muleRoad, ...Object.values(zone.routes ?? {}).map((r) => r.road), ...(zone.transmilenio ?? [])]) {
      for (let f = 0; f <= 1; f += 0.02) {
        const { gx, gy } = pointAt(road, f);
        if (gx >= 0 && gy >= 0 && gx <= N && gy <= N) assert.equal(groundY(gx, gy), 0, `${zone.id}: road level at (${gx.toFixed(1)}, ${gy.toFixed(1)})`);
      }
    }
    const [sx, sy] = zone.signShift ?? [0, 0];
    const things = [['zone sign', ZONE_SIGN[0] + sx, ZONE_SIGN[1] + sy], ['keeper', KEEPER_SPOT[0] + sx, KEEPER_SPOT[1] + sy]];
    if (zone.exitSign) things.push(['exit sign', ...zone.exitSign]);
    if (zone.plaza?.sign) things.push(['plaza sign', ...zone.plaza.sign.at]);
    for (const [id, r] of Object.entries(zone.routes ?? {})) things.push([`route ${id}`, ...r.sign]);
    for (const [what, x, z] of things) {
      assert.ok(x > 0.3 && z > 0.3 && x < N - 0.3 && z < N - 0.3, `${zone.id}: ${what} inside the zone`);
      const inside = boxes.find(([, bx, bz, bw, bd]) => x > bx + 0.1 && x < bx + bw - 0.1 && z > bz + 0.1 && z < bz + bd - 0.1);
      assert.ok(!inside, `${zone.id}: ${what} clear of ${inside?.[0]}`);
      if (!what.startsWith('route')) assert.ok(!['road', 'sea', 'busway'].includes(tiles[Math.floor(x)][Math.floor(z)]), `${zone.id}: ${what} off the road`);
    }
    for (let i = 0; i < things.length; i++) for (let j = i + 1; j < things.length; j++) assert.ok(Math.hypot(things[i][1] - things[j][1], things[i][2] - things[j][2]) >= 0.9, `${zone.id}: ${things[i][0]} apart from ${things[j][0]}`);
  }
});

test('3D labels stay readable: none on another, routes\' signs on screen and out from under the HUD, faded where covered (v7.0.0)', async () => {
  const { layoutLabels } = await import('../src/render3d/labelLayout.js');
  const area = (a, b) => Math.max(0, Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2)) * Math.max(0, Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2));
  const W = 405;
  const H = 720;
  const side = { x: 16, y: 404, w: 52, h: 300 };
  const items = [
    { x: 200, y: 300, w: 120, h: 20, depth: 0.5, prio: 2 },
    { x: 210, y: 305, w: 140, h: 20, depth: 0.6, prio: 2 },
    { x: 380, y: 500, w: 130, h: 20, depth: 0.7, prio: 4, pin: true },
    { x: -80, y: 200, w: 110, h: 20, depth: 0.7, prio: 4, pin: true },
    { x: 40, y: 450, w: 110, h: 20, depth: 0.7, prio: 4, pin: true },
    { x: 40, y: 500, w: 60, h: 20, depth: 0.4, prio: 2 },
  ];
  const out = layoutLabels(items, { W, H, hud: [side] });
  const boxes = out.map((o, i) => ({ x: o.x, y: o.y, w: items[i].w, h: items[i].h }));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) assert.equal(area(boxes[i], boxes[j]), 0, `labels ${i} and ${j} apart`);
  assert.ok(out[1].y < out[0].y, 'the one behind moves up');
  for (const i of [2, 3, 4]) {
    const b = boxes[i];
    assert.ok(b.x - b.w / 2 >= 0 && b.x + b.w / 2 <= W, `route sign ${i} on screen`);
    assert.equal(area(b, { x: side.x + side.w / 2, y: side.y + side.h / 2, w: side.w, h: side.h }), 0, `route sign ${i} clear of the buttons`);
  }
  assert.equal(out[3].edge, 'l', 'a route off to the left points that way');
  assert.equal(out[2].edge, null);
  assert.ok(out[5].dim, 'a station label under the buttons fades');
});
