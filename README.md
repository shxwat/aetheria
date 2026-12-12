# Aetheria

Aetheria is an interactive fantasy valley rendered in the browser with Three.js. Walk from the old town to the castle, orbit the valley from above, or take the guided tour.

Shashwat directed the project and iterated on the scene. Codex wrote the implementation and Blender automation.

## Run locally

Use Node.js 20.19+ on the 20.x line, or Node.js 22.12 or newer.

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5188
```

Open [Aetheria locally](http://127.0.0.1:5188). Use **Explore World** for keyboard and mouse controls or **Guided tour** to follow the camera route. Select **?** in the app to see the controls.

Run `npm run build` to type-check and build the site into `dist/`. Run `npm run preview` to serve the production build locally.

## Project layout

| Location                                                                                             | Role                                                |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| [`src/main.ts`](src/main.ts)                                                                         | Renderer setup, interface, and animation loop       |
| [`src/controller.ts`](src/controller.ts) and [`src/layout.ts`](src/layout.ts)                        | Camera controls, navigation, and tour routes        |
| [`src/world.ts`](src/world.ts) and [`src/landscape.ts`](src/landscape.ts)                            | Scene assembly, buildings, and landscape            |
| [`src/water.ts`](src/water.ts)                                                                       | River reflections, cascade shading, foam, and spray |
| [`src/animals.ts`](src/animals.ts), [`src/birds.ts`](src/birds.ts), and [`src/fish.ts`](src/fish.ts) | Wildlife models, animation, and movement            |
| [`art/`](art/) and [`making-of/`](making-of/)                                                        | Art generation scripts and editable Blender scenes  |

## Asset credits

See the [creature model credits](public/models/creatures/CREDITS.md) and [material sources](public/materials/sources.txt) for third-party assets, licenses, and generated foliage sources.
