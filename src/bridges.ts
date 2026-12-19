import * as T from 'three';
import { bridgeZ, bridgeHeight, v } from './layout';
import { riverX } from './terrain';
import type { Fixture } from './streetLights';
import {
  Batch,
  unitPost,
  stoneChip,
  gem,
  wood,
  brass,
  iron,
  limestone,
  colors,
  lampGlass,
} from './batch';
type BoxSolid = (x: number, y: number, z: number, w: number, h: number, d: number) => void;
interface Riverside {
  scene: T.Scene;
  batch: Batch;
  surfaceMaps: ReadonlyMap<string, T.Texture>;
  fixtures: Fixture[];
  pick: (palette: string[]) => string;
  boxSolid: BoxSolid;
  solid: (geometry: T.BufferGeometry, position: T.Vector3, scale?: T.Vector3) => void;
}
export function addBridges({
  scene,
  batch,
  surfaceMaps,
  fixtures,
  pick,
  solid,
  boxSolid,
}: Riverside) {
  const bridgeStone = new T.MeshStandardMaterial({
    map: surfaceMaps.get('ashlar-color'),
    normalMap: surfaceMaps.get('ashlar-normal'),
    normalScale: new T.Vector2(0.33, 0.33),
    roughness: 0.85,
  });

  function lamp(x: number, z: number, y: number) {
    fixtures.push({ position: v(x, y + 2.74, z), intensity: 7, nightOnly: true });
    batch.box(x, y + 0.11, z, 0.55, 0.22, 0.55, limestone);
    batch.rod(v(x, y + 0.14, z), v(x, y + 2.65, z), 0.115, iron);
    for (const [h, w] of [
      [0.33, 0.29],
      [0.48, 0.19],
      [2.27, 0.23],
      [2.48, 0.35],
      [2.99, 0.54],
    ])
      batch.box(x, y + h, z, w, 0.09, w, brass, Math.PI / 4);
    batch.add(
      gem,
      v(x, y + 2.74, z),
      v(0.62, 0.88, 0.62),
      '#fff5da',
      new T.Euler(0, Math.PI / 4, 0),
      lampGlass,
    );
    for (const k of [-1, 1])
      for (const l of [-1, 1])
        batch.rod(
          v(x + k * 0.12, y + 2.49, z + l * 0.12),
          v(x + k * 0.18, y + 2.96, z + l * 0.18),
          0.031,
          iron,
        );
    batch.add(gem, v(x, y + 3.05, z), v(0.67, 0.41, 0.67), iron);
    batch.rod(v(x, y + 3.1, z), v(x, y + 3.34, z), 0.055, brass);
    solid(unitPost, v(x, y + 1.25, z), v(0.3, 2.5, 0.3));
  }
  function banner(x: number, y: number, z: number, col: string) {
    const g = new T.Shape();
    g.moveTo(-0.38, 0);
    g.lineTo(0.38, 0);
    g.lineTo(0.38, -0.84);
    g.lineTo(0, -1.12);
    g.lineTo(-0.38, -0.84);
    g.closePath();
    const m = new T.Mesh(
      new T.ShapeGeometry(g),
      new T.MeshStandardMaterial({ color: col, side: T.DoubleSide }),
    );
    m.position.set(x, y, z);
    scene.add(m);
    batch.add(gem, v(x, y - 0.43, z + 0.021), v(0.25, 0.35, 0.035), brass);
  }
  function bridge(z: number) {
    const cx = riverX(z),
      top = (t: number) => bridgeHeight(cx + t, z) + 0.05;
    // Stone arch rings carry the spandrels above the navigable channel.
    const low = (t: number) => -2.95 + 3.83 * Math.sqrt(Math.max(0, 1 - (t / 7.1) ** 2));
    const shape = new T.Shape();
    shape.moveTo(-8, -3);
    for (let i = 0; i <= 48; i++) {
      const t = -8 + i / 3;
      shape.lineTo(t, low(t));
    }
    for (let i = 48; i >= 0; i--) {
      const t = -8 + i / 3;
      shape.lineTo(t, top(t));
    }
    shape.closePath();
    const geo = new T.ExtrudeGeometry(shape, { depth: 3.85, bevelEnabled: false });
    const mesh = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        color: '#cbbda8',
        map: surfaceMaps.get('ashlar-color'),
        normalMap: surfaceMaps.get('ashlar-normal'),
        normalScale: new T.Vector2(0.42, 0.42),
        roughness: 0.87,
      }),
    );
    mesh.position.set(cx, 0, z - 1.925);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    scene.add(mesh);
    solid(geo, mesh.position);
    for (let i = 0; i < 36; i++)
      for (let j = 0; j < 7; j++) {
        const x = -8 + ((i + 0.5) * 16) / 36;
        batch.add(
          stoneChip,
          v(cx + x, top(x) + 0.045, z + (j - 3) * 0.54),
          v(0.446, 0.1, 0.53),
          pick(colors),
          new T.Euler(0, 0, (-2 * 1.4 * x) / 64),
          bridgeStone,
        );
      }
    for (const side of [-1, 1]) {
      const edge = z + side * 1.89;
      for (let j = 0; j < 31; j++) {
        const a = (Math.PI * (j + 0.5)) / 31,
          x = 7.1 * Math.cos(a),
          y = -2.95 + 3.83 * Math.sin(a),
          ang = Math.atan2(3.83 * Math.cos(a), -7.1 * Math.sin(a));
        batch.add(
          stoneChip,
          v(cx + x, y + 0.17, edge + side * 0.09),
          v(0.11 * Math.hypot(7.1 * Math.sin(a), 3.83 * Math.cos(a)), 0.39, 0.31),
          pick(colors),
          new T.Euler(0, 0, ang),
          bridgeStone,
        );
      }
      for (let j = 0; j <= 16; j++) {
        const x = j - 8,
          y = top(x);
        batch.box(cx + x, y + 0.41, edge, 0.18, 0.84, 0.23, limestone);
        if (j % 4 === 0) {
          batch.box(cx + x, y + 0.45, edge, 0.39, 0.9, 0.41, limestone);
          batch.add(gem, v(cx + x, y + 1.04, edge), v(0.36, 0.34, 0.36), brass);
        }
        if (j < 16) {
          batch.rod(
            v(cx + x, y + 0.8, edge),
            v(cx + x + 1, top(x + 1) + 0.8, edge),
            0.15,
            limestone,
          );
          boxSolid(cx + x + 0.5, y + 0.4, edge, 1, 0.84, 0.23);
        }
      }
      if (side === 1)
        for (const off of [-4, 4]) banner(cx + off, top(off) + 0.78, edge + 0.18, '#5d547e');
      for (const x of [-6, 6]) lamp(cx + x, edge, top(x));
    }
  }
  bridgeZ.forEach(bridge);
  addDock(scene, batch, boxSolid);
  return lamp;
}
function addDock(scene: T.Scene, batch: Batch, boxSolid: BoxSolid) {
  // Raised riverside landing with a curved lapstrake skiff tied to a mooring.
  const dockZ = 23,
    shore = riverX(dockZ) - 4.75;
  for (let i = 0; i < 14; i++)
    batch.box(
      shore + 0.4,
      -0.17,
      dockZ + i * 0.26,
      2.38,
      0.16,
      0.247,
      i % 3 === 0 ? '#9b7857' : wood,
    );
  boxSolid(shore + 0.4, -0.25, dockZ + 1.68, 2.38, 0.22, 3.63);
  for (const x of [shore - 0.63, shore + 1.44])
    for (const z of [dockZ, dockZ + 1.75, dockZ + 3.45]) {
      batch.rod(v(x, -2.95, z), v(x, 0.46, z), 0.19, wood);
      batch.rod(v(x, 0.34, z), v(x, 0.45, z), 0.22, brass);
    }
  const boat = new T.Group();
  boat.position.set(shore + 2.4, -1.25, dockZ + 1.7);
  boat.rotation.y = 0.22;
  scene.add(boat);
  const hull = new Batch();
  const sections = 16;
  for (const side of [-1, 1])
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < sections; i++) {
        const a = i / sections,
          b = (i + 1) / sections;
        const strip = (t: number) =>
          v(
            side * (0.035 + Math.sin(Math.PI * t) * (0.42 + j * 0.09)),
            0.12 * j + 0.27 * Math.abs(2 * t - 1) ** 3,
            (t - 0.5) * 3.9,
          );
        hull.rod(strip(a), strip(b), 0.15, j === 2 ? '#bf9864' : wood);
      }
  for (const z of [-0.92, 0, 0.82]) hull.box(0, 0.12, z, 0.9, 0.085, 0.23, '#c0a077');
  hull.finish(boat);
  const rope = new T.CatmullRomCurve3([
    v(shore + 1.44, 0.35, dockZ),
    v(shore + 1.77, -0.57, dockZ - 0.16),
    v(shore + 2, -0.77, dockZ - 0.11),
  ]);
  scene.add(
    new T.Mesh(
      new T.TubeGeometry(rope, 10, 0.026, 5, false),
      new T.MeshStandardMaterial({ color: '#c2a270' }),
    ),
  );
}
