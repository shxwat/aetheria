import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The castle's west curtain and the river shader share the same outlet dimensions.
export const sluices = [
  { z: -38.5, width: 2.45 },
  { z: -45.5, width: 3.55 },
  { z: -52.5, width: 2.45 },
];
export const sill = 9.45,
  westFace = 5.1;

export function addSpillway(scene: T.Scene, maps: ReadonlyMap<string, T.Texture>) {
  const ashlar = new T.MeshStandardMaterial({
    map: maps.get('ashlar-color'),
    normalMap: maps.get('ashlar-normal'),
    normalScale: new T.Vector2(0.55, 0.55),
    roughness: 0.86,
    color: '#c2b7a0',
  });
  const trim = ashlar.clone();
  trim.color.set('#ead5ae');
  const dark = new T.MeshStandardMaterial({ color: '#111820' });
  const bronze = new T.MeshStandardMaterial({ color: '#ad8858', roughness: 0.6, metalness: 0.24 });
  const batches = new Map<T.Material, T.BufferGeometry[]>();
  // Local horizontal axis follows the river. Extrusion runs west, towards the viewer.
  function piece(g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.31, uv.getY(i) * 0.31);
    g.rotateY(-Math.PI / 2).translate(x, y, z);
    const parts = batches.get(m) ?? [];
    parts.push(g.index ? g.toNonIndexed() : g);
    batches.set(m, parts);
  }
  function block(m: T.Material, x: number, y: number, z: number, d: number, h: number, w: number) {
    const g = new T.BoxGeometry(w, h, d);
    const p = g.attributes.position,
      n = g.attributes.normal,
      uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++)
      uv.setXY(
        i,
        Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i),
        Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i),
      );
    piece(g, m, x, y, z);
  }
  const face = new T.Shape();
  face.moveTo(-57.4, -3.5);
  face.lineTo(-34.3, -3.5);
  face.lineTo(-34.3, 13);
  face.lineTo(-57.4, 13);
  face.closePath();
  for (const { z, width } of sluices) {
    const r = width / 2,
      spring = sill + 0.88;
    const hole = new T.Path();
    hole.moveTo(z - r, sill - 0.16);
    hole.lineTo(z - r, spring);
    hole.absarc(z, spring, r, Math.PI, 0, true);
    hole.lineTo(z + r, sill - 0.16);
    hole.closePath();
    face.holes.push(hole);
    block(dark, 5.76, sill + 1, z, 0.15, 3.8, width + 0.1);
    for (let i = -3; i <= 3; i++)
      block(bronze, 5.27, sill + 1, z + (i * width) / 8, 0.09, 2.8, 0.072);
    for (const h of [0.34, 0.96]) block(bronze, 5.2, sill + h, z, 0.08, 0.072, width);
    for (let i = 0; i < 15; i++) {
      const a = (i * Math.PI) / 15 + 0.005,
        b = ((i + 1) * Math.PI) / 15 - 0.005;
      const outer = r + (i === 7 ? 0.51 : 0.35);
      const ring = new T.Shape();
      ring.absarc(0, 0, outer, a, b, false);
      ring.absarc(0, 0, r, b, a, true);
      ring.closePath();
      piece(
        new T.ExtrudeGeometry(ring, { depth: i === 7 ? 0.35 : 0.25, bevelEnabled: false }),
        i === 7 ? trim : ashlar,
        westFace + 0.02,
        spring,
        z,
      );
    }
    for (const sign of [-1, 1]) {
      block(trim, 5, sill + 0.43, z + sign * (r + 0.18), 0.31, 1.05, 0.36);
      block(trim, 4.72, sill + 0.025, z + sign * (r + 0.12), 1.14, 0.46, 0.27);
    }
    block(trim, 4.76, sill - 0.26, z, 1.22, 0.27, width + 0.84);
  }
  piece(
    new T.ExtrudeGeometry(face, { depth: 1.3, bevelEnabled: false }),
    ashlar,
    westFace + 1.3,
    0,
    0,
  );
  for (const z of [-57, -55.6, -49, -42, -35]) {
    block(ashlar, 4.97, 4.75, z, 1.16, 15.8, 0.96);
    for (const y of [2.3, 8.6, 12.56]) block(trim, 4.93, y, z, 1.38, 0.21, 1.16);
  }
  block(trim, 5.74, 12.86, -45.85, 2.28, 0.33, 23.35);
  block(ashlar, 5.84, 8.79, -45.85, 1.92, 0.27, 23.15);
  for (const z of [-56.96, -34.76]) block(ashlar, 6.98, 4.78, z, 3.78, 16.4, 0.92);
  for (const [material, list] of batches) {
    const mesh = new T.Mesh(mergeGeometries(list), material);
    mesh.name = 'West curtain and sluice arches';
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}
