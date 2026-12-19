import * as T from 'three';
export const TAU = Math.PI * 2,
  V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export class Surface {
  p: number[] = [];
  c: number[] = [];
  tri(a: T.Vector3, b: T.Vector3, c: T.Vector3, color: T.Color) {
    this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 0; i < 3; i++) this.c.push(color.r, color.g, color.b);
  }
  quad(a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3, col: T.Color) {
    this.tri(a, b, c, col);
    this.tri(a, c, d, col);
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  tube(a: T.Vector3, b: T.Vector3, r0: number, r1: number, n: number, color: T.Color) {
    const axis = b.clone().sub(a).normalize();
    const u = axis
        .clone()
        .cross(Math.abs(axis.y) > 0.85 ? V(1, 0, 0) : V(0, 1, 0))
        .normalize(),
      v = axis.clone().cross(u);
    const pt = (p: T.Vector3, r: number, i: number) =>
      p
        .clone()
        .addScaledVector(u, Math.cos((i * TAU) / n) * r)
        .addScaledVector(v, Math.sin((i * TAU) / n) * r);
    for (let i = 0; i < n; i++)
      this.quad(pt(a, r0, i), pt(a, r0, i + 1), pt(b, r1, i + 1), pt(b, r1, i), color);
  }
  blob(
    center: T.Vector3,
    rx: number,
    ry: number,
    rz: number,
    col: T.Color,
    rand: () => number,
    n = 9,
    rows = 5,
    jitter = 0.23,
  ) {
    const rings: T.Vector3[][] = [];
    for (let j = 0; j <= rows; j++) {
      const phi = (Math.PI * j) / rows,
        ring = [];
      for (let i = 0; i < n; i++) {
        const r = 1 + (rand() - 0.5) * jitter,
          ang = (TAU * (i + (j % 2) * 0.26)) / n;
        ring.push(
          V(
            center.x + r * rx * Math.sin(phi) * Math.cos(ang),
            center.y + ry * Math.cos(phi) + (j && j < rows ? (rand() - 0.5) * ry * jitter : 0),
            center.z + r * rz * Math.sin(phi) * Math.sin(ang),
          ),
        );
      }
      rings.push(ring);
    }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n;
        const color = col.clone().multiplyScalar(0.85 + 0.2 * rand() + 0.13 * (1 - j / rows));
        this.quad(rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i], color);
      }
  }
}
export const C = (v: T.ColorRepresentation) => new T.Color(v);
export const surfaceMat = () =>
  new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: T.DoubleSide });
