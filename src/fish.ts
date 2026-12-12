import * as T from 'three';

/** Koi that glide in the fountain pools (body wiggle in the vertex shader) and fish that leap from the river. */
function koiGeometry() {
  const profile: T.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16,
      r = 0.055 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.75) * (1 - 0.55 * t);
    profile.push(new T.Vector2(Math.max(r, 0.004), t * 0.3 - 0.12));
  }
  const body = new T.LatheGeometry(profile, 10);
  body.rotateX(-Math.PI / 2);
  body.scale(0.75, 0.62, 1); // lies along -z (head +z)
  const tail = new T.BufferGeometry();
  tail.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [0, 0, -0.15, 0, 0.05, -0.26, 0, -0.05, -0.26, 0, 0, -0.15, 0, 0.05, -0.26, 0, 0, -0.21],
      3,
    ),
  );
  const fin = new T.BufferGeometry();
  fin.setAttribute(
    'position',
    new T.Float32BufferAttribute([0, 0.03, 0.04, 0, 0.06, -0.02, 0, 0.03, -0.08], 3),
  );
  const merged = new T.BufferGeometry(),
    pos: number[] = [];
  for (const g of [body.toNonIndexed(), tail, fin]) {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), p.getZ(i));
  }
  merged.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  merged.computeVertexNormals();
  return merged;
}

export function createFish(
  scene: T.Scene,
  pools: { x: number; y: number; z: number; r: number; n: number }[],
  riverX: (z: number) => number,
  riverLevel: number,
) {
  const clock = { value: 0 };
  const make = (color: string) => {
    const m = new T.MeshStandardMaterial({
      color,
      roughness: 0.35,
      metalness: 0.05,
      side: T.DoubleSide,
    });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.swim = clock;
      sh.vertexShader =
        'uniform float swim;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
      float ph=modelMatrix[3].x*3.1+modelMatrix[3].z*1.7;float behind=clamp((.12-position.z)/.38,0.,1.);
      transformed.x+=sin(swim*7.+ph-position.z*14.)*.035*behind*behind;`,
        );
    };
    return m;
  };
  const mats = ['#f07a2a', '#f4efe6', '#e8b23a', '#d8452b'].map(make);
  const geo = koiGeometry();
  const swimmers: {
    mesh: T.Mesh;
    pool: (typeof pools)[0];
    r: number;
    speed: number;
    phase: number;
    depth: number;
  }[] = [];
  let k = 0;
  for (const pool of pools)
    for (let i = 0; i < pool.n; i++, k++) {
      const mesh = new T.Mesh(geo, mats[k % mats.length]);
      mesh.scale.setScalar(0.8 + ((k * 7) % 5) * 0.08);
      mesh.userData.detail = true;
      scene.add(mesh);
      swimmers.push({
        mesh,
        pool,
        r: pool.r * (0.45 + (0.4 * ((k * 13) % 10)) / 10),
        speed: (0.25 + ((k * 3) % 5) * 0.06) * (k % 2 ? 1 : -1),
        phase: k * 1.9,
        depth: 0.06 + ((k * 5) % 4) * 0.025,
      });
    }
  const leapers = [0, 1, 2].map((i) => {
    const m = new T.Mesh(geo, mats[(i + 1) % 4]);
    m.scale.setScalar(1.6);
    m.userData.detail = true;
    scene.add(m);
    return { mesh: m, z: [-30, 8, 38][i], offset: i * 2.3 };
  });
  return (t: number) => {
    clock.value = t;
    for (const s of swimmers) {
      const a = s.phase + ((t * s.speed) / s.r) * 0.6,
        wob = 1 + 0.12 * Math.sin(t * 0.3 + s.phase);
      const x = s.pool.x + Math.cos(a) * s.r * wob,
        z = s.pool.z + Math.sin(a) * s.r * wob;
      s.mesh.position.set(x, s.pool.y - s.depth, z);
      // Face along the tangent of travel.
      const dx = -Math.sin(a) * Math.sign(s.speed),
        dz = Math.cos(a) * Math.sign(s.speed);
      s.mesh.rotation.y = Math.atan2(dx, dz);
    }
    for (const l of leapers) {
      const cycle = (t + l.offset) % 7.5,
        u = cycle / 1.1; // one leap every 7.5 s, 1.1 s in the air
      if (u > 1) {
        l.mesh.visible = false;
        continue;
      }
      l.mesh.visible = true;
      const z = l.z + u * 1.6,
        x = riverX(l.z) + 0.8;
      l.mesh.position.set(x, riverLevel - 0.15 + Math.sin(Math.PI * u) * 0.85, z);
      l.mesh.rotation.set(-Math.cos(Math.PI * u) * 1.0, 0, 0);
    }
  };
}
