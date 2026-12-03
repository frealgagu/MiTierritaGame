# Plan: the game in 3D (v7.0.0, development)

Goal: the game drawn in 3D, with a camera that moves like a real-time strategy game (0 A.D.): pan, turn, tilt and
zoom freely over each zone, on a computer and on a phone. The simulation (`src/sim`, `src/core`) and the HTML
interface (panels, events, album, settings) stay as they are; only the map drawing (`src/render`, PixiJS 2D
isometric, about 19,500 lines, 10,300 of them hand-drawn buildings) is replaced.

## Phase 0 — Proof of concept (done)

`poc3d/index.html` + `src/poc3d/` (run `npx vite`, open `/poc3d/`; bundled for the progress page with
`node tools/poc3d-build.mjs`):

- three.js 0.186.1 (MeshStandardMaterial, soft shadows, fog), one tile = one unit, y up.
- The Finca from its real data: the tile map (`src/render/tileMap.js`, split out of `Terrain.js` without Pixi) as a
  gently rolling terrain that is flat under roads and buildings, the diorama's earth sides, far mountains.
- A low-poly kit (`models.js`): whitewashed houses with colored zócalos and tile roofs, tanks, chimney with smoke,
  water wheel, drying beds under glass, coffee bushes with cherries and palms (instanced), mules with their pack,
  the Willys. Each station is a short recipe of kit parts.
- Driven by the game's own `World` and `Game`: mules from `region.mules` along the mule path, the Willys from its
  dispatch, day and night from the country clock (sun path, sky color, lit windows), speeds ×1/×5/×20.
- RTS camera (`RtsCamera.js`): WASD/arrows, Q/E turn, R/F tilt, wheel and +/− zoom, Space resets; drag the ground
  to move, right-drag to turn and tilt, edge scrolling; touch: one finger moves, two fingers pinch, twist and tilt.
  Eased motion, bounds.
- Picking: tap a building to select it (panel with level and production); HTML labels follow the stations.

## Phase 1 — A 3D renderer beside the 2D one (done, v7.0.0 in development)

`src/render3d/`: a `Scene3D` with the interface `main.js` uses from `render/Scene.js` (update, select, setGuide,
pickAt/stationAt, stationWorldPoint, resize, destroy, onSelect/onBackground/onTalk), so both renderers can be
switched by a setting (⚙️ › Vista del mapa: 2D or 3D beta) and compared on the same save. Camera state per zone in the settings.

Done: `render3d/Scene3D.js` (lazy wrapper, three.js in its own chunk of about 140 KB gzipped) and `render3d/View3D.js`
(any zone, live mules and Willys, labels that select, guide arrow, camera per zone, one shared WebGL renderer). The
proof of concept page now runs the same `View3D`.

## Phase 2 — Terrain for every zone (first pass done)

All 68 zones from their tile maps: roads, yards, plazas, the sea and beaches of the special zone, Bogotá's large
map and TransMilenio lane, rivers; vegetation by region (coffee, plantain, rice, cacao, palms, páramo) as
instanced meshes; per-region looks (`render/look.js`).

Done: `render3d/themes.js` (a look for each of the 40 zone themes and the towns by style) and `render3d/nature.js`
(instanced low-poly kinds); sea around the island and beyond the coast; Vélez's plaza. Left for later: rivers, the
TransMilenio lane's details, the decor chosen in the album (`render/look.js`), animals that walk.

## Phase 3 — Buildings (first pass done)

The largest part: 415 stations drawn by hand in 2D. Proposed: grow the kit (walls, roofs, sheds, tanks, chimneys,
belts, silos, kilns, signs, crops) and give each station a short recipe, grouped by archetypes, region by region.
Alternative: glTF models made by an artist (prettier, heavier, needs licensing and a pipeline).

Done: `render3d/buildings.js`, 24 archetypes assigned by rules on each station's name (5 of the 415 fall back to a
plain house; the sources are their fields), with smoke and turning wheels. Each station's own recipe, where the
archetype is not enough, comes with Phase 8.

## Phase 4 — What moves (first pass done)

Mules and belts, Willys and chivas, buses and boats, animals, pets, keepers, fiesta decorations, weather (rain),
fireworks, smoke, event art.

Done: `render3d/movers.js` (belts and crates, chivas and tractomulas, TransMilenio, wandering animals and people, the
zone's sign and keeper, rain, fiesta decor and particles). Left: boats and whales, kites, the Christmas manger and
the kings, the año viejo, the procession and the silleta, event art.

## Phase 5 — Interaction (done)

Tapping stations and signs, labels and status icons, guide arrows, framing a station, event boards and the fiesta
plaza, the zone map transitions.

Done: status icons (`render/status.js`), exit and plaza signs, framing on select, the keeper and route vehicles to
tap; with the rest of phase 4 (fiesta figures, kites, boats and whales). Each event's own art (render/EventArt.js,
2,000 lines of drawings) moves to phase 8; on event boards the pest still shows as the station's status icon.

## Phase 6 — Phones (done; to be measured on a real phone)

Android (Capacitor WebView, WebGL2): automatic quality (shadows, pixel ratio, draw distance), instancing, merged
geometry, levels of detail, battery; three.js adds about 170 KB gzipped. Measure on a low-end phone before Phase 3.

Done: `render3d/bake.js` (one mesh per material for each building, vehicle and person; mountains merged), instanced
crates and smoke, quality levels with an automatic mode and a ⚙️ setting. Draw calls (high quality, the max save):
Finca 318 → 171, Bogotá 898 → 478; low quality 96 and 225. Still to do: measure on the owner's phone.

## Phase 7 — Release

3D as an optional beta, then the default once every zone is complete; then Pixi and `src/render` go.

## Phase 8 — More detail (first pass done)

Once every zone has its 3D view: each event's art on its board, richer models and materials (textures, more parts per building, animated
workers), better water and sky, closer to the 2D art's level of detail.

Done (before the first release, at the owner's request): each event's scene (`render3d/eventArt.js`: seven kinds of
scene chosen by the event's id, changing with each upgrade bought), workers at the stations and in the fields,
pasture animals that graze and wander, a sky dome with the sun, moon, stars and clouds (`render3d/sky.js`), water
that rolls; no square platform (`render3d/outskirts.js`: the land goes on to the mountains, into the sea on the coast);
relief (`render3d/relief.js`) in Bogotá (the Eastern Hills, Monserrate with its sanctuary and funicular), the Eje
Cafetero, Santander (the Chicamocha canyon), Boyacá and Cundinamarca (the salt mountain, Guatavita's lagoon). Left for later: each event's own drawing where its kind of scene is not enough, more parts per building,
textures.

Zone-by-zone check: `npm run check:3d -- <save file> [out dir]` (tools/check-3d.mjs, with `npx vite --port 5199`
running) opens every zone on a phone-sized screen and reports labels cut at the screen's edge, under the HUD or
overlapping, stations with no label, page errors and stations the camera does not frame when selected, with a
screenshot of each zone. `test/render3d.test.js` checks without a browser that stations and roads stand on level
ground and that the signs, the keeper and the routes' signs stand inside the zone, clear of the stations.

## Decisions (the owner, 3 December 2026)

- Art direction: stylized low-poly as in the proof of concept for now; more detail in a later phase (Phase 8).
- The 2D view stays as an option; 2D is the default at first (may change later).
- The first 3D release is complete: every region at once, not the Eje Cafetero first.
- Touch gestures: as in the proof of concept.
- Versions: development carries 7.0.0 until it is published.
