/// <reference types="vite/client" />
import * as T from 'three';
import { addTerrain, addMountains, outerRidge, cragMaterial } from './geology';
import { buildWater } from './water';
import { treeGeometry, botanicalMaterials } from './botany';
import { PlantCards, plantCardMaterial } from './plantCards';
import { goldenSky, sunLight, mistBanks } from './sky';
import { createBirds } from './birds';

type Point = { x: number; z: number };
type CreatureAssets = {
  flyingBird: T.Group;
  perchedBird: T.Group;
  butterfly: T.Group;
  butterflyClips: T.AnimationClip[];
};
type Options = {
  isReserved?: (x: number, z: number, margin: number) => boolean;
  tree?: Point;
  portal?: Point;
  creatures?: CreatureAssets;
};
type Obstacle = Point & { r: number };
const TAU = Math.PI * 2,
  V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const smooth = (a: number, b: number, x: number) => T.MathUtils.smoothstep(x, a, b);
function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export const riverX = (z: number) => 2.25 * Math.sin(z * 0.077) + 0.9 * Math.sin(z * 0.145 + 0.5);
export const island = { x: -43, z: -21, y: 27, r: 8 };
export function islandHeight(x: number, z: number) {
  return Math.hypot(x - island.x, z - island.z) <= 7.7 ? island.y : -Infinity;
}
export function groundHeight(x: number, z: number) {
  const river = Math.abs(x - riverX(z));
  const hill =
    13 *
    smooth(4.7, 8, x) *
    (1 - smooth(50, 73, x)) *
    smooth(12, 34, -z) *
    (1 - smooth(61, 80, -z));
  const meadow =
    smooth(56, 87, Math.max(Math.abs(x), Math.abs(z))) *
    (1.5 +
      0.8 * Math.sin(x * 0.14) +
      1.4 * Math.cos(z * 0.08) +
      0.7 * Math.sin(x * 0.11 + z * 0.15));
  const ridge = outerRidge(x, z);
  return ridge + hill + meadow - 3 * (1 - smooth(2.8, 4.8, river));
}

class Surface {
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
const C = (v: T.ColorRepresentation) => new T.Color(v);
const surfaceMat = () =>
  new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: T.DoubleSide });
function batch(
  geo: T.BufferGeometry,
  material: T.Material,
  transforms: T.Matrix4[],
  scene: T.Object3D,
  shadows = false,
) {
  if (!transforms.length) return;
  const o = new T.InstancedMesh(geo, material, transforms.length);
  transforms.forEach((m, i) => o.setMatrixAt(i, m));
  o.castShadow = shadows;
  o.receiveShadow = true;
  o.computeBoundingSphere();
  scene.add(o);
  return o;
}
function matrix(x: number, y: number, z: number, s: number, angle: number, stretch = 1) {
  return new T.Matrix4().compose(
    V(x, y, z),
    new T.Quaternion().setFromAxisAngle(V(0, 1, 0), angle),
    V(s, s * stretch, s),
  );
}

function terrain(scene: T.Scene) {
  addTerrain(scene, groundHeight, riverX);
}
function mountains(scene: T.Scene) {
  addMountains(scene);
}
let skyClock = (_t: number) => {};
function skydome(scene: T.Scene) {
  skyClock = goldenSky(scene);
  const hemi = new T.HemisphereLight('#f6dcd6', '#6f8f4c', 1.55);
  scene.add(hemi);
  const sun = new T.DirectionalLight('#ffcf94', 3.1);
  sun.position.copy(sunLight);
  sun.castShadow = true;
  sun.shadow.mapSize.set(3072, 3072);
  Object.assign(sun.shadow.camera, {
    left: -66,
    right: 66,
    top: 66,
    bottom: -66,
    near: 0.1,
    far: 230,
  });
  sun.shadow.normalBias = 0.035;
  sun.shadow.bias = 0.00025;
  sun.shadow.radius = 1.6;
  scene.add(sun);
  // Soft rose bounce from the viewer's side keeps street-facing walls painted, never black.
  const fill = new T.DirectionalLight('#ffd6c4', 0.75);
  fill.position.set(-40, 30, 70);
  scene.add(fill);
}

function sprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.28, 'rgba(255,255,255,.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return new T.CanvasTexture(c);
}
function floatingRock(
  scene: T.Scene,
  x: number,
  y: number,
  z: number,
  rad: number,
  seed: number,
  walkable = false,
) {
  const s = new Surface(),
    r = random(seed),
    n = 36,
    levels = [0, -0.08, -0.27, -0.48, -0.68, -0.9, -1.1, -1.42],
    width = [1, 0.99, 0.9, 0.75, 0.66, 0.44, 0.23, 0.025],
    rings: T.Vector3[][] = [];
  const ribs = Array.from({ length: n }, () => 0.92 + r() * 0.16);
  for (let j = 0; j < levels.length; j++) {
    const row: T.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      const an = (TAU * i) / n,
        rr = rad * ribs[i] * width[j] * (1 + (r() - 0.5) * 0.1);
      row.push(
        V(
          x + Math.cos(an) * rr + rad * j * j * 0.0017,
          y + rad * (levels[j] + (j ? (r() - 0.5) * 0.15 : 0)),
          z + Math.sin(an) * rr,
        ),
      );
    }
    rings.push(row);
  }
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n;
    s.tri(V(x, y, z), rings[0][k], rings[0][i], C('#809d51').multiplyScalar(0.88 + 0.16 * r()));
    for (let j = 1; j < levels.length; j++) {
      const co = C(
        j === 1
          ? '#677d42'
          : ['#746e63', '#767064', '#7f7c70', '#656558', '#8f8b79'][Math.floor(r() * 5)],
      );
      s.quad(rings[j - 1][i], rings[j - 1][k], rings[j][k], rings[j][i], co);
    }
    if (i % 3 === 0) {
      const a = rings[1][i],
        b = a.clone().add(V(0.16, -rad * (0.2 + 0.42 * r()), 0.05));
      s.tube(a, b, rad * 0.12, rad * 0.014, 6, C('#777266'));
      const mid = a.clone().lerp(b, 0.45);
      s.blob(mid, rad * 0.12, rad * 0.11, rad * 0.12, C('#6b8745'), r, 6, 3);
    }
  }
  const crag = s.geometry();
  const ob = new T.Mesh(crag, cragMaterial(crag));
  ob.castShadow = true;
  ob.receiveShadow = true;
  scene.add(ob);
  const acc = new Surface(),
    wood = C('#8b6744'),
    stone = C('#d0bea2'),
    roof = C('#528f91'),
    gold = C('#e7bb64');
  // An open octagonal belvedere, accessible between the columns.
  const cx = x + rad * 0.09,
    cz = z - rad * 0.2,
    scale = walkable ? 1 : (0.52 * rad) / 5;
  const pt = (a: number, h: number, r: number) =>
    V(cx + Math.cos(a) * r * scale, y + h * scale, cz + Math.sin(a) * r * scale);
  for (let i = 0; i < 8; i++) {
    const a = (TAU * i) / 8,
      b = (TAU * (i + 1)) / 8;
    acc.tube(pt(a, 0, 1.65), pt(a, 2.5, 1.65), 0.11 * scale, 0.095 * scale, 8, stone);
    acc.tube(pt(a, 0.08, 1.65), pt(a, 0.2, 1.65), 0.17 * scale, 0.16 * scale, 8, stone);
    acc.tube(pt(a, 2.42, 1.65), pt(b, 2.42, 1.65), 0.095 * scale, 0.095 * scale, 6, wood);
    acc.quad(pt(a, 2.39, 1.97), pt(b, 2.39, 1.97), pt(b, 2.85, 1.35), pt(a, 2.85, 1.35), roof);
    acc.tri(
      pt(a, 2.85, 1.35),
      pt(b, 2.85, 1.35),
      pt(0, 4.35, 0),
      roof.clone().multiplyScalar(0.8 + 0.22 * r()),
    );
  }
  acc.tube(pt(0, 4.23, 0), pt(0, 4.86, 0), 0.07 * scale, 0.012 * scale, 6, gold);
  scene.add(new T.Mesh(acc.geometry(), surfaceMat()));
}
function airship(scale: number, seed: number) {
  const g = new T.Group(),
    s = new Surface(),
    r = random(seed),
    n = 24,
    panels = 20;
  const envelope = (t: number, a: number) => {
    const rad = Math.sin(Math.PI * t) ** 0.68;
    return V((t - 0.5) * 6.8, 2 + 0.97 * rad * Math.sin(a), 1.04 * rad * Math.cos(a));
  };
  const linen = ['#cfa975', '#dbb780', '#e3c496', '#e8cea0', '#d9b887'];
  for (let i = 0; i < panels; i++)
    for (let j = 0; j < n; j++) {
      const t = i / panels,
        u = (i + 1) / panels,
        a = (TAU * j) / n,
        b = (TAU * (j + 1)) / n;
      const color = C(linen[(Math.floor(j / 3) + Math.floor(i / 5)) % 5]);
      s.quad(envelope(t, a), envelope(u, a), envelope(u, b), envelope(t, b), color);
      if (i % 4 === 0 && i > 0)
        s.tube(envelope(t, a), envelope(t, b), 0.035, 0.035, 4, C('#785c44'));
    }
  const hull = (t: number, side: number, h: number) =>
    V(
      (t - 0.5) * 4.1,
      -0.57 + h * 0.47 + 0.19 * (2 * t - 1) ** 2,
      Math.sin(t * Math.PI) ** 0.7 * side * (0.17 + h * 0.28),
    );
  for (let i = 0; i < 10; i++)
    for (const side of [-1, 1]) {
      const t = i / 10,
        u = (i + 1) / 10;
      s.quad(
        hull(t, side, 0),
        hull(u, side, 0),
        hull(u, side, 1),
        hull(t, side, 1),
        C(i % 3 === 0 ? '#865635' : '#70492f'),
      );
      s.tube(hull(t, side, 1), hull(u, side, 1), 0.055, 0.055, 5, C('#ba8d54'));
      if (i % 3 === 1) {
        s.tube(
          hull(t, side, 1),
          envelope(t, side > 0 ? -0.6 : 3.75),
          0.016,
          0.016,
          4,
          C('#594d45'),
        );
      }
    }
  for (const sign of [-1, 1]) {
    s.tri(
      V(-2.63, 2, sign * 0.45),
      V(-3.62, 2.27, sign * 1.25),
      V(-2.0, 2.12, sign * 0.69),
      C('#bd7953'),
    );
    s.tri(V(-2.75, 2.5, 0), V(-3.4, 3.35, 0.02), V(-1.98, 2.8, 0), C('#e4ae71'));
  }
  s.blob(V(0.1, 0.05, 0), 0.6, 0.28, 0.36, C('#ac7341'), r, 7, 4);
  const ob = new T.Mesh(s.geometry(), surfaceMat());
  g.add(ob);
  g.scale.setScalar(scale);
  return g;
}

function portalArch(scene: T.Scene, x: number, y: number, z: number) {
  const group = new T.Group();
  group.position.set(x, y, z);
  scene.add(group);
  const s = new Surface(),
    stone = C('#a6a298'),
    brass = C('#b39c66');
  const at = (a: number, r: number, d: number) => V(r * Math.cos(a), 1.05 + r * Math.sin(a), d);
  for (let i = 0; i < 15; i++) {
    const a = (Math.PI * i) / 15 + 0.012,
      b = (Math.PI * (i + 1)) / 15 - 0.012,
      outer = 1.59 + (i === 7 ? 0.12 : 0),
      inner = 1.25;
    for (const d of [-0.24, 0.24])
      s.quad(
        at(a, inner, d),
        at(a, outer, d),
        at(b, outer, d),
        at(b, inner, d),
        i % 3 === 0 ? stone.clone().multiplyScalar(0.82) : stone,
      );
    s.quad(at(a, outer, -0.24), at(a, outer, 0.24), at(b, outer, 0.24), at(b, outer, -0.24), stone);
    s.quad(at(a, inner, -0.24), at(a, inner, 0.24), at(b, inner, 0.24), at(b, inner, -0.24), brass);
  }
  for (const sign of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const a = V(1.43 * sign, i * 0.27, 0),
        b = V(1.43 * sign, (i + 1) * 0.27 - 0.01, 0);
      s.tube(a, b, i === 0 ? 0.36 : 0.26, i === 0 ? 0.32 : 0.26, 8, stone);
    }
  const stonework = new T.Mesh(s.geometry(), surfaceMat());
  stonework.castShadow = true;
  group.add(stonework);
  const shape = new T.Shape();
  shape.moveTo(-1.25, 0);
  shape.lineTo(1.25, 0);
  shape.lineTo(1.25, 1.05);
  shape.absarc(0, 1.05, 1.25, 0, Math.PI, false);
  shape.lineTo(-1.25, 0);
  const mat = new T.ShaderMaterial({
    uniforms: { clock: { value: 0 }, strength: { value: 0.5 } },
    vertexShader: `varying vec2 U;void main(){U=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float clock,strength;varying vec2 U;void main(){vec2 p=U-vec2(0.,1.1);float ang=atan(p.y,p.x),rr=length(p);
    float w=.5+.5*cos(32.*rr+sin(4.*ang-clock)*.8-clock*2.1);
    vec3 col=mix(vec3(.09,.55,.52),vec3(.74,.87,.57),pow(w,7.));float a=.12+.21*w+pow(smoothstep(.75,1.3,rr),2.)*.35;
    gl_FragColor=vec4(col,a*strength);
    #include <colorspace_fragment>
    }`,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  group.add(new T.Mesh(new T.ShapeGeometry(shape), mat));
  return { group, mat };
}
export function createLandscape(scene: T.Scene, opts: Options = {}) {
  skydome(scene);
  mountains(scene);
  terrain(scene);
  const updateWater = buildWater(scene, { riverX, groundHeight, island }),
    rand = random(761),
    obstacles: Obstacle[] = [];
  const updateMist = mistBanks(scene, [
    [14, 12, -62, 26],
    [30, 10, -60, 20],
    [2, 6, -50, 18],
    [-60, 14, -150, 70],
    [40, 12, -150, 80],
    [120, 10, -90, 60],
    [-120, 12, -80, 60],
    [8.5, 3, -42, 9],
  ]);
  floatingRock(scene, island.x, island.y, island.z, island.r, 79, true);
  floatingRock(scene, 58, 30, -84, 6.2, 80);
  floatingRock(scene, -66, 22, -96, 4.3, 95);
  const wind = { value: 0 },
    treeMats = botanicalMaterials(wind);
  const treeModels = [0, 1, 2, 3].map((kind) => ({
    near: treeGeometry(kind),
    far: treeGeometry(kind, true),
  }));
  const geo = treeModels.map((m) => m.near.wood),
    canopy = treeModels.map((m) => m.near.foliage);
  const farCanopy = treeModels.map((m) => m.far.foliage);

  const trees: T.Matrix4[][] = [[], [], [], []];
  const treePt = opts.tree || { x: 44, z: -44 },
    portalPt = opts.portal || { x: 48, z: -51 };
  const canPlant = (x: number, z: number, margin: number) => {
    if (
      Math.abs(x - riverX(z)) < 4.75 + margin ||
      Math.hypot(x - treePt.x, z - treePt.z) < 3 + margin ||
      Math.hypot(x - portalPt.x, z - portalPt.z) < 2 + margin
    )
      return false;
    return !opts.isReserved?.(x, z, margin);
  };
  function plantTree(
    x: number,
    z: number,
    s: number,
    k: number,
    y = groundHeight(x, z),
    solid = true,
  ) {
    trees[k].push(matrix(x, y, z, s, rand() * TAU, 0.91 + rand() * 0.19));
    if (solid) obstacles.push({ x, z, r: (k === 3 ? 0.18 : 0.34) * s });
  }
  // Groves are clustered around clearings and riverside copses. Streets keep generous clearance.
  for (let i = 0; i < 610; i++) {
    const x = rand() * 144 - 72,
      z = rand() * 148 - 84;
    const outside = Math.abs(x) > 41 || z < -60 || z > 46;
    const forest = x > 35 && z < -32 && z > -59;
    if (!outside && !forest && rand() < 0.56) continue;
    const k = forest
      ? rand() < 0.28
        ? 2
        : rand() < 0.64
          ? 0
          : 1
      : outside
        ? rand() < 0.31
          ? 3
          : rand() < 0.47
            ? 2
            : rand() < 0.75
              ? 0
              : 1
        : rand() < 0.34
          ? 2
          : rand() < 0.48
            ? 3
            : rand() < 0.76
              ? 0
              : 1;
    const s = outside ? 0.92 + rand() * 0.72 : 0.74 + rand() * 0.6;
    if (canPlant(x, z, 1.65 * s)) plantTree(x, z, s, k);
  }
  // Hero blossom trees frame the main valley view and line the river.
  for (const [x, z, s] of [
    [-29, 46, 2.1],
    [-28, 20, 1.5],
    [6, -6, 1.4],
    [30, -30, 1.7],
    [12, -28, 1.6],
    [-6, -22, 1.6],
    [34, 22, 1.5],
    [-40, 30, 1.9],
    [24, 40, 1.8],
    [-10, -34, 1.7],
    [38, -22, 1.6],
  ])
    if (canPlant(x, z, 0.9)) plantTree(x, z, s, 2);
  for (let i = 0; i < 40; i++) {
    const an = rand() * TAU,
      r = 4.7 + rand() * 1.85;
    if (i % 4 === 0)
      plantTree(
        island.x + Math.cos(an) * r,
        island.z + Math.sin(an) * r,
        0.32 + rand() * 0.29,
        i % 3,
        island.y,
        false,
      );
  }
  for (const [x, z, y, rad] of [
    [58, -84, 30, 6.2],
    [-66, -96, 22, 4.3],
  ])
    for (let i = 0; i < 8; i++) {
      const an = i * 2.4;
      plantTree(
        x + Math.cos(an) * rad * 0.68,
        z + Math.sin(an) * rad * 0.68,
        0.34 + rand() * 0.31,
        i % 4,
        y,
        false,
      );
    }
  // Photographic wildflower clumps keep visible meadow plants natural at close range.
  const meadowCards = new PlantCards();
  for (let i = 0; i < 1900; i++) {
    const x = rand() * 102 - 52,
      z = rand() * 115 - 63;
    if (!canPlant(x, z, 0.25)) continue;
    for (let j = 0; j < 2; j++) {
      const xx = x + (rand() - 0.5) * 1.0,
        zz = z + (rand() - 0.5) * 1.0;
      if (canPlant(xx, zz, 0.16))
        meadowCards.add(
          V(xx, groundHeight(xx, zz) + 0.065, zz),
          0.32 + rand() * 0.19,
          0.52 + rand() * 0.25,
          rand() * TAU,
          Math.floor(rand() * 4),
        );
    }
  }
  const leafLODs: T.LOD[] = [];
  for (let i = 0; i < 4; i++) {
    // Small spatial batches permit frustum culling and cheaper distant foliage.
    const bins = new Map<string, T.Matrix4[]>();
    for (const m of trees[i]) {
      const b = Math.floor(m.elements[12] / 32) + ',' + Math.floor(m.elements[14] / 32);
      if (!bins.has(b)) bins.set(b, []);
      bins.get(b)!.push(m);
    }
    const coarse = farCanopy[i];
    for (const ms of bins.values()) {
      const center = V();
      for (const m of ms) center.add(V(m.elements[12], m.elements[13], m.elements[14]));
      center.multiplyScalar(1 / ms.length);
      for (const m of ms) {
        m.elements[12] -= center.x;
        m.elements[13] -= center.y;
        m.elements[14] -= center.z;
      }
      const lod = new T.LOD();
      lod.position.copy(center);
      const near = batch(canopy[i], treeMats.foliage, ms, lod, true)!,
        far = batch(coarse, treeMats.farFoliage, ms, lod, false)!;
      const wood = batch(geo[i], treeMats.wood, ms, lod, true)!;
      wood.renderOrder = 0;
      lod.addLevel(near, 0);
      lod.addLevel(far, 50, 0.1);
      far.userData.detail = true;
      scene.add(lod);
      leafLODs.push(lod);
    }
  }
  const meadowAtlas = new T.TextureLoader().load(
    import.meta.env.BASE_URL + 'scenery/meadow-flower-atlas.png',
  );
  const meadowFlowers = meadowCards.finish(scene, plantCardMaterial(meadowAtlas));
  if (meadowFlowers) meadowFlowers.renderOrder = 1;
  const rocks = new Surface(),
    grass = new Surface();
  for (let i = 0; i < 360; i++) {
    const z = rand() * 164 - 88,
      side = rand() < 0.5 ? -1 : 1,
      x = riverX(z) + side * (3.4 + rand() * 1.7);
    if (opts.isReserved?.(x, z, 0.25)) continue;
    const rr = 0.15 + rand() ** 2 * 0.85,
      y = groundHeight(x, z) + 0.08;
    rocks.blob(
      V(x, y, z),
      rr,
      0.62 * rr,
      0.8 * rr,
      C(['#898975', '#777d69', '#9b957a'][i % 3]),
      rand,
      7,
      4,
      0.48,
    );
    if (y > -1.25 && i % 3 === 0) obstacles.push({ x, z, r: rr * 0.7 });
  }
  for (let i = 0; i < 620; i++) {
    const z = rand() * 150 - 72,
      x = rand() * 94 - 47;
    if (!canPlant(x, z, 0.16)) continue;
    const blades = 7 + Math.floor(rand() * 8);
    for (let j = 0; j < blades; j++) {
      const an = rand() * TAU,
        dx = (rand() - 0.5) * 0.26,
        dz = (rand() - 0.5) * 0.26,
        bx = x + dx,
        bz = z + dz,
        base = groundHeight(bx, bz) + 0.13,
        h = 0.2 + rand() * 0.39,
        len = 0.09 + rand() * 0.085,
        w = 0.019 + rand() * 0.009;
      const side = V(-Math.sin(an) * w, 0.025, Math.cos(an) * w),
        root = V(bx, base, bz),
        tip = V(bx + Math.cos(an) * len, base + h, bz + Math.sin(an) * len),
        mid = root
          .clone()
          .lerp(tip, 0.56)
          .add(V(0, 0.025, 0));
      grass.quad(
        root,
        mid.clone().add(side),
        tip,
        mid.clone().sub(side),
        C(['#657d3d', '#7e9148', '#91a050', '#4d7139'][Math.floor(rand() * 4)]),
      );
    }
  }
  for (let i = 0; i < 190; i++) {
    const z = -87 + rand() * 165,
      x = riverX(z) + (rand() < 0.5 ? -1 : 1) * (4.55 + rand() * 1.25),
      surface = groundHeight(x, z);
    if (surface < -1.2) continue;
    const rr = 0.08 + rand() * 0.12;
    for (let j = 0; j < 7; j++) {
      const an = rand() * TAU,
        tip = V(x + Math.cos(an) * rr, surface + 0.22 + rand() * 0.15, z + Math.sin(an) * rr),
        base = V(x + (rand() - 0.5) * 0.1, surface + 0.09, z + (rand() - 0.5) * 0.1);
      grass.tri(
        base,
        base.clone().add(V(0.025, 0.01, 0.018)),
        tip,
        C(['#86934a', '#9aa356', '#748e45'][j % 3]),
      );
    }
  }
  const rocky = new T.Mesh(rocks.geometry(), surfaceMat());
  rocky.receiveShadow = true;
  const grassMesh = new T.Mesh(grass.geometry(), surfaceMat());
  grassMesh.castShadow = false;
  grassMesh.receiveShadow = false;
  grassMesh.userData.detail = true;
  scene.add(rocky, grassMesh);
  const blossomTree = new T.Group();
  blossomTree.position.set(-44, groundHeight(-44, 9), 9);
  blossomTree.scale.setScalar(1.85);
  scene.add(blossomTree);
  const blossom = new T.Mesh(geo[2], treeMats.wood),
    blossomLeaves = new T.Mesh(canopy[2], treeMats.foliage);
  blossom.castShadow = true;
  blossomLeaves.castShadow = true;
  blossomTree.add(blossom, blossomLeaves);
  obstacles.push({ x: -44, z: 9, r: 0.82 });
  const tree = new T.Group();
  tree.position.set(treePt.x, groundHeight(treePt.x, treePt.z), treePt.z);
  scene.add(tree);
  const ancientTrunk = new T.Mesh(geo[2], treeMats.wood),
    ancientLeaves = new T.Mesh(canopy[2], treeMats.foliage);
  ancientTrunk.scale.set(1.87, 1.95, 1.87);
  ancientLeaves.scale.copy(ancientTrunk.scale);
  ancientTrunk.castShadow = ancientLeaves.castShadow = true;
  ancientTrunk.receiveShadow = true;
  tree.add(ancientTrunk, ancientLeaves);
  obstacles.push({ x: treePt.x, z: treePt.z, r: 0.66 });
  const auraMat = new T.PointsMaterial({
    color: '#ffe6a0',
    size: 0.12,
    map: sprite(),
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    opacity: 0.58,
  });
  const motes = new Float32Array(3 * 130),
    seeds = Array.from({ length: 130 }, () => [rand() * TAU, rand(), rand()]);
  const mg = new T.BufferGeometry();
  mg.setAttribute('position', new T.BufferAttribute(motes, 3));
  const lights = new T.Points(mg, auraMat);
  lights.frustumCulled = false;
  tree.add(lights);
  const portal = portalArch(scene, portalPt.x, groundHeight(portalPt.x, portalPt.z), portalPt.z);
  const islandPortal = portalArch(scene, island.x + 2.9, island.y, island.z + 2.7);
  for (const sign of [-1, 1])
    obstacles.push({ x: portalPt.x + 1.43 * sign, z: portalPt.z, r: 0.26 });
  const updateBirds = createBirds(scene);
  const ships = [airship(0.98, 42), airship(0.51, 54)];
  ships.forEach((a) => scene.add(a));
  const perchedBirds: T.Group[] = [],
    butterflies: {
      group: T.Group;
      mixer: T.AnimationMixer;
      phase: number;
      anchor: Point;
      index: number;
    }[] = [];
  const creatures = opts.creatures;
  if (creatures) {
    const markMeshes = (root: T.Object3D, shadows: boolean) =>
      root.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.castShadow = shadows;
          o.receiveShadow = shadows;
        }
      });
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i - 1) * 0.78,
        radius = 1.47,
        bird = creatures.perchedBird.clone(true);
      bird.position.set(-22.3 + Math.cos(a) * radius, 0.872, 7.4 + Math.sin(a) * radius);
      bird.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)) + 0.24 * Math.sin(i * 1.7 + 0.4);
      bird.name = `fountain-warbler-${i}`;
      bird.userData.baseYaw = bird.rotation.y;
      bird.rotation.x = 0.012 * Math.sin(i * 2);
      bird.scale.multiplyScalar(0.88 + i * 0.07);
      markMeshes(bird, true);
      bird.userData.detail = true;
      scene.add(bird);
      perchedBirds.push(bird);
    }
    const anchors: Point[] = [
      { x: -23.0, z: 9.1 },
      { x: -24.1, z: 6.4 },
      { x: -20.3, z: 11.1 },
      { x: -44, z: 9 },
      { x: 44, z: -44 },
      { x: 15, z: 16 },
    ];
    for (let i = 0; i < 12; i++) {
      const anchor = anchors[i % anchors.length],
        group = creatures.butterfly.clone(true),
        phase = i * 1.37;
      group.name = `garden-butterfly-${i}`;
      group.scale.multiplyScalar(0.95 + (i % 3) * 0.1);
      markMeshes(group, false);
      group.userData.detail = true;
      scene.add(group);
      const mixer = new T.AnimationMixer(group),
        clip = creatures.butterflyClips[0];
      if (clip) {
        const action = mixer.clipAction(clip);
        action.play();
        action.time = phase % clip.duration;
        mixer.update(0);
      }
      butterflies.push({ group, mixer, phase, anchor, index: i });
    }
  }
  return {
    tree,
    portal: portal.group,
    islandPortal: islandPortal.group,
    obstacles,
    update(t: number, _dt?: number) {
      blossomTree.rotation.z = 0.008 * Math.sin(t * 0.55);
      updateWater(t);
      skyClock(t);
      updateMist(t);
      wind.value = t;
      portal.mat.uniforms.clock.value = t;
      islandPortal.mat.uniforms.clock.value = t;
      portal.mat.uniforms.strength.value = portal.group.userData.active ? 1.3 : 0.68;
      auraMat.opacity = tree.userData.active ? 0.98 : 0.5;
      auraMat.size = tree.userData.active ? 0.21 : 0.12;
      for (let i = 0; i < seeds.length; i++) {
        const [a, r, h] = seeds[i],
          angle = a + t * (0.09 + 0.06 * r),
          rad = 1 + r * (tree.userData.active ? 5 : 4);
        motes[i * 3] = Math.cos(angle) * rad;
        motes[i * 3 + 1] =
          0.45 +
          ((h + t * (tree.userData.active ? 0.072 : 0.019)) % 1) * (tree.userData.active ? 8 : 3.3);
        motes[i * 3 + 2] = Math.sin(angle) * rad;
      }
      mg.attributes.position.needsUpdate = true;
      ships[0].position.set(
        38 + Math.sin(t * 0.021) * 23,
        35 + 0.66 * Math.sin(t * 0.16),
        -48 + Math.cos(t * 0.021) * 4,
      );
      ships[0].rotation.y = 0.28 + Math.sin(t * 0.021) * 0.22;
      ships[1].position.set(
        -24 + Math.sin(t * 0.016 + 1) * 12,
        19 + 0.5 * Math.sin(t * 0.13 + 2),
        -83,
      );
      ships[1].rotation.y = -0.4;
      updateBirds(t);
      perchedBirds.forEach((b, i) => {
        b.rotation.y = (b.userData.baseYaw as number) + 0.012 * Math.sin(t * 0.42 + i * 2.1);
        b.position.y = 0.872;
      });
      for (const butterfly of butterflies) {
        const { group, mixer, phase, anchor, index } = butterfly,
          angle = t * (0.24 + (index % 3) * 0.035) + phase;
        const rx = 1.18 + (index % 3) * 0.26,
          rz = 0.78 + (index % 2) * 0.24,
          x = anchor.x + Math.cos(angle) * rx,
          z = anchor.z + Math.sin(angle * 1.1) * rz;
        const y = groundHeight(x, z) + 0.62 + 0.17 * Math.sin(t * 2.1 + phase),
          dx = -Math.sin(angle) * rx,
          dz = Math.cos(angle * 1.1) * rz * 1.1;
        group.position.set(x, y, z);
        group.rotation.y = Math.atan2(dx, -dz) - Math.PI / 2;
        group.rotation.z = 0.1 * Math.sin(angle * 1.3 + phase);
        mixer.update(_dt ?? 0);
      }
    },
  };
}
