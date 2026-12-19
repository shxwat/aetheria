<div align="center">

# Aetheria

**A fairytale city you can walk through, built with Three.js and TypeScript.**

[Explore the valley](https://aetheria-zindex.vercel.app) · [Run locally](#run-locally) · [Developer guide](docs/development.md) · [MIT license](LICENSE)

</div>

![Aetheria under the aurora, with lanterns above the river and the palace on the hill](docs/images/aurora.jpg)

Start above the rooftops, then press **V** to land in Old Town. Follow the river past the watermill and cross the bridge to the palace. If you get there before sunset, press **N** and watch the windows light up all the way back down the hill.

The city runs in a WebGL 2 browser. The screenshots below come from the same scene you can explore.

| Kingfisher Bridge                                                          | The Crown Court                                                      |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| ![The mill wheel turning beside the stone bridge](docs/images/mill.jpg)    | ![The palace towers and courtyard in daylight](docs/images/keep.jpg) |
| **Lantern Lane**                                                           | **Hall of the Dawn**                                                 |
| ![A street lined with half-timbered houses at night](docs/images/lane.jpg) | ![The throne beneath a stained-glass window](docs/images/hall.jpg)   |

## Three ways to explore

- **Walk the city** to visit the market, find the fountains and follow the high road up to the castle.
- **Aerial view** lets you orbit the skyline or fly out to the floating gardens.
- **Guided tour** takes you from the valley to the palace in about a minute. Choose **Take control** to continue on foot.

### Find the royal balcony

Choose **Palace** in aerial view to start at the gate. Press **E** to raise the grille. Cross the courtyard and press **E** again to swing open the double doors. Inside, turn right and climb both flights of stairs, doubling back at the landing. The upper gallery connects the Queen’s Chamber, Royal Library, Map Room and balcony.

Look closely at the map on the desk. It’s [drawn from the same coordinates](src/valleyChart.ts) that place the streets and buildings outside.

## Controls

A keyboard and mouse work best. Click the scene to capture the pointer while walking.

| On foot                      | In the air                | Anywhere                             |
| ---------------------------- | ------------------------- | ------------------------------------ |
| **W A S D** Walk             | **W A S D** Move          | **V** Switch view                    |
| **Mouse** Look around        | **Drag** Orbit            | **N** Change sky                     |
| **Shift** Sprint             | **Right-drag** Pan        | **Esc** Pause or resume              |
| **Space** Jump               | **Scroll** Zoom           | **? button** Controls and brightness |
| **E** Interact               | **R / F** Rise or descend |                                      |
| **R** Return to the entrance |                           |                                      |

## Run locally

Use Node.js 22.12+ and npm. The models, textures and sky are included, so you can run the city without installing Blender.

```sh
git clone https://github.com/shxwat/aetheria.git
cd aetheria
npm ci
npm run dev -- --port 5400 --strictPort
```

Open [localhost:5400](http://localhost:5400). To make a production build, run `npm run build` and serve the generated `dist/` directory.

## Under the hood

- **Architecture** · A [Blender script](art/architecture.py) generates 12 building types at two levels of detail. [Three.js](src/buildings.ts) batches repeated buildings by material and switches meshes as you approach.
- **Water** · The [river](src/water.ts) reflects the scene from a second camera. The waterfalls and [stone outlets](src/spillway.ts) share positions and widths so the flow lines up with each arch.
- **Movement** · The [walking controller](src/controller.ts) uses a capsule against an octree. The [tour camera](src/tour.ts) follows a spline and slows down near the ground.
- **Lighting** · One [HDR sky](src/sky.ts) lights the scene and its reflective surfaces. Three [point lights](src/streetLights.ts) move between nearby fixtures as you explore.

See the [developer guide](docs/development.md) for the source map, Blender workflow, performance benchmark and cinematic recorder.

### Verify a change

Keep the dev server running and open a second terminal. The browser test uses an installed copy of Google Chrome.

```sh
npm run check
npm test
npm run build
```

The test checks the model UVs, simulates a failed load, retries, walks through the palace and visits the upper rooms. It saves screenshots and route data under `validation/` for review.

## Credits and license

Created by [Shashwat](https://github.com/shxwat) with AI coding assistance from Codex.

The original project code is available under the [MIT License](LICENSE). Third-party assets retain their own terms. See the [creature credits](public/models/creatures/CREDITS.md), [Three.js license](public/models/creatures/LICENSE-threejs.txt) and [material sources](public/materials/sources.txt).
