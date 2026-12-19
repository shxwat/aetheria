import * as T from 'three';

/** Compile shaders and upload both LOD levels before handing control to the player. */
export async function warmUpScene(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
) {
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  try {
    await renderer.compileAsync(scene, camera);
  } catch {
    renderer.compile(scene, camera);
  }
  {
    // Upload every mesh, LOD level and texture to the GPU once, off-screen, so nothing uploads mid-walk.
    const warm = new T.WebGLRenderTarget(64, 64),
      restore: (() => void)[] = [];
    scene.traverse((o) => {
      if ((o as T.Mesh).isMesh && o.frustumCulled) {
        o.frustumCulled = false;
        restore.push(() => {
          o.frustumCulled = true;
        });
      }
      if (o instanceof T.LOD) {
        const auto = o.autoUpdate;
        o.autoUpdate = false;
        o.levels.forEach((l) => {
          const vis = l.object.visible;
          l.object.visible = true;
          restore.push(() => {
            l.object.visible = vis;
          });
        });
        restore.push(() => {
          o.autoUpdate = auto;
        });
      }
    });
    renderer.setRenderTarget(warm);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    restore.forEach((f) => f());
    warm.dispose();
    renderer.shadowMap.needsUpdate = true;
  }
}
