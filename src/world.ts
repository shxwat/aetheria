import { Batch, cube, unitPost, gem, wood, brass, iron, lampGlass } from './batch';
import { addMarketProduce } from './market';
import { addBridges } from './bridges';
import { loadSkyAndCreatures, loadSurfaces } from './assets';
import { addSpillway } from './spillway';
import { createPalace } from './palace';
import { createRandom } from './random';
import { createBuildings } from './buildings';
import { createStreetLights, type Fixture } from './streetLights';
import { createFountains } from './fountains';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createLandscape } from './landscape';
import { groundHeight, island, riverX } from './terrain';
import { PlantCards, plantCardMaterial } from './plantCards';
import { chimneySmoke, chimneyTop } from './smoke';
import { createAnimals } from './animals';
import { createFish } from './fish';
import {
  buildings,
  roads,
  stalls,
  bridgeZ,
  reserved,
  treeSite,
  portalSite,
  v,
  type XZ,
} from './layout';
import type { Interaction } from './controller';

const tau = Math.PI * 2;
function triangulated(rows: number, cols: number, position: (i: number, j: number) => T.Vector3) {
  const xyz: number[] = [],
    idx: number[] = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const p = position(i, j);
      xyz.push(p.x, p.y, p.z);
      if (i < cols && j < rows) {
        const k = j * (cols + 1) + i;
        idx.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2);
      }
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
export async function buildWorld(scene: T.Scene, onProgress: (p: number) => void) {
  const random = createRandom(1737);
  const pick = (a: string[]) => a[Math.floor(random() * a.length)];
  const assetBase = import.meta.env.BASE_URL;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  onProgress(0.04);
  const creatures = await loadSkyAndCreatures(scene, loader);
  onProgress(0.12);
  const landscape = createLandscape(scene, {
    isReserved: reserved,
    tree: treeSite,
    portal: portalSite,
    creatures,
  });
  const updateAnimals = await createAnimals(scene, loader, groundHeight);
  onProgress(0.22);
  const collider = new T.Group(),
    batch = new Batch();
  const solid = (g: T.BufferGeometry, p: T.Vector3, s = v(1, 1, 1), angle = 0) => {
    const m = new T.Mesh(g);
    m.position.copy(p);
    m.scale.copy(s);
    m.rotation.y = angle;
    collider.add(m);
  };
  const boxSolid = (x: number, y: number, z: number, w: number, h: number, d: number, angle = 0) =>
    solid(cube, v(x, y, z), v(w, h, d), angle);
  solid(
    triangulated(222, 232, (i, j) => v(i - 116, groundHeight(i - 116, j - 111), j - 111)),
    v(0, 0, 0),
  );
  solid(new T.CylinderGeometry(7.7, 6.3, 2, 48), v(island.x, island.y - 1, island.z));
  for (const o of landscape.obstacles)
    solid(unitPost, v(o.x, groundHeight(o.x, o.z) + 1.7, o.z), v(o.r * 2, 3.4, o.r * 2));
  const placements = buildings.map((b) => ({ ...b }));
  for (const [x, z] of stalls)
    placements.push({ model: 'stall', x, z, rot: Math.PI / 2, s: 0.88, w: 3.6, d: 2.7, h: 3.36 });
  placements.push({ model: 'gatehouse', x: 20, z: -37, rot: 0, s: 1, w: 7, d: 2, h: 6 });
  for (const x of [8.95, 13.85, 26.15, 31.05])
    placements.push({ model: 'wall', x, z: -37, rot: 0, s: 1, w: 5, d: 1, h: 4 });
  for (const x of [7, 33])
    for (const z of [-34.95, -39.95, -44.9, -49.8, -54.7]) {
      if ((x === 7 && z === -34.95) || (x === 33 && z === -39.95)) continue;
      placements.push({ model: 'wall', x, z, rot: Math.PI / 2, s: 1, w: 5, d: 1, h: 4 });
    }
  const textureLoader = new T.TextureLoader();
  const surfaceMaps = await loadSurfaces(textureLoader);
  onProgress(0.32);
  const windowFlowerAtlas = await textureLoader.loadAsync(
    `${assetBase}scenery/window-flower-atlas.png`,
  );
  const windowFlowerMaterial = plantCardMaterial(windowFlowerAtlas),
    windowFlowers = new PlantCards();
  addSpillway(scene, surfaceMaps);
  const plinth = new T.MeshStandardMaterial({
    map: surfaceMaps.get('ashlar-color'),
    normalMap: surfaceMaps.get('ashlar-normal'),
    color: '#aa998b',
  });
  for (const b of placements.filter((b) => b.model === 'spire' && b.z < -57)) {
    const y = groundHeight(b.x, b.z),
      r = 2.37 * b.s;
    const base = new T.CylinderGeometry(r, r + 0.28, 14, 10, 1, false, Math.PI / 10);
    const uv = base.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r * 2, uv.getY(i) * 4);
    const foundation = new T.Mesh(base, plinth);
    foundation.position.set(b.x, y - 6.92, b.z);
    foundation.castShadow = foundation.receiveShadow = true;
    scene.add(foundation);
  }
  boxSolid(5.68, 4.75, -45.85, 1.3, 16.5, 23.1);
  const updateWindows = await createBuildings(scene, placements, loader, surfaceMaps, onProgress);
  const pavingTexture = surfaceMaps.get('paving-color')!,
    pavingNormal = surfaceMaps.get('paving-normal')!;
  const pavingMat = new T.MeshStandardMaterial({
    map: pavingTexture,
    normalMap: pavingNormal,
    color: '#d6caba',
    roughness: 0.96,
    normalScale: new T.Vector2(0.62, 0.62),
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const b of placements) {
    const y = groundHeight(b.x, b.z);
    if (b.model.startsWith('cottage')) {
      const c = Math.cos(b.rot),
        s = Math.sin(b.rot),
        clump = (
          x: number,
          yy: number,
          z: number,
          yaw: number,
          variant: number,
          width: number,
          height: number,
        ) => {
          const base = v(b.x + (x * c + z * s) * b.s, y + yy * b.s, b.z + (-x * s + z * c) * b.s);
          windowFlowers.add(base, width * b.s, height * b.s, b.rot + yaw, variant);
        };
      for (const side of [-1, 1])
        for (const x of [-b.w * 0.34, b.w * 0.34])
          clump(x, 0.76, side * (b.d * 0.5 + 0.238), 0, Math.floor(random() * 4), 1.04, 0.62);
      for (const side of [-1, 1])
        for (const z of [-b.d * 0.23, b.d * 0.23])
          clump(
            side * (b.w * 0.5 + 0.238),
            0.8,
            z,
            Math.PI / 2,
            Math.floor(random() * 4),
            0.98,
            0.6,
          );
    }
    if (b.model === 'keep') continue;
    if (b.model === 'gatehouse') {
      for (const sign of [-1, 1]) boxSolid(b.x + sign * 2.7, y + 3, b.z, 1.85, 6, 2);
      boxSolid(b.x, y + 5.1, b.z, 3.7, 1.2, 1.8);
    } else boxSolid(b.x, y + b.h * b.s * 0.5, b.z, b.w * b.s, b.h * b.s, b.d * b.s, b.rot);
  }
  // One continuous, slightly uneven cobbled path follows the ground contours.

  let paveLayer = 0;
  function pave(a: XZ, b: XZ, w: number) {
    const layer = paveLayer++,
      lift = 0.14 + layer * 0.0012;
    const material = pavingMat.clone();
    material.polygonOffsetUnits = -2 - layer;
    material.polygonOffsetFactor = -2;
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      length = Math.hypot(dx, dz),
      steps = Math.max(2, Math.ceil(length / 0.55));
    const across = [-0.5, 0.5],
      positions: number[] = [],
      uvs: number[] = [],
      indices: number[] = [];
    const sideX = dz / length,
      sideZ = -dx / length,
      segments: number[] = [0, ...Array.from({ length: steps - 1 }, (_, i) => (i + 1) / steps), 1];
    for (const t of segments)
      for (const side of across) {
        const x = a[0] + dx * t + sideX * w * side,
          z = a[1] + dz * t + sideZ * w * side;
        positions.push(x, groundHeight(x, z) + lift, z);
        uvs.push(side * w * 0.36, t * length * 0.36);
      }
    for (let i = 0; i < steps; i++) {
      const k = i * 2;
      indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.name = 'Hand-set irregular cobblestone lane';
    scene.add(mesh);
  }
  roads.forEach((road) => road.p.slice(1).forEach((b, i) => pave(road.p[i], b, road.w)));
  const marketGeometry = new T.CircleGeometry(5.25, 48);
  marketGeometry.rotateX(-Math.PI / 2);
  const market = new T.Mesh(marketGeometry, pavingMat);
  market.position.set(-26, groundHeight(-26, 7) + 0.14 + paveLayer * 0.0012 + 0.004, 7);
  market.receiveShadow = true;
  scene.add(market);
  const fixtures: Fixture[] = [];
  const lamp = addBridges({ scene, batch, surfaceMaps, fixtures, pick, solid, boxSolid });
  // Street-facing gardens give individual plots a boundary and a flowering border.
  for (const home of buildings.filter((b) => b.model.startsWith('cottage'))) {
    const dir = Math.sign(Math.sin(home.rot));
    if (!dir) continue;
    const xx = home.x + dir * (home.d * home.s * 0.5 + 0.61),
      base = groundHeight(home.x, home.z);
    for (const side of [-1, 1]) {
      const az = home.z + side * 1.3,
        bz = home.z + side * 2.7;
      const center = (az + bz) / 2;
      // Recess the soil below the timber rim and band each planter with iron.
      batch.box(xx, base + 0.22, center, 0.43, 0.32, 1.41, '#35251c');
      for (const sign of [-1, 1]) {
        for (let row = 0; row < 3; row++)
          batch.box(
            xx + sign * 0.222,
            base + 0.105 + row * 0.119,
            center,
            0.055,
            0.112,
            1.46,
            ['#755036', '#946844', '#a27954'][row],
          );
        batch.box(xx, base + 0.22, center + sign * 0.705, 0.46, 0.36, 0.055, wood);
        batch.box(xx, base + 0.22, center + sign * 0.55, 0.515, 0.38, 0.043, iron);
        batch.box(xx + sign * 0.222, base + 0.41, center, 0.075, 0.05, 1.5, '#b7885a');
      }
      boxSolid(xx, base + 0.24, (az + bz) / 2, 0.49, 0.48, 1.46);
      for (let i = 0; i < 4; i++) {
        const z = az + ((i + 0.5) * (bz - az)) / 4,
          x = xx + (random() - 0.5) * 0.11;
        windowFlowers.add(v(x, base + 0.32, z), 0.48, 0.49, Math.PI / 2, Math.floor(random() * 4));
      }
    }
  }
  windowFlowers.finish(scene, windowFlowerMaterial);
  const fountains = createFountains(scene, surfaceMaps, solid);
  addMarketProduce(batch);
  const updateFish = createFish(
    scene,
    fountains.gardenFountains.map((g) => ({
      x: g.position.x,
      y: g.position.y + 0.6 * g.scale.x,
      z: g.position.z,
      r: 1.55 * g.scale.x,
      n: 6,
    })),
    riverX,
    -1.35,
  );
  // Lily pads drift in the slow water along both river banks.
  {
    const pads = new T.InstancedMesh(
        new T.CircleGeometry(0.32, 16, 0.35, Math.PI * 2 - 0.35),
        fountains.lilyMat,
        160,
      ),
      flowers = new T.InstancedMesh(new T.SphereGeometry(0.08, 8, 6), fountains.bloomMat, 40);
    const m = new T.Matrix4(),
      q = new T.Quaternion();
    let n = 0,
      f = 0;
    for (let i = 0; n < 160; i++) {
      const z = -80 + ((i * 37.13) % 150),
        side = i % 2 ? 1 : -1,
        x = riverX(z) + side * (2.6 + (((i * 13.7) % 10) / 10) * 1.3);
      if (bridgeZ.some((b) => Math.abs(b - z) < 3) || Math.abs(z - 24) < 4) continue;
      for (let k = 0; k < 4 && n < 160; k++) {
        const px = x + Math.sin(i * 3.1 + k * 2) * 0.6,
          pz = z + Math.cos(i * 1.7 + k * 2.4) * 0.7,
          s = 0.6 + ((i * k * 7.3) % 10) / 16;
        q.setFromEuler(new T.Euler(-Math.PI / 2, 0, i * 1.3 + k * 2.2));
        m.compose(v(px, -1.29, pz), q, v(s, s, s));
        pads.setMatrixAt(n++, m);
        if (k === 1 && f < 40) {
          m.compose(v(px, -1.24, pz), q, v(1, 0.6, 1));
          flowers.setMatrixAt(f++, m);
        }
      }
    }
    flowers.count = f;
    pads.receiveShadow = true;
    pads.userData.detail = flowers.userData.detail = true;
    pads.frustumCulled = flowers.frustumCulled = false;
    scene.add(pads, flowers);
  }
  for (const z of [42, 34, 26, 18, 10, 1, -8, -17]) lamp(-16, z, 0);
  for (const z of [27, 20, 10, -2, -12, -20, -28, -34]) {
    const x = z < -10 ? 22.05 : 17.2;
    lamp(x, z, groundHeight(x, z));
  }
  const palace = createPalace(scene, surfaceMaps, boxSolid, fixtures);
  const updateStreetLights = createStreetLights(scene, fixtures);
  // Colorful festival bunting follows two hanging catenaries over Old Town.
  for (const z of [29, 15, 0, -13]) {
    for (let i = 0; i < 12; i++) {
      const x = -22 + i * 0.75,
        y = 5.85 - 0.77 * Math.sin((i * Math.PI) / 12);
      batch.rod(
        v(x, y, z),
        v(x + 0.75, 5.85 - 0.77 * Math.sin(((i + 1) * Math.PI) / 12), z + 0.02),
        0.012,
        '#5a4636',
      );
      batch.add(
        gem,
        v(x + 0.31, y - 0.16, z),
        v(0.26, 0.34, 0.02),
        pick(['#c9626c', '#e6b963', '#568b88', '#8b79a0']),
      );
    }
  }
  // Broad dressed steps along the hill, with the continuous slope as their walking surface.
  for (let i = 0; i < 58; i++) {
    const z = -12 - i * 0.38,
      y = groundHeight(20, z);
    batch.box(20, y + 0.14, z, 3.75, 0.1, 0.37, '#bdab98');
  }
  const gate = new T.Group();
  gate.position.set(20, 13, -37);
  scene.add(gate);
  const gateMetal = new Batch();
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * 0.25;
    gateMetal.box(x, 1.7, 0, 0.085, 3.45, 0.11, iron);
    gateMetal.add(gem, v(x, 0.02, 0), v(0.16, 0.36, 0.16), brass);
  }
  for (const h of [0.4, 1.45, 2.5, 3.34]) gateMetal.box(0, h, 0, 3.36, 0.115, 0.14, iron);
  gateMetal.finish(gate);
  const wheel = new T.Group();
  wheel.position.set(5.88, 1.15, 16);
  scene.add(wheel);
  const wm = new T.MeshStandardMaterial({ color: wood });
  for (const x of [-0.41, 0.41]) {
    const m = new T.Mesh(new T.TorusGeometry(2.14, 0.11, 6, 48), wm);
    m.rotation.y = Math.PI / 2;
    m.position.x = x;
    wheel.add(m);
  }
  const wheelBatch = new Batch();
  for (let i = 0; i < 18; i++) {
    const a = (i * tau) / 18,
      y = 2.14 * Math.cos(a),
      z = 2.14 * Math.sin(a);
    wheelBatch.add(cube, v(0, y, z), v(1.12, 0.16, 0.47), wood, new T.Euler(a, 0, 0));
    if (i % 2 === 0) wheelBatch.rod(v(0, 0, 0), v(0, y, z), 0.15, brass);
  }
  wheelBatch.finish(wheel);
  const blades = new T.Group(),
    mounting = new T.Group();
  mounting.position.set(38, groundHeight(38, 5), 5);
  mounting.rotation.y = -0.3;
  blades.position.set(0, 6.6, 2.25);
  mounting.add(blades);
  scene.add(mounting);
  const sails = new Batch();
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2,
      pt = (x: number, y: number) =>
        v(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), 0);
    sails.rod(pt(0, 0), pt(0, 4.8), 0.12, wood);
    for (const x of [0.28, 0.56, 0.83]) sails.rod(pt(x, 1.43), pt(x, 4.75), 0.047, wood);
    for (let i = 0; i < 9; i++)
      sails.rod(pt(0, 1.45 + i * 0.4), pt(0.86, 1.45 + i * 0.4), 0.052, wood);
    sails.add(cube, pt(0.4, 3.1), v(0.63, 3, 0.035), '#e7ca95', new T.Euler(0, 0, a));
  }
  sails.finish(blades);
  const flags = { gate: false, ripples: 0, fireflies: 0, tree: false, portal: 0 };
  let rippleAt = -10,
    burstAt = -10,
    time = 0;
  const lampPoint = v(-16, 1, 10);
  const sparks = new T.BufferGeometry(),
    points = new Float32Array(80 * 3);
  sparks.setAttribute('position', new T.BufferAttribute(points, 3));
  const sparkMat = new T.PointsMaterial({
    color: '#ffeaa0',
    size: 0.1,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const glow = new T.Points(sparks, sparkMat);
  glow.position.copy(lampPoint);
  glow.frustumCulled = false;
  scene.add(glow);
  const interactions: Interaction[] = [
    palace.interaction,
    {
      position: fountains.marketPosition,
      radius: 3.5,
      label: 'Wake the fountain',
      activate: () => {
        flags.ripples++;
        rippleAt = time;
      },
    },
    {
      position: lampPoint,
      radius: 2.7,
      label: 'Release fireflies',
      activate: () => {
        flags.fireflies++;
        burstAt = time;
      },
    },
    {
      position: v(20, 14, -37),
      radius: 4.8,
      label: 'Raise the castle gate',
      enabled: () => !flags.gate,
      activate: () => {
        flags.gate = true;
      },
    },
    {
      position: v(treeSite.x, 14, treeSite.z),
      radius: 4.6,
      label: 'Awaken the elder tree',
      enabled: () => !flags.tree,
      activate: () => {
        flags.tree = true;
        landscape.tree.userData.active = true;
        landscape.portal.userData.active = true;
      },
    },
    {
      position: v(portalSite.x, 14, portalSite.z),
      radius: 3.6,
      label: 'Enter the sky portal',
      enabled: () => flags.tree,
      activate: () => {
        flags.portal++;
        return v(island.x, island.y + 0.03, island.z + 1);
      },
    },
    {
      position: v(island.x, island.y + 1, island.z),
      radius: 6.7,
      label: 'Return to the elder grove',
      activate: () => v(48, 13.02, -48),
    },
  ];
  batch.finish(scene);
  const chimneys = buildings
    .filter((b, i) => (b.model.startsWith('cottage') && i % 2 === 0) || b.model === 'mill')
    .map((b) => {
      const c = chimneyTop(b.model),
        cs = Math.cos(b.rot),
        sn = Math.sin(b.rot);
      return v(
        b.x + (c.x * cs + c.z * sn) * b.s,
        groundHeight(b.x, b.z) + c.y * b.s,
        b.z + (-c.x * sn + c.z * cs) * b.s,
      );
    });
  const updateSmoke = chimneySmoke(scene, chimneys);
  const dynamicColliders = () => {
    const door = palace.barrier();
    const colliders = door ? [door] : [];
    if (gate.position.y < 15.1)
      colliders.push(
        new T.Box3(v(18.3, gate.position.y, -37.13), v(21.7, gate.position.y + 3.5, -36.87)),
      );
    return colliders;
  };
  function update(t: number, dt: number, eye?: T.Vector3) {
    time = t;
    const night = landscape.update(t, dt);
    palace.update(dt);
    updateWindows(night);
    if (eye) updateStreetLights(eye, dt, night);
    fountains.update(t, rippleAt);
    wheel.rotation.x = t * 0.34;
    blades.rotation.z = t * 0.16;
    gate.position.y = T.MathUtils.damp(gate.position.y, flags.gate ? 16.9 : 13, 2.8, dt);
    // Retract the grille into the lintel without protruding above the battlements.
    gate.scale.y = Math.min(1, (18.14 - gate.position.y) / 3.46);
    lampGlass.emissiveIntensity =
      0.12 + night * (2.28 + 0.16 * Math.sin(t * 5) + 0.12 * Math.sin(t * 8.27));
    glow.visible = t - burstAt < 6;
    if (glow.visible) {
      const a = t - burstAt;
      for (let i = 0; i < 80; i++) {
        points[i * 3] = Math.sin(i * 17 + t) * a * 0.47;
        points[i * 3 + 1] = 1.45 + a * (0.35 + (i % 8) * 0.05) + 0.2 * Math.cos(t + i);
        points[i * 3 + 2] = Math.cos(i * 4.4 + t * 0.42) * a * 0.47;
      }
      sparks.attributes.position.needsUpdate = true;
      sparkMat.opacity = 1 - a / 6;
    }
    updateSmoke(t);
    updateAnimals(t, dt);
    updateFish(t);
  }
  // Detail layer: drawn by the main camera, skipped by reflection passes (perf).
  scene.traverse((o) => {
    if (o.userData.detail || o.name === 'Photographic crossed botanical cards')
      o.traverse((c) => c.layers.set(1));
  });
  scene.traverse((o) => {
    if (o instanceof T.DirectionalLight && o.castShadow) o.shadow.camera.layers.enable(1);
  });
  return {
    toggleNight: landscape.toggleNight,
    collider,
    dynamicColliders,
    interactions,
    flags,
    update,
  };
}
