# DRMC Film and Photography Club: website

The club's site, built with three.js and no build step. Phones and computers get the same site; see [Phones](#phones). It has two WebGL scenes:
- **Home**: the club's Canon AT-1, lit like a noir still. Its lens reflects the viewfinder. Scroll or pinch to pull focus into the glass, and keep going (or click the lens) to open the shutter into the viewfinder.
- **Viewfinder**: a landscape seen through a camera. It has a painterly filter, god rays, height fog, real thin-lens depth of field, halation, bloom, film emulation and grain.

The content pages are Achievements, Gallery, Executive Panel, About and Contact. They are built from `js/data.js`.

## Pages and routes

The site uses hash routes: `#/` (home), `#/viewfinder`, `#/about` (with the fests; `#/achievements` still opens it), `#/gallery`, `#/panel` and `#/contact`. The palette follows the time of day picked in the viewfinder (`data-tod`, see the top of `css/site.css`). Any other route shows a 404 frame.
- Both 3D scenes share one WebGL context. Only the visible one renders, and content pages pause WebGL entirely.
- The viewfinder loads in the background while you are on the home page.
- Moving between 3D scenes uses the iris shutter. While something loads, the loader shows a fun fact.

## Editing content (`js/data.js`)

| What | Where |
|---|---|
| Contact details, address and map | `CLUB` |
| Fun facts (loader, menu, About) | `FACTS` |
| Fests on the Achievements page | `FESTS` (posters in `assets/fests/`) |
| College leadership | `LEADERS`, shown in order above the executives. A person appears once both `name` and `photo` are set. The moderator's entry is waiting for these. |
| Executive panel | `PANEL.current.members`: set `name`, `role` and `photo: 'assets/team/name.webp'`. For past years, add names to `PANEL.past[i].names` as strings or `{ name, role }`. |
| Gallery | `js/gallery.js`, generated from the local `GALLERY` folder (106 photos, as WebP in `assets/gallery/full` (1800 px), `mid` (1000 px, for phones) and `thumb` (480 px); a new photo needs all three). Edit `title` or `cat` freely; the filter chips come from `cat`. |
| Past panels | `PANEL.past`, generated from `PANNEL/Database - FPC Executive Panels.xlsx`: names, roles and highlights only. Phone numbers and emails are never published. |

Panel photos are 4:5 WebP in two sizes: `name.webp` (720 × 900) and `name-400.webp` (400 × 500). For a matching look, crop so the head is a third of the height, starting 15% from the top.

## Run it

Serve the folder with any static server (ES modules don't load from `file://`):

```
py -m http.server 5173
```

Then open http://localhost:5173.

| URL flag | What it does |
|---|---|
| `?debug` | Opens the viewfinder's art-direction panel. Pressing **D** or triple-tapping the logo also works. |
| `?perf` | Shows a live performance and memory HUD, and logs a report every 5 s. |
| `?q=high` / `medium` / `low` | Forces a quality tier. By default the tier is picked per device. |
| `?time=sunrise` / `noon` / `sunset` / `night` | Starts at a time of day. |
| `?lapse` | Starts the time-lapse. |
| `?no3d` | Shows the site as a device without WebGL 2 sees it. |

## Controls

On the home page:
- **Scroll / pinch / ↑↓** pulls focus into the lens. On a phone, **swipe up** does the same.
- **Click the lens** or press **Enter** to go through.
- The home follows the viewfinder's time of day. Sunset and sunrise keep the golden-noir studio. Noon and night open the room onto the viewfinder's sea, sky, sun glint, fog bank and moon, with stars and fireflies at night.

In the viewfinder:

- **Drag** to orbit the view.
- **Scroll / pinch** to zoom (real focal length).
- **Tap** to focus, **long-press** for AE/AF lock, **double-tap** to reset.
- **Shift + scroll** or `[` `]` to change aperture.
- **Space** for the shutter, **G** for the grid, **1–5** for film stocks.
- **T** steps through sunrise, noon, sunset and night. **L** (or the ⏱ button) starts the time-lapse, which cycles through all four with the clouds racing.
- Tap any readout (aperture, ISO, EV, lens, focus) to put it on the dial.

## Tuning the look

Open the debug panel (**D**) and press **📋 Copy settings JSON** to copy every value. Paste it into `DEFAULTS` in `js/config.js` to make it permanent. **💾 Save in browser** keeps your values locally while you experiment.

## Cloud PNGs

1. Put PNGs with transparent backgrounds into `assets/clouds/`.
2. List them in `assets/clouds/clouds.json`:

```json
{ "cards": [ { "file": "cloud1.png", "az": -20, "el": 6, "size": 40, "rotation": 0, "opacity": 1, "flip": false } ] }
```

The fields are:
- `az`: degrees left (−) or right (+) of the opening camera heading.
- `el`: degrees above the horizon.
- `size`: angular width in degrees.

To place clouds visually, open the debug panel and drag PNGs onto the page. Each one lands at the view centre, and you can adjust it under **Clouds → PNG cards**. **📋 Copy clouds.json** then gives you the manifest.

## Files

| Path | Contents |
|---|---|
| `js/config.js` | All tunable values and film stocks. |
| `js/shaders.js` | All GLSL. |
| `js/post.js` | The post-processing pipeline. |
| `js/world.js` | Terrain, shadow, sky, cloud cards and dust. |
| `js/ui.js` | Viewfinder UI, dial and iris. |
| `js/site.js` | The entry point: router, iris and loader, menu. Loads no 3D by itself. |
| `js/stage.js` | Everything that needs WebGL: shared renderer, both scenes, home input and frame loop. Fetched only for the 3D pages. |
| `js/home.js` | The home scene: camera model, lens glass, noir lighting and the focus pull. |
| `js/viewfinder.js` | The viewfinder scene: camera rig, input and frame. |
| `js/pages.js` | Content pages, footer and lightbox. |
| `js/data.js` | All club content. |
| `js/perf.js` | Performance and memory monitor with budgets. |
| `css/site.css` | Site shell, home, menu and page styles. `css/style.css` holds the viewfinder UI. |
| `assets/models/canon-at1.glb` | "Canon AT-1" by AleixoAlonso on Sketchfab, CC BY 4.0. The credit is in the footer and must stay. |
| `assets/vendor/three-0.170.0/` | three.js, its glTF and Draco loaders (MIT). Local, so no import map or CDN is needed. |
| `assets/home/` | Photographs of the home scene for each time of day, upright and wide. |
| `assets/brand/` | Club logos as recolourable SVG masks, plus icons. |
| `js/quality.js` | Device tiers and adaptive resolution. |
| `js/debug.js` | The debug panel. |
| `js/capture.js` | Shutter sound and framed prints. |
| `assets/models/yanmen_hi.glb` | Desktop mesh: cleaned, decimated and re-baked from the `.blend`. |
| `assets/models/yanmen_lo.glb` | Phone mesh: same process. |

## How a frame is made

1. The terrain is lit by a golden sun with a static soft shadow map and teal sky fill. Height fog scatters toward the sun.
2. The sky dome has procedural clouds, PNG cloud cards and a sun disc. Below the horizon it ray-traces a sea plane: it reflects the sky, catches a sun glint and a shimmering glitter path, and fades into haze. A broken fog bank sits on the water, and the god rays pass through its gaps. Each time of day (sunrise, noon, sunset, night) sets its own sky, sun, fog, sea and grade. At night the disc becomes a full moon with maria and a halo, and the sea turns silver.
   Fireflies, house lights and distant village lights are glow points. They are drawn into the HDR image after the paint pass, so they stay crisp and still get bokeh, bloom and halation. Stars are added the same way. The house lights also cast warm light on the walls near them.
3. The paint pass runs a structure tensor and an anisotropic Kuwahara filter (8 sectors with polynomial weights). A flow-aligned brush smear then adds bristles, impasto relief and canvas weave.
4. God rays come from a radial blur of the sky around the sun.
5. Depth of field uses the thin-lens circle of confusion (focal length, ƒ-number, focus distance, sensor size) with a golden-angle bokeh gather.
6. A highlight pyramid produces bloom and halation. Halation is a red-orange halo that hugs bright edges.
7. Film emulation applies dye crosstalk, per-layer characteristic curves, split toning, ISO-dependent grain, optical vignetting, chromatic aberration and gate weave.

When nothing moves, the heavy passes are cached and only the grain animates. This saves battery on phones.

## Phones

- The home opens on a photograph of the camera scene (about 30 KB), so it can be read and tapped at once. The live 3D loads behind it and fades in. With data saver on, or on 2G, the photograph stays until the visitor opens the viewfinder.
- If WebGL 2 is missing, the 3D fails to load, or the phone takes the GPU away, the photograph comes back and the viewfinder shows a short message. Every other page keeps working.
- Content pages never download the 3D engine.
- When nobody has touched the screen for 9 seconds, the 3D drops to 16 fps to save battery.
- The phone layout is at the end of `css/site.css`. Tap targets are at least 40 px.

## Performance budget

`js/perf.js` adds up the memory held by render targets, textures and geometry, and reads the JS heap where Chrome exposes it. It compares these, and the 95th-percentile frame time, against fixed budgets:

| Measure | Budget |
|---|---|
| JS heap | 220 MB |
| GPU, desktop | 360 MB |
| GPU, phone | 220 MB |
| p95 frame time | 34 ms |

When a budget is exceeded, the render scale steps down. Open `?perf` to watch the numbers, or run `__perf.report()` in the console.

## Before going live

- The Editor's Note font is a desktop licence. Check that its licence covers web embedding, or buy the webfont licence.
