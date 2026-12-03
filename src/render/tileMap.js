// The tile map of a zone (terrain type of every tile), without drawing anything (v6.0.0: out of Terrain.js, so the 3D
// renderer can read it without Pixi).
import { createRng } from '../core/rng.js';

// Zone welcome signboard (v3.12) beside the highway, and the zone keeper beside it (in Bogotá, v4.5, both shifted
// `zone.signShift` tiles). Here so the 3D map can place them too.
export const ZONE_SIGN = [18.9, 21.7];
export const KEEPER_SPOT = [16.5, 22.8];

// Tile terrain type from zone data. jeeps: Willys count (v3.9: with two,
// highway widens by second lane).
export function buildTileMap(zone, jeeps = 1) {
  const n = zone.size;
  const tiles = Array.from({ length: n }, () => Array(n).fill('grass'));
  const fill = (x, y, w, h, type) => {
    for (let gx = x; gx < x + w; gx++) for (let gy = y; gy < y + h; gy++) if (tiles[gx]?.[gy]) tiles[gx][gy] = type;
  };
  const road = (pts, type = 'road') => {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
      for (let s = 0; s <= steps; s++) {
        const gx = Math.floor(ax + ((bx - ax) * s) / steps);
        const gy = Math.floor(ay + ((by - ay) * s) / steps);
        if (tiles[gx]?.[gy]) tiles[gx][gy] = type;
      }
    }
  };
  fill(zone.farm.x, zone.farm.y, zone.farm.w, zone.farm.h, 'farm');
  for (const p of zone.plots) fill(p.x, p.y, 3, 3, 'plot');
  fill(zone.warehouse.x, zone.warehouse.y, zone.warehouse.w, zone.warehouse.h, 'building');
  // TransMilenio lane (v4.6, Bogotá): concrete median beside avenue; cross streets layer on top.
  for (const lane of zone.transmilenio ?? []) road(lane, 'busway');
  road(zone.muleRoad);
  road(zone.jeepRoad);
  if (jeeps > 1) road(zone.jeepRoad2);
  for (const r of Object.values(zone.routes ?? {})) road(r.road);
  fill(zone.yard.x, zone.yard.y, zone.yard.w, zone.yard.h, 'road');
  if (zone.plaza) {
    // Vélez plaza (v3.29): stone paving, surrounding streets, and framing houses (kept clear of props).
    const pz = zone.plaza;
    fill(pz.x, pz.y, pz.w, pz.h, 'plaza');
    road(pz.street);
    for (const [hx, hy] of pz.houses) fill(Math.floor(hx), Math.floor(hy), 1, 1, 'building');
  }
  if (zone.island) markIsland(tiles, zone);
  return tiles;
}

// Tiles a road path crosses (same stepping as the tile map).
export function roadTiles(pts) {
  const out = [];
  for (let i = 1; i < (pts?.length ?? 0); i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
    for (let s = 0; s <= steps; s++) out.push(`${Math.floor(ax + ((bx - ax) * s) / steps)},${Math.floor(ay + ((by - ay) * s) / steps)}`);
  }
  return out;
}

// Island zones (v5.4, the special zone: `zone.island`): open sea on every side. Tiles outside a square with
// rounded corners (`corner`, in tiles) are sea, and so are a few border tiles away from roads and buildings
// (coves). Land along the sea is beach, or coral rock on the shore `rocky` names ('west': the gx = 0 side, where
// La Piscinita is). The second Willys lane counts as built even with one Willys, so the coast never changes.
function markIsland(tiles, zone) {
  const n = zone.size;
  const R = zone.island.corner ?? 5;
  const rng = createRng(zone.seed * 7 + 3);
  const lane2 = new Set(roadTiles(zone.jeepRoad2));
  const built = (x, y) => lane2.has(`${x},${y}`) || (tiles[x]?.[y] && tiles[x][y] !== 'grass');
  const inside = (gx, gy) => {
    const dx = Math.max(R - (gx + 0.5), 0, gx + 0.5 - (n - R));
    const dy = Math.max(R - (gy + 0.5), 0, gy + 0.5 - (n - R));
    return Math.hypot(dx, dy) <= R;
  };
  const clear = (gx, gy) => {
    for (let x = gx - 1; x <= gx + 1; x++) for (let y = gy - 1; y <= gy + 1; y++) if (built(x, y)) return false;
    return true;
  };
  const border = (gx, gy) => gx === 0 || gy === 0 || gx === n - 1 || gy === n - 1;
  const sea = [];
  for (let gx = 0; gx < n; gx++) {
    for (let gy = 0; gy < n; gy++) {
      const r = rng();
      if (built(gx, gy)) continue;
      if (!inside(gx, gy) || (border(gx, gy) && clear(gx, gy) && r < 0.3)) sea.push([gx, gy]);
    }
  }
  for (const [x, y] of sea) tiles[x][y] = 'sea';
  const shore = [];
  for (let gx = 0; gx < n; gx++) {
    for (let gy = 0; gy < n; gy++) {
      if (tiles[gx][gy] !== 'grass') continue;
      let wet = border(gx, gy);
      for (let x = gx - 1; x <= gx + 1 && !wet; x++) for (let y = gy - 1; y <= gy + 1; y++) if (tiles[x]?.[y] === 'sea') wet = true;
      if (wet) shore.push([gx, gy]);
    }
  }
  for (const [x, y] of shore) tiles[x][y] = zone.island.rocky === 'west' && x <= 2 ? 'rocks' : 'beach';
}
