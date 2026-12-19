// npm run dev -- --port 5400, then node making-of/reel.mjs [--proof]
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
const proof = process.argv.includes('--proof');
const fps = 60;
const shots = [
  ['Dawn', 4, [-13, 14, 48], [-6, 11, 35], [4, 10, -24], [9, 10, -25]],
  ['Mill', 3, [0.4, 1.55, 22], [2.4, 1.86, 17.6], [4, 0.32, 10], [4.8, 0.55, 9]],
  ['Cascade', 3, [-7.2, 8.7, -34], [-3.9, 10.8, -34.5], [5, 8, -44], [6, 10, -45]],
  ['Crown', 3.5, [-3, 25, -15], [6, 23, -21], [20, 24, -51], [20, 24, -51]],
  ['Lane', 3.5, [-18, 1.85, 33], [-18, 2.15, 23], [-18, 3.6, 15], [-18, 3.45, 8]],
  ['Doors', 5, [20, 14.83, -40.5], [20, 14.86, -50.3], [20, 15.35, -49], [20, 15.4, -54]],
  [
    'Throne',
    2.5,
    [19.15, 14.7, -51.1],
    [20, 14.85, -51.86],
    [20, 15.15, -54.4],
    [20, 15.08, -54.4],
  ],
  ['Aurora', 4.5, [-5, 11, 32], [-12, 15, 49], [9, 12, -23], [4, 12, -24]],
];
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--ignore-gpu-blocklist', '--disable-backgrounding-occluded-windows'],
});
const dir = 'validation/reel';
await mkdir(dir, { recursive: true });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', console.error);
  await page.goto('http://localhost:5400/?qa=1');
  await page.waitForFunction(() => window.aetheria?.camera, undefined, { timeout: 90000 });
  await page.evaluate(() => {
    const a = window.aetheria;
    a.prepareCapture();
    a.flags.gate = true;
  });
  let elapsed = 12;
  for (const [name, duration, start, end, look, target] of shots) {
    if (name === 'Lane') await page.locator('#sky').click();
    const frames = duration * fps;
    const video = proof
      ? null
      : spawn(
          'ffmpeg',
          [
            '-loglevel',
            'error',
            '-y',
            '-f',
            'image2pipe',
            '-framerate',
            String(fps),
            '-vcodec',
            'mjpeg',
            '-i',
            '-',
            '-vf',
            'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
            '-colorspace',
            'bt709',
            '-color_primaries',
            'bt709',
            '-color_trc',
            'bt709',
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            '15',
            '-threads',
            '5',
            dir + '/' + name + '.mp4',
          ],
          { stdio: ['pipe', 'ignore', 'inherit'] },
        );
    for (let i = 0; i < frames; i++) {
      const save = !proof || [0, Math.floor(frames / 2), frames - 1].includes(i);
      const data = await page.evaluate(
        ({ name, start, end, look, target, i, frames, fps, elapsed, save }) => {
          const a = window.aetheria;
          const t = i / (frames - 1),
            u = t - (0.35 * Math.sin(2 * Math.PI * t)) / (2 * Math.PI);
          const blend = (p, q) => p.map((x, j) => x + (q[j] - x) * u);
          a.camera.position.fromArray(blend(start, end));
          a.camera.lookAt(...blend(look, target));
          if (i === 0) {
            for (let j = 0; j < 90; j++)
              a.updateWorld(elapsed - (90 - j) / 30, 1 / 30, a.camera.position);
            a.render();
          }
          if (name === 'Doors' && i === fps) a.activateDoor();
          a.updateWorld(elapsed + i / fps, 1 / fps, a.camera.position);
          if (!save) return;
          a.renderer.shadowMap.needsUpdate = true;
          a.render();
          return a.renderer.domElement.toDataURL('image/jpeg', 0.96).split(',')[1];
        },
        { name, start, end, look, target, i, frames, fps, elapsed, save },
      );
      if (!save) continue;
      const bytes = Buffer.from(data, 'base64');
      if (proof) await writeFile(dir + '/' + name + i + '.jpg', bytes);
      else if (!video.stdin.write(bytes)) await once(video.stdin, 'drain');
    }
    if (video) {
      video.stdin.end();
      const [code] = await once(video, 'exit');
      if (code) throw Error('Encoder failed ' + name);
    }
    console.log(name, frames);
    elapsed += duration + 3;
  }
  if (!proof) {
    await writeFile(
      dir + '/shots.txt',
      shots.map(([name]) => "file '" + name + ".mp4'").join('\n'),
    );
    const mux = spawn(
      'ffmpeg',
      [
        '-loglevel',
        'error',
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        dir + '/shots.txt',
        '-c',
        'copy',
        '-movflags',
        '+faststart',
        'making-of/Aetheria-Reddit.mp4',
      ],
      { stdio: 'inherit' },
    );
    if ((await once(mux, 'exit'))[0]) throw Error('Mux failed');
  }
} finally {
  await browser.close();
}
