import { createRandom } from './random';
import * as T from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { groundHeight } from './terrain';
import { v } from './layout';

const tau = Math.PI * 2;
function waterNormalMap() {
  const size = 128,
    data = new Uint8Array(size * size * 4),
    waves: { x: number; y: number; amplitude: number; phase: number }[] = [];
  const waveRandom = createRandom(8847);
  for (let k = 0; k < 30; k++) {
    const frequency = 3 + Math.floor(waveRandom() * 15),
      angle = waveRandom() * Math.PI * 2;
    const x = Math.round(Math.cos(angle) * frequency),
      y = Math.round(Math.sin(angle) * frequency),
      length = Math.hypot(x, y);
    waves.push({
      x,
      y,
      amplitude: (0.18 + waveRandom() * 0.22) / length,
      phase: waveRandom() * Math.PI * 2,
    });
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let dx = 0,
        dz = 0;
      for (const wave of waves) {
        const phase = ((x * wave.x + y * wave.y) * Math.PI * 2) / size + wave.phase,
          slope = Math.cos(phase + 0.22 * Math.sin(phase * 2));
        dx += slope * wave.x * wave.amplitude;
        dz += slope * wave.y * wave.amplitude;
      }
      const n = v(-dx * 0.35, 1, -dz * 0.35).normalize(),
        i = (y * size + x) * 4;
      data[i] = Math.round((n.x * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((n.z * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((n.y * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  const tex = new T.DataTexture(data, size, size, T.RGBAFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  tex.repeat.set(1.65, 1.65);
  return tex;
}
function flowingWaterTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!,
    image = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      const u = x / canvas.width,
        t = y / canvas.height,
        lane = Math.sin(u * 38 + Math.sin(t * 19) * 1.7 + t * 17),
        fine = Math.sin(u * 91 - t * 34),
        light = Math.max(0, lane * 0.5 + 0.5) * 0.16 + Math.max(0, fine) * 0.08,
        at = (y * canvas.width + x) * 4;
      image.data[at] = Math.round(164 + light * 250);
      image.data[at + 1] = Math.round(201 + light * 220);
      image.data[at + 2] = Math.round(196 + light * 240);
      image.data[at + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  return tex;
}

/** Build the interactive market pool and the two smaller fish ponds. */
export function createFountains(
  scene: T.Scene,
  surfaceMaps: ReadonlyMap<string, T.Texture>,
  solid: (geometry: T.BufferGeometry, position: T.Vector3, scale: T.Vector3) => void,
) {
  const unitPost = new T.CylinderGeometry(0.5, 0.5, 1, 8);
  // Market fountain: carved local limestone, a dark stone waterline, and clear moving water.
  const fx = -22.3,
    fz = 7.4,
    fountain = new T.Group();
  fountain.position.set(fx, 0, fz);
  scene.add(fountain);
  const fountainAlbedo = surfaceMaps.get('ashlar-color')!.clone(),
    fountainNormal = surfaceMaps.get('ashlar-normal')!.clone();
  for (const tex of [fountainAlbedo, fountainNormal]) {
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.anisotropy = 12;
  }
  fountainAlbedo.repeat.set(3.8, 0.78);
  fountainNormal.repeat.set(3.8, 0.78);
  const basinStone = new T.MeshStandardMaterial({
    color: '#b2a792',
    map: fountainAlbedo,
    normalMap: fountainNormal,
    roughness: 0.93,
    side: T.DoubleSide,
  });
  basinStone.normalScale.set(0.3, 0.3);
  const pedestalAlbedo = fountainAlbedo.clone(),
    pedestalNormal = fountainNormal.clone();
  pedestalAlbedo.repeat.set(1.25, 1.45);
  pedestalNormal.repeat.set(1.25, 1.45);
  const pedestalStone = new T.MeshStandardMaterial({
    color: '#a99e89',
    map: pedestalAlbedo,
    normalMap: pedestalNormal,
    roughness: 0.94,
    side: T.DoubleSide,
  });
  pedestalStone.normalScale.set(0.26, 0.26);
  function lathe(profile: number[][], material: T.Material, parent: T.Object3D, segments = 80) {
    const m = new T.Mesh(
      new T.LatheGeometry(
        profile.map(([x, y]) => new T.Vector2(x, y)),
        segments,
      ),
      material,
    );
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  lathe(
    [
      [0, 0.33],
      [1.12, 0.33],
      [1.25, 0.36],
      [1.32, 0.43],
      [1.35, 0.52],
      [1.43, 0.61],
      [1.51, 0.67],
      [1.56, 0.74],
      [1.56, 0.81],
      [1.49, 0.87],
      [1.39, 0.86],
      [1.35, 0.8],
      [1.32, 0.72],
      [1.24, 0.51],
      [1.11, 0.43],
      [0, 0.43],
    ],
    basinStone,
    fountain,
    96,
  );
  lathe(
    [
      [0, 0.4],
      [0.37, 0.4],
      [0.45, 0.45],
      [0.43, 0.54],
      [0.29, 0.61],
      [0.21, 0.72],
      [0.18, 1.24],
      [0.24, 1.31],
      [0.49, 1.35],
      [0.56, 1.43],
      [0.54, 1.51],
      [0.47, 1.56],
      [0.24, 1.56],
      [0.19, 1.64],
      [0.12, 1.89],
      [0.06, 1.97],
      [0, 1.97],
    ],
    pedestalStone,
    fountain,
    72,
  );
  const moldingMat = new T.MeshStandardMaterial({ color: '#a89b85', roughness: 0.9 }),
    wetStone = new T.MeshStandardMaterial({ color: '#41564e', roughness: 0.82 });
  const molding = (radius: number, y: number, tube: number, material: T.Material) => {
    const m = new T.Mesh(new T.TorusGeometry(radius, tube, 8, 96), material);
    m.rotation.x = Math.PI / 2;
    m.position.y = y;
    m.castShadow = true;
    m.receiveShadow = true;
    fountain.add(m);
    return m;
  };
  molding(1.3, 0.38, 0.035, moldingMat);
  molding(1.41, 0.6, 0.023, moldingMat);
  molding(1.54, 0.77, 0.023, moldingMat);
  molding(1.315, 0.635, 0.012, wetStone);
  const poolNormal = waterNormalMap(),
    poolBase = new T.Mesh(
      new T.CylinderGeometry(1.3, 1.3, 0.045, 96),
      new T.MeshStandardMaterial({ color: '#254440', roughness: 0.84 }),
    );
  poolBase.position.y = 0.625;
  poolBase.receiveShadow = true;
  fountain.add(poolBase);
  const poolGeometry = new T.CircleGeometry(1.295, 96);
  const pool = new Water(poolGeometry, {
    textureWidth: 512,
    textureHeight: 512,
    waterNormals: poolNormal,
    sunDirection: v(72, 49, 19).normalize(),
    sunColor: 0xaac6de,
    waterColor: 0x12373f,
    distortionScale: 0.085,
    alpha: 0.98,
    fog: true,
  });
  const poolMaterial = pool.material as T.ShaderMaterial;
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.66;
  pool.userData.detail = true;
  poolMaterial.uniforms.size.value = 54;
  // Disturb the reflection where each jet hits, using the actual landing coordinates.
  const impacts: T.Vector2[] = [];
  poolMaterial.uniforms.impacts = { value: impacts };
  poolMaterial.fragmentShader =
    'uniform vec2 impacts[8];\n' +
    poolMaterial.fragmentShader
      .replace(
        'vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );',
        `vec2 slope=noise.xy*.48;
    float foam=0.;
    for(int i=0;i<8;i++){
      vec2 delta=worldPosition.xz-impacts[i];
      float r=length(delta);
      float wave=sin(53.*r-9.*time+float(i));
      slope+=delta/max(.001,r)*wave*.28*exp(-r*4.6);
      foam+=exp(-r*42.)*(.5+.32*wave)*(.8+.6*noise.x);
    }
    vec3 surfaceNormal=normalize(vec3(slope.x,1.,slope.y));`,
      )
      .replace(
        'vec3 outgoingLight = albedo;',
        'vec3 outgoingLight = albedo + foam*vec3(.54,.75,.85);',
      );
  const keyLight = scene.children.find((light) => light instanceof T.DirectionalLight);
  if (keyLight) poolMaterial.uniforms.sunDirection.value.copy(keyLight.position).normalize();
  fountain.add(pool);
  const renderPoolReflection = pool.onBeforeRender.bind(pool),
    lastPoolEye = v(1e6, 1e6, 1e6),
    lastPoolFacing = new T.Quaternion();
  let poolReflectionAt = 0;
  pool.onBeforeRender = (renderer, renderScene, camera, geometry, material, group) => {
    if (camera.position.distanceToSquared(v(fx, 1, fz)) > 32 * 32) return; // too far to read the reflection
    const now = performance.now(),
      moving =
        lastPoolEye.distanceToSquared(camera.position) > 0.12 ||
        lastPoolFacing.angleTo(camera.quaternion) > 0.07;
    if (!moving && now < poolReflectionAt) return;
    poolReflectionAt = now + (moving ? 70 : 130);
    lastPoolEye.copy(camera.position);
    lastPoolFacing.copy(camera.quaternion);
    renderPoolReflection(renderer, renderScene, camera, geometry, material, group);
  };
  const flowMap = flowingWaterTexture(),
    jetWater = new T.MeshPhysicalMaterial({
      color: '#e8f2ee',
      map: flowMap,
      transparent: true,
      opacity: 0.36,
      emissive: 0x4e8187,
      emissiveIntensity: 0.36,
      depthWrite: false,
      roughness: 0.08,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      side: T.DoubleSide,
    });
  function streamGeometry(curve: T.QuadraticBezierCurve3, index: number) {
    const segments = 42,
      radial = 8,
      frames = curve.computeFrenetFrames(segments, false),
      positions: number[] = [],
      uvs: number[] = [],
      indices: number[] = [];
    for (let j = 0; j <= segments; j++) {
      const t = j / segments,
        center = curve.getPointAt(t),
        taper = 0.88 + 0.15 * Math.sin(Math.PI * t) - 0.27 * t,
        radius = 0.017 * taper * (0.88 + 0.12 * Math.sin(t * 17 + index * 1.7));
      for (let k = 0; k <= radial; k++) {
        const a = (k / radial) * tau,
          offset = frames.normals[j]
            .clone()
            .multiplyScalar(Math.cos(a) * radius)
            .addScaledVector(frames.binormals[j], Math.sin(a) * radius);
        positions.push(center.x + offset.x, center.y + offset.y, center.z + offset.z);
        uvs.push(k / radial, t);
        if (j < segments && k < radial) {
          const q = j * (radial + 1) + k;
          indices.push(q, q + radial + 1, q + 1, q + 1, q + radial + 1, q + radial + 2);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  const fountainRipples: { mesh: T.Mesh; material: T.MeshBasicMaterial; phase: number }[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8,
      rad = 1.07 + 0.035 * Math.sin(i * 1.9),
      curve = new T.QuadraticBezierCurve3(
        v(0.11 * Math.cos(a), 1.57, 0.11 * Math.sin(a)),
        v(
          (0.66 + 0.06 * Math.sin(i * 2.1)) * Math.cos(a),
          2.07 + 0.08 * Math.sin(i * 1.4),
          (0.66 + 0.06 * Math.sin(i * 2.1)) * Math.sin(a),
        ),
        v(rad * Math.cos(a), 0.665, rad * Math.sin(a)),
      );
    impacts.push(new T.Vector2(fx + curve.v2.x, fz + curve.v2.z));
    const jet = new T.Mesh(streamGeometry(curve, i), jetWater);
    jet.castShadow = false;
    jet.receiveShadow = false;
    fountain.add(jet);
    const material = new T.MeshBasicMaterial({
      color: '#d6e8e5',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: T.DoubleSide,
    });
    const ripple = new T.Mesh(new T.TorusGeometry(1, 0.007, 5, 56), material);
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(rad * Math.cos(a), 0.669, rad * Math.sin(a));
    ripple.scale.setScalar(0.06);
    fountain.add(ripple);
    fountainRipples.push({ mesh: ripple, material, phase: i / 8 });
  }
  // Ballistic droplets use the same eight emitters as the ripple shader.
  const spray = new T.BufferGeometry();
  const seeds = Array.from({ length: 160 }, (_, i) => {
    const hit = impacts[i % impacts.length];
    return [hit.x - fx, 0.667, hit.y - fz];
  });
  spray.setAttribute('position', new T.Float32BufferAttribute(seeds.flat(), 3));
  const droplets = new T.Points(
    spray,
    new T.ShaderMaterial({
      uniforms: { time: poolMaterial.uniforms.time },
      transparent: true,
      depthWrite: false,
      vertexShader: `uniform float time; varying float fade;
      void main(){
        float id=float(gl_VertexID);
        float rate=2.9+fract(id*.372)*2.;
        float age=fract(time*rate+id*.618)/rate;
        vec3 p=position;
        p.xz+=vec2(cos(id*2.4),sin(id*2.4))*age*.34;
        p.y+=4.905*age*(1./rate-age);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(5./max(.1,-eye.z),1.,5.);
        fade=sin(age*rate*3.14159);
      }`,
      fragmentShader: `varying float fade;
      void main(){gl_FragColor=vec4(.62,.83,1.,fade*(1.-smoothstep(.12,.5,length(gl_PointCoord-.5)))*.75);}`,
    }),
  );
  fountain.add(droplets);
  const ring = new T.Mesh(
    new T.TorusGeometry(1, 0.007, 5, 72),
    new T.MeshBasicMaterial({ color: '#c7d9d2', transparent: true, opacity: 0, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.669;
  fountain.add(ring);
  solid(unitPost, v(fx, 0.41, fz), v(2.9, 0.82, 2.9));
  // Two more tiered garden fountains: same carved limestone, still pools with lily pads, tall centre plumes.
  const stillWater = new T.MeshPhysicalMaterial({
    color: '#3f9a94',
    roughness: 0.05,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    normalMap: poolNormal,
    normalScale: new T.Vector2(0.25, 0.25),
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  const lilyMat = new T.MeshStandardMaterial({
      color: '#4f8a3a',
      roughness: 0.7,
      side: T.DoubleSide,
    }),
    bloomMat = new T.MeshStandardMaterial({
      color: '#f7c6d9',
      roughness: 0.6,
      emissive: '#3a1020',
    });
  const gardenFountains: T.Group[] = [];
  function gardenFountain(x: number, z: number, scale: number) {
    const g = new T.Group();
    let ground = Infinity;
    for (const [dx, dz] of [
      [0, 0],
      [2, 0],
      [-2, 0],
      [0, 2],
      [0, -2],
    ])
      ground = Math.min(ground, groundHeight(x + dx, z + dz));
    g.position.set(x, ground - 0.05, z);
    g.scale.setScalar(scale);
    scene.add(g);
    lathe(
      [
        [0, 0],
        [2.25, 0],
        [2.25, 0.18],
        [2.1, 0.2],
        [0, 0.2],
      ],
      pedestalStone,
      g,
      64,
    );
    lathe(
      [
        [0, 0.2],
        [1.95, 0.2],
        [2.0, 0.28],
        [2.05, 0.62],
        [1.98, 0.7],
        [1.86, 0.66],
        [1.84, 0.34],
        [0, 0.34],
      ],
      basinStone,
      g,
      96,
    );
    const floor = new T.Mesh(
      new T.CircleGeometry(1.84, 48),
      new T.MeshStandardMaterial({ color: '#24423c', roughness: 0.9 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.345;
    g.add(floor);
    lathe(
      [
        [0, 0.3],
        [0.32, 0.3],
        [0.42, 0.4],
        [0.3, 0.55],
        [0.22, 1.5],
        [0.3, 1.62],
        [0.95, 1.72],
        [1.02, 1.86],
        [0.9, 1.9],
        [0.24, 1.82],
        [0.16, 2.4],
        [0.26, 2.5],
        [0.5, 2.56],
        [0.52, 2.66],
        [0.42, 2.7],
        [0.12, 2.66],
        [0.08, 3.05],
        [0, 3.1],
      ],
      pedestalStone,
      g,
      72,
    );
    const pool = new T.Mesh(new T.CircleGeometry(1.85, 64), stillWater);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.6;
    g.add(pool);
    const bowl = new T.Mesh(new T.CircleGeometry(0.9, 40), stillWater);
    bowl.rotation.x = -Math.PI / 2;
    bowl.position.y = 1.85;
    g.add(bowl);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + scale,
        r = 1.0 + (0.6 * ((i * 37) % 10)) / 10,
        pad = new T.Mesh(
          new T.CircleGeometry(0.17 + 0.05 * (i % 3), 18, 0.4, Math.PI * 2 - 0.4),
          lilyMat,
        );
      pad.rotation.x = -Math.PI / 2;
      pad.rotation.z = a;
      pad.position.set(Math.cos(a) * r, 0.615, Math.sin(a) * r);
      g.add(pad);
      if (i % 3 === 0) {
        const b = new T.Mesh(new T.SphereGeometry(0.06, 8, 6), bloomMat);
        b.scale.y = 0.6;
        b.position.set(Math.cos(a) * r, 0.66, Math.sin(a) * r);
        g.add(b);
      }
    }
    for (let i = 0; i < 10; i++) {
      const a = (i * tau) / 10;
      g.add(
        new T.Mesh(
          streamGeometry(
            new T.QuadraticBezierCurve3(
              v(0, 3.05, 0),
              v(0.55 * Math.cos(a), 3.9, 0.55 * Math.sin(a)),
              v(0.82 * Math.cos(a), 1.88, 0.82 * Math.sin(a)),
            ),
            i,
          ),
          jetWater,
        ),
      );
      g.add(
        new T.Mesh(
          streamGeometry(
            new T.QuadraticBezierCurve3(
              v(0.96 * Math.cos(a), 1.84, 0.96 * Math.sin(a)),
              v(1.3 * Math.cos(a), 1.5, 1.3 * Math.sin(a)),
              v(1.5 * Math.cos(a), 0.62, 1.5 * Math.sin(a)),
            ),
            i + 3,
          ),
          jetWater,
        ),
      );
    }
    solid(unitPost, v(x, ground + 0.4, z), v(4.4 * scale, 0.9, 4.4 * scale));
    gardenFountains.push(g);
  }
  gardenFountain(-28.5, -6, 0.85);
  gardenFountain(9.5, 27, 0.95);

  function update(t: number, rippleAt: number) {
    poolMaterial.uniforms.time.value = t;
    if (keyLight) poolMaterial.uniforms.sunColor.value.copy(keyLight.color).multiplyScalar(0.46);
    flowMap.offset.set(Math.sin(t * 0.31) * 0.03, -t * 0.34);
    for (const ripple of fountainRipples) {
      const phase = (t * 0.46 + ripple.phase) % 1;
      ripple.mesh.scale.setScalar(0.055 + phase * 0.2);
      ripple.material.opacity = 0.11 * (1 - phase);
    }
    const age = t - rippleAt,
      progress = T.MathUtils.clamp(age / 3, 0, 1);
    ring.visible = age < 3;
    ring.scale.setScalar(0.08 + progress * 0.58);
    ring.material.opacity = 0.12 * (1 - progress);
  }
  return { update, lilyMat, bloomMat, marketPosition: v(fx, 1, fz), gardenFountains };
}
