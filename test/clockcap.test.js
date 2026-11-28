import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COUNTRY_CAP, RUN_CAP, YEAR_SECONDS, capCountryClock, capRunClock, countryTimePlayed, runTimePlayed } from '../src/sim/clockCap.js';
import { hourOf, dayOf, seasonOf } from '../src/sim/calendar.js';
import { cappedPlayTime, cappedRunTime } from '../src/ui/capped.js';
import { exportSave, importSave } from '../src/core/SaveSystem.js';
import { bankRun } from '../src/sim/logros.js';
import { CAPS } from '../src/data/caps.js';
import { newGame } from './helpers/game.js';

test('the country clock never passes 1,000 h: whole years come off, the date stays and «∞» stays (v6.0.0)', () => {
  const root = newGame();
  const t = COUNTRY_CAP + 12345.5;
  root.playTime = t;
  root.events.slots = [{ until: t + 100 }, null];
  root.events.last = { finca: t - 50 };
  const shift = capCountryClock(root);
  assert.ok(shift > 0 && shift % YEAR_SECONDS === 0);
  assert.ok(root.playTime < COUNTRY_CAP);
  assert.equal(hourOf(root.playTime), hourOf(t));
  assert.equal(dayOf(root.playTime) % 16, dayOf(t) % 16);
  assert.equal(seasonOf(root.playTime).id, seasonOf(t).id);
  assert.equal(root.events.slots[0].until - root.playTime, 100, 'the slot frees at the same moment');
  assert.equal(root.playTime - root.events.last.finca, 50);
  assert.equal(countryTimePlayed(root), t);
  assert.equal(cappedPlayTime(countryTimePlayed(root)), '∞');
  assert.equal(capCountryClock(root), 0, 'nothing more to take off');
});

test('a region run clock never passes 100 h; the years lived keep counting (v6.0.0)', () => {
  const root = newGame();
  const s = root.regions.cafetero;
  const t = RUN_CAP + 999;
  s.playTime = t;
  capRunClock(s);
  assert.ok(s.playTime < RUN_CAP);
  assert.equal(runTimePlayed(s), t);
  assert.equal(cappedRunTime(runTimePlayed(s)), '∞');
  bankRun(s, root.profile);
  const life = root.profile.lifetime;
  assert.equal(life.playTime, t, 'the finished run counts in full');
  life.playTime = 10 ** 12;
  bankRun(s, root.profile);
  assert.equal(life.playTime, CAPS.years * YEAR_SECONDS, 'kept within the 100 years it counts for');
});

test('a save from before the caps opens within them (v6.0.0)', () => {
  const root = newGame();
  root.playTime = COUNTRY_CAP * 3;
  root.regions.cafetero.playTime = RUN_CAP * 5;
  const back = importSave(exportSave(root));
  assert.ok(back.playTime < COUNTRY_CAP);
  assert.ok(back.regions.cafetero.playTime < RUN_CAP);
  assert.equal(countryTimePlayed(back), COUNTRY_CAP * 3);
  assert.equal(runTimePlayed(back.regions.cafetero), RUN_CAP * 5);
});
