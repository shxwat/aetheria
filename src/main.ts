import * as T from 'three';
import './style.css';
import { buildWorld } from './world';
import { Explorer, type ExplorerState } from './controller';
import { reference, validationViews, routes, tour, v, streetHeight } from './layout';
import { island } from './landscape';
import { createPost } from './post';
const el = <K extends HTMLElement>(id: string) => document.getElementById(id) as K;
const canvas = el<HTMLCanvasElement>('world'),
  panel = el<HTMLDialogElement>('panel');
async function launch() {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: location.search.includes('qa'),
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.45));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 1, 0.22, 750);
  let postRef: ReturnType<typeof createPost> | undefined;
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    postRef?.resize();
  };
  resize();
  const post = (postRef = createPost(renderer, scene, camera));
  window.addEventListener('resize', resize);
  camera.layers.enable(1);
  const world = await buildWorld(
    scene,
    (p) => (el('loading').textContent = 'Opening the valley · ' + Math.round(p * 100) + '%'),
  );
  // Shadows are re-baked every third frame (the sun and nearly all casters are static), and every
  // shader is compiled up front so nothing hitches the first time it comes into view.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  el('loading').textContent = 'Lighting the lanterns…';
  camera.position.copy(reference.position);
  camera.lookAt(reference.target);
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
  let entered = false,
    explorer: Explorer;
  const enter = () => {
    entered = true;
    document.body.classList.add('entered');
    el('intro').hidden = true;
    el('hud').hidden = false;
    el('playtour').hidden = false;
  };
  function show(s: ExplorerState) {
    if (!entered && s.mode !== 'aerial') enter();
    el('crosshair').hidden = s.mode !== 'walk' || s.paused;
    el('prompt').hidden = !s.prompt || s.paused;
    el('prompt').textContent = 'E   ·   ' + s.prompt;
    el('aerial').textContent = s.mode === 'aerial' && entered ? 'Walk the city' : 'Aerial view';
    el('takeover').hidden = s.mode !== 'tour';
    el('playtour').hidden = !entered || s.mode === 'tour';
    el('mode').textContent =
      s.mode === 'tour' ? 'Guided tour' : s.mode === 'aerial' ? 'Aerial view' : 'On foot';
    if (s.paused && !panel.open) {
      el('panelTitle').textContent = 'Journey paused';
      panel.showModal();
    }
  }
  const spawn = v(-18, 0.06, 44);
  explorer = new Explorer(camera, canvas, {
    ...world,
    spawn,
    spawnTarget: v(-18, 1.65, 20),
    overview: reference,
    tour,
    onState: show,
    onTourShot(label) {
      if (label === 'The castle gate') world.flags.gate = true;
    },
    safeLanding(pos) {
      if (Math.hypot(pos.x - island.x, pos.z - island.z) < 7 && pos.y > 24)
        return v(pos.x, island.y + 0.05, pos.z);
      let nearest = spawn,
        dist = Infinity;
      for (const path of Object.values(routes))
        for (let i = 1; i < path.length; i++) {
          const [ax, az] = path[i - 1],
            [bx, bz] = path[i];
          const dx = bx - ax,
            dz = bz - az;
          const t = T.MathUtils.clamp(
            ((pos.x - ax) * dx + (pos.z - az) * dz) / (dx * dx + dz * dz || 1),
            0,
            1,
          );
          const x = ax + dx * t,
            z = az + dz * t,
            d = Math.hypot(pos.x - x, pos.z - z);
          if (d < dist) {
            dist = d;
            nearest = v(x, streetHeight(x, z) + 0.12, z);
          }
        }
      return nearest;
    },
  });
  const walk = () => {
    enter();
    explorer.walk();
    canvas.focus();
    show(explorer.state);
  };
  el('explore').onclick = walk;
  el('takeover').onclick = walk;
  for (const id of ['tour', 'playtour'])
    el(id).onclick = () => {
      enter();
      explorer.startTour();
      show(explorer.state);
      canvas.focus();
    };
  el('aerial').onclick = () => {
    if (entered && explorer.mode === 'aerial') walk();
    else {
      enter();
      explorer.aerial();
      show(explorer.state);
    }
  };
  el('help').onclick = () => {
    explorer.pause();
    el('panelTitle').textContent = 'Field controls';
    if (!panel.open) panel.showModal();
  };
  function resume() {
    panel.close();
    if (explorer.mode === 'walk') walk();
    else explorer.paused = false;
    canvas.focus();
  }
  el('resume').onclick = resume;
  panel.addEventListener('cancel', (e) => {
    e.preventDefault();
    resume();
  });
  for (const id of ['explore', 'tour', 'aerial']) el<HTMLButtonElement>(id).disabled = false;
  el('loading').hidden = true;
  let previous = performance.now(),
    time = 0,
    frames = 0;
  const maxRatio = Math.min(devicePixelRatio, 1.45),
    minRatio = Math.min(maxRatio, 0.8);
  let ratio = maxRatio,
    slow = 0,
    fast = 0,
    avg = 16;
  const adapt = (ms: number) => {
    avg = avg * 0.95 + ms * 0.05;
    if (avg > 21) slow++;
    else slow = 0;
    if (avg < 13.5) fast++;
    else fast = 0;
    const next =
      slow > 90
        ? Math.max(minRatio, ratio - 0.15)
        : fast > 240
          ? Math.min(maxRatio, ratio + 0.1)
          : ratio;
    if (next !== ratio) {
      ratio = next;
      slow = fast = 0;
      renderer.setPixelRatio(ratio);
      resize();
    }
  };
  let frozen = false,
    shadowTick = 0;
  function frame(now: number) {
    if (frozen) {
      previous = now;
      renderer.shadowMap.needsUpdate = true;
      requestAnimationFrame(frame);
      return;
    }
    adapt(now - previous);
    if (++shadowTick % 3 === 0) renderer.shadowMap.needsUpdate = true;
    const dt = Math.min(0.08, (now - previous) / 1000);
    previous = now;
    time += dt;
    world.update(time, dt);
    explorer.update(dt);
    if (entered && ++frames % 10 === 0) {
      const p = camera.position;
      el('district').textContent =
        explorer.mode === 'tour'
          ? explorer.state.shot
          : explorer.mode === 'aerial'
            ? 'Aetheria Valley'
            : p.y > 25 && p.x < -32
              ? 'The Sky Garden'
              : p.x > 36 && p.z < -27
                ? 'The Elder Grove'
                : p.z < -35 && p.x > 5
                  ? 'The Crown Court'
                  : p.z < -12 && p.x > 8
                    ? 'The High Road'
                    : Math.abs(p.x) < 8
                      ? 'Kingfisher River'
                      : p.x > 0
                        ? 'The Mill Quarter'
                        : p.z < 15 && p.z > 1
                          ? 'The Flower Market'
                          : 'Old Town';
    }
    post.render();
    requestAnimationFrame(frame);
  }
  if (new URLSearchParams(location.search).has('qa'))
    Object.assign(window, {
      aetheria: {
        explorer,
        renderer,
        camera,
        scene,
        render: post.render,
        freeze(on: boolean) {
          frozen = on;
        },
        streetHeight,
        flags: world.flags,
        validationViews,
        routes,
        tour,
        updateWorld: world.update,
        renderView(view: typeof reference) {
          camera.position.copy(view.position);
          camera.lookAt(view.target);
          post.render();
          return canvas.toDataURL('image/png');
        },
      },
    });
  requestAnimationFrame(frame);
}
launch().catch((e) => {
  console.error(e);
  el('loading').textContent = 'The valley could not open. ' + e.message;
});
