import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createRandom } from './random';

type Place = (g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) => void;

function textile(pattern: boolean) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!,
    rand = createRandom(977);
  ctx.fillStyle = pattern ? '#7c2032' : '#e0caa4';
  ctx.fillRect(0, 0, 512, 512);
  if (pattern) {
    for (let i = 0; i <= 8; i++)
      for (let j = 0; j <= 8; j++) {
        if ((i + j) % 2) continue;
        ctx.save();
        ctx.translate(i * 64, j * 64);
        ctx.strokeStyle = '#c78953';
        ctx.lineWidth = 1.5;
        for (let k = 0; k < 4; k++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(0, 4);
          ctx.bezierCurveTo(-23, 23, -5, 28, 0, 46);
          ctx.bezierCurveTo(5, 28, 23, 23, 0, 4);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 21, 3, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    for (const y of [12, 18, 31, 481, 494, 500]) {
      ctx.fillStyle = '#dda75d';
      ctx.fillRect(0, y, 512, 3);
    }
  }
  const pixels = ctx.getImageData(0, 0, 512, 512);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const shade = 0.89 + rand() * 0.2 + ((i / 4) % 2) * 0.045;
    for (let k = 0; k < 3; k++) pixels.data[i + k] *= shade;
  }
  ctx.putImageData(pixels, 0, 0);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return new T.MeshStandardMaterial({
    map,
    roughness: 0.88,
    side: T.DoubleSide,
    bumpMap: map,
    bumpScale: 0.0015,
  });
}

// Parameterised cloth panels retain their weave through every fold.
function cloth(sample: (s: number, t: number) => number[]) {
  const g = new T.PlaneGeometry(1, 1, 72, 48);
  const { position, uv } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = sample(uv.getX(i), uv.getY(i));
    position.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}
export function dressBed(add: Place, oak: T.Material, gold: T.Material, weave: T.Texture) {
  const linen = textile(false),
    brocade = textile(true);
  const damask = new T.MeshStandardMaterial({
    color: '#601b30',
    normalMap: weave,
    normalScale: new T.Vector2(0.55, 0.55),
    roughness: 0.84,
    side: T.DoubleSide,
  });
  brocade.normalMap = weave;
  brocade.normalScale.set(0.44, 0.44);
  const cx = -4.18,
    cz = 2.27;
  add(new RoundedBoxGeometry(2.5, 0.27, 1.9, 4, 0.115), linen, cx, 6.59, cz);
  add(
    cloth((s, t) => {
      const u = s * 2 - 1,
        edge = Math.max(0, Math.abs(u) - 0.71),
        foot = Math.max(0, t - 0.84);
      const folds =
        0.013 * Math.sin(23 * u + 4 * t) +
        0.01 * Math.cos(18 * t + 7 * u) +
        0.006 * Math.sin(45 * u - 6 * t);
      return [
        Math.min(t, 0.84) * 2.16 + 0.12 * Math.sin(foot * 9),
        folds -
          0.39 * (edge / 0.29) ** 1.35 -
          0.38 * (foot / 0.16) ** 1.34 +
          0.045 * Math.exp(-((t - 0.045) ** 2) / 0.002),
        Math.sign(u) * (Math.min(0.71, Math.abs(u)) * 1.28 + 0.105 * Math.sin(edge * 5)),
      ];
    }),
    brocade,
    -4.69,
    6.79,
    cz,
  );
  for (const side of [-1, 1]) {
    const pillow = new RoundedBoxGeometry(0.53, 0.29, 0.81, 6, 0.14);
    const p = pillow.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i);
      p.setY(i, p.getY(i) * (1.24 - 2 * x * x - 1.5 * z * z) + 0.012 * Math.sin(z * 44 + x * 16));
    }
    pillow.computeVertexNormals();
    pillow.rotateZ(-0.32).rotateY(side * 0.085);
    add(pillow, linen, -5.01, 6.89, cz + side * 0.438);
    for (const x of [-5.43, -2.94]) {
      const z = cz + side * 0.99;
      add(
        new T.LatheGeometry(
          [
            [0.11, 0],
            [0.12, 0.12],
            [0.078, 0.19],
            [0.065, 0.34],
            [0.098, 0.45],
            [0.055, 0.57],
            [0.044, 2.26],
            [0.11, 2.43],
            [0.09, 2.62],
          ].map(([a, b]) => new T.Vector2(a, b)),
          14,
        ),
        oak,
        x,
        5.93,
        z,
      );
      add(new T.SphereGeometry(0.102, 16, 12), gold, x, 8.655, z);
      add(
        cloth((s, t) => {
          const pleat = Math.cos(30 * s + 0.83 * Math.sin(4 * t));
          const width = 0.095 + 0.89 * (t - 0.43) ** 2;
          return [
            0.061 * pleat + 0.06,
            2.34 * t + 0.022 * pleat,
            side * (0.035 - width * (2 * s - 1)),
          ];
        }),
        damask,
        x,
        6.06,
        z,
      );
      add(new T.CylinderGeometry(0.154, 0.146, 0.081, 16), gold, x + 0.04, 7.06, z);
    }
  }
  add(new RoundedBoxGeometry(2.72, 0.15, 2.2, 3, 0.04), oak, cx, 8.5, cz);
  add(
    cloth((s, t) => [
      0.057 * Math.cos(95 * s),
      -0.14 - 0.27 * Math.sin(Math.PI * s) ** 2 + t * (0.23 + 0.27 * Math.sin(Math.PI * s) ** 2),
      2.25 * (s - 0.5),
    ]),
    brocade,
    -2.81,
    8.43,
    cz,
  );
  for (const side of [-1, 1])
    add(
      cloth((s, t) => [
        2.68 * (s - 0.5),
        -0.1 - 0.28 * Math.sin(Math.PI * s) ** 2 + t * (0.19 + 0.28 * Math.sin(Math.PI * s) ** 2),
        0.042 * Math.cos(96 * s),
      ]),
      damask,
      cx,
      8.43,
      cz + side * 1.05,
    );
}

export function bookLeather() {
  const page = document.createElement('canvas');
  page.width = 128;
  page.height = 512;
  const g = page.getContext('2d')!,
    rand = createRandom(37);
  g.fillStyle = '#dad1bd';
  g.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 5000; i++) {
    g.fillStyle = 'rgba(44,23,11,.17)';
    g.fillRect(rand() * 128, rand() * 512, 1, 2);
  }
  for (const y of [22, 34, 91, 106, 195, 359, 417, 473, 487]) {
    g.fillStyle = '#614936';
    g.fillRect(0, y, 128, 5);
    g.fillStyle = '#fff5ad';
    g.fillRect(0, y, 128, 2);
  }
  g.fillStyle = '#32211c';
  g.fillRect(9, 116, 110, 69);
  g.fillStyle = '#ffe5a8';
  g.textAlign = 'center';
  g.font = 'bold 17px Georgia';
  g.fillText('AETHERIA', 64, 147);
  g.fillText('✧', 64, 172);
  const map = new T.CanvasTexture(page);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** Continuous diamond quilting with recessed seams and compressed button sites. */
export function tuftedBack() {
  const geometry = new T.PlaneGeometry(1.245, 1.72, 80, 112);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i);
    const u = x / 0.24,
      v = (y + 0.66) / 0.25;
    const crease = Math.abs(Math.sin(Math.PI * (u + v)) * Math.sin(Math.PI * (u - v)));
    const edge = T.MathUtils.smoothstep(
      Math.min(0.6225 - Math.abs(x), 0.86 - Math.abs(y)),
      0,
      0.064,
    );
    const center = T.MathUtils.smoothstep(Math.hypot(x, y - 0.1), 0.23, 0.34);
    const dimple = (u - Math.round(u)) ** 2 + (v - Math.round(v)) ** 2;
    p.setZ(
      i,
      edge * center * (0.018 + 0.047 * Math.pow(crease, 0.42) - 0.017 * Math.exp(-dimple * 77)),
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}
