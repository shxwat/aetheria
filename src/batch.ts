import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { v } from './layout';
export const cube = new T.BoxGeometry(),
  stoneChip = new RoundedBoxGeometry(1, 1, 1, 1, 0.11);
export const unitPost = new T.CylinderGeometry(0.5, 0.5, 1, 8),
  gem = new T.OctahedronGeometry(0.5);
const matte = new T.MeshStandardMaterial({ roughness: 0.85 });
export const wood = '#78503b',
  brass = '#c69c54',
  iron = '#434447',
  limestone = '#d3baa0';
export const lampGlass = new T.MeshStandardMaterial({
  color: 0xffdf9b,
  emissive: 0xffb24a,
  emissiveIntensity: 2.4,
});
export const colors = ['#baa898', '#bdae9e', '#c4b3a0', '#cfbba1', '#ae9d94', '#c1b29e', '#ab9a89'];
export class Batch {
  parts = new Map<T.BufferGeometry, Map<T.Material, { matrix: T.Matrix4; color: T.Color }[]>>();
  add(
    geo: T.BufferGeometry,
    p: T.Vector3,
    s: T.Vector3,
    color: string,
    rotation: T.Euler | T.Quaternion = new T.Euler(),
    mat: T.Material = matte,
  ) {
    let mats = this.parts.get(geo);
    if (!mats) this.parts.set(geo, (mats = new Map()));
    let list = mats.get(mat);
    if (!list) mats.set(mat, (list = []));
    const q =
      rotation instanceof T.Quaternion ? rotation : new T.Quaternion().setFromEuler(rotation);
    list.push({ matrix: new T.Matrix4().compose(p, q, s), color: new T.Color(color) });
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: string, angle = 0) {
    this.add(cube, v(x, y, z), v(w, h, d), col, new T.Euler(0, angle, 0));
  }
  rod(a: T.Vector3, b: T.Vector3, r: number, color: string) {
    this.add(
      unitPost,
      a.clone().lerp(b, 0.5),
      v(r, a.distanceTo(b), r),
      color,
      new T.Quaternion().setFromUnitVectors(v(0, 1, 0), b.clone().sub(a).normalize()),
    );
  }
  finish(parent: T.Object3D) {
    for (const [geo, mats] of this.parts)
      for (const [mat, list] of mats) {
        const mesh = new T.InstancedMesh(geo, mat, list.length);
        list.forEach((part, i) => {
          mesh.setMatrixAt(i, part.matrix);
          mesh.setColorAt(i, part.color);
        });
        mesh.castShadow = geo !== stoneChip;
        mesh.receiveShadow = true;
        parent.add(mesh);
      }
  }
}
