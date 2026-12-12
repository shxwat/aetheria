import * as T from 'three';

/** Batched crossed cutouts for high-detail leaves and flowers. */
export class PlantCards {
  private positions: number[] = [];
  private uvs: number[] = [];
  private indices: number[] = [];

  add(base: T.Vector3, width: number, height: number, yaw: number, variant: number, planes = 2) {
    const col = variant % 2,
      row = Math.floor(variant / 2),
      pad = 0.024;
    const u0 = col * 0.5 + pad,
      u1 = (col + 1) * 0.5 - pad,
      v0 = (1 - row) * 0.5 + pad,
      v1 = (2 - row) * 0.5 - pad;
    for (let k = 0; k < planes; k++) {
      const angle = yaw + (k * Math.PI) / 2,
        right = new T.Vector3(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(width * 0.5),
        bl = base.clone().sub(right),
        br = base.clone().add(right),
        tl = bl.clone().add(new T.Vector3(0, height, 0)),
        tr = br.clone().add(new T.Vector3(0, height, 0)),
        n = this.positions.length / 3;
      this.positions.push(bl.x, bl.y, bl.z, br.x, br.y, br.z, tr.x, tr.y, tr.z, tl.x, tl.y, tl.z);
      this.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
      this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }

  finish(parent: T.Object3D, material: T.Material) {
    if (!this.positions.length) return;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(this.uvs, 2));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, material);
    mesh.name = 'Photographic crossed botanical cards';
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    return mesh;
  }
}

export function plantCardMaterial(map: T.Texture) {
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  return new T.MeshStandardMaterial({
    map,
    side: T.DoubleSide,
    alphaTest: 0.16,
    alphaToCoverage: true,
    roughness: 0.96,
    metalness: 0,
  });
}
