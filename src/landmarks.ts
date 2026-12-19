import * as T from 'three';
import { createRandom } from './random';
import { cragMaterial } from './geology';
import { Surface, C, surfaceMat, V, TAU } from './surface';
export function floatingRock(
  scene: T.Scene,
  x: number,
  y: number,
  z: number,
  rad: number,
  seed: number,
  walkable = false,
) {
  const s = new Surface(),
    r = createRandom(seed),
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
export function airship(scale: number, seed: number) {
  const g = new T.Group(),
    s = new Surface(),
    r = createRandom(seed),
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

export function portalArch(scene: T.Scene, x: number, y: number, z: number) {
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
