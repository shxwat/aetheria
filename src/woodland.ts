import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from 'three';
import { createRandom } from './random';

type Height = (x: number, z: number) => number;

/** Crossed cutouts share a needle canopy. A separate seed keeps placements stable. */
function spruceCanopy() {
  const random = createRandom(71);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#796653';
  ctx.fillRect(124, 26, 8, 486);
  ctx.lineCap = 'round';
  for (let i = 0; i < 240; i++) {
    const t = 1 - i / 240;
    const y = 7 + t * 413;
    const span = (i % 2 ? -1 : 1) * (6 + 105 * Math.pow(t, 0.78)) * (0.44 + 0.56 * random());
    const tone = 110 + Math.round(random() * 102);
    ctx.strokeStyle = 'rgb(' + tone + ',' + (tone + 13) + ',' + tone + ')';
    for (let j = 0; j < 32; j++) {
      const u = j / 32;
      const x = 128 + span * u;
      const tip = y + Math.abs(span) * (0.47 * u - 0.29 * u * u);
      ctx.lineWidth = 1.5 + 4 * (1 - u);
      ctx.beginPath();
      ctx.moveTo(x, tip);
      ctx.lineTo(x + span * (0.055 + 0.13 * random()), tip + (random() - 0.55) * (6 + 36 * t));
      ctx.stroke();
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return new T.MeshStandardMaterial({ map, side: T.DoubleSide, alphaTest: 0.36, roughness: 1 });
}

export function addTreeLine(scene: T.Scene, elevation: Height) {
  const random = createRandom(467);
  const geometry = mergeGeometries(
    Array.from({ length: 3 }, (_, i) =>
      new T.PlaneGeometry(0.49, 1).translate(0, 0.5, 0).rotateY((Math.PI * i) / 3),
    ),
  );
  const forest = new T.InstancedMesh(geometry, spruceCanopy(), 3800);
  forest.name = 'Alpine forest';
  const pose = new T.Object3D(),
    tint = new T.Color();
  let count = 0;
  for (let stand = 0; stand < 190; stand++) {
    const x = random() * 212 - 106,
      z = random() * 204 - 102;
    if (Math.abs(x) < 74 && z > -78 && z < 62) continue;
    for (let i = 0; i < 20; i++) {
      const px = x + random() * 14 - 7,
        pz = z + random() * 14 - 7;
      if (Math.abs(px) < 7) continue;
      const h = 3 + random() * 7;
      pose.position.set(px, elevation(px, pz) - 0.85, pz);
      pose.scale.set(h, h * (0.9 + 0.25 * random()), h);
      pose.rotation.y = random() * Math.PI * 2;
      pose.updateMatrix();
      forest.setMatrixAt(count, pose.matrix);
      forest.setColorAt(count++, tint.setHSL(0.31 + 0.11 * random(), 0.31, 0.12 + 0.16 * random()));
    }
  }
  forest.count = count;
  forest.receiveShadow = true;
  scene.add(forest);
}

/** Each clump is a small fan of tapered blades. Fade the wind to zero at the roots. */
export function addMeadow(
  scene: T.Scene,
  elevation: Height,
  canPlant: (x: number, z: number, margin: number) => boolean,
  wind: T.IUniform<number>,
) {
  const random = createRandom(2884);
  const positions: number[] = [],
    colors: number[] = [];
  for (let patch = 0; patch < 3200; patch++) {
    const cx = random() * 84 - 42,
      cz = random() * 99 - 55;
    if (!canPlant(cx, cz, 0.08)) continue;
    const height = 0.14 + random() * 0.23;
    for (let i = 0; i < 9; i++) {
      const x = cx + random() * 1.7 - 0.85,
        z = cz + random() * 1.7 - 0.85;
      if (!canPlant(x, z, 0.02)) continue;
      const y = elevation(x, z) - 0.025;
      for (let blade = 0; blade < 5; blade++) {
        const angle = blade * 2.4 + random(),
          dx = Math.cos(angle),
          dz = Math.sin(angle);
        const h = height * (0.5 + random() * 0.6);
        positions.push(
          x - dz * 0.021,
          y,
          z + dx * 0.021,
          x + dz * 0.021,
          y,
          z - dx * 0.021,
          x + dx * h * 0.61,
          y + h,
          z + dz * h * 0.61,
        );
        colors.push(0.034, 0.073, 0.009, 0.034, 0.073, 0.009, 0.27, 0.42, 0.085);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = wind;
    shader.vertexShader =
      'uniform float windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      if(gl_VertexID % 3 == 2) transformed.x += .047*sin(position.x*.81+position.z*.55+windTime*1.75);
    `,
      );
  };
  const grass = new T.Mesh(geo, mat);
  grass.name = 'Meadow grasses';
  grass.userData.detail = true;
  grass.receiveShadow = true;
  scene.add(grass);
}
