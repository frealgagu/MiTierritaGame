import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maxedGame } from '../src/sim/maxOut.js';
import { exportSave, importSave } from '../src/core/SaveSystem.js';
import { REGIONS } from '../src/data/regions.js';
import { ZONE_LIST } from '../src/data/zones/index.js';
import { EVENTS } from '../src/data/events.js';
import { FIESTA_PAGES } from '../src/data/fiestas.js';
import { CAPS } from '../src/data/caps.js';
import { MAX_LEVEL } from '../src/sim/rules.js';
import { nextSideToUnlock, nextToUnlock } from '../src/sim/chain.js';
import { regionState } from '../src/sim/regions.js';
import { sweepSeason } from '../src/sim/seasonEvents.js';

const settings = { music: false, musicVolume: 0.3, eventExit: 'pause', travel: false, instruments: { tiple: false } };
const date = new Date(2026, 10, 28);

test('«Everything at its maximum» keeps the player settings and the game opens it (v6.0.0)', () => {
  const root = maxedGame(settings, date);
  for (const [k, v] of Object.entries(settings)) assert.deepEqual(root.settings[k], v, k);
  assert.deepEqual(root.settings.visited, ZONE_LIST.map((z) => z.id), 'every zone of the map visited');
  const back = importSave(exportSave(root));
  assert.ok(back, 'the game opens it');
  assert.equal(back.playTime, 0);
  assert.equal(Object.keys(back.regions).length, REGIONS.length);
});

test('«Everything at its maximum»: every region, event and fiesta at its top, nothing left to build (v6.0.0)', () => {
  const root = maxedGame({}, date);
  const p = root.profile;
  assert.equal(p.renown, CAPS.renown);
  assert.deepEqual(p.zoneBoost, REGIONS.map((r) => r.id));
  for (const r of REGIONS) {
    const s = regionState(root, r.id);
    assert.equal(s.coins, CAPS.coins, r.id);
    for (const z of r.zones) {
      assert.ok(s.zones[z].complete, z);
      assert.equal(nextToUnlock(s, z) ?? nextSideToUnlock(s, z), null, z);
    }
    assert.ok(Object.values(s.stations).every((st) => st.level === MAX_LEVEL), r.id);
  }
  assert.equal(Object.keys(root.events.boards).length, EVENTS.length);
  for (const b of Object.values(root.events.boards)) {
    assert.equal(b.event.medal, 'gold');
    for (const z of Object.keys(b.zones)) assert.equal(nextToUnlock(b, z) ?? nextSideToUnlock(b, z), null);
  }
  const fiestas = FIESTA_PAGES.flatMap((pg) => pg.stickers);
  assert.deepEqual(p.fiestas, fiestas);
  assert.equal(Object.keys(root.events.season.boards).length, fiestas.length);
  // Won boards stay open even once their days of grace are over.
  assert.deepEqual(sweepSeason(root, new Date(2028, 0, 1)), []);
});
