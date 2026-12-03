// The ground's height in 3D (v7.0.0), split out of render3d/View3D.js so tests can check what stands where. Level
// wherever something stands (roads, fields, plots, yards, the plaza, the busway, the beach, the rocks and the sea);
// elsewhere a gentle roll and the zone's relief (render3d/relief.js).
import { reliefOf } from './relief.js';

export const FLAT = new Set(['road', 'farm', 'plot', 'building', 'plaza', 'busway', 'beach', 'rocks', 'sea']);

// Returns { relief, flat(x, z) (tile), heightAt(x, z) (at the grid's corners), groundY(x, z) (anywhere inside the
// zone, between the corners, as the mesh is drawn) }.
export function groundOf(zone, tiles) {
  const relief = reliefOf(zone, tiles);
  const flat = (x, z) => FLAT.has(tiles[x]?.[z]);
  const heightAt = (x, z) => {
    if ([[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([dx, dz]) => flat(Math.floor(x) + dx, Math.floor(z) + dz))) return 0;
    return (Math.sin(x * 0.55 + 1.3) + Math.cos(z * 0.47 + 0.4) + 2) * 0.07 + (relief ? relief.at(x, z) : 0);
  };
  const groundY = (x, z) => {
    const x0 = Math.floor(x);
    const z0 = Math.floor(z);
    const fx = x - x0;
    const fz = z - z0;
    const a = heightAt(x0, z0) * (1 - fx) + heightAt(x0 + 1, z0) * fx;
    const b = heightAt(x0, z0 + 1) * (1 - fx) + heightAt(x0 + 1, z0 + 1) * fx;
    return a * (1 - fz) + b * fz;
  };
  return { relief, flat, heightAt, groundY };
}
