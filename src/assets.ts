import * as T from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const assetBase = import.meta.env.BASE_URL;
export async function loadSkyAndCreatures(scene: T.Scene, loader: GLTFLoader) {
  const [sky, flyingBirdGltf, perchedBirdGltf, butterflyGltf] = await Promise.all([
    new HDRLoader().loadAsync(`${assetBase}scenery/sky.hdr`),
    loader.loadAsync(`${assetBase}models/creatures/sparrow-glide.glb`),
    loader.loadAsync(`${assetBase}models/creatures/warbler-perched.glb`),
    loader.loadAsync(`${assetBase}models/creatures/butterfly.glb`),
  ]);
  // The directional light supplies direct sun. Cap the solar disc before
  // filtering skylight so polished materials do not get a second hot spot.
  const limit = T.DataUtils.toHalfFloat(12);
  const radiance = sky.image.data as Uint16Array;
  for (let i = 0; i < radiance.length; i++) radiance[i] = Math.min(limit, radiance[i]);
  sky.mapping = T.EquirectangularReflectionMapping;
  sky.wrapS = T.RepeatWrapping;
  scene.environment = sky;
  scene.environmentRotation.y = 1.024;
  const prepareCreature = (model: T.Group, scale: number, feetOnGround: boolean) => {
    model.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(model),
      center = bounds.getCenter(new T.Vector3());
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
  return creatures;
}
export async function loadSurfaces(textureLoader: T.TextureLoader) {
  const surfaceMaps = new Map<string, T.Texture>();
  const loadSurface = async (name: string, channel: string, format: string) => {
    const key = name + '-' + channel;
    const texture = await textureLoader.loadAsync(`${assetBase}materials/${key}.${format}`);
    texture.colorSpace = channel === 'color' ? T.SRGBColorSpace : T.NoColorSpace;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = 8;
    surfaceMaps.set(key, texture);
  };
  await Promise.all([
    ...['ashlar', 'timber', 'slate', 'limewash', 'paving'].flatMap((name) =>
      ['color', 'normal'].map((channel) => loadSurface(name, channel, 'webp')),
    ),
    ...['oak', 'marble'].flatMap((name) =>
      ['color', 'normal', 'roughness'].map((channel) => loadSurface(name, channel, 'jpg')),
    ),
    loadSurface('damask', 'normal', 'jpg'),
  ]);
  return surfaceMaps;
}
