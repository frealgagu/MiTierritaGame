// The 3D map as main.js sees it (v7.0.0): the same interface as the 2D Scene, while three.js and the 3D view
// (render3d/View3D.js) load on their own the first time 3D is chosen, so the 2D game does not carry them. Until the
// view is ready it keeps what it is told (the selection, the guide) and hands it over.
export class Scene3D {
  constructor(host, game, sound, zone) {
    this.host = host;
    this.onSelect = () => {};
    this.onBackground = () => {};
    this.onTalk = () => {};
    this.impl = null;
    this.dead = false;
    this.pending = { select: null, guide: null };
    host.hidden = false;
    import('./View3D.js').then(({ View3D }) => {
      if (this.dead) return;
      const v = (this.impl = new View3D(host, game, zone));
      v.onSelect = (id) => this.onSelect(id);
      v.onBackground = () => this.onBackground();
      v.onTalk = (z) => this.onTalk(z);
      v.select(this.pending.select);
      v.setGuide(this.pending.guide);
    });
  }

  get stations() {
    return this.impl?.stations ?? {};
  }

  get dayNight() {
    return this.impl?.dayNight ?? { hour: 10 };
  }

  select(id) {
    this.pending.select = id;
    this.impl?.select(id);
  }

  setGuide(id) {
    this.pending.guide = id;
    this.impl?.setGuide(id);
  }

  update(dt) {
    this.impl?.update(dt);
  }

  resize() {
    this.impl?.resize();
  }

  destroy() {
    this.dead = true;
    this.impl?.destroy();
    this.host.hidden = true;
  }
}
