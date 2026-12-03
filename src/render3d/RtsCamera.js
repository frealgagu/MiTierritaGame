// A real-time-strategy camera in the style of 0 A.D. (v7.0.0): it looks at a point on the ground from a distance,
// turned (yaw) and tilted (pitch), and every move eases in.
//   Keyboard (once the view has the focus): WASD or the arrows move; Q / E turn; R / F tilt; + / − or Z / X zoom; Space goes back to the start.
//   Mouse: the wheel zooms; dragging with the middle button (or the left one on empty ground) moves; dragging with the
//          right button turns and tilts; the pointer at an edge of the screen moves the view (edge scrolling).
//   Touch: one finger moves; two fingers pinch to zoom, twist to turn and slide up or down together to tilt.
import * as THREE from 'three';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const EDGE = 14; // px from the edge that scrolls
const KEYS = { up: ['w', 'arrowup'], down: ['s', 'arrowdown'], left: ['a', 'arrowleft'], right: ['d', 'arrowright'], turnL: ['q'], turnR: ['e'], tiltUp: ['r'], tiltDown: ['f'], zoomIn: ['+', '=', 'z'], zoomOut: ['-', 'x'] };

export class RtsCamera {
  constructor(camera, dom, { bounds, target, distance = 22, yaw = Math.PI / 4, pitch = 0.85 }) {
    this.camera = camera;
    this.dom = dom;
    this.bounds = bounds; // { minX, maxX, minZ, maxZ }
    this.start = { target: target.clone(), distance, yaw, pitch };
    this.goal = { target: target.clone(), distance, yaw, pitch };
    this.now = { target: target.clone(), distance, yaw, pitch };
    this.limits = { minDistance: 6, maxDistance: 48, minPitch: 0.35, maxPitch: 1.35 };
    this.keys = new Set();
    this.pointers = new Map();
    this.mouse = null; // last pointer position for edge scrolling
    this.edgeScroll = true;
    this.dragged = 0;
    this.bind();
    this.apply();
  }

  reset() {
    this.goal = { target: this.start.target.clone(), distance: this.start.distance, yaw: this.start.yaw, pitch: this.start.pitch };
  }

  // Moves the goal along the ground, in screen directions (forward is away from the camera).
  pan(right, forward) {
    const s = this.goal.distance * 0.045;
    const fx = -Math.cos(this.goal.yaw);
    const fz = -Math.sin(this.goal.yaw);
    this.goal.target.x += (fx * forward - fz * right) * s;
    this.goal.target.z += (fz * forward + fx * right) * s;
  }

  zoom(f) {
    this.goal.distance = clamp(this.goal.distance * f, this.limits.minDistance, this.limits.maxDistance);
  }

  // A point on the ground (y = 0) under a screen position.
  ground(x, y) {
    const r = this.dom.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? p : null;
  }

  // Every listener goes through here so dispose() can take them all off (the canvas is shared between zones).
  on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    (this.off ??= []).push(() => target.removeEventListener(type, fn, opts));
  }

  dispose() {
    for (const off of this.off ?? []) off();
    this.off = [];
  }

  bind() {
    const d = this.dom;
    this.on(d, 'contextmenu', (e) => e.preventDefault());
    this.on(d, 'wheel', (e) => {
      e.preventDefault();
      this.zoom(Math.exp(e.deltaY * 0.0012));
    }, { passive: false });
    // Keys only while the view has the focus (a click on it gives it), so the page around it still scrolls.
    d.tabIndex = 0;
    this.on(d, 'keydown', (e) => {
      const k = e.key.toLowerCase();
      if (k === ' ') {
        e.preventDefault();
        return this.reset();
      }
      if (Object.values(KEYS).flat().includes(k)) {
        this.keys.add(k);
        e.preventDefault();
      }
    });
    this.on(d, 'blur', () => this.keys.clear());
    this.on(window, 'keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    this.on(window, 'blur', () => this.keys.clear());
    this.on(d, 'pointerdown', (e) => {
      d.focus({ preventScroll: true });
      d.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button, type: e.pointerType });
      this.dragged = 0;
      if (this.pointers.size === 2) this.pinch = this.twoFinger();
      if (e.pointerType === 'mouse' && (e.button === 0 || e.button === 1)) this.grab = this.ground(e.clientX, e.clientY);
    });
    this.on(d, 'pointermove', (e) => {
      this.mouse = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null;
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      this.dragged += Math.abs(dx) + Math.abs(dy);
      p.x = e.clientX;
      p.y = e.clientY;
      if (this.pointers.size === 2) return this.onTwoFinger();
      if (p.button === 2) {
        // Right drag: turn and tilt.
        this.goal.yaw += dx * 0.006;
        this.goal.pitch = clamp(this.goal.pitch + dy * 0.004, this.limits.minPitch, this.limits.maxPitch);
        return;
      }
      // Left (on the ground), middle or one finger: grab the ground and drag it.
      const grab = this.grab ?? (this.grab = this.ground(e.clientX - dx, e.clientY - dy));
      const here = this.ground(e.clientX, e.clientY);
      if (grab && here) {
        this.goal.target.x += grab.x - here.x;
        this.goal.target.z += grab.z - here.z;
        this.now.target.x += grab.x - here.x;
        this.now.target.z += grab.z - here.z;
        this.apply();
      }
    });
    const up = (e) => {
      this.pointers.delete(e.pointerId);
      this.grab = null;
      this.pinch = this.pointers.size === 2 ? this.twoFinger() : null;
    };
    this.on(d, 'pointerup', up);
    this.on(d, 'pointercancel', up);
    this.on(d, 'pointerleave', (e) => e.pointerType === 'mouse' && (this.mouse = null));
  }

  twoFinger() {
    const [a, b] = [...this.pointers.values()];
    return { dist: Math.hypot(b.x - a.x, b.y - a.y), angle: Math.atan2(b.y - a.y, b.x - a.x), y: (a.y + b.y) / 2 };
  }

  onTwoFinger() {
    const now = this.twoFinger();
    const was = this.pinch ?? now;
    if (was.dist > 0) this.zoom(was.dist / Math.max(now.dist, 1));
    let turn = now.angle - was.angle;
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn < -Math.PI) turn += Math.PI * 2;
    this.goal.yaw -= turn;
    this.goal.pitch = clamp(this.goal.pitch + (now.y - was.y) * 0.005, this.limits.minPitch, this.limits.maxPitch);
    this.pinch = now;
  }

  update(dt) {
    const has = (name) => KEYS[name].some((k) => this.keys.has(k));
    const speed = dt * 14;
    let right = (has('right') ? 1 : 0) - (has('left') ? 1 : 0);
    let forward = (has('up') ? 1 : 0) - (has('down') ? 1 : 0);
    // Edge scrolling (mouse only, not while dragging).
    if (this.edgeScroll && this.mouse && !this.pointers.size) {
      const r = this.dom.getBoundingClientRect();
      if (this.mouse.x - r.left < EDGE) right -= 1;
      if (r.right - this.mouse.x < EDGE) right += 1;
      if (this.mouse.y - r.top < EDGE) forward += 1;
      if (r.bottom - this.mouse.y < EDGE) forward -= 1;
    }
    if (right || forward) this.pan(right * speed, forward * speed);
    if (has('turnL')) this.goal.yaw -= dt * 1.6;
    if (has('turnR')) this.goal.yaw += dt * 1.6;
    if (has('tiltUp')) this.goal.pitch = clamp(this.goal.pitch + dt, this.limits.minPitch, this.limits.maxPitch);
    if (has('tiltDown')) this.goal.pitch = clamp(this.goal.pitch - dt, this.limits.minPitch, this.limits.maxPitch);
    if (has('zoomIn')) this.zoom(Math.exp(-dt * 1.5));
    if (has('zoomOut')) this.zoom(Math.exp(dt * 1.5));
    const b = this.bounds;
    this.goal.target.x = clamp(this.goal.target.x, b.minX, b.maxX);
    this.goal.target.z = clamp(this.goal.target.z, b.minZ, b.maxZ);
    // Ease toward the goal.
    const k = 1 - Math.exp(-dt * 9);
    this.now.target.lerp(this.goal.target, k);
    this.now.distance += (this.goal.distance - this.now.distance) * k;
    this.now.yaw += (this.goal.yaw - this.now.yaw) * k;
    this.now.pitch += (this.goal.pitch - this.now.pitch) * k;
    this.apply();
  }

  apply() {
    const { target, distance, yaw, pitch } = this.now;
    const flat = Math.cos(pitch) * distance;
    this.camera.position.set(target.x + Math.cos(yaw) * flat, target.y + Math.sin(pitch) * distance, target.z + Math.sin(yaw) * flat);
    this.camera.lookAt(target);
  }
}
