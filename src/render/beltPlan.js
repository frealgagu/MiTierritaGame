// Which electric belts a zone shows, and where (v7.0.0: split out of render/Scene.js so the 2D and 3D maps draw the
// same belts). No drawing here: the 2D map draws them in render/Belts.js, the 3D one in render3d/belts.js.
//
// Since v4.3.1 there are two kinds of belt: segmented belts in their product's color (as the chain's pipes), from each
// belted station (transport level 50+) to where it sends, stepping farther out from the road where they overlap; and
// the general belt on the other side of the road, carrying unsold raw goods to the warehouse. A belt lights up while
// it carries cargo (and briefly after, so it does not flicker) and is dark gray otherwise.
import { pathLength } from '../core/path.js';
import { STATIONS_BY_ID } from '../data/stations.js';
import { hasBelt } from '../sim/rules.js';
import { ROAD_POS, zoneOf } from '../sim/chain.js';
import { normalDest } from '../sim/transport.js';
import { productColors } from './pipeColors.js';

export const SEG_SIDE = 0.3; // tiles: segmented belts running beside the road (stepping farther out where they cross)
export const SEG_LANE = 0.26; // tiles between adjacent segmented belt lanes
export const GENERAL_SIDE = -0.3; // general belt, on the opposite side of the road (v4.3.1)
export const YARD_GAP = 0.6; // tiles before the warehouse yard where belts end
const BELT_HOLD = 1.5; // s a belt stays lit after carrying cargo (prevents flicker)

// The last stretch of the road (corner to the warehouse door) crosses the yard, which is also the Willys' driveway:
// belts stop short beside the warehouse wall so the jeep does not drive over them.
export const beltEnd = (road) => pathLength(road.slice(0, -1)) - YARD_GAP;

export class BeltPlan {
  // stationIds: the zone's stations that can have a belt (its source, unless hidden, and its plots).
  constructor(zone, stationIds) {
    this.zone = zone;
    this.stationIds = stationIds;
    this.end = beltEnd(zone.muleRoad);
    this.segs = new Map();
    this.lastGeneral = new Map();
  }

  // Returns { belts: [{ a, b, side, color (hex, null for the general belt), on }], crates: [{ s, side, productId }] }
  // (a, b, s: distances along the zone's mule road; belts end short of the warehouse yard). Mules of belted stations
  // ride as crates: the map does not draw them.
  update(state, time) {
    const pos = ROAD_POS[this.zone.id];
    const segs = this.segs;
    const belted = this.stationIds.filter((id) => state.stations[id] && pos[id] !== undefined && hasBelt(state.stations[id].transport.level));
    for (const id of belted) {
      const dest = normalDest(state, id);
      const key = `${id}>${dest}`;
      if (!segs.has(key) && pos[dest] !== undefined) segs.set(key, { from: id, a: pos[id], b: pos[dest], product: Object.keys(STATIONS_BY_ID[id].out)[0], last: -Infinity });
    }
    const moving = [];
    for (const m of state.mules ?? []) {
      if (zoneOf(m.from) !== this.zone.id || !hasBelt(state.stations[m.from]?.transport.level ?? 0)) continue;
      // Only outbound cargo rides the belt; the way back is not drawn.
      if (m.phase !== 'go') continue;
      const general = m.to === 'warehouse' && normalDest(state, m.from) !== 'warehouse';
      const key = general ? null : `${m.from}>${m.to}`;
      if (general) this.lastGeneral.set(m.from, time);
      else {
        if (!segs.has(key) && pos[m.to] !== undefined) segs.set(key, { from: m.from, a: pos[m.from], b: pos[m.to], product: m.productId, last: -Infinity });
        const seg = segs.get(key);
        if (seg) seg.last = time;
      }
      const a = pos[m.from];
      if (pos[m.to] === undefined) continue;
      moving.push({ key, s: a + (pos[m.to] - a) * Math.min(m.t / m.duration, 1), productId: m.productId });
    }
    // Lanes: crossing segmented belts step farther outward from the road. Belted stations keep their lines: to their
    // normal target, and recently active ones (building a station in between retires the old segment).
    const colors = productColors(this.zone.id);
    const normal = new Set(belted.map((id) => `${id}>${normalDest(state, id)}`));
    const live = [...segs.entries()].filter(([key, x]) => belted.includes(x.from) && (normal.has(key) || time - x.last < 30)).sort((x, y) => Math.min(x[1].a, x[1].b) - Math.min(y[1].a, y[1].b));
    const laneEnd = [];
    const sideOf = {};
    const belts = [];
    for (const [key, x] of live) {
      const lo = Math.min(x.a, x.b);
      let lane = laneEnd.findIndex((e) => e <= lo + 0.05);
      if (lane < 0) lane = laneEnd.length;
      laneEnd[lane] = Math.max(x.a, x.b);
      sideOf[key] = SEG_SIDE + lane * SEG_LANE;
      belts.push({ a: x.a, b: x.b, side: sideOf[key], color: parseInt((colors[x.product] ?? '#6f777e').slice(1), 16), on: time - x.last < BELT_HOLD });
    }
    // The general belt: one shared belt from the earliest belted station that does not send to the warehouse, lit
    // from the earliest one sending now.
    const feeders = belted.filter((id) => normalDest(state, id) !== 'warehouse');
    if (feeders.length) {
      belts.push({ a: Math.min(...feeders.map((id) => pos[id])), b: pos.warehouse, side: GENERAL_SIDE, color: null, on: false });
      const sending = feeders.filter((id) => time - (this.lastGeneral.get(id) ?? -Infinity) < BELT_HOLD);
      if (sending.length) belts.push({ a: Math.min(...sending.map((id) => pos[id])), b: pos.warehouse, side: GENERAL_SIDE, color: null, on: true });
    }
    const crates = moving.filter((c) => c.s <= this.end).map((c) => ({ s: c.s, side: c.key ? sideOf[c.key] ?? SEG_SIDE : GENERAL_SIDE, productId: c.productId }));
    return {
      belts: belts.map((x) => ({ ...x, a: Math.min(x.a, x.b, this.end), b: Math.min(Math.max(x.a, x.b), this.end) })).filter((x) => x.b > x.a),
      crates,
    };
  }
}

// A lane beside the road, side tiles off its middle (positive: to the left of the way it runs), with mitered corners
// so a belt keeps its width round the bends: at(s) gives the lane's point at distance s along the road.
export function laneAt(road, side) {
  const cum = [0];
  for (let i = 1; i < road.length; i++) cum.push(cum[i - 1] + Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]));
  const normals = road.slice(1).map(([x, y], i) => {
    const dx = x - road[i][0];
    const dy = y - road[i][1];
    const len = Math.hypot(dx, dy) || 1;
    return [-dy / len, dx / len];
  });
  const offset = road.map(([x, y], i) => {
    const n1 = normals[Math.max(0, i - 1)];
    const n2 = normals[Math.min(normals.length - 1, i)];
    let mx = n1[0] + n2[0];
    let my = n1[1] + n2[1];
    const ml = Math.hypot(mx, my) || 1;
    mx /= ml;
    my /= ml;
    const k = side / Math.max(0.35, mx * n1[0] + my * n1[1]);
    return [x + mx * k, y + my * k];
  });
  return (s) => {
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const f = Math.min(1, Math.max(0, (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)));
    const [ax, ay] = offset[i - 1];
    const [bx, by] = offset[i];
    return { x: ax + (bx - ax) * f, z: ay + (by - ay) * f, dx: bx - ax, dz: by - ay };
  };
}

// The distances along the road where a belt from a to b bends (its ends and the road's corners in between).
export function bendsOf(road, a, b) {
  const out = [a];
  let s = 0;
  for (let i = 1; i < road.length; i++) {
    s += Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]);
    if (s > a + 1e-6 && s < b - 1e-6) out.push(s);
  }
  out.push(b);
  return out;
}
