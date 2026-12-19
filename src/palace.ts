import { tuftedBack } from './furnishings';
import { turned, flutedColumn, scroll, candelabrum } from './joinery';
import type { Fixture } from './streetLights';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildUpperPalace } from './upperPalace';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { v } from './layout';
import type { Interaction } from './controller';

// The exported keep includes a solid plinth, floor bands and a decorative door.
// Cut all of those surfaces, including their shadow pass, in keep-local metres.
export function openKeep(mesh: T.InstancedMesh) {
  const source = mesh.material as T.Material;
  const cut = (material: T.Material, compile: T.Material['onBeforeCompile']) => {
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer);
      shader.vertexShader =
        'varying vec3 keepPos;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        keepPos = position * 1.15;`,
        );
      shader.fragmentShader =
        'varying vec3 keepPos;\n' +
        shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `
        #include <clipping_planes_fragment>
        bool hall = abs(keepPos.x)<5.85 && abs(keepPos.z)<4.24 && keepPos.y<9.1;
        bool portal = abs(keepPos.x)<1.36 && keepPos.z>3.95 && keepPos.y<3.94;
        bool balcony = abs(keepPos.x)<1.06 && keepPos.z>3.95 && keepPos.y>5.85 && keepPos.y<8.65;
        if (hall || portal || balcony) discard;`,
        );
    };
    material.customProgramCacheKey = () => 'hall-' + source.uuid;
    return material;
  };
  mesh.material = cut(source.clone(), source.onBeforeCompile);
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  cut(depth, depth.onBeforeCompile);
  mesh.customDepthMaterial = depth;
}

type Block = (x: number, y: number, z: number, w: number, h: number, d: number) => void;
const tau = 2 * Math.PI;
function tapestry() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#801b36';
  ctx.fillRect(0, 0, 512, 2048);
  ctx.strokeStyle = '#eca954';
  for (const edge of [9, 17, 46, 51]) {
    ctx.lineWidth = edge === 17 ? 7 : 2;
    ctx.strokeRect(edge, edge, 512 - 2 * edge, 2048 - 2 * edge);
  }
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.translate(256, 240 + i * 392);
    for (let j = 0; j < 16; j++) {
      ctx.rotate(tau / 16);
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.lineTo(-27, 88);
      ctx.lineTo(0, 166);
      ctx.lineTo(27, 88);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#eaa445';
      ctx.fillRect(-4, 173, 8, 8);
    }
    ctx.restore();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export function createPalace(
  scene: T.Scene,
  maps: ReadonlyMap<string, T.Texture>,
  block: Block,
  lamps: Fixture[],
) {
  const room = new T.Group();
  room.name = 'Hall of the Dawn';
  room.userData.detail = true;
  room.position.set(20, 13, -51);
  scene.add(room);
  const illuminate = (x: number, y: number, z: number, intensity = 3.1) => {
    lamps.push({ position: room.position.clone().add(v(x, y, z)), intensity });
  };
  const stone = new T.MeshStandardMaterial({
    color: '#c1ac96',
    map: maps.get('ashlar-color'),
    normalMap: maps.get('ashlar-normal'),
    normalScale: new T.Vector2(0.47, 0.47),
  });
  const oak = new T.MeshStandardMaterial({
    color: '#a1765b',
    map: maps.get('oak-color'),
    normalMap: maps.get('oak-normal'),
    roughnessMap: maps.get('oak-roughness'),
    roughness: 0.86,
  });
  const gold = new T.MeshStandardMaterial({
    color: '#cea15e',
    metalness: 0.8,
    roughness: 0.32,
    normalMap: maps.get('limewash-normal'),
    normalScale: new T.Vector2(0.055, 0.055),
  });
  const velvet = new T.MeshStandardMaterial({
    color: '#951637',
    roughness: 0.92,
    normalMap: maps.get('damask-normal'),
    normalScale: new T.Vector2(0.36, 0.36),
  });
  const blue = new T.MeshStandardMaterial({
    color: '#304561',
    map: maps.get('limewash-color'),
    normalMap: maps.get('limewash-normal'),
    normalScale: new T.Vector2(0.31, 0.31),
  });
  const marble = new T.MeshStandardMaterial({
    color: '#e7d5b8',
    roughness: 0.82,
    map: maps.get('marble-color'),
    normalMap: maps.get('marble-normal'),
    roughnessMap: maps.get('marble-roughness'),
  });
  const ivory = marble.clone(),
    slate = marble.clone();
  ivory.color.set('#e6d9c4');
  slate.color.set('#566171');
  const weave = maps.get('damask-normal')!;
  const flame = new T.MeshBasicMaterial({ color: new T.Color(1.24, 0.65, 0.19) });
  const glass = ['#288481', '#29538b', '#9d3531', '#d9a85a'].map(
    (color) =>
      new T.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.52,
        roughness: 0.19,
        normalMap: maps.get('limewash-normal'),
        normalScale: new T.Vector2(0.32, 0.32),
      }),
  );
  // Merge static ornament by material. Hinged panels each get their own batches.
  const parts = new Map<T.Material, T.BufferGeometry[]>();
  const add = (g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) => {
    // Tile stone and timber in metres rather than stretching one tile over a wall.
    if (
      g instanceof T.BoxGeometry &&
      (m === stone || m === oak || m === blue || m === marble || m === ivory || m === slate)
    ) {
      const { position: p, normal: n, uv } = g.attributes;
      const scale = m === oak ? 0.64 : 0.36;
      for (let i = 0; i < p.count; i++) {
        const u = Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) + z : p.getX(i) + x;
        const w = Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) + z : p.getY(i) + y;
        uv.setXY(i, u * scale, w * scale);
      }
    }
    g.translate(x, y, z);
    const group = parts.get(m) ?? [];
    group.push(g.index ? g.toNonIndexed() : g);
    parts.set(m, group);
  };
  const box = (
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
  ) =>
    add(
      (m === gold || m === oak || m === ivory || m === slate
        ? new RoundedBoxGeometry(w, h, d, 1, Math.min(0.014, w * 0.24, h * 0.24, d * 0.24))
        : new T.BoxGeometry(w, h, d)
      ).rotateZ(angle),
      m,
      x,
      y,
      z,
    );
  const finish = (parent: T.Group) => {
    for (const [m, list] of parts) {
      const mesh = new T.Mesh(mergeGeometries(list), m);
      mesh.castShadow = mesh.receiveShadow = m instanceof T.MeshStandardMaterial;
      parent.add(mesh);
    }
    parts.clear();
  };
  const solid: Block = (x, y, z, w, h, d) => block(20 + x, 13 + y, -51 + z, w, h, d);
  // The runner meets the existing raised courtyard paving at the threshold.
  box(marble, 0, 0.07, 0, 11.8, 0.16, 9.95);
  solid(0, 0.07, 0, 11.8, 0.16, 9.95);
  for (let i = -7; i < 7; i++)
    for (let j = -5; j < 5; j++) {
      box(
        (i + j) % 2 ? ivory : slate,
        (i + 0.5) * 0.8,
        0.154,
        (j + 0.5) * 0.8,
        0.792,
        0.012,
        0.792,
      );
    }
  buildUpperPalace({
    illuminate,
    weave,
    box,
    solid,
    add,
    stone,
    velvet,
    oak,
    gold,
    ivory,
    slate,
    blue,
  });
  box(stone, 0, 2.96, -4.2, 12, 5.8, 0.26);
  solid(0, 3, -4.65, 15.8, 6, 1.2);
  for (const side of [-1, 1]) {
    // Wall-mounted lanterns bracket the entrance, clear of the swinging doors.
    const lampX = side * 1.8;
    box(oak, lampX, 2.48, 5.12, 0.16, 0.54, 0.64);
    add(
      turned(
        [
          [0.038, 0],
          [0.105, 0.09],
          [0.16, 0.124],
          [0.166, 0.17],
        ],
        8,
      ),
      gold,
      lampX,
      2.27,
      5.45,
    );
    add(new T.CylinderGeometry(0.115, 0.14, 0.32, 8), flame, lampX, 2.6, 5.45);
    add(
      turned(
        [
          [0.17, 0],
          [0.175, 0.036],
          [0.067, 0.12],
          [0.023, 0.21],
        ],
        8,
      ),
      gold,
      lampX,
      2.76,
      5.45,
    );
    for (let i = 0; i < 6; i++) {
      const a = (tau * i) / 6;
      box(gold, lampX + 0.135 * Math.cos(a), 2.6, 5.45 + 0.135 * Math.sin(a), 0.018, 0.35, 0.018);
    }
    illuminate(lampX, 2.58, 5.64, 1.85);
    box(stone, side * 5.78, 2.96, 0, 0.28, 5.8, 8.4);
    solid(side * 6.78, 3, 0, 2.28, 6, 9.7);
    box(stone, side * 3.6, 2.96, 4.29, 4.48, 5.8, 0.58);
    solid(side * 3.6, 3, 4.4, 4.48, 6, 0.8);
    box(stone, side * 1.44, 2, 4.58, 0.18, 4, 1.28);
    box(gold, side * 1.35, 2, 5.22, 0.075, 4, 0.1);
    if (side < 0)
      for (const z of [-3.5, -1.25, 1.25, 3.5]) {
        const x = side * 3.72;
        add(flutedColumn(), marble, x, 2.31, z);
        for (const top of [false, true]) {
          const capital = turned(
            [
              [0.179, 0],
              [0.224, 0.02],
              [0.23, 0.068],
              [0.205, 0.084],
              [0.224, 0.146],
              [0.285, 0.216],
              [0.29, 0.26],
              [0.32, 0.27],
              [0.32, 0.31],
            ],
            28,
          );
          if (!top) capital.rotateX(Math.PI);
          add(capital, marble, x, top ? 4.07 : 0.55, z);
        }
        solid(x, 2.25, z, 0.64, 4.5, 0.64);
        for (const y of [0.25, 0.45, 4.15, 4.4])
          box(y === 0.45 || y === 4.15 ? gold : stone, x, y, z, 0.64, 0.16, 0.64);
        box(oak, side * 4.72, 4.47, z, 2.18, 0.25, 0.36);
        box(velvet, side * 5.56, 2.94, z, 0.08, 3.6, 1.3);
        for (const dz of [-0.59, 0.59]) box(gold, side * 5.5, 2.94, z + dz, 0.05, 3.6, 0.034);
      }
    for (const y of [0.33, 0.54, 4.8, 5.55]) box(gold, side * 5.55, y, 0, 0.24, 0.085, 8.25);
    box(blue, side * 2.43, 3.12, -4, 1.18, 4.72, 0.09);
    for (const dx of [-0.53, 0.53]) box(gold, side * 2.43 + dx, 3.1, -3.93, 0.024, 4.65, 0.035);
    box(gold, side * 2.43, 3.46, -3.92, 0.49, 0.49, 0.04, Math.PI / 4);
    if (side < 0)
      for (const z of [-2.2, 0.05, 2.32]) {
        box(oak, side * 4.86, 0.52, z, 0.86, 0.24, 1.6);
        box(velvet, side * 4.86, 0.69, z, 0.8, 0.145, 1.53);
        solid(side * 4.86, 0.48, z, 0.9, 0.96, 1.64);
        for (const end of [-0.6, 0.6]) box(oak, side * 4.86, 0.32, z + end, 0.68, 0.38, 0.15);
      }
  }
  box(stone, 0, 4.86, 4.48, 3.05, 1.9, 1.15);
  box(gold, 0, 3.96, 5.22, 2.85, 0.11, 0.1);
  for (const z of [-3.5, -1.25, 1.25, 3.5]) {
    box(gold, -1.86, 5.02, z, 4, 0.125, 0.16, 0.31);
    box(oak, -1.8, 5.6, z, 8.1, 0.26, 0.28);
  }
  const rug = new T.Mesh(
    new T.PlaneGeometry(2.45, 7.42),
    new T.MeshStandardMaterial({
      map: tapestry(),
      normalMap: weave,
      normalScale: new T.Vector2(0.42, 0.42),
    }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.169, 1.34);
  rug.receiveShadow = true;
  room.add(rug);
  // Stepped dais and high-backed throne.
  for (let i = 0; i < 2; i++) {
    const depth = 2.31 - i * 0.34;
    box(marble, 0, 0.23 + i * 0.16, -4 + depth / 2, 4.12 - i * 0.4, 0.16, depth);
    solid(0, 0.23 + i * 0.16, -4 + depth / 2, 4.12 - i * 0.4, 0.16, depth);
    box(gold, 0, 0.28 + i * 0.16, -4 + depth, 4.12 - i * 0.4, 0.035, 0.04);
  }
  solid(0, 1.27, -3.12, 1.57, 2, 0.99);
  box(oak, 0, 0.74, -3.12, 1.45, 0.54, 0.99);
  add(new RoundedBoxGeometry(1.36, 0.235, 1, 5, 0.098), velvet, 0, 1.08, -3.1);
  add(new RoundedBoxGeometry(1.33, 1.92, 0.14, 4, 0.066), velvet, 0, 1.85, -3.54);
  add(tuftedBack(), velvet, 0, 2, -3.468);
  for (const side of [-1, 1]) {
    box(gold, side * 0.69, 1.71, -3.49, 0.105, 2.57, 0.17);
    box(gold, side * 0.68, 1.34, -3.06, 0.16, 0.17, 1);
    box(gold, side * 0.68, 1.15, -2.64, 0.13, 0.46, 0.13);
    box(gold, side * 0.35, 2.87, -3.48, 0.81, 0.12, 0.18, -side * 0.5);
    add(
      turned(
        [
          [0.084, 0],
          [0.102, 0.058],
          [0.05, 0.11],
          [0.104, 0.198],
          [0.081, 0.26],
          [0.015, 0.356],
        ],
        16,
      ),
      gold,
      side * 0.69,
      2.965,
      -3.49,
    );
    // Scrolls under the armrests, carved crest and inset timber panelling.
    add(
      scroll(
        [
          [0, 0],
          [0.08, 0.1],
          [0.23, 0.12],
          [0.33, 0.04],
          [0.31, -0.055],
          [0.24, -0.062],
          [0.23, -0.01],
        ],
        0.031,
      ).rotateY(-Math.PI / 2),
      gold,
      side * 0.68,
      1.115,
      -3.01,
    );
    add(
      scroll(
        [
          [0, 0],
          [-side * 0.13, 0.16],
          [-side * 0.34, 0.19],
          [-side * 0.48, 0.1],
          [-side * 0.445, 0.014],
          [-side * 0.367, 0.04],
          [-side * 0.38, 0.094],
        ],
        0.033,
      ),
      gold,
      side * 0.625,
      2.88,
      -3.45,
    );
    box(oak, side * 0.665, 0.74, -2.598, 0.11, 0.52, 0.095);
    for (const h of [0.554, 0.82, 0.924]) box(gold, side * 0.665, h, -2.538, 0.123, 0.025, 0.029);
    for (let j = 0; j < 5; j++)
      box(gold, side * (0.07 + 0.116 * j), 0.74, -2.605, 0.053, 0.19, 0.039, side * 0.28);
  }
  // Brass studs, a sunburst and a sapphire set into the velvet back.
  for (let i = -2; i <= 2; i++)
    for (let j = 0; j < 6; j++) {
      if (Math.abs(i) < 2 && j >= 2 && j <= 4) continue;
      add(new T.SphereGeometry(0.025, 8, 6), gold, i * 0.24, 1.34 + j * 0.25, -3.46);
    }
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16;
    box(
      gold,
      0.22 * Math.cos(a),
      2.1 + 0.22 * Math.sin(a),
      -3.445,
      i % 2 ? 0.16 : 0.28,
      0.021,
      0.04,
      a,
    );
  }
  add(new T.TorusGeometry(0.154, 0.025, 6, 32), gold, 0, 2.1, -3.433);
  add(new T.OctahedronGeometry(0.118), glass[0], 0, 2.1, -3.435);
  for (const side of [-1, 1]) {
    const x = 1.55 * side,
      z = -2.74;
    solid(x, 1.08, z, 0.38, 1.24, 0.38);
    candelabrum((geometry, dx, dy) => add(geometry, gold, x + dx, 0.47 + dy, z));
    for (let i = -1; i <= 1; i++) {
      const h = i === 0 ? 0.52 : 0.32;
      add(new T.CylinderGeometry(0.047, 0.05, h, 10), ivory, x + i * 0.29, 1.74 + h * 0.5, z);
      add(new T.SphereGeometry(0.038, 8, 6).scale(1, 2.5, 1), flame, x + i * 0.29, 1.81 + h, z);
    }
    for (const y of [0.55, 0.95]) box(gold, side * 0.64, y, -2.61, 0.06, 0.08, 0.07);
  }
  for (const y of [0.52, 0.95]) box(gold, 0, y, -2.613, 1.43, 0.04, 0.04);
  // Radial tracery and individually coloured panes.
  for (let i = 0; i < 24; i++) {
    const a = (i * tau) / 24;
    for (const [band, outer] of [0.65, 0.99, 1.12].entries()) {
      const inner = [0.24, 0.65, 0.99][band];
      add(new T.RingGeometry(inner, outer, 6, 1, a, tau / 24), glass[(i + band) % 4], 0, 4.18, -4);
    }
    const petal = a + tau / 48;
    add(
      new T.TorusGeometry(0.1, 0.011, 6, 24).scale(1.65, 1, 1).rotateZ(petal),
      gold,
      0.82 * Math.cos(petal),
      4.18 + 0.82 * Math.sin(petal),
      -3.956,
    );
    box(gold, 0.69 * Math.cos(a), 4.18 + 0.69 * Math.sin(a), -3.97, 0.94, 0.025, 0.055, a);
  }
  for (const r of [0.24, 0.65, 0.99, 1.12, 1.2])
    add(new T.TorusGeometry(r, 0.036, 6, 64), gold, 0, 4.18, -3.95);
  add(new T.CircleGeometry(0.24, 24), flame, 0, 4.18, -3.98);
  for (const z of [-1.25, 1.25]) {
    box(gold, 0, 5.03, z, 0.035, 1.2, 0.035);
    add(new T.TorusGeometry(0.84, 0.048, 8, 40).rotateX(Math.PI / 2), gold, 0, 4.4, z);
    for (let i = 0; i < 10; i++) {
      const a = (tau * i) / 10,
        x = 0.84 * Math.cos(a),
        pz = z + 0.84 * Math.sin(a);
      box(gold, x, 4.5, pz, 0.078, 0.24, 0.078);
      add(new T.SphereGeometry(0.052, 8, 6).scale(1, 2, 1), flame, x, 4.69, pz);
      if (i % 2 === 0)
        add(
          new T.BoxGeometry(0.84, 0.05, 0.05).rotateY(-a),
          gold,
          x * 0.5,
          4.39,
          z + 0.42 * Math.sin(a),
        );
    }
    illuminate(0, 3.94, z);
  }
  illuminate(0, 2.9, -2.2);
  illuminate(4, 5.4, -3.4);
  illuminate(0, 8.33, -2.5);
  illuminate(2.1, 8.33, 2.6);
  // Diffuse bounce from the canopy and the library ceiling.
  illuminate(-3.85, 7.89, 2.27, 1.35);
  illuminate(-3.6, 7.91, -2.27, 2.55);
  // Soft contact shadows ground the furniture under the unshadowed indoor lights.
  const contact = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shade = new T.ShaderMaterial({
    vertexShader: `varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 q;void main(){float d=length(max(abs(q)-.48,0.));gl_FragColor=vec4(.006,.003,.002,.58*(1.-smoothstep(.03,.51,d)));}`,
    transparent: true,
    depthWrite: false,
  });
  for (const [x, y, z, w, d] of [
    [-4.18, 5.944, 2.27, 3.58, 2.72],
    [-3.42, 5.944, -1.54, 1.68, 2.27],
    [0.4, 5.927, -2.92, 3.15, 1.79],
    [0, 0.178, -2.87, 5.4, 3.25],
    [0, 0.479, -3.12, 2.29, 1.53],
  ]) {
    add(contact.clone().scale(w, 1, d), shade, x, y, z);
  }
  finish(room);
  const doors = [-1, 1].map((side) => {
    const pivot = new T.Group();
    pivot.position.set(side * 1.35, 0, 5.09);
    room.add(pivot);
    const x = -side * 0.675;
    box(oak, x, 2, 0, 1.35, 3.95, 0.13);
    for (const face of [-1, 1]) {
      for (const y of [0.36, 1.95, 3.65]) box(gold, x, y, face * 0.08, 1.32, 0.085, 0.055);
      for (const dx of [-0.56, 0.56]) box(gold, x + dx, 2, face * 0.08, 0.052, 3.65, 0.055);
      for (const y of [1.14, 2.81]) {
        box(blue, x, y, face * 0.084, 0.94, 1.28, 0.039);
        for (const dx of [-0.46, 0.46]) box(oak, x + dx, y, face * 0.122, 0.066, 1.33, 0.083);
        for (const dy of [-0.63, 0.63]) box(oak, x, y + dy, face * 0.122, 0.93, 0.067, 0.083);
        add(new T.TorusGeometry(0.285, 0.024, 8, 48), gold, x, y, face * 0.126);
        for (let i = 0; i < 8; i++) {
          const angle = (tau * i) / 8;
          add(
            new T.TorusGeometry(0.064, 0.012, 6, 20).scale(1.64, 1, 1).rotateZ(angle),
            gold,
            x + 0.166 * Math.cos(angle),
            y + 0.166 * Math.sin(angle),
            face * 0.131,
          );
        }
        add(new T.SphereGeometry(0.083, 16, 10).scale(1, 1, 0.63), gold, x, y, face * 0.132);
      }
      for (const y of [0.36, 1.95, 3.65])
        for (const dx of [-0.56, -0.34, 0, 0.34, 0.56])
          add(new T.SphereGeometry(0.031, 8, 6), gold, x + dx, y, face * 0.102);
      add(
        new T.CylinderGeometry(0.064, 0.075, 0.087, 14).rotateX(Math.PI / 2),
        gold,
        x - side * 0.43,
        1.69,
        face * 0.132,
      );
      add(new T.TorusGeometry(0.1, 0.023, 8, 24), gold, x - side * 0.43, 1.6, face * 0.16);
    }
    finish(pivot);
    return pivot;
  });
  let opened = false,
    angle = 0;
  const interaction: Interaction = {
    position: v(20, 14, -45.9),
    radius: 3.65,
    label: 'Open the palace doors',
    enabled: () => !opened,
    activate: () => {
      opened = true;
    },
  };
  const barrier = new T.Box3(v(18.64, 13, -46.1), v(21.36, 17, -45.8));
  return {
    interaction,
    barrier: () => (angle < 1.48 ? barrier : undefined),
    update(dt: number) {
      if (!opened) return;
      angle = T.MathUtils.damp(angle, Math.PI / 2, 3.3, dt);
      doors[0].rotation.y = angle;
      doors[1].rotation.y = -angle;
    },
  };
}
