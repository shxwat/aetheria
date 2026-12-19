import * as T from 'three';
import { stalls, v } from './layout';
import { groundHeight } from './terrain';
import { unitPost, type Batch } from './batch';
export function addMarketProduce(batch: Batch) {
  // Market produce: crates of vegetables and fruit, grain sacks and baskets in front of every stall.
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
      batch.add(ball, v(x, gy + 0.3, z), v(0.5, 0.62, 0.45), '#cdb48a', new T.Euler(0, si + e, 0));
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
