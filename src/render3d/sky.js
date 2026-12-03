// The sky and the water in 3D (v7.0.0, phase 8 of docs/plan-3d.md): a dome with a gradient that follows the hour (blue
// by day, orange at dusk, deep blue at night), the sun's disc, the moon and the stars at night, low-poly clouds
// drifting around the edge of the zone (never between the camera and the map), and water whose surface rolls in small
// waves, with flat-shaded facets that catch the light.
import * as THREE from 'three';

const R = 300; // the dome's radius: inside the camera's far plane (400)

// --- Water: one shared clock for every water surface ---
export const WATER_TIME = { value: 0 };

// A material for water that rolls: the vertices move up and down with three crossing waves (in world space, so
// neighboring surfaces match). up: the mesh's own up axis (a plane lying flat has +z up; a box has +y).
export function waterMaterial(color, { amp = 0.1, scale = 1, up = 'y', opacity = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.1, flatShading: true, transparent: opacity < 1, opacity });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = WATER_TIME;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float s = ${scale.toFixed(3)};
        float wave = sin(wp.x * 0.9 * s + uTime * 1.4) * 0.5 + sin(wp.z * 1.3 * s - uTime * 1.1) * 0.4 + sin((wp.x + wp.z) * 0.5 * s + uTime * 0.7) * 0.5;
        transformed.${up} += wave * ${amp.toFixed(3)};`,
      );
  };
  m.customProgramCacheKey = () => `water-${amp}-${scale}-${up}`;
  return m;
}

// --- The sky dome ---
const VERT = `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = `uniform vec3 top; uniform vec3 horizon; varying vec3 vDir;
  void main() { float h = clamp(vDir.y, 0.0, 1.0); gl_FragColor = vec4(mix(horizon, top, pow(h, 0.6)), 1.0); }`;
const TOP_DAY = new THREE.Color(0x4f95d6);
const TOP_NIGHT = new THREE.Color(0x060b1c);
const TOP_DUSK = new THREE.Color(0x5a6aa8);

export class Sky {
  constructor(scene, N, rng = Math.random) {
    this.N = N;
    this.group = new THREE.Group();
    this.uniforms = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() } };
    const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 12), new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, fog: false }));
    dome.renderOrder = -10;
    // Stars: points on the dome, most of them low (the RTS camera looks down, so it sees the sky near the horizon).
    const pos = new Float32Array(700 * 3);
    for (let k = 0; k < 700; k++) {
      const a = rng() * Math.PI * 2;
      const y = 0.015 + rng() ** 2.5 * 0.9;
      const r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(a) * r * R * 0.95, y * R * 0.95, Math.sin(a) * r * R * 0.95], k * 3);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.stars.renderOrder = -9;
    // The sun's disc and the moon, on the sun's path.
    const disc = (r, color) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8), new THREE.MeshBasicMaterial({ color, fog: false, transparent: true, depthWrite: false }));
      m.renderOrder = -8;
      return m;
    };
    this.sunDisc = disc(9, 0xfff3c4);
    this.moon = disc(7, 0xf1efe2);
    this.group.add(dome, this.stars, this.sunDisc, this.moon);
    scene.add(this.group);
    // Clouds: a ring around the zone, drifting slowly round it.
    this.cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true, emissive: 0xffffff, emissiveIntensity: 0.15 });
    const ico = new THREE.IcosahedronGeometry(1, 0);
    this.clouds = [];
    for (let k = 0; k < 9; k++) {
      const c = new THREE.Group();
      const puffs = 3 + Math.floor(rng() * 3);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(ico, this.cloudMat);
        const s = 1.4 + rng() * 1.4;
        m.scale.set(s * 1.3, s * 0.8, s);
        m.position.set((p - puffs / 2) * 1.8 + rng(), rng() * 0.8, rng() * 1.5);
        c.add(m);
      }
      const cloud = { obj: c, a: (k / 9) * Math.PI * 2 + rng() * 0.4, r: N * (1.05 + rng() * 0.7), y: N * 0.28 + rng() * N * 0.18, speed: 0.008 + rng() * 0.006 };
      c.rotation.y = rng() * Math.PI;
      scene.add(c);
      this.clouds.push(cloud);
    }
  }

  // sunDir: unit vector to the sun; day 0..1; dusk 0..1; horizon: the fog's color (so the far hills melt into it).
  update(dt, camera, sunDir, day, dusk, horizon) {
    this.group.position.copy(camera.position);
    this.uniforms.top.value.copy(TOP_NIGHT).lerp(TOP_DAY, day).lerp(TOP_DUSK, dusk * 0.4);
    this.uniforms.horizon.value.copy(horizon);
    this.stars.material.opacity = Math.max(0, 1 - day * 1.6);
    this.stars.visible = this.stars.material.opacity > 0.01;
    this.stars.rotation.y += dt * 0.004;
    this.sunDisc.position.copy(sunDir).multiplyScalar(R * 0.85);
    this.sunDisc.material.color.setHex(dusk > 0.3 ? 0xffb070 : 0xfff3c4);
    this.sunDisc.visible = sunDir.y > -0.05;
    // The moon low over the horizon opposite the sun, where the camera can see it.
    this.moon.position.set(-sunDir.x, 0.05 + Math.max(0, -sunDir.y) * 0.12, -sunDir.z).normalize().multiplyScalar(R * 0.8);
    this.moon.visible = sunDir.y < 0.1;
    this.cloudMat.color.setRGB(0.25 + 0.75 * day, 0.27 + 0.73 * day, 0.35 + 0.65 * day).lerp(new THREE.Color(0xffc49a), dusk * 0.4);
    this.cloudMat.emissiveIntensity = 0.05 + 0.15 * day;
    const N = this.N;
    for (const c of this.clouds) {
      c.a += c.speed * dt;
      c.obj.position.set(N / 2 + Math.cos(c.a) * c.r, c.y, N / 2 + Math.sin(c.a) * c.r);
    }
  }
}
