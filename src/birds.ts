import * as T from 'three';

/**
 * Real-scale flocking birds. Each wing has a shoulder and a wrist joint so the
 * stroke folds like a real wing; birds alternate flapping bursts with glides,
 * bank into turns and follow smooth closed paths (no per-frame noise = no jitter).
 */
type Bird = {
  root: T.Group;
  body: T.Group;
  wings: { shoulder: T.Group; wrist: T.Group; side: number }[];
  flock: Flock;
  offset: T.Vector3;
  seed: number;
  freq: number;
};
type Flock = {
  cx: number;
  cy: number;
  cz: number;
  rx: number;
  rz: number;
  speed: number;
  dir: number;
  phase: number;
};

function wingGeometry(points: [number, number][]) {
  const g = new T.BufferGeometry(),
    p: number[] = [];
  for (let i = 1; i < points.length - 1; i++)
    for (const k of [0, i, i + 1]) p.push(points[k][0], 0, points[k][1]);
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

function makeBird(top: T.Material, belly: T.Material, beakMat: T.Material) {
  const root = new T.Group(),
    body = new T.Group();
  root.add(body);
  root.rotation.order = 'YXZ';
  const torso = new T.Mesh(new T.SphereGeometry(0.5, 14, 10), belly);
  torso.scale.set(0.085, 0.075, 0.3);
  body.add(torso);
  const back = new T.Mesh(new T.SphereGeometry(0.5, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), top);
  back.scale.set(0.088, 0.06, 0.29);
  back.position.y = 0.006;
  body.add(back);
  const head = new T.Mesh(new T.SphereGeometry(0.05, 12, 10), top);
  head.position.set(0, 0.03, 0.17);
  head.scale.set(1, 0.95, 1.1);
  body.add(head);
  const beak = new T.Mesh(new T.ConeGeometry(0.012, 0.05, 6), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.024, 0.235);
  body.add(beak);
  const tail = new T.Mesh(
    wingGeometry([
      [0, -0.1],
      [-0.07, -0.27],
      [0, -0.23],
      [0.07, -0.27],
    ]),
    top,
  );
  tail.position.y = 0.005;
  body.add(tail);
  const wings = [];
  for (const side of [-1, 1]) {
    const shoulder = new T.Group();
    shoulder.position.set(side * 0.04, 0.02, 0.04);
    body.add(shoulder);
    // Broad inner arm wing, then a tapered hand wing with a swept tip.
    const inner = new T.Mesh(
      wingGeometry([
        [0, 0.05],
        [side * 0.2, 0.045],
        [side * 0.2, -0.09],
        [0, -0.11],
      ]),
      top,
    );
    shoulder.add(inner);
    const wrist = new T.Group();
    wrist.position.x = side * 0.2;
    shoulder.add(wrist);
    const outer = new T.Mesh(
      wingGeometry([
        [0, 0.045],
        [side * 0.17, 0.0],
        [side * 0.25, -0.07],
        [side * 0.12, -0.08],
        [0, -0.09],
      ]),
      top,
    );
    wrist.add(outer);
    wings.push({ shoulder, wrist, side });
  }
  return { root, body, wings };
}

export function createBirds(scene: T.Scene) {
  const doveTop = new T.MeshStandardMaterial({
    color: '#bdb9b4',
    roughness: 0.85,
    side: T.DoubleSide,
  });
  const doveBelly = new T.MeshStandardMaterial({ color: '#efece6', roughness: 0.9 });
  const swiftTop = new T.MeshStandardMaterial({
    color: '#2f2e36',
    roughness: 0.8,
    side: T.DoubleSide,
  });
  const swiftBelly = new T.MeshStandardMaterial({ color: '#7c766f', roughness: 0.9 });
  const beak = new T.MeshStandardMaterial({ color: '#c99a5a', roughness: 0.6 });
  let s = 4127;
  const rand = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const flocks: { f: Flock; n: number; dove: boolean; scale: number }[] = [
    {
      f: { cx: 18, cy: 52, cz: -48, rx: 36, rz: 24, speed: 9, dir: 1, phase: 0 },
      n: 7,
      dove: true,
      scale: 1,
    },
    {
      f: { cx: -18, cy: 19, cz: 6, rx: 20, rz: 20, speed: 8, dir: -1, phase: 2 },
      n: 6,
      dove: true,
      scale: 0.8,
    },
    {
      f: { cx: 6, cy: 15, cz: 8, rx: 15, rz: 20, speed: 10, dir: 1, phase: 4 },
      n: 5,
      dove: false,
      scale: 0.8,
    },
    {
      f: { cx: -25, cy: 46, cz: -95, rx: 45, rz: 16, speed: 12, dir: 1, phase: 1 },
      n: 10,
      dove: false,
      scale: 0.85,
    },
  ];
  const birds: Bird[] = [];
  for (const { f, n, dove, scale } of flocks)
    for (let i = 0; i < n; i++) {
      const b = makeBird(dove ? doveTop : swiftTop, dove ? doveBelly : swiftBelly, beak);
      b.root.scale.setScalar(scale * (0.9 + rand() * 0.2));
      b.root.userData.detail = true;
      scene.add(b.root);
      // Loose V-ish formation that slowly breathes.
      const row = Math.ceil(i / 2),
        side = i % 2 ? 1 : -1;
      birds.push({
        ...b,
        flock: f,
        offset: new T.Vector3(
          side * row * 1.6 + (rand() - 0.5),
          (rand() - 0.5) * 1.2,
          -row * 1.9 + (rand() - 0.5),
        ),
        seed: rand() * 100,
        freq: dove ? 3.2 + rand() * 0.6 : 5 + rand() * 1.2,
      });
    }
  const pathAt = (b: Bird, t: number, out: T.Vector3) => {
    const f = b.flock,
      circ = Math.PI * (f.rx + f.rz),
      a = f.phase + ((f.dir * t * f.speed) / circ) * Math.PI * 2;
    const wob = 0.5 + 0.5 * Math.sin(t * 0.07 + b.seed * 0.01);
    const ox = b.offset.x * (1 + 0.15 * Math.sin(t * 0.11 + b.seed)),
      oz = b.offset.z,
      oy = b.offset.y + 0.6 * Math.sin(t * 0.23 + b.seed);
    const tx = -Math.sin(a) * f.dir,
      tz = Math.cos(a) * f.dir; // tangent
    out.set(
      f.cx + Math.cos(a) * f.rx + tz * ox + tx * oz,
      f.cy + oy + 2.5 * Math.sin(a * 2 + f.phase) * wob,
      f.cz + Math.sin(a) * f.rz - tx * ox + tz * oz,
    );
    return out;
  };
  const p0 = new T.Vector3(),
    p1 = new T.Vector3(),
    p2 = new T.Vector3();
  return (t: number) => {
    for (const b of birds) {
      pathAt(b, t - 0.15, p0);
      pathAt(b, t, p1);
      pathAt(b, t + 0.15, p2);
      const vx = p2.x - p0.x,
        vy = p2.y - p0.y,
        vz = p2.z - p0.z,
        h = Math.hypot(vx, vz) || 1;
      const yaw = Math.atan2(vx, vz);
      const yawA = Math.atan2(p1.x - p0.x, p1.z - p0.z),
        yawB = Math.atan2(p2.x - p1.x, p2.z - p1.z);
      let turn = yawB - yawA;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      b.root.position.copy(p1);
      b.root.rotation.set(-Math.atan2(vy, h) * 0.8, yaw, T.MathUtils.clamp(-turn * 9, -0.75, 0.75));
      // Flap bursts blend smoothly into glides; climbing birds flap more.
      const cycle = 0.5 + 0.5 * Math.sin(t * (0.55 + (b.seed % 1) * 0.2) + b.seed);
      const flap = T.MathUtils.smoothstep(cycle + (vy > 0 ? 0.25 : 0), 0.35, 0.65);
      const ph = t * b.freq * Math.PI * 2 + b.seed;
      const stroke = Math.sin(ph) * flap,
        glide = 0.12 * (1 - flap);
      for (const w of b.wings) {
        w.shoulder.rotation.z = w.side * (stroke * 0.85 + glide);
        w.wrist.rotation.z = w.side * (Math.sin(ph - 0.7) * flap * 0.55 - glide * 0.4);
        w.shoulder.rotation.x = -0.12 * Math.cos(ph) * flap;
      }
      b.body.position.y = -0.03 * stroke;
    }
  };
}
