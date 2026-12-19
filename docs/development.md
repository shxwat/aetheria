# Working on Aetheria

Start with the [local setup](../README.md#run-locally). All runtime assets are included. Blender and Python are only needed to regenerate artwork or produce a recording.

## Rendering

The sky and reflective materials share the local [HDR panorama](../public/scenery/sky.hdr). The directional light casts shadows. [Post-processing](../src/post.ts) uses the camera depth buffer for contact shading. [Surface credits](../public/materials/sources.txt) list the sources of the stone, cabinetry and fabric maps.

[Light fixtures](../src/streetLights.ts) share three point lights. Register room lights in keep-local coordinates through `illuminate` alongside their geometry. Use `nightOnly` for street lamps.

## Architecture and frame timing

After installing dependencies, run `npm run models` with Blender on PATH to regenerate all building pairs. Use `npm run models -- keep gatehouse` for a subset. [Architecture](../art/architecture.py) builds each mesh in metres. The packer preserves material names and UVs because [building batches](../src/buildings.ts) apply textures at runtime. Run `node tests/models.mjs` after an export.

[Joinery](../src/joinery.ts) builds the palace's turned woodwork, columns and candle holders. Keep these features in the existing material batches.

With the local server running, `npm run benchmark` measures the valley, street and hall at 1280 × 720 in headless Chrome. Compare frame times on the same machine. The benchmark fixes resolution and discards the first 20 frames of each view.

## Palace interiors

[upperPalace.ts](../src/upperPalace.ts) defines the rooms, stairs and balcony. [furnishings.ts](../src/furnishings.ts) builds cloth panels, cushions and book bindings. [valleyChart.ts](../src/valleyChart.ts) draws the map from the city layout. The browser test walks both flights in both directions and visits every upper room.

The hall occupies the lower floor of the keep at world coordinates (20, 13, −51). [palace.ts](../src/palace.ts) cuts the opening in the visible and shadow passes, builds the interior in local coordinates, and registers collision boxes in world coordinates. If the keep scale or tower locations change, check the door clearance and rear wall from inside. The browser test saves the entrance, both lighting modes, and a close-up of the throne.

### West wall and waterfalls

[spillway.ts](../src/spillway.ts) defines the arch centres, widths and sill elevation shared with [water.ts](../src/water.ts). When changing the western cliff or walls, review the daylight and night outlet captures, plus the front and river-level views. Check that the stonework reaches the terrain, the flow starts behind the grilles and the impact foam stays on the river.

## Verify changes

Keep the dev server running. In a second terminal, run the following commands from the project root.

```sh
npm run check
npm test
npm run build
```

- `npm run check` checks TypeScript and formatting. Run `npm run format` to apply the project's Prettier settings.
- `npm test` opens Chrome through Playwright. Set `CHROME_CHANNEL` to select another installed Chromium channel. To use a different server, run `npm test -- http://localhost:5173`.
- The browser test interrupts one model request to verify the retry screen. It then checks the two skies, pause state, walking routes, interactions, portal, aerial controls, and tour. It fails on console errors after retry.
- Inspect the captures in `validation/<timestamp>/` for visual changes. The test saves the opening view, street, river, waterfalls, fountain, and seven fixed viewpoints. These captures are for human review. The test does not compare pixels.
- When changing the opening composition, copy the approved `valley.webp` from the validation run to `public/valley.webp`. This image covers the canvas until the first live frame renders.
- `npm run build` produces `dist/`. Use `npm run preview` to inspect the production output.

## How the scene fits together

Start with [main.ts](../src/main.ts). It creates the renderer, awaits [world assembly](../src/world.ts), [warms up the GPU](../src/warmup.ts), and connects the camera controller. Each frame advances the world and camera, updates the HUD, and renders through [post-processing](../src/post.ts).

| Change                                                      | Start here                                                                                                                                  |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Building locations, roads, spawn routes, tour shots         | [layout.ts](../src/layout.ts)                                                                                                               |
| Movement, collision, pointer lock, tour playback            | [controller.ts](../src/controller.ts), [tour.ts](../src/tour.ts)                                                                            |
| Model loading, shared materials, near and far instances     | [buildings.ts](../src/buildings.ts)                                                                                                         |
| Street furniture, bridges, market props, interactions       | [world.ts](../src/world.ts), [bridges.ts](../src/bridges.ts), [market.ts](../src/market.ts)                                                 |
| Terrain heights, islands, trees, wildlife placement         | [terrain.ts](../src/terrain.ts), [landscape.ts](../src/landscape.ts), [geology.ts](../src/geology.ts) and [woodland.ts](../src/woodland.ts) |
| Sky, daylight transitions, festival lanterns, light pooling | [sky.ts](../src/sky.ts), [lanterns.ts](../src/lanterns.ts), [streetLights.ts](../src/streetLights.ts)                                       |
| River reflection, waterfalls, foam, spray                   | [water.ts](../src/water.ts)                                                                                                                 |
| Market jets, ripples, garden ponds                          | [fountains.ts](../src/fountains.ts)                                                                                                         |
| Vegetation and flower cards                                 | [botany.ts](../src/botany.ts) and [plantCards.ts](../src/plantCards.ts)                                                                     |
| Wildlife and animation                                      | [animals.ts](../src/animals.ts), [birds.ts](../src/birds.ts), [fish.ts](../src/fish.ts)                                                     |
| Editable art and source assets                              | [art](../art/), [making-of](../making-of/), [public](../public/)                                                                            |

### Scene conventions

- Y is up. Paths use X/Z coordinates. Use `groundHeight` for terrain and `streetHeight` for walkable routes that cross bridges.
- Keep visible geometry and collision geometry aligned. After moving a building, bridge, or gate, run the walking tests.
- The main camera sees layers 0 and 1. The river reflection sees layer 0. Mark fine details and reflective surfaces with `userData.detail` before the final layer assignment in `world.ts`.
- Use independent seeds for procedural placement so editing one system leaves other systems stable. Animation time and frame deltas are in seconds.
- Append `?qa=1` to enable the inspection hooks used by [the browser test](../tests/exploration.mjs). Normal visits avoid the drawing-buffer readback cost.

## Capture a reel

With the dev server running on port 5400, use Chrome and FFmpeg with libx264. The [recorder](../making-of/reel.mjs) writes intermediate files to `validation/reel/`. Run the proof pass to check three frames per shot before encoding the whole sequence.

```sh
node making-of/reel.mjs --proof
node making-of/reel.mjs
```

The full pass advances the simulation at fixed intervals, locks building detail, refreshes water reflections every frame and captures the canvas without the HUD. It produces a silent 1920 × 1080, 60 fps MP4.

To include the original score, install NumPy and SciPy in a Python environment and run the following.

```sh
python3 making-of/score.py
ffmpeg -i making-of/Aetheria-Reddit.mp4 -i validation/reel/score.wav -c:v copy -af volume=-2dB -c:a aac -b:a 224k -movflags +faststart making-of/Aetheria-Reddit-Scored.mp4
```

The [botanical atlas generator](../art/build_botanical_atlas.py) also needs Pillow.
