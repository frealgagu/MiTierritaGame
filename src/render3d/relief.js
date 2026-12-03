// Relief in 3D (v7.0.0): hills and mountains rising from a zone's own ground, where the zone has them on the 2D map.
// Only open ground rises (roads, yards, fields and stations stay flat, render3d/View3D.js: heightAt), and the land
// beyond the edge (render3d/outskirts.js) carries the same slopes on.
//   Bogotá: the Eastern Hills along its east edge (gy = 0, eucalyptus woods in 2D) and Monserrate above them, its
//   white sanctuary on the summit and the funicular's red car going up and down its track (render/Terrain.js:
//   buildMonserrate).
import * as THREE from 'three';
import { MATS, at, box, gable, mat } from './models.js';

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

const RELIEF = {
  bogota: {
    // The hills: rising from gy = 4.5 to the edge, and on beyond it.
    ridge: { from: 4.5, height: 2.6 },
    // Monserrate, behind La Candelaria (2D: [38.5, 1.2]); its summit just beyond the edge.
    peak: { x: 38.5, z: -5, r: 13, h: 13, top: 0.2 },
    // The funicular climbs the peak's slope from its foot in the hills.
    funicular: { from: [37.2, 3.4], to: [38.3, -2.6] },
    // No eucalyptus on Monserrate's clearing (2D: MONSERRATE_CELLS), nor on the track and round the sanctuary.
    clear: (x, z) => !(x >= 35 && x <= 42 && z <= 4) && Math.hypot(x - 38.5, z + 5) > 2.2,
  },
};

// The relief's height at (x, z) and whether a plant may stand there (clear), with the zone's spec; null for a zone
// without relief.
export function reliefOf(zone) {
  const r = RELIEF[zone.id];
  if (!r) return null;
  const at = (x, z) => {
    let h = 0;
    if (r.ridge) h += r.ridge.height * smooth((r.ridge.from - z) / r.ridge.from);
    if (r.peak) {
      const d = Math.hypot(x - r.peak.x, z - r.peak.z) / r.peak.r;
      // A rounded mountain with a small level summit for the sanctuary.
      const top = r.peak.top ?? 0.2;
      h += r.peak.h * smooth((1 - d) / (1 - top)) * (1 + 0.05 * Math.sin(x * 1.7) * Math.cos(z * 1.3) * Math.min(1, d / top));
    }
    return h;
  };
  return { spec: r, at, clear: r.clear ?? (() => true) };
}

// What stands on the relief: the sanctuary on Monserrate's summit and the funicular. heightOf: the ground's height
// anywhere (in or beyond the zone). Returns { group, update(time) }.
export function reliefDecor(relief, heightOf) {
  const group = new THREE.Group();
  const parts = { update: () => {} };
  const { peak, funicular } = relief.spec;
  if (peak) {
    // The sanctuary: a white church with a red roof and two towers, on the summit.
    const church = new THREE.Group();
    const white = mat(0xfafafa);
    church.add(at(box(1.4, 0.8, 0.8, white), 0, 0.4, 0));
    church.add(at(gable(1.4, 0.8, 0.35, MATS.roof), 0, 0.8, 0));
    for (const z of [-0.25, 0.25]) {
      church.add(at(box(0.3, 1.3, 0.3, white), 0.75, 0.65, z));
      church.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.35, 4), MATS.roof), 0.75, 1.47, z));
    }
    church.scale.setScalar(1.3);
    church.position.set(peak.x, heightOf(peak.x, peak.z) - 0.05, peak.z);
    church.rotation.y = Math.PI / 2;
    group.add(church);
  }
  if (funicular) {
    // The track: sleepers and two rails following the slope; the red car rides it up and down.
    const [ax, az] = funicular.from;
    const [bx, bz] = funicular.to;
    const len = Math.hypot(bx - ax, bz - az);
    const turn = -Math.atan2(bz - az, bx - ax);
    const point = (f) => {
      const x = ax + (bx - ax) * f;
      const z = az + (bz - az) * f;
      return new THREE.Vector3(x, heightOf(x, z) + 0.04, z);
    };
    const steps = Math.ceil(len * 3);
    const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.04, 0.4), MATS.wood, steps + 1);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    for (let k = 0; k <= steps; k++) sleepers.setMatrixAt(k, m.compose(point(k / steps), q, new THREE.Vector3(1, 1, 1)));
    group.add(sleepers);
    const railMat = mat(0x37474f);
    for (let k = 0; k < steps; k++) {
      const p = point(k / steps);
      const n = point((k + 1) / steps);
      const seg = n.clone().sub(p);
      for (const side of [-0.13, 0.13]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(seg.length(), 0.03, 0.03), railMat);
        const off = new THREE.Vector3(Math.sin(turn) * side, 0.03, Math.cos(turn) * side);
        rail.position.copy(p.clone().add(n).multiplyScalar(0.5).add(off));
        rail.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), seg.clone().normalize());
        group.add(rail);
      }
    }
    // The red car with its windows, tilted with the slope.
    const car = new THREE.Group();
    car.add(at(box(0.55, 0.32, 0.36, mat(0xd7263d)), 0, 0.2, 0));
    car.add(at(box(0.5, 0.1, 0.37, MATS.window), 0, 0.27, 0));
    group.add(car);
    parts.update = (time) => {
      // Up in 20 s, a rest at the top, down again.
      const c = (time % 50) / 50;
      const f = c < 0.4 ? smooth(c / 0.4) : c < 0.5 ? 1 : c < 0.9 ? 1 - smooth((c - 0.5) / 0.4) : 0;
      const p = point(f);
      const ahead = point(Math.min(1, f + 0.02));
      const behind = point(Math.max(0, f - 0.02));
      car.position.copy(p);
      car.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), ahead.sub(behind).normalize());
    };
  }
  group.traverse((o) => o.isMesh && (o.castShadow = true));
  return { group, update: (time) => parts.update(time) };
}
