import { Vector3 } from 'three';
import { groundHeight, riverX } from './terrain';
export type XZ = [number, number];
export const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
export const treeSite = { x: 44, z: -44 },
  portalSite = { x: 48, z: -51 };
export const bridgeZ = [32, 6, -10];
export function bridgeHeight(x: number, z: number) {
  const u = Math.min(1, Math.abs(x - riverX(z)) / 8);
  return 1.4 * (1 - u * u);
}
export function streetHeight(x: number, z: number) {
  const bridge = bridgeZ.find((b) => Math.abs(b - z) <= 1.95 && Math.abs(x - riverX(b)) <= 8);
  return bridge === undefined ? groundHeight(x, z) : bridgeHeight(x, bridge);
}
export const routes: Record<'A' | 'B' | 'C' | 'D', XZ[]> = {
  A: [
    [-18, 44],
    [-18, 32],
    [-18, 19],
    [-18, 9],
    [-20, 8],
  ],
  B: [
    [-20, 8],
    [-18, 6],
    [-9, 6],
    [9, 6],
    [15, 6],
    [15, 15],
    [13, 16],
  ],
  C: [
    [13, 16],
    [15, 15],
    [15, 6],
    [16, -8],
    [20, -12],
    [20, -23],
    [20, -34],
    [20, -38],
    [20, -43],
  ],
  D: [
    [20, -43],
    [20, -40],
    [31, -40],
    [37, -40],
    [41, -41],
    [43, -42],
    [46, -45],
    [48, -49],
  ],
};
export const roads: { p: XZ[]; w: number }[] = [
  {
    p: [
      [-18, 47],
      [-18, -21],
    ],
    w: 3.7,
  },
  {
    p: [
      [-32, 33],
      [-32, -21],
    ],
    w: 2.8,
  },
  ...[32, 19, 6, -10, -21].map((z) => ({
    p: [
      [-33, z],
      [-18, z],
    ] as XZ[],
    w: 3,
  })),
  ...bridgeZ.map((z) => ({
    p: [
      [-18, z],
      [16, z],
    ] as XZ[],
    w: 3.3,
  })),
  {
    p: [
      [15, 32],
      [15, 15],
      [15, 6],
      [16, -8],
      [20, -12],
      [20, -34],
      [20, -45],
    ],
    w: 3.6,
  },
  {
    p: [
      [27, 32],
      [27, -9],
      [16, -9],
    ],
    w: 2.7,
  },
  ...[32, 19, 6].map((z) => ({
    p: [
      [15, z],
      [27, z],
    ] as XZ[],
    w: 2.8,
  })),
  {
    p: [
      [20, -40],
      [37, -40],
      [43, -41],
      [46, -45],
      [48, -51],
    ],
    w: 2.5,
  },
  {
    p: [
      [14, -35],
      [13, -54],
      [27, -54],
      [28, -40],
    ],
    w: 2.1,
  },
  {
    p: [
      [-9, 32],
      [-7, 21],
      [-7, 12],
      [-9, 6],
      [-10, -11],
    ],
    w: 2.1,
  },
  {
    p: [
      [10, 6],
      [10, 0],
      [7, -2],
      [riverX(6) + 0.7, 4],
      [riverX(6) + 0.7, 8],
    ],
    w: 1.6,
  },
];
export interface Building {
  model: string;
  x: number;
  z: number;
  rot: number;
  s: number;
  w: number;
  d: number;
  h: number;
}
export const buildings: Building[] = [];
function place(
  model: string,
  x: number,
  z: number,
  rot: number,
  s: number,
  w: number,
  d: number,
  h: number,
) {
  buildings.push({ model, x, z, rot, s, w, d, h });
}
let n = 0;
function cottage(x: number, z: number, rot: number, s = 1) {
  place('cottage' + ((n++ % 3) + 1), x, z, rot, s, 6, 5, 6.4);
}
for (const z of [39, 25.5, 13, -1.9, -16]) {
  cottage(-23.2, z, Math.PI / 2, 0.83 + (n % 4) * 0.035);
  cottage(-36.5, z, Math.PI / 2, 0.94);
  if (z !== 13) cottage(-12.4, z, -Math.PI / 2, 0.8);
}
for (const z of [25, 12.3, -1.8]) {
  cottage(21, z, Math.PI / 2, 0.85);
  cottage(32, z, -Math.PI / 2, 1);
}
cottage(-27, 38, Math.PI, 0.92);
cottage(-29, -26, 0, 0.95);
cottage(-20, -26, 0.15, 0.88);
place('clocktower', -24, -4, 0, 1.15, 3.4, 3.4, 12);
place('mill', 9.3, 16, Math.PI, 0.9, 7, 6, 7);
place('windmill', 38, 5, -0.3, 1, 4, 4, 9);
place('greenhouse', 31, -16, 0.2, 1, 7, 5, 6);
place('keep', 20, -51, 0, 1.15, 14, 9, 15);
for (const [x, z, s] of [
  [11, -51, 1],
  [29, -51, 0.95],
  [14, -59.3, 1.2],
  [25, -60.4, 1.82],
  [9, -45, 0.72],
  [31, -45, 0.72],
  [19, -63, 2.35],
  [9, -61, 1.45],
  [31, -61.5, 1.6],
  [13.5, -67, 1.9],
  [26, -67, 2.05],
])
  place('spire', x, z, 0, s, 4.8, 4.8, 17);
export const stalls: XZ[] = [
  [-25, 4],
  [-29, 7.2],
  [-25, 10.9],
  [-27, 15],
];
export function distSeg(x: number, z: number, a: XZ, b: XZ) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)),
  );
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
export function reserved(x: number, z: number, m = 0) {
  return (
    (x > 7 - m && x < 33 + m && z < -33 + m && z > -60 - m) ||
    (x > -33 - m && x < -16 + m && z > 2 - m && z < 17 + m) ||
    roads.some((r) => r.p.some((p, i) => i > 0 && distSeg(x, z, r.p[i - 1], p) < r.w / 2 + m)) ||
    buildings.some((b) => Math.hypot(x - b.x, z - b.z) < Math.max(b.w, b.d) * b.s * 0.63 + m)
  );
}
export const reference = { position: v(-11, 13.8, 49), target: v(3, 10, -23) };
function view(x: number, z: number, tx: number, ty: number, tz: number) {
  return { position: v(x, streetHeight(x, z) + 1.64, z), target: v(tx, ty, tz) };
}
export const validationViews = {
  reference,
  entrance: view(-18, 43, -18, 2, 23),
  oldtown: view(-18, 23, -22, 2.8, 12),
  market: view(-17, 9, -25, 1.9, 6),
  bridge: view(riverX(6) - 3.1, 6, 11, 2.9, 13),
  courtyard: view(20, -40, 20, 23, -51),
  forest: view(39, -40, 44, 17, -44),
};
export const tour: { position: Vector3; target: Vector3; label: string }[] = [];
function shot(label: string, p: Vector3, t: Vector3) {
  tour.push({ label, position: p, target: t });
}
shot('The valley', reference.position, reference.target);
shot('Crown of Aetheria', v(1, 27, -14), v(20, 23, -51));
shot('Old Town', v(-14, 15, -10), v(-23, 4, 8));
shot('The roof gardens', v(-18, 9, 9), v(-18, 6, 24));
shot('Lantern Lane', v(-18, 4, 31), v(-18, 2, 23));
function street(label: string, x: number, z: number, tx: number, tz: number, dy = 1.65) {
  shot(label, v(x, streetHeight(x, z) + 1.65, z), v(tx, streetHeight(tx, tz) + dy, tz));
}
street('Lantern Lane', -18, 34, -18, 18);
street('Lantern Lane', -18, 22, -18, 9);
street('The flower market', -18.7, 10, -22, 7);
street('Kingfisher Bridge', -16, 6, -2, 6);
street('Kingfisher Bridge', -8, 6, 4, 6);
street('Kingfisher Bridge', 4, 6, 12, 8);
street('The watermill', 14.8, 8, 10, 16);
street('The watermill', 15, 13, 9, 16);
street('The high road', 15.5, 5, 18, -10);
street('The high road', 16, -8, 20, -19);
street('The high road', 20, -17, 20, -30);
street('The castle gate', 20, -29, 20, -39, 4);
street('The castle gate', 20, -37, 20, -48, 6);
street('The crown court', 20, -42, 21, -52, 8);
street('Valley overlook', 24, -41, 7, 0);
street('Valley overlook', 26, -38, 0, 17);
