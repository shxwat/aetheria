import * as T from 'three';

const assetPath = import.meta.env.BASE_URL + 'scenery/';
const textures = new Map<string, T.Texture>();
function texture(name: string, normal = false) {
  const key = name + (normal ? '_normal' : '');
  if (!textures.has(key)) {
    const map = new T.TextureLoader().load(assetPath + key + '.webp');
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 6;
    if (!normal) map.colorSpace = T.SRGBColorSpace;
    textures.set(key, map);
  }
  return textures.get(key)!;
}
const smooth = (a: number, b: number, t: number) => T.MathUtils.smoothstep(t, a, b);
const mix = T.MathUtils.lerp;
function hash(x: number, y: number) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number) {
  let a = Math.floor(x),
    b = Math.floor(y);
  x -= a;
  y -= b;
  x = x * x * (3 - 2 * x);
  y = y * y * (3 - 2 * y);
  return mix(mix(hash(a, b), hash(a + 1, b), x), mix(hash(a, b + 1), hash(a + 1, b + 1), x), y);
}
function fbm(x: number, z: number) {
  return (
    noise(x, z) * 0.55 +
    noise(x * 2.1 + 21, z * 2.1) * 0.26 +
    noise(x * 4.3, z * 4.3 + 7) * 0.13 +
    noise(x * 8.7 - 3, z * 8.7) * 0.06
  );
}
export function outerRidge(x: number, z: number) {
  // A wooded, broken escarpment closes the visible valley on all sides.
  const e = Math.max(Math.abs(x) / 116, Math.abs(z) / 111);
  return smooth(0.79, 0.94, e) * (5 + 15 * fbm(x * 0.048 + 13, z * 0.048 + 7));
}
export function addTerrain(
  scene: T.Scene,
  height: (x: number, z: number) => number,
  river: (z: number) => number,
) {
  const g = new T.PlaneGeometry(232, 222, 348, 333);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position,
    uv = g.attributes.uv,
    cs = [],
    samples = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      y = height(x, z);
    const dx = height(x + 0.5, z) - height(x - 0.5, z),
      dz = height(x, z + 0.5) - height(x, z - 0.5);
    const grade = Math.hypot(dx, dz),
      d = Math.abs(x - river(z)),
      t = fbm(x * 0.15, z * 0.15);
    const stone = smooth(0.55, 1.34, grade + t * 0.25),
      bank = (1 - smooth(3.7, 5.9, d)) * 0.76;
    pos.setY(i, y);
    uv.setXY(i, x * 0.28, z * 0.28);
    const col = new T.Color().setRGB(0.38 + 0.22 * t, 0.84 + 0.22 * t, 0.3 + 0.14 * t);
    cs.push(col.r, col.g, col.b);
    samples.push(Math.max(stone, bank), y, Math.abs(dx) / (Math.abs(dx) + Math.abs(dz) + 0.001));
  }
  g.setAttribute('color', new T.Float32BufferAttribute(cs, 3));
  g.setAttribute('geology', new T.Float32BufferAttribute(samples, 3));
  g.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    map: texture('grass_ground'),
    normalMap: texture('grass_ground', true),
    normalScale: new T.Vector2(0.64, 0.64),
    roughness: 0.96,
  });
  mat.onBeforeCompile = (s) => {
    s.uniforms.rock = { value: texture('rock_face_03') };
    s.uniforms.scree = { value: texture('aerial_grass_rock') };
    s.vertexShader =
      'attribute vec3 geology;varying vec3 landSample;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlandSample=geology;',
      );
    s.fragmentShader =
      'varying vec3 landSample; uniform sampler2D rock;uniform sampler2D scree;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec4 grass=texture2D(map,vMapUv);vec4 turf=texture2D(scree,vMapUv*.28+vec2(.27,.13));
      // Project cliff detail along the steeper slope instead of stretching grass vertically.
      float cliffY=landSample.y*.24;
      vec3 grit=mix(texture2D(rock,vec2(vMapUv.x,cliffY)).rgb,
        texture2D(rock,vec2(vMapUv.y,cliffY)).rgb,smoothstep(.28,.72,landSample.z));
      diffuseColor.rgb*=mix(grass.rgb*1.65+turf.rgb*.28,grit*1.24,landSample.x);
    `,
      );
  };
  const mesh = new T.Mesh(g, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
}
function alpHeight(x: number, z: number) {
  const r = Math.hypot(x, z),
    ang = Math.atan2(x, -z),
    w = fbm(x * 0.023, z * 0.023);
  const baseR = 145 + 14 * Math.sin(ang * 4 + 0.31) + 8 * Math.sin(ang * 9);
  const dist = r - baseR - 5 * (w - 0.5);
  const range = Math.exp(-((dist / 25) ** 2));
  const behind = Math.exp(-(((dist - 42) / 28) ** 2));
  // Warp and erode the ridge crest. Valleys cut across the range, while ribs
  // follow the fall lines into surrounding talus.
  const crest =
    32 +
    22 * Math.sin(ang * 5 + 0.78) +
    8 * Math.sin(ang * 13 - 0.9) +
    8 * Math.cos(ang * 22 + 0.3);
  const spur = 1 - Math.abs(2 * noise(x * 0.065 + 4 * w, z * 0.065 + 2 * w) - 1);
  const height =
    range * (crest + 12 * (spur - 0.5) + 11 * (w - 0.5)) +
    behind * (35 + 17 * Math.sin(ang * 9 + 0.3) + 10 * Math.cos(ang * 19) + 15 * (w - 0.5));
  // Long gullies taper towards the foothills, with smaller ribs crossing the crest.
  const gully = Math.abs(2 * noise(x * 0.084 + w * 3, z * 0.09 + w * 2) - 1);
  const brokenRock = fbm(x * 0.23, z * 0.23) - 0.45;
  return (
    -3 +
    height +
    (9 * (fbm(x * 0.12, z * 0.12) - 0.42) + 6 * brokenRock + 3.4 * (gully - 0.36)) *
      (range + behind)
  );
}
export function addMountains(scene: T.Scene) {
  const segments = 896,
    rows = 152,
    vertices = [],
    colors = [],
    uv = [],
    indices = [];
  const rock = new T.Color('#777671'),
    forest = new T.Color('#2f5143'),
    ice = new T.Color('#ffffff'),
    temp = new T.Color();
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2,
        r = 96 + (j / rows) * 151;
      const x = Math.sin(a) * r,
        z = -Math.cos(a) * r,
        y = alpHeight(x, z),
        h = fbm(x * 0.18, z * 0.18);
      const sx = alpHeight(x + 0.5, z) - alpHeight(x - 0.5, z),
        sz = alpHeight(x, z + 0.5) - alpHeight(x, z - 0.5);
      const grade = Math.hypot(sx, sz);
      const snow = smooth(26, 37, y + 12 * h - 8 * grade - 1.8 * sx + 2.3 * sz);
      temp
        .copy(forest)
        .lerp(rock, smooth(13, 26, y + grade * 2.2))
        .lerp(ice, snow)
        .multiplyScalar(0.9 + h * 0.24);
      vertices.push(x, y, z);
      colors.push(temp.r, temp.g, temp.b);
      uv.push((x + z * 0.34) * 0.11, (y * 0.85 + z * 0.47) * 0.14);
      if (j < rows && i < segments) {
        const k = j * (segments + 1) + i;
        indices.push(k, k + 1, k + segments + 1, k + 1, k + segments + 2, k + segments + 1);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    side: T.DoubleSide,
    map: texture('rock_face_03'),
    normalMap: texture('rock_face_03', true),
    normalScale: new T.Vector2(1.25, 1.25),
  });
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      `vec3 stratum=texture2D(map,vMapUv).rgb;
 float fleck=dot(stratum,vec3(.22,.66,.12));diffuseColor.rgb*=.45+fleck*1.9;`,
    );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <fog_fragment>',
      `float far=smoothstep(60.,240.,length(vViewPosition));
 gl_FragColor.rgb=mix(gl_FragColor.rgb,gl_FragColor.rgb*vec3(.78,.84,1.08)+vec3(.06,.085,.105),far*.85);
 #include <fog_fragment>`,
    );
  };
  scene.add(new T.Mesh(g, mat));
}
export function cragMaterial(geometry: T.BufferGeometry) {
  const pos = geometry.attributes.position,
    normal = geometry.attributes.normal,
    uv = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    if (Math.abs(normal.getY(i)) > 0.7) uv.push(x * 0.32, z * 0.32);
    else if (Math.abs(normal.getX(i)) > Math.abs(normal.getZ(i))) uv.push(z * 0.28, y * 0.28);
    else uv.push(x * 0.28, y * 0.28);
  }
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return new T.MeshStandardMaterial({
    map: texture('rock_face_03'),
    normalMap: texture('rock_face_03', true),
    normalScale: new T.Vector2(0.88, 0.88),
    color: '#f1ece0',
    roughness: 0.94,
    side: T.DoubleSide,
  });
}
