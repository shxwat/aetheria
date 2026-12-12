import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Water } from 'three/addons/objects/Water.js';
import { createLandscape, groundHeight, island, riverX } from './landscape';
import { PlantCards, plantCardMaterial } from './plantCards';
import { chimneySmoke, chimneyTop } from './smoke';
import { createAnimals } from './animals';
import { createFish } from './fish';
import {
  buildings,
  roads,
  stalls,
  bridgeZ,
  bridgeHeight,
  reserved,
  treeSite,
  portalSite,
  v,
  type XZ,
} from './layout';
import type { Interaction } from './controller';

const tau = 2 * Math.PI,
  cube = new T.BoxGeometry(),
  stoneChip = new RoundedBoxGeometry(1, 1, 1, 1, 0.11);
const unitPost = new T.CylinderGeometry(0.5, 0.5, 1, 8),
  gem = new T.OctahedronGeometry(0.5);
const matte = new T.MeshStandardMaterial({ roughness: 0.85 });
const wood = '#78503b',
  brass = '#c69c54',
  iron = '#434447',
  limestone = '#d3baa0';
const lampGlass = new T.MeshStandardMaterial({
  color: 0xffdf9b,
  emissive: 0xffb24a,
  emissiveIntensity: 2.4,
});
let seed = 1737;
const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const pick = (a: string[]) => a[Math.floor(random() * a.length)];
const colors = ['#baa898', '#bdae9e', '#c4b3a0', '#cfbba1', '#ae9d94', '#c1b29e', '#ab9a89'];
function waterNormalMap() {
  const size = 128,
    data = new Uint8Array(size * size * 4),
    waves: { x: number; y: number; amplitude: number; phase: number }[] = [];
  let waveSeed = 8847;
  const waveRandom = () =>
    (waveSeed = (Math.imul(waveSeed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let k = 0; k < 30; k++) {
    const frequency = 3 + Math.floor(waveRandom() * 15),
      angle = waveRandom() * Math.PI * 2;
    const x = Math.round(Math.cos(angle) * frequency),
      y = Math.round(Math.sin(angle) * frequency),
      length = Math.hypot(x, y);
    waves.push({
      x,
      y,
      amplitude: (0.18 + waveRandom() * 0.22) / length,
      phase: waveRandom() * Math.PI * 2,
    });
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let dx = 0,
        dz = 0;
      for (const wave of waves) {
        const phase = ((x * wave.x + y * wave.y) * Math.PI * 2) / size + wave.phase,
          slope = Math.cos(phase + 0.22 * Math.sin(phase * 2));
        dx += slope * wave.x * wave.amplitude;
        dz += slope * wave.y * wave.amplitude;
      }
      const n = v(-dx * 0.35, 1, -dz * 0.35).normalize(),
        i = (y * size + x) * 4;
      data[i] = Math.round((n.x * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((n.z * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((n.y * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  const tex = new T.DataTexture(data, size, size, T.RGBAFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  tex.repeat.set(1.65, 1.65);
  return tex;
}
function flowingWaterTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!,
    image = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      const u = x / canvas.width,
        t = y / canvas.height,
        lane = Math.sin(u * 38 + Math.sin(t * 19) * 1.7 + t * 17),
        fine = Math.sin(u * 91 - t * 34),
        light = Math.max(0, lane * 0.5 + 0.5) * 0.16 + Math.max(0, fine) * 0.08,
        at = (y * canvas.width + x) * 4;
      image.data[at] = Math.round(164 + light * 250);
      image.data[at + 1] = Math.round(201 + light * 220);
      image.data[at + 2] = Math.round(196 + light * 240);
      image.data[at + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  return tex;
}
class Batch {
  parts = new Map<T.BufferGeometry, Map<T.Material, { matrix: T.Matrix4; color: T.Color }[]>>();
  add(
    geo: T.BufferGeometry,
    p: T.Vector3,
    s: T.Vector3,
    color: string,
    rotation: T.Euler | T.Quaternion = new T.Euler(),
    mat: T.Material = matte,
  ) {
    let mats = this.parts.get(geo);
    if (!mats) this.parts.set(geo, (mats = new Map()));
    let list = mats.get(mat);
    if (!list) mats.set(mat, (list = []));
    const q =
      rotation instanceof T.Quaternion ? rotation : new T.Quaternion().setFromEuler(rotation);
    list.push({ matrix: new T.Matrix4().compose(p, q, s), color: new T.Color(color) });
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: string, angle = 0) {
    this.add(cube, v(x, y, z), v(w, h, d), col, new T.Euler(0, angle, 0));
  }
  rod(a: T.Vector3, b: T.Vector3, r: number, color: string) {
    this.add(
      unitPost,
      a.clone().lerp(b, 0.5),
      v(r, a.distanceTo(b), r),
      color,
      new T.Quaternion().setFromUnitVectors(v(0, 1, 0), b.clone().sub(a).normalize()),
    );
  }
  finish(parent: T.Object3D) {
    for (const [geo, mats] of this.parts)
      for (const [mat, list] of mats) {
        const mesh = new T.InstancedMesh(geo, mat, list.length);
        list.forEach((part, i) => {
          mesh.setMatrixAt(i, part.matrix);
          mesh.setColorAt(i, part.color);
        });
        mesh.castShadow = geo !== stoneChip;
        mesh.receiveShadow = true;
        parent.add(mesh);
      }
  }
}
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
  const assetBase = import.meta.env.BASE_URL;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  onProgress(0.04);
  const [flyingBirdGltf, perchedBirdGltf, butterflyGltf] = await Promise.all([
    loader.loadAsync(`${assetBase}models/creatures/sparrow-glide.glb`),
    loader.loadAsync(`${assetBase}models/creatures/warbler-perched.glb`),
    loader.loadAsync(`${assetBase}models/creatures/butterfly.glb`),
  ]);
  const prepareCreature = (model: T.Group, scale: number, feetOnGround: boolean) => {
    model.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(model),
      center = bounds.getCenter(v(0, 0, 0));
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= feetOnGround ? bounds.min.y : center.y;
    model.scale.setScalar(scale);
    model.traverse((object) => {
      if (object instanceof T.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    return model;
  };
  const creatures = {
    flyingBird: prepareCreature(flyingBirdGltf.scene, 0.666193, false),
    perchedBird: prepareCreature(perchedBirdGltf.scene, 0.123618, true),
    butterfly: prepareCreature(butterflyGltf.scene, 0.002683, false),
    butterflyClips: butterflyGltf.animations,
  };
  onProgress(0.12);
  const landscape = createLandscape(scene, {
    isReserved: reserved,
    tree: treeSite,
    portal: portalSite,
    creatures,
  });
  const updateAnimals = await createAnimals(scene, loader, groundHeight);
  const collider = new T.Group(),
    batch = new Batch(),
    assets = new T.Group();
  scene.add(assets);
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
    for (const z of [-34.95, -44.9, -49.8, -54.7]) {
      if (x === 7 && z === -34.95) continue;
      placements.push({ model: 'wall', x, z, rot: Math.PI / 2, s: 1, w: 5, d: 1, h: 4 });
    }
  const textureLoader = new T.TextureLoader();
  const names = [...new Set(placements.map((b) => b.model))];
  let loaded = 0;
  const models = new Map<string, T.Group>(),
    surfaceMaps = new Map<string, T.Texture>();
  const surfaces = ['ashlar', 'timber', 'slate', 'limewash', 'paving'];
  await Promise.all(
    surfaces.flatMap((name) =>
      ['color', 'normal'].map(async (channel) => {
        const texture = await textureLoader.loadAsync(
          `${assetBase}materials/${name}-${channel}.webp`,
        );
        texture.colorSpace = channel === 'color' ? T.SRGBColorSpace : T.NoColorSpace;
        texture.wrapS = texture.wrapT = T.RepeatWrapping;
        texture.anisotropy = 16;
        surfaceMaps.set(name + '-' + channel, texture);
      }),
    ),
  );
  const windowFlowerAtlas = await textureLoader.loadAsync(
    `${assetBase}scenery/window-flower-atlas.png`,
  );
  const windowFlowerMaterial = plantCardMaterial(windowFlowerAtlas),
    windowFlowers = new PlantCards();
  await Promise.all(
    names.flatMap((name) =>
      [
        name,
        ...(name.startsWith('cottage') || name === 'keep' || name === 'mill'
          ? [name + '_lod']
          : []),
      ].map(async (key) => {
        const gltf = await loader.loadAsync(`${assetBase}models/${key}.glb`);
        const castle = /^(keep|spire|gatehouse|wall)/.test(key);
        const gltfMaterialNames = (gltf.parser.json.materials ?? []).map(
          (entry: { name?: string }) => (entry.name ?? '').toLowerCase(),
        );
        gltf.scene.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.castShadow = true;
            o.receiveShadow = true;
            const original = Array.isArray(o.material) ? o.material : [o.material];
            const updated = original.map((material) => {
              const association = gltf.parser.associations.get(material);
              const sourceIndex = association?.materials;
              const key =
                (sourceIndex === undefined ? '' : gltfMaterialNames[sourceIndex]) ||
                material.name.toLowerCase().replace(/ \d+$/, '');
              const surface = key.startsWith('ashlar')
                ? 'ashlar'
                : key.startsWith('timber')
                  ? 'timber'
                  : key.startsWith('slate')
                    ? 'slate'
                    : key.startsWith('limewash')
                      ? 'limewash'
                      : '';
              if (material instanceof T.MeshStandardMaterial && surface) {
                material.map = surfaceMaps.get(surface + '-color')!;
                material.normalMap = surfaceMaps.get(surface + '-normal')!;
                material.normalScale.set(
                  surface === 'slate' ? 0.2 : 0.16,
                  surface === 'slate' ? 0.2 : 0.16,
                );
                material.roughness = surface === 'slate' ? 0.84 : 0.92;
                material.needsUpdate = true;
                // The crown is pale honey limestone under bright verdigris roofs, as in the valley paintings.
                if (castle && surface === 'ashlar')
                  material.color.lerp(new T.Color('#fff1d6'), 0.72);
                if (castle && surface === 'slate') material.color.set('#3aa6a0');
                if (!castle && surface === 'slate') material.color.multiplyScalar(1.35);
                if (surface === 'limewash') material.color.lerp(new T.Color('#f7e4c0'), 0.3);
              }
              if (material instanceof T.MeshStandardMaterial && key.startsWith('amber')) {
                material.emissive.set('#ffa646');
                material.emissiveIntensity = castle ? 1.5 : 1.75;
                material.color.set('#ffd38a');
                // Glass sits a hair in front of its frame, and its glow eases off with distance so tiny far windows never shimmer.
                material.polygonOffset = true;
                material.polygonOffsetFactor = -1;
                material.polygonOffsetUnits = -4;
                material.onBeforeCompile = (sh) => {
                  sh.fragmentShader = sh.fragmentShader.replace(
                    '#include <emissivemap_fragment>',
                    '#include <emissivemap_fragment>\n totalEmissiveRadiance*=mix(1.,.35,smoothstep(45.,140.,length(vViewPosition)));',
                  );
                };
                material.needsUpdate = true;
              }
              return material;
            });
            o.material = Array.isArray(o.material) ? updated : updated[0];
          }
        });
        models.set(key, gltf.scene);
        onProgress(Math.min(0.96, ++loaded / (names.length + 5)));
      }),
    ),
  );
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
    const y = groundHeight(b.x, b.z),
      model = models.get(b.model)!;
    const low = models.get(b.model + '_lod');
    void model;
    void low;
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
    if (b.model === 'gatehouse') {
      for (const sign of [-1, 1]) boxSolid(b.x + sign * 2.7, y + 3, b.z, 1.85, 6, 2);
      boxSolid(b.x, y + 5.1, b.z, 3.7, 1.2, 1.8);
    } else boxSolid(b.x, y + b.h * b.s * 0.5, b.z, b.w * b.s, b.h * b.s, b.d * b.s, b.rot);
  }
  // Buildings are drawn instanced: each model's ~29 tinted materials collapse into six shared surfaces
  // (tint baked into vertex colour), and every placement of a model is one instance. Near/far detail is
  // chosen per instance with hysteresis, so the whole town costs ~a hundred draw calls instead of thousands.
  const surfaceOf = (name: string) =>
    name.startsWith('ashlar')
      ? 'ashlar'
      : name.startsWith('timber')
        ? 'timber'
        : name.startsWith('slate')
          ? 'slate'
          : name.startsWith('limewash')
            ? 'limewash'
            : name.startsWith('amber')
              ? 'amber'
              : name.startsWith('conservatory')
                ? 'glass'
                : 'paint';
  const shared = new Map<string, T.Material>();
  const sharedMaterial = (surface: string, source: T.Material) => {
    if (shared.has(surface)) return shared.get(surface)!;
    let m: T.Material;
    if (surface === 'glass') m = source;
    else if (surface === 'amber') {
      const a = (source as T.MeshStandardMaterial).clone();
      a.color.set('#ffffff');
      a.vertexColors = true;
      a.emissiveIntensity = 1.7;
      a.onBeforeCompile = (source as T.MeshStandardMaterial).onBeforeCompile;
      m = a;
    } else if (surface === 'paint')
      m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.83 });
    else
      m = new T.MeshStandardMaterial({
        vertexColors: true,
        map: surfaceMaps.get(surface + '-color')!,
        normalMap: surfaceMaps.get(surface + '-normal')!,
        normalScale: new T.Vector2(
          surface === 'slate' ? 0.2 : 0.16,
          surface === 'slate' ? 0.2 : 0.16,
        ),
        roughness: surface === 'slate' ? 0.84 : 0.92,
      });
    shared.set(surface, m);
    return m;
  };
  const mergedCache = new Map<string, Map<string, T.BufferGeometry>>();
  function mergedModel(key: string) {
    if (mergedCache.has(key)) return mergedCache.get(key)!;
    const root = models.get(key)!;
    root.updateMatrixWorld(true);
    const parts = new Map<string, T.BufferGeometry[]>();
    root.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const mat = o.material as T.MeshStandardMaterial;
      const surface = surfaceOf((mat.name || '').toLowerCase());
      sharedMaterial(surface, mat);
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      const n = g.attributes.position.count,
        c = new Float32Array(n * 3),
        src = g.attributes.color;
      const tint = surface === 'glass' ? new T.Color(1, 1, 1) : mat.color;
      for (let i = 0; i < n; i++) {
        const r = src && mat.vertexColors ? src.getX(i) : 1,
          gg = src && mat.vertexColors ? src.getY(i) : 1,
          bb = src && mat.vertexColors ? src.getZ(i) : 1;
        c[i * 3] = r * tint.r;
        c[i * 3 + 1] = gg * tint.g;
        c[i * 3 + 2] = bb * tint.b;
      }
      for (const name of Object.keys(g.attributes))
        if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      if (!g.attributes.uv)
        g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(n * 2), 2));
      g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
      const list = parts.get(surface) ?? [];
      list.push(g.index ? g : g);
      parts.set(surface, list);
    });
    const out = new Map<string, T.BufferGeometry>();
    for (const [surface, list] of parts) {
      const indexed = list.every((g) => g.index);
      const merged = mergeGeometries(
        indexed ? list : list.map((g) => (g.index ? g.toNonIndexed() : g)),
      );
      if (merged) out.set(surface, merged);
    }
    mergedCache.set(key, out);
    return out;
  }
  type Tier = { meshes: T.InstancedMesh[] };
  const lodGroups: {
    near: Tier;
    far?: Tier;
    items: { matrix: T.Matrix4; pos: T.Vector3; far: boolean }[];
  }[] = [];
  for (const name of names) {
    const items = placements
      .filter((b) => b.model === name)
      .map((b) => {
        const pos = v(b.x, groundHeight(b.x, b.z), b.z);
        return {
          matrix: new T.Matrix4().compose(
            pos,
            new T.Quaternion().setFromAxisAngle(v(0, 1, 0), b.rot),
            v(b.s, b.s, b.s),
          ),
          pos,
          far: false,
        };
      });
    if (!items.length) continue;
    const tier = (key: string): Tier => ({
      meshes: [...mergedModel(key)].map(([surface, geo]) => {
        const m = new T.InstancedMesh(geo, shared.get(surface)!, items.length);
        items.forEach((it, i) => m.setMatrixAt(i, it.matrix));
        m.castShadow = surface !== 'glass';
        m.receiveShadow = true;
        m.frustumCulled = false;
        m.name = 'building ' + key + ' ' + surface;
        assets.add(m);
        return m;
      }),
    });
    const near = tier(name),
      far = models.has(name + '_lod') ? tier(name + '_lod') : undefined;
    if (far)
      far.meshes.forEach((m) => {
        m.count = 0;
      });
    lodGroups.push({ near, far, items });
  }
  const nearIdx: number[] = [],
    farIdx: number[] = [];
  scene.onBeforeRender = (_r, _s, cam) => {
    for (const g of lodGroups) {
      if (!g.far) continue;
      nearIdx.length = 0;
      farIdx.length = 0;
      g.items.forEach((it, i) => {
        const d = it.pos.distanceTo(cam.position);
        if (it.far ? d < 70 : d > 80) it.far = !it.far;
        (it.far ? farIdx : nearIdx).push(i);
      });
      for (const [tier, idx] of [
        [g.near, nearIdx],
        [g.far, farIdx],
      ] as [Tier, number[]][])
        for (const m of tier.meshes) {
          idx.forEach((k, j) => m.setMatrixAt(j, g.items[k].matrix));
          m.count = idx.length;
          m.instanceMatrix.needsUpdate = true;
        }
    }
  };
  // One continuous, slightly uneven cobbled path follows the ground contours.
  const pavingTextureMat = pavingMat;
  let paveLayer = 0;
  function pave(a: XZ, b: XZ, w: number) {
    const layer = paveLayer++,
      lift = 0.14 + layer * 0.0012;
    const material = pavingTextureMat.clone();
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
  const market = new T.Mesh(marketGeometry, pavingTextureMat);
  market.position.set(-26, groundHeight(-26, 7) + 0.14 + paveLayer * 0.0012 + 0.004, 7);
  market.receiveShadow = true;
  scene.add(market);
  function lamp(x: number, z: number, y: number) {
    batch.box(x, y + 0.11, z, 0.55, 0.22, 0.55, limestone);
    batch.rod(v(x, y + 0.14, z), v(x, y + 2.65, z), 0.115, iron);
    for (const [h, w] of [
      [0.33, 0.29],
      [0.48, 0.19],
      [2.27, 0.23],
      [2.48, 0.35],
      [2.99, 0.54],
    ])
      batch.box(x, y + h, z, w, 0.09, w, brass, Math.PI / 4);
    batch.add(
      gem,
      v(x, y + 2.74, z),
      v(0.62, 0.88, 0.62),
      '#fff5da',
      new T.Euler(0, Math.PI / 4, 0),
      lampGlass,
    );
    for (const k of [-1, 1])
      for (const l of [-1, 1])
        batch.rod(
          v(x + k * 0.12, y + 2.49, z + l * 0.12),
          v(x + k * 0.18, y + 2.96, z + l * 0.18),
          0.031,
          iron,
        );
    batch.add(gem, v(x, y + 3.05, z), v(0.67, 0.41, 0.67), iron);
    batch.rod(v(x, y + 3.1, z), v(x, y + 3.34, z), 0.055, brass);
    solid(unitPost, v(x, y + 1.25, z), v(0.3, 2.5, 0.3));
  }
  function banner(x: number, y: number, z: number, col: string) {
    const g = new T.Shape();
    g.moveTo(-0.38, 0);
    g.lineTo(0.38, 0);
    g.lineTo(0.38, -0.84);
    g.lineTo(0, -1.12);
    g.lineTo(-0.38, -0.84);
    g.closePath();
    const m = new T.Mesh(
      new T.ShapeGeometry(g),
      new T.MeshStandardMaterial({ color: col, side: T.DoubleSide }),
    );
    m.position.set(x, y, z);
    scene.add(m);
    batch.add(gem, v(x, y - 0.43, z + 0.021), v(0.25, 0.35, 0.035), brass);
  }
  function bridge(z: number) {
    const cx = riverX(z),
      top = (t: number) => bridgeHeight(cx + t, z) + 0.05;
    // Stone arch rings carry the spandrels above the navigable channel.
    const low = (t: number) => -2.95 + 3.83 * Math.sqrt(Math.max(0, 1 - (t / 7.1) ** 2));
    const shape = new T.Shape();
    shape.moveTo(-8, -3);
    for (let i = 0; i <= 48; i++) {
      const t = -8 + i / 3;
      shape.lineTo(t, low(t));
    }
    for (let i = 48; i >= 0; i--) {
      const t = -8 + i / 3;
      shape.lineTo(t, top(t));
    }
    shape.closePath();
    const geo = new T.ExtrudeGeometry(shape, { depth: 3.85, bevelEnabled: false });
    const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ color: '#a79885' }));
    mesh.position.set(cx, 0, z - 1.925);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    scene.add(mesh);
    solid(geo, mesh.position);
    for (let i = 0; i < 36; i++)
      for (let j = 0; j < 7; j++) {
        const x = -8 + ((i + 0.5) * 16) / 36;
        batch.add(
          stoneChip,
          v(cx + x, top(x) + 0.045, z + (j - 3) * 0.54),
          v(0.446, 0.1, 0.53),
          pick(colors),
          new T.Euler(0, 0, (-2 * 1.4 * x) / 64),
        );
      }
    for (const side of [-1, 1]) {
      const edge = z + side * 1.89;
      for (let j = 0; j < 31; j++) {
        const a = (Math.PI * (j + 0.5)) / 31,
          x = 7.1 * Math.cos(a),
          y = -2.95 + 3.83 * Math.sin(a),
          ang = Math.atan2(3.83 * Math.cos(a), -7.1 * Math.sin(a));
        batch.add(
          stoneChip,
          v(cx + x, y + 0.17, edge + side * 0.09),
          v(0.11 * Math.hypot(7.1 * Math.sin(a), 3.83 * Math.cos(a)), 0.39, 0.31),
          pick(colors),
          new T.Euler(0, 0, ang),
        );
      }
      for (let j = 0; j <= 16; j++) {
        const x = j - 8,
          y = top(x);
        batch.box(cx + x, y + 0.41, edge, 0.18, 0.84, 0.23, limestone);
        if (j % 4 === 0) {
          batch.box(cx + x, y + 0.45, edge, 0.39, 0.9, 0.41, limestone);
          batch.add(gem, v(cx + x, y + 1.04, edge), v(0.36, 0.34, 0.36), brass);
        }
        if (j < 16) {
          batch.rod(
            v(cx + x, y + 0.8, edge),
            v(cx + x + 1, top(x + 1) + 0.8, edge),
            0.15,
            limestone,
          );
          boxSolid(cx + x + 0.5, y + 0.4, edge, 1, 0.84, 0.23);
        }
      }
      if (side === 1)
        for (const off of [-4, 4]) banner(cx + off, top(off) + 0.78, edge + 0.18, '#5d547e');
      for (const x of [-6, 6]) lamp(cx + x, edge, top(x));
    }
  }
  bridgeZ.forEach(bridge);

  // Raised riverside landing with a curved lapstrake skiff tied to a mooring.
  const dockZ = 23,
    shore = riverX(dockZ) - 4.75;
  for (let i = 0; i < 14; i++)
    batch.box(
      shore + 0.4,
      -0.17,
      dockZ + i * 0.26,
      2.38,
      0.16,
      0.247,
      i % 3 === 0 ? '#9b7857' : wood,
    );
  boxSolid(shore + 0.4, -0.25, dockZ + 1.68, 2.38, 0.22, 3.63);
  for (const x of [shore - 0.63, shore + 1.44])
    for (const z of [dockZ, dockZ + 1.75, dockZ + 3.45]) {
      batch.rod(v(x, -2.95, z), v(x, 0.46, z), 0.19, wood);
      batch.rod(v(x, 0.34, z), v(x, 0.45, z), 0.22, brass);
    }
  const boat = new T.Group();
  boat.position.set(shore + 2.4, -1.25, dockZ + 1.7);
  boat.rotation.y = 0.22;
  scene.add(boat);
  const hull = new Batch();
  const sections = 16;
  for (const side of [-1, 1])
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < sections; i++) {
        const a = i / sections,
          b = (i + 1) / sections;
        const strip = (t: number) =>
          v(
            side * (0.035 + Math.sin(Math.PI * t) * (0.42 + j * 0.09)),
            0.12 * j + 0.27 * Math.abs(2 * t - 1) ** 3,
            (t - 0.5) * 3.9,
          );
        hull.rod(strip(a), strip(b), 0.15, j === 2 ? '#bf9864' : wood);
      }
  for (const z of [-0.92, 0, 0.82]) hull.box(0, 0.12, z, 0.9, 0.085, 0.23, '#c0a077');
  hull.finish(boat);
  const rope = new T.CatmullRomCurve3([
    v(shore + 1.44, 0.35, dockZ),
    v(shore + 1.77, -0.57, dockZ - 0.16),
    v(shore + 2, -0.77, dockZ - 0.11),
  ]);
  scene.add(new T.Mesh(new T.TubeGeometry(rope, 10, 0.026, 5, false), wmRope()));
  function wmRope() {
    return new T.MeshStandardMaterial({ color: '#c2a270' });
  }
  // Street-facing gardens give individual plots a boundary and a flowering border.
  for (const home of buildings.filter((b) => b.model.startsWith('cottage'))) {
    const dir = Math.sign(Math.sin(home.rot));
    if (!dir) continue;
    const xx = home.x + dir * (home.d * home.s * 0.5 + 0.61),
      base = groundHeight(home.x, home.z);
    for (const side of [-1, 1]) {
      const az = home.z + side * 1.3,
        bz = home.z + side * 2.7;
      batch.box(xx, base + 0.22, (az + bz) / 2, 0.48, 0.36, 1.46, '#86684d');
      boxSolid(xx, base + 0.24, (az + bz) / 2, 0.49, 0.48, 1.46);
      for (let i = 0; i < 4; i++) {
        const z = az + ((i + 0.5) * (bz - az)) / 4,
          x = xx + (random() - 0.5) * 0.11;
        windowFlowers.add(v(x, base + 0.32, z), 0.48, 0.49, Math.PI / 2, Math.floor(random() * 4));
      }
    }
  }
  windowFlowers.finish(scene, windowFlowerMaterial);
  // Market fountain: carved local limestone, a dark stone waterline, and clear moving water.
  const fx = -22.3,
    fz = 7.4,
    fountain = new T.Group();
  fountain.position.set(fx, 0, fz);
  scene.add(fountain);
  const fountainAlbedo = surfaceMaps.get('ashlar-color')!.clone(),
    fountainNormal = surfaceMaps.get('ashlar-normal')!.clone();
  for (const tex of [fountainAlbedo, fountainNormal]) {
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.anisotropy = 12;
  }
  fountainAlbedo.repeat.set(3.8, 0.78);
  fountainNormal.repeat.set(3.8, 0.78);
  const basinStone = new T.MeshStandardMaterial({
    color: '#b2a792',
    map: fountainAlbedo,
    normalMap: fountainNormal,
    roughness: 0.93,
    side: T.DoubleSide,
  });
  basinStone.normalScale.set(0.3, 0.3);
  const pedestalAlbedo = fountainAlbedo.clone(),
    pedestalNormal = fountainNormal.clone();
  pedestalAlbedo.repeat.set(1.25, 1.45);
  pedestalNormal.repeat.set(1.25, 1.45);
  const pedestalStone = new T.MeshStandardMaterial({
    color: '#a99e89',
    map: pedestalAlbedo,
    normalMap: pedestalNormal,
    roughness: 0.94,
    side: T.DoubleSide,
  });
  pedestalStone.normalScale.set(0.26, 0.26);
  function lathe(profile: number[][], material: T.Material, parent: T.Object3D, segments = 80) {
    const m = new T.Mesh(
      new T.LatheGeometry(
        profile.map(([x, y]) => new T.Vector2(x, y)),
        segments,
      ),
      material,
    );
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  lathe(
    [
      [0, 0.33],
      [1.12, 0.33],
      [1.25, 0.36],
      [1.32, 0.43],
      [1.35, 0.52],
      [1.43, 0.61],
      [1.51, 0.67],
      [1.56, 0.74],
      [1.56, 0.81],
      [1.49, 0.87],
      [1.39, 0.86],
      [1.35, 0.8],
      [1.32, 0.72],
      [1.24, 0.51],
      [1.11, 0.43],
      [0, 0.43],
    ],
    basinStone,
    fountain,
    96,
  );
  lathe(
    [
      [0, 0.4],
      [0.37, 0.4],
      [0.45, 0.45],
      [0.43, 0.54],
      [0.29, 0.61],
      [0.21, 0.72],
      [0.18, 1.24],
      [0.24, 1.31],
      [0.49, 1.35],
      [0.56, 1.43],
      [0.54, 1.51],
      [0.47, 1.56],
      [0.24, 1.56],
      [0.19, 1.64],
      [0.12, 1.89],
      [0.06, 1.97],
      [0, 1.97],
    ],
    pedestalStone,
    fountain,
    72,
  );
  const moldingMat = new T.MeshStandardMaterial({ color: '#a89b85', roughness: 0.9 }),
    wetStone = new T.MeshStandardMaterial({ color: '#41564e', roughness: 0.82 });
  const molding = (radius: number, y: number, tube: number, material: T.Material) => {
    const m = new T.Mesh(new T.TorusGeometry(radius, tube, 8, 96), material);
    m.rotation.x = Math.PI / 2;
    m.position.y = y;
    m.castShadow = true;
    m.receiveShadow = true;
    fountain.add(m);
    return m;
  };
  molding(1.3, 0.38, 0.035, moldingMat);
  molding(1.41, 0.6, 0.023, moldingMat);
  molding(1.54, 0.77, 0.023, moldingMat);
  molding(1.315, 0.635, 0.012, wetStone);
  const poolNormal = waterNormalMap(),
    poolBase = new T.Mesh(
      new T.CylinderGeometry(1.3, 1.3, 0.045, 96),
      new T.MeshStandardMaterial({ color: '#254440', roughness: 0.84 }),
    );
  poolBase.position.y = 0.625;
  poolBase.receiveShadow = true;
  fountain.add(poolBase);
  const poolGeometry = new T.CircleGeometry(1.295, 96);
  const pool = new Water(poolGeometry, {
    textureWidth: 320,
    textureHeight: 320,
    waterNormals: poolNormal,
    sunDirection: v(72, 49, 19).normalize(),
    sunColor: 0xffead0,
    waterColor: 0x2d686b,
    distortionScale: 0.65,
    alpha: 0.98,
    fog: true,
  });
  const poolMaterial = pool.material as T.ShaderMaterial;
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.66;
  pool.userData.detail = true;
  poolMaterial.uniforms.size.value = 12;
  poolMaterial.uniforms.distortionScale.value = 0.65;
  fountain.add(pool);
  const renderPoolReflection = pool.onBeforeRender.bind(pool),
    lastPoolEye = v(1e6, 1e6, 1e6),
    lastPoolFacing = new T.Quaternion();
  let poolReflectionAt = 0;
  pool.onBeforeRender = (renderer, renderScene, camera, geometry, material, group) => {
    if (camera.position.distanceToSquared(v(fx, 1, fz)) > 32 * 32) return; // too far to read the reflection
    const now = performance.now(),
      moving =
        lastPoolEye.distanceToSquared(camera.position) > 0.12 ||
        lastPoolFacing.angleTo(camera.quaternion) > 0.07;
    if (!moving && now < poolReflectionAt) return;
    poolReflectionAt = now + (moving ? 70 : 130);
    lastPoolEye.copy(camera.position);
    lastPoolFacing.copy(camera.quaternion);
    renderPoolReflection(renderer, renderScene, camera, geometry, material, group);
  };
  const flowMap = flowingWaterTexture(),
    jetWater = new T.MeshPhysicalMaterial({
      color: '#e8f2ee',
      map: flowMap,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      roughness: 0.08,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      side: T.DoubleSide,
    });
  function streamGeometry(curve: T.QuadraticBezierCurve3, index: number) {
    const segments = 42,
      radial = 8,
      frames = curve.computeFrenetFrames(segments, false),
      positions: number[] = [],
      uvs: number[] = [],
      indices: number[] = [];
    for (let j = 0; j <= segments; j++) {
      const t = j / segments,
        center = curve.getPointAt(t),
        taper = 0.24 + 0.76 * Math.pow(Math.sin(Math.PI * t), 0.34),
        radius = 0.022 * taper * (0.88 + 0.12 * Math.sin(t * 17 + index * 1.7));
      for (let k = 0; k <= radial; k++) {
        const a = (k / radial) * tau,
          offset = frames.normals[j]
            .clone()
            .multiplyScalar(Math.cos(a) * radius)
            .addScaledVector(frames.binormals[j], Math.sin(a) * radius);
        positions.push(center.x + offset.x, center.y + offset.y, center.z + offset.z);
        uvs.push(k / radial, t);
        if (j < segments && k < radial) {
          const q = j * (radial + 1) + k;
          indices.push(q, q + radial + 1, q + 1, q + 1, q + radial + 1, q + radial + 2);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  const fountainRipples: { mesh: T.Mesh; material: T.MeshBasicMaterial; phase: number }[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8,
      rad = 1.07 + 0.035 * Math.sin(i * 1.9),
      curve = new T.QuadraticBezierCurve3(
        v(0.11 * Math.cos(a), 1.57, 0.11 * Math.sin(a)),
        v(
          (0.66 + 0.06 * Math.sin(i * 2.1)) * Math.cos(a),
          2.07 + 0.08 * Math.sin(i * 1.4),
          (0.66 + 0.06 * Math.sin(i * 2.1)) * Math.sin(a),
        ),
        v(rad * Math.cos(a), 0.665, rad * Math.sin(a)),
      );
    const jet = new T.Mesh(streamGeometry(curve, i), jetWater);
    jet.castShadow = false;
    jet.receiveShadow = false;
    fountain.add(jet);
    const material = new T.MeshBasicMaterial({
      color: '#d6e8e5',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: T.DoubleSide,
    });
    const ripple = new T.Mesh(new T.TorusGeometry(1, 0.007, 5, 56), material);
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(rad * Math.cos(a), 0.669, rad * Math.sin(a));
    ripple.scale.setScalar(0.06);
    fountain.add(ripple);
    fountainRipples.push({ mesh: ripple, material, phase: i / 8 });
  }
  const ring = new T.Mesh(
    new T.TorusGeometry(1, 0.007, 5, 72),
    new T.MeshBasicMaterial({ color: '#c7d9d2', transparent: true, opacity: 0, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.669;
  fountain.add(ring);
  solid(unitPost, v(fx, 0.41, fz), v(2.9, 0.82, 2.9));
  // Two more tiered garden fountains: same carved limestone, still pools with lily pads, tall centre plumes.
  const stillWater = new T.MeshPhysicalMaterial({
    color: '#3f9a94',
    roughness: 0.05,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    normalMap: poolNormal,
    normalScale: new T.Vector2(0.25, 0.25),
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  const lilyMat = new T.MeshStandardMaterial({
      color: '#4f8a3a',
      roughness: 0.7,
      side: T.DoubleSide,
    }),
    bloomMat = new T.MeshStandardMaterial({
      color: '#f7c6d9',
      roughness: 0.6,
      emissive: '#3a1020',
    });
  const gardenFountains: T.Group[] = [];
  function gardenFountain(x: number, z: number, scale: number) {
    const g = new T.Group();
    let ground = Infinity;
    for (const [dx, dz] of [
      [0, 0],
      [2, 0],
      [-2, 0],
      [0, 2],
      [0, -2],
    ])
      ground = Math.min(ground, groundHeight(x + dx, z + dz));
    g.position.set(x, ground - 0.05, z);
    g.scale.setScalar(scale);
    scene.add(g);
    lathe(
      [
        [0, 0],
        [2.25, 0],
        [2.25, 0.18],
        [2.1, 0.2],
        [0, 0.2],
      ],
      pedestalStone,
      g,
      64,
    );
    lathe(
      [
        [0, 0.2],
        [1.95, 0.2],
        [2.0, 0.28],
        [2.05, 0.62],
        [1.98, 0.7],
        [1.86, 0.66],
        [1.84, 0.34],
        [0, 0.34],
      ],
      basinStone,
      g,
      96,
    );
    const floor = new T.Mesh(
      new T.CircleGeometry(1.84, 48),
      new T.MeshStandardMaterial({ color: '#24423c', roughness: 0.9 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.345;
    g.add(floor);
    lathe(
      [
        [0, 0.3],
        [0.32, 0.3],
        [0.42, 0.4],
        [0.3, 0.55],
        [0.22, 1.5],
        [0.3, 1.62],
        [0.95, 1.72],
        [1.02, 1.86],
        [0.9, 1.9],
        [0.24, 1.82],
        [0.16, 2.4],
        [0.26, 2.5],
        [0.5, 2.56],
        [0.52, 2.66],
        [0.42, 2.7],
        [0.12, 2.66],
        [0.08, 3.05],
        [0, 3.1],
      ],
      pedestalStone,
      g,
      72,
    );
    const pool = new T.Mesh(new T.CircleGeometry(1.85, 64), stillWater);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.6;
    g.add(pool);
    const bowl = new T.Mesh(new T.CircleGeometry(0.9, 40), stillWater);
    bowl.rotation.x = -Math.PI / 2;
    bowl.position.y = 1.85;
    g.add(bowl);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + scale,
        r = 1.0 + (0.6 * ((i * 37) % 10)) / 10,
        pad = new T.Mesh(
          new T.CircleGeometry(0.17 + 0.05 * (i % 3), 18, 0.4, Math.PI * 2 - 0.4),
          lilyMat,
        );
      pad.rotation.x = -Math.PI / 2;
      pad.rotation.z = a;
      pad.position.set(Math.cos(a) * r, 0.615, Math.sin(a) * r);
      g.add(pad);
      if (i % 3 === 0) {
        const b = new T.Mesh(new T.SphereGeometry(0.06, 8, 6), bloomMat);
        b.scale.y = 0.6;
        b.position.set(Math.cos(a) * r, 0.66, Math.sin(a) * r);
        g.add(b);
      }
    }
    for (let i = 0; i < 10; i++) {
      const a = (i * tau) / 10;
      g.add(
        new T.Mesh(
          streamGeometry(
            new T.QuadraticBezierCurve3(
              v(0, 3.05, 0),
              v(0.55 * Math.cos(a), 3.9, 0.55 * Math.sin(a)),
              v(0.82 * Math.cos(a), 1.88, 0.82 * Math.sin(a)),
            ),
            i,
          ),
          jetWater,
        ),
      );
      g.add(
        new T.Mesh(
          streamGeometry(
            new T.QuadraticBezierCurve3(
              v(0.96 * Math.cos(a), 1.84, 0.96 * Math.sin(a)),
              v(1.3 * Math.cos(a), 1.5, 1.3 * Math.sin(a)),
              v(1.5 * Math.cos(a), 0.62, 1.5 * Math.sin(a)),
            ),
            i + 3,
          ),
          jetWater,
        ),
      );
    }
    solid(unitPost, v(x, ground + 0.4, z), v(4.4 * scale, 0.9, 4.4 * scale));
    gardenFountains.push(g);
  }
  gardenFountain(-28.5, -6, 0.85);
  gardenFountain(9.5, 27, 0.95);
  // Market produce: crates of vegetables and fruit, grain sacks and baskets in front of every stall.
  {
    const ball = new T.SphereGeometry(0.5, 12, 9),
      produce = new T.MeshStandardMaterial({ roughness: 0.72 });
    const kinds = [
      ['#c8362b', 0.085],
      ['#7fa94a', 0.12],
      ['#e8862a', 0.09],
      ['#4b2a4f', 0.1],
      ['#b8282a', 0.075],
      ['#e6c840', 0.07],
      ['#d8742a', 0.13],
      ['#9fbf4f', 0.11],
    ] as [string, number][];
    stalls.forEach(([sx, sz], si) => {
      const cx = -26,
        cz = 7,
        dl = Math.hypot(cx - sx, cz - sz) || 1,
        dx = (cx - sx) / dl,
        dz = (cz - sz) / dl,
        px = -dz,
        pz = dx,
        gy = groundHeight(sx, sz) + 0.14;
      for (let c = -1; c <= 1; c++) {
        const x = sx + dx * 2.05 + px * c * 0.72,
          z = sz + dz * 2.05 + pz * c * 0.72,
          ang = Math.atan2(px, pz);
        batch.box(x, gy + 0.18, z, 0.62, 0.34, 0.46, c === 0 ? '#8a6440' : '#7a5536', ang);
        batch.box(x, gy + 0.36, z, 0.66, 0.04, 0.5, '#9b744c', ang);
        const [col, r] = kinds[(si * 3 + c + 1) % kinds.length],
          nx = Math.max(1, Math.floor(0.56 / (r * 2))),
          nz = Math.max(1, Math.floor(0.4 / (r * 2)));
        for (let i = 0; i < nx; i++)
          for (let j = 0; j < nz; j++) {
            const u = (i - (nx - 1) / 2) * r * 2,
              w = (j - (nz - 1) / 2) * r * 2;
            batch.add(
              ball,
              v(x + px * u + dx * w, gy + 0.38 + r * 0.8, z + pz * u + dz * w),
              v(r * 2, r * 1.8, r * 2),
              col,
              new T.Euler(i, j, 0),
              produce,
            );
            if (r < 0.1 && (i + j) % 2 === 0)
              batch.add(
                ball,
                v(
                  x + px * u * 0.6 + dx * w * 0.6,
                  gy + 0.38 + r * 2.3,
                  z + pz * u * 0.6 + dz * w * 0.6,
                ),
                v(r * 2, r * 1.8, r * 2),
                col,
                new T.Euler(j, i, 0),
                produce,
              );
          }
      }
      // Grain sacks and a wicker basket at the stall ends.
      for (const e of [-1, 1]) {
        const x = sx + px * e * 1.9 + dx * 1.4,
          z = sz + pz * e * 1.9 + dz * 1.4;
        batch.add(
          ball,
          v(x, gy + 0.3, z),
          v(0.5, 0.62, 0.45),
          '#cdb48a',
          new T.Euler(0, si + e, 0),
        );
        batch.add(ball, v(x, gy + 0.64, z), v(0.22, 0.14, 0.2), '#b99d70');
        batch.add(unitPost, v(x + dx * 0.6, gy + 0.14, z + dz * 0.6), v(0.5, 0.28, 0.5), '#a07a45');
        for (let k = 0; k < 5; k++)
          batch.add(
            ball,
            v(
              x + dx * 0.6 + Math.cos(k * 1.3) * 0.12,
              gy + 0.33,
              z + dz * 0.6 + Math.sin(k * 1.3) * 0.12,
            ),
            v(0.13, 0.12, 0.13),
            kinds[(si + k) % kinds.length][0],
            new T.Euler(),
            produce,
          );
      }
    });
  }
  const updateFish = createFish(
    scene,
    gardenFountains.map((g) => ({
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
        lilyMat,
        160,
      ),
      flowers = new T.InstancedMesh(new T.SphereGeometry(0.08, 8, 6), bloomMat, 40);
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
    {
      position: v(fx, 1, fz),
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
  const dynamicColliders = () =>
    gate.position.y < 15.1
      ? [new T.Box3(v(18.3, gate.position.y, -37.13), v(21.7, gate.position.y + 3.5, -36.87))]
      : [];
  function update(t: number, dt: number) {
    time = t;
    landscape.update(t, dt);
    poolMaterial.uniforms.time.value = t;
    flowMap.offset.set(Math.sin(t * 0.31) * 0.03, -t * 0.34);
    wheel.rotation.x = t * 0.34;
    blades.rotation.z = t * 0.16;
    gate.position.y = T.MathUtils.damp(gate.position.y, flags.gate ? 16.9 : 13, 2.8, dt);
    lampGlass.emissiveIntensity = 2.4 + 0.16 * Math.sin(t * 5) + 0.12 * Math.sin(t * 8.27);
    for (const ripple of fountainRipples) {
      const phase = (t * 0.46 + ripple.phase) % 1;
      ripple.mesh.scale.setScalar(0.055 + phase * 0.2);
      ripple.material.opacity = 0.11 * (1 - phase);
    }
    const age = t - rippleAt,
      progress = T.MathUtils.clamp(age / 3, 0, 1);
    ring.visible = age < 3;
    ring.scale.setScalar(0.08 + progress * 0.58);
    ring.material.opacity = 0.12 * (1 - progress);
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
  return { collider, dynamicColliders, interactions, flags, update };
}
