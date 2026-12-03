// Baking a model (v7.0.0, phase 6 of docs/plan-3d.md): a building from the kit is dozens of small meshes, one draw
// call each (twice with shadows). Once built it does not change, so its meshes are merged into one per material,
// in the model's own space: a few draw calls per building instead of dozens. Parts that move or hide (a mill's
// wheel, a mule's sacks) and instanced meshes stay as they are. Used for every model that moves as a whole too
// (mules, vehicles, people) and for the mountains around.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function bake(model) {
  model.updateMatrixWorld(true);
  const inverse = model.matrixWorld.clone().invert();
  const keep = new Set();
  for (const part of [model.userData.wheel, model.userData.sacks]) part?.traverse((o) => keep.add(o));
  const byMaterial = new Map();
  const merged = [];
  model.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || keep.has(o) || Array.isArray(o.material)) return;
    // Same attributes for every piece: positions and normals, no index, in the model's space.
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
    for (const name of Object.keys(geo.attributes)) if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const list = byMaterial.get(o.material) ?? [];
    list.push(geo);
    byMaterial.set(o.material, list);
    merged.push(o);
  });
  if (merged.length < 2) return model;
  const userData = merged[0].userData;
  for (const o of merged) o.parent.remove(o);
  for (const [material, geos] of byMaterial) {
    const mesh = new THREE.Mesh(mergeGeometries(geos, false), material);
    for (const g of geos) g.dispose();
    mesh.castShadow = !material.transparent;
    mesh.receiveShadow = true;
    mesh.userData = { ...userData };
    model.add(mesh);
  }
  return model;
}
