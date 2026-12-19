import { groundHeight, riverX, island } from './terrain';
import { Surface, C, surfaceMat, V, TAU } from './surface';
import { floatingRock, airship, portalArch } from './landmarks';
import { addTreeLine, addMeadow } from './woodland';
import { createRandom } from './random';
import { createLanterns } from './lanterns';
import * as T from 'three';
import { addTerrain, addMountains, cragMaterial } from './geology';
import { buildWater } from './water';
import { treeGeometry, botanicalMaterials } from './botany';
import { PlantCards, plantCardMaterial } from './plantCards';
import { createSky, mistBanks } from './sky';
import { createBirds } from './birds';

type Point = { x: number; z: number };
type CreatureAssets = {
  flyingBird: T.Group;
  perchedBird: T.Group;
  butterfly: T.Group;
  butterflyClips: T.AnimationClip[];
};
type Options = {
  isReserved?: (x: number, z: number, margin: number) => boolean;
  tree?: Point;
  portal?: Point;
  creatures?: CreatureAssets;
};
type Obstacle = Point & { r: number };
function batch(
  geo: T.BufferGeometry,
  material: T.Material,
  transforms: T.Matrix4[],
  scene: T.Object3D,
  shadows = false,
) {
  if (!transforms.length) return;
  const o = new T.InstancedMesh(geo, material, transforms.length);
  transforms.forEach((m, i) => o.setMatrixAt(i, m));
  o.castShadow = shadows;
  o.receiveShadow = true;
  o.computeBoundingSphere();
  scene.add(o);
  return o;
}
function matrix(x: number, y: number, z: number, s: number, angle: number, stretch = 1) {
  return new T.Matrix4().compose(
    V(x, y, z),
    new T.Quaternion().setFromAxisAngle(V(0, 1, 0), angle),
    V(s, s * stretch, s),
  );
}

function sprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.28, 'rgba(255,255,255,.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return new T.CanvasTexture(c);
}
export function createLandscape(scene: T.Scene, opts: Options = {}) {
  const sky = createSky(scene);
  const updateLanterns = createLanterns(scene);
  addMountains(scene);
  addTerrain(scene, groundHeight, riverX);
  const updateWater = buildWater(scene, { riverX, groundHeight, island }),
    rand = createRandom(761),
    obstacles: Obstacle[] = [];
  const updateMist = mistBanks(scene, [
    [14, 12, -62, 26],
    [30, 10, -60, 20],

    [-60, 14, -150, 70],
    [40, 12, -150, 80],
    [120, 10, -90, 60],
    [-120, 12, -80, 60],
  ]);
  floatingRock(scene, island.x, island.y, island.z, island.r, 79, true);
  floatingRock(scene, 58, 30, -84, 6.2, 80);
  floatingRock(scene, -66, 22, -96, 4.3, 95);
  const wind = { value: 0 },
    treeMats = botanicalMaterials(wind);
  const treeModels = [0, 1, 2, 3].map((kind) => ({
    near: treeGeometry(kind),
    far: treeGeometry(kind, true),
  }));
  const geo = treeModels.map((m) => m.near.wood),
    canopy = treeModels.map((m) => m.near.foliage);
  const farCanopy = treeModels.map((m) => m.far.foliage);

  const trees: T.Matrix4[][] = [[], [], [], []];
  const treePt = opts.tree || { x: 44, z: -44 },
    portalPt = opts.portal || { x: 48, z: -51 };
  const canPlant = (x: number, z: number, margin: number) => {
    if (
      Math.abs(x - riverX(z)) < 4.75 + margin ||
      Math.hypot(x - treePt.x, z - treePt.z) < 3 + margin ||
      Math.hypot(x - portalPt.x, z - portalPt.z) < 2 + margin
    )
      return false;
    return !opts.isReserved?.(x, z, margin);
  };
  addTreeLine(scene, groundHeight);
  addMeadow(scene, groundHeight, canPlant, wind);
  function plantTree(
    x: number,
    z: number,
    s: number,
    k: number,
    y = groundHeight(x, z),
    solid = true,
  ) {
    trees[k].push(matrix(x, y, z, s, rand() * TAU, 0.91 + rand() * 0.19));
    if (solid) obstacles.push({ x, z, r: (k === 3 ? 0.18 : 0.34) * s });
  }
  // Groves are clustered around clearings and riverside copses. Streets keep generous clearance.
  for (let i = 0; i < 610; i++) {
    const x = rand() * 144 - 72,
      z = rand() * 148 - 84;
    const outside = Math.abs(x) > 41 || z < -60 || z > 46;
    const forest = x > 35 && z < -32 && z > -59;
    if (!outside && !forest && rand() < 0.56) continue;
    const k = forest
      ? rand() < 0.28
        ? 2
        : rand() < 0.64
          ? 0
          : 1
      : outside
        ? rand() < 0.31
          ? 3
          : rand() < 0.47
            ? 2
            : rand() < 0.75
              ? 0
              : 1
        : rand() < 0.34
          ? 2
          : rand() < 0.48
            ? 3
            : rand() < 0.76
              ? 0
              : 1;
    const s = outside ? 0.92 + rand() * 0.72 : 0.74 + rand() * 0.6;
    if (canPlant(x, z, 1.65 * s)) plantTree(x, z, s, k);
  }
  // Hero blossom trees frame the main valley view and line the river.
  for (const [x, z, s] of [
    [-29, 46, 2.1],
    [-28, 20, 1.5],
    [6, -6, 1.4],
    [30, -30, 1.7],
    [12, -28, 1.6],
    [-6, -22, 1.6],
    [34, 22, 1.5],
    [-40, 30, 1.9],
    [24, 40, 1.8],
    [-10, -34, 1.7],
    [38, -22, 1.6],
  ])
    if (canPlant(x, z, 0.9)) plantTree(x, z, s, 2);
  for (let i = 0; i < 40; i++) {
    const an = rand() * TAU,
      r = 4.7 + rand() * 1.85;
    if (i % 4 === 0)
      plantTree(
        island.x + Math.cos(an) * r,
        island.z + Math.sin(an) * r,
        0.32 + rand() * 0.29,
        i % 3,
        island.y,
        false,
      );
  }
  for (const [x, z, y, rad] of [
    [58, -84, 30, 6.2],
    [-66, -96, 22, 4.3],
  ])
    for (let i = 0; i < 8; i++) {
      const an = i * 2.4;
      plantTree(
        x + Math.cos(an) * rad * 0.68,
        z + Math.sin(an) * rad * 0.68,
        0.34 + rand() * 0.31,
        i % 4,
        y,
        false,
      );
    }
  // Photographic wildflower clumps keep visible meadow plants natural at close range.
  const meadowCards = new PlantCards();
  for (let i = 0; i < 1900; i++) {
    const x = rand() * 102 - 52,
      z = rand() * 115 - 63;
    if (!canPlant(x, z, 0.25)) continue;
    for (let j = 0; j < 2; j++) {
      const xx = x + (rand() - 0.5) * 1.0,
        zz = z + (rand() - 0.5) * 1.0;
      if (canPlant(xx, zz, 0.16))
        meadowCards.add(
          V(xx, groundHeight(xx, zz) + 0.065, zz),
          0.32 + rand() * 0.19,
          0.52 + rand() * 0.25,
          rand() * TAU,
          Math.floor(rand() * 4),
        );
    }
  }

  for (let i = 0; i < 4; i++) {
    // Small spatial batches permit frustum culling and cheaper distant foliage.
    const bins = new Map<string, T.Matrix4[]>();
    for (const m of trees[i]) {
      const b = Math.floor(m.elements[12] / 32) + ',' + Math.floor(m.elements[14] / 32);
      if (!bins.has(b)) bins.set(b, []);
      bins.get(b)!.push(m);
    }
    const coarse = farCanopy[i];
    for (const ms of bins.values()) {
      const center = V();
      for (const m of ms) center.add(V(m.elements[12], m.elements[13], m.elements[14]));
      center.multiplyScalar(1 / ms.length);
      for (const m of ms) {
        m.elements[12] -= center.x;
        m.elements[13] -= center.y;
        m.elements[14] -= center.z;
      }
      const lod = new T.LOD();
      lod.position.copy(center);
      const near = batch(canopy[i], treeMats.foliage, ms, lod, true)!,
        far = batch(coarse, treeMats.farFoliage, ms, lod, false)!;
      const wood = batch(geo[i], treeMats.wood, ms, lod, true)!;
      wood.renderOrder = 0;
      lod.addLevel(near, 0);
      lod.addLevel(far, 50, 0.1);
      far.userData.detail = true;
      scene.add(lod);
    }
  }
  const meadowAtlas = new T.TextureLoader().load(
    import.meta.env.BASE_URL + 'scenery/meadow-flower-atlas.png',
  );
  const meadowFlowers = meadowCards.finish(scene, plantCardMaterial(meadowAtlas));
  if (meadowFlowers) meadowFlowers.renderOrder = 1;
  const rocks = new Surface(),
    grass = new Surface();
  for (let i = 0; i < 360; i++) {
    const z = rand() * 164 - 88,
      side = rand() < 0.5 ? -1 : 1,
      x = riverX(z) + side * (3.4 + rand() * 1.7);
    if (opts.isReserved?.(x, z, 0.25) || (x > 3.4 && z < -33 && z > -58)) continue;
    const rr = 0.15 + rand() ** 2 * 0.85,
      y = groundHeight(x, z) + 0.08;
    rocks.blob(
      V(x, y, z),
      rr,
      0.62 * rr,
      0.8 * rr,
      C(['#898975', '#777d69', '#9b957a'][i % 3]),
      rand,
      7,
      4,
      0.48,
    );
    if (y > -1.25 && i % 3 === 0) obstacles.push({ x, z, r: rr * 0.7 });
  }
  for (let i = 0; i < 620; i++) {
    const z = rand() * 150 - 72,
      x = rand() * 94 - 47;
    if (!canPlant(x, z, 0.16)) continue;
    const blades = 7 + Math.floor(rand() * 8);
    for (let j = 0; j < blades; j++) {
      const an = rand() * TAU,
        dx = (rand() - 0.5) * 0.26,
        dz = (rand() - 0.5) * 0.26,
        bx = x + dx,
        bz = z + dz,
        base = groundHeight(bx, bz) + 0.13,
        h = 0.2 + rand() * 0.39,
        len = 0.09 + rand() * 0.085,
        w = 0.019 + rand() * 0.009;
      const side = V(-Math.sin(an) * w, 0.025, Math.cos(an) * w),
        root = V(bx, base, bz),
        tip = V(bx + Math.cos(an) * len, base + h, bz + Math.sin(an) * len),
        mid = root
          .clone()
          .lerp(tip, 0.56)
          .add(V(0, 0.025, 0));
      grass.quad(
        root,
        mid.clone().add(side),
        tip,
        mid.clone().sub(side),
        C(['#657d3d', '#7e9148', '#91a050', '#4d7139'][Math.floor(rand() * 4)]),
      );
    }
  }
  for (let i = 0; i < 190; i++) {
    const z = -87 + rand() * 165,
      x = riverX(z) + (rand() < 0.5 ? -1 : 1) * (4.55 + rand() * 1.25),
      surface = groundHeight(x, z);
    if (surface < -1.2) continue;
    const rr = 0.08 + rand() * 0.12;
    for (let j = 0; j < 7; j++) {
      const an = rand() * TAU,
        tip = V(x + Math.cos(an) * rr, surface + 0.22 + rand() * 0.15, z + Math.sin(an) * rr),
        base = V(x + (rand() - 0.5) * 0.1, surface + 0.09, z + (rand() - 0.5) * 0.1);
      grass.tri(
        base,
        base.clone().add(V(0.025, 0.01, 0.018)),
        tip,
        C(['#86934a', '#9aa356', '#748e45'][j % 3]),
      );
    }
  }
  const bankGeometry = rocks.geometry();
  const bankStone = cragMaterial(bankGeometry);
  bankStone.roughness = 0.68;
  const rocky = new T.Mesh(bankGeometry, bankStone);
  rocky.castShadow = true;
  rocky.receiveShadow = true;
  const grassMesh = new T.Mesh(grass.geometry(), surfaceMat());
  grassMesh.castShadow = false;
  grassMesh.receiveShadow = false;
  grassMesh.userData.detail = true;
  scene.add(rocky, grassMesh);
  const blossomTree = new T.Group();
  blossomTree.position.set(-44, groundHeight(-44, 9), 9);
  blossomTree.scale.setScalar(1.85);
  scene.add(blossomTree);
  const blossom = new T.Mesh(geo[2], treeMats.wood),
    blossomLeaves = new T.Mesh(canopy[2], treeMats.foliage);
  blossom.castShadow = true;
  blossomLeaves.castShadow = true;
  blossomTree.add(blossom, blossomLeaves);
  obstacles.push({ x: -44, z: 9, r: 0.82 });
  const tree = new T.Group();
  tree.position.set(treePt.x, groundHeight(treePt.x, treePt.z), treePt.z);
  scene.add(tree);
  const ancientTrunk = new T.Mesh(geo[2], treeMats.wood),
    ancientLeaves = new T.Mesh(canopy[2], treeMats.foliage);
  ancientTrunk.scale.set(1.87, 1.95, 1.87);
  ancientLeaves.scale.copy(ancientTrunk.scale);
  ancientTrunk.castShadow = ancientLeaves.castShadow = true;
  ancientTrunk.receiveShadow = true;
  tree.add(ancientTrunk, ancientLeaves);
  obstacles.push({ x: treePt.x, z: treePt.z, r: 0.66 });
  const auraMat = new T.PointsMaterial({
    color: '#ffe6a0',
    size: 0.12,
    map: sprite(),
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    opacity: 0.58,
  });
  const motes = new Float32Array(3 * 130),
    seeds = Array.from({ length: 130 }, () => [rand() * TAU, rand(), rand()]);
  const mg = new T.BufferGeometry();
  mg.setAttribute('position', new T.BufferAttribute(motes, 3));
  const lights = new T.Points(mg, auraMat);
  lights.frustumCulled = false;
  tree.add(lights);
  const portal = portalArch(scene, portalPt.x, groundHeight(portalPt.x, portalPt.z), portalPt.z);
  const islandPortal = portalArch(scene, island.x + 2.9, island.y, island.z + 2.7);
  for (const sign of [-1, 1])
    obstacles.push({ x: portalPt.x + 1.43 * sign, z: portalPt.z, r: 0.26 });
  const updateBirds = createBirds(scene);
  const ships = [airship(0.98, 42), airship(0.51, 54)];
  ships.forEach((a) => scene.add(a));
  const perchedBirds: T.Group[] = [],
    butterflies: {
      group: T.Group;
      mixer: T.AnimationMixer;
      phase: number;
      anchor: Point;
      index: number;
    }[] = [];
  const creatures = opts.creatures;
  if (creatures) {
    const markMeshes = (root: T.Object3D, shadows: boolean) =>
      root.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.castShadow = shadows;
          o.receiveShadow = shadows;
        }
      });
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i - 1) * 0.78,
        radius = 1.47,
        bird = creatures.perchedBird.clone(true);
      bird.position.set(-22.3 + Math.cos(a) * radius, 0.872, 7.4 + Math.sin(a) * radius);
      bird.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)) + 0.24 * Math.sin(i * 1.7 + 0.4);
      bird.name = `fountain-warbler-${i}`;
      bird.userData.baseYaw = bird.rotation.y;
      bird.rotation.x = 0.012 * Math.sin(i * 2);
      bird.scale.multiplyScalar(0.88 + i * 0.07);
      markMeshes(bird, true);
      bird.userData.detail = true;
      scene.add(bird);
      perchedBirds.push(bird);
    }
    const anchors: Point[] = [
      { x: -23.0, z: 9.1 },
      { x: -24.1, z: 6.4 },
      { x: -20.3, z: 11.1 },
      { x: -44, z: 9 },
      { x: 44, z: -44 },
      { x: 15, z: 16 },
    ];
    for (let i = 0; i < 12; i++) {
      const anchor = anchors[i % anchors.length],
        group = creatures.butterfly.clone(true),
        phase = i * 1.37;
      group.name = `garden-butterfly-${i}`;
      group.scale.multiplyScalar(0.95 + (i % 3) * 0.1);
      markMeshes(group, false);
      group.userData.detail = true;
      scene.add(group);
      const mixer = new T.AnimationMixer(group),
        clip = creatures.butterflyClips[0];
      if (clip) {
        const action = mixer.clipAction(clip);
        action.play();
        action.time = phase % clip.duration;
        mixer.update(0);
      }
      butterflies.push({ group, mixer, phase, anchor, index: i });
    }
  }
  return {
    toggleNight: sky.toggleNight,
    tree,
    portal: portal.group,
    islandPortal: islandPortal.group,
    obstacles,
    update(t: number, _dt?: number) {
      blossomTree.rotation.z = 0.008 * Math.sin(t * 0.55);
      const night = sky.update(t, _dt ?? 0);
      updateWater(t, night);
      updateLanterns(t, night);
      updateMist(t);
      wind.value = t;
      portal.mat.uniforms.clock.value = t;
      islandPortal.mat.uniforms.clock.value = t;
      portal.mat.uniforms.strength.value = portal.group.userData.active ? 1.3 : 0.68;
      auraMat.opacity = tree.userData.active ? 0.98 : 0.5;
      auraMat.size = tree.userData.active ? 0.21 : 0.12;
      for (let i = 0; i < seeds.length; i++) {
        const [a, r, h] = seeds[i],
          angle = a + t * (0.09 + 0.06 * r),
          rad = 1 + r * (tree.userData.active ? 5 : 4);
        motes[i * 3] = Math.cos(angle) * rad;
        motes[i * 3 + 1] =
          0.45 +
          ((h + t * (tree.userData.active ? 0.072 : 0.019)) % 1) * (tree.userData.active ? 8 : 3.3);
        motes[i * 3 + 2] = Math.sin(angle) * rad;
      }
      mg.attributes.position.needsUpdate = true;
      ships[0].position.set(
        38 + Math.sin(t * 0.021) * 23,
        35 + 0.66 * Math.sin(t * 0.16),
        -48 + Math.cos(t * 0.021) * 4,
      );
      ships[0].rotation.y = 0.28 + Math.sin(t * 0.021) * 0.22;
      ships[1].position.set(
        -24 + Math.sin(t * 0.016 + 1) * 12,
        19 + 0.5 * Math.sin(t * 0.13 + 2),
        -83,
      );
      ships[1].rotation.y = -0.4;
      updateBirds(t);
      perchedBirds.forEach((b, i) => {
        b.rotation.y = (b.userData.baseYaw as number) + 0.012 * Math.sin(t * 0.42 + i * 2.1);
        b.position.y = 0.872;
      });
      for (const butterfly of butterflies) {
        const { group, mixer, phase, anchor, index } = butterfly,
          angle = t * (0.24 + (index % 3) * 0.035) + phase;
        const rx = 1.18 + (index % 3) * 0.26,
          rz = 0.78 + (index % 2) * 0.24,
          x = anchor.x + Math.cos(angle) * rx,
          z = anchor.z + Math.sin(angle * 1.1) * rz;
        const y = groundHeight(x, z) + 0.62 + 0.17 * Math.sin(t * 2.1 + phase),
          dx = -Math.sin(angle) * rx,
          dz = Math.cos(angle * 1.1) * rz * 1.1;
        group.position.set(x, y, z);
        group.rotation.y = Math.atan2(dx, -dz) - Math.PI / 2;
        group.rotation.z = 0.1 * Math.sin(angle * 1.3 + phase);
        mixer.update(_dt ?? 0);
      }
      return night;
    },
  };
}
