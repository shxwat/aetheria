import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

interface RiverTerrain {
  riverX: (z: number) => number;
  groundHeight: (x: number, z: number) => number;
  island: { x: number; y: number; z: number; r: number };
}
const level = -1.35;
const point = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const noise = `
float hash21(vec2 p) {
  vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33); return fract((h.x+h.y)*h.z);
}
float noise2(vec2 p) {
  vec2 a=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(a),hash21(a+vec2(1,0)),f.x),
    mix(hash21(a+vec2(0,1)),hash21(a+vec2(1,1)),f.x),f.y);
}`;

// A tileable capillary-wave normal field. Integer frequencies avoid a seam when
// two different scales of this map are advected down the river.
function surfaceNormals() {
  const size = 256,
    data = new Uint8Array(size * size * 4),
    samples: { u: number; v: number; amplitude: number; phase: number }[] = [];
  let seed = 7301;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let k = 0; k < 27; k++) {
    const scale = 2 + Math.floor(k * 0.6);
    samples.push({
      u: Math.round((rand() - 0.5) * scale * 1.4),
      v: Math.round(scale * (0.6 + rand() * 0.6)),
      amplitude: (0.14 + rand() * 0.19) / (1 + k * 0.075),
      phase: rand() * Math.PI * 2,
    });
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let a = 0,
        b = 0;
      for (const wave of samples) {
        const phase = ((x * wave.u + y * wave.v) * Math.PI * 2) / size + wave.phase;
        const slope = Math.cos(phase + 0.26 * Math.sin(phase * 2));
        const magnitude = wave.amplitude / Math.hypot(wave.u, wave.v);
        a += slope * wave.u * magnitude;
        b += slope * wave.v * magnitude;
      }
      const n = point(a * 0.57, 1, b * 0.43).normalize(),
        i = (y * size + x) * 4;
      data[i] = Math.round((n.x * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((n.z * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((n.y * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  const texture = new T.DataTexture(data, size, size, T.RGBAFormat);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function river(scene: T.Scene, terrain: RiverTerrain, clock: { value: number }) {
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const spans: T.Sphere[] = [];
  for (let k = 0; k <= 220; k++) {
    const z = k - 110,
      c = terrain.riverX(z);
    if (k % 12 === 6) spans.push(new T.Sphere(point(c, level, z), 8.5));
    for (let j = 0; j <= 8; j++) {
      const x = c + (j / 8 - 0.5) * 9.3;
      positions.push(x, -z, 0);
      uv.push(j / 8, 0);
      const i = k * 9 + j;
      if (k && j) indices.push(i - 10, i - 1, i, i - 10, i, i - 9);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const uniforms = {
    ...T.UniformsLib.lights,
    ...T.UniformsLib.fog,
    tDiffuse: { value: null },
    textureMatrix: { value: new T.Matrix4() },
    color: { value: new T.Color() },
    rippleMap: { value: null as T.Texture | null },
    clock: { value: 0 },
    lightDir: { value: point(72, 49, 19).normalize() },
  };
  const water = new Reflector(geo, {
    color: 0xffffff,
    textureWidth: 512,
    textureHeight: 320,
    multisample: 0,
    clipBias: 0.0015,
    shader: {
      name: 'Kingfisher River',
      uniforms,
      vertexShader: `
      uniform mat4 textureMatrix;
      varying vec4 reflectionUV; varying vec3 P; varying float bank;
      #include <common>
      #include <shadowmap_pars_vertex>
      #include <fog_pars_vertex>
      void main(){
        reflectionUV=textureMatrix*vec4(position,1.);
        vec4 worldPosition=modelMatrix*vec4(position,1.);
        P=worldPosition.xyz;bank=abs(uv.x*2.-1.);
        vec4 mvPosition=viewMatrix*worldPosition;
        gl_Position=projectionMatrix*mvPosition;
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        #include <shadowmap_vertex>
        #include <fog_vertex>
      }`,
      fragmentShader: `uniform sampler2D tDiffuse,rippleMap;uniform float clock;uniform vec3 lightDir;
      varying vec4 reflectionUV;varying vec3 P;varying float bank;
      #include <common>
      #include <packing>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      #include <fog_pars_fragment>
      ${noise}
      void main(){
        vec2 p=P.xz;
        float t=clock;float bend=sin(p.y*.23+p.x*.17+t*.15);
        vec2 a=texture2D(rippleMap,p*.12+vec2(bend*.04,-t*.036)).rg*2.-1.;
        vec2 b=texture2D(rippleMap,mat2(.80,-.60,.60,.80)*p*.39+vec2(t*.014,-t*.068)).rg*2.-1.;
        vec2 wind=vec2(cos(p.x*5.1+p.y*2.3+t*1.15),sin(p.y*4.4-p.x*1.8-t*.92))*.035;
        vec2 wave=a*.38+b*.15+wind;
        vec3 N=normalize(vec3(wave.x,1.,wave.y));
        vec3 view=normalize(cameraPosition-P);
        float d=distance(cameraPosition,P),shadow=mix(.43,1.,getShadowMask());
        float grazing=1.-clamp(dot(N,view),0.,1.);
        float fresnel=.09+.84*pow(grazing,3.5);
        vec2 uv=reflectionUV.xy/reflectionUV.w;
        vec2 offset=(a*.72+b*.38)*(.002+.072/(d+1.));
        vec3 reflection=texture2D(tDiffuse,clamp(uv+offset,.002,.998)).rgb;
        float shallow=smoothstep(.39,.89,bank);
        vec2 bed=p+.32*(a+b*.27);
        float pebble=noise2(bed*3.1)*.68+noise2(bed*13.)*.32;
        float causticField=noise2(bed*1.7+vec2(t*.035,-t*.06))*.68+noise2(bed*3.6+vec2(-t*.052,t*.041))*.32;
        float caustic=smoothstep(.49,.77,causticField)*.075;
        vec3 deep=mix(vec3(.012,.15,.17),vec3(.02,.24,.25),noise2(p*.35));
        vec3 stones=mix(vec3(.04,.36,.34),vec3(.12,.52,.46),pebble);
        vec3 tint=mix(deep,stones+vec3(.046,.067,.050)*caustic,shallow)*shadow;
        vec3 surface=mix(tint,reflection,clamp(fresnel+.02,0.,.85));
        float streak=dot(reflect(-lightDir,N),view);
        surface+=vec3(1.,.86,.62)*(pow(max(0.,streak),220.)*1.4+pow(max(0.,streak),92.)*.7+pow(max(0.,streak),16.)*.026)*shadow;
        float shoreNoise=noise2(p*2.9+vec2(t*.025,-t*.11));
        float bankFoam=smoothstep(.945,.998,bank)*smoothstep(.38,.72,shoreNoise)*.22;
        gl_FragColor=vec4(mix(surface,vec3(.69,.79,.74),bankFoam),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    },
  });
  water.rotation.x = -Math.PI / 2;
  water.position.y = level;
  water.receiveShadow = true;
  water.name = 'Kingfisher River • planar reflection';
  const mat = water.material as T.ShaderMaterial;
  mat.lights = true;
  mat.fog = true;
  mat.side = T.DoubleSide;
  mat.uniforms.rippleMap.value = surfaceNormals();
  mat.uniforms.clock = clock;
  const sun = scene.children.find((n) => n instanceof T.DirectionalLight);
  if (sun) mat.uniforms.lightDir.value.copy(sun.position).normalize();

  const renderReflection = water.onBeforeRender,
    frustum = new T.Frustum(),
    clip = new T.Matrix4();
  const lastEye = point(Infinity, Infinity, Infinity),
    lastLook = new T.Quaternion();
  // Frame-paced refresh: every 2nd frame while the eye moves, every 12th when still, so cost is even.
  let tick = 0;
  water.onBeforeRender = function (renderer, world, camera, geometry, material, group) {
    const moved =
        lastEye.distanceToSquared(camera.position) > 1e-6 ||
        lastLook.angleTo(camera.quaternion) > 1e-4,
      bigChange =
        lastEye.distanceToSquared(camera.position) > 1.5 ||
        lastLook.angleTo(camera.quaternion) > 0.12;
    tick++;
    if (!bigChange && tick % (moved ? 2 : 12) !== 0) return;
    frustum.setFromProjectionMatrix(
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    if (!spans.some((s) => frustum.intersectsSphere(s))) return;
    lastEye.copy(camera.position);
    lastLook.copy(camera.quaternion);
    // Small detail (grass, flowers, smoke, wildlife) lives on layer 1 and is skipped in the reflection pass.
    (water as unknown as { getReflectionCamera: (c: T.Camera) => T.Camera })
      .getReflectionCamera(camera)
      .layers.set(0);
    renderReflection.call(this, renderer, world, camera, geometry, material, group);
  };
  water.userData.detail = true; // reflectors never render each other
  scene.add(water);
}

interface Cascade {
  lip: T.Vector3;
  foot: T.Vector3;
  width: number;
}
function cascades(scene: T.Scene, terrain: RiverTerrain, clock: { value: number }) {
  const falls: Cascade[] = [
    [-46, 5.1],
    [-39, 2.65],
    [-36, 2.25],
    [-53, 3.25],
  ].map(([z, width]) => ({
    lip: point(8.1, terrain.groundHeight(8.1, z) + 0.11, z),
    foot: point(terrain.riverX(z) + 1.7, level + 0.035, z + 0.6),
    width,
  }));
  const { x, y, z, r } = terrain.island;
  const islandFoot = point(x - 1.8, terrain.groundHeight(x, z) + 0.11, z + r - 0.75);
  falls.push({ lip: point(x + 0.4, y + 0.04, z + r - 0.95), foot: islandFoot, width: 3.8 });
  falls.push({ lip: point(6.4, 0.04, 14.62), foot: point(5.12, level + 0.04, 14.72), width: 1.12 });
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [],
    foamPos: number[] = [],
    foamUV: number[] = [],
    foamIdx: number[] = [];
  const spritePos: number[] = [],
    velSeeds: number[] = [];
  let seed = 741;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (const { lip, foot, width } of falls) {
    const dir = foot.clone().sub(lip).setY(0).normalize(),
      across = point(-dir.z, 0, dir.x);
    const n = pos.length / 3;
    const columns = 24,
      rows = 48,
      stride = columns + 1;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= columns; i++) {
        const t = j / rows,
          u = i / columns,
          h = lip.y - foot.y;
        const center = lip.clone().lerp(foot, 1 - (1 - t) ** 2.6);
        center.y = lip.y - h * t * t;
        const edgeBreathe =
          0.07 * Math.sin(t * 7.1 + lip.x * 0.31) + 0.035 * Math.sin(t * 15.7 + u * 8.4);
        center.addScaledVector(
          across,
          (u - 0.5) * width * (1 - 0.1 * Math.sin(t * 2.8) + t * 0.13 + edgeBreathe),
        );
        center.addScaledVector(
          dir,
          Math.sin(u * 9.5 + t * 7.2 + lip.x) * 0.085 + Math.sin(u * 24 - t * 8) * 0.025,
        );
        pos.push(center.x, center.y, center.z);
        uv.push(u, t);
        const k = n + j * stride + i;
        if (i && j) idx.push(k - stride - 1, k - 1, k, k - stride - 1, k, k - stride);
      }
    const q = foamPos.length / 3;
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const p = foot
        .clone()
        .addScaledVector(across, u * width * 0.9)
        .addScaledVector(dir, (v + 0.22) * width * 0.61);
      foamPos.push(p.x, foot.y + 0.005, p.z);
      foamUV.push(u, v);
    }
    foamIdx.push(q, q + 1, q + 2, q, q + 2, q + 3);
    for (let k = 0; k < 150; k++) {
      const p = foot
        .clone()
        .addScaledVector(across, (rand() - 0.5) * width * 0.92)
        .addScaledVector(dir, (rand() - 0.23) * width * 0.45);
      spritePos.push(p.x, p.y, p.z);
      velSeeds.push(rand(), rand(), rand(), rand());
    }
  }
  function surface(positions: number[], coords: number[], indices: number[]) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
    g.setIndex(indices);
    return g;
  }
  const poolPos = [islandFoot.x, islandFoot.y + 0.045, islandFoot.z],
    poolUv = [0.5, 0.5],
    poolIdx: number[] = [];
  const poolSegments = 64,
    poolRx = 4.55,
    poolRz = 3.35;
  for (let i = 0; i <= poolSegments; i++) {
    const a = (i / poolSegments) * Math.PI * 2,
      irregular = 1 + 0.085 * Math.sin(a * 4 + 0.8) + 0.04 * Math.sin(a * 9 - 1.1);
    const px = Math.cos(a) * poolRx * irregular,
      pz = Math.sin(a) * poolRz * irregular;
    poolPos.push(islandFoot.x + px, islandFoot.y + 0.045, islandFoot.z + pz);
    poolUv.push(0.5 + px / (poolRx * 2.2), 0.5 + pz / (poolRz * 2.2));
    if (i) poolIdx.push(0, i, i + 1);
  }
  const poolMat = new T.ShaderMaterial({
    uniforms: { clock },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `uniform float clock;varying vec2 q;void main(){q=uv;vec3 p=position;
      p.y+=.018*sin(uv.x*18.+uv.y*11.-clock*2.2)+.012*sin(uv.y*25.-clock*2.9);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float clock;varying vec2 q;${noise}
      void main(){vec2 p=(q-.5)*2.;float r=length(p);
      float broad=noise2(p*vec2(5.2,3.4)+vec2(clock*.13,-clock*.19));
      float fine=noise2(p*vec2(20.,13.)+vec2(-clock*.24,clock*.16));
      float rings=1.-abs(sin(r*22.-clock*3.1+broad*2.2));
      float caustic=smoothstep(.68,.92,broad*.57+fine*.43);
      float foam=smoothstep(.62,.82,broad*.6+fine*.4)*(1.-smoothstep(.42,.94,r));
      vec3 water=mix(vec3(.008,.052,.071),vec3(.025,.13,.16),broad);
      water+=vec3(.25,.39,.37)*(rings*.07+caustic*.07)+vec3(.72,.84,.79)*foam*.42;
      float edge=1.-smoothstep(.82,1.02,r);
      gl_FragColor=vec4(water,edge*.86);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const plungePool = new T.Mesh(surface(poolPos, poolUv, poolIdx), poolMat);
  plungePool.name = 'Island waterfall plunge pool';
  scene.add(plungePool);
  const fallMat = new T.ShaderMaterial({
    uniforms: { clock },
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float clock;varying vec2 U;void main(){U=uv;vec3 p=position;
      p.x+=.052*sin(U.x*18.+U.y*8.-clock*2.8)*U.y;
      p.z+=.044*sin(U.x*27.-U.y*11.+clock*3.2)*U.y;
      p.y+=.014*sin(U.x*17.+U.y*5.-clock*4.2)*U.y;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float clock;varying vec2 U;${noise}
      void main(){float u=U.x,t=U.y;
      float time=clock;
      float lane=u+.022*sin(t*8.-time*1.7)+.010*sin(u*15.+t*12.);
      float broad=noise2(vec2(lane*8.5,t*4.8-time*1.45));
      float streak=noise2(vec2(lane*25.+.55*sin(t*5.-time),t*10.5-time*3.4));
      float fine=noise2(vec2(lane*66.+.8*sin(t*8.+u*4.),t*22.-time*7.2));
      float edgeNoise=noise2(vec2(u*18.,t*4.5-time*.95));
      float edge=min(u,1.-u),coverage=smoothstep(.008,.075,edge-(edgeNoise-.5)*.085);
      float ribbons=noise2(vec2(lane*17.+.6*sin(t*4.4-time),t*5.2-time*2.2));
      float ribbonDetail=noise2(vec2(lane*43.+.45*sin(t*7.1+u*5.),t*12.-time*4.1));
      float threads=smoothstep(.52,.81,ribbons*.68+ribbonDetail*.32)*smoothstep(.31,.67,streak*.64+fine*.36);
      float brokenFlow=smoothstep(.24,.54,noise2(vec2(lane*34.,t*13.-time*4.8)));
      float foam=smoothstep(.71,.99,t)*smoothstep(.42,.78,streak*.58+fine*.42);
      float detail=clamp(broad*.24+streak*.42+fine*.34,0.,1.);
      vec3 deep=mix(vec3(.028,.095,.12),vec3(.10,.25,.27),broad);
      vec3 col=mix(deep,vec3(.72,.84,.84),clamp(threads*.34+foam*.44+detail*.10,0.,.84));
      float alpha=coverage*(.58+.12*brokenFlow+.15*foam);
      gl_FragColor=vec4(col,alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const sheet = new T.Mesh(surface(pos, uv, idx), fallMat);
  sheet.name = 'Waterfall flow sheets';
  scene.add(sheet);
  const foamMat = new T.ShaderMaterial({
    uniforms: { clock },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 q;uniform float clock;${noise}
      void main(){float r=length(vec2(q.x*1.15,q.y*.72));
      float broad=noise2(q*4.8+vec2(clock*.17,-clock*.25));
      float detail=noise2(q*18.+vec2(-clock*.44,clock*.2));
      float froth=smoothstep(.39,.72,broad*.58+detail*.42);
      float envelope=1.-smoothstep(.08,1.12,r);
      float broken=smoothstep(.11,.38,detail);
      vec3 color=mix(vec3(.3,.57,.57),vec3(.92,.98,.96),froth);
      gl_FragColor=vec4(color,envelope*(.12+.58*froth)*broken);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const impactFoam = new T.Mesh(surface(foamPos, foamUV, foamIdx), foamMat);
  impactFoam.name = 'Waterfall impact foam';
  scene.add(impactFoam);
  const drops = new T.BufferGeometry();
  drops.setAttribute('position', new T.Float32BufferAttribute(spritePos, 3));
  drops.setAttribute('seed', new T.Float32BufferAttribute(velSeeds, 4));
  const mist = new T.Points(
    drops,
    new T.ShaderMaterial({
      uniforms: { clock },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec4 seed;uniform float clock;varying float fade;void main(){
      float life=fract(clock*(.57+seed.y*.77)+seed.x);
      vec3 p=position; p.xz+=vec2(seed.z-.53,seed.w-.5)*life*2.15;
      p.y+=life*(1.-life)*(1.1+2.8*seed.w)+life*.32;vec4 eye=modelViewMatrix*vec4(p,1.);
      fade=sin(life*3.14159)*(.34+.42*seed.x);
      gl_Position=projectionMatrix*eye;gl_PointSize=clamp((70.+life*110.)/max(.1,-eye.z),1.,64.);
    }`,
      fragmentShader: `varying float fade;void main(){float a=max(0.,1.-length(gl_PointCoord-.5)*2.);
      gl_FragColor=vec4(.86,.96,.93,a*a*fade);
      #include <colorspace_fragment>
    }`,
    }),
  );
  scene.add(mist);
}
export function buildWater(scene: T.Scene, terrain: RiverTerrain) {
  const clock = { value: 0 };
  river(scene, terrain, clock);
  cascades(scene, terrain, clock);
  return (elapsed: number) => {
    clock.value = elapsed;
  };
}
