import { palaceLocation } from './upperPalace';
import { warmUpScene } from './warmup';
import * as T from 'three';
import { buildWorld } from './world';
import { Explorer, type ExplorerState } from './controller';
import { reference, validationViews, routes, tour, v, streetHeight } from './layout';
import { island } from './terrain';
import { createPost } from './post';
const el = <K extends HTMLElement>(id: string) => document.getElementById(id) as K;
const canvas = el<HTMLCanvasElement>('world'),
  panel = el<HTMLDialogElement>('panel');
async function launch() {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
    // The post-processing target already has MSAA. Only QA reads back the canvas.
    preserveDrawingBuffer: new URLSearchParams(location.search).has('qa'),
  });
  // Limit the full-resolution HDR and multisampled depth buffers on large displays.
  const resolutionLimit = () =>
    Math.min(devicePixelRatio, 1.3, Math.sqrt(1_650_000 / Math.max(1, innerWidth * innerHeight)));
  let maxRatio = resolutionLimit(),
    ratio = maxRatio;
  renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const brightness = el<HTMLInputElement>('brightness');
  const updateBrightness = () => {
    const fill =
      (brightness.valueAsNumber - Number(brightness.min)) /
      (Number(brightness.max) - Number(brightness.min));
    brightness.style.setProperty('--fill', fill * 100 + '%');
    renderer.toneMappingExposure = brightness.valueAsNumber / 100;
    el('brightnessValue').textContent = brightness.value + '%';
  };
  try {
    const saved = localStorage.getItem('aetheria.brightness');
    if (saved !== null) brightness.value = saved;
  } catch {
    /* Storage may be unavailable in private browsing. */
  }
  updateBrightness();
  brightness.oninput = updateBrightness;
  brightness.onchange = () => {
    try {
      localStorage.setItem('aetheria.brightness', brightness.value);
    } catch {
      /* Keep the session setting. */
    }
  };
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
  window.addEventListener('resize', () => {
    const quality = ratio / maxRatio;
    maxRatio = resolutionLimit();
    ratio = maxRatio * quality;
    renderer.setPixelRatio(ratio);
    resize();
  });
  camera.layers.enable(1);
  const progress = el<HTMLProgressElement>('progress');
  const world = await buildWorld(scene, (fraction) => {
    progress.value = fraction;
    el('loading').textContent = 'Opening the valley · ' + Math.round(fraction * 100) + '%';
  });
  progress.value = 0.95;
  el('loading').textContent = 'Lighting the lanterns…';
  camera.position.copy(reference.position);
  camera.lookAt(reference.target);
  await warmUpScene(renderer, scene, camera);
  const guides = {
    walk: [
      ['Walk', 'W', 'A', 'S', 'D'],
      ['Look around', 'Mouse'],
      ['Sprint', 'Shift'],
      ['Jump', 'Space'],
      ['Interact', 'E'],
      ['Return to entrance', 'R'],
    ],
    aerial: [
      ['Move', 'W', 'A', 'S', 'D'],
      ['Orbit', 'Drag'],
      ['Pan', 'Right-drag'],
      ['Zoom', 'Scroll'],
      ['Rise', 'R'],
      ['Descend', 'F'],
    ],
  };
  const guideButtons = panel.querySelectorAll<HTMLInputElement>('input[name=guide]');
  function showGuide(mode: string) {
    const active = mode === 'walk' ? 'walk' : 'aerial';
    for (const input of guideButtons) input.checked = input.value === active;
    el('movement').replaceChildren(
      ...guides[active].flatMap(([action, ...keys]) => {
        const term = document.createElement('dt'),
          binding = document.createElement('dd');
        term.textContent = action;
        for (const key of keys) {
          const cap = document.createElement('kbd');
          cap.textContent = key;
          binding.append(cap);
        }
        return [term, binding];
      }),
    );
  }
  for (const input of guideButtons) input.onchange = () => showGuide(input.value);
  function show(s: ExplorerState) {
    el('crosshair').hidden = s.mode !== 'walk' || s.paused;
    el('prompt').hidden = !s.prompt || s.paused;
    el('prompt').textContent = 'E   ·   ' + s.prompt;
    el('aerial').textContent = s.mode === 'aerial' ? 'Walk the city' : 'Aerial view';
    el('palace').hidden = s.mode !== 'aerial';
    el('takeover').hidden = s.mode !== 'tour';
    el('playtour').hidden = s.mode === 'tour';
    el('mode').textContent =
      s.mode === 'tour' ? 'Guided tour' : s.mode === 'aerial' ? 'Aerial view' : 'On foot';
    if (s.paused && !panel.open) {
      showGuide(s.mode);
      el('panelTitle').textContent = 'Journey paused';
      panel.showModal();
    }
  }
  const spawn = v(-18, 0.06, 44);
  const explorer = new Explorer(camera, canvas, {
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
  show(explorer.state);
  const walk = () => {
    explorer.walk();
    canvas.focus();
  };
  el('palace').onclick = () => {
    explorer.visitPalace();
    canvas.focus();
  };
  el('takeover').onclick = walk;
  el('playtour').onclick = () => {
    explorer.startTour();
    canvas.focus();
  };
  el('aerial').onclick = () => {
    if (explorer.mode === 'aerial') walk();
    else explorer.aerial();
  };
  const sky = el<HTMLButtonElement>('sky');

  sky.onclick = () => {
    const night = world.toggleNight();
    sky.textContent = night ? '☀  Golden hour' : '☾  Aurora night';
  };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyN' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !panel.open)
      sky.click();
  });
  el('help').onclick = () => {
    explorer.pause();
    el('panelTitle').textContent = 'Field controls';
    if (!panel.open) panel.showModal();
  };
  function resume() {
    panel.close();
    explorer.resume();
    canvas.focus();
  }
  el('resume').onclick = resume;
  panel.addEventListener('cancel', (e) => {
    e.preventDefault();
    resume();
  });
  // Keep the poster visible until the complete post-processing pipeline has drawn a frame.
  world.update(0, 0, camera.position);
  post.render();
  document.body.classList.remove('loading');
  el('arrival').hidden = true;
  el('hud').hidden = el('toolbar').hidden = false;
  for (const id of ['sky', 'aerial', 'help']) el<HTMLButtonElement>(id).disabled = false;

  let previous = performance.now(),
    time = 0;
  let lastDistrict = '';
  let slow = 0,
    fast = 0,
    avg = 16;
  const adapt = (ms: number) => {
    // Ignore background-tab gaps and avoid reallocating targets for isolated hitches.
    if (ms > 250 || ms <= 0) return;
    avg = avg * 0.95 + ms * 0.05;
    if (avg > 19) slow++;
    else slow = 0;
    if (avg < 17.6) fast++;
    else fast = 0;
    const next =
      slow > 45
        ? Math.max(Math.min(0.8, maxRatio * 0.8), ratio - 0.12)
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
    world.update(time, dt, camera.position);
    explorer.update(dt);
    {
      const p = camera.position;
      const district =
        explorer.mode === 'tour'
          ? explorer.state.shot
          : explorer.mode === 'aerial'
            ? 'Aetheria Valley'
            : p.y > 25 && p.x < -32
              ? 'The Sky Garden'
              : p.x > 36 && p.z < -27
                ? 'The Elder Grove'
                : (palaceLocation(p) ??
                  (p.z < -35 && p.x > 5
                    ? 'The Crown Court'
                    : p.z < -12 && p.x > 8
                      ? 'The High Road'
                      : Math.abs(p.x) < 8
                        ? 'Kingfisher River'
                        : p.x > 0
                          ? 'The Mill Quarter'
                          : p.z < 15 && p.z > 1
                            ? 'The Flower Market'
                            : 'Old Town'));
      if (district !== lastDistrict) {
        el('district').textContent = district;
        lastDistrict = district;
      }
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
        prepareCapture() {
          scene.userData.capture = true;
          frozen = true;
          renderer.setPixelRatio(1);
          resize();
          return world.interactions.map((i) => i.label);
        },
        activateDoor: () =>
          world.interactions.find((i) => i.label === 'Open the palace doors')?.activate(),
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
  el('loading').textContent = 'Couldn’t open the valley. Check your connection and WebGL support.';
  el('progress').hidden = true;
  el('retry').hidden = false;
  el('retry').onclick = () => location.reload();
});
