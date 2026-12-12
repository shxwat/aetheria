import * as T from 'three';

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const tau = 2 * Math.PI,
  up = v(0, 1, 0);
type Random = () => number;
function seeded(seed: number): Random {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Rings follow the bent branch so bark grain runs from root to twig.
class TreeMesh {
  positions: number[] = [];
  normals: number[] = [];
  uvs: number[] = [];
  indices: number[] = [];
  colors: number[] = [];
  vertex(p: T.Vector3, n: T.Vector3, u: number, vv: number, c: number, g = c, b = c) {
    this.positions.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    this.uvs.push(u, vv);
    this.colors.push(c, g, b);
  }
  branch(points: T.Vector3[], radii: number[], sides: number, seed: number) {
    const base = this.positions.length / 3,
      ridges = Array.from({ length: sides }, (_, i) => 0.94 + 0.12 * Math.sin(i * 2.3 + seed));
    let distance = 0,
      ref = v(Math.cos(seed), 0, Math.sin(seed));
    points.forEach((p, j) => {
      if (j) distance += p.distanceTo(points[j - 1]);
      const axis = points[Math.min(j + 1, points.length - 1)]
        .clone()
        .sub(points[Math.max(j - 1, 0)])
        .normalize();
      if (Math.abs(ref.dot(axis)) > 0.97) ref = v(0, 0, 1);
      const x = new T.Vector3().crossVectors(axis, ref).normalize(),
        y = new T.Vector3().crossVectors(axis, x);
      for (let i = 0; i <= sides; i++) {
        const a = (i * tau) / sides,
          r = radii[j] * ridges[i % sides],
          n = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a));
        const q = p.clone().addScaledVector(n, r);
        this.vertex(
          q,
          n,
          (i / sides) * (radii[0] > 0.18 ? 1 : 0.62),
          distance / (radii[0] > 0.18 ? 1.55 : 0.88) + seed * 0.1,
          0.9,
        );
        if (j && i) {
          const k = base + j * (sides + 1) + i;
          this.indices.push(k - sides - 2, k - sides - 1, k, k - sides - 2, k, k - 1);
        }
      }
    });
  }
  // A bowed, three-dimensional branch spray, attached at the bottom stem of its texture.
  spray(
    base: T.Vector3,
    axis: T.Vector3,
    width: number,
    right: T.Vector3,
    normal: T.Vector3,
    kind: number,
    value: number,
    flip: boolean,
    variant: number,
  ) {
    const start = this.positions.length / 3,
      speciesX = (kind % 2) * 0.5;
    const patch = Math.floor(variant * 16),
      patchX = patch % 4,
      patchY = Math.floor(patch / 4);
    const inset = 0.0039,
      tile = 0.1172;
    const u0 = speciesX + patchX / 8 + inset,
      v0 = 1 - (kind < 2 ? 0 : 0.5) - (patchY + 1) / 8 + inset;
    const forward = axis.clone().normalize(),
      bend = new T.Vector3().crossVectors(right, forward).normalize();
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 3; i++) {
        const t = j / 2,
          s = i - 1,
          edge = Math.abs(s);
        const p = base
          .clone()
          .addScaledVector(axis, t)
          .addScaledVector(right, s * width * 0.5)
          .addScaledVector(bend, width * (0.2 * (1 - edge) * Math.sin(Math.PI * t) - 0.12 * t * t));
        const n = normal
          .clone()
          .addScaledVector(right, s * 0.36)
          .addScaledVector(up, 0.19 * t)
          .normalize();
        const u = flip ? 1 - i / 2 : i / 2;
        this.vertex(
          p,
          n,
          u0 + tile * u,
          v0 + tile * t,
          kind === 2 ? value * 1.55 : value,
          value * (kind === 2 ? 0.86 : 1),
          value * (kind === 2 ? 1.22 : 0.96),
        );
        if (i && j) {
          const k = start + j * 3 + i;
          this.indices.push(k - 4, k - 3, k, k - 4, k, k - 1);
        }
      }
  }
  build() {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uvs, 2));
    geo.setIndex(this.indices);
    geo.computeBoundingSphere();
    return geo;
  }
}

export function treeGeometry(kind: number, far = false) {
  const seed = seeded(3817 + kind * 139),
    wood = new TreeMesh(),
    foliage = new TreeMesh();
  function twig(points: T.Vector3[], widths: number[], n: number) {
    wood.branch(points, widths, far ? Math.min(n, 5) : n, seed() * 6);
  }
  function spray(
    origin: T.Vector3,
    a: number,
    elevation: number,
    length: number,
    width: number,
    twist: number,
    shade: number,
  ) {
    const axis = v(
      Math.cos(a) * Math.cos(elevation),
      Math.sin(elevation),
      Math.sin(a) * Math.cos(elevation),
    ).multiplyScalar(length);
    const right = v(-Math.sin(a), 0, Math.cos(a)).applyAxisAngle(axis.clone().normalize(), twist);
    const normal = v(Math.cos(a) * 0.58, 0.73 + 0.32 * elevation, Math.sin(a) * 0.58).normalize();
    foliage.spray(origin, axis, width, right, normal, kind, shade, seed() < 0.5, seed());
  }
  if (kind === 3) {
    twig(
      [
        v(0, -0.08, 0),
        v(0.02, 1.5, -0.03),
        v(-0.07, 3.4, 0.04),
        v(0.02, 5.3, 0),
        v(0.08, 6.6, 0.02),
      ],
      [0.23, 0.15, 0.1, 0.055, 0.014],
      9,
    );
    const levels = far ? 10 : 15;
    for (let j = 0; j < levels; j++) {
      const q = j / (levels - 1),
        h = 0.6 + q * 5.35,
        n = Math.round((far ? 6 : 8) - 3 * q),
        radius = (1 - q) ** 0.7 * 1.18 + 0.19;
      for (let i = 0; i < n; i++) {
        const a = (i * tau) / n + j * 1.94 + 0.18 * seed(),
          l = radius * (0.82 + 0.29 * seed());
        const start = v(0.035, h, 0),
          end = v(Math.cos(a) * l * 0.57, h - 0.22 * l, Math.sin(a) * l * 0.57);
        if (!far) twig([start, end], [0.037 * (1 - q) + 0.012, 0.012], 4);
        spray(
          start,
          a,
          -0.22 + q * 0.53 + (seed() - 0.5) * 0.36,
          l * 1.32,
          l * 0.82,
          (seed() - 0.5) * 0.54,
          0.7 + 0.28 * q + 0.16 * seed(),
        );
      }
    }
    spray(v(0.07, 5.9, 0), 0.3, 1.49, 0.84, 0.39, 0.1, 1);
  } else {
    const barkRadius = kind === 2 ? 0.32 : 0.39,
      lean = kind === 2 ? 0.26 : 0.14;
    const trunk = [
      v(0, -0.1, 0),
      v(-lean * 0.53, 0.7, 0.08),
      v(lean * 0.29, 1.46, -0.07),
      v(lean, 2.1, -0.06),
      v(0.18, 3.0, 0.11),
      v(-0.18, 3.94, 0.12),
      v(0.03, 4.82, 0.01),
    ];
    twig(
      trunk,
      [barkRadius * 1.43, barkRadius, barkRadius * 0.84, 0.23, 0.16, 0.092, 0.025],
      far ? 6 : 12,
    );
    if (!far)
      for (let i = 0; i < 7; i++) {
        const a = (tau * i) / 7 + seed() * 0.24,
          d = 0.58 + seed() * 0.64;
        twig(
          [
            v(0, 0.49, 0),
            v(d * 0.36 * Math.cos(a), 0.14, d * 0.36 * Math.sin(a)),
            v(d * Math.cos(a), -0.05, d * Math.sin(a)),
          ],
          [0.17, 0.14, 0.023],
          6,
        );
      }
    const limbCount = far ? 14 : 22;
    for (let i = 0; i < limbCount; i++) {
      const q = i / (limbCount - 1),
        h = 1.52 + q * 2.77,
        a = i * 2.39996 + 0.27 * seed(),
        r = (0.5 + 1.34 * Math.sin(0.25 + Math.PI * (1 - q) * 0.47)) * (1 + 0.27 * seed());
      const root = v(lean * (1 - q), h, 0.07 * Math.sin(h)),
        rise = 0.6 + seed() * 0.76;
      const point = (f: number, y: number, offset = 0) =>
        v(Math.cos(a + offset) * r * f, y, Math.sin(a + offset) * r * f);
      const elbow = point(0.43, h + 0.43 * rise, 0.14),
        fork = point(0.73, h + rise, -0.08),
        end = point(1, h + rise + 0.17 + seed() * 0.3, 0.04);
      twig([root, elbow, fork, end], [0.102 * (1 - q * 0.6), 0.077, 0.051, 0.017], far ? 5 : 7);
      const sideCount = far ? 8 : 17;
      for (let j = 0; j < sideCount; j++) {
        const t = (j + 0.5) / sideCount,
          direction = a + (t - 0.5) * 1.9 + (seed() - 0.5) * 0.42;
        const mount = elbow.clone().lerp(end, t);
        const len = (far ? 0.68 : 0.17) + seed() * (far ? 0.24 : 0.1),
          elev = seed() * 0.78 - 0.17;
        const twigOffset = far ? 0.09 : 0.055;
        const base = mount
          .clone()
          .add(
            v(
              Math.cos(direction) * twigOffset,
              (far ? 0.04 : 0.02) + seed() * (far ? 0.08 : 0.06),
              Math.sin(direction) * twigOffset,
            ),
          );
        if (!far) twig([mount, base], [0.022, 0.008], 4);
        const shade = 0.66 + 0.17 * q + 0.27 * seed();
        const leafCount = far ? 4 : 9;
        for (let leaf = 0; leaf < leafCount; leaf++) {
          const a2 = direction + (leaf * tau) / leafCount + (seed() - 0.5) * 0.34;
          const origin = base
            .clone()
            .add(
              v(Math.cos(a2) * len * 0.18, (seed() - 0.5) * len * 0.55, Math.sin(a2) * len * 0.18),
            );
          const size = len * (kind === 2 ? 1.22 : 1.12) * (0.82 + seed() * 0.34);
          spray(
            origin,
            a2,
            elev + (seed() - 0.5) * 0.62,
            size,
            size * (0.58 + seed() * 0.22),
            (seed() - 0.5) * 1.6,
            shade,
          );
        }
      }
    }
  }
  return { wood: wood.build(), foliage: foliage.build() };
}

export function botanicalMaterials(wind: { value: number }) {
  const loader = new T.TextureLoader();
  const bark = loader.load(import.meta.env.BASE_URL + 'scenery/bark-brown.jpg');
  bark.wrapS = bark.wrapT = T.RepeatWrapping;
  bark.colorSpace = T.SRGBColorSpace;
  bark.anisotropy = 4;
  const atlas = loader.load(import.meta.env.BASE_URL + 'scenery/botanical-cards.webp');
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.anisotropy = 8;
  const distanceAtlas = loader.load(import.meta.env.BASE_URL + 'scenery/botanical-clumps.webp');
  distanceAtlas.colorSpace = T.SRGBColorSpace;
  distanceAtlas.anisotropy = 8;
  const wood = new T.MeshStandardMaterial({
    map: bark,
    bumpMap: bark,
    bumpScale: 0.032,
    roughness: 1,
    vertexColors: true,
  });
  const leafMaterial = (map: T.Texture, alphaTest: number) => {
    const material = new T.MeshStandardMaterial({
      map,
      side: T.DoubleSide,
      vertexColors: true,
      alphaTest,
      alphaToCoverage: true,
      roughness: 0.91,
      metalness: 0,
    });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.gustTime = wind;
      shader.vertexShader = 'uniform float gustTime;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      float phase=0.;
      #ifdef USE_INSTANCING
        phase=instanceMatrix[3].x*.47+instanceMatrix[3].z*.22;
      #endif
      float tip=fract(uv.y*2.); float sway=sin(gustTime*1.4+phase+position.x*.38+position.y*.61);
      transformed.xz+=vec2(.028,.014)*sway*max(0.,position.y-1.)*(.45+tip*.55);
      transformed.y+=sin(gustTime*2.2+phase+position.z*1.62)*.025*tip;`,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
      normal *= faceDirection;`,
      );
    };
    return material;
  };
  const foliage = leafMaterial(atlas, 0.19),
    farFoliage = leafMaterial(distanceAtlas, 0.28);
  return { wood, foliage, farFoliage };
}
