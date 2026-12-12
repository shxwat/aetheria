import * as T from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

type Walker = {
  root: T.Object3D;
  mixer: T.AnimationMixer;
  path: (t: number) => T.Vector3;
  flying: boolean;
  bank: number;
};

/** Normalise a model so its largest horizontal extent is `length` metres, feet (or centre, for fliers) at the origin. */
function fit(model: T.Object3D, length: number, feet: boolean) {
  model.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(model),
    size = box.getSize(new T.Vector3()),
    c = box.getCenter(new T.Vector3());
  const s = length / Math.max(size.x, size.z);
  const inner = new T.Group();
  inner.add(model);
  model.position.set(-c.x, feet ? -box.min.y : -c.y, -c.z);
  inner.scale.setScalar(s);
  model.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      const m = o.material as T.MeshStandardMaterial;
      if (m && 'roughness' in m) {
        m.roughness = Math.max(m.roughness, 0.75);
        m.metalness = 0;
      }
    }
  });
  const outer = new T.Group();
  outer.add(inner);
  outer.rotation.order = 'YXZ';
  return outer;
}

export async function createAnimals(
  scene: T.Scene,
  loader: GLTFLoader,
  ground: (x: number, z: number) => number,
) {
  const base = import.meta.env.BASE_URL + 'models/creatures/';
  const [horse, stork, fox, parrot] = await Promise.all(
    ['Horse', 'Stork', 'Fox', 'Parrot'].map((n) => loader.loadAsync(base + n + '.glb')),
  );
  const walkers: Walker[] = [];
  const add = (
    gltf: typeof horse,
    length: number,
    feet: boolean,
    clip: number,
    speed: number,
    path: (t: number) => T.Vector3,
    flying = false,
    offset = 0,
  ) => {
    const root = fit(cloneSkinned(gltf.scene), length, feet);
    root.userData.detail = true;
    scene.add(root);
    const mixer = new T.AnimationMixer(root.children[0].children[0]);
    const action = mixer.clipAction(gltf.animations[clip]);
    action.timeScale = speed;
    action.play();
    action.time = offset * gltf.animations[clip].duration;
    mixer.update(0);
    walkers.push({ root, mixer, path, flying, bank: 0 });
  };
  // A small herd ambling around the western meadow.
  const meadow =
    (cx: number, cz: number, rx: number, rz: number, rate: number, ph: number) => (t: number) => {
      const a = ph + t * rate,
        x = cx + Math.cos(a) * rx,
        z = cz + Math.sin(a) * rz;
      return new T.Vector3(x, ground(x, z), z);
    };
  add(horse, 5.3, true, 0, 0.42, meadow(-53, -4, 9, 15, 0.045, 0), false, 0);
  add(horse, 5.1, true, 0, 0.4, meadow(-53, -4, 9, 15, 0.045, 0.42), false, 0.35);
  add(horse, 3.7, true, 0, 0.44, meadow(-53, -4, 10.5, 16.5, 0.045, 0.2), false, 0.7);
  // A fox patrols the elder grove.
  add(fox, 1.05, true, 1, 1, (t: number) => {
    const a = t * 0.16,
      x = 41 + Math.cos(a) * 5.5,
      z = -40 + Math.sin(a * 1.0) * 4;
    return new T.Vector3(x, ground(x, z), z);
  });
  // Storks wheel slowly over the river valley; parrots dart round the market blossom.
  for (let i = 0; i < 3; i++)
    add(
      stork,
      2.0,
      false,
      0,
      0.9 + i * 0.08,
      (t: number) => {
        const a = t * 0.11 + i * 2.1;
        return new T.Vector3(
          4 + Math.cos(a) * 40,
          34 + i * 3 + 2 * Math.sin(t * 0.2 + i),
          -20 + Math.sin(a) * 28,
        );
      },
      true,
      i * 0.3,
    );
  for (let i = 0; i < 2; i++)
    add(
      parrot,
      0.55,
      false,
      0,
      1.3,
      (t: number) => {
        const a = -t * 0.42 + i * 3.1;
        return new T.Vector3(
          -36 + Math.cos(a) * 7,
          9.5 + Math.sin(t * 0.9 + i) * 1.2,
          9 + Math.sin(a) * 5,
        );
      },
      true,
      i * 0.5,
    );
  const a = new T.Vector3(),
    b = new T.Vector3();
  return (t: number, dt: number) => {
    for (const w of walkers) {
      a.copy(w.path(t));
      b.copy(w.path(t + 0.25));
      w.root.position.copy(a);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      if (w.flying) {
        const c = w.path(t + 0.5),
          yaw2 = Math.atan2(c.x - b.x, c.z - b.z);
        let turn = yaw2 - yaw;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        w.bank = T.MathUtils.damp(w.bank, T.MathUtils.clamp(-turn * 4, -0.6, 0.6), 3, dt);
        w.root.rotation.set(
          -Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)) * 0.6,
          yaw,
          w.bank,
        );
      } else {
        const slope = Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
        w.root.rotation.set(-slope, yaw, 0);
      }
      w.mixer.update(dt);
    }
  };
}
