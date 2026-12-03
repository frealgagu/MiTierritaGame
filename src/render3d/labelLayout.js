// Where the 3D map's labels go on screen (v7.0.0), so they stay readable: no label sits on another (the one behind
// moves up just enough), the routes' signs stay on the screen (pinned to its edge, pointing to where the route is,
// when it is off to one side) and out from under the game's bar, buttons and messages (the HUD), and whatever is
// still under the HUD fades so it shows there is something there. Pure: render3d/View3D.js measures and draws.
//
// items: [{ x, y (the anchor on screen, px), w, h (the label's size), depth (nearer first), prio (lower first:
// placed earlier, moved less), pin (keep it on screen and out of the HUD: the routes) }]; hud: [{ x, y, w, h }].
// Returns, for each item: { x, y (its center), edge ('l', 'r', 't', 'b' when pinned to that edge, else null), dim }.
const area = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const clamp = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));

export function layoutLabels(items, { W, H, hud = [], margin = 6, gap = 2 }) {
  const out = new Array(items.length);
  const placed = [];
  const order = items.map((_, i) => i).sort((a, b) => items[a].prio - items[b].prio || items[a].depth - items[b].depth);
  for (const i of order) {
    const it = items[i];
    const { w, h } = it;
    let x = it.x;
    let y = it.y;
    let edge = null;
    // A pinned label keeps room for its arrow between it and the screen's edge.
    const m = it.pin ? margin + 6 : margin;
    const rect = () => ({ x: x - w / 2, y: y - h / 2, w, h });
    const onScreen = (cx, cy) => cx - w / 2 >= m - 0.5 && cx + w / 2 <= W - m + 0.5 && cy - h / 2 >= m - 0.5 && cy + h / 2 <= H - m + 0.5;
    if (it.pin) {
      if (it.x < 0) edge = 'l';
      else if (it.x > W) edge = 'r';
      else if (it.y < 0) edge = 't';
      else if (it.y > H) edge = 'b';
      x = clamp(x, m + w / 2, W - m - w / 2);
      y = clamp(y, m + h / 2, H - m - h / 2);
      // Out from under the HUD: the shortest way that stays on screen.
      for (let k = 0; k < 4; k++) {
        const o = hud.find((b) => area(rect(), b) > 0);
        if (!o) break;
        const ways = [[o.x - w / 2 - gap, y], [o.x + o.w + w / 2 + gap, y], [x, o.y - h / 2 - gap], [x, o.y + o.h + h / 2 + gap]].filter(([cx, cy]) => onScreen(cx, cy));
        if (!ways.length) break;
        [x, y] = ways.reduce((best, p) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(best[0] - x, best[1] - y) ? p : best));
      }
    }
    // Off the labels already placed: up above the one it touches (down below it, for a pinned label at the top).
    for (let k = 0; k < 12; k++) {
      const o = placed.find((b) => area(rect(), b) > 0);
      if (!o) break;
      const up = o.y - gap - h / 2;
      y = !it.pin || up - h / 2 >= m ? up : o.y + o.h + gap + h / 2;
    }
    const r = rect();
    placed.push(r);
    out[i] = { x, y, edge, dim: hud.some((b) => area(r, b) > w * h * 0.25) };
  }
  return out;
}
