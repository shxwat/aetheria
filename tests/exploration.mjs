// Run against a local Vite server: node tests/exploration.mjs http://localhost:5400
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('../', import.meta.url));
const url = new URL(process.argv[2] || 'http://localhost:5400');
url.searchParams.set('qa', '1');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const output = path.resolve(root, 'validation', stamp);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  headless: true,
  args: [
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    '--disable-backgrounding-occluded-windows',
  ],
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
});
page.setDefaultTimeout(60000);
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('pageerror', (e) => errors.push(e.message));
const results = {};
try {
  // Simulate one missing required model, then exercise the actual retry path.
  await page.route('**/sparrow-glide.glb', (route) => route.abort(), { times: 1 });
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.locator('#retry').waitFor({ state: 'visible' });
  assert.ok(await page.locator('#poster').evaluate((img) => img.naturalWidth > 0));
  assert.ok(await page.locator('#toolbar').isHidden());
  errors.length = 0;
  await Promise.all([page.waitForEvent('domcontentloaded'), page.locator('#retry').click()]);

  await page.waitForFunction(
    () => window.aetheria?.explorer || !document.querySelector('#retry').hidden,
    undefined,
    { timeout: 150000 },
  );
  assert.ok(await page.locator('#retry').isHidden(), errors.join('\n') || 'World failed to load');
  assert.ok(await page.locator('#toolbar').isVisible());
  const poster = await page.evaluate(() => {
    const a = window.aetheria;
    const saved = a.camera.position.clone(),
      orientation = a.camera.quaternion.clone();
    a.camera.position.copy(a.validationViews.reference.position);
    a.camera.lookAt(a.validationViews.reference.target);
    a.render();
    const data = a.renderer.domElement.toDataURL('image/webp', 0.82).split(',')[1];
    a.camera.position.copy(saved);
    a.camera.quaternion.copy(orientation);
    return data;
  });
  await writeFile(path.join(output, 'valley.webp'), Buffer.from(poster, 'base64'));
  await page.waitForFunction(() => window.aetheria.scene.fog.density < 0.002);
  await page.screenshot({ path: path.join(output, 'golden.png') });
  const spillwayDay = await page.evaluate(() => {
    const a = window.aetheria;
    const saved = a.camera.position.clone(),
      rotation = a.camera.quaternion.clone();
    a.camera.position.set(-4, 11, -34);
    a.camera.lookAt(5, 10, -44);
    a.render();
    const image = a.renderer.domElement.toDataURL().split(',')[1];
    a.camera.position.copy(saved);
    a.camera.quaternion.copy(rotation);
    return image;
  });
  await writeFile(path.join(output, 'outlets-day.png'), Buffer.from(spillwayDay, 'base64'));
  await page.locator('#help').click();
  await page.locator('#brightness').fill('65');
  assert.equal(await page.evaluate(() => window.aetheria.renderer.toneMappingExposure), 0.65);
  await page.locator('#brightness').fill('92');
  await page.keyboard.press('v');
  assert.equal(await page.evaluate(() => window.aetheria.explorer.mode), 'aerial');
  await page.keyboard.press('Escape');
  await page.waitForFunction(
    () => !document.querySelector('#panel').open && !window.aetheria.explorer.state.paused,
  );
  await page.keyboard.press('n');
  await page.waitForFunction(() => window.aetheria.scene.fog.density > 0.0035);
  await page.screenshot({ path: path.join(output, 'aurora.png') });
  // Capture water at grazing angles with the real post-processing and reflection passes.
  for (const [name, eye, target] of [
    ['river', [1, 1.6, 21], [3, -0.8, 10]],
    ['outlets', [-4, 11, -34], [5, 10, -44]],
    ['west-detail', [1.5, 10.6, -36.1], [5, 10.3, -39.1]],
    ['west', [-13, 8, -45], [5, 9, -45]],
    ['falls', [-4, 2, -30], [5, 4, -44]],
    ['pool', [-20.4, 1.72, 8], [-22.3, 0.8, 7.4]],
  ]) {
    const png = await page.evaluate(
      ({ eye, target }) => {
        const a = window.aetheria;
        const position = a.camera.position.clone(),
          rotation = a.camera.quaternion.clone();
        a.camera.position.fromArray(eye);
        a.camera.lookAt(...target);
        a.render();
        const result = a.renderer.domElement.toDataURL().split(',')[1];
        a.camera.position.copy(position);
        a.camera.quaternion.copy(rotation);
        return result;
      },
      { eye, target },
    );
    await writeFile(path.join(output, name + '.png'), Buffer.from(png, 'base64'));
  }
  const keys = await page.evaluate(() => Object.keys(window.aetheria.validationViews));
  assert.equal(keys.length, 7);
  for (const key of keys) {
    const img = await page.evaluate((key) => {
      const a = window.aetheria;
      const savedPosition = a.camera.position.clone(),
        savedRotation = a.camera.quaternion.clone();
      const view = a.validationViews[key];
      a.camera.position.copy(view.position);
      a.camera.lookAt(view.target);
      a.camera.updateMatrixWorld(true);
      a.render();
      const image = a.renderer.domElement.toDataURL('image/png').split(',')[1];
      a.camera.position.copy(savedPosition);
      a.camera.quaternion.copy(savedRotation);
      return image;
    }, key);
    await writeFile(path.join(output, key + '.png'), Buffer.from(img, 'base64'));
  }
  console.log('Captured seven views in', output);
  const routes = await page.evaluate(() => window.aetheria.routes);
  const feet = () => page.evaluate(() => window.aetheria.explorer.feet.toArray());
  const mode = () => page.evaluate(() => window.aetheria.explorer.mode);
  const advance = (seconds) =>
    page.evaluate((duration) => {
      const { explorer } = window.aetheria;
      for (let i = 0; i < Math.ceil(duration * 90); i++) explorer.update(1 / 90);
    }, seconds);
  // Use actual DOM keyboard and mouse listeners, with fixed simulation steps
  // so test duration and movement are independent of the host GPU.
  const walkTo = async ([x, z]) => {
    const result = await page.evaluate(
      ({ x, z }) => {
        const { explorer: e, camera } = window.aetheria;
        const key = (type, code) =>
          window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
        const step = (n) => {
          for (let i = 0; i < n; i++) e.update(1 / 90);
        };
        key('keyup', 'KeyW');
        step(45);
        const steer = () => {
          const a = e.feet;
          const desired = Math.atan2(-(x - a.x), -(z - a.z));
          const dir = camera.getWorldDirection(a.clone());
          const yaw = Math.atan2(-dir.x, -dir.z);
          const difference = Math.atan2(Math.sin(desired - yaw), Math.cos(desired - yaw));
          window.dispatchEvent(
            new MouseEvent('mousemove', {
              movementX: Math.round(-difference / 0.00225),
              bubbles: true,
            }),
          );
        };
        steer();
        step(45);
        key('keydown', 'KeyW');
        let frames = 0;
        for (; frames < 2400; frames++) {
          if (Math.hypot(e.feet.x - x, e.feet.z - z) < 0.23) break;
          if (frames > 0 && frames % 24 === 0) steer();
          e.update(1 / 90);
        }
        key('keyup', 'KeyW');
        step(50);
        return {
          feet: e.feet.toArray(),
          distance: Math.hypot(e.feet.x - x, e.feet.z - z),
          frames,
          mode: e.mode,
          paused: e.paused,
          locked: !!document.pointerLockElement,
        };
      },
      { x, z },
    );
    assert.ok(result.distance < 0.8, `Cannot reach ${x},${z}: ${JSON.stringify(result)}`);
  };
  const interact = async (pattern) => {
    const prompt = await page.evaluate(() => window.aetheria.explorer.state.prompt);
    assert.match(prompt, pattern, `unexpected interaction: ${prompt}`);
    await page.keyboard.press('e');
    await advance(0.15);
    return prompt;
  };
  await page.locator('#aerial').click();
  await page.waitForFunction(
    () => window.aetheria.explorer.mode === 'walk' && !!document.pointerLockElement,
  );
  await advance(2);
  await page.waitForFunction(() =>
    window.aetheria.scene.children.some((o) => o.isPointLight && o.intensity > 5),
  );
  await page.screenshot({ path: path.join(output, 'street.png') });
  let p = await feet();
  await page.keyboard.down('Space');
  await advance(0.14);
  await page.keyboard.up('Space');
  assert.ok((await feet())[1] > p[1] + 0.28, 'Jump must raise the player');
  await advance(1);
  for (const point of routes.A.slice(1)) {
    await walkTo(point);
    if (point[1] === 9) await interact(/fireflies|lantern/i);
  }
  results.A = { end: await feet(), interaction: await interact(/fountain|ripple/i) };
  for (const point of routes.B.slice(1)) await walkTo(point);
  results.B = { end: await feet() };
  console.log('Verified entrance, fountain, bridge and mill');
  for (const point of routes.C.slice(1)) {
    await walkTo(point);
    if (point[1] === -34) {
      await interact(/gate/i);
      await page.waitForTimeout(2100);
    }
  }
  results.C = { end: await feet() };
  // Fixed-step walking can outrun the real-time light pool. Wait for both sconces.
  await page.waitForFunction(
    () =>
      window.aetheria.scene.children.filter(
        (o) => o.isPointLight && Math.abs(o.position.z + 45.36) < 0.01 && o.intensity > 1.6,
      ).length === 2,
  );
  await page.screenshot({ path: path.join(output, 'doors.png') });
  await interact(/palace doors/i);
  await page.waitForFunction(() => window.aetheria.explorer.config.dynamicColliders().length === 0);
  await walkTo([20, -47.4]);
  await page.waitForFunction(
    () => document.querySelector('#district').textContent === 'Hall of the Dawn',
  );
  await page.screenshot({ path: path.join(output, 'hall.png') });
  await page.keyboard.press('n');
  await page.waitForFunction(() => window.aetheria.scene.fog.density < 0.002);
  await page.screenshot({ path: path.join(output, 'palace-day.png') });
  await page.keyboard.press('n');
  await page.waitForFunction(() => window.aetheria.scene.fog.density > 0.0035);
  await walkTo([20, -51.35]);
  await page.waitForFunction(() =>
    window.aetheria.scene.children.some(
      (o) => o.isPointLight && Math.abs(o.position.z + 53.2) < 0.01 && o.intensity > 2.8,
    ),
  );
  await page.screenshot({ path: path.join(output, 'throne.png') });
  const stairRoute = [
    [20, -47.8],
    [23.1, -47.8],
    [23.1, -54.25],
    [24.82, -54.25],
    [24.82, -47.8],
    [20.4, -47.8],
  ];
  for (const point of stairRoute) {
    await walkTo(point);
    if (point[0] === 23.1 && point[1] === -54.25)
      assert.ok(Math.abs((await feet())[1] - 16.03) < 0.1);
  }
  assert.ok((await feet())[1] > 18.8, 'Reached upper landing');
  const visit = async (name, x, z) => {
    await walkTo([20.4, z]);
    await walkTo([x, z]);
    await page.waitForTimeout(850);
    await page.screenshot({ path: path.join(output, name + '.png') });
    await walkTo([20.4, z]);
  };
  await visit('bedroom', 17.87, -48.73);
  await visit('library', 17.87, -51.24);
  await walkTo([20.4, -52.68]);
  await page.waitForTimeout(850);
  await page.screenshot({ path: path.join(output, 'map.png') });
  await walkTo([20, -44.9]);
  await page.screenshot({ path: path.join(output, 'balcony.png') });
  for (const point of stairRoute.reverse()) await walkTo(point);
  assert.ok((await feet())[1] < 13.4, 'Descended to throne room');
  console.log('Verified both flights, upper rooms and balcony');
  await walkTo([20, -43]);
  console.log('Walked into the throne room and back through the doors');
  for (const point of routes.D.slice(1)) {
    await walkTo(point);
    if (point[0] === 43) await interact(/tree|ancient|awaken|energy/i);
  }
  await interact(/portal|island|cross|travel/i);
  p = await feet();
  assert.ok(
    Math.hypot(p[0] + 43, p[2] + 21) < 7 && p[1] > 20,
    'Portal must move player to floating island',
  );
  results.D = { end: p };
  await page.keyboard.press('v');
  assert.equal(await mode(), 'aerial');
  await advance(2);
  const before = await page.evaluate(() => window.aetheria.camera.position.toArray());
  await page.keyboard.down('w');
  await page.keyboard.down('r');
  await advance(1.1);
  await page.keyboard.up('w');
  await page.keyboard.up('r');
  const after = await page.evaluate(() => window.aetheria.camera.position.toArray());
  assert.ok(Math.hypot(...after.map((v, i) => v - before[i])) > 4);
  await page.keyboard.press('v');
  await advance(2);
  assert.equal(await mode(), 'walk');
  const returned = await feet();
  assert.ok(Math.hypot(p[0] - returned[0], p[2] - returned[2]) < 0.2);
  await page.keyboard.down('w');
  await advance(0.35);
  await page.keyboard.up('w');
  const moved = await feet();
  assert.ok(Math.hypot(returned[0] - moved[0], returned[2] - moved[2]) > 0.45);
  results.E = { saved: p, returned, moved };
  await page.keyboard.press('r');
  await advance(0.5);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.aetheria.explorer.paused);
  await page.locator('#resume').click();
  await page.keyboard.press('v');
  await page.locator('#playtour').click();
  await advance(2);
  assert.equal(await mode(), 'tour');
  const shots = await page.evaluate(() => {
    const { explorer: e } = window.aetheria;
    const names = new Set();
    let maxSpeed = 0,
      last;
    for (let t = 0; t < e.tourDuration; t += 0.05) {
      const sample = e.sampleTour(t / e.tourDuration);
      if (
        !sample.position.toArray().every(Number.isFinite) ||
        !sample.target.toArray().every(Number.isFinite)
      )
        throw Error('Non-finite tour frame');
      if (last) maxSpeed = Math.max(maxSpeed, sample.position.distanceTo(last) / 0.05);
      last = sample.position;
      names.add(sample.label);
      e.update(0.05);
    }
    e.update(0.1);
    return { names: [...names], maxSpeed, endMode: e.mode, duration: e.tourDuration };
  });
  assert.equal(shots.endMode, 'aerial');
  assert.ok(shots.names.length >= 10 && shots.maxSpeed < 45, JSON.stringify(shots));
  await page.locator('#playtour').click();
  await advance(4);
  await page.keyboard.press('v');
  await advance(2);
  assert.equal(await mode(), 'walk');
  results.F = shots;
  const flags = await page.evaluate(() => window.aetheria.flags);
  assert.ok(
    flags.ripples >= 1 && flags.gate && flags.tree && flags.portal >= 1 && flags.fireflies >= 1,
  );
  results.interactions = flags;
  assert.deepEqual(errors, []);
  await writeFile(
    path.join(output, 'routes.json'),
    JSON.stringify({ routes: results, errors }, null, 2),
  );
  console.log(JSON.stringify({ output, results }, null, 2));
} finally {
  await browser.close();
}
