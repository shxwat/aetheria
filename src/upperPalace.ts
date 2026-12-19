import { spindle } from './joinery';
import { dressBed, bookLeather } from './furnishings';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { valleyChart } from './valleyChart';
import * as T from 'three';
import { createRandom } from './random';

type Block = (x: number, y: number, z: number, w: number, h: number, d: number) => void;
interface Workshop {
  illuminate: (x: number, y: number, z: number, intensity: number) => void;
  weave: T.Texture;
  box: (material: T.Material, ...dimensions: Parameters<Block>) => void;
  solid: Block;
  add: (geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) => void;
  oak: T.Material;
  gold: T.Material;
  stone: T.Material;
  blue: T.Material;
  velvet: T.Material;
  ivory: T.Material;
  slate: T.Material;
}

export function palaceLocation(eye: T.Vector3) {
  const x = eye.x - 20,
    z = eye.z + 51;
  if (Math.abs(x) > 5.8 || z < -4.25 || z > 7.5 || eye.y > 22.1) return;
  if (eye.y > 20.2) {
    if (z > 4.7) return 'Royal Balcony';
    if (x < -1.25) return z < 0.45 ? 'Royal Library' : 'Queen’s Chamber';
    if (z < -0.95 && x < 2.25) return 'Map Room';
    if (x > 2.25 && z < 2.4) return 'Grand Staircase';
    return 'Upper Gallery';
  }
  if (z > 5.1) return;
  return x > 2.25 && z < 2.5 ? 'Grand Staircase' : 'Hall of the Dawn';
}

/** Two flights wrap around a central spine. All measurements use the keep's local origin. */
export function buildUpperPalace({
  illuminate,
  weave,
  box,
  solid,
  add,
  oak,
  gold,
  stone,
  blue,
  velvet,
  ivory,
  slate,
}: Workshop) {
  const floor = 5.91,
    rise = 0.18,
    run = 0.3;
  const fixed = (m: T.Material, ...args: Parameters<Block>) => {
    box(m, ...args);
    solid(...args);
  };
  const rail = (x: number, y: number, z: number, width: number, depth: number) => {
    const count = Math.ceil(Math.max(width, depth) / 0.28);
    for (let i = 0; i <= count; i++) {
      const f = i / count - 0.5;
      add(spindle(0.9, 0.051), oak, x + width * f, y, z + depth * f);
      box(gold, x + width * f, y + 0.76, z + depth * f, 0.08, 0.044, 0.08);
    }
    box(oak, x, y + 0.92, z, width + 0.12, 0.105, depth + 0.12);
    solid(x, y + 0.55, z, width + 0.1, 1.1, depth + 0.1);
  };
  fixed(oak, -1.8, floor - 0.105, 0, 8.1, 0.21, 8.35);
  fixed(oak, 4.02, floor - 0.105, 3.3, 3.54, 0.21, 1.8);
  fixed(oak, 3.97, 2.94, -3.25, 3.44, 0.18, 1.7);
  fixed(oak, 3.97, 1.51, -3.25, 3.44, 2.94, 1.7);
  solid(3.1, 1.35, -2.4, 1.65, 2.7, 0.1);
  fixed(blue, 3.96, 1.5, 0, 0.14, 3, 4.8);
  fixed(blue, 4.84, 1.5, 0, 1.62, 3, 4.8);
  for (let flight = 0; flight < 2; flight++) {
    const x = flight ? 4.82 : 3.1,
      dir = flight ? 1 : -1;
    for (let i = 0; i < 16; i++) {
      const z = dir * ((i + 0.5) * run - 2.4),
        y = 0.15 + rise * (1 + i + flight * 16);
      fixed(oak, x, y - 0.095, z, 1.69, 0.19, run);
      box(velvet, x, y + 0.004, z, 1.08, 0.008, run);
      for (const sign of [-1, 1]) box(gold, x + sign * 0.49, y + 0.009, z, 0.025, 0.006, run);
      box(gold, x, y - 0.024, z - dir * 0.15, 1.58, 0.032, 0.025);
      const edge = x - 0.8;
      add(spindle(0.91, 0.056), oak, edge, y, z);
      add(
        new T.BoxGeometry(0.11, 0.095, 0.36).rotateX(-dir * Math.atan(rise / run)),
        gold,
        edge,
        y + 0.91,
        z,
      );
      solid(edge, y + 0.46, z, 0.095, 0.94, 0.3);
      if (!flight) fixed(blue, x, y * 0.5 - 0.1, z, 1.68, y - 0.18, run);
    }
  }
  // Keep both landings clear and guard the edges of the upper opening.
  rail(2.25, floor, -0.86, 0, 6.55);
  rail(3.1, floor, 2.4, 1.7, 0);
  fixed(stone, 2.22, 1.51, -3.2, 0.12, 3, 1.65);
  fixed(slate, 0, 9.07, 0, 11.7, 0.16, 8.4);
  solid(0, 13.2, 0, 15.6, 8.4, 9.7);
  fixed(stone, 0, 7.45, -4.18, 11.7, 3.1, 0.28);
  for (const side of [-1, 1]) {
    fixed(stone, side * 5.79, 7.45, 0, 0.28, 3.1, 8.4);
    fixed(stone, side * 3.45, 7.45, 4.25, 4.85, 3.1, 0.33);
    box(oak, side * 1.04, 7.32, 4.58, 0.14, 2.8, 1.2);
  }
  box(oak, 0, 8.79, 4.56, 2.14, 0.4, 1.14);
  // A continuous gallery connects the stair, three rooms and an outdoor overlook.
  fixed(stone, 0, 5.76, 5.75, 4.9, 0.3, 3.25);
  rail(0, floor, 7.32, 4.8, 0);
  for (const sign of [-1, 1]) rail(sign * 2.4, floor, 6.05, 0, 2.55);
  for (const [a, b] of [
    [-4.1, -1.12],
    [0.35, 1.48],
    [3.06, 4.08],
  ]) {
    fixed(blue, -1.25, 7.46, (a + b) / 2, 0.16, 3.1, b - a);
  }
  fixed(blue, -3.48, 7.46, 0.45, 4.46, 3.1, 0.16);
  fixed(blue, 2.13, 7.46, -2.51, 0.14, 3.1, 3.13);
  for (const x of [-0.79, 1.65]) fixed(blue, x, 7.46, -0.95, 0.94, 3.1, 0.16);
  for (const [x, z, side] of [
    [-1.25, -0.385, 1],
    [-1.25, 2.27, 1],
    [0.43, -0.95, 0],
  ]) {
    for (const dir of [-1, 1]) {
      const px = x + (side ? 0 : dir * 0.76),
        pz = z + (side ? dir * 0.76 : 0);
      box(oak, px, 7.2, pz, 0.245, 2.58, 0.245);
      for (const y of [6.1, 8.32]) box(gold, px, y, pz, 0.28, 0.08, 0.28);
    }
    box(oak, x, 8.75, z, side ? 0.24 : 1.8, 0.53, side ? 1.8 : 0.24);
    box(gold, x, 8.46, z, side ? 0.27 : 1.8, 0.055, side ? 1.8 : 0.27);
  }
  for (let i = 0; i < 9; i++) box(oak, 0, 8.93, i - 4, 11.45, 0.17, 0.13);
  for (const [x, z, w, d] of [
    [0.44, 1.52, 2.1, 4.83],
    [-3.32, -1.7, 3.25, 2.87],
    [-3.5, 2.22, 3.54, 2.93],
  ]) {
    box(velvet, x, 5.922, z, w, 0.017, d);
    for (const side of [-1, 1]) {
      box(gold, x + side * (w / 2 - 0.09), 5.934, z, 0.035, 0.01, d - 0.15);
      box(gold, x, 5.934, z + side * (d / 2 - 0.09), w - 0.15, 0.01, 0.035);
    }
  }
  // Library shelves, bound volumes and writing table.
  const random = createRandom(814);
  const leather = bookLeather();
  const covers = ['#b65435', '#49878c', '#c49a5e', '#895695', '#769057'].map(
    (color) => new T.MeshStandardMaterial({ color, map: leather, roughness: 0.62 }),
  );
  fixed(oak, -3.48, 7.27, -3.91, 4.19, 2.72, 0.25);
  fixed(oak, -5.48, 7.27, -1.67, 0.3, 2.72, 4);
  for (let i = 0; i < 7; i++) {
    const y = 6.05 + i * 0.408;
    box(oak, -3.48, y, -3.72, 4.19, 0.06, 0.56);
    box(oak, -5.31, y, -1.67, 0.56, 0.06, 4);
    if (i === 6) continue;
    let skipUntil = 0;
    for (let k = 0; k < 34; k++) {
      const h = 0.23 + 0.126 * random(),
        m = covers[Math.floor(random() * 5)];
      const w = 0.077 + random() * 0.025;
      add(
        new RoundedBoxGeometry(w, h, 0.305, 1, 0.013),
        m,
        -5.02 + k * 0.106,
        y + 0.03 + h / 2,
        -3.65 + random() * 0.035,
      );
      if (k < skipUntil) continue;
      if (k < 32 && (k + 2 * i) % 13 === 0) {
        skipUntil = k + 3;
        for (let j = 0; j < 3; j++)
          box(
            covers[(i + j) % 5],
            -5.23,
            y + 0.073 + 0.085 * j,
            -3.39 + (k + 1) * 0.106,
            0.275,
            0.08,
            0.298,
          );

        continue;
      }

      add(
        new RoundedBoxGeometry(w, h, 0.305, 1, 0.013).rotateY(Math.PI / 2),
        m,
        -5.27 + random() * 0.04,
        y + 0.03 + h / 2,
        -3.39 + k * 0.106,
      );
    }
  }
  for (const x of [-5.15, -3.34, -1.43]) box(oak, x, 7.28, -3.48, 0.085, 2.59, 0.14);
  for (const z of [-3.48, -1.59, 0.22]) box(oak, -5.065, 7.28, z, 0.14, 2.59, 0.085);
  for (const y of [6.01, 8.55]) {
    box(gold, -3.35, y, -3.405, 3.95, 0.023, 0.035);
    box(gold, -4.998, y, -1.63, 0.035, 0.023, 3.85);
  }
  function table(x: number, z: number, w: number, d: number) {
    solid(x, 6.34, z, w, 0.86, d);
    box(oak, x, 6.71, z, w, 0.115, d);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        add(spindle(0.78, 0.084), oak, x + sx * (w / 2 - 0.12), 5.91, z + sz * (d / 2 - 0.12));
      }
  }
  table(-3.42, -1.54, 1.15, 1.64);
  for (const sign of [-1, 1]) {
    add(
      new RoundedBoxGeometry(0.49, 0.043, 0.341, 2, 0.014).rotateX(-0.09 * sign),
      ivory,
      -3.42,
      6.811,
      -1.54 + sign * 0.178,
    );
    for (let i = 0; i < 12; i++)
      box(slate, -3.6 + i * 0.031, 6.84, -1.54 + sign * 0.17, 0.006, 0.003, 0.22 + random() * 0.06);
  }
  for (let i = 0; i < 3; i++)
    add(
      new RoundedBoxGeometry(0.4, 0.064, 0.27, 1, 0.01).rotateY(i * 0.19),
      covers[i],
      -3.51,
      6.806 + i * 0.065,
      -0.977,
    );
  // Four-poster bed with canopy, draped corners and two pillows.
  fixed(oak, -4.18, 6.2, 2.27, 2.55, 0.58, 1.95);
  dressBed(add, oak, gold, weave);
  // Upholstered headboard and a brass sun crest behind the pillows.
  box(oak, -5.46, 7.37, 2.27, 0.12, 1.68, 1.94);
  box(blue, -5.38, 7.41, 2.27, 0.05, 1.36, 1.72);
  for (const sign of [-1, 1]) {
    box(gold, -5.33, 7.4, 2.27 + sign * 0.87, 0.045, 1.46, 0.048);
    box(gold, -5.33, 7.4 + sign * 0.7, 2.27, 0.045, 0.045, 1.78);
    box(gold, -4.18, 8.39, 2.27 + sign, 2.67, 0.055, 0.06);
  }
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8;
    add(
      new T.BoxGeometry(0.035, 0.035, i % 2 ? 0.22 : 0.34).rotateX(-angle),
      gold,
      -5.315,
      7.53 + 0.31 * Math.sin(angle),
      2.27 + 0.31 * Math.cos(angle),
    );
  }
  add(new T.TorusGeometry(0.18, 0.024, 6, 32).rotateY(Math.PI / 2), gold, -5.3, 7.53, 2.27);
  add(new T.OctahedronGeometry(0.12), gold, -5.3, 7.53, 2.27);
  // Small shaded reading lamps. Their shades stay below the bloom threshold.
  const shade = new T.MeshStandardMaterial({
    color: '#d1b690',
    emissive: '#f6b767',
    emissiveIntensity: 0.4,
    side: T.DoubleSide,
    normalMap: weave,
    normalScale: new T.Vector2(0.26, 0.26),
  });
  for (const [x, y, z] of [
    [-3.51, 6.78, -2.1],
    [-0.55, 6.78, -3.13],
    [-4.92, 6.71, 3.65],
    [-4.92, 6.71, 0.91],
  ]) {
    illuminate(x, y + 0.43, z, 0.56);
    if (y < 6.75) {
      fixed(oak, x, 6.3, z, 0.57, 0.81, 0.51);
      box(oak, x, 6.698, z, 0.62, 0.045, 0.56);
      for (const h of [6.09, 6.32, 6.55]) {
        box(oak, x + 0.29, h, z, 0.034, 0.21, 0.47);
        add(new T.SphereGeometry(0.027, 12, 8), gold, x + 0.329, h, z);
      }
    }
    add(new T.CylinderGeometry(0.11, 0.15, 0.052, 16), gold, x, y + 0.03, z);
    add(new T.CylinderGeometry(0.033, 0.04, 0.38, 12), gold, x, y + 0.2, z);
    const pleats = new T.CylinderGeometry(0.105, 0.19, 0.24, 80, 1, true);
    const p = pleats.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const scale = (i % 81) % 2 ? 0.95 : 1;
      p.setXYZ(i, p.getX(i) * scale, p.getY(i), p.getZ(i) * scale);
    }
    pleats.computeVertexNormals();
    add(pleats, shade, x, y + 0.43, z);
    for (const [r, h] of [
      [0.105, 0.55],
      [0.19, 0.31],
    ])
      add(new T.TorusGeometry(r, 0.007, 6, 40).rotateX(Math.PI / 2), gold, x, y + h, z);
    add(new T.SphereGeometry(0.042, 8, 6), gold, x, y + 0.58, z);
  }
  // Cartographer's desk, river chart and brass armillary sphere.
  table(0.4, -2.92, 2.5, 1.15);
  box(ivory, 0.1, 6.781, -2.92, 1.54, 0.022, 0.92);
  add(new T.SphereGeometry(0.21, 24, 16), blue, 1.27, 7.13, -2.93);
  for (let i = 0; i < 3; i++)
    add(
      new T.TorusGeometry(0.32, 0.016, 6, 36).rotateY(i * 1.05).rotateX(0.36),
      gold,
      1.27,
      7.13,
      -2.93,
    );
  const map = valleyChart();
  add(new T.PlaneGeometry(2.22, 1.665), map, 0.4, 7.8, -3.963);
  add(new T.PlaneGeometry(1.36, 0.83).rotateX(-Math.PI / 2), map, 0.1, 6.798, -2.92);
  for (const sign of [-1, 1]) {
    box(gold, 0.4 + sign * 1.14, 7.8, -3.94, 0.064, 1.8, 0.08);
    box(gold, 0.4, 7.8 + sign * 0.866, -3.94, 2.34, 0.065, 0.08);
  }
  // A full-height brass ladder rests against the western bookcase.
  for (const sign of [-1, 1]) {
    add(
      new T.CylinderGeometry(0.033, 0.04, 2.63, 10).rotateZ(0.19),
      gold,
      -4.72,
      7.2,
      -2.34 + sign * 0.255,
    );
  }
  for (let i = 0; i < 8; i++)
    box(oak, -4.51 - i * 0.055, 6.16 + i * 0.288, -2.34, 0.089, 0.051, 0.56);
  solid(-4.72, 7.21, -2.34, 0.46, 2.56, 0.57);
}
