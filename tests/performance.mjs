// Compare the same camera paths at a fixed resolution without adaptive scaling.
import { chromium } from '@playwright/test';
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: Number(process.env.DPR ?? 1),
  });
  await page.goto('http://localhost:5400/?qa=1');
  await page.waitForFunction(() => window.aetheria?.camera, undefined, { timeout: 120000 });
  console.table(
    await page.evaluate(async () => {
      const a = window.aetheria;
      a.freeze(true);
      const next = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const results = [];
      for (const [view, x, y, z, tx, ty, tz] of [
        ['valley', 0, 12, 42, 12, 9, -23],
        ['street', -20, 2, 23, -20, 3, 0],
        ['hall', 20, 14.8, -47, 20, 15, -54],
      ]) {
        const times = [];
        let last = await next();
        for (let i = 0; i < 80; i++) {
          a.camera.position.set(x + Math.sin(i * 0.035) * 1.3, y, z - i * 0.015);
          a.camera.lookAt(tx, ty, tz);
          a.updateWorld(i / 60, 1 / 60, a.camera.position);
          a.renderer.shadowMap.needsUpdate = i % 3 === 0;
          a.render();
          const now = await next();
          if (i >= 20) times.push(now - last);
          last = now;
        }
        times.sort((a, b) => a - b);
        results.push({
          view,
          ratio: a.renderer.getPixelRatio(),
          fps: Math.round((times.length * 1000) / times.reduce((a, b) => a + b)),
          median: times[30].toFixed(1),
          p95: times[56].toFixed(1),
        });
      }
      return results;
    }),
  );
} finally {
  await browser.close();
}
