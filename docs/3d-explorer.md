# 3D Car Explorer

Page: `explorer.html` (full screen, without the site header). Linked from the home page car map panel ("Open the 3D explorer") and from `pages.html`.

The page shows an interactive 3D car with three views (Complete, Transparent, Exploded). Every part that belongs to one of the 10 store categories can be hovered and clicked, and links to the existing catalog route `products.html?cat=<slug>`. There is no separate catalog or shop.

## Files

| File | Role |
|---|---|
| `explorer.html` | Page shell (Header, Footer, `#wbx-host`). Includes a no-JS list of category links. |
| `assets/css/explorer.css` | All explorer styles (stage, side list, dock, panel, mobile sheet). |
| `assets/js/explorer/catalog.js` | **Single source of truth** for categories, part names, and part → category mapping. |
| `assets/js/explorer/explorer.js` | Entry point: lazy-loads Three.js + modules, wires UI ↔ 3D, deep links. |
| `assets/js/explorer/ui.js` | DOM: category list, mode buttons, part/category panel, tooltip, loader, fallback. |
| `assets/js/explorer/stage.js` | Renderer, lights, studio environment, shadows, resize, on-demand rendering, quality tiers. |
| `assets/js/explorer/controls.js` | Orbit camera: drag, pinch, Ctrl/⌘ + wheel zoom, keyboard, inertia, camera tweens. |
| `assets/js/explorer/modes.js` | Complete / Transparent / Exploded animation, x-ray shader, highlight and dimming. |
| `assets/js/explorer/picking.js` | Raycast hover/click picking on the real 3D meshes. |
| `assets/js/explorer/vehicle.js` | Builds every component (engine, brakes, fuel system…) and its explode vector. |
| `assets/js/explorer/body.js` | Parametric car body, cut into separate panels (hood, doors, fenders, bumpers…). |
| `assets/js/explorer/geometry.js`, `materials.js` | Geometry helpers and PBR material library. |

Everything is a classic script on the `window.WBX` namespace (no ES modules, no fetch), so the page also works when opened from disk (`file://`), like the rest of the prototype. Three.js r159 is the copy already in `assets/js/three/three.min.js`.

## Changing which part goes to which category

Edit only `catalog.js`:

- `CATEGORIES` lists the 10 store categories. The `slug` values must match the `cat` values in `products.html`.
- `PARTS` maps a part type to `{ en, cats }`. The first slug in `cats` is the primary category. Any extra slugs show as extra links in the part panel. Example: `oil_pan: ['engine', 'filters']`.
- `cats: []` shows the part but makes it non-selectable (used for wheels/tyres and the interior, which have no store category).
- Component IDs in the 3D scene are `<type>` or `<type>_<side>` (`fl, fr, rl, rr, l, r`). For example, `caliper_fl` resolves to the `caliper` entry.
- `WBX.catalog.route(slug)` is the only place that builds a store URL.

## Full-screen layout

`explorer.html` has no site header, so the explorer fills the whole screen (`100svh`). A small bar inside the stage holds the logo (links to `index.html`) and a "Parts catalog" link. The footer is still below.

The camera fits the car into the free area between the category list, the part panel, the top bar and the controls. That area is measured by `ui.chrome()`, `ui.sideWidth()` and `ui.panelWidth()`, so the car is not hidden behind the panels on short screens either.

## Scroll tour (opening showcase)

When the page opens, nothing moves on its own. The page is longer than the screen and the 3D stage stays pinned (`position: sticky`) while the visitor scrolls:

1. Complete car.
2. See-through.
3. Taken apart.
4. Each of the 10 categories is lit in turn on the car and in the list.
5. Back together.

Scrolling up plays it backwards. The amount of see-through and separation follows the scroll position (`modes.scrub`). The camera eases between preset views (`controls.follow`).

The tour ends and the explorer becomes fully interactive when the visitor:

- drags the car,
- clicks a part,
- uses a category or a control,
- or presses "Skip the tour".

The extra scroll length then folds away, and the stage stays where it is on screen. The ▷ button in the controls plays the tour again. On touch screens, a vertical swipe over the car scrolls the page; a sideways drag turns the car.

Settings are in `explorer.js` (`buildTour`):

- step titles,
- weights (scroll length per step),
- camera angle per step,
- `VH_PER_UNIT` (screen heights per weight unit).

The tour is skipped when the page is opened with a deep link.

## Deep links

`explorer.html?cat=brakes` opens the explorer with the brakes category selected. `?part=radiator` selects a single part. `?mode=transparent|exploded` opens in that view.

## Performance and fallback

- Three.js and the modules load only when the page mounts. A progress loader is shown while they load.
- Frames are rendered only while something moves. Rendering pauses when the stage is off-screen or the tab is hidden.
- There are three quality tiers (pixel ratio, shadows, antialias). The tier is picked from the device and lowered automatically if the frame rate drops.
- Meshes are merged per component and material (about 230 draw calls, about 256k triangles).
- Without WebGL (or if loading fails), the stage shows the 10 categories as plain links to `products.html?cat=…`.
- `prefers-reduced-motion` turns off auto-rotate and shortens transitions.

## Assets and licensing

The vehicle is **built in code**. It uses no third-party 3D models, textures or HDRIs; the studio environment and textures are generated at runtime. The only external code is Three.js (MIT licence), which was already in the project. Nothing needs attribution.

### Why not a downloaded model

The free models found during research had at least one of these problems:

- No interior parts (body shell only).
- The car and the engine come from separate sources with different scales and styles.
- A CC-BY-NC or "editorial only" licence, which does not allow commercial use on a store site.
- Too heavy for the web without retopology.

Sources reviewed:

- [tevy.dev Rally Car](https://tevy.dev/models/rally-car)
- [Vinish.Dev free sports cars](https://vinish.dev/free-3d-models/sports-cars)
- [grab3d sedan](https://grab3d.com/models/vehicles/sedan/)
- [mint.gg green sedan](https://mint.gg/free-3d-models/green-sedan-car)
- [Sketchfab V6 engine](https://sketchfab.com/3d-models/v6-car-engine-with-engine-morethem-7309cf5e6b07435c962f954513ca170e)
- [Sketchfab four-cylinder block](https://sketchfab.com/3d-models/four-cylinder-engine-block-9ded1d8f996a4dcf9fe8faadb944f1ab)
- [CGTrader inline-four](https://cgtrader.com/3d-models/vehicle/vehicle-part/engine-inline-four-cylinder) (paid)
- [TurboSquid inline-4 cutaway](https://www.turbosquid.com/3d-models/3d-animated-inline4-dohc-16valve-car-engine-detailed-3d-model-model-2631140) (paid)

Check each licence again before buying or using any of them.

### Upgrading to a purchased model later

For more realism, buy a single full-vehicle model with separated parts and a commercial web licence (for example, a cutaway or "full chassis" model from TurboSquid or CGTrader). Then:

1. In Blender, split and name the meshes with the same component IDs used here (`hood`, `door_front_l`, `caliper_fl`, `radiator`, …). The full list is the keys of `WBX.explorer.current.three.vehicle.byId`.
2. Export it as a Draco-compressed `.glb`. Keep it under about 8 MB and 300k triangles.
3. Replace the procedural build in `vehicle.js` with a loader that wraps each named node in the same component record (`{ id, type, layer, explode, delay, meshes, … }`). Three.js `GLTFLoader` and `DRACOLoader` from the same r159 release are needed, and the page must then be served over HTTP (not `file://`).

`catalog.js`, `modes.js`, `picking.js`, `ui.js` and the store links stay unchanged.

## Known limitations

- The procedural car looks clean and studio-like, but it is not a scanned production car. Internals are simplified but recognisable.
- Testing was done in headless Chrome with software WebGL (SwiftShader) at desktop and phone sizes. Check it once on real iOS Safari and a mid-range Android phone before launch.
- The Arabic page (`ar.html`) does not link to the explorer yet, and the explorer UI text is English only. The catalog already holds Arabic category names (`ar`) for a later RTL version.
