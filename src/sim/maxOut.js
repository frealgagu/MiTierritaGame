// Everything at its maximum (v6.0.0): a whole game for testing, made in the save editor (⚡ Todo al máximo, in its
// Advanced tab). It starts from a new game and keeps only the player's settings (sound, music and its instruments,
// volumes, trips, minimize or pause…); the language lives outside the save. Then:
//   - every region open (the special zone and Bogotá too), every zone open and complete, every station, hauler,
//     warehouse and route at level 100 with the second ending reached, every research and goal, «All to the next
//     milestone» bought, and what a region keeps when it restarts at its maximum;
//   - coins, sold and produced at their caps (per run, per region and for the whole game), clocks at 0:00:00 and
//     every notice already seen; every zone of the map visited;
//   - the profile: Renown and Prestige, offline hours, events without waiting, every album, decoration and pet,
//     ten medals of each kind in every event, every achievement (the grand finale seen, it plays from its button);
//   - every region event open at once and won with gold in its last round, its upgrades bought, its stations at 50,
//     coins, sold and produced at their caps; it keeps running from the clock at 0 when events are minimized;
//   - the twelve fiesta stickers and every season event open and won the same way, each in the edition open on
//     `date`, else the next one.
import { createGameState, createInitialState, linkRegion } from './state.js';
import { REGIONS, REGION_OF_ZONE } from '../data/regions.js';
import { ZONES_BY_ID, ZONE_LIST } from '../data/zones/index.js';
import { STATIONS_BY_ID } from '../data/stations.js';
import { RESEARCH } from '../data/research.js';
import { GOALS_BY_ZONE } from '../data/goals.js';
import { EVENTS, eventKey } from '../data/events.js';
import { LOGROS, GRAN_FINAL_LOGRO } from '../data/logros.js';
import { ALBUM } from '../data/album.js';
import { DECOR } from '../data/decor.js';
import { CAPS } from '../data/caps.js';
import { FIESTAS_BY_ID, FIESTA_PAGES } from '../data/fiestas.js';
import { SEASON_EVENT_OF_FIESTA } from '../data/plaza.js';
import { OFFLINE_COSTS, WORK_COSTS, CHIVA_STEPS, PETS } from './renown.js';
import { createSourceState, createStationState } from './production.js';
import { createEventState } from './events.js';
import { sourceOf } from './chain.js';
import { MAX_LEVEL, EVENT_MAX_LEVEL } from './rules.js';
import { GRACE_DAYS, editionOf, seasonOf, ymd } from './seasonEvents.js';
import { today, windowIn } from './fiestas.js';

// A zone's stations (its chain and its side plots) and what each one makes or brings in.
const stationsOf = (z) => [...new Set([...ZONES_BY_ID[z].chain, ...(ZONES_BY_ID[z].plots ?? []).map((p) => p.stationId)])].filter((id) => STATIONS_BY_ID[id]);
const productsOf = (id) => [...Object.keys(STATIONS_BY_ID[id].out ?? {}), ...Object.keys(STATIONS_BY_ID[id].by ?? {})];
const importsOf = (id) => (STATIONS_BY_ID[id].imports ?? []).map((imp) => imp.product);

// Every notice already seen (ui/Chatter.js, ui/HUD.js): each zone's welcome, «enough to build …» for each station,
// each event's announcement in every round, lunch and night.
const hintsOf = (region) => [
  ...region.zones.map((z) => `welcome:${z}`),
  ...region.zones.flatMap(stationsOf),
  ...EVENTS.filter((e) => region.zones.includes(e.zone)).flatMap((e) => Array.from({ length: CAPS.eventRound + 1 }, (_, k) => `evento:${e.id}:${k + 1}`)),
  'lunch',
  'night',
];

// An event board at its maximum: its stations (and the zone's side ones, the Finca's Compostera) at 50, coins, sold
// and produced at their caps.
function maxBoard(board, zoneId) {
  board.playTime = 0;
  board.coins = CAPS.coins;
  board.totalEarned = CAPS.coins;
  board.zones[zoneId].dispatch.level = EVENT_MAX_LEVEL;
  for (const id of stationsOf(zoneId)) if (STATIONS_BY_ID[id].side && !board.stations[id]) board.stations[id] = createStationState();
  for (const [id, st] of Object.entries(board.stations)) {
    st.level = EVENT_MAX_LEVEL;
    st.transport.level = EVENT_MAX_LEVEL;
    for (const x of productsOf(id)) {
      board.stats.sold[x] = CAPS.run.sold;
      board.stats.produced[x] = CAPS.run.produced;
    }
  }
  return board;
}

// The edition of a fiesta open on `date`, else its next one.
function editionFor(fiestaId, date) {
  const open = editionOf(fiestaId, date);
  if (open) return open;
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dates = FIESTAS_BY_ID[fiestaId].dates;
  let [start, end] = windowIn(dates, day.getFullYear());
  if (start < day) [start, end] = windowIn(dates, day.getFullYear() + 1);
  return { start, end, until: new Date(end.getFullYear(), end.getMonth(), end.getDate() + GRACE_DAYS) };
}

export function maxedGame(settings = {}, date = today(), now = Date.now()) {
  const root = createGameState(now);
  root.playTime = 0;
  root.settings = { ...structuredClone(settings), visited: ZONE_LIST.map((z) => z.id) };
  const regions = REGIONS.filter((r) => !r.wip);

  for (const r of regions) {
    root.regions[r.id] ??= createInitialState(now, r.id);
    const s = linkRegion(root, r.id);
    s.playTime = 0;
    s.coins = CAPS.coins;
    s.totalEarned = CAPS.coins;
    s.mastered = true;
    for (const z of r.zones) {
      s.zones[z].unlocked = true;
      s.zones[z].complete = true;
      s.zones[z].dispatch.level = MAX_LEVEL;
      for (const id of stationsOf(z)) {
        s.stations[id] ??= id === sourceOf(z) ? createSourceState(id) : createStationState();
        s.stations[id].level = MAX_LEVEL;
        s.stations[id].transport.level = MAX_LEVEL;
        for (const p of productsOf(id)) {
          s.stats.sold[p] = CAPS.run.sold;
          s.stats.produced[p] = CAPS.run.produced;
        }
        for (const p of importsOf(id)) s.stats.imported[p] = CAPS.run.imported;
      }
      for (const g of GOALS_BY_ZONE[z] ?? []) if (!s.goals.claimed.includes(g.id)) s.goals.claimed.push(g.id);
    }
    for (const route of Object.values(s.routes)) route.level = MAX_LEVEL;
    s.research = RESEARCH.filter((x) => REGION_OF_ZONE[x.zone] === r.id).map((x) => x.id);
    s.counted = { sold: CAPS.total.sold, produced: CAPS.total.produced };
    s.hints = hintsOf(r);
    Object.assign(s.keep, { resets: CAPS.resets, done: true, willys2: true, chivas: Math.min(...CHIVA_STEPS.map((c) => c.every)), workLevel: WORK_COSTS.length });
  }

  // The player's profile.
  const p = root.profile;
  p.renown = CAPS.renown;
  p.renownTotal = CAPS.prestige;
  p.offlineLevel = OFFLINE_COSTS.length;
  p.freeEvents = true;
  p.onDemand = regions.map((r) => r.id);
  p.zoneBoost = regions.map((r) => r.id);
  p.album = ALBUM.flatMap((pg) => pg.stickers.map((x) => x.id));
  p.decor = Object.fromEntries(regions.map((r) => [r.id, { owned: DECOR.flatMap((cat) => cat.options.map((o) => `${cat.id}:${o.id}`)), chosen: {} }]));
  p.pets = Object.fromEntries(regions.map((r) => [r.id, Object.fromEntries(Object.entries(PETS).map(([k, d]) => [k, d.max]))]));
  p.medals = Object.fromEntries(EVENTS.map((e) => [e.id, { best: 'gold', count: { gold: CAPS.medalsPerKind, silver: CAPS.medalsPerKind, bronze: CAPS.medalsPerKind } }]));
  p.medalBonus = Object.fromEntries(regions.filter((r) => EVENTS.some((e) => r.zones.includes(e.zone))).map((r) => [r.id, ['bronze', 'silver', 'gold']]));
  p.logros = Object.fromEntries([...LOGROS, GRAN_FINAL_LOGRO].map((l) => [l.id, l.tiers.length]));
  p.totals = { sold: CAPS.total.sold, produced: CAPS.total.produced };
  p.grandFinaleSeen = true; // it can be watched from its button; it does not play by itself after loading
  const life = (region) => {
    const sold = {};
    const produced = {};
    for (const z of region.zones) for (const id of stationsOf(z)) for (const x of productsOf(id)) {
      sold[x] = CAPS.total.sold;
      produced[x] = CAPS.total.produced;
    }
    return { sold, produced, earned: CAPS.lifetimeEarned, playTime: 0 };
  };
  p.lifetime = life(regions.find((r) => r.id === 'cafetero'));
  p.lifetimes = Object.fromEntries(regions.filter((r) => r.id !== 'cafetero').map((r) => [r.id, life(r)]));

  // Every region event open, won with gold in its last round and still running.
  const ev = root.events;
  ev.slots = [null, null];
  for (const def of EVENTS) {
    const key = eventKey(def);
    const board = maxBoard(createEventState(def, CAPS.eventRound), def.zone);
    board.research = def.actions.map((a) => a.id);
    board.hints = hintsOf(REGIONS.find((r) => r.id === REGION_OF_ZONE[def.zone]));
    Object.assign(board.event, { medal: 'gold', time: 0, done: true, away: 0 });
    ev.boards[key] = board;
    ev.count[key] = CAPS.eventRound;
    ev.last[key] = 0;
  }

  // The fiestas: every sticker, and every season event open and won.
  const season = seasonOf(root);
  season.told ??= {};
  const fiestas = FIESTA_PAGES.flatMap((pg) => pg.stickers);
  p.fiestas = [...fiestas];
  for (const id of fiestas) {
    const def = SEASON_EVENT_OF_FIESTA[id];
    const ed = editionFor(id, date);
    const board = maxBoard(createEventState(def, 1), def.zone);
    board.hints = [`welcome:${def.zone}`, ...stationsOf(def.zone), 'lunch', 'night'];
    board.event.season = { fiesta: id, start: ymd(ed.start), end: ymd(ed.end), until: ymd(ed.until), prize: false };
    Object.assign(board.event, { time: 0, done: true });
    season.boards[id] = board;
    season.done[id] = ymd(ed.start);
    season.told[id] = ymd(ed.start);
  }
  return root;
}
