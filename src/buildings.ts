import { openKeep } from './palace';
import * as T from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { type Building, v } from './layout';
import { groundHeight } from './terrain';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Load each architectural model once, then batch placements by surface and detail level. */
export async function createBuildings(
  scene: T.Scene,
  placements: Building[],
  loader: GLTFLoader,
  surfaceMaps: ReadonlyMap<string, T.Texture>,
  onProgress: (fraction: number) => void,
) {
  const assetBase = import.meta.env.BASE_URL;
  const models = new Map<string, T.Group>();
  const assets = new T.Group();
  scene.add(assets);
  const names = [...new Set(placements.map((b) => b.model))];
  const modelKeys = names.flatMap((name) =>
    name.startsWith('cottage') ||
    ['keep', 'mill', 'spire', 'gatehouse', 'clocktower'].includes(name)
      ? [name, name + '_lod']
      : [name],
  );
  let loaded = 0;
  await Promise.all(
    modelKeys.map(async (key) => {
      const gltf = await loader.loadAsync(`${assetBase}models/${key}.glb`);
      const castle = /^(keep|spire|gatehouse|wall)/.test(key);
      const gltfMaterialNames = (gltf.parser.json.materials ?? []).map((entry: { name?: string }) =>
        (entry.name ?? '').toLowerCase(),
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
                surface === 'slate' ? 0.56 : 0.42,
                surface === 'slate' ? 0.56 : 0.42,
              );
              material.roughness = surface === 'slate' ? 0.57 : 0.82;
              material.needsUpdate = true;
              // The crown is pale honey limestone under bright verdigris roofs, as in the valley paintings.
              if (castle && surface === 'ashlar') material.color.lerp(new T.Color('#fff1d6'), 0.72);
              if (castle && surface === 'slate') material.color.set('#3aa6a0');
              if (!castle && surface === 'slate') material.color.multiplyScalar(1.35);
              if (surface === 'limewash') material.color.lerp(new T.Color('#f7e4c0'), 0.3);
            }
            if (material instanceof T.MeshStandardMaterial && key.startsWith('amber')) {
              material.emissive.set('#ffa646');
              material.emissiveIntensity = castle ? 1.5 : 1.75;
              material.color.set('#ffd38a');
              material.polygonOffset = true;
              material.polygonOffsetFactor = -1;
              material.polygonOffsetUnits = -4;
              // Vary light by address and floor. The same house keeps its tint at both LODs.
              material.onBeforeCompile = (shader) => {
                shader.vertexShader =
                  'varying float roomLight;\n' +
                  shader.vertexShader.replace(
                    '#include <begin_vertex>',
                    `#include <begin_vertex>
                  vec2 address = instanceMatrix[3].xz;
                  float floorIndex = floor(position.y / 3.1);
                  roomLight = fract(sin(dot(address,vec2(12.9898,78.233))+floorIndex*9.7)*4375.5453);`,
                  );
                shader.fragmentShader =
                  'varying float roomLight;\n' +
                  shader.fragmentShader.replace(
                    '#include <emissivemap_fragment>',
                    `#include <emissivemap_fragment>
                  totalEmissiveRadiance *= mix(vec3(.15,.083,.05), vec3(1.,.94,.85), smoothstep(.05,.74,roomLight));
                  totalEmissiveRadiance *= mix(1.,.35,smoothstep(45.,140.,length(vViewPosition)));`,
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
      onProgress(0.32 + 0.57 * (++loaded / modelKeys.length));
    }),
  );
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
          surface === 'slate' ? 0.56 : 0.42,
          surface === 'slate' ? 0.56 : 0.42,
        ),
        roughness: surface === 'slate' ? 0.57 : 0.82,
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
      list.push(g);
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
    radius: number;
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
        if (name === 'keep') openKeep(m);
        m.castShadow = surface !== 'glass';
        m.receiveShadow = true;
        m.computeBoundingSphere();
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
    // Taller landmarks occupy more screen space than cottages.
    const radius = name === 'keep' ? 62 : name === 'spire' ? 48 : 34;
    lodGroups.push({ near, far, items, radius });
  }
  const nearIdx: number[] = [],
    farIdx: number[] = [];
  scene.onBeforeRender = (_r, _s, cam) => {
    // Reflection cameras must not reassign the main view’s instances.
    if (!cam.layers.isEnabled(1)) return;
    for (const g of lodGroups) {
      if (!g.far) continue;
      let changed = false;
      nearIdx.length = 0;
      farIdx.length = 0;
      g.items.forEach((it, i) => {
        // Lock the near tier during offline capture to avoid visible swaps within a shot.
        const d = scene.userData.capture ? 0 : it.pos.distanceToSquared(cam.position);
        if (it.far ? d < g.radius ** 2 : d > (g.radius + 8) ** 2) {
          it.far = !it.far;
          changed = true;
        }
        (it.far ? farIdx : nearIdx).push(i);
      });
      if (!changed) continue;
      for (const [tier, idx] of [
        [g.near, nearIdx],
        [g.far, farIdx],
      ] as [Tier, number[]][])
        for (const m of tier.meshes) {
          idx.forEach((k, j) => m.setMatrixAt(j, g.items[k].matrix));
          m.count = idx.length;
          // Instance membership changed. Culling must use the new cluster bounds.
          m.visible = idx.length > 0;
          if (m.visible) m.computeBoundingSphere();
          m.instanceMatrix.needsUpdate = true;
        }
    }
  };

  const glass = shared.get('amber') as T.MeshStandardMaterial | undefined;
  return (night: number) => {
    if (glass) glass.emissiveIntensity = 0.12 + 1.58 * night;
  };
}
